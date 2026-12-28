"""Каменные плиты для блоков статей: python tools/slab.py (нужны numpy и pillow). Из карты камня src/data/rock.webp пишет src/data/slab-amber.webp и slab-red.webp."""
import numpy as np
from PIL import Image, ImageFilter

rock = Image.open('src/data/rock.webp').convert('RGB')
tile = Image.new('RGB', (2048, 2048))
for x in (0, 1024):
    for y in (0, 1024):
        tile.paste(rock, (x, y))


def slab(name, W, H, box, stone, deep, hot, light):
    im = tile.crop(box).resize((W, H), Image.LANCZOS)
    R, G, B = (np.asarray(c, np.float32) / 255 for c in im.split())
    # Рельеф: свет сверху слева падает на склоны карты высот
    h = np.asarray(im.split()[1].filter(ImageFilter.GaussianBlur(2)), np.float32) / 255
    slope = np.clip((np.roll(h, -3, 1) - np.roll(h, 3, 1)) * .8 + (np.roll(h, -3, 0) - np.roll(h, 3, 0)), -1, 1)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    lamp = np.exp(-(((x / W - light[0]) * 1.5) ** 2 + (y / H - light[1]) ** 2) * 2.6)
    v = (.30 + .75 * G * G + .45 * B * B) * (1 + slope * 3.2) * (.45 + 1.5 * lamp)
    out = v[..., None] * np.array(stone, np.float32)
    core = np.clip((R ** 2 - .35) / .6, 0, 1)
    halo = np.asarray(Image.fromarray((np.clip(R ** 1.6, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), np.float32) / 255
    heat = (.35 + lamp)[..., None]
    out = out * (1 - .6 * np.clip(R * 1.4, 0, 1))[..., None] + heat * (halo[..., None] * np.array(deep, np.float32) + core[..., None] * np.array(hot, np.float32))
    out += np.random.default_rng(2).normal(0, 1.3, (H, W, 1))
    Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(f'src/data/{name}.webp', quality=72, method=6)


slab('slab-amber', 1600, 1000, (700, 60, 1880, 798), (46, 44, 56), (150, 62, 14), (255, 176, 92), (.42, .5))
slab('slab-red', 420, 680, (60, 180, 660, 1151), (52, 19, 20), (170, 34, 12), (255, 120, 60), (.4, .3))
