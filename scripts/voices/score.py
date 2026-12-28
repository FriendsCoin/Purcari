"""
Has BirdNET, the program that made the archive itself, listen to every fetched file, and
keeps the three passages in each where the bird it is named for is surest and clearest.

    python scripts/voices/score.py <work>
"""

import json
import os
import subprocess
import sys

import birdnet
import numpy as np
from scipy.signal import butter, sosfilt, stft

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
WORK = sys.argv[1]
SR = 48000
SURE = 0.35
# Where BirdNET knows a bird by an older name.
ALSO = {'Coloeus monedula': 'Corvus monedula', 'Spilopelia senegalensis': 'Streptopelia senegalensis'}


def load(path):
    r = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-t', '90', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
        capture_output=True,
    )
    return np.frombuffer(r.stdout, np.float32).copy()


def clear(x):
    """How far the voice stands above its background, dB."""
    f, _, z = stft(sosfilt(butter(4, 250, 'highpass', fs=SR, output='sos'), x), SR, nperseg=1024, noverlap=512)
    band = (np.abs(z) ** 2 + 1e-14)[(f > 250) & (f < 11000)]
    return float(10 * np.log10(np.percentile(band / np.median(band, axis=1, keepdims=True), 99.5)))


def main():
    names = {s['id']: s['sci'] for s in json.load(open(os.path.join(ROOT, 'public', 'installation.json')))['species']}
    sources = json.load(open(os.path.join(WORK, 'sources.json')))
    listing = os.path.join(WORK, 'scores.json')
    scores = json.load(open(listing)) if os.path.exists(listing) else {}
    model = birdnet.load('acoustic', '2.4', 'tf', library='litert')
    wav = os.path.join(WORK, 'now.wav')
    for name in sorted(sources):
        if name in scores:
            continue
        sci = names[int(name[:3])]
        asked = ALSO.get(sci, sci)
        x = load(sources[name]['file'])
        if len(x) < SR:
            scores[name] = None
            continue
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', sources[name]['file'], '-t', '90', '-ac', '1',
                        '-ar', str(SR), wav], check=True)
        heard = {}
        found = model.predict(wav, top_k=4, overlap_duration_s=2.5, default_confidence_threshold=0.05)
        for _, at, _, label, sure in map(tuple, found.to_structured_array()):
            heard.setdefault(round(float(at), 2), {})[label.split('_')[0]] = float(sure)
        best = []
        for at, who in heard.items():
            passage = x[int(at * SR) : int((at + 3) * SR)]
            if who.get(asked, 0) < SURE or len(passage) < SR:
                continue
            other = max([v for k, v in who.items() if k != asked], default=0)
            contrast = clear(passage)
            best.append([who[asked] - 0.6 * other + min(contrast, 40) / 60, at, who[asked], other, contrast])
        best.sort(reverse=True)
        scores[name] = {'sci': sci, 'best': [[round(float(v), 3) for v in b] for b in best[:3]]}
        with open(listing, 'w') as out:
            json.dump(scores, out)
        print(name, sci, scores[name]['best'][:1], flush=True)


if __name__ == '__main__':
    main()
