"""
Cuts one phrase for each bird out of the recordings that `score.py` has listened to,
and writes what the installation reads:

  src/installation/assets/voices/*.mp3         the phrases, a file to a species
  src/installation/assets/voices-credits.json  whose they are, and how loud from step to step

    python scripts/voices/cut.py <work>
"""

import glob
import json
import os
import re
import subprocess
import sys

import numpy as np
from scipy.signal import butter, istft, sosfiltfilt, stft

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'installation', 'assets')
WORK = sys.argv[1]
SR = 48000
# As in voices.ts.
PHRASE, STEPS = 3.2, 64

# Under this, Hz, there is only wind and traffic, by the kind of voice.
FLOOR = {
    'boom': 110, 'hoot': 220, 'coo': 280, 'cuckoo': 350, 'croak': 350, 'purr': 400, 'drum': 600,
    'pip': 700, 'roll': 700, 'flute': 800, 'mew': 900, 'churr': 900, 'chip': 1000, 'trill': 1200,
    'twitter': 1300,
}
FLOOR_OF = {'Coloeus monedula': 500, 'Fulica atra': 500, 'Somateria mollissima': 300}


def load(path):
    r = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-t', '90', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
    )
    return np.frombuffer(r.stdout, np.float32).copy()


def quieten(x, a, b):
    """The stretch a..b without the wind and hiss that are there all the time."""
    f, t, z = stft(x, SR, nperseg=1024, noverlap=768)
    mag = np.abs(z)
    noise = np.percentile(mag, 30, axis=1, keepdims=True) + 1e-9
    gain = np.clip((mag / noise - 1.6) / 3.0, 0.07, 1.0)
    # Smoothed a little both ways, or what is left of the noise tinkles.
    k = np.array([0.25, 0.5, 0.25])
    gain = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 0, gain)
    gain = np.apply_along_axis(lambda v: np.convolve(v, k, 'same'), 1, gain)
    _, y = istft(z * gain, SR, nperseg=1024, noverlap=768)
    return y[a:b]


