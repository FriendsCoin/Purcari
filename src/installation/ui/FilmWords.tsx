/** What is said of the film while it goes through a scene: of the cut, and of the frame in the gate. */

import type { Species } from '../data';
import { CLIPS, someone } from '../film/clips';
import { stampOf, type Cut } from '../film/cuts';

export function FilmWords({
  cut,
  frames,
  clip,
  held = null,
  missing = false,
  leaving = false,
  onLet,
  onStep,
  onEnter,
}: {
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
}) {
  const Title = leaving ? 'p' : 'h1';
  const c = CLIPS[clip];
  const who = someone(c.who);
  return (
    <>
      <Title className="caption__title">{cut.title}</Title>
      <p className="caption__line film__line">
        {!held
          ? cut.line
          : missing
            ? `${held.ru}: на плёнке этого вида нет, поэтому она идёт целиком.`
            : `${held.ru}: из всей плёнки только этот вид.`}
        {held && (
          <button type="button" className="film__let" onClick={onLet} disabled={leaving}>
            Отпустить вид
          </button>
        )}
      </p>
      <div className="film" aria-live="off">
        <p className="film__who">
          {who.ru}
          {who.sci && <em>{who.sci}</em>}
        </p>
        <p className="film__tell">{c.tell}</p>
        <p className="film__stamp">
          {stampOf(c)}, камера {c.camera}
        </p>
      </div>
      <div className="film__do">
        <button type="button" className="act-button" onClick={onEnter} disabled={leaving}>
          Войти в кадр
        </button>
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
    </>
  );
}
