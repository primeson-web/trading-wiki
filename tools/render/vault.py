from kit import *

FX = (PI / 2, 0, 0)  # ось вращения вдоль взгляда


def build(k):
    o = span(.42, 1, k); spin = -2.2 * PI * span(0, .5, k); bolt = 1 - span(.28, .46, k)
    root = group(rot=(.0, 0, .42 - .22 * o), at=(1.0 * o, 0, 0)); root.scale = (1 - .17 * o,) * 3
    b, d, s = bronze('bronze'), bronze('gold'), bronze('dark')
    # Рама: толстое кольцо, за ней шахта
    lathe([(1.36, -.42), (1.62, -.42), (1.68, -.34), (1.68, .30), (1.58, .42), (1.42, .42), (1.40, .34), (1.36, .30), (1.36, -.42)], s, root, (0, 0, 0), FX, 128, .02)
    torus(1.50, .045, d, root, (0, -.42, 0), FX); torus(1.63, .028, b, root, (0, -.40, 0), FX)
    for i in range(20): a = i / 20 * 2 * PI; ball(.045, d, root, (1.60 * math.cos(a), -.40, 1.60 * math.sin(a)), 20)
    lathe([(1.37, .3), (1.37, -1.7), (0, -1.72)], stone('dark', .9, .7), root, (0, 0, 0), FX, 128)
    for y in (.35, .8, 1.25): torus(1.35, .03, b, root, (0, y, 0), FX)
    # Внутри: свечи и осколки
    # Строятся всегда: от числа предметов зависит рисунок трещин на двери
    for x, z, h, c in ((-.78, -.55, .55, 'red'), (-.40, -.35, .75, 'green'), (-.02, -.42, .45, 'red'), (.36, -.05, .85, 'green'), (.76, .30, .80, 'green')):
        candle(stone(c, 1.8, 2.2), h, .29, root, (x, .55, z), .22, .2, int(x * 50))
    rng = np.random.default_rng(3)
    for i in range(26):
        a, R, q = rng.random() * 6.28, .3 + rng.random() * .9, .02 + .06 * rng.random() ** 2; rock(q, q, q * 1.4, stone('red', 1.8, 4), root, (R * math.cos(a), .2 + rng.random(), R * math.sin(a)), tuple(rng.random(3) * 6), i, 1, .02)
    point((0, .45, .1), (1, .50, .18), 120 * o, .3, root); point((0, 1.3, 0), (1, .62, .3), 140 * o, .4, root)
    # Дверь
    hinge = group(root, (-1.52, -.30, 0), (0, 0, -2.45 * o)); q = group(hinge, (1.52, .0, 0))
    lathe([(0, -.40), (1.18, -.40), (1.26, -.34), (1.30, -.06), (1.34, .0), (1.40, .02), (1.40, .16), (1.34, .22), (0, .22)], s, q, (0, 0, 0), FX, 128, .015)
    lathe([(1.02, .20), (1.02, .27), (1.10, .30), (1.18, .27), (1.20, .20)], b, q, (0, 0, 0), FX, 128)
    lathe([(0, .25), (.98, .25), (1.0, .22), (0, .2)], stone('green', 1.0, .9), q, (0, 0, 0), FX, 128)
    for i in range(16): a = i / 16 * 2 * PI + .1; disc(.055, .09, d, q, (1.27 * math.cos(a), -.24, 1.27 * math.sin(a)), FX, .02, 6)
    torus(.62, .02, d, q, (0, -.26, 0), FX)
    for i in range(12):
        a = i / 12 * 2 * PI; disc(.075, .5, b, q, ((1.18 + .20 * bolt) * math.cos(a), .16, (1.18 + .20 * bolt) * math.sin(a)), (0, PI / 2 - a, 0), .02, 32)
    # Изнанка двери: шестерни и тяги
    disc(.95, .06, b, q, (0, .42, 0), FX, .02); disc(.34, .12, d, q, (0, .48, 0), FX, .03)
    for i in range(6):
        a = i / 6 * 2 * PI + spin; rod(.045, .62, d, q, (.60 * math.cos(a), .47, .60 * math.sin(a)), (0, PI / 2 - a, 0))
    for i in range(18): a = i / 18 * 2 * PI + spin; box(.09, .10, .10, d, q, (.36 * math.cos(a), .48, .36 * math.sin(a)), (0, -a, 0), .01)
    for i in range(12): a = i / 12 * 2 * PI; ball(.03, d, q, (.86 * math.cos(a), .46, .86 * math.sin(a)), 16)
    # Штурвал
    w = group(q, (0, -.52, 0), (0, -spin, 0))
    torus(.52, .048, d, w, rot=FX); lathe(curve([(0, .22), (.10, .21), (.15, .14), (.12, .05), (.17, -.02), (.16, -.30)], 40), d, w, rot=FX)
    for i in range(5):
        a = i / 5 * 2 * PI + .3; rod(.034, .86, d, w, (.40 * math.cos(a), 0, .40 * math.sin(a)), (0, PI / 2 - a, 0)); lathe(curve([(0, .10), (.045, .085), (.07, .03), (.05, -.05), (.035, -.10)], 24), d, w, (.86 * math.cos(a), 0, .86 * math.sin(a)), (0, PI / 2 - a, 0), 24)


VIEW = dict(eye=(0, -11.5, 1.7), look=(0, 0, 0), lens=82)
FLOOR = -1.72
WIDE = dict(eye=(0, -11.5, 2.0), look=(0, 0, -.30), lens=76)
