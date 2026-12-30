#!/usr/bin/env python3
"""engine/qa.py · mosaico (6 celdas de 540x960) y veredicto.
Uso: python3 engine/qa.py audit.json --frames f0.png … f5.png [--loop primero.png ultimo.png] [-o mosaico.png]
audit.json = lista con la salida de auditFrame() por cuadro"""
import argparse, json, pathlib, sys
import numpy as np
from PIL import Image

def mosaic(frames, out):
    cols = min(3, len(frames)); rows = -(-len(frames) // cols)
    m = Image.new('RGB', (540 * cols, 960 * rows), '#0B0C0E')
    for i, f in enumerate(frames):
        m.paste(Image.open(f).convert('RGB').resize((540, 960), Image.LANCZOS), (i % cols * 540, i // cols * 960))
    m.save(out)

def loop_delta(a, b):
    x, y = (np.asarray(Image.open(p).convert('RGB'), float) for p in (a, b))
    return float(np.abs(x - y).mean())

def verdict(rows, delta=None, min_mm=0.0, lane_cm=25.0):
    fails = []
    for i, r in enumerate(rows):
        if r['safe']: fails.append(f"cuadro {i}: fuera de zona segura {[s['el'] for s in r['safe']]}")
        if r['minClearance'] is not None and r['minClearance'] < min_mm: fails.append(f"cuadro {i}: colisión {r['minClearance']:.0f} mm ({r['worst']})")
        if not r['wristOk']: fails.append(f"cuadro {i}: muñeca fuera de límites ({r['maxWristAngleDeg']:.1f}°)")
        fails += [f"cuadro {i}: {l['name']} a {l['clearanceCm']} cm de la línea" for l in r['lanes'] if l['clearanceCm'] < lane_cm]
    if delta is not None and delta > 1.0: fails.append(f'el bucle no empata: delta medio {delta:.2f}/255')
    return fails

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('audit'); ap.add_argument('--frames', nargs='*', default=[]); ap.add_argument('--loop', nargs=2); ap.add_argument('-o', default='qa_mosaico.png')
    a = ap.parse_args()
    if a.frames: mosaic(a.frames, a.o)
    delta = loop_delta(*a.loop) if a.loop else None
    fails = verdict(json.loads(pathlib.Path(a.audit).read_text()), delta)
    if delta is not None: print(f'delta bucle: {delta:.3f}/255')
    print('\n'.join(fails) or 'QA OK')
    sys.exit(1 if fails else 0)
