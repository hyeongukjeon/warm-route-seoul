"""Reads film/narration.json aloud with Kokoro-82M (Apache-2.0) on this computer. Nothing is sent anywhere.

    python film/narrate.py <folder with the model files> <output folder>

Needs kokoro-onnx and soundfile, and the files kokoro-v1.0.onnx and voices-v1.0.bin.
Writes one wav per scene, narration.wav with all of them, and cues.json with the time of every sentence.
Sentences already read are kept in lines/, so a small change to the script takes a few seconds.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

PAUSE = 0.28  # between sentences
BREATH = 0.7  # between scenes

script = json.loads((Path(__file__).parent / 'narration.json').read_text(encoding='utf-8'))
models, out = Path(sys.argv[1]), Path(sys.argv[2])
(out / 'lines').mkdir(parents=True, exist_ok=True)
voice = Kokoro(str(models / 'kokoro-v1.0.onnx'), str(models / 'voices-v1.0.bin'))



def read(line):
    for written, sounds in script['say'].items():
        line = line.replace(written, sounds)
    key = hashlib.sha256(json.dumps([script['voice'], script['speed'], line]).encode()).hexdigest()[:16]
    kept = out / 'lines' / f'{key}.wav'
    if not kept.exists():
        sound, rate = voice.create(line, voice=script['voice'], speed=script['speed'], lang='en-us')
        loud = np.flatnonzero(np.abs(sound) > 0.004)
        sf.write(kept, sound[max(0, loud[0] - 400):loud[-1] + 1200], rate)
    return sf.read(kept, dtype='float32')


film, cues, now = [], [], 0.0
for scene in script['scenes']:
    lines = [x for x in re.split(r'(?<=[.!?])\s+', scene['text']) if x]
    spoken = []
    for line in lines:
        sound, rate = read(line)
        spoken.append(sound)
    starts = scene.get('at')
    if starts:
        assert len(starts) == len(lines), scene['id']
    else:
        starts, t = [], 0.0
        for s in spoken:
            starts.append(t)
            t += len(s) / rate + PAUSE
    ends = [a + len(s) / rate for a, s in zip(starts, spoken)]
    for line, end, after in zip(lines, ends, starts[1:] + [scene.get('length', 1e9)]):
        assert end <= after, f'{scene["id"]}: "{line}" runs {end - after:.2f} s into the next line'
    length = scene.get('length', ends[-1] + BREATH)
    track = np.zeros(round(length * rate), dtype=np.float32)
    for a, s in zip(starts, spoken):
        i = round(a * rate)
        track[i:i + len(s)] += s
    sf.write(out / f'{scene["id"]}.wav', track, rate)
    film.append(track)
    cues.append({'id': scene['id'], 'start': round(now, 2), 'length': round(length, 2),
                 'lines': [[round(now + a, 2), round(now + b, 2), x] for a, b, x in zip(starts, ends, lines)]})
    print(f'{now:6.1f}  {length:5.1f} s  {scene["id"]}')
    now += length
sf.write(out / 'narration.wav', np.concatenate(film), rate)
(out / 'cues.json').write_text(json.dumps(cues, indent=1), encoding='utf-8')
print(f'{now:6.1f} s in all')
