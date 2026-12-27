from kit import *

W, D, T = 2.0, 2.75, .46  # ширина, высота страницы, толщина блока


def sheet(profile_top, profile_bottom, m, parent):
    """Блок страниц: сечение вытянуто вдоль корешка."""
    n = len(profile_top); v = []; f = []
    for y in (-D / 2 + .06, D / 2 - .06):
        v += [(x, y, z) for x, z in profile_top] + [(x, y, z) for x, z in profile_bottom]
    N = 2 * n
    for i in range(n - 1):
        f += [(i, i + 1, N + i + 1, N + i), (n + i, N + n + i, N + n + i + 1, n + i + 1), (i, n + i, n + i + 1, i + 1), (N + i, N + i + 1, N + n + i + 1, N + n + i)]
    f += [(0, N, N + n, n), (n - 1, 2 * n - 1, N + 2 * n - 1, N + n - 1)]
    return obj('pages', v, f, m, parent, smooth=40)


def cover(parent, flip):
    """Крышка: каменная плита, бронзовые углы, рамка и свеча в центре. flip: лицевая сторона снизу."""
    g = group(parent)
    rock(W + .16, D + .16, .15, stone('green', .9, .8), g, (W / 2 + .06, 0, 0), seed=3 + flip, rough=.45, cell=.03)
    z = -.085 if flip else .085
    b = bronze('gold')
    for sx in (0, 1):
        for sy in (-1, 1):
            c = group(g, (W + .10 if sx else .06, sy * (D / 2 + .04), 0)); d = -1 if sx else 1
            lathe_corner(c, d, -sy, b)
    for y in (-1, 1): box(W * .66, .022, .02, b, g, (W / 2 + .06, y * D * .36, z), bevel=.006)
    for x in (-1, 1): box(.022, D * .72, .02, b, g, (W / 2 + .06 + x * W * .33, 0, z), bevel=.006)
    torus(.46, .03, b, g, (W / 2 + .06, 0, z)); torus(.38, .012, b, g, (W / 2 + .06, 0, z))
    box(.17, .42, .07, stone('red', 1.6, 2.4), g, (W / 2 + .06, 0, z), bevel=.02); box(.028, .70, .04, b, g, (W / 2 + .06, 0, z), bevel=.008)
    return g


def lathe_corner(p, dx, dy, m):
    s = .46; h = .10
    v = [(0, 0), (s * dx, 0), (s * .72 * dx, s * .28 * dy), (s * .28 * dx, s * .72 * dy), (0, s * dy)]
    v = [(x - .025 * dx, y - .025 * dy) for x, y in v]
    n = len(v)
    obj('corner', [(x, y, -h) for x, y in v] + [(x, y, h) for x, y in v], [tuple(range(n)), tuple(range(n, 2 * n)), *[(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]], m, p, bevel=.022)
    ball(.035, m, p, (.14 * dx, .14 * dy, h)); ball(.035, m, p, (.14 * dx, .14 * dy, -h))


def build(k):
    root = group(rot=(0, 0, -.32 + .30 * span(0, .8, k)), at=(-.95 + .95 * span(0, .8, k), .1, -.25))
    op = span(0, .72, k); th = PI * .985 * op; left = T * .46 * span(.25, .85, k); right = T - left
    cover(group(root, (0, 0, -.075)), True)
    hz = (T + .15) * (1 - op)
    L = group(root, (0, 0, hz)); L.rotation_euler = (0, -th, 0)
    cover(L, False)
    # корешок
    sp = group(root, (-.02 - .05 * math.sin(op * PI / 2), 0, hz / 2 - .03)); sp.rotation_euler = (0, -PI / 2, 0)
    s = box(max(.16, hz + .12), D + .14, .13, stone('green', .7, .8), sp, bevel=.05)
    for y in (-.95, -.35, .35, .95): box(max(.18, hz + .16), .10, .17, bronze('gold'), sp, (0, y, 0), bevel=.03)
    xs = np.linspace(0, 1, 40)
    round_ = lambda t, x: t * (1 - math.exp(-x * 9)) * (1 + (.42 * math.sin(min(1, x * 1.12) * PI) + .05 * math.sin(x * 11)) * op) if op > .02 else t
    e, pg = paper(True), paper()
    r = sheet([(x * W + .02, max(.012, round_(right, x))) for x in xs], [(x * W + .02, 0) for x in xs], e, root)
    r.data.materials.append(pg)
    for p in r.data.polygons:
        if p.normal.z > .3: p.material_index = 1
    page_uv = lambda i, c: ((c.x / W + 1) / 2, c.y / D + .5)
    unwrap(r, page_uv)
    if left > .01:
        l = sheet([(-x * W - .02, max(.012, round_(left, x))) for x in xs], [(-x * W - .02, 0) for x in xs], e, L)
        l.data.materials.append(pg); l.rotation_euler = (0, PI, 0); l.location.z = -.075
        for p in l.data.polygons:
            if p.normal.z > .3: p.material_index = 1
        unwrap(l, page_uv)
    # Листы в полёте: каждый гнётся, пока переворачивается
    for i in range(7):
        a = span(.16 + i * .055, .56 + i * .055, k)
        if 0.02 < a < .97:
            t = a * PI; bend = math.sin(t) * (.75 - i * .04); v = []; f = []
            x = z = 0; ang = t + bend * .9
            pts = [(0, 0)]
            for j in range(30):
                x += W / 30 * math.cos(ang); z += W / 30 * math.sin(ang); ang -= bend * 1.8 / 30; pts.append((x, z))
            for x, z in pts: v += [(x, -D / 2 + .06, z), (x, D / 2 - .06, z)]
            f = [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(30)]
            o = obj('leaf', v, f, pg, root, (0, 0, right * .5)); unwrap(o, lambda j, c: (.5 + (j // 2) / 60 if t < PI / 2 else .5 - (j // 2) / 60, c.y / D + .5)); o.modifiers.new('s', 'SOLIDIFY').thickness = .006
    # График вырастает из разворота
    H = [(.42, 'red'), (.30, 'red'), (.55, 'green'), (.40, 'red'), (.72, 'green'), (.60, 'green'), (.95, 'green')]
    base = [.30, .12, .12, .22, .28, .62, .80]
    for i, ((h, c), b) in enumerate(zip(H, base)):
        g = span(.55 + i * .045, .80 + i * .03, k)
        if g < .01: continue
        x = -1.42 + i * .47; o = candle(stone(c, 1.5, 2.2), h, .27, root, (x, .72 - .05 * i, 0), .2, .2, i)
        o.location.z = .42 + (b + h / 2) * g - .5 * (1 - g); o.scale = (g, g, g)
    if k > .4:
        q = span(.4, .9, k)
        point((0, -.1, .75), (1, .50, .18), 20 * q, .25, root)
        rng = np.random.default_rng(4)
        for i in range(60):
            life = (rng.random() + k * 1.6) % 1; x, y, s = (rng.random() - .5) * 3.4, (rng.random() - .5) * 2.0, .006 + .014 * rng.random() ** 2
            ball(s * q * (1 - life * .6), glowing(), root, (x + .15 * math.sin(life * 9 + i), y, .45 + life * 2.3), 10)


VIEW = dict(eye=(0, -6.7, 6.9), look=(0, .12, .20), lens=65)
FLOOR = -.33
WIDE = dict(look=(0, .05, .10), lens=62)
