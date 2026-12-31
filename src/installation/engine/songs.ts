/**
 * The songs, written out by hand and played on synthesisers.
 *
 * **None of this is a recording.** The survey kept detections, not audio. Each
 * entry is a score: the figure a field guide describes in words — the cuckoo's
 * falling third, the chaffinch's run-up and flourish, the woodpecker's drum —
 * set down as pitches and lengths, close enough that someone who knows the bird
 * knows the bird. The chapter that plays them says as much on screen.
 *
 * The same score draws the line of light under the singer, so what is seen is
 * what is heard, note for note.
 */

export interface Note {
  /** Seconds from the start of the phrase. */
  at: number;
  /** Seconds it lasts. */
  for: number;
  /** The path its pitch takes, in Hz. */
  hz: number[];
  /** 0..1. */
  level: number;
  /** Pulses per second, for a trill, a purr or a churr. */
  beat: number;
  /** How much of it is breath rather than tone, 0..1. */
  air: number;
}

/** What the note is played on. */
type Body = 'flute' | 'reed' | 'hollow' | 'wood';

export interface Song {
  body: Body;
  notes: Note[];
  /** Seconds, first note to last. */
  length: number;
}

type Extra = Partial<Pick<Note, 'level' | 'beat' | 'air'>>;

const n = (at: number, dur: number, hz: number | number[], extra: Extra = {}): Note => ({
  at,
  for: dur,
  hz: Array.isArray(hz) ? hz : [hz, hz],
  level: 1,
  beat: 0,
  air: 0,
  ...extra,
});

/** The same thing `times` over, `every` seconds apart. */
const again = (times: number, every: number, notes: Note[]): Note[] =>
  Array.from({ length: times }, (_, i) =>
    notes.map(note => ({ ...note, at: note.at + i * every }))
  ).flat();

/** A run of `count` notes whose pitch and spacing slide from one end to the other. */
const run = (
  from: number,
  count: number,
  hz: [number, number],
  gap: [number, number],
  dur: number,
  bend = 0.85,
  extra: Extra = {}
): Note[] => {
  let at = from;
  return Array.from({ length: count }, (_, i) => {
    const t = count > 1 ? i / (count - 1) : 0;
    const f = hz[0] * (hz[1] / hz[0]) ** t;
    const note = n(at, dur, [f, f * bend], extra);
    at += gap[0] + (gap[1] - gap[0]) * t;
    return note;
  });
};

/** Small talk: a seeded scatter of quick notes, for the birds that chatter. */
const chatter = (
  seed: number,
  from: number,
  seconds: number,
  hz: [number, number],
  dur: [number, number],
  extra: Extra = {}
): Note[] => {
  let s = seed;
  const rand = (): number => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const notes: Note[] = [];
  let at = from;
  while (at < from + seconds) {
    const length = dur[0] + rand() * (dur[1] - dur[0]);
    const f = hz[0] * (hz[1] / hz[0]) ** rand();
    notes.push(
      n(at, length, [f, f * (0.7 + rand() * 0.7)], { level: 0.6 + rand() * 0.4, ...extra })
    );
    at += length + 0.015 + rand() * 0.05;
  }
  return notes;
};

const song = (body: Body, ...notes: Note[]): Song => ({
  body,
  notes: [...notes].sort((a, b) => a.at - b.at),
  length: Math.max(...notes.map(note => note.at + note.for)),
});

