/**
 * The whole of a film in a line no longer than a hand: a mark for every frame, warm for those
 * by day and cold for those by night, and the claw over the one in the gate. It is taken hold
 * of anywhere, and the film in the scene runs to that place.
 */

import { useRef, useState } from 'react';
import { CLIPS, someone } from '../film/clips';
import { hasPrint } from '../film/prints';
import { stripKey, type By } from '../film/table';

const DAY = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const brief = (n: number) =>
  `${someone(CLIPS[n].who).ru}, ${DAY.format(new Date(`${CLIPS[n].at.slice(0, 10)}T00:00:00Z`)).replace('.', '')}`;

export function Ruler({
  frames,
  clip,
  by = null,
  disabled = false,
  onSeek,
}: {
  frames: number[];
  /** The one in the gate. */
  clip: number;
  /** What the film is cut by here: where one thing gives way to another there is a gap. */
  by?: By | null;
  disabled?: boolean;
  /** To this one, by its place on the film. */
  onSeek?: (place: number) => void;
}) {
  const line = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<number | null>(null);
  const held = useRef(false);
  const here = Math.max(0, frames.indexOf(clip));
  const shown = over === null || over >= frames.length ? here : over;

  /** The mark nearest to where the hand is. */
  const at = (x: number) => {
    const marks = line.current ? [...line.current.children] : [];
    let best = 0;
    let least = Infinity;
    marks.forEach((m, i) => {
      const r = m.getBoundingClientRect();
      const d = Math.abs(x - (r.left + r.right) / 2);
      if (d < least) [best, least] = [i, d];
    });
    return best;
  };
  const go = (i: number) => {
    if (i !== here) onSeek?.(Math.min(frames.length - 1, Math.max(0, i)));
  };

  return (
    <div
      className={`ruler${over === null ? '' : ' is-over'}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Место на плёнке"
      aria-valuemin={1}
      aria-valuemax={frames.length}
      aria-valuenow={here + 1}
      aria-valuetext={`${here + 1} из ${frames.length}: ${brief(frames[here])}`}
      aria-disabled={disabled}
      onPointerDown={e => {
        if (disabled || (e.pointerType === 'mouse' && e.button)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = true;
        const i = at(e.clientX);
        setOver(i);
        go(i);
      }}
      onPointerMove={e => {
        if (disabled || (!held.current && e.pointerType !== 'mouse')) return;
        const i = at(e.clientX);
        if (i !== over) setOver(i);
        if (held.current && i !== over) go(i);
      }}
      onPointerUp={e => {
        held.current = false;
        if (e.pointerType !== 'mouse') setOver(null);
      }}
      onPointerCancel={() => {
        held.current = false;
        setOver(null);
      }}
      onPointerLeave={() => {
        if (!held.current) setOver(null);
      }}
      onKeyDown={e => {
        const to = {
          ArrowRight: here + 1,
          ArrowUp: here + 1,
          ArrowLeft: here - 1,
          ArrowDown: here - 1,
          Home: 0,
          End: frames.length - 1,
        }[e.key];
        if (to === undefined) return;
        // The arrows turn the film here, and not the page.
        e.preventDefault();
        e.stopPropagation();
        go(to);
      }}
    >
      <div className="ruler__line" ref={line}>
        {frames.map((n, i) => (
          <i
            key={n}
            className={[
              CLIPS[n].dark ? 'is-night' : '',
              hasPrint(n) ? 'is-print' : '',
              i === here ? 'is-here' : '',
              i === over ? 'is-over' : '',
              by && i > 0 && stripKey(by, frames[i - 1]) !== stripKey(by, n) ? 'is-first' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ))}
      </div>
      <small aria-hidden="true">
        {shown + 1} из {frames.length}
        {over !== null && <span>{brief(frames[shown])}</span>}
      </small>
    </div>
  );
}
