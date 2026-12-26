/**
 * What the camera traps really saw: fourteen frames by Every1Counts from the same hills.
 * They were taken after the summer the archive tells of, and are in none of its numbers.
 */

export interface Shot {
  id: string;
  sci: string | null;
  ru: string;
  /** What is to be seen in it, and nothing beyond that. */
  tell: string;
  camera: string;
  /** As the stamp of the camera has it. */
  at: string;
  /** Degrees by its thermometer, where the stamp is in the picture. */
  degrees?: number;
  /** Middle of the animal, shares of the picture. */
  eye: [number, number];
  /** What to keep in the middle where only a narrow piece of it fits: nearer to the head. */
  face: number;
  /** How much nearer than the whole picture it is shown. */
  near: number;
  /** Width over height. */
  wide: number;
}

const shot = (
  id: string,
  sci: string | null,
  ru: string,
  tell: string,
  [camera, at, degrees]: [string, string, number?],
  [x, y, near, height, face = x]: [number, number, number, number, number?]
): Shot => ({
  id,
  sci,
  ru,
  tell,
  camera,
  at,
  degrees,
  eye: [x, y],
  face,
  near,
  wide: 1280 / height,
});

/** In the order they are gone through, day and night by turns. */
export const SHOTS: Shot[] = [
  shot(
    'fox',
    'Vulpes vulpes',
    'Обыкновенная лисица',
    'Обернулась к камере на поляне под лозой.',
    ['CT47', '2025-11-14T07:17', 0],
    [0.72, 0.52, 1, 698]
  ),
  shot(
    'boar',
    'Sus scrofa',
    'Кабан',
    'Идёт по снегу вдоль рядов.',
    ['CT47', '2026-02-19T17:31', -4],
    [0.33, 0.42, 1, 698]
  ),
  shot(
    'roe',
    'Capreolus capreolus',
    'Европейская косуля',
    'Самец остановился ночью перед самой камерой.',
    ['CT47', '2026-06-15T01:21', 13],
    [0.52, 0.48, 1, 698, 0.61]
  ),
  shot(
    'pheasant',
    'Phasianus colchicus',
    'Обыкновенный фазан',
    'Петух в апрельской траве, над ним ряды лозы.',
    ['CT67', '2026-04-08T16:01', 10],
    [0.48, 0.66, 1.03, 691]
  ),
  shot(
    'badger',
    'Meles meles',
    'Барсук',
    'Вышел ночью, камера видит его в инфракрасном свете.',
    ['CT67', '2026-07-19T02:16', 21],
    [0.38, 0.5, 1.12, 692]
  ),
  shot(
    'hare',
    'Lepus europaeus',
    'Заяц-русак',
    'За ним пожелтевшая ноябрьская лоза.',
    ['CT67', '2025-11-05T16:36', 10],
    [0.47, 0.53, 1.2, 691]
  ),
  shot(
    'otter',
    'Lutra lutra',
    'Речная выдра',
    'Уходит в темноту у самого виноградника.',
    ['CT69', '2026-03-06T19:37'],
    [0.57, 0.5, 1.35, 716]
  ),
  shot(
    'jackal',
    'Canis aureus',
    'Обыкновенный шакал',
    'Пересекает поляну под виноградником.',
    ['CT47', '2026-07-03T19:52', 25],
    [0.45, 0.73, 1.15, 698]
  ),
  shot(
    'weasel',
    'Mustela nivalis',
    'Ласка',
    'Самый маленький хищник Европы, в сухой траве.',
    ['CT47', '2025-09-11T09:48'],
    [0.51, 0.51, 1.45, 720]
  ),
  shot(
    'pine-marten',
    'Martes martes',
    'Лесная куница',
    'Крадётся ночью в траве у опушки.',
    ['CT69', '2026-07-27T00:10', 16],
    [0.42, 0.83, 1.3, 698, 0.46]
  ),
  shot(
    'wildcat',
    'Felis silvestris',
    'Лесной кот',
    'Среди бела дня в зарослях на опушке.',
    ['CT65', '2026-05-01T11:46', 12],
    [0.46, 0.62, 1.4, 692]
  ),
  shot(
    'stone-marten',
    'Martes foina',
    'Каменная куница',
    'В кадр попали только спина и хвост.',
    ['CT47', '2025-08-19T20:42', 18],
    [0.24, 0.9, 1.3, 698]
  ),
  shot(
    'snow-bird',
    null,
    'Птица на снегу',
    'Кто это, по снимку не определили.',
    ['CT47', '2026-02-23T08:30', -2],
    [0.47, 0.66, 1.4, 698]
  ),
  shot(
    'squirrel',
    'Sciurus vulgaris',
    'Обыкновенная белка',
    'Прыгнула мимо самого объектива.',
    ['CT68', '2026-06-11T09:53', 20],
    [0.75, 0.75, 1, 698, 0.84]
  ),
];

export const shotOf = (sci: string) => SHOTS.find(s => s.sci === sci);

const DAY = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** «14 ноября 2025, 07:17, 0 °C», from its stamp. */
export function stampOf({ at, degrees }: Shot): string {
  const [day, time] = at.split('T');
  const date = DAY.format(new Date(`${day}T00:00:00Z`)).replace(/\s*г\.$/, '');
  const warm = degrees === undefined ? '' : `, ${String(degrees).replace('-', '−')}\u00a0°C`;
  return `${date.replace(/ /g, '\u00a0')}, ${time}${warm}`;
}
