/**
 * The ledger: the same archive as tables and dials. It opens over the scene and
 * steers it — hovering a row isolates those grains, the filters apply to every act.
 */

import { useMemo, useState } from 'react';
import type { Act } from '../acts';
import { clock, dateOf, nf, plural, skyOf, type Archive, type Species } from '../data';
import { SITE_RU, harvest } from '../layouts';
import { CATEGORY, redOf, type RedEntry } from '../red';
import { Seal } from './Seal';

export interface Filters {
  kind: number;
  window: [number, number];
}

interface Props {
  archive: Archive;
  act: Act;
  filters: Filters;
  onFilters: (f: Filters) => void;
  /** Transient emphasis while hovering or focusing a row. */
  onPeek: (what: { species?: number; station?: number } | null) => void;
  /** Isolates a species in every act. */
  onHold: (species: number) => void;
  held: number;
  onPlaySummer: () => void;
  onClose: () => void;
}

const FULL: [number, number] = [0, 1440];

function HourRange({
  archive,
  value,
  onChange,
}: {
  archive: Archive;
  value: [number, number];
  onChange: (v: [number, number]) => void;
}) {
  const heard = Math.max(...archive.hourly.audio);
  const seen = Math.max(...archive.hourly.camera);
  const [rise, set] = skyOf(archive);
  const lit = (h: number) => (h + 1) * 60 > value[0] && h * 60 < value[1];
  const x = (m: number) => `${(m / 1440) * 100}%`;
  const row = (series: number[], max: number, tone: string, name: string) => (
    <div
      className="hours__row"
      role="img"
      aria-label={`${name}: пик в ${series.indexOf(max)} ч, ${max} записей`}
    >
      {series.map((n, h) => (
        <i
          key={h}
          className={`${tone}${lit(h) ? '' : ' is-out'}`}
          style={{ height: `${Math.max(2, (n / max) * 100)}%` }}
          title={`${clock(h * 60)} — ${n}`}
        />
      ))}
    </div>
  );
  return (
    <div className="hours">
      <div className="hours__key">
        <span className="k-heard">Услышано</span>
        <span className="k-seen">Увидено</span>
        <span>каждая сеть в своём масштабе</span>
      </div>
      <div className="hours__plot">
        <b style={{ left: 0, width: x(rise) }} />
        <b style={{ left: x(set), right: 0 }} />
        {row(archive.hourly.audio, heard, 'heard', 'Услышано по часам')}
        {row(archive.hourly.camera, seen, 'seen', 'Увидено по часам')}
      </div>
      <div className="hours__axis">
        {[0, 6, 12, 18, 24].map(h => (
          <span key={h}>{h}</span>
        ))}
      </div>
      <div className="hours__range">
        <input
          type="range"
          min={0}
          max={1380}
          step={30}
          value={value[0]}
          aria-label="С какого часа"
          onChange={e => onChange([Math.min(Number(e.target.value), value[1] - 60), value[1]])}
        />
        <input
          type="range"
          min={60}
          max={1440}
          step={30}
          value={value[1]}
          aria-label="До какого часа"
          onChange={e => onChange([value[0], Math.max(Number(e.target.value), value[0] + 60)])}
        />
      </div>
      <p className="hours__say">
        {value[0] === 0 && value[1] === 1440
          ? 'Показаны все сутки'
          : `Показано ${clock(value[0])} – ${value[1] === 1440 ? '24:00' : clock(value[1])}`}
      </p>
    </div>
  );
}