/** Keyed by scientific name. */
export const SONGS: Record<string, Song> = {
  // -- finches --------------------------------------------------------------
  'Chloris chloris': song(
    'flute',
    ...run(0, 11, [3700, 3500], [0.07, 0.07], 0.045),
    ...run(0.92, 6, [2700, 2700], [0.12, 0.12], 0.08, 1.2),
    n(1.75, 0.75, [4400, 3900, 3000], { beat: 85, air: 0.35 })
  ),
  'Carduelis carduelis': song(
    'flute',
    ...again(2, 0.42, [
      n(0, 0.05, [4200, 6200]),
      n(0.09, 0.05, [6400, 4800]),
      n(0.18, 0.09, [4000, 5200]),
    ]),
    ...chatter(11, 0.9, 1.1, [3600, 7200], [0.03, 0.08]),
    n(2.1, 0.3, [3400, 4300], { beat: 50 }),
    ...again(2, 0.2, [n(2.5, 0.06, [6800, 5200])])
  ),
  'Linaria cannabina': song(
    'reed',
    ...run(0, 5, [2900, 2700], [0.09, 0.09], 0.05),
    n(0.6, 0.22, [2400, 3600]),
    ...chatter(23, 0.9, 1.0, [2200, 5000], [0.04, 0.1]),
    n(2.05, 0.35, [3800, 2300], { beat: 45 })
  ),
  'Acanthis flammea': song(
    'reed',
    ...again(3, 0.95, [
      ...run(0, 4, [3300, 3300], [0.09, 0.09], 0.05),
      n(0.45, 0.4, [3500, 4300], { beat: 60, air: 0.2 }),
    ])
  ),
  'Fringilla coelebs': song(
    'flute',
    ...run(0, 5, [4800, 4300], [0.15, 0.13], 0.07, 0.6),
    ...run(0.72, 6, [3900, 3200], [0.11, 0.09], 0.06, 0.62),
    ...run(1.33, 5, [3000, 2700], [0.08, 0.07], 0.05, 0.7),
    n(1.72, 0.1, [2600, 5200]),
    n(1.85, 0.16, [4800, 3000]),
    n(2.03, 0.13, [2700, 3700])
  ),
  'Coccothraustes coccothraustes': song(
    'flute',
    ...again(3, 0.55, [n(0, 0.045, [8200, 6200], { level: 0.9 })]),
    n(1.75, 0.16, [7600, 6600], { beat: 70 }),
    n(2.2, 0.045, [8200, 6200])
  ),
  // -- warblers and flycatchers ---------------------------------------------
  'Phylloscopus collybita': song(
    'flute',
    ...[0, 1, 0, 1, 1, 0, 1, 0, 0, 1].map((low, i) =>
      n(i * 0.27, 0.09, low ? [5200, 3500, 3400] : [6600, 4400, 4200])
    )
  ),
  'Phylloscopus trochilus': song('flute', ...run(0, 17, [5400, 2700], [0.1, 0.17], 0.08, 0.72)),
  'Curruca curruca': song(
    'flute',
    ...chatter(31, 0, 0.7, [3000, 5200], [0.03, 0.07], { level: 0.35 }),
    ...run(0.95, 10, [3700, 3600], [0.115, 0.115], 0.075, 0.72)
  ),
  'Muscicapa striata': song(
    'flute',
    ...again(2, 1.2, [
      n(0, 0.18, [7600, 7000], { beat: 60 }),
      n(0.42, 0.06, [5600, 4800]),
      n(0.52, 0.06, [5400, 4600]),
    ])
  ),
  'Ficedula hypoleuca': song(
    'flute',
    ...again(3, 0.42, [n(0, 0.08, [5800, 5400]), n(0.13, 0.16, [3200, 4600, 3000])]),
    n(1.32, 0.09, [5200, 6000]),
    n(1.48, 0.09, [4200, 3200]),
    n(1.62, 0.2, [3400, 5000, 4200])
  ),
  'Phoenicurus phoenicurus': song(
    'flute',
    n(0, 0.24, [3600, 4100]),
    ...run(0.34, 4, [2700, 2700], [0.12, 0.12], 0.08, 0.75),
    ...chatter(47, 0.95, 0.8, [3000, 6000], [0.04, 0.09])
  ),
  'Erithacus rubecula': song(
    'flute',
    n(0, 0.3, [6200, 5900]),
    n(0.36, 0.12, [4200, 5600]),
    ...run(0.55, 7, [5600, 3400], [0.07, 0.06], 0.045),
    n(1.12, 0.34, [2700, 2500, 3100]),
    ...run(1.55, 6, [7000, 4600], [0.06, 0.07], 0.05, 0.7),
    n(2.05, 0.4, [3300, 2700], { level: 0.7 })
  ),
  'Luscinia luscinia': song(
    'flute',
    ...again(3, 0.36, [n(0, 0.05, [2600, 1500]), n(0.08, 0.13, [1250, 1050])]),
    ...run(1.2, 5, [2300, 2300], [0.13, 0.13], 0.08, 0.55),
    n(1.95, 0.7, [3100, 2900], { beat: 26, air: 0.25 }),
    n(2.72, 0.07, [5200, 2400])
  ),
  'Cyanistes caeruleus': song(
    'flute',
    n(0, 0.16, [7600, 7300]),
    n(0.24, 0.16, [7600, 7200]),
    ...run(0.5, 11, [5300, 4900], [0.065, 0.065], 0.045, 0.85),
    n(1.7, 0.14, [7600, 7300]),
    ...run(1.92, 9, [5300, 4900], [0.065, 0.065], 0.045, 0.85)
  ),
  'Parus major': song(
    'flute',
    ...again(5, 0.46, [n(0, 0.12, [5700, 5500]), n(0.17, 0.19, [3900, 3700])])
  ),
  'Aegithalos caudatus': song(
    'flute',
    ...again(3, 0.17, [n(0, 0.1, [8000, 7300])]),
    n(0.75, 0.32, [4300, 3700], { beat: 42, air: 0.3 }),
    ...again(3, 0.17, [n(1.5, 0.1, [8000, 7300])])
  ),
  'Motacilla flava': song(
    'flute',
    ...again(3, 0.8, [n(0, 0.22, [5200, 6400, 4600]), n(0.27, 0.09, [6000, 5000])])
  ),
  'Lanius collurio': song(
    'reed',
    ...again(3, 0.3, [n(0, 0.07, [2400, 1700], { air: 0.7 })]),
    ...chatter(59, 1.05, 1.2, [2400, 5200], [0.04, 0.12], { level: 0.55 })
  ),
  // -- thrushes, oriole, crows ----------------------------------------------
  'Turdus merula': song(
    'flute',
    n(0, 0.28, [1900, 2200]),
    n(0.3, 0.2, [2500, 2150]),
    n(0.54, 0.34, [1750, 1850, 2350]),
    n(0.92, 0.24, [2100, 1700]),
    ...chatter(71, 1.2, 0.35, [4200, 7000], [0.03, 0.06], { level: 0.4 }),
    n(2.1, 0.24, [2300, 1950]),
    n(2.38, 0.42, [1800, 2400, 2050])
  ),
  'Turdus philomelos': song(
    'flute',
    ...again(3, 0.34, [n(0, 0.1, [2300, 3000]), n(0.13, 0.12, [3100, 2200])]),
    ...again(4, 0.2, [n(1.25, 0.1, [3600, 2900])]),
    ...again(3, 0.32, [n(2.3, 0.08, [2100, 2700]), n(2.41, 0.1, [4100, 3300])])
  ),
  'Oriolus oriolus': song(
    'flute',
    ...again(2, 1.55, [
      n(0, 0.13, [1450, 2000]),
      n(0.15, 0.13, [2150, 1550]),
      n(0.3, 0.12, [1500, 1850]),
      n(0.44, 0.42, [2350, 1750, 1300]),
    ])
  ),
  'Corvus corax': song(
    'reed',
    ...again(3, 0.62, [n(0, 0.32, [560, 520, 430], { beat: 48, air: 0.35 })])
  ),
  'Garrulus glandarius': song(
    'reed',
    ...again(2, 0.75, [n(0, 0.42, [2300, 2000, 1700], { beat: 95, air: 0.85 })])
  ),
  'Pica pica': song('wood', ...run(0, 14, [2300, 2000], [0.105, 0.115], 0.07)),
  // -- swallows, bee-eater, hoopoe, cuckoo ----------------------------------
  'Hirundo rustica': song(
    'flute',
    ...chatter(83, 0, 1.7, [2300, 6200], [0.03, 0.09]),
    n(1.85, 0.16, [3000, 5200]),
    n(2.05, 0.55, [2300, 2100], { beat: 27, air: 0.4 })
  ),
  'Delichon urbicum': song(
    'reed',
    ...again(2, 1.1, [
      n(0, 0.13, [3300, 2700], { beat: 62 }),
      n(0.2, 0.1, [3500, 2900], { beat: 62 }),
      n(0.52, 0.17, [3200, 2600], { beat: 62 }),
    ])
  ),
  'Merops apiaster': song(
    'flute',
    ...again(4, 0.62, [n(0, 0.34, [1850, 2250, 1950], { beat: 34 })])
  ),
  'Upupa epops': song(
    'hollow',
    ...again(3, 1.05, [n(0, 0.12, 510), n(0.2, 0.12, 510), n(0.4, 0.13, 500)])
  ),
  'Cuculus canorus': song(
    'hollow',
    ...again(3, 1.2, [n(0, 0.2, [690, 670]), n(0.34, 0.3, [540, 525])])
  ),
  // -- pigeons and doves ----------------------------------------------------
  'Streptopelia decaocto': song(
    'hollow',
    ...again(2, 1.65, [
      n(0, 0.28, [470, 500]),
      n(0.36, 0.6, [560, 540, 490]),
      n(1.08, 0.24, [470, 440]),
    ])
  ),
  'Streptopelia turtur': song(
    'hollow',
    ...again(3, 0.95, [
      n(0, 0.28, [480, 500], { beat: 24 }),
      n(0.34, 0.5, [510, 460], { beat: 24 }),
    ])
  ),
  'Columba palumbus': song(
    'hollow',
    ...again(2, 2.15, [
      n(0, 0.24, [420, 430]),
      n(0.32, 0.5, [480, 440]),
      n(0.9, 0.36, [450, 420]),
      n(1.36, 0.2, [430, 420]),
      n(1.62, 0.24, [430, 400]),
    ])
  ),
  'Columba oenas': song(
    'hollow',
    ...again(5, 0.62, [n(0, 0.32, [310, 390]), n(0.35, 0.14, [350, 300])])
  ),
  // -- the night ------------------------------------------------------------
  'Caprimulgus europaeus': song(
    'reed',
    n(0, 1.5, [1950, 1950], { beat: 38 }),
    n(1.5, 0.55, [1650, 1650], { beat: 30 }),
    n(2.05, 1.3, [1950, 1950], { beat: 38 })
  ),
  'Strix aluco': song(
    'hollow',
    n(0, 0.75, [800, 870, 760]),
    n(1.65, 0.1, 740),
    n(2.0, 1.35, [800, 860, 700], { beat: 7 })
  ),
  'Otus scops': song('flute', ...again(3, 1.6, [n(0, 0.24, [1380, 1340, 1270])])),
  'Athene noctua': song(
    'flute',
    ...again(2, 1.1, [n(0, 0.42, [980, 1150, 1700, 900])]),
    ...again(3, 0.24, [n(2.3, 0.1, [1900, 1400])])
  ),
  'Bubo bubo': song(
    'hollow',
    ...again(2, 2.1, [n(0, 0.42, [330, 385, 350]), n(0.46, 0.26, [320, 290])])
  ),
  'Tyto alba': song('reed', n(0, 1.7, [2300, 2900, 2500], { beat: 58, air: 0.95 })),
  // -- woodpeckers ----------------------------------------------------------
  'Dendrocopos major': song(
    'wood',
    ...run(0, 13, [1500, 1250], [0.062, 0.042], 0.035),
    ...run(1.7, 13, [1500, 1250], [0.062, 0.042], 0.035)
  ),
  'Dendrocopos syriacus': song(
    'wood',
    ...run(0, 21, [1350, 1100], [0.066, 0.04], 0.035),
    ...run(2.0, 21, [1350, 1100], [0.066, 0.04], 0.035)
  ),
  'Leiopicus medius': song(
    'reed',
    ...run(0, 7, [1250, 950], [0.34, 0.4], 0.27, 0.62, { air: 0.15 })
  ),
  'Dryocopus martius': song(
    'flute',
    n(0, 0.75, [2500, 2150, 1700]),
    ...run(1.25, 9, [1750, 1900], [0.13, 0.12], 0.08, 0.8, { beat: 40 })
  ),
  // -- raptors --------------------------------------------------------------
  'Buteo buteo': song(
    'reed',
    ...again(2, 1.5, [n(0, 0.95, [2100, 2650, 2300, 1550], { level: 0.8 })])
  ),
  'Hieraaetus pennatus': song(
    'flute',
    ...again(4, 0.36, [n(0, 0.22, [2700, 3300, 2600])]),
    n(1.7, 0.4, [3200, 2400])
  ),
  // -- water ----------------------------------------------------------------
  'Nycticorax nycticorax': song(
    'reed',
    ...again(2, 1.3, [n(0, 0.24, [620, 520, 420], { beat: 55, air: 0.45 })])
  ),
  'Ixobrychus minutus': song(
    'reed',
    ...again(3, 1.05, [n(0, 0.26, [420, 380], { beat: 40, air: 0.3 })])
  ),
  'Botaurus stellaris': song(
    'hollow',
    ...again(3, 1.35, [
      n(0, 0.12, [130, 150], { level: 0.4, air: 0.6 }),
      n(0.24, 0.62, [168, 172, 150]),
    ])
  ),
  'Ardea cinerea': song(
    'reed',
    n(0, 0.5, [820, 640, 520], { beat: 62, air: 0.6 }),
    n(1.1, 0.34, [760, 560], { beat: 62, air: 0.6 })
  ),
  'Ciconia ciconia': song('wood', ...run(0, 34, [900, 1150], [0.12, 0.05], 0.04)),
  'Grus grus': song(
    'reed',
    ...again(2, 1.25, [
      n(0, 0.42, [760, 900, 820], { beat: 30 }),
      n(0.5, 0.5, [980, 760], { beat: 30 }),
    ])
  ),
  'Cygnus cygnus': song(
    'reed',
    ...again(3, 0.95, [n(0, 0.28, [640, 720]), n(0.32, 0.4, [830, 790])])
  ),
  'Somateria mollissima': song(
    'hollow',
    ...again(2, 1.4, [n(0, 0.14, [430, 470]), n(0.18, 0.75, [560, 780, 700, 430], { air: 0.12 })])
  ),
  'Tringa ochropus': song(
    'flute',
    ...again(2, 1.0, [
      n(0, 0.2, [2700, 3900]),
      n(0.27, 0.1, [4100, 3300]),
      n(0.42, 0.1, [4100, 3300]),
    ])
  ),
  'Calidris alpina': song(
    'reed',
    n(0, 0.5, [3700, 3000], { beat: 34 }),
    n(1.0, 1.1, [3400, 2600], { beat: 24 })
  ),
  'Numenius arquata': song(
    'flute',
    ...again(2, 0.9, [n(0, 0.22, [1450, 1600]), n(0.23, 0.42, [1700, 2700])]),
    n(1.95, 1.15, [1700, 2400, 2100], { beat: 13 })
  ),
  // -- the ground -----------------------------------------------------------
  'Phasianus colchicus': song(
    'reed',
    n(0, 0.2, [1150, 950], { beat: 70, air: 0.45 }),
    n(0.27, 0.34, [1250, 850], { beat: 70, air: 0.45 }),
    ...run(0.75, 9, [260, 260], [0.055, 0.05], 0.04, 1, { air: 0.9, level: 0.5 })
  ),
  'Coturnix coturnix': song(
    'flute',
    ...again(4, 0.85, [
      n(0, 0.055, [1900, 2200]),
      n(0.2, 0.05, [1850, 2100]),
      n(0.29, 0.1, [1950, 2350, 1800]),
    ])
  ),
  // -- the ones heard now and then --------------------------------------------
  'Glaucidium passerinum': song('flute', ...again(3, 1.3, [n(0, 0.26, [1480, 1520, 1470])])),
  'Asio otus': song('hollow', ...again(2, 2.0, [n(0, 0.42, [400, 425, 390])])),
  'Aegolius funereus': song('hollow', ...run(0, 7, [760, 880], [0.27, 0.23], 0.15, 1.04)),
  'Zapornia parva': song(
    'reed',
    ...run(0, 4, [1500, 1420], [0.55, 0.34], 0.2, 0.8, { air: 0.2 }),
    ...run(1.75, 9, [1380, 900], [0.2, 0.08], 0.08, 0.8, { beat: 40, air: 0.3 })
  ),
  'Porzana porzana': song('flute', ...again(4, 0.85, [n(0, 0.2, [1500, 1900, 2700])])),
  'Numenius phaeopus': song('flute', ...run(0, 8, [2750, 2600], [0.135, 0.13], 0.085, 0.94)),
  'Fulica atra': song(
    'reed',
    ...again(3, 0.8, [n(0, 0.13, [900, 1150, 800], { beat: 60, air: 0.45 })])
  ),
  'Recurvirostra avosetta': song('flute', ...run(0, 7, [2050, 2150], [0.27, 0.25], 0.14, 1.16)),
  'Anser anser': song(
    'reed',
    ...again(3, 0.72, [
      n(0, 0.16, [440, 560], { air: 0.2 }),
      n(0.18, 0.26, [720, 640, 520], { air: 0.2 }),
    ])
  ),
  'Scolopax rusticola': song(
    'reed',
    ...again(2, 1.7, [
      ...run(0, 3, [210, 190], [0.24, 0.24], 0.17, 0.9, { beat: 30, air: 0.4 }),
      n(0.86, 0.09, [6200, 7600, 5200], { level: 0.6, air: 0.4 }),
    ])
  ),
  'Gallinula chloropus': song(
    'reed',
    ...again(2, 1.2, [n(0, 0.36, [1250, 1500, 900], { beat: 42, air: 0.25 })])
  ),
  'Bucephala clangula': song(
    'reed',
    ...again(2, 1.2, [
      n(0, 0.34, [900, 1250, 1100], { beat: 75, air: 0.5 }),
      n(0.42, 0.2, [520, 480], { beat: 38, air: 0.4 }),
    ])
  ),
  'Tachybaptus ruficollis': song('flute', n(0, 1.9, [2300, 2850, 2750, 2150], { beat: 17 })),
  'Ardea purpurea': song(
    'reed',
    ...again(2, 1.3, [n(0, 0.4, [980, 760, 640], { beat: 58, air: 0.55 })])
  ),
  'Melanitta nigra': song('flute', ...again(5, 0.42, [n(0, 0.24, [1240, 1130, 1010])])),
  'Pluvialis apricaria': song('flute', ...again(3, 1.1, [n(0, 0.36, [1750, 2050, 1680])])),
  'Rallus aquaticus': song(
    'reed',
    n(0, 0.5, [1100, 2400, 1700], { beat: 55, air: 0.5 }),
    n(0.6, 0.55, [2100, 1500, 850], { beat: 48, air: 0.5 }),
    ...run(1.4, 5, [700, 560], [0.2, 0.24], 0.13, 0.85, { beat: 40, air: 0.5 })
  ),
  'Anas crecca': song(
    'flute',
    ...again(3, 0.62, [
      n(0, 0.08, [2750, 2900], { beat: 45 }),
      n(0.13, 0.09, [2850, 2700], { beat: 45 }),
    ])
  ),
  'Sternula albifrons': song(
    'reed',
    ...again(3, 0.62, [
      n(0, 0.1, [3900, 4700, 3800], { air: 0.35 }),
      n(0.14, 0.06, [4300, 3700], { air: 0.35 }),
      n(0.23, 0.13, [4600, 3500], { air: 0.35 }),
    ])
  ),
  'Tadorna ferruginea': song(
    'reed',
    ...again(3, 0.8, [n(0, 0.5, [560, 760, 700, 540], { air: 0.12 })])
  ),
  'Corvus frugilegus': song(
    'reed',
    ...again(3, 0.68, [n(0, 0.4, [780, 760, 640], { beat: 80, air: 0.7 })])
  ),
  'Luscinia megarhynchos': song(
    'flute',
    ...run(0, 6, [2300, 2250], [0.3, 0.26], 0.2, 0.86, { level: 0.6 }),
    ...run(1.8, 9, [1750, 1700], [0.085, 0.085], 0.05, 1.3),
    ...chatter(907, 2.7, 0.4, [2800, 6200], [0.03, 0.07])
  ),
  'Turdus pilaris': song(
    'reed',
    ...run(0, 4, [1750, 1600], [0.16, 0.18], 0.1, 0.75, { beat: 70, air: 0.85 }),
    n(0.95, 0.24, [4200, 5200], { level: 0.5 })
  ),
  'Turdus iliacus': song(
    'flute',
    ...run(0, 5, [3500, 2150], [0.21, 0.21], 0.16, 0.92),
    ...chatter(613, 1.2, 0.9, [4200, 7800], [0.025, 0.06], { level: 0.35 })
  ),
  'Passer montanus': song(
    'flute',
    ...again(2, 0.9, [
      ...run(0, 3, [3900, 3700], [0.11, 0.11], 0.045, 0.7),
      n(0.42, 0.13, [3300, 4900, 4300]),
    ])
  ),
  'Passer domesticus': song(
    'flute',
    n(0, 0.12, [3000, 4100, 2900]),
    n(0.42, 0.13, [2700, 3600, 2500]),
    n(0.86, 0.1, [3300, 4300, 3100]),
    n(1.26, 0.14, [2800, 3800, 2600]),
    n(1.7, 0.12, [3100, 4000, 2800])
  ),
  'Coloeus monedula': song(
    'reed',
    n(0, 0.12, [1500, 1750, 1100], { air: 0.15 }),
    n(0.24, 0.12, [1600, 1700, 1050], { air: 0.15 }),
    n(0.75, 0.16, [1450, 1650, 950], { air: 0.15 })
  ),
  'Dryobates minor': song('flute', ...run(0, 12, [2900, 2650], [0.15, 0.15], 0.1, 0.86)),
  'Anthus trivialis': song(
    'flute',
    ...run(0, 7, [4600, 4700], [0.11, 0.09], 0.055, 0.8),
    ...run(0.85, 12, [5200, 5000], [0.05, 0.05], 0.035, 0.9),
    ...run(1.6, 4, [4300, 3600], [0.24, 0.3], 0.21, 0.72)
  ),
  'Anthus pratensis': song(
    'flute',
    ...run(0, 14, [5200, 5600], [0.15, 0.07], 0.04, 0.85),
    ...run(1.65, 10, [4700, 3900], [0.075, 0.075], 0.05, 1.12)
  ),
  'Eremophila alpestris': song(
    'flute',
    n(0, 0.09, [4300, 4500]),
    n(0.17, 0.07, [5000, 4700]),
    ...run(0.32, 4, [4600, 5200], [0.09, 0.07], 0.05, 1.05),
    ...chatter(331, 0.7, 0.8, [4000, 7600], [0.025, 0.055])
  ),
  'Lullula arborea': song(
    'flute',
    ...run(0, 11, [3300, 2350], [0.17, 0.085], 0.075, 0.9),
    ...run(1.95, 12, [2900, 2050], [0.16, 0.08], 0.075, 0.84)
  ),
  'Ficedula albicollis': song(
    'flute',
    n(0, 0.22, [5800, 6400]),
    n(0.36, 0.2, [3900, 3500]),
    n(0.7, 0.26, [6500, 5900]),
    n(1.1, 0.2, [4300, 3700]),
    n(1.42, 0.3, [6100, 6900, 6300])
  ),
  'Riparia riparia': song(
    'reed',
    ...chatter(977, 0, 1.5, [3000, 3900], [0.06, 0.12], { beat: 90, air: 0.8 })
  ),
  'Ptyonoprogne rupestris': song(
    'flute',
    ...again(3, 0.55, [n(0, 0.1, [3300, 2900], { beat: 40, air: 0.3 })])
  ),
  'Locustella luscinioides': song('reed', n(0, 2.6, [3900, 3950, 3900], { beat: 52, air: 0.45 })),
  'Locustella naevia': song('flute', n(0, 3.0, [5700, 5800, 5750], { beat: 27, air: 0.15 })),
  'Motacilla citreola': song(
    'reed',
    ...again(3, 0.7, [n(0, 0.15, [4900, 5600, 4600], { beat: 95, air: 0.3 })])
  ),
  'Motacilla alba': song(
    'flute',
    ...again(3, 0.78, [n(0, 0.07, [4300, 5000]), n(0.13, 0.09, [5700, 4200])])
  ),
  'Bombycilla garrulus': song(
    'flute',
    ...again(2, 1.1, [n(0, 0.8, [6700, 6600, 6300], { beat: 26 })])
  ),
  'Carpodacus erythrinus': song(
    'flute',
    ...again(2, 1.6, [
      n(0, 0.13, [2300, 2700]),
      n(0.17, 0.17, [2100, 1900]),
      n(0.4, 0.15, [2600, 3300]),
      n(0.58, 0.12, [3000, 2500]),
      n(0.74, 0.3, [2500, 1950]),
    ])
  ),
  'Emberiza cirlus': song(
    'flute',
    ...again(2, 1.6, run(0, 17, [5000, 4900], [0.066, 0.066], 0.04, 0.7))
  ),
  'Sylvia atricapilla': song(
    'flute',
    ...chatter(419, 0, 0.9, [2600, 5600], [0.03, 0.08], { level: 0.45 }),
    n(1.05, 0.2, [2300, 3000]),
    n(1.28, 0.15, [3200, 2500]),
    n(1.46, 0.22, [2300, 3300, 2700]),
    n(1.72, 0.24, [2900, 2050])
  ),
  'Spilopelia senegalensis': song(
    'hollow',
    n(0, 0.16, [610, 640]),
    n(0.24, 0.15, [630, 650]),
    n(0.46, 0.24, [700, 760, 690]),
    n(0.76, 0.22, [690, 660]),
    n(1.06, 0.22, [600, 570])
  ),
  'Phylloscopus sibilatrix': song(
    'flute',
    ...run(0, 9, [5000, 5400], [0.2, 0.08], 0.05, 0.86),
    ...run(1.25, 24, [5500, 4700], [0.045, 0.04], 0.03, 0.84)
  ),
  'Remiz pendulinus': song('flute', ...again(2, 1.1, [n(0, 0.65, [7300, 7600, 6300, 5600])])),
  'Prunella modularis': song('flute', ...chatter(233, 0, 2.1, [3600, 6400], [0.035, 0.07])),
  'Loxia curvirostra': song('flute', ...run(0, 7, [3700, 3500], [0.2, 0.21], 0.065, 0.62)),
  'Pyrrhula pyrrhula': song(
    'flute',
    ...again(3, 1.05, [n(0, 0.3, [2350, 2150, 1950], { level: 0.7 })])
  ),
  'Emberiza hortulana': song(
    'flute',
    ...run(0, 4, [3700, 3700], [0.24, 0.24], 0.17, 0.9),
    ...run(1.02, 2, [2650, 2550], [0.28, 0.28], 0.22, 0.95)
  ),
  'Curruca nisoria': song(
    'reed',
    ...chatter(557, 0, 1.0, [1700, 4300], [0.04, 0.09], { air: 0.2 }),
    n(1.12, 0.5, [2100, 1900], { beat: 27, air: 0.6 })
  ),
  'Curruca communis': song(
    'reed',
    ...chatter(741, 0, 1.2, [2000, 4600], [0.05, 0.1], { air: 0.35 })
  ),
  'Linaria flavirostris': song(
    'reed',
    n(0, 0.24, [2500, 3300, 4300], { air: 0.2 }),
    ...chatter(149, 0.4, 0.7, [2600, 4700], [0.03, 0.07], { air: 0.15 }),
    n(1.25, 0.26, [2400, 3200, 4200], { air: 0.2 })
  ),
  'Perdix perdix': song(
    'reed',
    ...again(3, 0.8, [
      n(0, 0.26, [1250, 1550, 1400], { beat: 45, air: 0.5 }),
      n(0.3, 0.07, [1900, 1500], { air: 0.4 }),
    ])
  ),
  'Fringilla montifringilla': song(
    'reed',
    ...again(2, 1.4, [n(0, 0.95, [3000, 2850, 2700], { beat: 110, air: 0.6 })])
  ),
  'Saxicola rubicola': song(
    'flute',
    ...again(3, 0.75, [
      n(0, 0.13, [4600, 6100]),
      n(0.24, 0.035, [1900, 1400], { air: 0.7 }),
      n(0.36, 0.035, [1900, 1400], { air: 0.7 }),
    ])
  ),
  // -- seen by the camera traps, never heard by the recorders -----------------
  'Corvus corone': song(
    'reed',
    ...again(3, 0.62, [n(0, 0.38, [900, 960, 760], { beat: 92, air: 0.6 })])
  ),
  'Sturnus vulgaris': song(
    'flute',
    n(0, 0.75, [2600, 2100, 1500, 1250]),
    ...chatter(389, 0.9, 1.0, [1800, 5200], [0.02, 0.06], { air: 0.35 }),
    ...run(2.0, 9, [3900, 3600], [0.05, 0.05], 0.025, 0.8, { air: 0.3 })
  ),
  // Most of what a mouse says is over our heads; this is the part that is not.
  'Apodemus sylvaticus': song(
    'flute',
    ...run(0, 4, [6400, 6900], [0.16, 0.13], 0.05, 1.12, { level: 0.6 }),
    ...run(0.95, 3, [6900, 6200], [0.13, 0.16], 0.05, 0.9, { level: 0.6 })
  ),
  // -- on four legs -----------------------------------------------------------
  'Vulpes vulpes': song(
    'reed',
    ...run(0, 4, [720, 660], [0.28, 0.3], 0.16, 0.7, { beat: 70, air: 0.45 }),
    n(1.7, 0.7, [760, 1150, 1050, 700], { beat: 85, air: 0.55 })
  ),
  'Lepus europaeus': song(
    'reed',
    ...again(2, 0.6, [n(0, 0.34, [1500, 2100, 1600], { beat: 60, air: 0.45 })])
  ),
  'Canis lupus': song(
    'reed',
    n(0, 0.17, [420, 720, 380], { beat: 65, air: 0.4 }),
    n(0.42, 0.16, [440, 740, 390], { beat: 65, air: 0.4 }),
    n(1.05, 0.19, [400, 690, 350], { beat: 65, air: 0.4 })
  ),
  'Canis aureus': song(
    'reed',
    n(0, 0.95, [560, 930, 1080, 1010], { air: 0.2 }),
    n(1.0, 0.8, [780, 1180, 1240, 980], { air: 0.2 }),
    ...run(1.95, 4, [1250, 1050], [0.13, 0.12], 0.05, 0.75, { air: 0.3 })
  ),
  'Sus scrofa': song(
    'reed',
    ...run(0, 5, [118, 96], [0.13, 0.16], 0.11, 0.95, { beat: 34, air: 0.75 }),
    n(1.6, 0.42, [150, 210, 120], { beat: 42, air: 0.8 })
  ),
  'Meles meles': song(
    'reed',
    n(0, 1.1, [210, 250, 230, 190], { beat: 24, air: 0.6 }),
    n(1.3, 0.5, [240, 300, 200], { beat: 28, air: 0.7 })
  ),
  'Capreolus capreolus': song(
    'reed',
    n(0, 0.24, [480, 690, 360], { beat: 75, air: 0.6 }),
    n(0.95, 0.24, [470, 680, 350], { beat: 75, air: 0.6 }),
    n(1.9, 0.2, [440, 620, 340], { beat: 75, air: 0.6, level: 0.7 })
  ),
  'Martes martes': song(
    'reed',
    ...run(0, 7, [1450, 1250], [0.07, 0.09], 0.06, 0.85, { beat: 90, air: 0.5 })
  ),
  'Felis catus': song('reed', n(0, 0.75, [480, 780, 690, 420], { air: 0.15 })),
  'Felis silvestris': song('reed', n(0, 1.15, [310, 560, 600, 520, 290], { beat: 48, air: 0.35 })),
  'Equus caballus': song(
    'reed',
    n(0, 1.5, [820, 1350, 1220, 900, 640, 420], { beat: 13, air: 0.4 }),
    n(1.6, 0.4, [260, 210], { beat: 22, air: 0.9, level: 0.6 })
  ),
};