def loudness(y, step):
    n = max(1, len(y) // step)
    return np.array([np.sqrt(np.mean(y[i * step : (i + 1) * step] ** 2) + 1e-14) for i in range(n)])


def above(x, hz):
    return sosfiltfilt(butter(4, hz, 'highpass', fs=SR, output='sos'), x)


def spoilt(x, at):
    """Share of what is loud here that is a knock or a gust: energy in every frequency at once."""
    f, _, z = stft(x[int(at * SR) : int((at + PHRASE) * SR)], SR, nperseg=512, noverlap=256)
    p = np.abs(z[(f > 500) & (f < 14000)]) ** 2 + 1e-12
    flat = np.exp(np.log(p).mean(0)) / p.mean(0)
    power = p.sum(0)
    return float((power * np.clip((flat - 0.12) / 0.25, 0, 1)).sum() / power.sum())


def phrase(x, at, most=PHRASE):
    """From the first note after `at` to a natural pause, or a soft end where there is none."""
    # Some of what comes before and after, to know the background by.
    a = max(0, int((at - 3) * SR))
    b = min(len(x), int((at + 7) * SR))
    y = quieten(x[a:b], 0, b - a)
    start = int(at * SR) - a
    step = SR // 100
    e = loudness(y, step)
    here = e[start // step : (start + int(most * SR)) // step]
    loud = np.percentile(here, 96)
    first = int(np.argmax(here > loud * 0.22))
    s = max(0, start + first * step - int(0.05 * SR))
    e = loudness(y[s : s + int(most * SR)], step)
    end = len(e)
    # A pause of a quarter of a second after enough of it has been heard.
    for i in range(120, len(e) - 25):
        if np.all(e[i : i + 25] < loud * 0.1):
            end = i + 12
            break
    cut = y[s : s + end * step].copy()
    pause = end < len(e) or most < PHRASE
    fade_in, fade_out = int(0.02 * SR), min(len(cut) // 3, int((0.12 if pause else 0.6) * SR))
    cut[:fade_in] *= np.linspace(0, 1, fade_in)
    cut[-fade_out:] *= np.cos(np.linspace(0, np.pi / 2, fade_out)) ** 2
    # All as loud as one another where they sing, and none over the top. An ear, and still
    # more a laptop, hears less of an owl than of a tit, so the low ones get more.
    e = loudness(sosfiltfilt(butter(1, 420, 'highpass', fs=SR, output='sos'), cut), SR // 50)
    rms = np.sqrt(np.mean(np.sort(e)[-max(5, len(e) // 3) :] ** 2))
    cut *= 10 ** (-17 / 20) / rms
    peak = np.abs(cut).max()
    knee = 0.6
    if peak > knee:
        over = np.abs(cut) > knee
        room = 0.82 - knee
        cut[over] = np.sign(cut[over]) * (knee + room * np.tanh((np.abs(cut[over]) - knee) / room))
    return cut


def swell(cut):
    padded = np.zeros(int(PHRASE * SR))
    padded[: min(len(cut), len(padded))] = cut[: len(padded)]
    e = loudness(padded, int(PHRASE * SR / STEPS))[:STEPS]
    e = np.sqrt(e / e.max())
    return ''.join(f'{int(round(min(1, v) * 255)):02x}' for v in e)


def mp3(cut):
    r = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '24000',
         '-c:a', 'libmp3lame', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
        input=cut.astype(np.float32).tobytes(), capture_output=True, check=True,
    )
    return r.stdout


def main():
    species = json.load(open(os.path.join(ROOT, 'public', 'installation.json')))['species']
    scores = json.load(open(os.path.join(WORK, 'scores.json')))
    sources = json.load(open(os.path.join(WORK, 'sources.json')))
    skip = set(json.load(open(os.path.join(WORK, 'skip.json')))) if os.path.exists(os.path.join(WORK, 'skip.json')) else set()
    # Picked by eye from the sonograms, where the numbers preferred a cough to a nightingale.
    picked = json.load(open(os.path.join(os.path.dirname(__file__), 'choice.json')))
    chosen = {}
    for s in species:
        floor = FLOOR_OF.get(s['sci'], FLOOR.get(s['voice'], 300))
        for name, heard in scores.items():
            if not heard or heard['sci'] != s['sci'] or name not in sources or name in skip:
                continue
            x = None
            for value, at, sure, *_ in heard['best']:
                if x is None:
                    x = above(load(sources[name]['file']), floor)
                # xeno-canto is preferred wherever it is good enough.
                worth = value - 0.9 * spoilt(x, at) + (0.5 if sources[name]['from'] == 'xeno-canto' else 0)
                if s['sci'] not in chosen or worth > chosen[s['sci']][0]:
                    chosen[s['sci']] = (worth, name, at, x, PHRASE)
        pick = picked.get(s['sci'])
        name = pick and next((n for n in sources if n.split('-')[1].startswith(pick[0] + '.')), None)
        # A clear one from xeno-canto still goes first.
        if name and sources[chosen[s['sci']][1]]['from'] != 'xeno-canto':
            x = above(load(sources[name]['file']), floor)
            chosen[s['sci']] = (0, name, pick[1], x, pick[2] if len(pick) > 2 else PHRASE)
    pack, credits = {}, {}
    for s in species:
        if s['sci'] not in chosen:
            continue
        _, name, at, x, most = chosen[s['sci']]
        src = sources[name]
        cut = phrase(x, at, most)
        pack[s['sci']] = mp3(cut)
        credits[s['sci']] = {
            'from': src['from'], 'by': src['by'], 'licence': src['licence'], 'page': src['page'],
            'seconds': round(len(cut) / SR, 2), 'swell': swell(cut),
        }
    os.makedirs(os.path.join(OUT, 'voices'), exist_ok=True)
    for old in glob.glob(os.path.join(OUT, 'voices', '*.mp3')):
        os.remove(old)
    for sci, phrase_of in pack.items():
        with open(os.path.join(OUT, 'voices', sci.lower().replace(' ', '-') + '.mp3'), 'wb') as f:
            f.write(phrase_of)
    with open(os.path.join(OUT, 'voices-credits.json'), 'w') as f:
        json.dump(credits, f, ensure_ascii=False, indent=2)
        f.write('\n')
    size = sum(map(len, pack.values())) / 1e6
    birds = [s for s in species if s['kind'] == 'bird' and s['voice'] != 'none']
    print(f'{len(pack)} of {len(birds)} birds, {size:.2f} MB; without a voice:',
          ', '.join(s['sci'] for s in birds if s['sci'] not in pack) or 'none')


if __name__ == '__main__':
    main()
