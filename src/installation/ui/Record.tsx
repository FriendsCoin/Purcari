/** One grain, read back: what it was, where, when, and how it was recorded. */

import { clock, formatDate, nf, type Archive } from '../data';

export function Record({
  archive,
  index,
  held,
  sound,
  onHold,
  onSing,
  onClose,
}: {
  archive: Archive;
  index: number;
  held: boolean;
  sound: boolean;
  onHold: () => void;
  onSing: () => void;
  onClose: () => void;
}) {
  const s = archive.species[archive.sp[index]];
  const station = archive.stations[archive.st[index]];
  const seen = archive.src[index] === 1;
  const max = Math.max(...s.hours);
  const hour = Math.floor(archive.minute[index] / 60);
  return (
    <aside className="record" role="dialog" aria-label={s.ru}>
      <button type="button" className="x" onClick={onClose} aria-label="Закрыть">
        ×
      </button>
      <p className="record__how">{seen ? 'Увидено фотоловушкой' : 'Услышано микрофоном'}</p>
      <h2>{s.ru}</h2>
      <p className="record__sci">{s.sci}</p>
      <p className="record__when">
        {formatDate(archive, archive.day[index])}, {clock(archive.minute[index])}. Станция{' '}
        {station.id}, {station.alt} м.
      </p>
      <div
        className="record__hours"
        role="img"
        aria-label={`Чаще всего в ${s.hours.indexOf(max)} ч`}
      >
        {s.hours.map((n, h) => (
          <i
            key={h}
            className={h === hour ? 'now' : ''}
            style={{ height: `${Math.max(3, (n / max) * 100)}%` }}
            title={`${clock(h * 60)} — ${n}`}
          />
        ))}
      </div>
      <p className="record__of">
        {s.count === 1
          ? 'Единственная запись этого вида.'
          : `Одна из ${nf.format(s.count)} записей вида; столбики — в какие часы.`}
      </p>
      {s.doubtful && (
        <p className="record__doubt">
          В августе этой птицы здесь быть не должно. Скорее всего, программа распознавания ошиблась.
        </p>
      )}
      {s.iucn === 'VU' && <p className="record__rare">Уязвимый вид по списку МСОП.</p>}
      {s.iucn === 'NT' && (
        <p className="record__rare">Близок к уязвимому положению по списку МСОП.</p>
      )}
      <div className="record__do">
        <button type="button" onClick={onHold} aria-pressed={held}>
          {held ? 'Показать всех' : 'Оставить только этот вид'}
        </button>
        {!seen && sound && (
          <button type="button" onClick={onSing}>
            Послушать
          </button>
        )}
      </div>
    </aside>
  );
}
