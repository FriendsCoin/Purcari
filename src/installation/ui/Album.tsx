/**
 * What the eyes in the grass have seen: the photographs of the camera traps, one after
 * another over the whole window. It keeps the manners of the page of a species.
 */

import { useEffect, useRef, useState } from 'react';
import { plural, type Species } from '../data';
import { CLIPS } from '../film/clips';
import { framesOf } from '../film/cuts';
import { HAS_FILM } from '../film/files';
import { pictureOf } from '../shotFiles';
import { SHOTS, stampOf } from '../shots';
import type { Story } from '../stories';
import { ShotView } from './ShotView';

/** Seconds a picture stays when nobody turns them. */
const STAYS = 7;

export function Album({
  story,
  species,
  from,
  calm,
  covered,
  onTouch,
  onSpecies,
  onFilm,
  onNotes,
}: {
  story: Story;
  species: Species[];
  /** The species it was opened from, by its Latin name: its picture is the first. */
  from: string | null;
  calm: boolean;
  /** Something lies over it, and has the keys. */
  covered: boolean;
  onTouch: () => void;
  onSpecies: (id: number) => void;
  /** On to the film: with this species alone, or all of it for −1. */
  onFilm: (id: number) => void;
  onNotes: () => void;
}) {
  const [{ at, was }, setPlace] = useState(() => {
    const first = Math.max(
      0,
      SHOTS.findIndex(s => from !== null && s.sci === from)
    );
    return { at: first, was: first };
  });
  const [itself, setItself] = useState(!calm);
  const strip = useRef<HTMLDivElement>(null);
  const rolled = useRef(0);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const shot = SHOTS[at];
  const page = species.find(s => s.sci === shot.sci);
  const clips = shot.sci ? framesOf(shot.sci).length : 0;
  const round = (i: number) => (i + SHOTS.length) % SHOTS.length;

  const lead = (to: number) => setPlace(p => (p.at === to ? p : { at: to, was: p.at }));
  const turn = (to: number) => {
    setItself(false);
    onTouch();
    lead(round(to));
  };

  useEffect(() => {
    if (!itself || covered) return undefined;
    const next = globalThis.setTimeout(() => lead(round(at + 1)), STAYS * 1000);
    return () => globalThis.clearTimeout(next);
  }, [itself, covered, at]);

  // The small one of the picture shown is kept in sight where they do not all fit.
  useEffect(() => {
    const row = strip.current;
    const mine = row?.children[at] as HTMLElement | undefined;
    if (!row || !mine) return;
    const left = mine.offsetLeft - (row.clientWidth - mine.offsetWidth) / 2;
    row.scrollTo({ left, behavior: calm ? 'auto' : 'smooth' });
  }, [at, calm]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (covered || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const onButton = e.target instanceof HTMLButtonElement;
      if (key === 'arrowright' || key === 'pagedown' || (key === ' ' && !onButton)) turn(at + 1);
      else if (key === 'arrowleft' || key === 'pageup') turn(at - 1);
      else if (key === 'home') turn(0);
      else if (key === 'end') turn(SHOTS.length - 1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => globalThis.removeEventListener('keydown', onKey, true);
  });

  // The one shown, the one it comes over, and the two that may be next, so that they are here.
  const kept = new Set([at, was, round(at + 1), round(at - 1)]);
  return (
    <section
      className="study album is-ready is-photo"
      aria-label={story.name}
      onPointerDown={onTouch}
      onWheel={e => {
        const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        const now = performance.now();
        const fresh = now > rolled.current;
        if (Math.abs(by) < 4) return;
        rolled.current = now + 260;
        if (fresh) turn(at + Math.sign(by));
      }}
    >
      {SHOTS.map((s, i) => kept.has(i) && <ShotView key={s.id} shot={s} on={i === at} />)}
      <div
        className="study__sight"
        role="presentation"
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          press.current = { x: e.clientX, y: e.clientY, at: performance.now() };
        }}
        onPointerUp={e => {
          const p = press.current;
          press.current = null;
          if (!p) return;
          const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
          if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) turn(at - Math.sign(dx));
          else if (Math.hypot(dx, dy) < 8) turn(at + 1);
        }}
        onPointerCancel={() => {
          press.current = null;
        }}
      />
      <div className="study__shade" />

      <div className="study__words" key={shot.id}>
        <header>
          <h2>{shot.ru}</h2>
          {shot.sci && <p className="study__sci">{shot.sci}</p>}
        </header>
        <div className="study__frame">
          <div className="study__page is-on" aria-live="polite">
            <p className="study__is">{shot.tell}</p>
            <p>
              Фотоловушка {shot.camera}, {stampOf(shot)}. Снимок: Every1Counts.
            </p>
            {at === 0 && <p className="album__all">{story.tell}</p>}
          </div>
        </div>
        <p className="study__do">
          {page && (
            <button type="button" onClick={() => onSpecies(page.id)}>
              Открыть вид
            </button>
          )}
          {HAS_FILM && (
            <button type="button" onClick={() => onFilm(clips && page ? page.id : -1)}>
              На плёнке: {plural(clips && page ? clips : CLIPS.length, 'клип', 'клипа', 'клипов')}
            </button>
          )}
          <button type="button" className="is-quiet" onClick={onNotes}>
            Откуда это
          </button>
        </p>
      </div>

      <div className="study__strip" ref={strip} role="group" aria-label="Снимки">
        {SHOTS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            title={s.ru}
            aria-label={s.ru}
            aria-current={i === at ? 'step' : undefined}
            onClick={() => turn(i)}
          >
            <img src={pictureOf(s, true)} alt="" draggable={false} />
          </button>
        ))}
      </div>

      <nav className="study__next" aria-label="Соседние снимки">
        <button type="button" aria-label="Предыдущий снимок" onClick={() => turn(at - 1)}>
          <b aria-hidden="true" />
        </button>
        <button type="button" aria-label="Следующий снимок" onClick={() => turn(at + 1)}>
          <b aria-hidden="true" />
        </button>
      </nav>
    </section>
  );
}
