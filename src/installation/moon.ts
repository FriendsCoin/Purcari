/**
 * The moon over the summer: its phase at every moment of the survey, and what the cameras
 * and the microphones took on the nights it looked a given way. Eighty nights are not
 * three rounds of it, so what is counted here is a hint and never a law.
 */

import { nf, plural, type Archive } from './data';
import { moons } from './layouts';

/** Days in a round of the moon's phases. */
export const SYNODIC = 29.530588;
/** Phases this far apart are still the same moon: an eighth of the round in all. */
export const SAME = 1 / 16;
/** As it hangs over the lake when nobody has touched it: waxing, nearly full. */
export const LAKE_PHASE = 0.4;

const TAU = Math.PI * 2;
const round1 = (x: number) => x - Math.floor(x);

/** When the moon was full in the middle of the survey, days from its first midnight. */
export function fullAt(archive: Archive): number {
  const full = moons(archive).filter(q => q.phase === 0.5);
  return full[full.length >> 1].day;
}

/**
 * The phase at a moment of the survey, days from its first midnight: 0 new, 0.5 full.
 * One steady count from the full moon of July; the record is lit by the same count.
 */
export const phaseAt = (archive: Archive, at: number) =>
  round1(0.5 + (at - fullAt(archive)) / SYNODIC);

/** Share of the disc that is lit, 0–1. */
export const litOf = (phase: number) => (1 - Math.cos(TAU * phase)) / 2;

/** How far apart two phases are round the circle, 0–0.5. */
export function apart(a: number, b: number): number {
  const d = round1(a - b);
  return Math.min(d, 1 - d);
}

/** From one phase a share of the way to another, the short way round. */
export const towards = (from: number, to: number, share: number) =>
  round1(from + (round1(to - from + 0.5) - 0.5) * share);

/** Whether a phase counts as the chosen moon. Eight moons an eighth apart share out the round. */
const same = (phase: number, chosen: number) => round1(phase - chosen + SAME) < SAME * 2;

const NAMES = [
  'Новолуние',
  'Растущий серп',
  'Первая четверть',
  'Растущая луна',
  'Полнолуние',
  'Убывающая луна',
  'Последняя четверть',
  'Убывающий серп',
];
export const phaseName = (phase: number) => NAMES[Math.round(round1(phase) * 8) % 8];

/**
 * The midnights of the nights under a moon. A night is counted from the evening of one
 * day to the morning of the next, and has the moon of the midnight between them.
 */
export function nightsUnder(archive: Archive, phase: number): number[] {
  const out: number[] = [];
  for (let n = 1; n <= archive.meta.days; n += 1) if (same(phaseAt(archive, n), phase)) out.push(n);
  return out;
}

export interface Moonlit {
  /** Nights of the survey under such a moon, and those of them the microphones ran on. */
  nights: number;
  heardNights: number;
  /** What the cameras took in the dark of them, and the microphones. */
  frames: number;
  voices: number;
  /** Frames a night over the whole summer. */
  usual: number;
  /** Who was photographed and who was heard, the most first: species and count. */
  seen: Array<[number, number]>;
  heard: Array<[number, number]>;
}

/** Every record made in the dark: which it is, and the moon it was made under. */
const dark = new WeakMap<Archive, { index: Uint32Array; phase: Float32Array }>();
function inTheDark(archive: Archive) {
  let found = dark.get(archive);
  if (!found) {
    const index: number[] = [];
    for (let i = 0; i < archive.count; i += 1) {
      const [rise, set] = archive.sun[archive.day[i]];
      if (archive.minute[i] < rise || archive.minute[i] > set) index.push(i);
    }
    found = {
      index: Uint32Array.from(index),
      phase: Float32Array.from(index, i =>
        phaseAt(archive, archive.day[i] + archive.minute[i] / 1440)
      ),
    };
    dark.set(archive, found);
  }
  return found;
}

