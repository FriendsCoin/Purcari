/**
 * PURCARI — LIVING ARCHIVE
 *
 * 2 999 records of birds heard and animals seen at Château Purcari in the summer
 * of 2025, staged as one night and one day at the place they were made.
 *
 * It has to work for a visitor who touches it and for an empty room. So: input
 * always wins over the show, the show resumes when the room goes quiet, and
 * whatever a visitor did to the camera or the filters undoes itself.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ACESFilmicToneMapping, PCFSoftShadowMap, Vector2, Vector3, Vector4 } from 'three';
import '@fontsource/old-standard-tt/cyrillic-400.css';
import '@fontsource/old-standard-tt/latin-400.css';
import '@fontsource/old-standard-tt/cyrillic-400-italic.css';
import '@fontsource/old-standard-tt/latin-400-italic.css';
import './ui/golos.css';
import './ui/archive.css';
import './ui/film.css';
import { ACTS, upright, type Act } from './acts';
import { lanternsOf } from './aloft';
import { CUTS, startOf, frameBy, framesOf, minuteAt, only as hisAlone } from './film/cuts';
import { HAS_FILM } from './film/files';
import { standsIn } from './film/stand';
import { CLIPS, someone } from './film/clips';
import { hasPrint, nearestPrint, nextPrint, printsOf } from './film/prints';
import { LEADER, nearestTurn, step as stepReel } from './film/reel';
import { BY, GROUPED, rollName, rollOf, stripsBy, type By, type Left } from './film/table';
import { makeFilm, makeInside } from './film/state';
import { door } from './arrive';
import { Soundscape } from './audio';
import { clock, formatDate, nf, plural, type Archive, type Species } from './data';
import {
  SECTIONS,
  harvest,
  choirSeats,
  flocks,
  heardOf,
  makeContext,
  poseOf,
  seasonNearer,
  singerHeight,
  stringHeight,
  stringPeg,
  tailAt,
  wayIn,
  type Layout,
  type Berry,
} from './layouts';
import { PHRASE, SWELL_STEPS, swellOf } from './voices';
import { bodiesFor, labelsFor, takenAt } from './labels';
import { heldFigures, heldLine, traceOf, type Trace } from './held';
import { LAKE_PHASE, moonStory, phaseAt, towards, type MoonStory } from './moon';
import { ONSET_GAP, drop as setDown, grooveOf, heard, lifted, play } from './needle';
import { makeWorld } from './world';
import { Director, type Flight, type Focus, type Handle } from './gl/Director';
import { SECONDS, routeOf } from './gl/routes';
import { call } from './gl/calls';
import { sendForHouse } from './gl/baked';
import { Beasts, type Herding } from './gl/Beasts';
import { Estate } from './gl/Estate';
import { Film } from './gl/Film';
import { CHANTS } from './gl/harp';
import { drop, makeRipples } from './gl/ripples';
import { Hands, type Hover } from './gl/Hands';
import type { Picked } from './gl/touch';
import { Lake } from './gl/Lake';
import { Labels, type Insets, type LabelNodes, type Plate } from './gl/Labels';
import { Lights } from './gl/Lights';
import { ParticleField, type FieldControls } from './gl/ParticleField';
import { PostFX } from './gl/PostFX';
import { Pull } from './gl/Pull';
import { Metronome } from './gl/pace';
import { Rehearsal } from './gl/Rehearsal';
import { Scenery } from './gl/Scenery';
import { Sky } from './gl/Sky';
import { Study } from './gl/Study';
import { Valley } from './gl/Valley';
import { Tilt } from './ui/gesture';
import { Ledger, type Filters } from './ui/Ledger';
import { Notes } from './ui/Notes';
import { Album } from './ui/Album';
import { FilmWords } from './ui/FilmWords';
import { FrameView } from './ui/FrameView';
import { TableWords } from './ui/TableWords';
import { Tail } from './ui/Tail';
import { Leaf } from './ui/Leaf';
import { makeLeaf } from './ui/leafNodes';
import { StudyWords } from './ui/StudyWords';
import { makeShow } from './study/show';
import type { Craft } from './study/stage';
import { storyOf, type Story } from './stories';
import { makePins } from './gl/pins';
import { Hotspots } from './gl/Hotspots';
import { useArchive } from './useArchive';
import { redNoteOf, redOf, warning, type RedEntry } from './red';
import { ZONES, planOf } from './zones';
import { Chart } from './gl/Chart';
import threshold from './ui/threshold.html?raw';

const ACT_SECONDS = 22;
/** The show gives an animal of the Red Book this long. */
const BEAST_SECONDS = 7.2;
/** When in that time a point of the scene is open. */
const SHOWS = [7, 18];
/** Quiet time before the show takes over again; longer with something open. */
const IDLE = 14;
const IDLE_READING = 75;
/** On the light table one frame after another is taken under the loupe, seconds to each. */
const LOOKS = 2.4;
const SWEEP_SECONDS = 34;
const SUMMER_SECONDS = 15;
/** On arrival it is quicker: two thirds are there by the time the camera is. */
const ARRIVAL_SECONDS = 8;
/** The dial starts a little before the birds do. */
const DAWN = 5 * 60;

const query = new URLSearchParams(globalThis.location?.search ?? '');
const KIOSK = query.has('kiosk');

type Tier = {
  samples: number;
  mirror: number;
  shadows: number;
  dpr: number;
  tufts: number;
  /** Share of the baked pictures' full size to keep in memory. */
  detail: number;
  start?: number;
  /** How finely a species is made for its own stage. */
  craft: Craft;
  /** And how finely those that stand in the scenes themselves. */
  herd: Herding;
};
const TIERS: { [k: string]: Tier } = {
  high: {
    samples: 4,
    mirror: 1024,
    shadows: 2048,
    dpr: 1.75,
    tufts: 90000,
    detail: 1,
    craft: { shells: 14, strands: 16000, coarse: 1.1, shadows: 2048, cover: true, sparse: 1 },
    herd: { near: 11, far: 5, coarse: 1.5, blades: 14000 },
  },
  low: {
    samples: 2,
    mirror: 512,
    shadows: 1024,
    dpr: 1.4,
    tufts: 45000,
    detail: 0.5,
    craft: { shells: 10, strands: 8000, coarse: 1.3, shadows: 1024, cover: true, sparse: 0.6 },
    herd: { near: 7, far: 4, coarse: 1.8, blades: 8000 },
  },
  // A small screen held close: as sharp as it can be drawn, and it works its way up to that.
  phone: {
    samples: 2,
    mirror: 512,
    shadows: 1024,
    dpr: 2,
    tufts: 45000,
    detail: 0.5,
    start: 2,
    craft: { shells: 9, strands: 7000, coarse: 1.35, shadows: 1024, cover: true, sparse: 0.5 },
    herd: { near: 7, far: 4, coarse: 1.8, blades: 8000 },
  },
  min: {
    samples: 0,
    mirror: 256,
    shadows: 0,
    dpr: 1,
    tufts: 20000,
    detail: 0.5,
    craft: { shells: 5, strands: 0, coarse: 1.6, shadows: 0, cover: false, sparse: 0.35 },
    herd: { near: 0, far: 0, coarse: 2.4, blades: 2500 },
  },
};
const tier = (): Tier =>
  TIERS[query.get('q') ?? ''] ??
  (globalThis.matchMedia?.('(pointer: coarse), (max-width: 820px)').matches
    ? TIERS.phone
    : TIERS.high);

/** The species before and after one in the book of records, which goes round. */
const neighbours = (archive: Archive, id: number): [Species, Species] => {
  const n = archive.species.length;
  return [archive.species[(id + n - 1) % n], archive.species[(id + 1) % n]];
};

/** Whatever moves by itself moves once a frame, before the camera does. */
function Beat({ step }: { step: (delta: number) => void }) {
  const latest = useRef(step);
  latest.current = step;
  useFrame((_, delta) => latest.current(Math.min(delta, 0.1)), -20);
  return null;
}

/** Says when there is something on the canvas to look at. */
function Unveil({ onDrawn }: { onDrawn: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 3) onDrawn();
  });
  return null;
}

/** What the map says of one of its zones. */
function zoneLine(archive: Archive, zone: number) {
  const { stations } = planOf(archive).facts[zone];
  const names = stations.map(s => archive.stations[s]).filter(s => s.total);
  const [first] = names;
  return `${ZONES[zone].tell} ${
    names.length === 1
      ? `Рядом одна станция, ${first.id}.`
      : `Рядом ${plural(names.length, 'станция', 'станции', 'станций')}, больше всего записей у ${first.id}.`
  }`;
}
function zoneFigures(archive: Archive, zone: number): Array<[string, string]> {
  const { area, species, red } = planOf(archive).facts[zone];
  return [
    [`${nf.format(Math.round(area))} га`, 'на карте'],
    [String(species), 'видов рядом'],
    [String(red.length), 'под охраной'],
  ];
}

