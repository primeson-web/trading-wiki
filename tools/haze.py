"""Туман и далёкие свечи за разделами главной: python tools/haze.py (нужны numpy и pillow). Пишет src/data/haze-far.webp и haze-near.webp."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 1800, 1300
rng = np.random.default_rng(4)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)
SUN = (.74 * W, .24 * H)
d = np.hypot((x - SUN[0]) / W, (y - SUN[1]) / W * 1.15)
base = np.array([13, 13, 20], np.float32) + np.array([19, 19, 30], np.float32) * np.exp(-((x / W - .5) ** 2 * 1.2 + (y / H - .42) ** 2 * 4))[..., None]
base += np.array([112, 74, 44], np.float32) * (np.exp(-d * 5.2) * .62)[..., None] + np.array([150, 112, 74], np.float32) * (np.exp(-(d * 11) ** 1.6) * .42)[..., None]


def chart(n, w, gap, amp, y0, drift):
    """Силуэты свечей графика: прямоугольник тела и две тени"""
    m = Image.new('L', (W, H), 0); g = ImageDraw.Draw(m); v = y0
    for i in range(n):
        s = (rng.random() - .5 + drift) * amp; cx = i * gap - gap * .3 + rng.random() * gap * .2; a, b = sorted((v, v - s)); a -= w * .3; b += w * .3
        g.rounded_rectangle((cx, a, cx + w, b), w * .06, fill=255); up, dn = rng.random(2) * amp * .5 + w * .3; g.rectangle((cx + w * .45, a - up, cx + w * .55, b + dn), fill=255); v = np.clip(v - s, H * .16, H * .84)
    return m


for args, blur, k in (((40, 26, 47, 150, H * .62, .03), 5, .26), ((22, 52, 86, 260, H * .7, .05), 4, .40)):
    a = np.asarray(chart(*args).filter(ImageFilter.GaussianBlur(blur)), np.float32)[..., None] / 255 * k
    base = base * (1 - a) + np.array([12, 12, 18], np.float32) * a
base += rng.normal(0, 1.1, (H, W, 1))
Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).save('src/data/haze-far.webp', quality=74, method=6)

near = chart(9, 120, 215, 520, H * .55, .02); soft = near.filter(ImageFilter.GaussianBlur(3)); a = np.asarray(soft, np.float32) / 255
# Кромка, обращённая к свету, чуть теплее
edge = np.clip(a - np.roll(a, -5, 1), 0, 1) * np.exp(-d * 3)
rgb = np.array([10, 10, 16], np.float32) + np.array([120, 82, 50], np.float32) * edge[..., None]
fade = np.clip(1.15 - y / H, .25, 1)
Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a * 255 * .62 * fade]).astype(np.uint8), 'RGBA').save('src/data/haze-near.webp', quality=70, method=6)
