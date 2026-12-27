"""Материалы, свет и заготовки для 3D-предметов сайта. Рендер: Blender Cycles (pip install bpy)."""
import math
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, noise

PI = math.pi


def span(a, b, k):
    x = min(1, max(0, (k - a) / (b - a)))
    return x * x * (3 - 2 * x)


# ---------- материалы ----------
class Nodes:
    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.t.nodes.clear()
        self.out = self.t.nodes.new('ShaderNodeOutputMaterial')

    def n(self, kind, props=None, **inputs):
        x = self.t.nodes.new(kind)
        for k, v in (props or {}).items():
            setattr(x, k, v)
        for k, v in inputs.items():
            self.put(x, k.replace('_', ' '), v)
        return x

    def put(self, node, key, v):
        s = node.inputs[int(key)] if key.isdigit() else node.inputs[key]
        if isinstance(v, tuple) and isinstance(v[0], bpy.types.Node):
            self.t.links.new(v[0].outputs[v[1]], s)
        elif isinstance(v, bpy.types.Node):
            self.t.links.new(v.outputs[0], s)
        else:
            s.default_value = (*v, 1) if s.type == 'RGBA' and len(v) == 3 else v

    def math(self, op, a, b=0.0, clamp=False):
        x = self.n('ShaderNodeMath', {'operation': op, 'use_clamp': clamp})
        self.put(x, '0', a)
        self.put(x, '1', b)
        return x

    def ramp(self, fac, stops):
        x = self.n('ShaderNodeValToRGB', Fac=fac)
        e = x.color_ramp.elements
        while len(e) < len(stops):
            e.new(0.5)
        for el, (p, c) in zip(e, stops):
            el.position = p
            el.color = (*c, 1) if isinstance(c, tuple) else (c, c, c, 1)
        return x

    def noise(self, vec, scale, detail=6, rough=0.55):
        return self.n('ShaderNodeTexNoise', Vector=vec, Scale=scale, Detail=float(detail), Roughness=rough)


_cache = {}


def cached(f):
    def g(*a):
        key = (f.__name__, *a)
        if key not in _cache:
            _cache[key] = f(*a)
        return _cache[key]
    return g


@cached
def stone(kind='green', heat=1.0, scale=1.0):
    """Полированный камень с раскалёнными трещинами."""
    g = Nodes('stone')
    base, veil, hot = {
        'green': ((.004, .022, .018), (.018, .085, .066), [(0, (0, 0, 0)), (.35, (.0, .10, .06)), (.7, (.05, .75, .42)), (1, (.75, 1, .85))]),
        'red': ((.022, .004, .004), (.11, .018, .013), [(0, (0, 0, 0)), (.3, (.20, .008, .0)), (.65, (1, .13, .015)), (1, (1, .72, .30))]),
        'dark': ((.005, .006, .010), (.022, .026, .036), [(0, (0, 0, 0)), (.3, (.12, .02, .0)), (.7, (1, .30, .06)), (1, (1, .8, .45))]),
    }[kind]
    co = g.n('ShaderNodeTexCoord')
    ob = g.n('ShaderNodeObjectInfo')
    off = g.n('ShaderNodeVectorMath', {'operation': 'SCALE'}, **{'0': (1, 1, 1)})
    g.put(off, 'Scale', g.math('MULTIPLY', (ob, 'Random'), 40.0))
    p = g.n('ShaderNodeVectorMath', {'operation': 'ADD'}, **{'0': (co, 'Object')})
    g.put(p, '1', off)
    warp = g.noise(p, 1.6 * scale, 5)
    w = g.n('ShaderNodeVectorMath', {'operation': 'SCALE'}, **{'0': (warp, 'Color')})
    w.inputs['Scale'].default_value = .55 / scale
    q = g.n('ShaderNodeVectorMath', {'operation': 'ADD'}, **{'0': p})
    g.put(q, '1', w)
    vor = g.n('ShaderNodeTexVoronoi', {'feature': 'DISTANCE_TO_EDGE'}, Vector=q, Scale=1.7 * scale)
    fine = g.n('ShaderNodeTexVoronoi', {'feature': 'DISTANCE_TO_EDGE'}, Vector=q, Scale=5.2 * scale)
    where = g.ramp(g.noise(p, 1.1 * scale, 3), [(.49, 0.0), (.62, 1.0)])
    where2 = g.ramp(g.noise(p, 1.9 * scale, 3), [(.56, 0.0), (.70, 1.0)])
    big = g.math('MULTIPLY', g.ramp((vor, 0), [(0, 1.0), (.012, .75), (.03, .16), (.09, 0.0)]), where)
    small = g.math('MULTIPLY', g.math('MULTIPLY', g.ramp((fine, 0), [(0, .8), (.02, .3), (.06, 0.0)]), where2), where)
    crack = g.math('MAXIMUM', big, small)
    glow = g.ramp(crack, hot)
    live = g.math('MULTIPLY', g.ramp(g.noise(p, .75 * scale, 2), [(.36, .10), (.66, 1.0)]), 6.2 * heat)
    n1, n2 = g.noise(p, 3 * scale, 10, .62), g.noise(p, 26 * scale, 6, .6)
    col = g.n('ShaderNodeMixRGB', Fac=g.ramp(n1, [(.38, 0.0), (.68, 1.0)]), Color1=base, Color2=veil)
    h = g.math('ADD', g.math('MULTIPLY', n1, .7), g.math('MULTIPLY', n2, .10))
    h = g.math('SUBTRACT', h, g.math('MULTIPLY', crack, .55))
    bump = g.n('ShaderNodeBump', Height=h, Strength=.55, Distance=.05 / scale)
    ro = g.ramp(n1, [(.3, .22), (.7, .5)])
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': col, 'Roughness': ro, 'Normal': bump, 'Coat Weight': .5, 'Coat Roughness': .16, 'Emission Color': glow, 'Emission Strength': live})
    g.t.links.new(b.outputs[0], g.out.inputs[0])
    return g.m


