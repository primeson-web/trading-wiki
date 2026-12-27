from kit import *

# Внутренний контур колбы: радиус по высоте от узкого места
BULB = curve([(.055, 0), (.075, .06), (.22, .24), (.52, .50), (.70, .80), (.70, 1.06), (.56, 1.26), (.30, 1.34)], 70)
TOP, RIM = 1.77, 1.12  # половина высоты и радиус крышки


def inner(z):
    z = abs(z)
    for (r0, z0), (r1, z1) in zip(BULB, BULB[1:]):
        if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / max(1e-6, z1 - z0)
    return .3


def heap(top, floor, m, parent, seed=0, amp=.012):
    """Песок между поверхностью top и дном floor, списки (r, z). Поверхность чуть неровная."""
    o = lathe([*top, *reversed(floor)], m, parent, smooth=60, seg=128)
    for v in o.data.vertices[:1 + 128 * (len(top) - 1)]:
        q = v.co * 4 + Vector((seed, 0, 0)); e = 1 - (v.co.xy.length / max(.05, top[-1][0])) ** 6
        v.co.z += (noise.noise(q) * amp + noise.noise(q * 4) * amp * .35) * max(0, e)
    return o


def cap(parent, up):
    """Крышка с бронзовым ободом, каменной вставкой и поясом из маленьких свечей."""
    b, d = bronze('bronze'), bronze('gold')
    e = group(parent, rot=(0 if up else PI, 0, 0))
    lathe(curve([(.60, 1.44), (1.0, 1.44), (1.10, 1.47), (RIM, 1.53), (1.06, 1.565), (1.03, 1.58)], 60) + [(.99, 1.58), (.99, 1.665)] + curve([(1.03, 1.665), (1.07, 1.68), (1.06, 1.73), (.98, 1.755), (.93, 1.75), (.915, 1.72)], 50) + [(.60, 1.715)], b, e, seg=160)
    lathe([(0, 1.725), (.915, 1.725)], stone('green', 1.0, 1.3), e, seg=128)
    for r, w in ((.90, .016), (.62, .012), (.58, .006)): torus(r, w, d, e, (0, 0, 1.73), seg=160)
    disc(.13, .05, d, e, (0, 0, 1.735)); torus(.19, .012, d, e, (0, 0, 1.735))
    for i in range(8): a = i / 8 * 2 * PI; box(.36, .018, .012, d, e, (.39 * math.cos(a), .39 * math.sin(a), 1.732), (0, 0, a), .004)
    lathe([(0, 1.36), (.86, 1.36), (.90, 1.38), (.90, 1.45), (0, 1.45)], stone('green', 1.3, 1.6), e, seg=128)
    torus(.80, .035, d, e, (0, 0, 1.36), seg=160); torus(1.09, .016, d, e, (0, 0, 1.50), seg=160); torus(1.035, .010, d, e, (0, 0, 1.575), seg=160)
    lathe(curve([(.62, 1.30), (.66, 1.24), (.60, 1.30), (.50, 1.36)], 24), d, e, seg=128)
    rng = np.random.default_rng(8); v = .5
    for i in range(36):  # график, который бежит по кругу
        a = i / 36 * 2 * PI; n = min(.8, max(.2, v + (rng.random() - .5) * .5)); lo, hi = sorted((v, n)); c = group(e, (1.012 * math.cos(a), 1.012 * math.sin(a), 1.585 + .075 * (lo + hi) / 2), (0, 0, a))
        box(.030, .062, .012 + .072 * (hi - lo), d if n > v else stone('red', 1.4, 3), c, bevel=.005); box(.018, .012, .040 + .072 * (hi - lo), d, c, bevel=.003); v = n