/** Every frame the cameras took in the dark: which record it is, and the moon it was under. */
export function nightFrames(archive: Archive): Array<{ record: number; phase: number }> {
  const { index, phase } = inTheDark(archive);
  const out: Array<{ record: number; phase: number }> = [];
  index.forEach((i, k) => {
    if (archive.src[i] === 1) out.push({ record: i, phase: phase[k] });
  });
  return out;
}

/** What was recorded on the nights the moon looked like this. */
export function underMoon(archive: Archive, phase: number): Moonlit {
  const { index, phase: under } = inTheDark(archive);
  const [first, last] = archive.meta.acousticSpan;
  const nights = nightsUnder(archive, phase);
  const seen = new Map<number, number>();
  const heard = new Map<number, number>();
  let all = 0;
  index.forEach((i, k) => {
    all += archive.src[i];
    if (!same(under[k], phase)) return;
    const tally = archive.src[i] === 1 ? seen : heard;
    tally.set(archive.sp[i], (tally.get(archive.sp[i]) ?? 0) + 1);
  });
  const ranked = (tally: Map<number, number>) =>
    [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const sum = (tally: Map<number, number>) => [...tally.values()].reduce((a, b) => a + b, 0);
  return {
    nights: nights.length,
    // A night has sound if both the evening before its midnight and the morning after have.
    heardNights: nights.filter(n => n - 1 >= first && n <= last).length,
    frames: sum(seen),
    voices: sum(heard),
    usual: all / archive.meta.days,
    seen: ranked(seen),
    heard: ranked(heard),
  };
}

const tenth = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
/** A name as it is said in passing: «обыкновенная лисица» is a fox. */
const plain = (name: string) =>
  name.replace(/^(Обыкновенн|Европейск)\S+\s+/, '').replace(/^./, c => c.toLowerCase());

/** What the scene says of a moon in the hand: its name, its lit share, a line and three figures. */
export interface MoonStory {
  name: string;
  lit: string;
  line: string;
  figures: Array<[string, string]>;
}

/** The same, said: the nights there were, what the cameras took, what the microphones heard. */
export function moonStory(archive: Archive, phase: number): MoonStory {
  const m = underMoon(archive, phase);
  const names = (list: Array<[number, number]>, most: number, counted: boolean) =>
    list
      .slice(0, most)
      .map(([sp, n]) => plain(archive.species[sp].ru) + (counted ? ` ${nf.format(n)}` : ''));
  const word = (n: number, one: string, few: string, many: string) =>
    plural(n, one, few, many).replace(/^\S+\s/, '');
  const said = [
    `Камеры: ${tenth.format(m.frames / Math.max(m.nights, 1))} кадра за ночь при обычных ${tenth.format(m.usual)}.`,
  ];
  if (m.seen.length) said.push(`Чаще всех — ${names(m.seen, 3, true).join(', ')}.`);
  // The edge of the fortnight with sound gives a few voices to a night it did not cover.
  const ran = Math.max(m.heardNights, m.voices > 0 ? 1 : 0);
  if (ran === 0) said.push('Звук в такие ночи не записан.');
  else if (m.heard.length) said.push(`Громче всех — ${names(m.heard, 2, false).join(' и ')}.`);
  said.push('Три луны за лето — намёк, а не закон.');
  return {
    name: phaseName(phase),
    lit: `${Math.round(litOf(phase) * 100)} %`,
    line: said.join(' '),
    figures: [
      [nf.format(m.nights), `${word(m.nights, 'ночь', 'ночи', 'ночей')} с такой луной`],
      [nf.format(m.frames), `${word(m.frames, 'кадр', 'кадра', 'кадров')} ночью`],
      ran > 0
        ? [
            nf.format(m.voices),
            `${word(m.voices, 'голос', 'голоса', 'голосов')} за ${plural(ran, 'ночь', 'ночи', 'ночей')}`,
          ]
        : ['—', 'звука в эти ночи нет'],
    ],
  };
}
