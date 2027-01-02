/** A camera's place on a surveyor's drawing of the valley, and the way to it from the château. */

import { PLACES } from '../film/places';
import { surveyOf } from '../film/survey';
import type { Archive } from '../data';

export function Where({ archive, camera }: { archive: Archive; camera: string }) {
  const { landscape, projection } = archive;
  const plan = surveyOf(projection, landscape);
  const place = PLACES[camera];
  const home = landscape?.chateau;
  const [hx, hy] = home ? plan.to(home.lat, home.lng) : [0, 0];
  const [x, y] = place ? plan.to(place.lat, place.lng) : [hx, hy];
  return (
    <svg
      className="where"
      viewBox={`0 0 ${plan.width} ${plan.height.toFixed(1)}`}
      aria-hidden="true"
      focusable="false"
    >
      <path className="where__vines" d={plan.vines} />
      {plan.lines.map(l => (
        <path key={l.d} className={l.heavy ? 'is-heavy' : undefined} d={l.d} />
      ))}
      <path className="where__river" d={plan.river} />
      {Object.entries(PLACES).map(([id, p]) => {
        const [cx, cy] = plan.to(p.lat, p.lng);
        return id === camera ? null : (
          <circle key={id} className="where__other" cx={cx} cy={cy} r={1.3} />
        );
      })}
      {home && (
        <>
          <path className="where__way" d={`M${hx} ${hy}L${x} ${y}`} />
          <path className="where__home" d={`M${hx - 3} ${hy + 2.4}v-3.4l3-2.6l3 2.6v3.4z`} />
        </>
      )}
      {place && (
        <g key={camera}>
          <circle className="where__ring" cx={x} cy={y} r={3} />
          <circle className="where__here" cx={x} cy={y} r={2.6} />
        </g>
      )}
    </svg>
  );
}
