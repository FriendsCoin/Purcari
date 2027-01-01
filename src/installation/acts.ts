/**
 * The score. Eight states of one archive, played through one night and day.
 *
 * Every act names an hour; the world runs forward to it, so the valley at sunrise
 * and the valley at dusk are the same shot with a day passed between them.
 */

import { SKY_DAY, clock, formatDate, nf, plural, skyOf, type Archive } from './data';
import {
  harvest,
  layoutChoir,
  layoutDial,
  layoutEstate,
  layoutIndex,
  layoutLand,
  layoutMap,
  layoutSeason,
  layoutStations,
  layoutTail,
  layoutRed,
  type Layout,
  type LayoutContext,
} from './layouts';
import { redOf } from './red';
import type { Stage } from './world';
import { EARSHOT, ZONES } from './zones';

export type ActKey =
  | 'estate'
  | 'land'
  | 'map'
  | 'stations'
  | 'dial'
  | 'season'
  | 'choir'
  | 'tail'
  | 'red'
  | 'index';

export interface Shot {
  eye: [number, number, number];
  at: [number, number, number];
  fov: number;
  /** Its own idle sway, where the act's would carry something out of the frame. */
  sway?: number;
  /** And its own opening of the lens, on top of the act's. */
  exposure?: number;
  /** Share of the haze it is seen through: from a long way off all of it would be too much. */
  air?: number;
}

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** A phone held upright, and anything else as narrow. */
export const upright = (width: number, height: number) => width < height * 0.85;
export const shotOf = (act: Act, width: number, height: number) =>
  (upright(width, height) && act.tall) || act.shot;

/** Where the camera of an act stands in a window of this size before anyone has moved it. */
export interface Framing {
  /** From the subject to the eye. */
  away: [number, number, number];
  at: [number, number, number];
  fov: number;
  /** The subject off the middle: right, up, shares of the frame. */
  shift: [number, number];
}
export function framingOf(act: Act, width: number, height: number): Framing {
  const { eye, at, fov } = shotOf(act, width, height);
  const aspect = width / height;
  const portrait = clamp(1.25 - aspect, 0, 0.8);
  const back = 1 + portrait * 0.55;
  // Beside the caption on a wide screen, above it on a tall one.
  const wide = clamp((aspect - 1) / 0.5, 0, 1);
  const lying = act.low ? wide * clamp((520 - height) / 100, 0, 1) : 0;
  return {
    at,
    away: [(eye[0] - at[0]) * back, (eye[1] - at[1]) * back, (eye[2] - at[2]) * back],
    fov: fov + portrait * 12,
    shift: [
      act.shift[0] * wide + (act.low?.[0] ?? 0) * lying,
      0.17 + (act.shift[1] - 0.17) * wide + (act.low?.[1] ?? 0) * lying,
    ],
  };
}

export interface Act {
  key: ActKey;
  title: string;
  /** One sentence. If it needs two, the picture is not doing its job. */
  line: (a: Archive) => string;
  figures: (a: Archive) => Array<[string, string]>;
  hour: number;
  stage: Stage;
  /** The moon has set over the lake, and the stars have it to themselves. */
  moonless?: boolean;
  /** The moon it hangs under, 0 new and 0.5 full, where that is not the moon of the lake. */
  moon?: number;
  shot: Shot;
  /** Framing for a phone held upright, where the wide one would lose the subject. */
  tall?: Shot;
  /** Moves the subject clear of the caption: right, up, as shares of the frame. */
  shift: [number, number];
  /** Added to it on a phone lying on its side, where the names need the room overhead. */
  low?: [number, number];
  /** Idle sway, radians; charts barely move. */
  sway: number;
  /** How far a visitor may swing the camera: yaw, pitch. */
  reach: [number, number];
  /** 0 grains of light, 1 birds and eyes. */
  creature: number;
  /** Amplitude of the flock's own motion, scene units. */
  drift: number;
  skyGain: number;
  /** Stops the lens down or opens it: 1 unless the scene looks into the light. */
  exposure?: number;
  build: (ctx: LayoutContext) => Layout;
}

const top10 = (a: Archive) =>
  Math.round((a.species.slice(0, 10).reduce((n, s) => n + s.count, 0) / a.meta.records) * 100);
/** From the highest vines to the Dniester, metres, to the nearest ten: the river's own level
 *  is a few metres of noise in the terrain model. */
