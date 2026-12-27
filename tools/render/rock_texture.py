"""Бесшовная карта камня для сцен со свечами: R трещины, G рельеф, B оттенок. python rock_texture.py ../../public/obj/rock.webp"""
import sys
import numpy as np
from PIL import Image

S = 1024
rng = np.random.default_rng(12)
Y, X = np.mgrid[0:S, 0:S] / S


def noise(x, y, f):
    g = rng.random((f, f)); xi, yi = np.floor(x * f).astype(int), np.floor(y * f).astype(int)
    u, v = x * f - xi, y * f - yi; u, v = (t * t * t * (t * (t * 6 - 15) + 10) for t in (u, v))
    a = lambda i, j: g[(yi + j) % f, (xi + i) % f]
    return (a(0, 0) * (1 - u) + a(1, 0) * u) * (1 - v) + (a(0, 1) * (1 - u) + a(1, 1) * u) * v


def fbm(x, y, f, o=6, r=.55):
    s = k = 0; w = 1
    for _ in range(o):
        s = s + noise(x, y, f) * w; k += w; w *= r; f *= 2
    return s / k


def edges(x, y, f):
    """Расстояние до границы ячеек Вороного, с повтором по краям."""
    p = rng.random((f, f, 2)); xi, yi = np.floor(x * f).astype(int), np.floor(y * f).astype(int); u, v = x * f - xi, y * f - yi
    c = []
    for j in range(-2, 3):
        for i in range(-2, 3):
            q = p[(yi + j) % f, (xi + i) % f]; c.append(np.stack([q[..., 0] + i - u, q[..., 1] + j - v], -1))
    c = np.stack(c); d = (c ** 2).sum(-1); n = d.argmin(0); a = np.take_along_axis(c, n[None, ..., None], 0)[0]
    out = np.full(x.shape, 9.0)
    for q in c:
        e = q - a; L = np.sqrt((e ** 2).sum(-1)); ok = L > 1e-6
        out = np.where(ok, np.minimum(out, ((a + q) * .5 * e).sum(-1) / np.maximum(L, 1e-6)), out)
    return out


ss = lambda a, b, t: (lambda k: k * k * (3 - 2 * k))(np.clip((t - a) / (b - a), 0, 1))
wx, wy = fbm(X, Y, 5) - .5, fbm(X, Y, 5) - .5
x, y = X + wx * .20, Y + wy * .20
big, fine = edges(x, y, 5), edges(x + wy * .05, y, 14)
where, w2 = ss(.41, .53, fbm(X, Y, 4, 3)), ss(.46, .60, fbm(X, Y, 6, 3))
line = lambda d, w: np.exp(-d / w) + .22 * np.exp(-d / (w * 5))
crack = np.clip(np.maximum(line(big, .013) * where, .8 * line(fine, .022) * w2 * where), 0, 1)
h = .75 * fbm(X, Y, 8, 7, .58) + .25 * fbm(X, Y, 64, 3)
h = np.clip((h - .5) * 1.9 + .55 - .35 * np.exp(-big / .02) * (.25 + .75 * where), 0, 1)
tint = np.clip((fbm(x, y, 4, 6) - .5) * 2.6 + .5, 0, 1)
Image.fromarray((np.stack([crack ** .5, h, tint], -1) * 255).astype('uint8')).save(sys.argv[1], quality=88, method=6)