function StationTable({ archive, onPeek }: Pick<Props, 'archive' | 'onPeek'>) {
  const rows = archive.stations.map((s, i) => ({ s, i })).sort((a, b) => b.s.total - a.s.total);
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Станция</th>
          <th>Услышано</th>
          <th>Увидено</th>
          <th>Видов</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ s, i }) => (
          <tr
            key={s.id}
            tabIndex={0}
            onMouseEnter={() => onPeek({ station: i })}
            onMouseLeave={() => onPeek(null)}
            onFocus={() => onPeek({ station: i })}
            onBlur={() => onPeek(null)}
          >
            <td>
              {s.id}
              <small>
                {s.status === 'lost'
                  ? `потеряна, ${s.since}`
                  : s.status === 'moved'
                    ? `перенесена, ${s.since}`
                    : `${s.alt} м`}
              </small>
            </td>
            <td>{s.audio ? nf.format(s.audio) : '–'}</td>
            <td>{s.camera || '–'}</td>
            <td>{s.richness || '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function SpeciesTable({
  archive,
  onPeek,
  onHold,
  held,
  first,
}: Pick<Props, 'archive' | 'onPeek' | 'onHold' | 'held'> & {
  /** Opened at the Red Book it lists the protected ones first of all. */
  first: boolean;
}) {
  const [query, setQuery] = useState('');
  const [guarded, setGuarded] = useState(first);
  const red = useMemo(() => new Map(redOf(archive).map(e => [e.species.id, e])), [archive]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    // In the order of the Red Book, when it is the Red Book that is asked for.
    const from = guarded ? redOf(archive).map(e => e.species) : archive.species;
    return from.filter(
      s => !q || s.ru.toLowerCase().includes(q) || s.sci.toLowerCase().includes(q)
    );
  }, [archive, query, guarded]);
  const mark = (s: Species) => {
    const entry = red.get(s.id);
    if (s.doubtful) return <b className="is-doubt">под сомнением</b>;
    return entry ? <b className="is-rare">{CATEGORY[entry.cat]}</b> : null;
  };
  const whole = archive.meta.species;
  return (
    <>
      <h3>
        {list.length < whole
          ? `${list.length} из ${plural(whole, 'вида', 'видов', 'видов')}`
          : plural(whole, 'вид', 'вида', 'видов')}
      </h3>
      <input
        className="search"
        type="search"
        placeholder="Найти вид"
        value={query}
        onChange={e => setQuery(e.target.value)}
        aria-label="Найти вид"
      />
      <button
        type="button"
        className="guarded"
        aria-pressed={guarded}
        onClick={() => setGuarded(v => !v)}
      >
        Только под охраной: {red.size}
      </button>
      <ul className="species">
        {list.map(s => (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={held === s.id}
              onClick={() => onHold(s.id)}
              onMouseEnter={() => onPeek({ species: s.id })}
              onMouseLeave={() => onPeek(null)}
              onFocus={() => onPeek({ species: s.id })}
              onBlur={() => onPeek(null)}
            >
              <span>
                {s.ru}
                {red.has(s.id) && <Seal entry={red.get(s.id) as RedEntry} />}
                <small>
                  <em>{s.sci}</em>
                  {mark(s)}
                </small>
              </span>
              <span className="n">{nf.format(s.count)}</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="none">Такого вида в архиве нет.</li>}
      </ul>
    </>
  );
}

function Days({ archive, onPlaySummer }: Pick<Props, 'archive' | 'onPlaySummer'>) {
  const max = Math.max(...archive.daily.map(d => d.audio + d.camera));
  const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return (
    <>
      <div
        className="days"
        role="img"
        aria-label="Записи по дням; звук есть только с 31 июля по 13 августа"
      >
        {archive.daily.map((d, i) => (
          <span
            key={d.date}
            title={`${day.format(dateOf(archive, i))}: услышано ${d.audio}, увидено ${d.camera}`}
          >
            <i className="heard" style={{ height: `${(d.audio / max) * 100}%` }} />
            <i
              className="seen"
              style={{ height: `${d.camera ? Math.max(3, (d.camera / max) * 100) : 0}%` }}
            />
          </span>
        ))}
      </div>
      <div className="days__axis">
        <span>29 мая</span>
        <span>16 августа</span>
      </div>
      <button type="button" className="act-button" onClick={onPlaySummer}>
        Проиграть лето по дням
      </button>
    </>
  );
}

const dec = (n: number) => n.toFixed(2).replace('.', ',');

/** The bunches as numbers, in the order they hang: from the river up. */
function Bunches({ archive, onPeek }: Pick<Props, 'archive' | 'onPeek'>) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Точка</th>
          <th>Шеннон</th>
          <th>Видов</th>
          <th>Записей</th>
        </tr>
      </thead>
      <tbody>
        {harvest(archive).map(({ station, index, kinds }) => {
          const s = archive.stations[station];
          return (
            <tr
              key={s.id}
              tabIndex={0}
              onMouseEnter={() => onPeek({ station })}
              onMouseLeave={() => onPeek(null)}
              onFocus={() => onPeek({ station })}
              onBlur={() => onPeek(null)}
            >
              <td>
                {s.id}
                <small>{s.alt} м</small>
              </td>
              <td>{kinds ? dec(index) : '–'}</td>
              <td>{kinds || '–'}</td>
              <td>{s.total ? nf.format(s.total) : '–'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Sites({ archive }: Pick<Props, 'archive'>) {
  return (
    <table className="table">
      <thead>
        <tr>
          <th>Площадка</th>
          <th>Шеннон</th>
          <th>Симпсон</th>
          <th>Видов</th>
        </tr>
      </thead>
      <tbody>
        {[...archive.sites]
          .sort((a, b) => b.shannon - a.shannon)
          .map(s => (
            <tr key={s.site}>
              <td>{SITE_RU[s.site] ?? s.site}</td>
              <td>{dec(s.shannon)}</td>
              <td>{dec(s.simpson)}</td>
              <td>{s.richness}</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

export function Ledger(props: Props) {
  const { archive, act, filters, onFilters, onClose } = props;
  const kinds: Array<[number, string]> = [
    [-1, 'Все'],
    [0, 'Птицы'],
    [1, 'Звери'],
  ];
  const changed =
    filters.kind !== -1 || filters.window[0] !== 0 || filters.window[1] !== 1440 || props.held >= 0;
  return (
    <aside className="ledger" aria-label="Книга записей">
      <header>
        <h2>Книга записей</h2>
        <button type="button" className="x" onClick={onClose} aria-label="Закрыть">
          ×
        </button>
      </header>
      <section>
        <div className="segment" role="group" aria-label="Кого показывать">
          {kinds.map(([k, name]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filters.kind === k}
              onClick={() => onFilters({ ...filters, kind: k })}
            >
              {name}
            </button>
          ))}
        </div>
        <HourRange
          archive={archive}
          value={filters.window}
          onChange={window => onFilters({ ...filters, window })}
        />
        {changed && (
          <button
            type="button"
            className="act-button"
            onClick={() => {
              onFilters({ kind: -1, window: FULL });
              if (props.held >= 0) props.onHold(props.held);
            }}
          >
            Показать всё
          </button>
        )}
      </section>
      <section>
        {['estate', 'land', 'map', 'stations'].includes(act.key) && <StationTable {...props} />}
        {act.key === 'season' && <Days {...props} />}
        {act.key === 'index' && (
          <>
            <Bunches {...props} />
            <h3>Соседние площадки сети</h3>
            <Sites archive={archive} />
          </>
        )}
        {['choir', 'tail', 'dial', 'red'].includes(act.key) && (
          <>
            <SpeciesTable key={act.key} {...props} first={act.key === 'red'} />
          </>
        )}
      </section>
    </aside>
  );
}