function drop(a: Archive) {
  const { landscape: land, projection: p } = a;
  if (!land?.terrain) return 0;
  const water = land.rivers
    .filter(r => r.kind === 'river')
    .flatMap(r => r.pts)
    .filter(
      ([lat, lng]) =>
        lat > p.bbox.lat0 && lat < p.bbox.lat1 && lng > p.bbox.lng0 && lng < p.bbox.lng1
    )
    .map(([lat, lng]) => p.metres(lat, lng))
    .sort((x, y) => x - y);
  return Math.round((land.terrain.max - (water[water.length >> 1] ?? 0)) / 10) * 10;
}
/** How much of the map lies within hearing of a station, in words. */
function audible(a: Archive) {
  const { width, depth } = a.projection.extent;
  const heard = a.stations.length * Math.PI * a.projection.metresToUnits(EARSHOT) ** 2;
  return `${((heard / (width * depth)) * 100).toFixed(1).replace('.', ',')} %`;
}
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
    drift: 0,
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
      [`${drop(a)} м`, 'перепад до Днестра'],
      [
        plural(a.landscape?.vineyards.length ?? 0, 'участок', 'участка', 'участков').split(' ')[0],
        'участка лоз',
      ],
    ],
    hour: 6.2,
    stage: 'valley',
    shot: { eye: [-46, 25.5, 38], at: [6, 11.3, -2], fov: 41 },
    // Upright, the château has to stand under the sun for both to be seen.
    tall: { eye: [-28.4, 16.8, -2], at: [-5, 11, -20], fov: 54 },
    shift: [0.05, -0.015],
    sway: 0.16,
    reach: [0.7, 0.3],
    creature: 1,
    drift: 0,
    skyGain: 1,
    build: layoutLand,
  },
  {
    key: 'map',
    title: 'Карта',
    line: () =>
      'Та же земля макетом на столе. Бусина в колбе — одна запись, снизу вверх идут сутки. Кольцо — сто метров, дальше микрофон птиц почти не слышит.',
    figures: a => [
      [String(ZONES.length), 'зон'],
      [audible(a), 'карты слышно'],
      [String(redOf(a).length), 'видов под охраной'],
    ],
    hour: 17.8,
    stage: 'chart',
    shot: { eye: [-77, 132, 164], at: [0, -4, 6], fov: 31.5 },
    tall: { eye: [-54, 204, 158], at: [4, 0, 14], fov: 31.5 },
    shift: [0.16, 0.035],
    sway: 0.05,
    reach: [1.1, 0.25],
    creature: 0,
    drift: 0.02,
    skyGain: 0.8,
    build: layoutMap,
  },
  {
    key: 'stations',
    title: 'Станции',
    line: () =>
      'Один фонарик — одна запись. Каждая станция отпускает их по ветру над Днестром, день за днём.',
    figures: a => {
      const best = [...a.stations].sort((x, y) => y.total - x.total)[0];
      return [
        [nf.format(best.total), `записей на ${best.id}`],
        [String(a.stations.filter(s => s.status === 'lost').length), 'потеряны'],
        [String(a.stations.filter(s => s.total === 0).length), 'не прислали ничего'],
      ];
    },
    // The sun is just down: the lanterns are lit, and the ground is still to be seen.
    hour: 20.75,
    stage: 'valley',
    // From across the Dniester, over one of its bends: the stations stand along the slope in
    // a row, every stream crosses the sky clear of the rest, and the river has them all twice.
    shot: { eye: [64, 9.5, -46], at: [-3, 6.5, 2], fov: 45 },
    // Upright, from further up the river: the big streams fill the sky one over the other and
    // the bend lies under them, where the words are not.
    tall: { eye: [33, 8, -74], at: [-2, 8, 0], fov: 42 },
    shift: [0.1, -0.03],
    sway: 0.055,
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
      [clock(skyOf(a)[0]), `восход ${formatDate(a, SKY_DAY)}`],
    ],
    hour: 22.8,
    stage: 'model',
    shot: { eye: [0, 37, 60], at: [0, 1, 2.5], fov: 40 },
    // Upright, the whole flower fits only from higher up.
    tall: { eye: [0, 76, 46], at: [0, -2, -5], fov: 46 },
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
      `Пластинка лета: виток — день в цвете своего неба, полночь вверху. Камеры стояли всё лето, а звук в выгрузке — только ${
        a.meta.acousticSpan[1] - a.meta.acousticSpan[0] + 1
      } дней.`,
    figures: a => [
      [String(a.meta.days), 'дней наблюдений'],
      [String(a.daily.filter(d => d.audio).length), 'дней со звуком'],
      [String(a.daily.filter(d => d.camera).length), 'дней с кадрами'],
    ],
    // The sun is down behind the camera: ahead the earth's own shadow comes up under a belt of
    // rose, and the moon in it.
    hour: 20.85,
    stage: 'lake',
    // The moon is this scene's handle: the sway never carries it behind the record or out.
    shot: { eye: [-36, 40, 165], at: [0, 31, 0], fov: 42, sway: 0.1 },
    // Upright, the moon that can be taken has to stay in the frame, over the record's shoulder.
    tall: { eye: [6, 42, 140], at: [0, 25, 0], fov: 50, sway: 0.05 },
    shift: [0.145, 0],
    sway: 0.16,
    reach: [0.95, 0.3],
    creature: 0,
    drift: 0.1,
    skyGain: 1,
    build: layoutSeason,
  },
  {
    key: 'tail',
    title: 'Арфа',
    line: () =>
      'Струна — вид, её длина — число записей, цвет листа — самый частый час. Проведите по струнам, и птицы ответят.',
    figures: a => [
      [String(a.meta.species), 'видов и струн'],
      [`${top10(a)} %`, 'дают 10 видов'],
      [String(a.species.filter(s => s.count === 1).length), 'встречены раз'],
    ],
    hour: 1.2,
    stage: 'lake',
    // The moon is down, and the Milky Way comes to the water behind the strings.
    moonless: true,
    shot: { eye: [17, 5.5, 53], at: [7.2, 8.1, 9], fov: 39 },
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
    key: 'red',
    title: 'Красная книга',
    line: a =>
      `Здесь записали ${plural(redOf(a).length, 'вид', 'вида', 'видов')} из охранных списков Молдовы, Европы и мира. Огоньки на воде — те, кто ещё остался в стране.`,
    figures: a => {
      const all = redOf(a);
      return [
        [String(all.filter(e => e.md).length), 'в Красной книге Молдовы'],
        [String(all.filter(e => e.cat === 'CR').length), 'на грани исчезновения'],
        [String(all.filter(e => !e.sure).length), 'нужно подтвердить'],
      ];
    },
    hour: 3.7,
    stage: 'lake',
    shot: { eye: [4, 8.5, 46], at: [0, 7.6, 0], fov: 30 },
    tall: { eye: [2.4, 7.9, 47], at: [0, 5.5, 0], fov: 36 },
    shift: [0.17, 0.02],
    sway: 0.05,
    // It can be walked round, very nearly.
    reach: [1.25, 0.12],
    creature: 0,
    drift: 0.45,
    skyGain: 1,
    build: layoutRed,
  },
  {
    key: 'choir',
    title: 'Хор',
    line: a =>
      `${plural(a.meta.birds, 'вид', 'вида', 'видов')} птиц и их голоса, вплавленные в стекло. Чем выше сосуд, тем чаще птицу слышали. Проведите рукой, и они запоют.`,
    figures: a => [
      [String(a.meta.birds), 'видов птиц'],
      [String(a.species[0].count), 'записей зеленушки'],
      // Between four and six in the morning there are eight times as many of them.
      [`×${Math.floor(a.hourly.audio[6] / a.hourly.audio[4])}`, 'голосов с 4 до 6 ч'],
    ],
    // Forty minutes before the sun, when birds do sing together: the sky is alight behind them.
    hour: 5.13,
    stage: 'lake',
    // What rises before the sun there is the last of an old moon.
    moon: 0.9,
    // Low over the water, so the loud ones stand against the sky and the moon looks on, and
    // just high enough for the small ones to be seen row by row.
    shot: { eye: [-6, 7, 30], at: [5.5, 7.4, -20], fov: 41 },
    // Upright they are seen along the row, which leaves room for the loudest four.
    tall: { eye: [23, 5, 12], at: [21.6, 8, -28], fov: 48 },
    shift: [0.1, 0.02],
    sway: 0.1,
    reach: [0.7, 0.3],
    creature: 0.8,
    drift: 0.14,
    skyGain: 1,
    build: layoutChoir,
  },
  {
    key: 'index',
    title: 'Мера',
    line: () =>
      'Гроздь — одна точка, от Днестра вверх по склону. Ягода — вид, и она тем крупнее, чем чаще его записывали: золотые слышали микрофоны, красные видели камеры. Где только красные, голосов нет ни одного: там меньше услышано, а не меньше живёт.',
    figures: a => {
      const row = harvest(a);
      const best = row.reduce((m, x) => (x.index > m.index ? x : m));
      const { id } = a.stations[best.station];
      return [
        [best.index.toFixed(2).replace('.', ','), `индекс на ${id}`],
        [String(best.kinds), `видов на ${id}`],
        [String(row.filter(m => !m.kinds).length), 'точки без записей'],
      ];
    },
    // The sun is just up, straight behind the vine, and comes through the fruit.
    hour: 6.08,
    moon: 0.9,
    // Looked at against the sun, everything but the light itself goes deep.
    exposure: 0.5,
    stage: 'lake',
    shot: { eye: [-2.6, 15, 92], at: [0, 13.6, 0], fov: 38, sway: 0.028 },
    // Upright the row goes up the frame from corner to corner, seen from above.
    tall: { eye: [46, 34, 92], at: [-7, 6, -34], fov: 42 },
    shift: [0.03, 0.03],
    low: [0.045, -0.12],
    sway: 0.05,
    reach: [0.4, 0.25],
    creature: 0.85,
    drift: 0.9,
    skyGain: 1,
    build: layoutIndex,
  },
];
