/** How to drive the piece, and what to know before quoting a number from it. */

import type { Archive } from '../data';

export function Notes({ archive, onClose }: { archive: Archive; onClose: () => void }) {
  const m = archive.meta;
  const keys: Array<[string, string]> = [
    ['Потянуть сцену', 'повернуть взгляд'],
    ['Нажать на птицу или глаза', 'прочитать запись'],
    ['← →, колесо, 1–8', 'сменить сцену'],
    ['D', 'книга записей'],
    ['S', 'звук'],
    ['Пробел', 'автопоказ'],
    ['Esc', 'закрыть, затем снять фильтры'],
  ];
  return (
    <div className="notes" role="dialog" aria-label="О работе" onClick={onClose}>
      <div className="notes__page" onClick={e => e.stopPropagation()}>
        <button type="button" className="x" onClick={onClose} aria-label="Закрыть">
          ×
        </button>
        <section>
          <h2>Управление</h2>
          <dl>
            {keys.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>О данных</h2>
          <p>
            Записи сети Every1Counts, 29 мая – 16 августа 2025 года. {m.camera} снимков с
            фотоловушек и {m.acoustic} голосов, которые распознала программа BirdNET. Следов
            проверки орнитологом в выгрузке нет, поэтому {m.doubtful} видов помечены как
            сомнительные.
          </p>
          <p>
            Время местное. В исходных файлах часы стоят на UTC+1: только тогда козодои поют ночью, а
            щурки днём. Поправку стоит подтвердить у Every1Counts.
          </p>
          <p>
            Звук есть лишь за две недели, это граница выгрузки, а не поведение птиц. Микрофон слушал
            первые десять минут каждого часа, камеры ждали непрерывно, поэтому числа двух сетей
            между собой не сравниваются.
          </p>
          <p>Голоса синтезированы: записей в архиве нет, есть имена и минуты.</p>
          <p>
            Озеро ночных сцен и слои почвы под макетом придуманы. Фазы луны в «Лете» настоящие, за
            2025 год. В «Мере» уровень в бокале равен индексу Шеннона, а слои вина показывают доли
            видов на снимках.
          </p>
        </section>
        <section>
          <h2>Источники</h2>
          <p>
            Земля: Sentinel-2 cloudless 2016, EOX IT Services GmbH (содержит изменённые данные
            Copernicus Sentinel, CC BY 4.0). Рельеф: Terrain Tiles, Mapzen и AWS, увеличен втрое.
            Карта: © участники OpenStreetMap, ODbL. Шато построено по фотографиям, это подобие, а
            не обмер. Леса, лозы и дома стоят по карте, отдельные деревья придуманы. Шрифт вывески:
            Monsieur La Doulaise, OFL.
          </p>
        </section>
      </div>
    </div>
  );
}