@cached
def bronze(tone='bronze'):
    """Старая бронза: разводы, царапины, тёмная патина в углублениях."""
    g = Nodes('bronze')
    c = {'bronze': (.52, .27, .115), 'gold': (.82, .52, .20), 'dark': (.115, .088, .078)}[tone]
    co = g.n('ShaderNodeTexCoord')
    n = g.noise((co, 'Object'), 4.5, 9, .65)
    s = g.n('ShaderNodeMapping', Vector=(co, 'Object'))
    s.inputs['Scale'].default_value = (3, 60, 9)
    scr = g.noise(s, 3, 4)
    ao = g.n('ShaderNodeAmbientOcclusion', {'samples': 4}, Distance=.10)
    dirt = g.math('MULTIPLY', g.ramp((ao, 'AO'), [(.35, 0.0), (.85, 1.0)]), g.ramp(n, [(.30, .35), (.52, 1.0)]))
    col = g.n('ShaderNodeMixRGB', Fac=dirt, Color1=tuple(x * .16 for x in c), Color2=c)
    ro = g.math('ADD', g.math('MULTIPLY', n, .34), g.math('MULTIPLY', scr, .16))
    ro = g.math('SUBTRACT', ro, {'gold': .05, 'bronze': .0, 'dark': -.08}[tone])
    bump = g.n('ShaderNodeBump', Height=g.math('ADD', g.math('MULTIPLY', n, .5), g.math('MULTIPLY', scr, .12)), Strength=.16, Distance=.02)
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': col, 'Metallic': 1.0, 'Roughness': ro, 'Normal': bump})
    g.t.links.new(b.outputs[0], g.out.inputs[0])
    return g.m


@cached
def glass():
    g = Nodes('glass')
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': (.98, .97, .95), 'Roughness': .015, 'IOR': 1.46, 'Transmission Weight': 1.0})
    # Тень от стекла почти прозрачная, иначе внутри темно
    tr = g.n('ShaderNodeBsdfTransparent')
    lp = g.n('ShaderNodeLightPath')
    mix = g.n('ShaderNodeMixShader', Fac=(lp, 'Is Shadow Ray'))
    g.t.links.new(b.outputs[0], mix.inputs[1])
    g.t.links.new(tr.outputs[0], mix.inputs[2])
    g.t.links.new(mix.outputs[0], g.out.inputs[0])
    return g.m