/** What a scene says for itself. */
function Words({
  act,
  archive,
  enter,
  leaving = false,
  trace = null,
  lunar = null,
  onLet,
  onStep,
  onMoon,
  zone = -1,
  onZone,
  leaf,
  onLeaf,
}: {
  act: Act;
  archive: Archive;
  /** What the doors into the piece do, while nobody has come in. */
  enter?: (withSound: boolean) => void;
  leaving?: boolean;
  /** The species in hand: the scene then speaks of it alone. */
  trace?: Trace | null;
  onLet?: () => void;
  /** To the species before or after it in the book of records. */
  onStep?: (by: number) => void;
  /** The zone of the map that is asked about: the scene then speaks of it alone. */
  zone?: number;
  /** Asks about a zone, or no longer. */
  onZone?: (zone: number) => void;
  /** Who of the Red Book stands in the scene. */
  leaf?: RedEntry;
  /** Turns it: on (1) or back (-1). */
  onLeaf?: (way: -1 | 1) => void;
  /** The moon in the hand: the scene then speaks of the nights it stood like that. */
  lunar?: MoonStory | null;
  /** A step on round its phases, or back; null lets it go. */
  onMoon?: (by: number | null) => void;
}) {
  const Title = leaving ? 'p' : 'h1';
  const mine = trace && !enter && !lunar ? archive.species[trace.species] : null;
  const page = act.key === 'red' && leaf && !enter && !mine ? leaf : null;
  const asked = act.key === 'map' && zone >= 0 && !mine ? zone : -1;
  // Taken while the scene stands, its name comes at once, not in step with the scene's words.
  const [came] = useState(() => mine !== null);
  return (
    <>
      <Title className="caption__title">{act.title}</Title>
      {mine && trace && (
        <p className={`caption__held${came ? '' : ' is-taken'}`}>
          <span>
            {mine.ru} <em>{mine.sci}</em>
          </span>
          <span className="caption__turn">
            <button
              type="button"
              onClick={() => onStep?.(-1)}
              disabled={leaving}
              aria-label="Предыдущий вид"
              title="Предыдущий вид  [ "
            >
              ‹
            </button>
            <small>
              {trace.species + 1} из {archive.species.length}
            </small>
            <button
              type="button"
              onClick={() => onStep?.(1)}
              disabled={leaving}
              aria-label="Следующий вид"
              title="Следующий вид  ] "
            >
              ›
            </button>
          </span>
          <button type="button" onClick={onLet} disabled={leaving}>
            Отпустить
          </button>
        </p>
      )}
      {lunar && !enter && (
        <p className="caption__held">
          <span>{lunar.name}</span>
          <span className="caption__turn">
            <button
              type="button"
              onClick={() => onMoon?.(-1)}
              disabled={leaving}
              aria-label="Луна на шаг назад"
              title="Луна на шаг назад"
            >
              ‹
            </button>
            <small>освещено {lunar.lit}</small>
            <button
              type="button"
              onClick={() => onMoon?.(1)}
              disabled={leaving}
              aria-label="Луна на шаг вперёд"
              title="Луна на шаг вперёд"
            >
              ›
            </button>
          </span>
          <button type="button" onClick={() => onMoon?.(null)} disabled={leaving}>
            Отпустить луну
          </button>
        </p>
      )}
      {page && (
        <p className="caption__held caption__page">
          <span>
            {page.species.ru} <em>{page.sci}</em>
          </span>
          <span className="caption__turn">
            <button
              type="button"
              onClick={() => onLeaf?.(-1)}
              disabled={leaving}
              aria-label="Предыдущий вид"
              title="Предыдущий вид  [ "
            >
              ‹
            </button>
            <small>
              {page.n + 1} из {redOf(archive).length}
            </small>
            <button
              type="button"
              onClick={() => onLeaf?.(1)}
              disabled={leaving}
              aria-label="Следующий вид"
              title="Следующий вид  ] "
            >
              ›
            </button>
          </span>
        </p>
      )}
      <p className="caption__line" aria-live={lunar ? 'polite' : undefined}>
        {lunar && !enter
          ? lunar.line
          : mine && trace
            ? heldLine(archive, trace, act.key)
            : asked >= 0
              ? zoneLine(archive, asked)
              : page
                ? `${warning(page)} ${page.tell}`
                : act.line(archive)}
      </p>
      {act.key === 'map' && !enter && (
        <p className="caption__zones">
          {ZONES.map((z, i) => (
            <button
              key={z.key}
              type="button"
              aria-pressed={zone === i}
              disabled={leaving}
              style={{ '--stone': z.tone } as React.CSSProperties}
              onClick={() => onZone?.(i)}
            >
              {z.name}
            </button>
          ))}
        </p>
      )}
      {enter ? (
        <div className="caption__enter">
          <button type="button" className="primary" onClick={() => enter(true)} disabled={leaving}>
            Войти со звуком
          </button>
          <button type="button" onClick={() => enter(false)} disabled={leaving}>
            Войти без звука
          </button>
          <p className="caption__how">Проведите вверх, чтобы перейти к следующей сцене</p>
        </div>
      ) : (
        <dl>
          {(lunar
            ? lunar.figures
            : mine && trace
              ? heldFigures(archive, trace)
              : asked >= 0
                ? zoneFigures(archive, asked)
                : page
                  ? heldFigures(archive, traceOf(archive, page.species.id))
                  : act.figures(archive)
          ).map(([n, what], i) => (
            <div key={lunar ? i : what}>
              <dt>{n}</dt>
              <dd>{what}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/** What a berry is made of, in words. */
const tally = ({ heard, seen }: Pick<Berry, 'heard' | 'seen'>) =>
  [
    heard && plural(heard, 'голос', 'голоса', 'голосов'),
    seen && plural(seen, 'снимок', 'снимка', 'снимков'),
  ]
    .filter(Boolean)
    .join(' и ');

/**
 * Name of whoever is under the hand. In a flock that is somebody else every moment, which
 * is nothing the rest of the page has to hear about.
 */
function Tip({
  archive,
  except,
  show,
}: {
  archive: Archive;
  except: number | undefined;
  show: React.MutableRefObject<(hover: Hover | null) => void>;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  show.current = setHover;
  if (!hover || (except === hover.index && !hover.berry)) return null;
  const { berry } = hover;
  return (
    <div className="tip" style={{ transform: `translate(${hover.x + 16}px, ${hover.y + 14}px)` }}>
      {(berry?.species ?? archive.species[archive.sp[hover.index]]).ru}
      <small>
        {berry
          ? `${archive.stations[berry.station].id}, ${tally(berry)}`
          : `${archive.src[hover.index] === 1 ? 'увидено' : 'услышано'} ${formatDate(archive, archive.day[hover.index])}, ${clock(archive.minute[hover.index])}`}
      </small>
    </div>
  );
}

function supportsWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

export function Installation({ onExit }: { onExit?: () => void }) {
  const { archive, error } = useArchive();
  const [webgl] = useState(() => {
    const can = supportsWebGL();
    if (can) sendForHouse(tier().detail);
    return can;
  });
  if (!webgl) {
    return (
      <div className="piece piece--still">
        <p>
          Эта работа рисуется в WebGL 2, а браузер его не поддерживает или отключил. Попробуйте
          свежий Chrome, Safari или Firefox.
        </p>
      </div>
    );
  }
  if (error)
    return (
      <div className="piece piece--still">
        <p>Архив не загрузился ({error}). Обновите страницу.</p>
      </div>
    );
  // The same words the page came with, in the same places.
  if (!archive)
    return KIOSK ? (
      <div className="piece is-closed" />
    ) : (
      <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: threshold }} />
    );
  return <Piece archive={archive} onExit={onExit} />;
}

function Piece({ archive, onExit }: { archive: Archive; onExit?: () => void }) {
  const [quality] = useState(tier);
  const [calm] = useState(() =>
    Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(KIOSK);
  const [drawn, setDrawn] = useState(false);
  const [auto, setAuto] = useState(true);
  const [showing, setShowing] = useState(false);
  const [sound, setSound] = useState(false);
  const [ledger, setLedger] = useState(false);
  const [notes, setNotes] = useState(false);
  /** The point of the scene that is open, as `stories.ts` names it. */
  const [open, setOpen] = useState<string | null>(null);
  const [held, setHeld] = useState(-1);
  /** The moon of «Лето» taken in the hand: its phase to a thirty-second of the round, or null. */
  const [moon, setMoon] = useState<number | null>(null);
  /** The zone of the map that is asked about, or -1. */
  const [zone, setZone] = useState(-1);
  /** The page the Red Book is open at. */
  const [page, setPage] = useState(0);
  const [filters, setFilters] = useState<Filters>({ kind: -1, window: [0, 1440] });
  /** The film of the camera traps is in the scenes. */
  const [film, setFilm] = useState(() => HAS_FILM && query.has('film'));
  const rolling = film && started;
  /** The clip in its gate, and the one that has been entered, or null. */
  const [inGate, setInGate] = useState<{ clip: number; of: number[] }>({ clip: -1, of: [] });
  const [entered, setEntered] = useState<number | null>(null);
  /** The photograph made from it is over it. */
  const [printed, setPrinted] = useState(false);
  /** The light table, with the roll on it: how that is cut, and what of it is left there. */
  const [table, setTable] = useState(false);
  const [by, setBy] = useState<By>('month');
  const [left_, setLeft_] = useState<Left>('all');
  const [only, setOnly] = useState<string | null>(null);
  const [pointed, setPointed] = useState({ clip: -1, strip: -1 });
  const strips = useMemo(() => stripsBy(by, left_, only), [by, left_, only]);
  /** What has been put into the scenes from there, and nothing else. */
  const [roll, setRoll] = useState<{ name: string; clips: number[] } | null>(null);
  const act = ACTS[index];
  const lunar = useMemo(() => (moon === null ? null : moonStory(archive, moon)), [archive, moon]);
  // The words of the scene before stay on the page while they fade.
  const [told, setTold] = useState({ act, started, rolling });
  const [left, setLeft] = useState<typeof told | null>(null);
  if (told.act !== act || (told.started && told.rolling !== rolling)) {
    setLeft(calm ? null : told);
    setTold({ act, started, rolling });
  }

  // Held upright, some things have to stand differently to be seen at all.
  const [tall, setTall] = useState(() => upright(globalThis.innerWidth, globalThis.innerHeight));
  useEffect(() => {
    const turned = () => setTall(upright(globalThis.innerWidth, globalThis.innerHeight));
    globalThis.addEventListener('resize', turned);
    return () => globalThis.removeEventListener('resize', turned);
  }, []);
  const context = useMemo(() => makeContext(archive), [archive]);
  const built = useRef(new Map<number, Layout>()).current;
  const layout = useMemo(() => {
    const made = built.get(index) ?? ACTS[index].build(context);
    built.set(index, made);
    return made;
  }, [index, context, built]);
  // At the door there is nothing to press but the door.
  const labels = useMemo(
    // And while the film goes through a scene, its point is where the frame in the gate was taken.
    () =>
      !started
        ? []
        : rolling
          ? takenAt(archive, act.key, inGate.clip)
          : labelsFor(archive, act.key, held, tall, page),
    [archive, act.key, started, rolling, held, tall, page, inGate.clip]
  );
  const story = useMemo(() => (open ? storyOf(archive, open) : null), [archive, open]);
  /** What the archive holds of the species in hand. */
  const trace = useMemo(() => (held >= 0 ? traceOf(archive, held) : null), [archive, held]);
  const pins = useRef(makePins());
  /** A species opens on a stage of its own; any other point opens where it is. */
  const studied = story?.species === undefined ? null : story;
  /** The photographs of the camera traps, behind the eyes in the grass. */
  const album = story?.photos ? story : null;
  /** One or the other has the whole window, or a frame of the film has. */
  const paged = !!(studied ?? album) || entered !== null || (table && rolling);
  /** What is on the film in this scene: its cut, or of that the species in hand alone. */
  const cut = CUTS[act.key];
  const inHand = held >= 0 ? archive.species[held] : null;
  const filmed = inHand !== null && framesOf(inHand.sci).length > 0;
  const frames = useMemo(
    () =>
      inHand && filmed ? hisAlone(cut, inHand.sci) : roll ? rollOf(cut, roll.clips) : cut.frames,
    [cut, inHand, filmed, roll]
  );
  // Until it has been wound over to this cut, its opening frame is on its way to the gate.
  const first = startOf(cut, frames);
  const gateClip = inGate.of === frames ? inGate.clip : first;
  const gateSpecies = useMemo(() => {
    const { sci } = someone(CLIPS[gateClip].who);
    return sci ? archive.species.findIndex(s => s.sci === sci) : -1;
  }, [archive, gateClip]);
  const reel = useRef(makeFilm(frames));
  reel.current.on = rolling;
  reel.current.strips = strips;
  if (reel.current.table) reel.current.table.on = table && rolling;
  /** What comes after what for whoever goes from frame to frame: as they hang, or as they lie. */
  const sequence = useMemo(
    () => (table ? strips.flatMap(s => s.clips) : frames),
    [table, strips, frames]
  );
  pins.current.open = album ? null : (story?.key ?? null);
  const show = useRef(makeShow());
  const focus = useRef<Focus>({ at: new Vector3(), weight: 0 });
  const toward = useRef<Focus>({ at: new Vector3(), weight: 0 });
  const nearer = useRef(0);
  const leaf = useRef(makeLeaf());
  const bodies = useMemo(() => bodiesFor(archive, act.key), [archive, act.key]);

  // Everything the render loop reads lives in refs; React only handles the page.
  const world = useMemo(() => makeWorld(ACTS[0].hour, ACTS[0].stage), []);
  const pointerWorld = useMemo(() => new Vector3(0, -999, 0), []);
  const via = useMemo(() => new Vector3(0, 80, 0), []);
  const pointer = useRef({ x: 0, y: 0 });
  const tilt = useMemo(() => new Tilt(), []);
  useEffect(() => () => tilt.dispose(), [tilt]);
  const handle = useRef<Handle>({ yaw: 0, pitch: 0, held: false, touched: 0 });
  const flight = useRef<Flight>({
    t: 1,
    seconds: 5,
    route: 'orbit',
    next: { route: 'orbit', seconds: 5 },
  });
  const bowl = useMemo(() => new Vector3(...wayIn(archive).at), [archive]);
  const progress = useRef(0);
  const gain = useRef(1);
  const hourOverride = useRef<number | null>(null);
  const ripples = useRef(makeRipples());
  const nodes = useRef<LabelNodes>(new Map());
  const insets = useRef<Insets>({
    top: 70,
    right: 24,
    bottom: 90,
    captionWidth: 0,
    captionHeight: 0,
    edge: 18,
  });
  const caption = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const tip = useRef<(hover: Hover | null) => void>(() => undefined);
  const reading = useRef<HTMLSpanElement>(null);
  /** Whose voice the needle has just let out: written beside the needle itself. */
  const said = useRef<HTMLDivElement>(null);
  /** The moon's handle: it goes where the moon is in the sky. */
  const moonNode = useRef<HTMLDivElement>(null);
  /** The same moon as it is being turned, to the pixel; the words wait for whole steps. */
  const moonLive = useRef<number | null>(null);
  const moonDrag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const controls = useRef<FieldControls>({
    herd: [],
    pointer: pointerWorld,
    pointerStrength: 0,
    window: [0, 1440],
    dayCursor: -1,
    species: -1,
    station: -1,
    kind: -1,
    picked: -1,
    sweep: -1,
    creature: ACTS[0].creature,
    drift: ACTS[0].drift,
    sung: Array.from({ length: 8 }, () => new Vector2(-1, -99)),
    chant: Array.from({ length: CHANTS }, () => new Vector2(-1, -99)),
    baton: new Vector4(),
    gaze: new Vector2(),
    spin: 0,
    hang: archive.stations.map(() => new Vector4()),
    ripe: 0,
    raised: archive.stations.map(() => 0),
    bunch: -1,
    berry: -1,
    knock: -1,
    swing: 0,
    dayPoint: -1,
    moon: new Vector2(LAKE_PHASE, 0),
    needle: -1,
    onset: new Vector2(-99, 0),
    lamp: -1,
    petal: -1,
    petalScale: new Float32Array(24).fill(1),
    petals: [...archive.hourly.audio],
    pose: poseOf(tall),
    zone: -1,
    zoneOver: -1,
    ears: archive.stations.map(() => 1),
    page: 0,
    flock: -1,
    startled: [],
    clap: -Infinity,
    live: null,
    birds: null,
  });

  const c = controls.current;
  c.window = filters.window;
  c.pose = poseOf(tall);
  c.kind = filters.kind;
  c.picked = story?.record ?? -1;
  c.creature = act.creature;
  c.drift = calm ? act.drift * 0.3 : act.drift;
  // An open singer, string or station stands out from the rest for as long as it is open.
  const alone = story?.record === undefined ? story : null;
  // In the Red Book the species in hand has its page, if it has one there at all.
  const red = redOf(archive);
  const entry = red.find(e => e.species.id === held) ?? red[page];
  c.page = entry.n;
  /** Whom the scene speaks of while nobody points at anyone else. */
  const spoken =
    held >= 0
      ? held
      : act.key === 'red'
        ? entry.species.id
        : // Whoever is in the gate of the film is found in the scene as well.
          rolling && ['tail', 'choir', 'index'].includes(act.key)
          ? gateSpecies
          : -1;
  c.species = held >= 0 ? held : (alone?.species ?? spoken);
  c.station = act.key === 'index' ? -1 : (alone?.station ?? -1);
  c.zone = act.key === 'map' && held < 0 ? zone : -1;
  c.ears = useMemo(() => {
    const near = zone >= 0 ? planOf(archive).facts[zone].stations : null;
    return archive.stations.map((s, i) =>
      trace ? (trace.stations[i] ? 1 : 0) : near ? (near.includes(i) ? 1 : 0.15) : s.total ? 1 : 0.4
    );
  }, [archive, zone, trace]);

  /** The page's state as the loops and listeners see it. */
  const live = useRef({
    ledger,
    notes,
    open,
    held,
    filters,
    auto,
    started,
    index,
    sound,
    studied,
    paged,
    rolling,
    frames,
    sequence,
    table,
    gateClip,
    entered,
    page: entry.n,
    spoken,
  });
  live.current = {
    ledger,
    notes,
    open,
    held,
    filters,
    auto,
    started,
    index,
    sound,
    studied,
    paged,
    rolling,
    frames,
    sequence,
    table,
    gateClip,
    entered,
    page: entry.n,
    spoken,
  };

  // ------------------------------------------------------------------ sound
  const scape = useRef<Soundscape | null>(null);
  const toggleSound = useCallback((on: boolean) => {
    if (on && !scape.current) scape.current = new Soundscape(new AudioContext());
    const s = scape.current;
    if (s) {
      if (on) void (s.ctx as AudioContext).resume();
      s.fade(on);
    }
    setSound(on);
  }, []);
  // The whole choir is called on at once, so by then its voices should be ready.
  useEffect(() => {
    if (sound) void scape.current?.rehearse(archive.species);
  }, [sound, archive]);
  useEffect(() => () => void (scape.current?.ctx as AudioContext | undefined)?.close(), []);

  const seats = useMemo(() => choirSeats(archive), [archive]);
  const singer = useRef<HTMLDivElement>(null);
  const plate = useMemo(
    (): Plate => ({
      node: singer,
      over: id => {
        const s = archive.species[id];
        const seat = act.key === 'choir' ? seats.get(id) : undefined;
        if (seat) return [seat.x, singerHeight(s) + 1, seat.z];
        return act.key === 'tail' ? stringPeg(archive, id) : null;
      },
      write: id => {
        const s = archive.species[id];
        const [name, note, line] = singer.current?.children ?? [];
        if (!name) return;
        const many = act.key === 'choir' ? heardOf(s) : s.count;
        name.textContent = s.ru;
        note.textContent = plural(many, 'запись', 'записи', 'записей');
        // The voice itself, loud and quiet, lit up as far as it has been heard.
        const swell = swellOf(s.sci);
        const long = swell.reduce((n, v, i) => (v > 0.08 ? i : n), 0) + 1;
        const d = swell
          .slice(0, long)
          .map(
            (v, i) => `M${i * 2.5 + 1} ${(11 - v * 10).toFixed(1)}V${(11.6 + v * 10).toFixed(1)}`
          )
          .join('');
        const heard = ((long / SWELL_STEPS) * PHRASE).toFixed(2);
        line.innerHTML = `<svg width="${long * 2.5}" height="23"><path d="${d}"/><path class="on" style="animation-duration:${heard}s" d="${d}"/></svg>`;
      },
    }),
    [archive, act.key, seats]
  );
  const slot = useRef(0);
  const choirSlot = useRef(0);
  const sing = useCallback(
    (i: number, near = 0.6, delay = 0) => {
      const s = controls.current.sung;
      s[slot.current].set(i, world.time + delay);
      slot.current = (slot.current + 1) % s.length;
      if (ACTS[live.current.index].key === 'stations') {
        // Out over the vines from wherever it was heard.
        const { lat, lng } = archive.stations[archive.st[i]];
        call(...archive.projection.project(lat, lng), world.time + delay, 0.5 + 0.9 * near);
      }
      const scapeNow = scape.current;
      if (!scapeNow) return;
      const x = Math.sin(i * 2.4) * 0.8;
      scapeNow.sing(archive.species[archive.sp[i]], x, near, scapeNow.ctx.currentTime + delay);
    },
    [archive, world]
  );
  const chant = useCallback(
    (species: number, near = 0.9) => {
      const voices = controls.current.chant;
      const mine = voices.find(v => v.x === species) ?? voices[choirSlot.current++ % voices.length];
      mine.set(species, world.time);
      // On the lake a voice is also a ring on the water, where its singer stands.
      const at = ACTS[live.current.index].key;
      const seat = at === 'choir' ? seats.get(species) : undefined;
      const rank = at === 'tail' ? (species / archive.species.length) * 1.6 - 0.8 : 0;
      scape.current?.sing(archive.species[species], seat ? seat.x / 30 : rank, near);
      if (seat) drop(ripples.current, seat.x, seat.z, world.time, 1.2);
      else if (at === 'tail') {
        // A hung string lets its note fall to the water under it.
        const [x, z] = tailAt(archive, species);
        drop(ripples.current, x, z, world.time, 0.4);
      }
    },
    [archive, world, seats]
  );

  // -------------------------------------------------------------- navigation
  const touched = useRef(performance.now());
  const dwell = useRef(0);
  /** Species the photographs were asked for from, or null. */
  const cameFrom = useRef<string | null>(null);
  /** The show has opened a point by itself, and will shut it. */
  const guided = useRef(false);
  /** Pages of the Red Book the show has turned in this visit to it. */
  const leafed = useRef(0);
  /** And frames of the film it has pulled through while it stood in one. */
  const framed = useRef(0);
  const summer = useRef(-1);
  /** Asked for from the ledger it goes day by day, to be read. */
  const reread = useRef(false);
  /** The needle is down already: the rest of the record is cut in a moment. */
  const hurried = useRef(false);
  /** Minute the dial's hand is on. */
  const hand = useRef(DAWN);
  /** Minute a visitor is holding it at, or null. */
  const turned = useRef<number | null>(null);
  const touch = useCallback(() => {
    touched.current = performance.now();
    dwell.current = 0;
  }, []);

  // -------------------------------------------------------------- the film
  const pullAway = useRef({ heard: 0 });
  useEffect(() => {
    const f = reel.current;
    f.tell = clip => setInGate({ clip, of: live.current.frames });
    f.point = (clip, strip) => setPointed({ clip, strip });
    // Heard by the claws it runs over; wound over they come too fast to be told apart.
    f.tick = speed => {
      const now = performance.now();
      if (now - pullAway.current.heard < 75) return;
      pullAway.current.heard = now;
      const quick = Math.min(1, Math.abs(speed) / 20);
      scape.current?.sprocket(Math.sign(speed) * 0.25, 0.55 - 0.3 * quick);
    };
  }, []);
  /** Into a frame: it comes off the film and takes the window. */
  const enterFrame = useCallback((clip: number, print = false) => {
    if (clip === LEADER) return;
    const f = reel.current;
    f.inside = makeInside(clip, print);
    f.over = null;
    // Off the table one may go into what is not on the film of this scene at all.
    const on = f.frames.indexOf(clip);
    if (on >= 0) f.reel.goal = nearestTurn(f.reel.at, on, f.frames.length);
    f.touched = performance.now();
    guided.current = false;
    tip.current(null);
    setOpen(null);
    setLedger(false);
    setEntered(clip);
    setPrinted(print);
    scape.current?.shutter(0, 0.7);
  }, []);
  /** The photograph made from the frame one is in comes up over it, or goes off it. */
  const develop = useCallback((on: boolean) => {
    const i = reel.current.inside;
    if (!i || i.print === on) return;
    Object.assign(i, { print: on, lineTo: on ? 0 : 1, shown: on ? 0 : -1, held: false });
    setPrinted(on);
    if (on) scape.current?.shutter(0, 0.7);
  }, []);
  /** And out of it: it goes back to its place. */
  const leaveFrame = useCallback(() => {
    const f = reel.current;
    if (f.inside) f.inside.out = true;
    f.touched = performance.now();
    setEntered(null);
  }, []);
  /** On by a frame, whether one is looked at from outside or from inside. */
  const stepFrame = useCallback((by: -1 | 1) => {
    const f = reel.current;
    const { sequence: all } = live.current;
    f.touched = performance.now();
    if (!f.inside || f.inside.out) {
      stepReel(f.reel, by);
      return;
    }
    const i = f.inside;
    // From a photograph one goes on to the next of those.
    const next = i.print
      ? nextPrint(i.clip, by, all)
      : all[(all.indexOf(i.clip) + by + all.length) % all.length];
    if (next === i.clip) return;
    Object.assign(i, {
      was: i.clip,
      clip: next,
      way: by,
      pulled: 0,
      since: 0,
      pan: 0,
      torch: null,
      devWas: i.dev,
      lineWas: i.line,
      dev: 0,
      line: 0,
      lineTo: 0,
      held: false,
      shown: -1,
    });
    f.reel.held = false;
    const on = f.frames.indexOf(next);
    if (on >= 0) f.reel.goal = nearestTurn(f.reel.at, on, f.frames.length);
    setEntered(next);
  }, []);
  const toggleFilm = useCallback(
    (on?: boolean) => {
      if (!HAS_FILM) return;
      touched.current = performance.now();
      dwell.current = 0;
      leaveFrame();
      setOpen(null);
      tip.current(null);
      setZone(-1);
      moonLive.current = null;
      setMoon(null);
      setTable(false);
      setFilm(v => on ?? !v);
    },
    [leaveFrame]
  );
  /** The whole roll on the light table, cut as the film of this scene is; or off it again. */
  const layOut = useCallback(
    (on: boolean, byHand = true) => {
      if (byHand) touch();
      setTable(on);
      setPointed({ clip: -1, strip: -1 });
      if (!on) return;
      tip.current(null);
      setBy(BY[ACTS[live.current.index].key]);
      setLeft_('all');
      setOnly(null);
      scape.current?.shutter(0, 0.5);
    },
    [touch]
  );
  /** On to the film, with nobody on it but this species, or with everyone for −1. */
  const watch = useCallback(
    (id: number) => {
      toggleFilm(true);
      setHeld(id);
    },
    [toggleFilm]
  );

  /** A piece on the table: into its frame, or, by its leader, that strip alone and back. */
  const takePiece = useCallback(
    (clip: number, strip: number) => {
      touch();
      if (clip >= 0) enterFrame(clip);
      else if (strips[strip]) setOnly(only === null ? strips[strip].key : null);
    },
    [enterFrame, only, strips, touch]
  );
  /** Off the table and into the scenes, with nothing on the film but what was left there. */
  const thread = useCallback(() => {
    const strip = only === null ? null : (strips[0] ?? null);
    if (strip || left_ !== 'all') {
      const sci = by === 'who' && left_ === 'all' ? someone(CLIPS[strip!.clips[0]].who).sci : null;
      const id = sci ? archive.species.findIndex(s => s.sci === sci) : -1;
      // A species is taken in the hand, and then all the scenes know of it, not the film alone.
      setHeld(id);
      setRoll(
        id >= 0 ? null : { name: rollName(by, strip, left_), clips: strips.flatMap(s => s.clips) }
      );
    }
    layOut(false);
  }, [archive, by, layOut, left_, only, strips]);

  const go = useCallback(
    (next: number) => {
      const to = (next + ACTS.length) % ACTS.length;
      leaveFrame();
      setTable(false);
      setIndex(from => {
        if (from === to) return from;
        const f = flight.current;
        const route = routeOf(world.stage, f.t >= 1 ? ACTS[from] : null, ACTS[to]);
        f.next = { route, seconds: calm ? 1.6 : SECONDS[route] };
        // Woven from the moment its place comes into view.
        reread.current = false;
        hurried.current = false;
        summer.current = ACTS[to].key === 'season' ? (route === 'orbit' ? -0.08 : -0.45) : -1;
        return to;
      });
      dwell.current = 0;
      setOpen(null);
      tip.current(null);
    },
    [calm, leaveFrame, world]
  );

  /** Out of a frame, to the place in the valley where it was taken. */
  const showPlace = useCallback(
    (clip: number) => {
      const { camera } = CLIPS[clip];
      leaveFrame();
      if (standsIn(archive, act.key, camera)) return;
      // Views with nobody in them are on the map alone.
      const to = CUTS.land.frames.includes(clip) ? 'land' : 'map';
      reel.current.want = clip;
      go(ACTS.findIndex(a => a.key === to));
    },
    [act.key, archive, go, leaveFrame]
  );

  const begin = useCallback(
    (withSound: boolean) => {
      if (withSound) toggleSound(true);
      if (!calm) tilt.listen(withSound);
      // Whoever goes in needs the valley now, whatever is still missing here.
      door.open();
      setStarted(true);
      touch();
      go(1);
    },
    [calm, go, tilt, toggleSound, touch]
  );

  // ------------------------------------------------- the record of the summer
  const groove = useMemo(() => grooveOf(archive), [archive]);
  const needle = useRef(lifted());
  /** Carried in the hand it does not go on by itself. */
  const carried = useRef(false);
  /** The last thing the needle let out: when, whose, and which record. */
  const onset = useRef({ when: -1, species: -1, record: -1 });
  const hissing = useRef(false);
  const [playing, setPlaying] = useState(false);
  const passes = useCallback(
    (i: number) => {
      const { filters: f, held: only } = live.current;
      return (
        (f.kind < 0 || archive.kind[i] === f.kind) &&
        (only < 0 || archive.sp[i] === only) &&
        archive.minute[i] >= f.window[0] &&
        archive.minute[i] <= f.window[1]
      );
    },
    [archive]
  );
  /** What the needle lets out as it passes a record: a voice, or the shutter that saw it. */
  const utter = useCallback(
    (i: number) => {
      onset.current = { when: world.time, species: archive.sp[i], record: i };
      controls.current.onset.set(world.time, archive.src[i]);
      if (archive.src[i] !== 1) {
        sing(i, 0.72);
        return;
      }
      const s = controls.current.sung;
      s[slot.current].set(i, world.time);
      slot.current = (slot.current + 1) % s.length;
      scape.current?.shutter(Math.sin(i * 2.4) * 0.8, 0.5);
    },
    [archive, sing, world]
  );
  /** Sets the needle down on a moment of the summer, and the record plays from there. */
  const setNeedle = useCallback(
    (at: number) => {
      // Whoever cannot wait for the record to be cut has the rest of it in a moment.
      hurried.current = true;
      setDown(groove, needle.current, at);
      needle.current.playing = true;
      setPlaying(true);
    },
    [groove]
  );
  /** In the hand it says what it is carried over, one voice at a time; let go, it plays. */
  const carry = useCallback(
    (at: number | null) => {
      const n = needle.current;
      carried.current = at !== null;
      if (at === null) {
        n.playing = true;
        setPlaying(true);
        return;
      }
      setDown(groove, n, at);
      if (world.time - onset.current.when < ONSET_GAP * 1.4) return;
      for (let k = n.next; k < Math.min(groove.order.length, n.next + 24); k += 1) {
        if (groove.when[k] - n.at > 0.03) break;
        const i = groove.order[k];
        if (i !== onset.current.record && passes(i)) {
          utter(i);
          break;
        }
      }
    },
    [groove, passes, utter, world]
  );
  const pauseNeedle = useCallback(() => {
    const n = needle.current;
    n.playing = !n.playing && n.at >= 0;
    setPlaying(n.playing);
  }, []);
  /** Plays on from where the needle is, or from the eve of the first day there is sound of. */
  const playSummer = useCallback(() => {
    const n = needle.current;
    if (n.playing) {
      pauseNeedle();
      return;
    }
    if (!live.current.sound) toggleSound(true);
    // Asked for before the record is cut to the end, the rest of it comes in a moment.
    hurried.current = true;
    if (n.at < 0 || n.at > groove.days - 0.02)
      setDown(groove, n, archive.meta.acousticSpan[0] - 0.2);
    n.playing = true;
    setPlaying(true);
    touch();
  }, [archive, groove, pauseNeedle, toggleSound, touch]);
  const liftNeedle = useCallback(() => {
    Object.assign(needle.current, lifted());
    setPlaying(false);
  }, []);

  /** A stroke up the screen leads on, down leads back; at the door it leads in. */
  const turnPage = useCallback(
    (way: -1 | 1) => {
      const s = live.current;
      if (s.started) go(s.index + way);
      else if (way > 0) begin(false);
    },
    [begin, go]
  );

  const hold = useCallback(
    (species: number) => {
      const taken = live.current.held !== species;
      setHeld(taken ? species : -1);
      // Taken, it is the scene that answers: the words about it step aside.
      if (taken) setOpen(null);
      if (archive.species[species].voice !== 'none') chant(species);
    },
    [archive, chant]
  );

  /** The species in hand gives way to its neighbour in the book: fewer records, or more. */
  const stepHeld = useCallback(
    (by: number) => {
      const from = live.current.held;
      if (from < 0) return;
      const many = archive.species.length;
      const next = (from + by + many) % many;
      setHeld(next);
      if (archive.species[next].voice !== 'none') chant(next);
    },
    [archive, chant]
  );

  /** Asks the Red Book for its next animal, and that one answers. */
  const leafOver = useCallback(
    (way: -1 | 1) => {
      const next = (live.current.page + way + red.length) % red.length;
      setOpen(null);
      setHeld(-1);
      setPage(next);
      scape.current?.scatter(way);
      const { species } = red[next];
      if (species.voice !== 'none')
        globalThis.setTimeout(() => {
          const s = live.current;
          if (s.page === next && ACTS[s.index].key === 'red') chant(species.id);
        }, 2600);
    },
    [chant, red]
  );

  /** Opens the Red Book at a page, from wherever one is. */
  const showLeaf = useCallback(
    (n: number) => {
      setOpen(null);
      setHeld(-1);
      setLedger(false);
      setPage(n);
      go(ACTS.findIndex(a => a.key === 'red'));
    },
    [go]
  );

  /** When a visitor last led the choir or the harp; for a while after, neither leads itself. */
  const conducted = useRef(-Infinity);
  const conduct = useCallback(
    (species: number, high: number) => {
      const s = live.current;
      if (s.held >= 0 && s.held !== species) return;
      conducted.current = performance.now();
      const last = controls.current.chant.find(v => v.x === species);
      if (last && world.time - last.y < 0.35) return;
      // The higher the hand, the louder.
      chant(species, 0.3 + 0.7 * high);
    },
    [chant, world]
  );

  /** A berry touched: the bunch swings, and the bird the berry stands for is heard. */
  const touchBerry = useCallback(
    ({ bunch, berry }: Picked) => {
      const { x, berries } = harvest(archive)[bunch];
      controls.current.knock = bunch;
      const own = berries[berry];
      scape.current?.pluck(own ? Math.min(1, own.count / 160) ** 0.3 : 0, Math.max(-1, x / 60));
      // An animal only ever photographed has no voice to give.
      if (own?.heard) chant(own.species.id, 0.85);
    },
    [archive, chant]
  );

  /** A lantern is heard first, and after it a few of those let go with it, as they came. */
  const playLamp = useCallback(
    (record: number) => {
      const { release, releases } = lanternsOf(archive);
      const { records } = releases[release[record]];
      const from = records.indexOf(record);
      const n = Math.min(6, records.length);
      for (let k = 0; k < n; k += 1)
        sing(
          records[(from + Math.floor((k / n) * records.length)) % records.length],
          0.8,
          k * 0.34
        );
    },
    [archive, sing]
  );

  /** The hand goes to that hour, its petal opens, and a few of its voices are heard. */
  const callHour = useCallback(
    (hour: number) => {
      turned.current = hour * 60 + 5;
      globalThis.setTimeout(() => (turned.current = null), 260);
      // Of a flower folded to one species the petal is that species' alone.
      const only = live.current.held;
      const heard: number[] = [];
      for (let i = 0; i < archive.count; i += 1)
        if (
          archive.src[i] === 0 &&
          Math.floor(archive.minute[i] / 60) === hour &&
          (only < 0 || archive.sp[i] === only)
        )
          heard.push(i);
      const n = Math.min(6, heard.length);
      for (let k = 0; k < n; k += 1)
        sing(heard[Math.floor(((k + 0.5) / n) * heard.length)], 0.8, 0.15 + k * 0.18);
    },
    [archive, sing]
  );

  /** Puts up a station's flock: a ring runs out over the vines and some of them call. */
  const flushed = useRef(new Map<number, number>()).current;
  const startle = useRef(0);
  const flush = useCallback(
    (station: number, loud = 1) => {
      // Birds that have just been put up cannot be put up again.
      if (world.time - (flushed.get(station) ?? -99) < 3.5) return;
      flushed.set(station, world.time);
      controls.current.startled.push(station);
      const { lat, lng } = archive.stations[station];
      const [x, z] = archive.projection.project(lat, lng);
      call(x, z, world.time, loud);
      scape.current?.wings(x / 40, loud);
      const own: number[] = [];
      for (let i = 0; i < archive.count; i += 1)
        if (archive.st[i] === station && archive.src[i] === 0) own.push(i);
      const n = Math.min(loud < 1 ? 2 : 6, own.length);
      for (let k = 0; k < n; k += 1)
        sing(own[Math.floor(Math.random() * own.length)], 0.8 * loud, 0.08 + k * 0.13);
    },
    [archive, flushed, sing, world]
  );

  /** Opens a point of the scene where it stands, and shuts it if it is open already. */
  const openAt = useCallback(
    (key: string | null) => {
      guided.current = false;
      cameFrom.current = null;
      // A zone answers in the words of the scene itself; asked again, it lies down.
      if (key?.startsWith('zone:')) {
        const next = Number(key.slice(5));
        pins.current.seen.add(key);
        setOpen(null);
        setHeld(-1);
        setZone(was => (was === next ? -1 : next));
        return;
      }
      if (key === null || key === live.current.open) {
        setOpen(null);
        return;
      }
      pins.current.seen.add(key);
      setOpen(key);
      tip.current(null);
      const [what, id] = key.split(':');
      const at = ACTS[live.current.index].key;
      if (what === 'record') sing(Number(id), 1);
      // The hand on a glass singer or a string has sounded it already.
      else if (what === 'species' && archive.species[Number(id)].voice !== 'none') {
        const last = controls.current.chant.find(v => v.x === Number(id));
        if (!last || world.time - last.y > 0.5) chant(Number(id));
      } else if (what === 'station' && at === 'land') flush(Number(id));
    },
    [archive, chant, flush, sing, world]
  );
  const shut = useCallback(() => {
    setOpen(null);
    // Out of a frame that was entered from the table one is at the table again.
    if (live.current.entered === null) setTable(false);
    leaveFrame();
  }, [leaveFrame]);
  const isGuided = useCallback(() => guided.current, []);
  const singStory = useCallback(
    (s: Story) => {
      if (s.record !== undefined) sing(s.record, 1);
      else if (s.species !== undefined) chant(s.species);
    },
    [chant, sing]
  );

  /** Takes the moon at a phase, or lets it go back to where it hung. */
  const takeMoon = useCallback(
    (phase: number | null) => {
      moonLive.current = phase === null ? null : phase - Math.floor(phase);
      setMoon(phase === null ? null : (((Math.round(phase * 32) % 32) + 32) % 32) / 32);
      if (phase !== null) setOpen(null);
      touch();
    },
    [touch]
  );

  // A zone is asked about on the map alone.
  useEffect(() => {
    if (act.key !== 'map') setZone(-1);
  }, [act.key]);

  // The animal of the Red Book that is in the gate of the film comes to the glade itself.
  useEffect(() => {
    if (!rolling || act.key !== 'red' || held >= 0) return;
    const at = red.findIndex(e => e.species.id === gateSpecies);
    if (at >= 0) setPage(at);
  }, [rolling, act.key, held, red, gateSpecies]);

  // The moon is taken in «Лето» alone, and is let go on the way out of it.
  useEffect(() => {
    if (act.key === 'season') return;
    moonLive.current = null;
    setMoon(null);
  }, [act.key]);

  // Order of retreat for Escape, and for a room that has gone quiet.
  const reset = useCallback(() => {
    setLedger(false);
    setNotes(false);
    setOpen(null);
    setHeld(-1);
    setZone(-1);
    moonLive.current = null;
    setMoon(null);
    setFilters({ kind: -1, window: [0, 1440] });
    setRoll(null);
    setTable(false);
    liftNeedle();
    leaveFrame();
  }, [leaveFrame, liftNeedle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const s = live.current;
      const key = e.key.toLowerCase();
      const onButton = e.target instanceof HTMLButtonElement;
      if (!s.started) return;
      // The notes are read and scrolled: only what shuts them is not theirs.
      if (s.notes && !['escape', '?', '/', 's', 'ы'].includes(key)) return;
      // On the light table the arrows go from frame to frame.
      const lies = s.rolling && s.table && s.entered === null ? reel.current.table : null;
      if (lies && key.startsWith('arrow')) {
        const over = lies.step(
          lies.over,
          Number(key === 'arrowright') - Number(key === 'arrowleft'),
          Number(key === 'arrowdown') - Number(key === 'arrowup')
        );
        lies.over = over;
        setPointed({ clip: lies.clipOf(over), strip: lies.stripOf(over) });
        reel.current.tick(2);
      } else if (lies && key === 'enter' && !onButton) {
        takePiece(lies.clipOf(lies.over), lies.stripOf(lies.over));
      } else if (key === 'arrowright' || key === 'pagedown') go(s.index + 1);
      else if (key === 'arrowleft' || key === 'pageup') go(s.index - 1);
      else if (/^\d$/.test(key)) go(key === '0' ? 9 : Number(key) - 1);
      else if (key === ' ' && !onButton) setAuto(a => !a);
      else if (key === 'd' || key === 'в') {
        setOpen(null);
        setLedger(v => !v);
      } else if (key === 's' || key === 'ы')
        setSound(on => {
          toggleSound(!on);
          return !on;
        });
      else if ((key === 'p' || key === 'з') && ACTS[s.index].key === 'season') playSummer();
      else if (['[', 'х', ']', 'ъ'].includes(key)) {
        const by = key === '[' || key === 'х' ? -1 : 1;
        if (s.rolling && (!s.table || s.entered !== null)) stepFrame(by);
        else if (ACTS[s.index].key === 'red' && s.held < 0) leafOver(by);
        else stepHeld(by);
      } else if (key === 'f' || key === 'а') toggleFilm();
      else if ((key === 't' || key === 'е') && HAS_FILM) {
        if (!s.rolling) toggleFilm(true);
        if (s.entered === null) layOut(!(s.rolling && s.table));
      } else if (key === 'enter' && s.rolling && !onButton && !s.table) enterFrame(s.gateClip);
      else if (key === '?' || key === '/') setNotes(v => !v);
      else if (key === 'escape') {
        if (s.notes) setNotes(false);
        else if (s.open !== null) setOpen(null);
        else if (s.ledger) setLedger(false);
        else if (s.rolling && s.table) shut();
        else reset();
      } else return;
      e.preventDefault();
      touch();
    };
    let sum = 0;
    let lock = 0;
    const onWheel = (e: WheelEvent) => {
      if (!live.current.started || (e.target as HTMLElement).closest('.ledger, .notes')) return;
      if (live.current.paged) return;
      touch();
      const now = performance.now();
      if (now < lock) return;
      sum += e.deltaY + e.deltaX;
      if (Math.abs(sum) < 110) return;
      go(live.current.index + Math.sign(sum));
      sum = 0;
      lock = now + 1500;
    };
    const onAny = () => touch();
    globalThis.addEventListener('keydown', onKey);
    globalThis.addEventListener('wheel', onWheel, { passive: true });
    globalThis.addEventListener('pointerdown', onAny, { passive: true });
    globalThis.addEventListener('pointermove', onAny, { passive: true });
    return () => {
      globalThis.removeEventListener('keydown', onKey);
      globalThis.removeEventListener('wheel', onWheel);
      globalThis.removeEventListener('pointerdown', onAny);
      globalThis.removeEventListener('pointermove', onAny);
    };
  }, [
    enterFrame,
    go,
    leafOver,
    playSummer,
    reset,
    stepFrame,
    stepHeld,
    layOut,
    shut,
    takePiece,
    toggleFilm,
    toggleSound,
    touch,
  ]);

  const spot = useRef(new Vector3()).current;
  /** The hand of the day and the thread of the summer, once a frame. */
  const step = useCallback(
    (delta: number, now: Act) => {
      const { key } = now;
      const ctl = controls.current;
      // The bunches hang straight down however the phone is tipped.
      ctl.swing += tilt.follow(delta) * 0.9;
      // On the way there the clock belongs to the flight: two hands on it at once would
      // send the sun round for another day.
      if (key === 'dial' && flight.current.t > 0.5 && progress.current > 0.8) {
        const f = reel.current;
        if (live.current.rolling) {
          // With the film in it, it is that hour of the day which is in the gate; and the
          // day turned by its ring turns the film.
          if (turned.current !== null && !f.reel.over)
            f.reel.goal = nearestTurn(
              f.reel.at,
              frameBy(turned.current, f.frames),
              f.frames.length
            );
          const to = turned.current ?? minuteAt(f.reel.at, f.frames);
          const gap = ((((to - hand.current) % 1440) + 2160) % 1440) - 720;
          hand.current = (hand.current + gap * (1 - Math.exp(-delta * 7)) + 1440) % 1440;
        }
        // Held, it goes where it is taken; let go, it carries on from there.
        else
          hand.current = turned.current ?? (hand.current + (delta / SWEEP_SECONDS) * 1440) % 1440;
        ctl.sweep = hand.current;
        hourOverride.current = hand.current / 60;
      } else {
        ctl.sweep = -1;
        hourOverride.current = null;
        hand.current = DAWN;
      }
      // Summer winds out from the middle once on arrival, or when asked.
      if (key === 'season' && summer.current > -1) {
        const whole = reread.current ? SUMMER_SECONDS : ARRIVAL_SECONDS;
        summer.current += delta / (hurried.current ? 0.8 : whole);
        const gone = Math.max(0, summer.current);
        const wound = reread.current || gone > 1 ? gone : 1 - (1 - gone) ** 2;
        ctl.dayCursor = wound * archive.meta.days;
        if (summer.current > 1.06) summer.current = -1;
      } else ctl.dayCursor = -1;
      // Read once more, the record is watched from where one stands.
      const small =
        ctl.dayCursor >= 0 && !reread.current ? seasonNearer(archive, ctl.dayCursor) : 0;
      nearer.current += (small - nearer.current) * (1 - Math.exp(-delta * 1.6));
      // On the lake a species in hand has a place of its own: its singer, its string.
      const mine = live.current.held;
      const seat = mine >= 0 && key === 'choir' ? seats.get(mine) : undefined;
      const stands: [number, number, number] | null =
        seat && heardOf(seat.species) > 0
          ? [seat.x, singerHeight(seat.species) * 0.5, seat.z]
          : mine >= 0 && key === 'tail'
            ? [
                tailAt(archive, mine)[0],
                tailAt(archive, mine)[2] + stringHeight(archive.species[mine]) * 0.5,
                tailAt(archive, mine)[1],
              ]
            : null;
      const to = toward.current;
      if (stands) {
        if (to.weight < 0.02) to.at.set(...stands);
        else to.at.lerp(spot.set(...stands), 1 - Math.exp(-delta * 2));
      }
      to.weight += ((stands ? 1 : 0) - to.weight) * (1 - Math.exp(-delta * 1.5));
      // The record turns under its needle, and what the needle passes is heard.
      const n = needle.current;
      const was = n.playing;
      if (key !== 'season') n.playing = false;
      else if (!carried.current) {
        const due = play(groove, n, delta).filter(passes);
        if (due.length && world.time - onset.current.when >= ONSET_GAP)
          utter(heard(due, archive.sp, onset.current.species));
      }
      if (was !== n.playing) setPlaying(n.playing);
      ctl.needle = key === 'season' ? n.at : -1;
      // The moon over the lake: the one in the hand, the one of the night the needle is in,
      // or as it hung before anybody touched it.
      const taken = key === 'season' ? moonLive.current : null;
      const hung =
        key === 'season' && n.at >= 0 ? phaseAt(archive, n.at) : (now.moon ?? LAKE_PHASE);
      world.phase = towards(
        world.phase,
        taken ?? hung,
        1 - Math.exp(-delta * (taken === null ? 2.2 : 10))
      );
      if (taken !== null) ctl.moon.x = taken;
      ctl.moon.y += ((taken === null ? 0 : 1) - ctl.moon.y) * (1 - Math.exp(-delta * 4.5));
      if (ctl.moon.y < 0.002) ctl.moon.y = 0;
      const hiss = key === 'season' && (n.playing || carried.current);
      if (hiss !== hissing.current) scape.current?.groove(hiss);
      hissing.current = hiss;
    },
    [archive, groove, passes, seats, spot, tilt, utter, world]
  );

  // --------------------------------------------------- the show and the score
  const byMinute = useMemo(() => {
    const order = Array.from({ length: archive.count }, (_, i) => i);
    return order.sort((a, b) => archive.minute[a] - archive.minute[b]);
  }, [archive]);

  useEffect(() => {
    let last = performance.now();
    let due = 0;
    /** Minute and day whose voices have already been heard. */
    let struck = -1;
    let wound = 0;
    const phrase = { at: 0, step: 1, left: 0 };
    const sections = SECTIONS.map(s => archive.species.filter(x => s.voices.includes(x.voice)));
    const between = (from: number, to: number) =>
      byMinute.filter(i => archive.minute[i] > from && archive.minute[i] <= to && passes(i));
    const some = <T,>(list: T[], n: number) =>
      list.length <= n
        ? list
        : Array.from({ length: n }, () => list[Math.floor(Math.random() * list.length)]);

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.5, (now - last) / 1000);
      last = now;
      const s = live.current;
      const key = ACTS[s.index].key;
      const arrived = flight.current.t >= 1;

      // Whoever has a record on is here, and listening.
      if (needle.current.playing) {
        touched.current = now;
        dwell.current = 0;
      }
      // Show.
      const busy =
        s.ledger ||
        s.notes ||
        ((s.open !== null || s.entered !== null || (s.table && s.rolling)) && !guided.current);
      const quiet = (now - touched.current) / 1000;
      const running =
        s.started && s.auto && quiet > (busy ? IDLE_READING : IDLE) && !document.hidden;
      setShowing(v => (v === running ? v : running));
      if (running && busy) reset();
      // Its own stage takes as long as it takes, and shuts by itself.
      if (running && arrived && !s.studied) dwell.current += dt;
      // With the film in it, it is a frame of that which opens, and is pulled on by another.
      if (running && arrived && s.rolling) {
        const due = dwell.current > SHOWS[0] && dwell.current < SHOWS[1];
        const { table: lies, tick: click } = reel.current;
        if (due && key === 'estate' && !guided.current) {
          // Where all of it begins all of it is shown, laid out on the table.
          layOut(true, false);
          guided.current = true;
        } else if (due && s.table && guided.current && lies) {
          const i = Math.floor((dwell.current - SHOWS[0] - LOOKS) / LOOKS);
          const shots = printsOf(s.sequence);
          const clip = i < 0 || !shots.length ? -1 : shots[(i * 3 + 1) % shots.length];
          if (lies.open >= 1 && lies.over !== clip) {
            lies.over = clip;
            setPointed({ clip, strip: -1 });
            click(2);
          }
        } else if (due && s.entered === null && !guided.current) {
          // The one with a photograph, if it has only just gone by or is about to come.
          const near = nearestPrint(s.gateClip, s.frames, 1);
          enterFrame(near < 0 ? s.gateClip : near);
          guided.current = true;
          framed.current = 0;
        } else if (due && guided.current && !framed.current && s.entered !== null) {
          const print = hasPrint(s.entered);
          if (dwell.current > SHOWS[0] + (print ? 3 : 5.5)) {
            if (print) develop(true);
            else stepFrame(1);
            framed.current = 1;
          }
        }
      }
      if (s.entered !== null && guided.current && (dwell.current > SHOWS[1] || !running))
        leaveFrame();
      if (s.table && guided.current) {
        if (dwell.current > SHOWS[1]) layOut(false, false);
        // Somebody has come: it is theirs now.
        else if (!running) guided.current = false;
      }
      // Left alone, a scene opens one of its points itself, for whoever is passing by.
      if (
        running &&
        arrived &&
        !s.rolling &&
        s.open === null &&
        dwell.current > SHOWS[0] &&
        dwell.current < SHOWS[1]
      ) {
        const first = pins.current.all.find(p => p.on);
        if (first && !guided.current) {
          openAt(first.key);
          guided.current = true;
        }
      }
      if (guided.current && (dwell.current > SHOWS[1] || (!running && quiet > IDLE))) setOpen(null);
      if (s.open === null && s.entered === null && dwell.current > SHOWS[1]) guided.current = false;
      // One animal gives way to another while the book is shown.
      if (running && arrived && key === 'red' && s.held < 0 && !s.rolling) {
        const due = Math.floor(dwell.current / BEAST_SECONDS);
        if (due > leafed.current && dwell.current < ACT_SECONDS - 3) leafOver(1);
        leafed.current = due;
      } else leafed.current = 0;
      if (dwell.current > ACT_SECONDS) {
        reset();
        // One time round without the film, and the next one with it.
        if (HAS_FILM && s.index === ACTS.length - 1) toggleFilm(!s.rolling);
        go(s.index + 1);
      }
      bar.current?.style.setProperty(
        'transform',
        `scaleX(${running ? Math.min(1, dwell.current / ACT_SECONDS) : 0})`
      );

      // Dial: the hand goes round, the sky goes with it.
      const ctl = controls.current;
      let readout = '';
      if (key === 'dial' && ctl.sweep >= 0) {
        const { sweep } = ctl;
        const before = struck < 0 ? sweep : struck;
        struck = sweep;
        readout =
          ctl.petal < 0
            ? clock(sweep)
            : `${clock(ctl.petal * 60)} · ${plural(
                live.current.held < 0
                  ? archive.hourly.audio[ctl.petal]
                  : traceOf(archive, live.current.held).sung[ctl.petal],
                'голос',
                'голоса',
                'голосов'
              )}`;
        const step = ((sweep - before + 2160) % 1440) - 720;
        const passed =
          Math.abs(step) < 240 && Math.sign(step) * (sweep - before) > 0
            ? between(Math.min(before, sweep), Math.max(before, sweep))
            : [];
        some(passed, 3).forEach((i, k) => sing(i, 0.75, k * 0.05));
      } else struck = -1;

      if (key === 'season' && ctl.dayCursor >= 0) {
        const day = Math.floor(ctl.dayCursor);
        if (summer.current >= 0)
          readout = formatDate(archive, Math.min(archive.meta.days - 1, day));
        if (day !== wound) {
          const today = byMinute.filter(i => archive.day[i] === day && passes(i));
          some(today, 3).forEach((i, k) => sing(i, 0.7, k * 0.06));
        }
        wound = day;
      } else wound = 0;
      if (key === 'season' && ctl.dayCursor < 0 && ctl.dayPoint >= 0) {
        const { audio, camera } = archive.daily[ctl.dayPoint];
        readout = `${formatDate(archive, ctl.dayPoint)} · ${plural(audio + camera, 'запись', 'записи', 'записей')}`;
      }
      // Where the needle is, to ten minutes: the minutes themselves go by too fast to read.
      const { at: where, playing: turning } = needle.current;
      let saying = '';
      if (key === 'season' && ctl.dayCursor < 0 && where >= 0) {
        if (turning || carried.current || ctl.dayPoint < 0) {
          const minute = Math.floor(((where % 1) * 1440) / 10) * 10;
          readout = `${formatDate(archive, Math.floor(where))}, ${clock(minute)}`;
        }
        const { when, species, record } = onset.current;
        if (species >= 0 && world.time - when < 1.9)
          saying =
            archive.species[species].ru + (archive.src[record] === 1 ? ' — снимок камеры' : '');
      }
      // The name stays written while it fades: only the next voice writes over it.
      const tag = said.current;
      if (tag) {
        if (saying && tag.firstElementChild && tag.firstElementChild.textContent !== saying)
          tag.firstElementChild.textContent = saying;
        tag.classList.toggle('is-said', saying !== '');
      }
      if (key === 'stations' && ctl.lamp >= 0) {
        const { station, day, records } =
          lanternsOf(archive).releases[lanternsOf(archive).release[ctl.lamp]];
        readout = `${archive.stations[station].id} · ${formatDate(archive, day)} · ${plural(records.length, 'запись', 'записи', 'записей')}`;
      }
      if (key === 'map' && ctl.zoneOver >= 0 && ctl.zoneOver !== ctl.zone) {
        const { area } = planOf(archive).facts[ctl.zoneOver];
        readout = `${ZONES[ctl.zoneOver].name} · ${nf.format(Math.round(area))} га`;
      }
      if (key === 'land' && ctl.flock >= 0) {
        const { id, total } = archive.stations[ctl.flock];
        readout = `${id} · ${plural(total, 'запись', 'записи', 'записей')}`;
      }
      if (key === 'index' && ctl.bunch >= 0) {
        const row = harvest(archive);
        const { id, alt } = archive.stations[row[ctl.bunch].station];
        // The berry names itself by the hand; here is where else it has ripened.
        const own = row.filter(m => m.berries.some(b => b.species.id === ctl.berry)).length;
        readout =
          ctl.berry < 0
            ? `${id}, ${alt} м над морем: ни одной записи`
            : own === 1
              ? `Только в этой грозди из ${row.length}`
              : `В ${own} гроздьях из ${row.length}`;
      }
      // Now and then something puts up a flock without anyone's help.
      if (key === 'land' && arrived) {
        startle.current -= dt;
        if (startle.current <= 0) {
          startle.current = 5.5 + Math.random() * 4;
          const own = flocks(archive).filter(f => archive.stations[f.station].total > 60);
          if (quiet > 4) flush(own[Math.floor(Math.random() * own.length)].station, 0.55);
        }
      } else startle.current = 1.6;
      // Under the hand is the film, not what hangs behind it.
      if (key !== 'dial' && reel.current.over !== null) readout = '';
      // Nor does the day under the needle date what is on the film, unless a hand leads it there.
      if (key === 'season' && reel.current.on && !carried.current && ctl.dayPoint < 0) readout = '';
      if (reading.current && reading.current.textContent !== readout)
        reading.current.textContent = readout;

      // At the place itself the birds of this very hour are heard.
      due -= dt;
      if (due <= 0 && arrived) {
        if (['estate', 'land', 'map', 'stations'].includes(key)) {
          const h = Math.floor(world.hour);
          const rate = 0.35 + (archive.hourly.audio[h] / Math.max(...archive.hourly.audio)) * 2.8;
          due = (0.5 + Math.random()) / rate;
          const m = world.hour * 60;
          const near = between(m - 40, m + 40);
          some(near, 1).forEach(i => sing(i, 0.25 + Math.random() * 0.7));
        } else if ((key === 'choir' || key === 'tail') && now - conducted.current < 5000) {
          due = 0.4;
        } else if (key === 'choir' && s.held < 0) {
          const section = sections[Math.floor(world.time / 4.5) % sections.length];
          due = 1.1 + Math.random() * 0.7;
          if (section.length)
            chant(section[Math.floor(Math.random() ** 1.7 * section.length)].id, 0.6);
        } else if (key === 'tail' && s.held < 0) {
          // Left alone, the wind plays it: a few neighbours one by one, each heard out and read.
          if (phrase.left <= 0) {
            phrase.left = 4 + Math.floor(Math.random() * 3);
            phrase.step = Math.random() < 0.5 ? 1 : -1;
            phrase.at = Math.floor(Math.random() ** 1.6 * 40) + (phrase.step < 0 ? phrase.left : 0);
          }
          if (archive.species[phrase.at].voice !== 'none') {
            chant(phrase.at, 0.6);
            due = 2.1 + Math.random() * 0.5;
          } else due = 0;
          phrase.at += phrase.step;
          phrase.left -= 1;
        } else due = 0.4;
      }
      scape.current?.weather(world.night, world.aloft);
    };
    const id = globalThis.setInterval(tick, 90);
    return () => globalThis.clearInterval(id);
  }, [
    layOut,
    toggleFilm,
    archive,
    byMinute,
    chant,
    develop,
    enterFrame,
    flush,
    go,
    leafOver,
    leaveFrame,
    openAt,
    passes,
    reset,
    sing,
    stepFrame,
    world,
  ]);

  // On a narrow screen the scenes do not fit in one row: the present one is brought to the middle.
  const score = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = score.current;
    const here = row?.querySelector<HTMLElement>('[aria-current]');
    if (!row || !here || row.scrollWidth <= row.clientWidth) return;
    const left = here.offsetLeft - (row.clientWidth - here.offsetWidth) / 2;
    row.scrollTo?.({ left, behavior: calm ? 'auto' : 'smooth' });
  }, [index, started, calm]);

  // To the edges of the glass on a phone, under its clock as well.
  useEffect(() => {
    const view = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const was = view?.content ?? '';
    if (view && !was.includes('viewport-fit')) view.content = `${was}, viewport-fit=cover`;
    const tint = document.createElement('meta');
    tint.name = 'theme-color';
    tint.content = '#0b0e1a';
    document.head.append(tint);
    return () => {
      if (view) view.content = was;
      tint.remove();
    };
  }, []);

  // Labels keep clear of whatever the page has put on screen.
  useEffect(() => {
    const measure = () => {
      const r = caption.current?.getBoundingClientRect();
      const wide = globalThis.innerWidth > 820;
      // Down to the row of buttons and up to the row of scenes, wherever a notch has put them.
      const above = top.current?.getBoundingClientRect().bottom ?? 0;
      const below = score.current?.getBoundingClientRect().top ?? globalThis.innerHeight;
      insets.current = {
        top: Math.max(wide ? 74 : 56, above + 12),
        right: wide && ledger ? 424 : 18,
        bottom: Math.max(wide ? 92 : 120, globalThis.innerHeight - below + 24),
        captionWidth: r ? r.right + 20 : 0,
        captionHeight: r ? globalThis.innerHeight - r.top + 18 : 0,
        edge: score.current ? Math.max(18, score.current.getBoundingClientRect().left) : 18,
      };
    };
    const id = globalThis.setTimeout(measure, 60);
    measure();
    globalThis.addEventListener('resize', measure);
    return () => {
      globalThis.clearTimeout(id);
      globalThis.removeEventListener('resize', measure);
    };
  }, [index, ledger, started]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    // Lets screenshots land an act without waiting out its flight.
    Object.assign(globalThis, {
      __piece: {
        ...(globalThis as { __piece?: object }).__piece,
        archive,
        acts: ACTS,
        handle,
        go,
        begin,
        world,
        controls,
        hand,
        still: () => {
          summer.current = -1;
        },
        at: (t: number) => {
          flight.current.t = t;
          flight.current.seconds = 1e6;
          progress.current = t;
        },
        land: () => {
          flight.current.t = 1;
          flight.current.snap = true;
          progress.current = 1;
          world.hour = hourOverride.current ?? ACTS[live.current.index].hour;
        },
        setFilters,
        setLedger,
        openAt,
        pins,
        focus,
        show,
        hold: setHeld,
        leafOver,
        setPage,
        needle,
        setNeedle,
        playSummer,
        takeMoon,
        reel,
        toggleFilm,
        layOut,
        setTableBy: setBy,
        setTableOnly: setOnly,
        setTableLeft: setLeft_,
        enterFrame,
        leaveFrame,
        stepFrame,
        develop,
        phaseAt: (at: number) => phaseAt(archive, at),
      },
    });
  }, [
    archive,
    go,
    leafOver,
    begin,
    openAt,
    playSummer,
    setNeedle,
    takeMoon,
    layOut,
    toggleFilm,
    enterFrame,
    leaveFrame,
    stepFrame,
    develop,
    world,
  ]);

  const peek = useCallback((what: { species?: number; station?: number } | null) => {
    controls.current.species = what?.species ?? live.current.spoken;
    controls.current.station = what?.station ?? -1;
  }, []);

  return (
    <div
      className={`piece${showing ? ' is-showing' : ''}${ledger ? ' has-ledger' : ''}${started ? '' : ' is-closed'}${drawn ? ' is-drawn' : ''}${story ? ' is-telling' : ''}${paged ? ' is-studying' : ''}${rolling ? ' has-film' : ''}${entered !== null ? ' is-framed' : ''}${act.hour > 5 && act.hour < 19 ? ' is-morning' : ''}${act.stage === 'chart' ? ' is-chart' : ''}`}
    >
      <Canvas
        dpr={[1, quality.dpr]}
        gl={{ antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: ACTS[0].shot.fov, position: ACTS[0].shot.eye, near: 0.3, far: 1000 }}
        shadows={quality.shadows > 0 ? { type: PCFSoftShadowMap } : false}
        onCreated={({ gl, clock: time }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          const beat = new Metronome();
          time.getDelta = () => beat.tick();
        }}
        aria-label="Трёхмерная сцена архива"
      >
        {/* The act as the scene has it, which is some frames later than the page. */}
        <Beat step={delta => step(delta, act)} />
        <Unveil onDrawn={() => setDrawn(true)} />
        <Director
          act={act}
          world={world}
          handle={handle}
          pointer={pointer}
          pointerWorld={pointerWorld}
          tilt={tilt}
          flight={flight}
          gain={gain}
          via={via}
          bowl={bowl}
          focus={focus}
          toward={toward}
          nearer={nearer}
          hourOverride={hourOverride}
          calm={calm}
        />
        <Sky world={world} gain={gain} />
        <Lights world={world} shadows={quality.shadows} />
        <Estate
          world={world}
          mirror={quality.mirror}
          detail={quality.detail}
          ripples={ripples}
          pointer={pointer}
        />
        <Beasts
          archive={archive}
          act={act}
          world={world}
          finish={quality.herd}
          cover={quality.samples > 0}
          controls={controls}
          pointer={pointer}
          flight={flight}
          calm={calm}
        />
        <Valley
          archive={archive}
          world={world}
          tufts={quality.tufts}
          detail={quality.detail}
          soft={quality.samples > 0}
        />
        <Chart archive={archive} world={world} controls={controls} fine={quality.samples > 2} />
        <Lake
          world={world}
          act={act.key}
          mirror={quality.mirror}
          soft={quality.samples > 0}
          ripples={ripples}
        />
        <Scenery
          archive={archive}
          world={world}
          act={act.key}
          controls={controls}
          flight={flight}
          ripples={ripples}
          fine={quality.samples > 2}
        />
        <ParticleField
          archive={archive}
          layout={layout}
          controls={controls}
          world={world}
          seconds={flight.current.next.seconds * 0.94}
          arc={calm ? 0 : 3.4}
          route={calm && flight.current.next.route === 'sky' ? 'orbit' : flight.current.next.route}
          via={via}
          progress={progress}
          calm={calm}
        />
        <Film
          archive={archive}
          act={act}
          world={world}
          flight={flight}
          film={reel}
          show={show}
          frames={frames}
          start={first}
          small={quality.dpr === 2 || quality.samples === 0}
          calm={calm}
          tilt={tilt}
          pointer={pointer}
        />
        {/* Before the hands on the scene: what has come down on the film is not theirs. */}
        <Pull
          film={reel}
          progress={progress}
          onEnter={hit => {
            touch();
            enterFrame(hit.clip);
          }}
          onTouch={touch}
          onPiece={takePiece}
          onFlick={turnPage}
        />
        <Labels
          labels={labels}
          bodies={bodies}
          nodes={nodes}
          progress={progress}
          insets={insets}
          controls={controls}
          plate={plate}
          world={world}
          pins={pins}
          ringed={act.key === 'season'}
        />
        <Hotspots
          archive={archive}
          act={act}
          layout={layout}
          world={world}
          controls={controls}
          pins={pins}
          story={story}
          focus={focus}
          leaf={leaf}
          insets={insets}
          pointer={pointer}
          progress={progress}
          calm={calm}
        />
        <Hands
          archive={archive}
          act={act}
          layout={layout}
          world={world}
          controls={controls}
          handle={handle}
          pointer={pointer}
          progress={progress}
          ripples={ripples}
          onTouch={touch}
          onTurn={minute => {
            turned.current = minute;
          }}
          onBerry={touchBerry}
          onFlick={turnPage}
          onNeedle={at => {
            touch();
            setNeedle(at);
          }}
          onCarry={carry}
          onPause={pauseNeedle}
          needleGoes={playing}
          tag={said}
          moon={moonNode}
          onLamp={playLamp}
          onPetal={callHour}
          onFlock={flush}
          onConduct={conduct}
          // Under the film the scene plays, but opens nothing.
          onHover={h => tip.current(rolling ? null : h)}
          pins={pins}
          onOpen={rolling ? () => undefined : openAt}
          onLeaf={rolling ? stepFrame : leafOver}
        />
        <Rehearsal flight={flight} show={show} samples={quality.samples} />
        <Study
          archive={archive}
          story={studied}
          show={show}
          craft={quality.craft}
          flight={flight}
          calm={calm}
        />
        <PostFX
          world={world}
          samples={quality.samples}
          flight={flight}
          focus={focus}
          show={show}
          start={quality.start}
        />
      </Canvas>
      <div className="shade" />

      <div className="labels" aria-hidden="true">
        {labels.map(l => (
          <div
            key={`${act.key}-${l.id}`}
            className={`label${l.tone ? ` label--${l.tone}` : ''}${l.side === 'centre' || l.side === 'above' || l.lifts ? ' label--center' : ''}${l.lifts ? ' label--lifted' : ''}${(l.lifts?.[0] ?? 0) < 0 ? ' label--hung' : ''}${l.flag ? ' label--flag' : ''}`}
            ref={el => {
              if (el) nodes.current.set(l.id, el);
            }}
          >
            {l.text}
            {l.note && (
              <small>
                {l.note}
                {l.more && <span className="label__more">, {l.more}</span>}
              </small>
            )}
          </div>
        ))}
      </div>

      <div className="needle-tag" ref={said} aria-hidden="true">
        <span />
      </div>
      {act.key === 'season' && started && !rolling && (
        <div className={`moon${moon === null ? '' : ' is-held'}`} ref={moonNode}>
          <button
            type="button"
            className="moon__disc"
            aria-label={
              lunar
                ? `Луна: ${lunar.name.toLowerCase()}. Стрелки меняют фазу, Escape отпускает`
                : 'Луна: потяните в сторону или нажмите стрелку, чтобы сменить фазу'
            }
            onPointerDown={e => {
              e.currentTarget.setPointerCapture(e.pointerId);
              moonDrag.current = {
                x: e.clientX,
                from: moonLive.current ?? world.phase,
                moved: false,
              };
            }}
            onPointerMove={e => {
              const d = moonDrag.current;
              if (!d) return;
              const by = e.clientX - d.x;
              if (Math.abs(by) > 3) d.moved = true;
              // Once across a third of the page is the whole round of it.
              if (d.moved) takeMoon(d.from + by / Math.min(340, globalThis.innerWidth * 0.8));
            }}
            onPointerUp={() => {
              const d = moonDrag.current;
              moonDrag.current = null;
              // A touch without a stroke takes it as it is.
              if (d && !d.moved && moonLive.current === null) takeMoon(world.phase);
            }}
            onPointerCancel={() => {
              moonDrag.current = null;
            }}
            onKeyDown={e => {
              const way =
                e.key === 'ArrowRight' || e.key === 'ArrowUp'
                  ? 1
                  : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
                    ? -1
                    : 0;
              if (way) takeMoon((moon ?? Math.round(world.phase * 16) / 16) + way / 16);
              else if (e.key === 'Escape' && moon !== null) takeMoon(null);
              else return;
              // The arrows turn the moon here, not the page.
              e.preventDefault();
              e.stopPropagation();
            }}
          />
          <p className="moon__said" aria-hidden="true">
            {lunar ? <strong>{lunar.name}</strong> : 'Луну можно вести'}
          </p>
        </div>
      )}
      <div className="voice" ref={singer} aria-hidden="true">
        <span />
        <small />
        <i />
      </div>
      <Tip archive={archive} except={story?.record} show={tip} />
      <Leaf
        story={paged ? null : story}
        nodes={leaf}
        onNotes={() => setNotes(true)}
        onClose={() => openAt(null)}
        onHand={at => {
          pins.current.hand = at;
        }}
      />
      {studied?.species !== undefined && (
        <StudyWords
          key={studied.key}
          story={studied}
          species={archive.species[studied.species]}
          entry={redNoteOf(archive, studied.species)}
          near={neighbours(archive, studied.species)}
          show={show}
          held={held === studied.species}
          calm={calm}
          guided={isGuided}
          covered={notes}
          onTouch={() => {
            // From here on it is the visitor's, and is not shut on them.
            guided.current = false;
            touch();
          }}
          onHold={() => hold(studied.species ?? -1)}
          onSing={() => {
            if (!sound) toggleSound(true);
            singStory(studied);
          }}
          onTap={() => {
            if (sound) singStory(studied);
          }}
          onNotes={() => setNotes(true)}
          onShots={() => {
            openAt('eyes');
            cameFrom.current = archive.species[studied.species ?? 0].sci;
          }}
          onFilm={() => watch(studied.species ?? -1)}
          onBook={() => {
            const at = redNoteOf(archive, studied.species ?? -1);
            if (at) showLeaf(at.n);
          }}
          onStep={by =>
            openAt(`species:${neighbours(archive, studied.species ?? 0)[by > 0 ? 1 : 0].id}`)
          }
          onClose={shut}
        />
      )}
      {album && (
        <Album
          story={album}
          species={archive.species}
          from={cameFrom.current}
          calm={calm}
          covered={notes}
          onTouch={() => {
            guided.current = false;
            touch();
          }}
          onSpecies={id => openAt(`species:${id}`)}
          onFilm={watch}
          onNotes={() => setNotes(true)}
        />
      )}
      {entered !== null && (
        <FrameView
          archive={archive}
          clip={entered}
          place={sequence.indexOf(entered)}
          of={sequence.length}
          species={archive.species.find(s => s.sci === someone(CLIPS[entered].who).sci) ?? null}
          film={reel}
          calm={calm}
          covered={notes}
          print={printed}
          prints={printsOf(sequence)}
          onPrint={on => {
            guided.current = false;
            touch();
            develop(on);
          }}
          onStep={by => {
            guided.current = false;
            stepFrame(by);
          }}
          onSpecies={id => {
            toggleFilm(false);
            openAt(`species:${id}`);
          }}
          onPlace={() => {
            guided.current = false;
            touch();
            showPlace(entered);
          }}
          onTouch={() => {
            guided.current = false;
            touch();
          }}
          onClose={leaveFrame}
        />
      )}
      {HAS_FILM && started && (
        <Tail
          film={reel}
          on={!film && !paged && !ledger}
          first={index < 2}
          onPull={() => toggleFilm(true)}
        />
      )}
      {table && rolling && (
        <TableWords
          archive={archive}
          strips={strips}
          by={by}
          left={left_}
          only={only === null ? null : (strips[0] ?? null)}
          pointed={pointed}
          covered={entered !== null || notes}
          onBy={next => {
            touch();
            setBy(next);
            setOnly(null);
          }}
          onLeft={next => {
            touch();
            setLeft_(next);
          }}
          onOnly={next => {
            touch();
            setOnly(next);
          }}
          onThread={thread}
          onClose={() => layOut(false)}
        />
      )}
      {/* The same points for the keyboard and for a reader of the page. */}
      <ul className="points" aria-label="Точки сцены">
        {labels.map(l =>
          l.opens ? (
            <li key={`${act.key}-${l.id}`}>
              <button
                type="button"
                aria-expanded={open === l.opens}
                onFocus={() => {
                  pins.current.over = l.opens ?? null;
                }}
                onBlur={() => {
                  pins.current.over = null;
                }}
                onClick={() => openAt(l.opens ?? null)}
              >
                {l.text || l.spoken}
              </button>
            </li>
          ) : null
        )}
      </ul>

      <header className="top" ref={top}>
        <p className="top__name">Château Purcari</p>
        {started && (
          <div className="top__do">
            <button type="button" aria-pressed={sound} onClick={() => toggleSound(!sound)}>
              {sound ? 'Звук включён' : 'Включить звук'}
            </button>
            {HAS_FILM && !paged && (
              <button type="button" aria-pressed={film} onClick={() => toggleFilm()}>
                Плёнка
              </button>
            )}
            {!paged && (
              <button type="button" aria-pressed={ledger} onClick={() => setLedger(v => !v)}>
                Книга <span className="top__more">записей</span>
              </button>
            )}
            <button type="button" onClick={() => setNotes(true)}>
              О работе
            </button>
            {paged && (
              <button type="button" className="top__shut" onClick={shut}>
                Закрыть
              </button>
            )}
            {onExit && !paged && (
              <button type="button" className="top__exit" onClick={onExit}>
                Дэшборд
              </button>
            )}
          </div>
        )}
      </header>

      {left && (
        <div
          className={`caption caption--${left.act.key} caption--left`}
          key={`left ${left.act.key} ${left.rolling}`}
          aria-hidden="true"
          onAnimationEnd={() => setLeft(null)}
        >
          {left.rolling ? (
            <FilmWords
              archive={archive}
              cut={CUTS[left.act.key]}
              frames={CUTS[left.act.key].frames}
              clip={inGate.clip < 0 ? CUTS[left.act.key].start : inGate.clip}
              leaving
            />
          ) : (
            <Words
              act={left.act}
              archive={archive}
              enter={left.started ? undefined : begin}
              trace={trace}
              leaf={entry}
              leaving
            />
          )}
        </div>
      )}
      <main
        // At the door the words are there already.
        className={`caption caption--${act.key}${started ? ' caption--come' : ''}`}
        ref={caption}
        key={`${act.key} ${rolling}`}
      >
        {rolling ? (
          <FilmWords
            archive={archive}
            cut={cut}
            frames={frames}
            clip={gateClip}
            by={GROUPED.includes(act.key) ? BY[act.key] : null}
            held={inHand}
            missing={!filmed}
            roll={!inHand && roll ? roll.name : null}
            onLet={() => {
              setHeld(-1);
              setRoll(null);
            }}
            onSeek={to => {
              touch();
              const f = reel.current;
              f.touched = performance.now();
              f.reel.held = false;
              if (!f.reel.over) f.reel.goal = nearestTurn(f.reel.at, to, f.frames.length);
            }}
            onTable={() => layOut(true)}
            onStep={by => {
              touch();
              stepFrame(by);
            }}
            onEnter={() => enterFrame(gateClip)}
            onPrint={() => enterFrame(nearestPrint(gateClip, frames), true)}
          />
        ) : (
          <Words
            act={act}
            archive={archive}
            enter={started ? undefined : begin}
            trace={trace}
            lunar={lunar}
            onLet={() => setHeld(-1)}
            onStep={stepHeld}
            zone={zone}
            onZone={i => openAt(`zone:${i}`)}
            leaf={entry}
            onLeaf={leafOver}
            onMoon={by =>
              takeMoon(by === null ? null : (moon ?? Math.round(world.phase * 16) / 16) + by / 16)
            }
          />
        )}
        {started && !rolling && act.key === 'season' && (
          <p className="caption__play">
            <button type="button" className="act-button" onClick={playSummer}>
              {playing ? 'Пауза' : 'Играть лето'}
            </button>
            {!lunar && (
              // On a narrow page the moon hangs among the record's own points, with no room
              // for a word beside it: it is taken from here.
              <button
                type="button"
                className="act-button caption__moon"
                onClick={() => takeMoon(Math.round(world.phase * 16) / 16)}
              >
                Вести луну
              </button>
            )}
          </p>
        )}
        <span className="reading" ref={reading} aria-hidden="true" />
      </main>

      {started && (
        <nav className="score" aria-label="Сцены" ref={score}>
          {ACTS.map((a, i) => (
            <button
              key={a.key}
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => {
                touch();
                go(i);
              }}
            >
              <span>{a.title}</span>
              {i === index && <span className="score__bar" ref={bar} />}
            </button>
          ))}
          <button
            type="button"
            className="score__auto"
            aria-pressed={auto}
            onClick={() => setAuto(v => !v)}
          >
            {auto ? 'Автопоказ включён' : 'Автопоказ выключен'}
          </button>
        </nav>
      )}

      {ledger && (
        <Ledger
          archive={archive}
          act={act}
          filters={filters}
          onFilters={setFilters}
          onPeek={peek}
          onHold={hold}
          held={held}
          onPlaySummer={() => {
            liftNeedle();
            reread.current = true;
            hurried.current = false;
            summer.current = 0;
          }}
          onClose={() => setLedger(false)}
        />
      )}
      {notes && <Notes archive={archive} onClose={() => setNotes(false)} />}
    </div>
  );
}
