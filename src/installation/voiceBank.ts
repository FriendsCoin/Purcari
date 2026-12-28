import { arrived } from './arrive';
import { voiceOf } from './voiceFiles';
import { recordingOf } from './voices';

/**
 * The phrases themselves. Each is fetched and decoded when the bird is first called on,
 * at half the usual rate: none here sings above 11 kHz, and all of them together take a
 * third of the memory.
 */
export class VoiceBank {
  private ready = new Map<string, AudioBuffer | null>();
  private coming = new Map<string, Promise<AudioBuffer | null>>();
  private studio = new OfflineAudioContext(1, 1, 24000);

  /** The phrase, a promise of it while it is on its way, or null if there is none. */
  take(sci: string): AudioBuffer | Promise<AudioBuffer | null> | null {
    if (!recordingOf(sci)) return null;
    const done = this.ready.get(sci);
    if (done !== undefined) return done;
    let wait = this.coming.get(sci);
    if (!wait) {
      wait = arrived(voiceOf(sci))
        .then(b => this.studio.decodeAudioData(b))
        .catch(() => null)
        .then(b => {
          this.ready.set(sci, b);
          this.coming.delete(sci);
          return b;
        });
      this.coming.set(sci, wait);
    }
    return wait;
  }
}
