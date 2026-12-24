/**
 * The score. Eight states of one archive, played through one night and day.
 *
 * Every act names an hour; the world runs forward to it, so the valley at sunrise
 * and the valley at dusk are the same shot with a day passed between them.
 */

import { nf, plural, type Archive } from './data';
import {
  layoutChoir,
  layoutDial,
  layoutEstate,
  layoutIndex,
  layoutLand,
  layoutSeason,
  layoutStations,
  layoutTail,
  type Layout,
  type LayoutContext,
} from './layouts';
import type { Stage } from './world';

export type ActKey =
  | 'estate'
  | 'land'
  | 'stations'
  | 'dial'
  | 'season'
  | 'choir'
  | 'tail'
  | 'index';

export interface Shot {
  eye: [number, number, number];
  at: [number, number, number];
  fov: number;
}

export interface Act {
  key: ActKey;
  title: string;
  /** One sentence. If it needs two, the picture is not doing its job. */
  line: (a: Archive) => string;
  figures: (a: Archive) => Array<[string, string]>;
  hour: number;
  stage: Stage;
  shot: Shot;
  /** Framing for a phone held upright, where the wide one would lose the subject. */
  tall?: Shot;
  /** Moves the subject clear of the caption: right, up, as shares of the frame. */
  shift: [number, number];
  /** Idle sway, radians; charts barely move. */
  sway: number;
  /** How far a visitor may swing the camera: yaw, pitch. */
  reach: [number, number];
  /** 0 grains of light, 1 birds and eyes. */
  creature: number;
  /** Amplitude of the flock's own motion, scene units. */
  drift: number;
  skyGain: number;
  build: (ctx: LayoutContext) => Layout;
}

const top10 = (a: Archive) =>
  Math.round((a.species.slice(0, 10).reduce((n, s) => n + s.count, 0) / a.meta.records) * 100);
const peak = (series: number[]) =>
  `${String(series.indexOf(Math.max(...series))).padStart(2, '0')}:00`;

