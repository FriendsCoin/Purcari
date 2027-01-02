/**
 * A frame that has been entered: the page over it. The picture itself is drawn by the scene;
 * here are the words, the strip of its time, and the hands: to look round, to hold the
 * torch, to pull time back and forth, to go on to the next.
 */

import { useEffect, useRef, useState } from 'react';
import type { Archive, Species } from '../data';
import { CLIPS, someone } from '../film/clips';
import { stampOf } from '../film/cuts';
import { keepsTo } from '../film/follow';
import { whereIs } from '../film/places';
import type { FilmState } from '../film/state';
import { portOf } from '../gl/gate';
import { flick } from './gesture';
import { Where } from './Where';

/** Strokes of a wheel closer together than this are one. */
const WHEEL = 320;

/** What can be done here is said until it has been done. */
let learnt = 0;

export function FrameView({
  archive,
  clip,
  place,
  of,
  species,
  film,
  calm,
  covered,
  onStep,
  onSpecies,
  onPlace,
  onTouch,
  onClose,
}: {
  archive: Archive;
  clip: number;
  /** Which it is in the cut, and of how many. */
  place: number;
  of: number;
  /** Its page in the book of records, if it has one. */
  species: Species | null;
  film: React.MutableRefObject<FilmState>;
  calm: boolean;
  /** Something lies over it, and has the keys. */
  covered: boolean;
  onStep: (by: -1 | 1) => void;
  onSpecies: (id: number) => void;
  /** Out of the picture, to the place in the valley where it was taken. */
  onPlace: () => void;
  onTouch: () => void;
  onClose: () => void;
}) {
  const c = CLIPS[clip];
  const who = someone(c.who);
  const [stopped, setStopped] = useState(calm);
  const [how, setHow] = useState(learnt < 2);
  const time = useRef<HTMLInputElement>(null);
  const rolled = useRef(0);
  /** Where time is to be, in shares of the clip, while a player is still looking for it. */
  const wanted = useRef<number | null>(null);
  const press = useRef<{
    x: number;
    y: number;
    id: number;
    at: number;
    since: number;
    pan: number;
    mouse: boolean;
    way: '' | 'time' | 'pan' | 'page';
  } | null>(null);
  const stop = useRef(stopped);
  stop.current = stopped;

  const inside = () => film.current.inside;
  const seek = (share: number) => {
    const v = film.current.video;
    if (!v || !(v.duration > 0)) return;
    const s = ((share % 1) + 1) % 1;
    wanted.current = s;
    if (!v.seeking) {
      v.currentTime = Math.min(v.duration - 0.02, s * v.duration);
      wanted.current = null;
    }
  };
  const now = () => {
    const v = film.current.video;
    return v && v.duration > 0 ? v.currentTime / v.duration : 0;
  };

  // The next one runs, whatever was done with the one before it.
  useEffect(() => setStopped(calm), [clip, calm]);
  useEffect(() => {
    const i = film.current.inside;
    if (i) i.still = stopped;
  }, [stopped, clip, film]);

  // The strip of time goes along with the picture, and a player that lagged is helped on.
  useEffect(() => {
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const v = film.current.video;
      if (v && wanted.current !== null && !v.seeking) seek(wanted.current);
      const el = time.current;
      if (!el) return;
      const at = wanted.current ?? now();
      const text = at.toFixed(4);
      if (el.dataset.at !== text && document.activeElement !== el) el.value = text;
      el.dataset.at = text;
      el.style.setProperty('--at', text);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  });

  const done = () => {
    learnt += 1;
    if (learnt > 1) setHow(false);
  };
  const step = (by: -1 | 1) => {
    onTouch();
    onStep(by);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (covered || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const own = e.target instanceof HTMLInputElement;
      const onButton = e.target instanceof HTMLButtonElement;
      if (own && key.startsWith('arrow')) return;
      if (key === 'arrowright' || key === 'pagedown') step(1);
      else if (key === 'arrowleft' || key === 'pageup') step(-1);
      else if (key === ' ' && !onButton) setStopped(v => !v);
      // By a frame of the clip at a time, as on a cutting table.
      else if (key === ',' || key === 'б' || key === '.' || key === 'ю') {
        setStopped(true);
        seek((wanted.current ?? now()) + (key === ',' || key === 'б' ? -1 : 1) / (c.seconds * 25));
      } else if (key === 'escape') onClose();
      else return;
      onTouch();
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => globalThis.removeEventListener('keydown', onKey, true);
  });

  const point = (e: React.PointerEvent) => {
    const i = inside();
    if (!i) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    // Upright, the picture is the upper part of the page.
    const y = 1 - ((e.clientY - r.top) / (r.height * portOf(r.width, r.height))) * 2;
    i.torch = { x, y: Math.max(-1, y) };
    if (e.pointerType === 'mouse') i.goal = { x, y: Math.max(-1, y) };
  };

  return (
    <section
      className={`frame${keepsTo(clip) < 0 ? ' frame--right' : ''}`}
      aria-label={`Кадр: ${who.ru}`}
    >
      <div
        className="frame__sight"
        role="presentation"
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          onTouch();
          point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = {
            x: e.clientX,
            y: e.clientY,
            id: e.pointerId,
            at: now(),
            since: e.timeStamp,
            pan: inside()?.pan ?? 0,
            mouse: e.pointerType === 'mouse',
            way: '',
          };
        }}
        onPointerMove={e => {
          point(e);
          const p = press.current;
          if (!p || p.id !== e.pointerId) return;
          const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
          if (!p.way && Math.hypot(dx, dy) > 7) {
            const across = Math.abs(dx) > Math.abs(dy);
            p.way = across
              ? portOf(globalThis.innerWidth, globalThis.innerHeight) < 1
                ? 'pan'
                : 'time'
              : 'page';
            if (p.way !== 'page') done();
          }
          const i = inside();
          if (!i) return;
          if (p.way === 'time') {
            i.still = true;
            // Once across the window is the whole of it.
            seek(p.at + dx / globalThis.innerWidth);
          } else if (p.way === 'pan')
            i.pan = Math.max(-1, Math.min(1, p.pan - (dx / globalThis.innerWidth) * 1.5));
        }}
        onPointerUp={e => {
          const p = press.current;
          press.current = null;
          if (!p) return;
          const i = inside();
          if (i) i.still = stop.current;
          if (!p.way) setStopped(v => !v);
          else if (p.way === 'page') {
            const way = flick(e.clientX - p.x, e.clientY - p.y, e.timeStamp - p.since);
            if (way) step(way);
          }
        }}
        onPointerCancel={() => {
          press.current = null;
          const i = inside();
          if (i) i.still = stop.current;
        }}
        onWheel={e => {
          const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
          if (Math.abs(by) < 4) return;
          const t = performance.now();
          const fresh = t > rolled.current;
          rolled.current = t + WHEEL;
          if (fresh) step(by > 0 ? 1 : -1);
        }}
      />
      <div className="frame__shade" />

      <div className="frame__words" key={clip}>
        <div className="frame__name">
          <h2>{who.ru}</h2>
          {who.sci && <p className="frame__sci">{who.sci}</p>}
        </div>
        <p className="frame__tell">{c.tell}</p>
        <div className="frame__where">
          <Where archive={archive} camera={c.camera} />
          <p>
            Снято здесь: {whereIs(c.camera, archive.landscape?.chateau ?? null)}.
            <span className="frame__stamp">
              {stampOf(c)}, камера&nbsp;{c.camera}
            </span>
          </p>
        </div>
      </div>

      <div className="frame__bench">
        <p className="frame__do">
          <button type="button" aria-pressed={stopped} onClick={() => setStopped(v => !v)}>
            {stopped ? 'Пустить' : 'Остановить'}
          </button>
          <button type="button" onClick={onPlace}>
            Показать место
          </button>
          {species && (
            <button type="button" onClick={() => onSpecies(species.id)}>
              Открыть вид
            </button>
          )}
        </p>
        <input
          ref={time}
          className="frame__time"
          type="range"
          min={0}
          max={1}
          step={0.001}
          defaultValue={0}
          aria-label="Время клипа"
          style={{ '--frames': Math.round(c.seconds * 25) - 6 } as React.CSSProperties}
          onChange={e => {
            setStopped(true);
            seek(Math.min(0.999, Number(e.currentTarget.value)));
            done();
          }}
        />
        <span className="caption__turn frame__turn">
          <button type="button" onClick={() => step(-1)} aria-label="Предыдущий кадр">
            ‹
          </button>
          <small>{place < 0 ? '' : `${place + 1} из ${of}`}</small>
          <button type="button" onClick={() => step(1)} aria-label="Следующий кадр">
            ›
          </button>
        </span>
      </div>
      {how && !calm && (
        <p className="frame__how" aria-hidden="true">
          <span className="is-wide">
            {c.dark
              ? 'Мышь светит фонарём. Потяните вбок, чтобы прокрутить время.'
              : 'Ведите мышью, чтобы заглянуть сбоку. Потяните, чтобы прокрутить время.'}
          </span>
          <span className="is-narrow">
            {c.dark
              ? 'Ведите пальцем: он светит фонарём и двигает кадр.'
              : 'Ведите пальцем, чтобы осмотреться.'}
          </span>
        </p>
      )}
    </section>
  );
}
