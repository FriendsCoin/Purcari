/**
 * The page of one species: its stage fills the window, and all that is written lies on
 * the picture itself. Three frames to go through: who it is, what it does among the
 * vines, and what a vineyard can do for it. Where a camera trap has a good likeness of it,
 * the real photograph is the fourth.
 */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Story } from '../stories';
import type { Beat, Show } from '../study/show';
import { toldOf } from '../study/roles';
import { plural, type Species } from '../data';
import { framesOf } from '../film/cuts';
import { HAS_FILM } from '../film/files';
import { pictureOf } from '../shotFiles';
import { shotOf, stampOf } from '../shots';
import type { RedEntry } from '../red';
import { Seal } from './Seal';
import { ShotView } from './ShotView';

const FRAMES = ['Кто это', 'Что делает', 'Чем помочь'] as const;
type Frame = 0 | 1 | 2 | 3;
/** Seconds a frame stays when nobody turns the page: the first, after the action, the others. */
const STAYS = [6.5, 2.6, 9, 9];
/** Size of a small picture as it is drawn. */
const PICTURE = { width: 336, height: 210 };

export function StudyWords({
  story,
  species,
  entry,
  near,
  show,
  held,
  calm,
  guided,
  covered,
  onTouch,
  onHold,
  onSing,
  onTap,
  onNotes,
  onShots,
  onFilm,
  onBook,
  onStep,
  onClose,
}: {
  story: Story;
  species: Species;
  /** Its page in the Red Book, if it has one. */
  entry: RedEntry | null;
  /** The ones before and after it in the book of records. */
  near: [Species, Species];
  show: React.MutableRefObject<Show>;
  held: boolean;
  calm: boolean;
  /** The piece has opened it by itself, and shuts it too. */
  guided: () => boolean;
  /** Something lies over it, and has the keys. */
  covered: boolean;
  onTouch: () => void;
  onHold: () => void;
  /** Its voice, asked for: with the sound off this turns it on. */
  onSing: () => void;
  /** A hand on the animal itself. */
  onTap: () => void;
  onNotes: () => void;
  /** On to all the photographs, from the one of this species. */
  onShots: () => void;
  /** On to the film, with the clips of this species alone. */
  onFilm: () => void;
  /** To that page. */
  onBook: () => void;
  onStep: (by: -1 | 1) => void;
  onClose: () => void;
}) {
  const [frame, setFrame] = useState<Frame>(0);
  const [beat, setBeat] = useState<Beat>({ ready: false, line: 0, over: false });
  /** It turns its own pages until somebody does. */
  const [itself, setItself] = useState(!calm);
  const words = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  /** Until when the wheel is taken to be still the same turn of it. */
  const rolled = useRef(0);
  const drag = useRef<{ x: number; y: number; at: number; sx: number; sy: number } | null>(null);
  const told = toldOf(species);
  const shot = shotOf(species.sci);
  const clips = HAS_FILM ? framesOf(species.sci).length : 0;
  const last: Frame = shot ? 3 : 2;
  const { ready, line, over } = beat;

  const turn = (to: Frame) => {
    setItself(false);
    show.current.spin = { x: 0, y: 0 };
    if (to === frame) show.current.again += 1;
    setFrame(to);
  };
  // Under the photograph the stage stays as it was left.
  if (frame !== 3) show.current.frame = frame;

  useEffect(() => {
    const now = show.current;
    now.tell = setBeat;
    now.spin = { x: 0, y: 0 };
    return () => {
      now.tell = () => undefined;
    };
  }, [show]);

  useEffect(() => {
    if (!itself || !ready || (frame === 1 && !over)) return undefined;
    if (frame === last && !guided()) return undefined;
    const now = show.current;
    now.wait = {
      left: STAYS[frame],
      turn: () => {
        if (frame === last) onClose();
        else setFrame((frame + 1) as Frame);
      },
    };
    return () => {
      now.wait = null;
    };
  }, [itself, ready, frame, last, over, guided, onClose, show]);

  // The picture keeps clear of the words: beside them on a wide page, over them on a tall one.
  useLayoutEffect(() => {
    const measure = () => {
      const [w, b] = [words.current, strip.current].map(el => el?.getBoundingClientRect());
      if (!w || !b) return;
      const { innerWidth, innerHeight } = globalThis;
      const tall = innerWidth <= 820 && innerHeight > 500;
      show.current.room = tall
        ? { left: 0, bottom: Math.min(0.62, 1 - (w.top - 6) / innerHeight) }
        : { left: Math.min(0.42, (w.right + 10) / innerWidth), bottom: 0.1 };
    };
    measure();
    const eye = new ResizeObserver(measure);
    if (words.current) eye.observe(words.current);
    globalThis.addEventListener('resize', measure);
    return () => {
      eye.disconnect();
      globalThis.removeEventListener('resize', measure);
    };
  }, [show]);

  // Left and right turn the frames here and not the scenes; the space bar plays it again.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (covered || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'arrowright' || key === 'pagedown') turn(Math.min(last, frame + 1) as Frame);
      else if (key === 'arrowleft' || key === 'pageup') turn(Math.max(0, frame - 1) as Frame);
      else if (/^[1-4]$/.test(key)) turn(Math.min(last, Number(key) - 1) as Frame);
      else if (key === '[' || key === 'х') onStep(-1);
      else if (key === ']' || key === 'ъ') onStep(1);
      else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) turn(1);
      else return;
      onTouch();
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    globalThis.addEventListener('keydown', onKey, true);
    return () => globalThis.removeEventListener('keydown', onKey, true);
  });

  const page = (i: Frame) => `study__page${i === frame ? ' is-on' : ''}`;
  const lines = told.does.map((text, i) => {
    const state = over || i < line ? 'is-said' : i === line && ready ? 'is-now' : 'is-to-come';
    return (
      <li key={text} className={state}>
        {text}
      </li>
    );
  });

  return (
    <section
      className={`study${ready ? ' is-ready' : ''}${frame === 3 ? ' is-photo' : ''}`}
      aria-label={species.ru}
      onPointerDown={onTouch}
      onWheel={e => {
        const by = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        const now = performance.now();
        const fresh = now > rolled.current;
        if (Math.abs(by) < 4) return;
        rolled.current = now + 260;
        if (!fresh) return;
        const to = Math.max(0, Math.min(last, frame + Math.sign(by))) as Frame;
        onTouch();
        if (to !== frame) turn(to);
      }}
    >
      {shot && <ShotView shot={shot} on={frame === 3} />}
      <div
        className="study__sight"
        role="presentation"
        onPointerDown={e => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const { x, y } = show.current.spin;
          drag.current = { x: e.clientX, y: e.clientY, at: performance.now(), sx: x, sy: y };
        }}
        onPointerMove={e => {
          const d = drag.current;
          if (!d || frame === 3) return;
          const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
          if (Math.hypot(dx, dy) < 6) return;
          setItself(false);
          const reach = Math.min(620, globalThis.innerWidth);
          show.current.spin = {
            x: Math.max(-1.35, Math.min(0.55, d.sx - (dx / reach) * 1.9)),
            y: Math.max(-0.1, Math.min(0.55, d.sy + (dy / reach) * 1.2)),
          };
        }}
        onPointerUp={e => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
          const quick = performance.now() - d.at < 260;
          // A flick of the finger turns the frame, a slow stroke turns the stage.
          if (
            quick &&
            e.pointerType !== 'mouse' &&
            Math.abs(dx) > 44 &&
            Math.abs(dx) > Math.abs(dy)
          )
            turn(Math.max(0, Math.min(last, frame - Math.sign(dx))) as Frame);
          else if (Math.hypot(dx, dy) < 6) {
            if (frame === 0) onTap();
            else turn(frame);
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      />
      <div className="study__shade" />

      <div className="study__words" ref={words}>
        <header>
          <h2>
            {species.ru}
            {entry && <Seal entry={entry} />}
          </h2>
          <p className="study__sci">{species.sci}</p>
        </header>
        <div className="study__frame" aria-live="polite">
          <div className={page(0)} aria-hidden={frame !== 0}>
            <p className="study__is">{told.is}</p>
            <p>{story.tell}</p>
            {story.doubt && <p className="study__doubt">{story.doubt}</p>}
            {story.rare && <p className="study__rare">{story.rare}</p>}
          </div>
          <div className={page(1)} aria-hidden={frame !== 1}>
            <ol className="study__does">{lines}</ol>
            {told.but && <p className={`study__but${over ? ' is-said' : ''}`}>{told.but}</p>}
          </div>
          <div className={page(2)} aria-hidden={frame !== 2}>
            <p className="study__help">{told.help}</p>
          </div>
          {shot && (
            <div className={page(3)} aria-hidden={frame !== 3}>
              <p className="study__is">{shot.tell}</p>
              <p>
                Фотоловушка {shot.camera}, {stampOf(shot)}. Снимок: Every1Counts.
              </p>
            </div>
          )}
        </div>
        <p className="study__do">
          {species.voice !== 'none' && (
            <button type="button" onClick={onSing}>
              Послушать
            </button>
          )}
          <button type="button" aria-pressed={held} onClick={onHold}>
            {held ? 'Отпустить вид' : 'Взять вид с собой'}
          </button>
          {!!clips && (
            <button type="button" onClick={onFilm}>
              На плёнке: {plural(clips, 'клип', 'клипа', 'клипов')}
            </button>
          )}
          {entry && (
            <button type="button" onClick={onBook}>
              К Красной книге
            </button>
          )}
          <button type="button" className="is-quiet" onClick={frame === 3 ? onShots : onNotes}>
            {frame === 3 ? 'Все снимки' : 'Откуда это'}
          </button>
        </p>
      </div>

      <div className="study__strip" ref={strip} role="group" aria-label="Кадры">
        {FRAMES.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-current={i === frame ? 'step' : undefined}
            onClick={() => turn(i as Frame)}
          >
            <canvas
              {...PICTURE}
              aria-hidden="true"
              ref={el => {
                show.current.pictures[i] = el;
              }}
            />
            <span>{name}</span>
            {i === 1 && (
              <i
                ref={el => {
                  show.current.bar = el;
                }}
              />
            )}
          </button>
        ))}
        {shot && (
          <button
            type="button"
            aria-current={frame === 3 ? 'step' : undefined}
            onClick={() => turn(3)}
          >
            <img src={pictureOf(shot, true)} alt="" draggable={false} />
            <span>Снимок</span>
          </button>
        )}
      </div>

      <nav className="study__next" aria-label="Соседние виды">
        {near.map((s, i) => (
          <button
            key={s.id}
            type="button"
            aria-label={`${i ? 'Следующий' : 'Предыдущий'} вид: ${s.ru}`}
            onClick={() => onStep(i ? 1 : -1)}
          >
            {!i && <b aria-hidden="true" />}
            <span>{s.ru}</span>
            {!!i && <b aria-hidden="true" />}
          </button>
        ))}
      </nav>
    </section>
  );
}
