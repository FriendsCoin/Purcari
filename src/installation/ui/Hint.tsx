import type { Gesture } from '../engine/Scene';

interface HintProps {
  gesture: Gesture;
  text: string;
}

/** The one thing to do in a chapter: the gesture itself, moving, and its name. */
export function Hint({ gesture, text }: HintProps): JSX.Element {
  return (
    <>
      <span className={`gesture gesture--${gesture}`}>
        <span className="gesture__track" />
        <span className="gesture__ring" />
        <span className="gesture__finger" />
      </span>
      <span className="hint__text">{text}</span>
    </>
  );
}