/** How loud the bird is at a moment of its phrase, 0..1. Drives its throat. */
export function loudness(score: Song, time: number): number {
  let loudest = 0;
  for (const note of score.notes) {
    const t = time - note.at;
    if (t < 0) break;
    if (t > note.for + 0.05) continue;
    const swell = Math.min(1, t / 0.02) * Math.min(1, (note.for + 0.05 - t) / 0.05);
    loudest = Math.max(loudest, swell * note.level);
  }
  return loudest;
}

/** The pitch path at `t` (0..1) along a note, moving the way an ear hears it. */
export function pitchAt(note: Note, t: number): number {
  const steps = note.hz.length - 1;
  const at = Math.min(steps - 1e-6, Math.max(0, t) * steps);
  const i = Math.floor(at);
  return note.hz[i] * (note.hz[i + 1] / note.hz[i]) ** (at - i);
}

/** Overtones of each body: share of the fundamental, second, third, fourth. */
const OVERTONES: Record<Body, number[]> = {
  flute: [1, 0.14, 0.03],
  reed: [1, 0.7, 0.5, 0.32, 0.18, 0.1],
  hollow: [1, 0.16, 0.1],
  wood: [1],
};

const waves = new WeakMap<AudioContext, Map<string, PeriodicWave>>();

function wave(context: AudioContext, body: Body, low: boolean): PeriodicWave {
  const made = waves.get(context) ?? new Map<string, PeriodicWave>();
  waves.set(context, made);
  const key = `${body}${low}`;
  let found = made.get(key);
  if (!found) {
    // A phone cannot move enough air for a bittern. Its ear fills in a missing
    // fundamental, though, if the overtones that belong to it are there.
    const partials = low ? [0.8, 1, 0.75, 0.4, 0.2] : OVERTONES[body];
    found = context.createPeriodicWave(
      new Float32Array(partials.length + 1),
      Float32Array.from([0, ...partials])
    );
    made.set(key, found);
  }
  return found;
}

