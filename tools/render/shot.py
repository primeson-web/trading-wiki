"""Рендер предметов: python shot.py <предмет> <папка> <px> <сэмплы> <k> [k…] [-floor] [-f]. Готовые кадры пропускает."""
import importlib, sys, time
from pathlib import Path
from kit import reset, stage, shoot, floor
import things

names, out, px, spp, *ks = sys.argv[1:]
for name in names.split(','):
    mod = things if name in things.NAMES else importlib.import_module(name)
    for k in [float(x) for x in ks if x[0] != '-']:
        f = Path(out) / f'{name}-{k:.3f}.png'
        if f.exists() and '-f' not in sys.argv: continue
        t = time.time(); reset(); view = dict(mod.VIEW)
        wet = '-floor' in sys.argv
        if wet: view.update(getattr(mod, 'WIDE', {}))
        stage(px=int(px), spp=int(spp), **view)
        mod.build(name, k) if mod is things else mod.build(k)
        if wet: floor(mod.FLOOR[name] if mod is things else mod.FLOOR, k)
        shoot(f, wet); print(name, k, round(time.time() - t, 1), 's', flush=True)
