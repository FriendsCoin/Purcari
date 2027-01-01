import { useCallback, useEffect, useRef, useState } from 'react';
import { Engine } from './engine/Engine';
import type { Block, ChapterId, Readout as ReadoutData } from './engine/Scene';
import { GUILD_LEGEND } from './engine/palette';
import { CallScene } from './scenes/CallScene';
import { ChorusScene } from './scenes/ChorusScene';
import { CircadianScene } from './scenes/CircadianScene';
import { FluxScene } from './scenes/FluxScene';
import { MethodsScene } from './scenes/MethodsScene';
import { OverlapScene } from './scenes/OverlapScene';
import { PassagesScene } from './scenes/PassagesScene';
import { SpeciesScene } from './scenes/SpeciesScene';
import { StatusScene } from './scenes/StatusScene';
import { TailScene } from './scenes/TailScene';
import { TerroirScene } from './scenes/TerroirScene';
import { takeReturn } from './engine/motion';
import { VOICES } from './data/atlas';
import { ChapterNav } from './ui/ChapterNav';
import { CHAPTERS } from './ui/chapters';
import { Diagnostics } from './ui/Diagnostics';
import { Hint } from './ui/Hint';
import { Readout } from './ui/Readout';
import { initialLang, rememberLang, translateReadout, ui, word, type Lang } from './ui/i18n';

/** Taps in the top-left corner needed to open the commissioning panel. */
const SERVICE_TAPS = 4;
const SERVICE_WINDOW = 2500;

/**
 * Below this the piece is on a phone rather than on the panel.
 *
 * The wall has a left third for type and two thirds for the picture. A phone has
 * no left third, so the same layout puts eight lines of French across the middle
 * of the artwork. Under this width the type collapses to a title on a scrim and
 * opens on demand; the short-viewport clause catches a phone held sideways.
 */
const COMPACT_QUERY = '(max-width: 620px), (max-height: 480px)';

/** Seconds a new chapter is left to speak for itself before its hint comes up. */
const HINT_AFTER = 1.6;
/** Seconds without a hand on the glass before the hint is offered again. */
const HINT_AGAIN = 12;

const EMPTY_READOUT: ReadoutData = { eyebrow: '', title: '' };

/**
 * The installation shell.
 *
 * React owns the typography and nothing else. The canvas, the frame loop and all
 * interaction live in the engine; this component subscribes to one readout
 * callback and re-renders only when the text actually changes, so the DOM is
 * never in the way of the 60 fps budget.
 */
