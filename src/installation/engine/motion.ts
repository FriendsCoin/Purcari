/**
 * The phone's sense of where it is pointed, and everyone who has to agree
 * before it can be read: the browser, sometimes the visitor, and — when the
 * piece is shown as a page inside another site — that site as well.
 */

/** What the host page's permission desk looks like, where there is one. */
interface HostPermissions {
  state(name: string): string | Promise<string>;
  request(names: string[]): Promise<unknown>;
}

type AskIos = { requestPermission?: () => Promise<string> };

export type MotionState =
  /** Not asked yet, or asked and not answered. */
  | 'waiting'
  /** Readings are arriving. */
  | 'live'
  /** Someone said no. */
  | 'refused'
  /** There is no sensor here, or no way to reach it. */
  | 'absent';

const RETURN_KEY = 'choeur:return';

/** A second of silence after asking means there is nothing there to answer. */
const SILENCE = 1400;

class Motion {
  state: MotionState = 'waiting';

  private readonly readers = new Set<(event: DeviceOrientationEvent) => void>();
  private host: HostPermissions | null = null;
  private hostSays = '';
  private listening = false;

  constructor() {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.state = 'absent';
      return;
    }
    const { claude } = window as unknown as {
      claude?: { use?: (name: string) => Promise<unknown> };
    };
    if (typeof claude?.use === 'function') {
      // Merely listening makes the host ask the visitor, so nothing listens
      // until the host has already said yes or a visitor reaches for the chip.
      claude.use('permissions').then(
        async desk => {
          if (!desk) return;
          this.host = desk as HostPermissions;
          await this.consult();
          if (this.hostSays === 'granted') this.listen();
        },
        () => undefined
      );
    } else if (window.top === window) {
      this.listen();
    }
  }

  /** Hands over every reading from now on. Returns the way to stop. */
  read(reader: (event: DeviceOrientationEvent) => void): () => void {
    this.readers.add(reader);
    return () => this.readers.delete(reader);
  }

  /**
   * Asks for the sensor. Has to run inside the visitor's own gesture: a phone
   * that wants asking only listens to a finger.
   */
  wake(): void {
    if (this.state === 'live') return;
    if (!this.host || this.hostSays === 'granted') {
      this.open();
      return;
    }
    // Agreeing reloads the page; leave a note so it comes back to this room.
    remember('call');
    this.host.request(['motion']).then(
      async () => {
        await this.consult();
        if (this.state === 'waiting') this.open();
        else remember(null);
      },
      () => {
        this.state = 'refused';
        remember(null);
      }
    );
  }

  /** What the host page currently allows. */
  private async consult(): Promise<void> {
    this.hostSays = String(await this.host?.state('motion'));
    if (this.hostSays === 'unavailable') this.state = 'absent';
    else if (this.hostSays === 'denied') this.state = 'refused';
  }

  /** The browser's own turn: a dialog where it has one, then the readings. */
  private open(): void {
    const gates = window as unknown as {
      DeviceOrientationEvent?: AskIos;
      DeviceMotionEvent?: AskIos;
    };
    const gate = [gates.DeviceOrientationEvent, gates.DeviceMotionEvent].find(
      g => typeof g?.requestPermission === 'function'
    );
    const heed = (): void => {
      this.listen();
      window.setTimeout(() => {
        if (this.state === 'waiting') this.state = 'absent';
      }, SILENCE);
    };
    if (!gate) {
      heed();
      return;
    }
    gate.requestPermission!().then(
      answer => {
        if (answer === 'granted') heed();
        else this.state = 'refused';
      },
      () => {
        this.state = 'refused';
      }
    );
  }

  private listen(): void {
    if (this.listening) return;
    this.listening = true;
    window.addEventListener('deviceorientation', event => {
      // A laptop fires this once, empty, to say it has no such sense.
      if (event.beta === null || event.gamma === null) return;
      this.state = 'live';
      this.readers.forEach(reader => reader(event));
    });
  }
}

/** One sensor, one conversation about it, shared by every chapter. */
export const motion = new Motion();

/** How far the page is turned in the frame of the phone, in degrees. */
export function screenAngle(): number {
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return window.screen?.orientation?.angle ?? legacy ?? 0;
}

function remember(chapter: string | null): void {
  try {
    if (chapter) sessionStorage.setItem(RETURN_KEY, chapter);
    else sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // No storage in a sandboxed frame: the visitor lands on the prologue.
  }
}

/**
 * The visitor has just agreed, and the page came back for it. Some phones still
 * want a finger of their own before the first reading, so the next touch of any
 * kind is that finger.
 */
function resume(): void {
  const gestures = ['touchend', 'click'];
  const go = (): void => {
    gestures.forEach(name => window.removeEventListener(name, go));
    motion.wake();
  };
  gestures.forEach(name => window.addEventListener(name, go));
}

/** The chapter to reopen after agreeing to the sensor reloaded the page. */
export function takeReturn(): string | null {
  try {
    const chapter = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
    if (chapter) resume();
    return chapter;
  } catch {
    return null;
  }
}