let hiss: AudioBuffer | null = null;
function breath(context: AudioContext): AudioBuffer {
  if (hiss?.sampleRate === context.sampleRate) return hiss;
  hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return hiss;
}

/**
 * Plays a score once and returns the way to stop it.
 *
 * Everything is put on the audio clock up front: a phrase whose notes arrive on
 * animation frames stutters the moment the picture does.
 */
export function sing(context: AudioContext, destination: AudioNode, score: Song): () => void {
  const start = context.currentTime + 0.04;
  const out = context.createGain();
  out.gain.value = 0.75;
  out.connect(destination);

  // Evening air: the call comes back twice, softer and duller, off the wood.
  const far = context.createBiquadFilter();
  far.type = 'lowpass';
  far.frequency.value = 2600;
  for (const [seconds, gain] of [
    [0.13, 0.22],
    [0.31, 0.12],
  ]) {
    const delay = context.createDelay(0.5);
    delay.delayTime.value = seconds;
    const echo = context.createGain();
    echo.gain.value = gain;
    out.connect(delay);
    delay.connect(echo);
    echo.connect(far);
  }
  far.connect(destination);

  for (const note of score.notes) {
    const at = start + note.at;
    const end = at + note.for;
    const mean = pitchAt(note, 0.5);
    const low = mean < 420;
    // Ears and small speakers both favour the middle; level the two ends.
    const loud = note.level * (mean > 5200 ? 0.5 : low ? 1.5 : mean < 900 ? 1.2 : 0.85) * 0.42;

    const voice = context.createGain();
    const attack = Math.min(0.018, note.for * 0.25);
    voice.gain.setValueAtTime(0.0001, at);
    voice.gain.exponentialRampToValueAtTime(loud, at + attack);
    voice.gain.setValueAtTime(loud, Math.max(at + attack, end - note.for * 0.35));
    voice.gain.exponentialRampToValueAtTime(0.0001, end + 0.03);
    voice.connect(out);

    let into: AudioNode = voice;
    if (note.beat > 0) {
      const pulse = context.createGain();
      pulse.gain.value = 0.5;
      const beat = context.createOscillator();
      beat.frequency.value = note.beat;
      const depth = context.createGain();
      depth.gain.value = 0.5;
      beat.connect(depth);
      depth.connect(pulse.gain);
      beat.start(at);
      beat.stop(end + 0.05);
      pulse.connect(voice);
      into = pulse;
    }

    const curve = Float32Array.from({ length: 24 }, (_, i) => pitchAt(note, i / 23));
    if (score.body !== 'wood' && note.air < 0.9) {
      const osc = context.createOscillator();
      osc.setPeriodicWave(wave(context, score.body, low));
      osc.frequency.setValueCurveAtTime(curve, at, note.for);
      const tone = context.createGain();
      tone.gain.value = 1 - note.air;
      osc.connect(tone);
      tone.connect(into);
      osc.start(at);
      osc.stop(end + 0.05);
    }
    const air = score.body === 'wood' ? 1 : note.air;
    if (air > 0) {
      const noise = context.createBufferSource();
      noise.buffer = breath(context);
      noise.loop = true;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = score.body === 'wood' ? 5 : 2.4;
      band.frequency.setValueCurveAtTime(curve, at, note.for);
      const level = context.createGain();
      level.gain.value = air * (score.body === 'wood' ? 4.5 : 4);
      noise.connect(band);
      band.connect(level);
      level.connect(into);
      noise.start(at, (note.at * 0.37) % 1.5);
      noise.stop(end + 0.05);
    }
  }

  return () => {
    out.gain.setTargetAtTime(0, context.currentTime, 0.06);
    window.setTimeout(() => {
      out.disconnect();
      far.disconnect();
    }, 700);
  };
}
