#!/usr/bin/env python3
"""engine/sfx.py · diseño sonoro dark-editorial: solo ruido filtrado e impulsos amortiguados.
Uso: python3 engine/sfx.py timeline.json salida.m4a [--voice voz.mp3]
timeline.json = {"dur":28.5,"ticks":[1.2,..],"thuds":[..],"air":[..],"voice_spans":[[0.1,2.4],..]}"""
import json, subprocess, sys, tempfile, wave, argparse, pathlib
import numpy as np
from scipy.signal import butter, sosfilt
SR = 48000
RNG = np.random.default_rng(7)
db = lambda x: 10 ** (x / 20)

def band(x, lo, hi, order=4):
    return sosfilt(butter(order, [lo, hi], 'bandpass', fs=SR, output='sos'), x)

def pink(n):
    spec = np.fft.rfft(RNG.standard_normal(n))
    spec /= np.sqrt(np.maximum(np.arange(len(spec)), 1))
    return np.fft.irfft(spec, n)

def norm(x):
    return x / (np.max(np.abs(x)) + 1e-12)

def ambient_bed(n, voice_spans=()):
    """cama sub-grave -30 dB con ducking bajo la voz"""
    x = norm(band(pink(n), 55, 110)) * db(-30)
    env = np.zeros(n)
    for a, b in voice_spans:
        env[int(a * SR):int(b * SR)] = 1
    k = int(.12 * SR)
    env = np.convolve(env, np.ones(k) / k, 'same')
    return x * (1 - .35 * env)

def micro_tick(ms=5.5):
    n = int(SR * ms / 1000)
    return norm(band(RNG.standard_normal(n), 1500, 3200, 2) * np.exp(-np.arange(n) / (n / 4))) * db(-22)

def sub_thud():
    n = int(SR * .26)
    x = band(RNG.standard_normal(n), 48, 68, 3) * np.exp(-np.arange(n) / (SR * .06))
    x[:96] *= np.linspace(0, 1, 96)
    return norm(x) * db(-16)

def cream_air_sweep(dur=.21):
    n = int(SR * dur)
    return norm(band(pink(n), 500, 2600, 2) * np.sin(np.linspace(0, np.pi, n)) ** 2) * db(-22)

def build(tl, ambient_lufs=None):
    n = int(round(tl['dur'] * SR))
    out = ambient_bed(n, tl.get('voice_spans', ()))
    if ambient_lufs is not None:
        out *= db(ambient_lufs - lufs_of(out))
    for key, gen in (('ticks', micro_tick), ('thuds', sub_thud), ('air', cream_air_sweep)):
        for t in tl.get(key, ()):
            s, i = gen(), int(round(t * SR))
            m = min(len(s), n - i)
            if m > 0:
                out[i:i + m] += s[:m]
    f = min(int(.018 * SR), n // 2)
    out[:f] *= np.linspace(0, 1, f)
    out[-f:] *= np.linspace(1, 0, f)
    return out

def write_wav(path, x):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())

def measure(path):
    """(LUFS integrados, pico real dBTP) del archivo ya codificado"""
    log = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(path), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
                         capture_output=True, text=True, check=True).stderr
    summary = log[log.rindex('Summary:'):]
    value = lambda key: float(summary.split(key)[1].split()[0])
    return value('I:'), value('Peak:')

def lufs_of(x):
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / 'm.wav'
        write_wav(p, x)
        return measure(p)[0]

AMBIENT_ONLY_LUFS = -38.0

def mix(tl, out, voice=None, target=-14.0, ceiling=-1.0):
    """con voz: voz al frente + efectos, -14 LUFS y pico <= -1 dBTP.
    sin voz: niveles absolutos (cama -38 LUFS, ticks -22 dBFS, thuds -16 dBFS); el master NO se normaliza"""
    if not voice:
        with tempfile.TemporaryDirectory() as d:
            bed = pathlib.Path(d) / 'sfx.wav'
            write_wav(bed, build(tl, AMBIENT_ONLY_LUFS))
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(bed), '-t', str(tl['dur']), str(out)], check=True)
        return measure(out)
    with tempfile.TemporaryDirectory() as d:
        bed = pathlib.Path(d) / 'sfx.wav'
        write_wav(bed, build(tl))
        inputs = ['-i', str(bed), '-i', str(voice)]
        graph = '[0:a][1:a]amix=inputs=2:duration=first:normalize=0'
        gain, limit = 0.0, db(ceiling - .8)
        for _ in range(12):
            chain = f'{graph},aresample=192000,volume={gain:.2f}dB,alimiter=limit={limit:.4f}:level=false:attack=2:release=60,aresample={SR}'
            subprocess.run(['ffmpeg', '-y', '-v', 'error', *inputs, '-filter_complex', chain, '-t', str(tl['dur']), str(out)], check=True)
            lufs, peak = measure(out)
            if abs(lufs - target) <= .3 and peak <= ceiling:
                break
            gain += target - lufs
            if peak > ceiling:
                limit *= db(ceiling - peak - .2)
        return lufs, peak

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('timeline'); ap.add_argument('out'); ap.add_argument('--voice')
    a = ap.parse_args()
    lufs, peak = mix(json.loads(pathlib.Path(a.timeline).read_text()), a.out, a.voice)
    ok = peak <= -1 and (not a.voice or abs(lufs + 14) <= .5)
    print(f'{lufs:.1f} LUFS  {peak:.1f} dBTP' + ('' if a.voice else '  (solo efectos: sin normalizar)') + ('' if ok else '  AVISO: fuera de objetivo'))
