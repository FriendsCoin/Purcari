/**
 * What is said of the film while it goes through a scene: first who is in the gate and where
 * on the estate it was taken, and last in what order the frames come.
 */

import type { Archive, Species } from '../data';
import { CLIPS, someone } from '../film/clips';
import { stampOf, type Cut } from '../film/cuts';
import { whereIs } from '../film/places';
import { hasPrint, printsOf } from '../film/prints';
import { Where } from './Where';

export function FilmWords({
  archive,
  cut,
  frames,
  clip,
  held = null,
  missing = false,
  leaving = false,
  onLet,
  onStep,
  onEnter,
  onPrint,
}: {
  archive: Archive;
  cut: Cut;
  /** Clips that are on the film now, in their order. */
  frames: number[];
  /** The one in the gate. */
  clip: number;
  /** The species in hand. */
  held?: Species | null;
  /** No camera has caught it on film. */
  missing?: boolean;
  /** The scene is on its way out, and its words with it. */
  leaving?: boolean;
  onLet?: () => void;
  onStep?: (by: -1 | 1) => void;
  onEnter?: () => void;
  /** To the photograph made from this frame, or from the nearest that has one. */
  onPrint?: () => void;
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
            {hasPrint(clip) ? 'Проявить снимок' : 'К снимкам'}
          </button>
        )}
        <span className="caption__turn">
          <button
            type="button"
            onClick={() => onStep?.(-1)}
            disabled={leaving}
            aria-label="Предыдущий кадр"
            title="Предыдущий кадр  [ "
          >
            ‹
          </button>
          <small>
            {frames.indexOf(clip) + 1} из {frames.length}
          </small>
          <button
            type="button"
            onClick={() => onStep?.(1)}
            disabled={leaving}
            aria-label="Следующий кадр"
            title="Следующий кадр  ] "
          >
            ›
          </button>
        </span>
      </div>
      <p className="film__line">
        {!held ? (
          <>
            <b>{cut.title}.</b> <i>{cut.line}</i>
          </>
        ) : missing ? (
          `${held.ru}: на плёнке этого вида нет, поэтому она идёт целиком.`
        ) : (
          `${held.ru}: из всей плёнки только этот вид.`
        )}
        {held && (
          <button type="button" className="film__let" onClick={onLet} disabled={leaving}>
            Отпустить вид
          </button>
        )}
      </p>
    </>
  );
}
