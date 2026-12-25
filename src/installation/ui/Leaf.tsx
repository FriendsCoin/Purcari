/**
 * The words of an open point. They lie on the scene itself, held to the flower by a
 * hairline; where they go is up to the scene, once a frame.
 */

import { useState } from 'react';
import type { Story } from '../stories';
import type { LeafNodes } from './leafNodes';

export function Leaf({
  story,
  nodes,
  held,
  canSing,
  onHold,
  onSing,
  onNotes,
  onClose,
  onHand,
}: {
  story: Story | null;
  nodes: React.MutableRefObject<LeafNodes>;
  held: boolean;
  canSing: boolean;
  onHold: (species: number) => void;
  onSing: (story: Story) => void;
  onNotes: () => void;
  onClose: () => void;
  /** The hand is on one of its buttons, which the canvas under them cannot see. */
  onHand: (at: { x: number; y: number }) => void;
}) {
  // Its words stay while they fade.
  const [last, setLast] = useState(story);
  if (story && story !== last) setLast(story);
  const s = story ?? last;
  return (
    <div className={`leaf-layer${story ? ' is-open' : ''}`}>
      <svg className="leaf-line" aria-hidden="true">
        <path
          ref={el => {
            nodes.current.line = el;
          }}
        />
      </svg>
      {['00', '06', '12', '18'].map((h, i) => (
        <span
          key={h}
          className="leaf-mark"
          aria-hidden="true"
          ref={el => {
            nodes.current.marks[i] = el;
          }}
        >
          {h}
        </span>
      ))}
      <span
        className="leaf-says"
        aria-hidden="true"
        ref={el => {
          nodes.current.says = el;
        }}
      />
      <section
        className="leaf"
        aria-live="polite"
        aria-hidden={!story}
        onPointerMove={e => onHand({ x: e.clientX, y: e.clientY })}
        ref={el => {
          nodes.current.leaf = el;
        }}
      >
        {s && (
          <div key={s.key} className="leaf__words">
            <h2>{s.name}</h2>
            {s.also && <p className={s.latin ? 'leaf__sci' : 'leaf__also'}>{s.also}</p>}
            <p className="leaf__tell">{s.tell}</p>
            {s.doubt && <p className="leaf__doubt">{s.doubt}</p>}
            {s.rare && <p className="leaf__rare">{s.rare}</p>}
            <p className="leaf__do">
              {canSing && (
                <button type="button" disabled={!story} onClick={() => onSing(s)}>
                  Послушать
                </button>
              )}
              {s.species !== undefined && (
                <button
                  type="button"
                  disabled={!story}
                  aria-pressed={held}
                  onClick={() => onHold(s.species ?? -1)}
                >
                  {held ? 'Показать всех' : 'Оставить только этот вид'}
                </button>
              )}
              {s.leads === 'notes' && (
                <button type="button" disabled={!story} onClick={onNotes}>
                  Откуда эти данные
                </button>
              )}
              <button type="button" disabled={!story} onClick={onClose}>
                Закрыть
              </button>
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
