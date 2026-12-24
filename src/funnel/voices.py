# -*- coding: utf-8 -*-
"""Renders the sample calls to audio with Kokoro-82M (open weights, Apache 2.0), locally and at no cost.
These are synthetic voices reading a script. They are NOT recordings of the live agent, and the page says so.

  pip install kokoro-onnx soundfile
  python3 src/funnel/voices.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin> [call-id ...]

Writes assets/try/<id>.mp3 and the start/end of every line to src/funnel/timings.json.
"""
import json, os, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro
from calls import CALLS

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(os.path.dirname(HERE)), 'assets', 'try')
TIMES = os.path.join(HERE, 'timings.json')
SR = 24000
LANG = {'en': 'en-us', 'es': 'es-419'}
CALLER = {'roofing-en': 'af_bella', 'roofing-es': 'ef_dora', 'plumbing-en': 'am_michael', 'plumbing-es': 'em_alex',
          'hvac-en': 'am_fenrir', 'hvac-es': 'em_santa', 'remodeling-en': 'af_sarah', 'remodeling-es': 'ef_dora'}

def trim(a, thr=.004):
    i = np.flatnonzero(np.abs(a) > thr)
    return a[max(0, i[0] - 1200):i[-1] + 1200] if len(i) else a

def phone(a):
    """Callers sound like a phone line: 300-3400 Hz."""
    f = np.fft.rfft(a); hz = np.fft.rfftfreq(len(a), 1 / SR)
    f *= 1 / (1 + (300 / np.maximum(hz, 1)) ** 6) / (1 + (hz / 3400) ** 10)
    return np.fft.irfft(f, len(a))

def level(a, rms=.09):
    a = a * rms / (np.sqrt(np.mean(a ** 2)) + 1e-9)
    return np.tanh(a * 1.1) / 1.1

def main(folder, only):
    k = Kokoro(os.path.join(folder, 'kokoro-v1.0.onnx'), os.path.join(folder, 'voices-v1.0.bin'))
    heart, dora = k.get_voice_style('af_heart'), k.get_voice_style('ef_dora')
    # one receptionist in both languages: the same mix of two voices, leaning to the native one
    agent = {'en': heart * .7 + dora * .3, 'es': dora * .7 + heart * .3}
    os.makedirs(OUT, exist_ok=True)
    times = json.load(open(TIMES)) if os.path.exists(TIMES) else {}
    for c in CALLS:
        if only and c['id'] not in only: continue
        track, t, marks, prev = [np.zeros(int(.35 * SR), np.float32)], .35, [], None
        for line in c['lines']:
            who, lang, text = line[:3]; say = line[3] if len(line) > 3 else text
            style = agent[lang] if who == 'a' else k.get_voice_style(CALLER[c['id']])
            a, _ = k.create(say, voice=style, speed=1.08 if who == 'a' else 1.05, lang=LANG[lang])
            a = trim(np.asarray(a, np.float32))
            a = level(phone(a), .075) if who == 'c' else level(a)
            if prev is not None:
                gap = .12 if prev == who else (.55 if who == 'a' else .38)
                track.append(np.zeros(int(gap * SR), np.float32)); t += int(gap * SR) / SR
            marks.append([round(t, 2), round(t + len(a) / SR, 2)]); track.append(a.astype(np.float32)); t += len(a) / SR; prev = who
        track.append(np.zeros(int(.4 * SR), np.float32))
        pcm = (np.concatenate(track) * 32767).clip(-32768, 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-b:a', '48k', '-map_metadata', '-1',
                        os.path.join(OUT, c['id'] + '.mp3')], input=pcm, check=True)
        times[c['id']] = marks
        print(c['id'], round(t + .4, 1), 's')
    json.dump(times, open(TIMES, 'w'))

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