@cached
def paper(edge=False):
    """Страница с напечатанным текстом (по UV) или обрез блока."""
    import tempfile
    import pages
    g = Nodes('paper')
    co = g.n('ShaderNodeTexCoord')
    if edge:
        s = g.n('ShaderNodeMapping', Vector=(co, 'Object'))
        s.inputs['Scale'].default_value = (.5, .5, 60)
        h = g.noise(s, 3, 4)
        col = g.ramp(h, [(.36, (.045, .024, .010)), (.62, (.42, .28, .14))])
        bump = g.n('ShaderNodeBump', Height=h, Strength=.7, Distance=.02)
    else:
        path = tempfile.gettempdir() + '/pfx-pages.png'
        import os
        if not os.path.exists(path): pages.spread(path)
        t = g.n('ShaderNodeTexImage', {'image': bpy.data.images.load(path)}, Vector=(co, 'UV'))
        col = g.n('ShaderNodeGamma', Color=(t, 'Color'), Gamma=1.25)
        bump = g.n('ShaderNodeBump', Height=g.noise((co, 'Object'), 5, 9, .7), Strength=.22, Distance=.05)
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': col, 'Roughness': .72, 'Normal': bump})
    # Лист немного просвечивает
    tl = g.n('ShaderNodeBsdfTranslucent', Color=(.45, .27, .12))
    mix = g.n('ShaderNodeMixShader', Fac=0.0 if edge else .16)
    g.t.links.new(b.outputs[0], mix.inputs[1]); g.t.links.new(tl.outputs[0], mix.inputs[2]); g.t.links.new(mix.outputs[0], g.out.inputs[0])
    return g.m


def unwrap(o, f):
    """UV по координатам вершины: f(номер, точка) -> (u, v)."""
    me = o.data; uv = me.uv_layers.new(name='uv')
    for l in me.loops: uv.data[l.index].uv = f(l.vertex_index, me.vertices[l.vertex_index].co)


@cached
def wet():
    """Мокрый чёрный пол: отражает предмет и растворяется к краям."""
    g = Nodes('floor')
    co = g.n('ShaderNodeTexCoord')
    n = g.noise((co, 'Object'), 1.1, 7, .6); m = g.noise((co, 'Object'), 9, 6, .6)
    ro = g.ramp(n, [(.40, .05), (.62, .34)])
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': (.006, .007, .011), 'Roughness': ro, 'Normal': g.n('ShaderNodeBump', Height=g.math('ADD', n, g.math('MULTIPLY', m, .25)), Strength=.10, Distance=.06)})
    sep = g.n('ShaderNodeSeparateXYZ', Vector=(co, 'Object'))
    r = g.n('ShaderNodeCombineXYZ', X=(sep, 'X'), Y=g.math('MULTIPLY', (sep, 'Y'), .62))
    d = g.n('ShaderNodeVectorMath', {'operation': 'LENGTH'}, **{'0': r})
    fade = g.ramp(g.math('ADD', g.math('MULTIPLY', (d, 'Value'), .4), g.math('MULTIPLY', g.math('SUBTRACT', n, .5), .22)), [(.34, 1.0), (.80, 0.0)])
    fade.color_ramp.interpolation = 'EASE'
    mix = g.n('ShaderNodeMixShader', Fac=fade)
    tr = g.n('ShaderNodeBsdfTransparent')
    g.t.links.new(tr.outputs[0], mix.inputs[1]); g.t.links.new(b.outputs[0], mix.inputs[2]); g.t.links.new(mix.outputs[0], g.out.inputs[0])
    return g.m


