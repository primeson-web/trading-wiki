from kit import *

# Внутренний контур колбы: радиус по высоте от узкого места
BULB = curve([(.055, 0), (.075, .06), (.22, .24), (.52, .50), (.70, .80), (.70, 1.06), (.56, 1.26), (.30, 1.34)], 70)


def inner(z):
    z = abs(z)
    for (r0, z0), (r1, z1) in zip(BULB, BULB[1:]):
        if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
    return .3


def solid(surface, floor, m, parent):
    """Песок между двумя поверхностями вращения: списки (r, z)."""
    lathe([*surface, *reversed(floor)], m, parent, smooth=60)


def build(k):
    turn = span(0, .42, k); run = min(1, max(0, (k - .40) / .60))
    root = group(rot=(.0, 0, .35 + .5 * k))
    g = group(root, rot=(0, PI * turn, 0))
    b, d = bronze('bronze'), bronze('gold')
    for s in (-1, 1):
        e = group(g, rot=(0 if s > 0 else PI, 0, 0))
        lathe(curve([(0, 1.44), (1.0, 1.44), (1.10, 1.47), (1.12, 1.53), (1.03, 1.58), (1.0, 1.62), (1.05, 1.67), (.98, 1.72), (.55, 1.76), (0, 1.77)], 90), b, e)
        lathe([(0, 1.36), (.86, 1.36), (.90, 1.38), (.90, 1.45), (0, 1.45)], stone('green', 1.3, 1.6), e)
        torus(.80, .035, d, e, (0, 0, 1.36)); torus(1.09, .018, d, e, (0, 0, 1.50))
        lathe(curve([(.62, 1.30), (.66, 1.24), (.60, 1.30), (.50, 1.36)], 24), d, e)
        for i in range(24):
            a = i / 24 * 2 * PI; ball(.026, d, e, (1.03 * math.cos(a), 1.03 * math.sin(a), 1.62), 16)
    for i in range(4):
        a = i / 4 * 2 * PI + .4; c = group(g, (.94 * math.cos(a), .94 * math.sin(a), 0))
        half = curve([(.045, 0), (.085, .04), (.085, .10), (.045, .16), (.055, .5), (.075, .85), (.045, 1.05), (.085, 1.13), (.085, 1.20), (.05, 1.26), (.06, 1.45)], 80)
        lathe([(r, -z) for r, z in reversed(half)] + half[1:], b, c, seg=40)
    torus(.115, .035, d, g)
    w = .025
    outer = [(r + w, z) for r, z in BULB]; full = [(r, -z) for r, z in reversed(outer)] + outer[1:]; ins = [(r, -z) for r, z in reversed(BULB)] + BULB[1:]
    lathe([*full, *reversed(ins), full[0]], glass(), g, seg=128, smooth=60)
    # from: пока часы не перевёрнуты, внизу; потом тает вверху. to: растёт в другой колбе
    sd, r01 = sand(), np.linspace(0, 1, 26)
    vol = 1 - .86 * run
    slide = span(.30, .5, turn)
    top = .16 + .74 * vol ** .55
    if turn < .5:
        # лежит на дне: ровная горка
        h = -.62 + .06 * turn; R = inner(h) - .012
        solid([(r * R, h + .10 * (1 - r)) for r in r01], [(0, -1.335)] + [(inner(z) - .012, z) for z in np.linspace(-1.335, h, 40)], sd, g)
    else:
        h = -top; R = inner(h) - .012; dip = .30 * min(1, run * 3) * R
        solid([(r * R, h + dip * (1 - r)) for r in r01], [(inner(z) - .012, z) for z in np.linspace(-.02, h, 40)], sd, g)
    if run > 0:
        q = min(1, run) ** .45; h = 1.335 - .52 * q; R = max(.02, inner(min(1.33, h)) - .012) * min(1, q * 1.3)
        solid([(r * R, h - .30 * q * (1 - r) ** 1.15) for r in r01], [(0, 1.335)] + [(min(R, inner(z) - .012), z) for z in np.linspace(1.335, h, 24)], sd, g)
        if run < .995: rod(.014, 1.0, glowing((1, .46, .13), 9), g, (0, 0, .5), seg=12)
        rng = np.random.default_rng(int(k * 997))
        for i in range(50): z = rng.random(); a = rng.random() * 6.28; rr = .02 + .05 * z * rng.random(); ball(.007, glowing((1, .5, .15), 9), g, (rr * math.cos(a), rr * math.sin(a), z), 8)
        point((0, 0, .85), (1, .45, .14), 26, .2, g)
    point((0, 0, -.45), (1, .45, .14), 14 * vol, .2, g)


VIEW = dict(eye=(0, -10.5, 2.6), look=(0, 0, 0), lens=90)
FLOOR = -1.95
WIDE = dict(eye=(0, -10.5, 2.4), look=(0, 0, -.32), lens=80)
