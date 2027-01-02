/**
 * What is said of the film while it goes through a scene: first who is in the gate and where
 * on the estate it was taken, and last in what order the frames come.
 */

import type { Archive, Species } from '../data';
import { CLIPS, someone } from '../film/clips';
import { stampOf, type Cut } from '../film/cuts';
import { whereIs } from '../film/places';
import { hasPrint, printsOf } from '../film/prints';
import { type By } from '../film/table';
import { Ruler } from './Ruler';
import { Where } from './Where';

export function FilmWords({
  archive,
  cut,
  frames,
  clip,
  by = null,
  held = null,
  missing = false,
  roll = null,
  leaving = false,
  onLet,
  onStep,
  onEnter,
  onPrint,
  onSeek,
  onTable,
}: {
  archive: Archive;
  cut: Cut;
  /** Clips that are on the film now, in their order. */
  frames: number[];
  /** The one in the gate. */
  clip: number;
  /** What it is cut by here. */
  by?: By | null;
  /** The species in hand. */
  held?: Species | null;
  /** No camera has caught it on film. */
  missing?: boolean;
  /** What has been put on it from the light table, in words. */
  roll?: string | null;
  /** The scene is on its way out, and its words with it. */
  leaving?: boolean;
  onLet?: () => void;
  onStep?: (by: -1 | 1) => void;
  onEnter?: () => void;
  /** To the photograph made from this frame, or from the nearest that has one. */
  onPrint?: () => void;
  /** To a place on the film. */
  onSeek?: (place: number) => void;
  /** All of it is to be laid on the light table. */
  onTable?: () => void;
}) {
  const Title = leaving ? 'p' : 'h1';
  const c = CLIPS[clip];
  const home = archive.landscape?.chateau ?? null;
  const who = someone(c.who);
  return (
    <>
      <Title className="caption__title film__title">{who.ru}</Title>
      <div className="film" aria-live="off">
        <Where archive={archive} camera={c.camera} />
        <div>
          <p className="film__tell">{c.tell}</p>
          <p className="film__place">Снято здесь: {whereIs(c.camera, home)}.</p>
          <p className="film__stamp">
            {stampOf(c)}, камера&nbsp;{c.camera}
          </p>
        </div>
      </div>
      <div className="film__do">
        <button type="button" className="act-button" onClick={onEnter} disabled={leaving}>
          Войти в кадр
        </button>
        {printsOf(frames).length > 0 && (
          <button type="button" className="film__print" onClick={onPrint} disabled={leaving}>
            {hasPrint(clip) ? (
              <>
                Проявить<span>&nbsp;снимок</span>
              </>
            ) : (
              'К снимкам'
            )}
          </button>
        )}
        <button type="button" className="film__spread" onClick={onTable} disabled={leaving}>
          Разложить всю
        </button>
      </div>
      <div className="film__reel caption__turn">
        <button
          type="button"
          onClick={() => onStep?.(-1)}
          disabled={leaving}
          aria-label="Предыдущий кадр"
          title="Предыдущий кадр  [ "
        >
          ‹
        </button>
        <Ruler frames={frames} clip={clip} by={by} disabled={leaving} onSeek={onSeek} />
        <button
          type="button"
          onClick={() => onStep?.(1)}
          disabled={leaving}
          aria-label="Следующий кадр"
          title="Следующий кадр  ] "
        >
          ›
        </button>
      </div>
      <p className="film__line">
        {roll ? (
          `На плёнке только ${roll}.`
        ) : !held ? (
          <>
            <b>{cut.title}.</b> <i>{cut.line}</i>
          </>
        ) : missing ? (
          `${held.ru}: на плёнке этого вида нет, поэтому она идёт целиком.`
        ) : (
          `${held.ru}: из всей плёнки только этот вид.`
        )}
        {(held || roll) && (
          <button type="button" className="film__let" onClick={onLet} disabled={leaving}>
            {roll ? 'Вернуть всю' : 'Отпустить вид'}
          </button>
        )}
      </p>
    </>
  );
}
