/** One real photograph over the whole window, dissolving into the dark where the words are. */

import { useState, type CSSProperties } from 'react';
import { pictureOf } from '../shotFiles';
import type { Shot } from '../shots';

export function ShotView({ shot, on }: { shot: Shot; on: boolean }) {
  const [there, setThere] = useState(false);
  const [x, y] = shot.eye;
  const place = {
    '--x': x,
    '--y': y,
    '--face': shot.face,
    '--near': shot.near,
    '--wide': shot.wide,
  } as CSSProperties;
  return (
    <div className={`shot${on ? ' is-on' : ''}${there ? ' is-there' : ''}`} style={place}>
      {/* The same picture far out of focus, until the sharp one is here and around it after. */}
      <img className="shot__haze" src={pictureOf(shot, true)} alt="" />
      <div className="shot__view">
        <img
          src={pictureOf(shot)}
          alt={on ? `${shot.ru}. ${shot.tell}` : ''}
          decoding="async"
          onLoad={() => setThere(true)}
        />
      </div>
    </div>
  );
}