export const ACTS: Act[] = [
  {
    key: 'estate',
    title: 'Живой архив',
    line: () =>
      'Каждая птица над прудом и каждая пара глаз в траве — одна настоящая запись лета 2025 года.',
    figures: a => [
      [nf.format(a.meta.records), 'записей'],
      [nf.format(a.meta.acoustic), 'услышано'],
      [nf.format(a.meta.camera), 'увидено'],
    ],
    hour: 21.05,
    stage: 'estate',
    shot: { eye: [2, 4.3, 71], at: [2, 11, 0], fov: 34 },
    shift: [0.17, 0],
    sway: 0.07,
    reach: [0.24, 0.1],
    creature: 1,
    drift: 5,
    skyGain: 1,
    build: layoutEstate,
  },
  {
    key: 'land',
    title: 'Долина',
    line: () =>
      'Стая поднимается там, где стоял микрофон; глаза светятся там, где сработала камера.',
    figures: a => [
      [String(a.stations.length), 'станций'],
      ['170 м', 'перепад до Днестра'],
      [
        plural(a.landscape?.vineyards.length ?? 0, 'участок', 'участка', 'участков').split(' ')[0],
        'участка лоз',
      ],
    ],
    hour: 6.2,
    stage: 'valley',
    shot: { eye: [-46, 25.5, 38], at: [6, 11.3, -2], fov: 41 },
    // Upright, the château has to stand under the sun for both to be seen.
    tall: { eye: [-34.8, 17.5, 1.3], at: [-2.7, 9, -15], fov: 54 },
    shift: [0.05, -0.015],
    sway: 0.16,
    reach: [0.7, 0.3],
    creature: 1,
    drift: 2.4,
    skyGain: 1,
    build: layoutLand,
  },
  {
    key: 'stations',
    title: 'Станции',
    line: () =>
      'Фонарь — один день станции, его высота — записи. Четыре станции потеряны, одна перенесена.',
    figures: a => {
      const best = [...a.stations].sort((x, y) => y.total - x.total)[0];
      return [
        [nf.format(best.total), `записей на ${best.id}`],
        [String(a.stations.filter(s => s.status === 'lost').length), 'потеряны'],
        [String(a.stations.filter(s => s.total === 0).length), 'не прислали ничего'],
      ];
    },
    hour: 21.2,
    stage: 'valley',
    shot: { eye: [-6, 24, 74], at: [-2, 11.5, 1], fov: 38 },
    shift: [0.12, -0.03],
    sway: 0.09,
    reach: [0.8, 0.3],
    creature: 0,
    drift: 0.12,
    skyGain: 1,
    build: layoutStations,
  },
  {
    key: 'dial',
    title: 'Сутки',
    line: () =>
      'Лепесток — час и голоса в нём, тычинка — снимки. Птицы вступают с восходом, звери уходят.',
    figures: a => [
      [peak(a.hourly.audio), 'пик голосов'],
      [peak(a.hourly.camera), 'пик зверей'],
      ['05:46', 'восход 4 августа'],
    ],
    hour: 22.8,
    stage: 'model',
    shot: { eye: [0, 37, 60], at: [0, 1, 2.5], fov: 40 },
    // Upright, the whole flower fits only from higher up.
    tall: { eye: [0, 62, 64], at: [0, 0, 1], fov: 46 },
    shift: [0.13, 0.05],
    sway: 0.12,
    reach: [1.2, 0.4],
    creature: 0,
    drift: 0.1,
    skyGain: 0.8,
    build: layoutDial,
  },
  {
    key: 'season',
    title: 'Лето',
    line: a =>
      `Виток — день в цвете своего неба, гребень — его записи. Камеры стояли всё лето, а звук в нашей выгрузке — только ${
        a.meta.acousticSpan[1] - a.meta.acousticSpan[0] + 1
      } дней.`,
    figures: a => [
      [String(a.meta.days), 'дней наблюдений'],
      [String(a.daily.filter(d => d.audio).length), 'дней со звуком'],
      [String(a.daily.filter(d => d.camera).length), 'дней с кадрами'],
    ],
    hour: 23.6,
    stage: 'lake',
    shot: { eye: [0, 32, 87], at: [0, 13.5, -2], fov: 42 },
    // Upright, there is height to look down from and no width to waste.
    tall: { eye: [0, 66, 118], at: [0, 5, 0], fov: 50 },
    shift: [0.145, 0],
    sway: 0.16,
    reach: [1.4, 0.4],
    creature: 0,
    drift: 0.1,
    skyGain: 1,
    build: layoutSeason,
  },
  {
    key: 'choir',
    title: 'Хор',
    line: a =>
      `${plural(a.meta.birds, 'вид', 'вида', 'видов')} птиц отлиты в стекле. Снизу вверх идут сутки: где фигура шире, в тот час вид пел чаще.`,
    figures: a => [
      [String(a.meta.birds), 'видов птиц'],
      [String(a.species[0].count), 'записей зеленушки'],
      [String(a.meta.mammals), 'видов зверей'],
    ],
    hour: 1.2,
    stage: 'lake',
    shot: { eye: [0, 12.5, 43], at: [0, 5, -16], fov: 42 },
    // Upright there is room for the loudest four.
    tall: { eye: [9, 12, 36], at: [9.5, 5, -16], fov: 42 },
    shift: [0.07, 0.04],
    sway: 0.1,
    reach: [0.7, 0.3],
    creature: 0.8,
    drift: 0.14,
    skyGain: 1,
    build: layoutChoir,
  },
  {
    key: 'tail',
    title: 'Редкие и мнимые',
    line: a =>
      `Десять видов дают ${top10(a)} % записей. Сомнительные виды оставлены только в отражении: над водой их нет.`,
    figures: a => [
      [String(a.species.filter(s => s.count === 1).length), 'видов встречены раз'],
      [String(a.meta.doubtful), 'видов под сомнением'],
      [
        String([...a.species].map(s => s.count).sort((x, y) => x - y)[a.species.length >> 1]),
        'записей — медиана',
      ],
    ],
    hour: 2.4,
    stage: 'lake',
    shot: { eye: [31, 8, 50], at: [-2, 4.6, -12], fov: 42 },
    tall: { eye: [27, 9, 50], at: [-5, 4, -8], fov: 48 },
    shift: [0.17, 0],
    sway: 0.05,
    reach: [0.5, 0.25],
    creature: 0,
    drift: 0.04,
    skyGain: 1,
    build: layoutTail,
  },
  {
    key: 'index',
    title: 'Мера',
    line: () =>
      'Высота в бокале — индекс Шеннона по камерам. Вино только у Пуркар: от других площадок у нас одни числа, без записей.',
    figures: a => {
      const s = a.sites.find(x => x.site === 'Purcari');
      return [
        [(s?.shannon ?? 0).toFixed(2).replace('.', ','), 'индекс Шеннона'],
        [(s?.simpson ?? 0).toFixed(2).replace('.', ','), 'индекс Симпсона'],
        [String(s?.richness ?? 0), 'видов на камерах'],
      ];
    },
    hour: 5.1,
    stage: 'lake',
    shot: { eye: [0, 14.5, 89], at: [0, 12.5, 0], fov: 38 },
    // The row seen from its full end, one glass behind another.
    tall: { eye: [70, 15, 44], at: [10, 11.5, 0], fov: 39 },
    shift: [0.03, 0.03],
    sway: 0.05,
    reach: [0.4, 0.25],
    creature: 0.85,
    drift: 0.9,
    skyGain: 1,
    build: layoutIndex,
  },
];
