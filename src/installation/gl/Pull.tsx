/**
 * Hands on the film. Whoever takes hold of it pulls it, and a touch enters the frame that
 * was touched. Anything beside the film is left to the scene under it: this hears of every
 * pointer first, and keeps to itself only those that have come down on the film.
 */

import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { pull, step } from '../film/reel';
import type { FilmState, Hit } from '../film/state';
import { flick, tick } from '../ui/gesture';

interface Props {
  film: React.MutableRefObject<FilmState>;
  progress: React.MutableRefObject<number>;
  onEnter: (hit: Hit) => void;
  onTouch: () => void;
  /** A stroke up (1) or down (-1) that only began on the film. */
  onFlick: (way: -1 | 1) => void;
}

export function Pull(props: Props) {
  const { gl } = useThree();
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const el = gl.domElement;
    let down: {
      hit: Hit;
      id: number;
      x: number;
      y: number;
      /** Where it was the last time, along the film; and when. */
      last: number;
      when: number;
      since: number;
      mouse: boolean;
      moved: boolean;
      /** A finger that goes up or down the screen wants another scene. */
      gone: boolean;
    } | null = null;
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const along = (hit: Hit, x: number, y: number) => x * hit.along[0] + y * hit.along[1];
    const ours = (e: PointerEvent) => e.stopImmediatePropagation();

    const press = (e: PointerEvent) => {
      const { film, progress, onTouch } = latest.current;
      const f = film.current;
      if (down) {
        ours(e);
        return;
      }
      if (!f.on || f.inside || progress.current < 0.9 || (e.pointerType === 'mouse' && e.button))
        return;
      const p = local(e);
      const hit = f.hit(p.x, p.y);
      if (!hit) return;
      ours(e);
      down = {
        hit,
        id: e.pointerId,
        ...p,
        last: 0,
        when: e.timeStamp,
        since: e.timeStamp,
        mouse: e.pointerType === 'mouse',
        moved: false,
        gone: false,
      };
      f.reel.held = true;
      f.reel.goal = null;
      f.touched = performance.now();
      el.setPointerCapture(e.pointerId);
      onTouch();
    };
    const move = (e: PointerEvent) => {
      const f = latest.current.film.current;
      const p = local(e);
      if (!down) {
        if (e.pointerType !== 'mouse') return;
        const hit = f.on && !f.inside && !e.buttons ? f.hit(p.x, p.y) : null;
        f.over = hit ? hit.frame : null;
        if (hit) el.style.cursor = 'pointer';
        return;
      }
      if (e.pointerId !== down.id) return;
      ours(e);
      f.touched = performance.now();
      const [dx, dy] = [p.x - down.x, p.y - down.y];
      if (!down.moved && Math.hypot(dx, dy) < 6) return;
      if (!down.moved) {
        down.moved = true;
        f.over = null;
        down.gone = !down.mouse && Math.abs(dy) > 1.3 * Math.abs(dx);
        // What it took to tell a pull from a touch is not pulled all at once.
        down.last = along(down.hit, dx, dy);
      }
      if (down.gone) return;
      el.style.cursor = 'grabbing';
      const now = along(down.hit, dx, dy);
      const delta = Math.max(0.004, (e.timeStamp - down.when) / 1000);
      pull(f.reel, -(now - down.last) / down.hit.pitch, delta);
      down.last = now;
      down.when = e.timeStamp;
    };
    const release = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return;
      ours(e);
      const { film, onEnter, onFlick, onTouch } = latest.current;
      const f = film.current;
      const was = down;
      down = null;
      f.reel.held = false;
      f.touched = performance.now();
      el.style.cursor = '';
      onTouch();
      if (e.type !== 'pointerup') return;
      const p = local(e);
      if (!was.moved) {
        tick(8);
        onEnter(was.hit);
      } else if (was.gone) {
        const way = flick(p.x - was.x, p.y - was.y, e.timeStamp - was.since);
        if (way) onFlick(way);
      }
      // Held still before it was let go, it stays where it is.
      else if (e.timeStamp - was.when > 90) f.reel.speed = 0;
    };
    const leave = () => {
      if (!down) latest.current.film.current.over = null;
    };
    /** The wheel over the film, or to the side anywhere, runs the film and not the scenes. */
    let rolled = 0;
    let rolledAt = 0;
    const wheel = (e: WheelEvent) => {
      const { film, progress, onTouch } = latest.current;
      const f = film.current;
      if (!f.on || f.inside || e.ctrlKey || progress.current < 0.9) return;
      const r = el.getBoundingClientRect();
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!sideways && !f.hit(e.clientX - r.left, e.clientY - r.top)) return;
      e.preventDefault();
      e.stopPropagation();
      onTouch();
      if (e.timeStamp - rolledAt > 300) rolled = 0;
      rolledAt = e.timeStamp;
      rolled += (sideways ? e.deltaX : e.deltaY) * (e.deltaMode ? 33 : 1);
      if (Math.abs(rolled) < 60) return;
      const way = Math.sign(rolled);
      rolled = 0;
      f.over = null;
      f.touched = performance.now();
      // A long roll of the wheel runs it fast, but not away.
      if (Math.abs((f.reel.goal ?? f.reel.at) + way - f.reel.at) < 7) step(f.reel, way);
    };
    const first = { capture: true };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', press, first);
    el.addEventListener('pointermove', move, first);
    el.addEventListener('pointerup', release, first);
    el.addEventListener('pointercancel', release, first);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', press, first);
      el.removeEventListener('pointermove', move, first);
      el.removeEventListener('pointerup', release, first);
      el.removeEventListener('pointercancel', release, first);
      el.removeEventListener('pointerleave', leave);
    };
  }, [gl]);

  return null;
}