def build(k):
    turn = span(.02, .40, k); run = min(1, max(0, (k - .40) / .60)); th = PI * turn
    # Кромка всё время касается пола: часы переваливаются, а не крутятся в воздухе
    lift = TOP * abs(math.cos(th)) + RIM * abs(math.sin(th)) - TOP
    root = group(at=(0, 0, lift), rot=(0, 0, .35 + .5 * k)); g = group(root, rot=(0, th, 0))
    b, d = bronze('bronze'), bronze('gold')
    cap(g, True); cap(g, False)
    for i in range(4):
        a = i / 4 * 2 * PI + .4; c = group(g, (.94 * math.cos(a), .94 * math.sin(a), 0))
        half = curve([(.045, 0), (.085, .04), (.085, .10), (.045, .16), (.055, .5), (.075, .85), (.045, 1.05), (.085, 1.13), (.085, 1.20), (.05, 1.26), (.06, 1.45)], 80)
        lathe([(r, -z) for r, z in reversed(half)] + half[1:], b, c, seg=48)
        for z in (-1.165, -.07, .07, 1.165): torus(.088, .010, d, c, (0, 0, z), seg=48)
    torus(.115, .035, d, g); torus(.12, .012, b, g, (0, 0, .045)); torus(.12, .012, b, g, (0, 0, -.045))
    w = .03
    outer = [(r + w, z) for r, z in BULB]; full = [(r, -z) for r, z in reversed(outer)] + outer[1:]; ins = [(r, -z) for r, z in reversed(BULB)] + BULB[1:]
    lathe([*full, *reversed(ins), full[0]], glass(), g, seg=160, smooth=60)
    # Верхняя колба (была нижней): песок лежит на дне, при повороте съезжает к горлышку, потом тает
    m, u = sand(), np.linspace(0, 1, 40); vol = 1 - .90 * run; gap = .014
    if turn < 1:
        # Песок пересыпается: поверхность остаётся почти горизонтальной, стенки держат его внутри
        s = span(.34, .74, turn); za, zb = -.60 + .58 * s, -1.335 + .435 * s; Ra, Rb = inner(za) - gap, inner(zb) - gap; tilt = .85 * math.sin(2 * th)
        o = heap([(r * Ra, za + .16 * (1 - r) ** 1.2 * (1 - s)) for r in u], [(r * Rb, zb) for r in u[:-1]] + [(inner(z) - gap, z) for z in np.linspace(zb, za, 60)], m, g)
        for v in o.data.vertices:
            t = min(1, max(0, (v.co.z - zb) / (za - zb))); v.co.z += v.co.x * tilt * (s + (1 - s) * t) * (1 - s * t * .8); v.co.z = min(-.012, max(-1.335, v.co.z))
            most = inner(v.co.z) - gap; r = v.co.xy.length
            if r > most: v.co.x *= most / r; v.co.y *= most / r
    else:
        h = -(.10 + .80 * vol ** .5); R = inner(h) - gap; pit = min(1, run * 4) * min(.42 * R, .8 * (-h - .05))
        heap([(r * R, h + pit * (1 - r) ** 1.1) for r in u], [(max(.004, inner(z) - gap), z) for z in np.linspace(-.02, h, 40)], m, g, amp=.008)
    if run > 0:
        q = min(1, run * 1.02) ** .42; h = 1.335 - .50 * q; R = max(.02, inner(min(1.33, h)) - gap); peak = .36 * q
        heap([(r * R, h - peak * (1 - r) ** 1.25) for r in u], [(0, 1.335)] + [(min(R, inner(z) - gap), z) for z in np.linspace(1.335, h, 24)], m, g, 3)
        end = h - peak; rng = np.random.default_rng(int(k * 9973)); hot, warm = glowing((1, .40, .09), 5), sand()
        # Струя: плотная нить у горлышка, ниже рассыпается на зёрна
        lathe([(.020, -.03), (.016, .10), (.010, .32), (.006, max(.34, end * .75)), (0, max(.36, end * .85))], hot, g, seg=20)
        for i in range(420):
            t = rng.random() ** .8; z = .05 + (end - .05) * t; r = abs(rng.normal()) * (.006 + .016 * t * t); a = rng.random() * 6.28; s = .0035 + .0055 * rng.random() ** 2
            ball(s, hot if rng.random() < .45 else warm, g, (r * math.cos(a), r * math.sin(a), z), 8)
        for i in range(70):  # брызги от удара
            a = rng.random() * 6.28; r = .02 + .17 * rng.random() ** 1.5; ball(.003 + .004 * rng.random(), hot if rng.random() < .3 else warm, g, (r * math.cos(a), r * math.sin(a), end + peak * (r / R) * 1.1 - .10 * rng.random() * (1 - r / .2)), 8)
        point((0, 0, end - .12), (1, .42, .12), 13, .08, g)
    point((0, 0, -.30), (1, .42, .12), 10 * vol, .15, g)


VIEW = dict(eye=(0, -10.5, 2.6), look=(0, 0, 0), lens=90)
FLOOR = -TOP - .004
WIDE = dict(eye=(0, -10.5, 2.5), look=(0, 0, -.02), lens=75, strips=True)