@cached
def mist(i=0):
    """Слой дымки над полом."""
    g = Nodes('mist')
    co = g.n('ShaderNodeTexCoord')
    n = g.noise((co, 'Object'), .9 + i * .3, 4, .62)
    sep = g.n('ShaderNodeSeparateXYZ', Vector=(co, 'Object'))
    d = g.n('ShaderNodeVectorMath', {'operation': 'LENGTH'}, **{'0': g.n('ShaderNodeCombineXYZ', X=(sep, 'X'), Y=g.math('MULTIPLY', (sep, 'Y'), .7))})
    a = g.math('MULTIPLY', g.ramp(n, [(.42, 0.0), (.74, .40 - .08 * i)]), g.ramp(g.math('MULTIPLY', (d, 'Value'), .4), [(.25, 1.0), (.86, 0.0)]))
    b = g.n('ShaderNodeBsdfTranslucent', Color=(.55, .60, .72)); c = g.n('ShaderNodeBsdfDiffuse', Color=(.55, .60, .72))
    m = g.n('ShaderNodeMixShader', Fac=.5); g.t.links.new(b.outputs[0], m.inputs[1]); g.t.links.new(c.outputs[0], m.inputs[2])
    mix = g.n('ShaderNodeMixShader', Fac=a); g.t.links.new(g.n('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[1]); g.t.links.new(m.outputs[0], mix.inputs[2]); g.t.links.new(mix.outputs[0], g.out.inputs[0])
    return g.m


def floor(z, k=0):
    for i in range(3):
        o = obj('mist', [(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)], mist(i), at=(0, 0, z + .05 + i * .13))
        # Дымка медленно течёт: сдвигаем рисунок, а не сам слой
        for v in o.data.vertices: v.co.x += (k - .5) * (.5 + i * .12)
        o.location.x = -(k - .5) * (.5 + i * .12) + (i % 2) * .6 - .3; o.visible_shadow = False
    return obj('floor', [(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [(0, 1, 2, 3)], wet(), at=(0, 0, z))


@cached
def sand():
    """Песок: зёрна разного тона, часть тлеет. Ближе к горлышку горячее."""
    g = Nodes('sand')
    co = g.n('ShaderNodeTexCoord')
    n = g.n('ShaderNodeTexVoronoi', Vector=(co, 'Object'), Scale=95.0)
    r = g.n('ShaderNodeSeparateColor', Color=(n, 'Color'))
    big = g.noise((co, 'Object'), 3.5, 6)
    tone = g.math('ADD', g.math('MULTIPLY', (r, 'Red'), .75), g.math('MULTIPLY', big, .35))
    col = g.ramp(tone, [(.10, (.10, .034, .010)), (.55, (.42, .19, .055)), (.95, (.86, .52, .22))])
    z = g.n('ShaderNodeSeparateXYZ', Vector=(co, 'Object'))
    hot = g.ramp(g.math('ABSOLUTE', (z, 'Z')), [(.0, 1.0), (.55, .12), (1.0, .02)])
    grain = g.ramp((r, 'Green'), [(.55, .06), (.97, 1.0)])
    bump = g.n('ShaderNodeBump', Height=(n, 0), Strength=1.0, Distance=.014)
    b = g.n('ShaderNodeBsdfPrincipled', **{'Base Color': col, 'Roughness': g.ramp((r, 'Blue'), [(.6, .75), (.95, .18)]), 'Normal': bump, 'Emission Color': (1, .30, .045), 'Emission Strength': g.math('MULTIPLY', g.math('MULTIPLY', hot, grain), 2.6)})
    g.t.links.new(b.outputs[0], g.out.inputs[0])
    return g.m


@cached
def glowing(color=(1, .45, .12), power=30.0):
    g = Nodes('glow')
    e = g.n('ShaderNodeEmission', Color=color, Strength=power)
    g.t.links.new(e.outputs[0], g.out.inputs[0])
    return g.m


# ---------- формы ----------
def obj(name, verts, faces, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), smooth=35, bevel=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=math.radians(smooth))
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.data.materials.append(m)
    o.location, o.rotation_euler, o.parent = at, rot, parent
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'; b.harden_normals = True
    return o


def group(parent=None, at=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new('g', None)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.rotation_euler, o.parent = at, rot, parent
    return o


def box(w, d, h, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), bevel=.02):
    x, y, z = w / 2, d / 2, h / 2
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    return obj('box', v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, parent, at, rot, bevel=min(bevel, w / 2.2, d / 2.2, h / 2.2))


def lathe(profile, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), seg=96, bevel=0, smooth=35):
    """Тело вращения вокруг Z: профиль из точек (r, z)."""
    n, v, f, rows = seg, [], [], []
    for r, z in profile:
        if r < 1e-5:
            rows.append([len(v)] * n); v.append((0, 0, z))
        else:
            rows.append(list(range(len(v), len(v) + n)))
            v += [(r * math.cos(2 * PI * i / n), r * math.sin(2 * PI * i / n), z) for i in range(n)]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [a[i], a[j], b[j], b[i]]
            q = [x for k, x in enumerate(q) if x not in q[:k]]
            if len(q) > 2:
                f.append(q)
    return obj('lathe', v, f, m, parent, at, rot, smooth, bevel)


def curve(points, n=60):
    """Плавная кривая через точки (Кэтмулл — Ром)."""
    p = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = map(np.array, p[i - 1:i + 3])
        for t in np.linspace(0, 1, n // (len(points) - 1), endpoint=False):
            out.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out + [tuple(points[-1])]


def disc(r, h, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), bevel=.03, seg=96):
    b = min(bevel, r * .4, h * .45)
    c = [(r - b + b * math.sin(a), h / 2 - b + b * math.cos(a)) for a in np.linspace(0, PI / 2, 5)]
    return lathe([(0, h / 2), *c, *[(x, -z) for x, z in reversed(c)], (0, -h / 2)], m, parent, at, rot, seg)


def rod(r, length, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), seg=32):
    return disc(r, length, m, parent, at, rot, r * .3, seg)


def ball(r, m, parent=None, at=(0, 0, 0), seg=48):
    return lathe([(r * math.sin(a) if 0 < i < 24 else 0, r * math.cos(a)) for i, a in enumerate(np.linspace(0, PI, 25))], m, parent, at, seg=seg)


def torus(R, r, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), seg=128):
    return lathe([(R + r * math.cos(a), r * math.sin(a)) for a in np.linspace(0, 2 * PI, 21)], m, parent, at, rot, seg)


