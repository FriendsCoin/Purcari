/**
 * Projects labels onto the DOM each frame and keeps them out of each other's way
 * and out of the interface's. Touches only styles, never React state.
 */

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import type { Label } from '../labels';

export type LabelNodes = Map<string, HTMLElement>;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  /** Box in the lower left the caption occupies. */
  captionWidth: number;
  captionHeight: number;
}

interface Shown {
  w: number;
  h: number;
  level: number;
}

export function Labels({
  labels,
  nodes,
  progress,
  insets,
}: {
  labels: Label[];
  nodes: React.MutableRefObject<LabelNodes>;
  progress: React.MutableRefObject<number>;
  insets: React.MutableRefObject<Insets>;
}) {
  const { camera, size } = useThree();
  const v = useRef(new Vector3()).current;
  const seen = useRef(new Map<HTMLElement, Shown>()).current;

  useFrame((_, delta) => {
    const ready = progress.current >= 0.9;
    const taken: Array<[number, number, number, number]> = [];
    const m = insets.current;
    for (const label of labels) {
      const el = nodes.current.get(label.id);
      if (!el) continue;
      let box = seen.get(el);
      if (!box || box.w === 0) {
        box = { w: el.offsetWidth, h: el.offsetHeight, level: 0 };
        seen.set(el, box);
      }
      v.set(...label.at).project(camera);
      const px = (v.x * 0.5 + 0.5) * size.width;
      const py = (0.5 - v.y * 0.5) * size.height;
      const x0 = label.align === 'center' ? px - box.w / 2 : px + 8;
      const y0 = py - box.h / 2;
      const x1 = x0 + box.w;
      const y1 = y0 + box.h;
      const clear =
        ready &&
        v.z < 1 &&
        x0 > 12 &&
        x1 < size.width - m.right &&
        y0 > m.top &&
        y1 < size.height - m.bottom &&
        !(x0 < m.captionWidth && y1 > size.height - m.captionHeight) &&
        !taken.some(([a, b, c, d]) => x0 < c + 8 && x1 > a - 8 && y0 < d + 3 && y1 > b - 3);
      if (clear) taken.push([x0, y0, x1, y1]);
      box.level += ((clear ? 1 : 0) - box.level) * (1 - Math.exp(-delta * 7));
      el.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
      el.style.opacity = box.level.toFixed(2);
      el.style.visibility = box.level < 0.02 ? 'hidden' : 'visible';
    }
  });

  return null;
}