export function Installation(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const axisRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<Lang>('en');
  const hintRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const lastReadout = useRef<ReadoutData>(EMPTY_READOUT);

  const [readout, setReadout] = useState<ReadoutData>(EMPTY_READOUT);
  const [chapter, setChapter] = useState<ChapterId>('chorus');
  const [booted, setBooted] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [engine, setEngine] = useState<Engine | null>(null);
  const compact = useCompactLayout();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [sheetOpen, setSheetOpen] = useState(false);

  const serviceTaps = useRef<number[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let typeSeen = 0;
    let typeAt: Block[] = [];
    const instance = new Engine({
      canvas,
      onReadout: next => {
        // Scenes hand back a stable object while their content is unchanged, so
        // reference equality is enough to keep React out of the frame loop.
        if (next !== lastReadout.current) {
          lastReadout.current = next;
          setReadout(next);
        }
        // The marker and the names both track the camera every frame, so they
        // are written straight to the DOM rather than through state — the
        // reference gate above would otherwise freeze them at the value they
        // held when the chapter was entered.
        // Measured against the canvas rather than the window: on a phone the
        // two differ by the browser chrome, and an overlay anchored to the
        // window drifts off whatever it is pointing at.
        const frame = { width: canvas.clientWidth, height: canvas.clientHeight };
        positionMarker(markerRef.current, frame, next.marker);
        updateAxis(axisRef.current, frame, next.axis);
        const now = performance.now();
        if (now - typeSeen > 400) {
          typeSeen = now;
          typeAt = typeBlocks(canvas);
          const measure = (text: string, strong: boolean): [number, number] =>
            nameSize(labelsRef.current, word(text, langRef.current), strong);
          instance.keepClear(typeAt, measure);
        }
        updateLabels(labelsRef.current, frame, langRef.current, typeAt, next.labels);
      },
      onChapterChange: setChapter,
    });

    instance.register(new ChorusScene());
    instance.register(new TerroirScene());
    instance.register(new CircadianScene());
    instance.register(new SpeciesScene());
    instance.register(new FluxScene());
    instance.register(new OverlapScene());
    instance.register(new PassagesScene());
    instance.register(new TailScene());
    instance.register(new StatusScene());
    instance.register(new MethodsScene());
    instance.register(new CallScene());
    instance.setHome('chorus');
    // Agreeing to the motion sensor can reload the page; pick up where it was.
    instance.goTo(takeReturn() === 'call' ? 'call' : 'chorus', true);
    instance.start();

    engineRef.current = instance;
    setEngine(instance);
    setBooted(true);

    // The idle hint is driven off the pointer's own idle clock rather than a
    // React timer, so it cannot drift out of sync with the attract behaviour.
    let raf = 0;
    let shownChapter = instance.activeChapter;
    let since = performance.now();
    let lastTouch = since;
    let lastIdle = 0;
    const pollIdle = (): void => {
      const hint = hintRef.current;
      if (instance.activeChapter !== shownChapter) {
        shownChapter = instance.activeChapter;
        since = performance.now();
      }
      if (hint) {
        const now = performance.now();
        // Any hand sends the pointer's clock back to nothing. Only that is taken
        // from it: on a slow machine it runs behind the one on the wall.
        const idle = instance.pointer.idleTime;
        if (idle < lastIdle) lastTouch = now;
        lastIdle = idle;
        // Untouched since the chapter opened, or left alone for a while.
        const untouched = now - since > HINT_AFTER * 1000 && lastTouch < since + 500;
        const alone = now - lastTouch > HINT_AGAIN * 1000;
        hint.classList.toggle('hint--visible', untouched || alone);
      }
      raf = requestAnimationFrame(pollIdle);
    };
    raf = requestAnimationFrame(pollIdle);

    return () => {
      cancelAnimationFrame(raf);
      instance.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelect = useCallback((id: ChapterId) => {
    engineRef.current?.goTo(id);
    // Changing chapter closes the sheet: the first thing anyone wants from a new
    // chapter is to look at it.
    setSheetOpen(false);
  }, []);

  // A chapter the engine changed on its own — the idle return to the prologue —
  // has to close the sheet too, or the panel comes back to a wall of text.
  useEffect(() => {
    setSheetOpen(false);
  }, [chapter]);

  const handleMode = useCallback((id: string) => {
    engineRef.current?.setMode(id);
  }, []);

  /** Four taps in the corner within a few seconds opens the service panel. */
  const handleServiceTap = useCallback(() => {
    const now = performance.now();
    serviceTaps.current = [...serviceTaps.current, now].filter(t => now - t < SERVICE_WINDOW);
    if (serviceTaps.current.length >= SERVICE_TAPS) {
      serviceTaps.current = [];
      setShowDiagnostics(true);
    }
  }, []);

  useFullscreenOnFirstTouch();

  // Browsers only grant audio from a user gesture, so the soundscape arms on
  // touch. The listener stays: start() is idempotent and doubles as resume for
  // a context the browser suspended while the tab was hidden.
  useEffect(() => {
    // A mouse earns the sound by pressing and a finger by letting go: phones
    // refuse it to one that is still on the glass.
    const arm = (event: Event): void => {
      // Walking the chapter list is not idling, though it never touches the canvas.
      engineRef.current?.pointer.wake();
      if (
        event instanceof PointerEvent &&
        event.type === 'pointerdown' &&
        event.pointerType === 'touch'
      )
        return;
      engineRef.current?.ambience.start();
    };
    const gestures = ['pointerdown', 'pointerup', 'touchend', 'click'];
    gestures.forEach(name => window.addEventListener(name, arm));
    return () => gestures.forEach(name => window.removeEventListener(name, arm));
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleLang = useCallback((next: Lang) => {
    rememberLang(next);
    setLang(next);
  }, []);

  const own = CHAPTERS.find(c => c.id === chapter)?.hint;
  const shown = translateReadout(
    {
      ...readout,
      hint: readout.hint === undefined ? own : readout.hint,
      period: readout.period ?? '31 juillet — 16 août 2025',
      source: readout.source ?? `${VOICES} voix · Every1Counts & BirdNET`,
      legend: readout.legend ?? GUILD_LEGEND,
    },
    lang
  );
  // Read by the frame callback, which was made once and cannot see new state.
  langRef.current = lang;

  const stageClass = [
    'stage',
    compact ? 'stage--compact' : '',
    compact && sheetOpen ? 'stage--sheet' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={stageClass}>
      <canvas ref={canvasRef} className="stage__canvas" />

      {/* Names beside things in the picture: under the type, over the canvas. */}
      <div ref={labelsRef} className="labels" aria-hidden="true" />

      <div className={booted ? 'splash splash--done' : 'splash'} aria-hidden={booted}>
        <p className="splash__mark">Purcari</p>
      </div>

      <div className="overlay">
        <header className="masthead">
          <div>
            <p className="masthead__mark">Château Purcari</p>
            <p className="masthead__sub">{ui('sub', lang)}</p>
            <div className="langs">
              {(['fr', 'en', 'ru'] as const).map(code => (
                <button
                  key={code}
                  type="button"
                  className={code === lang ? 'langs__pick langs__pick--active' : 'langs__pick'}
                  onPointerDown={() => handleLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <div className="masthead__meta">
            <div>{shown.period}</div>
            <div className="masthead__coords">46.52° N · 29.87° E</div>
          </div>
        </header>

        {/* Hour labels for chapters whose horizontal axis is a clock. Written
            straight to the DOM every frame, like the marker, because the ticks
            move with the camera. */}
        <div ref={axisRef} className="axis" aria-hidden="true" />

        <div className="stagebody">
          <div className="sheet">
            <Readout data={shown} onMode={handleMode} />
            {compact && (
              <button
                type="button"
                className="sheet__toggle"
                aria-expanded={sheetOpen}
                onPointerDown={() => setSheetOpen(open => !open)}
              >
                {sheetOpen ? ui('close', lang) : ui('more', lang)}
              </button>
            )}
          </div>
          <ChapterNav active={chapter} lang={lang} onSelect={handleSelect} />
        </div>

        <footer className="footer">
          <div className="footer__legend">
            {shown.legend?.map(entry => (
              <span className="legend__item" key={entry.label} style={{ color: entry.color }}>
                <span className="legend__swatch" aria-hidden="true" />
                <span>{entry.label}</span>
              </span>
            ))}
          </div>
          {/* A line that has to break breaks after a dot, and never begins with one. */}
          <div className="footer__source">{shown.source?.replace(/ · /g, '\u00a0· ')}</div>
        </footer>
      </div>

      <div ref={hintRef} className="hint" aria-hidden="true">
        {shown.hint && <Hint gesture={shown.hint.gesture} text={shown.hint.text} />}
      </div>

      <div ref={markerRef} className="marker" aria-hidden="true">
        <span className="marker__ring" />
        <span className="marker__dot" />
      </div>

      <div
        className="service-corner"
        onPointerDown={handleServiceTap}
        role="presentation"
        aria-hidden="true"
      />

      {showDiagnostics && <Diagnostics engine={engine} onClose={() => setShowDiagnostics(false)} />}
    </div>
  );
}

interface Frame {
  width: number;
  height: number;
}

function positionMarker(
  element: HTMLDivElement | null,
  frame: Frame,
  marker?: { x: number; y: number }
): void {
  if (!element) return;
  if (!marker) {
    element.classList.remove('marker--visible');
    return;
  }
  element.style.transform = `translate(${marker.x * frame.width}px, ${marker.y * frame.height}px)`;
  element.classList.add('marker--visible');
}

/** Everything on the screen that is there to be read, or pressed. */
const TYPE = [
  '.masthead__mark',
  '.masthead__sub',
  '.langs',
  '.masthead__meta > div',
  '.readout > *',
  '.sheet__toggle',
  '.chapter__numeral',
  '.chapter__name',
  '.hint > *',
  '.footer__source',
].join(',');

/** Where that is, in pixels of the picture under it. */
function typeBlocks(canvas: HTMLCanvasElement): Block[] {
  const at = canvas.getBoundingClientRect();
  return [...(canvas.parentElement ?? document).querySelectorAll(TYPE)]
    .map(node => {
      // The ink and not the line it stands in, which may run across the panel,
      // except where there is a ground under it, or a rule over it.
      const ink = document.createRange();
      ink.selectNodeContents(node);
      return (node.matches('.hint > *, .readout__stats') ? node : ink).getBoundingClientRect();
    })
    .filter(r => r.width > 0 && r.height > 0)
    .map(r => ({
      x0: r.left - at.left,
      y0: r.top - at.top,
      x1: r.right - at.left,
      y1: r.bottom - at.top,
    }));
}

/** What a name would take up, set the way `updateLabels` sets it. */
function nameSize(element: HTMLDivElement | null, text: string, strong: boolean): [number, number] {
  if (!element) return [0, 0];
  const node = document.createElement('span');
  node.className = strong ? 'label label--strong' : 'label';
  node.textContent = text;
  element.appendChild(node);
  const size: [number, number] = [node.offsetWidth, node.offsetHeight];
  node.remove();
  return size;
}

/**
 * Writes the names a chapter hangs on its own objects. The spans are pooled:
 * this runs every frame, and a label that left the screen is the next one's.
 */
function updateLabels(
  element: HTMLDivElement | null,
  frame: Frame,
  lang: Lang,
  type: Block[],
  labels: NonNullable<ReadoutData['labels']> = []
): void {
  if (!element) return;
  while (element.childElementCount < labels.length) {
    const label = document.createElement('span');
    label.className = 'label';
    element.appendChild(label);
  }
  const placed: { x: number; y: number; half: number; height: number }[] = [];
  for (let i = 0; i < element.childElementCount; i += 1) {
    const node = element.children[i] as HTMLElement;
    const label = labels[i];
    node.classList.toggle('label--shown', Boolean(label));
    if (!label) continue;
    const text = word(label.text, lang);
    node.classList.toggle('label--strong', label.strong);
    // Reading a size back is a forced layout, so it is read once per name.
    const key = `${text}|${label.strong}|${frame.width}|${frame.height}`;
    if (node.dataset.key !== key) {
      node.textContent = text;
      node.dataset.key = key;
      node.dataset.half = String(node.offsetWidth / 2);
      node.dataset.height = String(node.offsetHeight);
    }
    const half = Number(node.dataset.half);
    const height = Number(node.dataset.height);
    // Whole inside the frame, and a step below any name already written there.
    const x = Math.min(Math.max(label.x * frame.width, half + 6), frame.width - half - 6);
    let y = label.y * frame.height;
    let hidden = false;
    for (const other of placed) {
      // The upper of the two says how far down the lower has to be: one set large is higher.
      const need = y < other.y ? height : other.height;
      if (Math.abs(other.x - x) >= other.half + half + 6 || Math.abs(other.y - y) >= need * 0.9)
        continue;
      if (label.shy) hidden = true;
      else y = other.y + other.height * 0.95;
    }
    if (label.shy)
      hidden ||= type.some(
        t => x + half > t.x0 && x - half < t.x1 && y + height > t.y0 && y < t.y1
      );
    if (hidden) {
      node.classList.remove('label--shown');
      continue;
    }
    placed.push({ x, y, half, height });
    node.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
  }
}

function updateAxis(
  element: HTMLDivElement | null,
  frame: Frame,
  axis?: { label: string; x: number }[]
): void {
  if (!element) return;
  if (!axis || axis.length === 0) {
    element.classList.remove('axis--visible');
    return;
  }
  // Ticks are reused rather than rebuilt: this runs sixty times a second, and
  // replacing the children would thrash the DOM for text that rarely changes.
  while (element.childElementCount > axis.length) element.lastElementChild?.remove();
  while (element.childElementCount < axis.length) {
    const tick = document.createElement('span');
    tick.className = 'axis__tick';
    element.appendChild(tick);
  }
  // The label box is a fixed width set in CSS, and reading it back is a forced
  // layout, so it is measured only when the frame changes rather than every
  // frame.
  const boxKey = `${frame.width}`;
  if (element.dataset.frame !== boxKey) {
    element.dataset.frame = boxKey;
    element.dataset.box = String((element.firstElementChild as HTMLElement).offsetWidth);
  }
  const half = Number(element.dataset.box ?? 0) / 2;

  axis.forEach((tick, i) => {
    const node = element.children[i] as HTMLElement;
    if (node.textContent !== tick.label) node.textContent = tick.label;

    // Midnight sits on the frame edge in the chapters that use this, and on a
    // phone the label would be cut in half by the screen. A tick that close to
    // an edge is pinned inside it and aligned outward — the reading is the same
    // and it is legible, which a half-drawn label is not.
    const x = tick.x * frame.width;
    if (x < half) {
      node.style.transform = 'translateX(4px)';
      node.style.textAlign = 'left';
    } else if (x > frame.width - half) {
      node.style.transform = `translateX(${frame.width - half * 2 - 4}px)`;
      node.style.textAlign = 'right';
    } else {
      node.style.transform = `translateX(${x - half}px)`;
      node.style.textAlign = 'center';
    }

    // A tick pushed off the panel by a zoom is hidden rather than clamped to the
    // edge, where it would sit under a label that means something else.
    node.style.opacity = tick.x < -0.02 || tick.x > 1.02 ? '0' : '1';
  });
  element.classList.add('axis--visible');
}

/**
 * True while the piece is on a phone-sized screen.
 *
 * A media query rather than a user-agent test: what the layout needs to know is
 * how much room it has, and a phone in a desktop-mode browser still has a phone's
 * width. It is watched rather than read once, so a rotation lands the right
 * layout without a reload.
 */
function useCompactLayout(): boolean {
  const [compact, setCompact] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(COMPACT_QUERY).matches
  );

  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const update = (): void => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return compact;
}

/**
 * Wall panels are usually launched in a kiosk shell already, but when this runs
 * in a plain browser the first touch should still fill the screen. Browsers only
 * grant fullscreen from a user gesture, so it is requested once and then the
 * listener retires either way.
 */
function useFullscreenOnFirstTouch(): void {
  useEffect(() => {
    const request = (): void => {
      window.removeEventListener('pointerdown', request);
      if (document.fullscreenElement || !document.documentElement.requestFullscreen) return;
      void document.documentElement.requestFullscreen().catch(() => {
        // Denied by policy or already handled by the kiosk shell — either is fine.
      });
    };
    window.addEventListener('pointerdown', request, { once: true });
    return () => window.removeEventListener('pointerdown', request);
  }, []);
}