def rock(w, d, h, m, parent=None, at=(0, 0, 0), rot=(0, 0, 0), seed=0, rough=1.0, cell=.035):
    """Каменный блок со сколотыми рёбрами."""
    dim = np.array([w, d, h]); k = min(dim)
    R = min(.10, k * .22)
    v, f = [], []
    idx = {}

    def vert(p):
        key = tuple(np.round(p, 5))
        if key not in idx:
            idx[key] = len(v); v.append(np.array(p, float))
        return idx[key]
    n = [max(4, min(70, int(s / cell))) for s in dim]
    for ax in range(3):
        a, b = [i for i in range(3) if i != ax]
        ga, gb = np.linspace(-dim[a] / 2, dim[a] / 2, n[a] + 1), np.linspace(-dim[b] / 2, dim[b] / 2, n[b] + 1)
        for side in (-1, 1):
            grid = [[None] * (n[b] + 1) for _ in range(n[a] + 1)]
            for i, x in enumerate(ga):
                for j, y in enumerate(gb):
                    p = [0, 0, 0]; p[ax] = side * dim[ax] / 2; p[a] = x; p[b] = y
                    grid[i][j] = vert(p)
            for i in range(n[a]):
                for j in range(n[b]):
                    f.append((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    out = []
    s = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    for p in v:
        inner = np.clip(p, -dim / 2 + R, dim / 2 - R)
        o = p - inner
        L = np.linalg.norm(o)
        nn = o / L if L > 1e-6 else np.zeros(3)
        edge = (np.abs(o) > R * .3).sum() > 1
        q = Vector(inner + nn * R) + s
        chip = noise.noise(q * (2.2 / max(k, .3)) + s) * .6 + noise.noise(q * (6 / max(k, .3))) * .4
        cut = max(0, min(1, (chip - .02) / .35)) * (.55 * R + .02 * k if edge else .010 * k) * rough
        cut += noise.noise(q * (14 / max(k, .4))) * .006 * k * rough
        out.append(inner + nn * (R - cut))
    return obj('rock', out, f, m, parent, at, rot, 50)


def candle(m, h, w, parent=None, at=(0, 0, 0), up=.25, down=.2, seed=0, wick=None):
    """Японская свеча стоя: at это центр тела."""
    g = group(parent, at)
    rock(w, w, h, m, g, seed=seed, cell=min(.04, w / 14))
    wick = wick or bronze('dark')
    if up: rod(w * .07, up, wick, g, (0, 0, h / 2 + up / 2))
    if down: rod(w * .07, down, wick, g, (0, 0, -h / 2 - down / 2))
    return g


# ---------- сцена ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _cache.clear()
    bpy.context.preferences.edit.use_global_undo = False


def area(at, look, size, color, power, sy=None):
    l = bpy.data.lights.new('a', 'AREA')
    l.energy, l.color, l.size = power, color, size
    if sy:
        l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('a', l)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o


def point(at, color, power, r=.1, parent=None):
    l = bpy.data.lights.new('p', 'POINT')
    l.energy, l.color, l.shadow_soft_size = power, color, r
    o = bpy.data.objects.new('p', l)
    bpy.context.scene.collection.objects.link(o)
    o.location, o.parent = at, parent
    o.visible_transmission = o.visible_glossy = o.visible_camera = False
    return o


def stage(eye=(0, -9, 3.2), look=(0, 0, 0), lens=70, px=960, spp=64, key=1.0, strips=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    c = s.cycles
    c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = 'CPU', spp, True, .05
    c.use_denoising, c.denoiser = True, 'OPENIMAGEDENOISE'
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 10, 3, 4, 10, 12
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    s.render.use_persistent_data = True
    s.render.resolution_x = s.render.resolution_y = px
    s.render.film_transparent = True
    s.render.image_settings.file_format, s.render.image_settings.color_mode = 'PNG', 'RGBA'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = .75
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.030, .040, .070, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .5
    cam = bpy.data.cameras.new('c'); cam.lens = lens
    cam.dof.use_dof = True; cam.dof.aperture_fstop = .42; cam.dof.focus_distance = (Vector(look) - Vector(eye)).length - .7
    o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    o.location = eye; o.rotation_euler = (Vector(look) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    # Холодный свет слева, тёплый контровой справа сзади, как у солнца в сцене со свечами
    if strips:  # для стекла: узкие высокие полосы, блики повторяют форму колбы
        area((-6, -3.5, 2.5), (0, 0, 0), .55, (.62, .74, 1), 330 * key, 8)
        area((5, 4.5, 2.2), (0, 0, 0), .8, (1, .56, .24), 900 * key, 7)
        area((-3.5, 5, 1.5), (0, 0, .3), .6, (1, .62, .32), 300 * key, 6)
        area((5.5, -4, 2), (0, 0, 0), .25, (1, .80, .60), 90 * key, 7)
        soft = [area((1.5, -6, 6), (0, 0, 0), 3, (1, .86, .70), 110 * key), area((-1.5, -9, 1.5), (0, 0, 0), 5, (.80, .84, 1), 110 * key)]
        for l in soft: l.visible_transmission = l.visible_glossy = False
        return s
    area((-6, -3.5, 5), (0, 0, 0), 3.2, (.62, .74, 1), 330 * key, 5)
    area((5, 4.5, 3.6), (0, 0, 0), 1.6, (1, .56, .24), 900 * key, 5)
    area((-3.5, 5, 2.5), (0, 0, .3), 1.2, (1, .62, .32), 260 * key, 4)
    area((1.5, -6, 6), (0, 0, 0), 3, (1, .86, .70), 95 * key)
    area((-1.5, -9, 1.5), (0, 0, 0), 5, (.80, .84, 1), 120 * key)
    return s


def shoot(path, soft=False):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    bloom(path, soft)


def bloom(path, soft=False):
    """Свечение вокруг ярких мест, как в объективе. Попадает и в альфу, поэтому живёт на любом фоне."""
    from PIL import Image, ImageFilter
    a = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255
    S = len(a); q = np.linspace(0, 1, S)
    if soft:  # пол и дымка растворяются до края кадра
        t = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); a[..., 3] *= t((1 - q) / .13)[:, None] * (t(q / .05) * t((1 - q) / .05))[None]
    rgb = a[..., :3] * a[..., 3:]
    top = rgb.max(-1, keepdims=True); hot = rgb * np.clip((top - .60) / .4, 0, 1) ** 1.5
    n = S // 4; small = hot[:n * 4, :n * 4].reshape(n, 4, n, 4, 3).mean((1, 3)); glow = 0
    f = np.fft.fftfreq(2 * n)

    def blur(c, r):  # гаусс через Фурье: без ступенек на слабом свечении
        q = np.fft.fft2(c, (2 * n, 2 * n)) * np.exp(-2 * (PI * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2))
        return np.asarray(Image.fromarray(np.fft.ifft2(q).real[:n, :n].astype(np.float32)).resize((S, S), Image.BICUBIC))
    for r, k in ((.006, .30), (.022, .34), (.065, .42)): glow = glow + np.stack([blur(small[..., c], r * n) for c in range(3)], -1) * k
    # к краям кадра свечение гаснет, иначе видна рамка
    q = np.abs(np.linspace(-1, 1, S)); e = np.clip((1 - np.maximum(q[None], q[:, None])) / .16, 0, 1)[..., None]; glow = np.clip(glow, 0, 1) * e
    out = 1 - (1 - rgb) * (1 - glow); al = np.maximum(a[..., 3:], glow.max(-1, keepdims=True))
    Image.fromarray((np.concatenate([out / np.maximum(al, 1e-4), al], -1).clip(0, 1) * 255).astype('uint8'), 'RGBA').save(path)
