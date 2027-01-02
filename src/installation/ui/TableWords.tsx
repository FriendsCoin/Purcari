/**
 * The words round the light table: who is under the hand, and below the strips what they are
 * cut by and which of them are left.
 */

import type { Archive } from '../data';
import { CLIPS, someone } from '../film/clips';
import { stampOf } from '../film/cuts';
import { whereIs } from '../film/places';
import { leftOf, type By, type Left, type Strip } from '../film/table';

const CUT: Array<[By, string]> = [
  ['month', 'по месяцам'],
  ['who', 'по видам'],
  ['camera', 'по камерам'],
  ['hour', 'по часам'],
];
const LEFT: Array<[Left, string]> = [
  ['all', 'всё'],
  ['day', 'днём'],
  ['night', 'ночью'],
  ['print', 'со снимком'],
];

export function TableWords({
  archive,
  strips,
  by,
  left,
  only,
  pointed,
  covered,
  onBy,
  onLeft,
  onOnly,
  onThread,
  onClose,
}: {
  archive: Archive;
  strips: Strip[];
  by: By;
  left: Left;
  /** One strip has been taken from among the rest. */
  only: Strip | null;
  /** The clip under the hand, or the leader of a strip, or neither. */
  pointed: { clip: number; strip: number };
  /** A frame from it has the window, or the notes do. */
  covered: boolean;
  onBy: (by: By) => void;
  onLeft: (left: Left) => void;
  onOnly: (key: string | null) => void;
  /** What is on the table goes into the scenes, and nothing else. */
  onThread: () => void;
  onClose: () => void;
}) {
  const count = strips.reduce((n, s) => n + s.clips.length, 0);
  const clip = pointed.clip >= 0 ? CLIPS[pointed.clip] : null;
  const strip = pointed.strip >= 0 ? strips[pointed.strip] : null;
  const home = archive.landscape?.chateau ?? null;
  return (
    <section
      className={`laid${covered ? ' is-covered' : ''}`}
      aria-label="Вся плёнка на столе"
      aria-hidden={covered || undefined}
    >
      <div className="laid__says" aria-live="polite">
        {clip ? (
          <>
            <h2>{someone(clip.who).ru}</h2>
            <p>
              {clip.tell}{' '}
              <span>
                {stampOf(clip)}, {whereIs(clip.camera, home)}.
              </span>
            </p>
          </>
        ) : strip && !only ? (
          <>
            <h2>{strip.name}</h2>
            <p>Нажмите, чтобы оставить на столе только эту ленту.</p>
          </>
        ) : (
          <>
            <h2>{only ? only.name : 'Вся плёнка'}</h2>
            <p>
              <span className="laid__mouse">
                Наведите на кадр, и он станет крупнее. Нажмите, чтобы войти.
              </span>
              <span className="laid__touch">Нажмите на кадр, чтобы войти.</span>
            </p>
          </>
        )}
      </div>
      <div className="laid__do">
        <div className="laid__row" role="group" aria-label="Как разрезать плёнку">
          <span>Разрезать</span>
          {CUT.map(([key, name]) => (
            <button key={key} type="button" aria-pressed={by === key} onClick={() => onBy(key)}>
              {name}
            </button>
          ))}
        </div>
        <div className="laid__row" role="group" aria-label="Что оставить на столе">
          <span>Оставить</span>
          {LEFT.map(([key, name]) => (
            <button key={key} type="button" aria-pressed={left === key} onClick={() => onLeft(key)}>
              {name} <small>{leftOf(key)}</small>
            </button>
          ))}
        </div>
        <div className="laid__row laid__row--go">
          {only && (
            <button type="button" className="laid__back" onClick={() => onOnly(null)}>
              Вернуть все ленты
            </button>
          )}
          <button type="button" className="act-button" onClick={count ? onThread : onClose}>
            {only || left !== 'all' ? 'Пустить по сценам' : 'Смотать плёнку'}
          </button>
        </div>
      </div>
    </section>
  );
}
