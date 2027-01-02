/**
 * What the hand has hold of when it takes the end of the film at the side of the page. The
 * film itself is drawn in the scene's canvas; this is its place, for a pointer and for a key.
 */

import { useEffect, useRef, type MutableRefObject } from 'react';
import type { FilmState } from '../film/state';

/** So far it is pulled before it comes, pixels. */
const ENOUGH = 64;

export function Tail({
  film,
  on,
  first,
  onPull,
}: {
  film: MutableRefObject<FilmState>;
  /** It is to be there. */
  on: boolean;
  /** Where one comes in, or begins anew: here it is said in words as well, on a phone too. */
  first: boolean;
  onPull: () => void;
}) {
  const place = useRef<HTMLButtonElement>(null);
  const down = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  /** A pull is not a press as well. */
  const pulled = useRef(false);

  useEffect(() => {
    const { end } = film.current;
    end.on = on;
    if (!on) {
      end.held = false;
      end.near = false;
    }
    const measure = () => {
      const r = place.current?.getBoundingClientRect();
      if (!r?.width) return;
      end.wide = r.height;
      end.long = r.width;
      end.y = r.top + r.height * 0.42;
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [film, on]);
  useEffect(() => {
    const f = film.current;
    return () => {
      f.end.on = false;
    };
  }, [film]);

  const pull = () => {
    const { end } = film.current;
    end.taken = true;
    end.held = false;
    film.current.tick(14);
    onPull();
  };
  const near = (is: boolean) => {
    film.current.end.near = is;
  };

  return (
    <div className={`tail${on ? '' : ' is-away'}${first ? ' is-first' : ''}`}>
      <button
        ref={place}
        type="button"
        tabIndex={on ? 0 : -1}
        aria-label="Вытянуть плёнку с клипами фотоловушек"
        title="Плёнка  F"
        onPointerEnter={e => e.pointerType === 'mouse' && near(true)}
        onPointerLeave={() => near(false)}
        onFocus={e => e.currentTarget.matches(':focus-visible') && near(true)}
        onBlur={() => near(false)}
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          down.current = { id: e.pointerId, x: e.clientX, moved: false };
          pulled.current = false;
        }}
        onPointerMove={e => {
          const d = down.current;
          if (!d || d.id !== e.pointerId) return;
          e.stopPropagation();
          const by = d.x - e.clientX;
          if (Math.abs(by) > 5) d.moved = true;
          if (!d.moved) return;
          const { end } = film.current;
          end.held = true;
          // It gives way to a push as well, though not far.
          end.pull = by > 0 ? by : by * 0.3;
        }}
        onPointerUp={e => {
          const d = down.current;
          down.current = null;
          if (!d || d.id !== e.pointerId || !d.moved) return;
          e.stopPropagation();
          pulled.current = true;
          const { end } = film.current;
          end.held = false;
          if (end.pull > ENOUGH) pull();
        }}
        onPointerCancel={() => {
          down.current = null;
          film.current.end.held = false;
        }}
        onClick={() => {
          if (!pulled.current) pull();
          pulled.current = false;
        }}
      />
      <p aria-hidden="true">Потяните плёнку</p>
    </div>
  );
}
