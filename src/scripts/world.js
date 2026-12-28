// Путь по японским свечам: падение, провалы, ложный рост, подъём к свету. Свечи стоят в объёмном тумане.
import * as T from 'three';
import { Pass, rt, u, noise3, seeded, HASH, Film } from './passes.js';
import { Fluid } from './fluid';
import { Walker } from './walker.js';
import { breathe, upload, warm } from './warm.js';
import rockUrl from '../data/rock.webp?url';

// График пути: на сколько закрылась каждая свеча
const MOVES = [2, -3, 1.6, -5, -6, 2, -7, -4, 3, -2.6, 4, -3.6, 2.2, -4, 5, -2, -3, 5, 4.4, -9.5, -2.4, 1.6, -3, 2, 3, -1.6, 4, 2.2, -2, 5, 3, -2.5, 6, 4, -1.6, 6, 5, -2, 7, 6, 8];
const BROKEN = new Set([4, 6, 11, 13, 19, 20, 22]);
const STEP = 3, FIRST = 3, LAST = MOVES.length - 2;
const lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

const r0 = seeded(41); let price = 0;
const BARS = MOVES.map((v, i) => { const d = v * (i < 23 ? 1 : 0.82), o = price, c = (price += d); return { i, x: i * STEP, o, c, up: d > 0, top: Math.max(o, c), low: Math.min(o, c), hi: Math.max(o, c) + 0.8 + r0() * 2.6, lo: Math.min(o, c) - 0.8 - r0() * 3 }; });
const END = BARS[BARS.length - 1], PATH_SUN = new T.Vector3(END.x + 70, END.top + 9, -10);

// Положения камеры относительно человека: [доля пути, смещение, куда смотреть]
const KEYS = [
	[0, [-15.5, 3.8, 9.4], [15.6, 1.4, -3.4]],
	[0.2, [-12, 5.5, 15], [9, -3.5, -2]],
	[0.42, [-5, 3.2, 19], [6, 0.5, -2]],
	[0.62, [-11, 1.5, 16], [10, 2.5, -2]],
	[0.84, [-15, 0.2, 11], [13, 4.5, -2]],
	[1, [-10.5, 0.4, 8.2], [15, 4.6, -3.2]],
];
const TALL = [[0, [-24, 5.4, 9.4], [22, 9.4, -1]], [0.2, [-13, 7, 21], [6, -1, -2]], [0.42, [-5, 5, 26], [3, 2, -2]], [0.62, [-12, 3, 22], [6, 4, -2]], [0.84, [-17, 1.5, 15], [9, 6, -2]], [1, [-14, 0.8, 11.5], [13, 6.2, -3]]];

// Сцена «Где я сейчас»: низ и верх пяти свечей. Горит только текущая, остальные пустые, их ещё нет
const PHASES = [[-3, 0], [-2.5, 1.1], [-1.9, 2.5], [-1.1, 4.1], [-0.2, 6]];
export const phaseGap = () => (innerWidth <= 1000 ? 3.5 : 5);

/** Далёкий чужой график: чёрные силуэты в дымке */
function farStones(add, r) {
	let v = -4; for (let i = 0; i < 40; i++) { const d = (r() - 0.46) * 13, x = -90 + i * 6, z = -52 - r() * 24; add(x, v + d / 2, z, 3.6, Math.abs(d) + 2, 3.6, 2, 0); add(x, v + d / 2, z, 0.4, Math.abs(d) + 7 + r() * 8, 0.4, 2, 0); v = Math.max(-16, Math.min(12, v + d)); }
}
/** Набор камней: add(x, y, z, ширина, высота, глубина, вид, жар). Вид: -1 нейтральный, 0 красный, 1 зелёный, 2 силуэт, 3 стекло */
export function stoneList(build) {
	const out = [], r = seeded(77), q = new T.Quaternion();
	build((x, y, z, w, h, d, kind, heat) => out.push({ p: new T.Vector3(x, y, z), q, dim: [w, h, d], info: [kind, r(), heat, x] }));
	return out;
}
export { farStones, seeded };

function phaseStones(gap, now) {
	const out = [], r = seeded(77), q = new T.Quaternion();
	const add = (x, y, z, w, h, d, kind, heat) => out.push({ p: new T.Vector3(x, y, z), q, dim: [w, h, d], info: [kind, r(), heat, x] });
	PHASES.forEach(([low, top], i) => { const x = i * gap, kind = i <= now ? 1 : 3; add(x, (low + top) / 2, 0, 1.7, top - low, 1.7, kind, 1.9); if (i !== now) add(x, top + 0.55, -0.25, 0.13, 1.1, 0.13, kind, 0.8); add(x, low - 0.5, 0, 0.13, 1, 0.13, kind, 0.8); });
	farStones(add, r);
	return out;
}

/** Все каменные части одним набором: тела, тени, обломки и дальние великаны в дымке. */
function stones() {
	const out = [], r = seeded(77), q = new T.Quaternion(), E = new T.Euler();
	const add = (x, y, z, w, h, d, kind, heat, rot = [0, 0, 0]) => out.push({ p: new T.Vector3(x, y, z), q: q.clone().setFromEuler(E.set(...rot)), dim: [w, h, d], info: [kind, r(), heat, x] });
	for (const b of BARS) {
		const h = b.top - b.low, kind = b.up ? 1 : 0, heat = b.up ? ease(18, 40, b.i) : 0.55;
		if (BROKEN.has(b.i)) {
			// Сломанная свеча: верх держит человека, низ сполз, вокруг обломки
			const a = h * 0.46; add(b.x, b.top - a / 2, 0, 1.7, a, 1.7, kind, 1.5, [0, 0.03, 0]);
			const c = h * 0.34; add(b.x + 0.32, b.top - a - 0.42 - c / 2, 0.12, 1.66, c, 1.66, kind, 1.7, [0.05, 0.16, -0.1]);
			add(b.x - 0.3, b.low + 0.1, -0.1, 1.3, h * 0.16, 1.4, kind, 1.7, [-0.15, 0.4, 0.22]);
			for (let k = 0; k < 13; k++) { const s = 0.1 + r() * r() * 0.55, an = r() * 6.28, R = 1.3 + r() * 1.7; add(b.x + Math.cos(an) * R, b.low + r() * h * 0.8 - 0.5, Math.sin(an) * R, s, s * (0.6 + r()), s, kind, 1.2, [r() * 6, r() * 6, r() * 6]); }
			add(b.x + 0.1, b.low - 1.4, 0, 0.15, 2.4, 0.15, kind, 0.6, [0, 0, 0.09]);
		} else {
			add(b.x, (b.top + b.low) / 2, 0, 1.7, h, 1.7, kind, heat);
			add(b.x, (b.low + b.lo) / 2, 0, 0.15, b.low - b.lo, 0.15, kind, heat * 0.5);
		}
		add(b.x, (b.top + b.hi) / 2, -0.25, 0.15, b.hi - b.top, 0.15, kind, heat * 0.5);
	}
	// Дальний ряд: чужие графики, видны только силуэтами
	let v = -10; for (let i = 0; i < 46; i++) { const d = (r() - 0.46) * 17, x = -40 + i * 7.4, z = -46 - r() * 26; add(x, v + d / 2, z, 4.4, Math.abs(d) + 2, 4.4, 2, 0); add(x, v + d / 2, z, 0.5, Math.abs(d) + 9 + r() * 9, 0.5, 2, 0); v = Math.max(-26, Math.min(22, v + d)); }
	return out;
}

/** Карта камня из tools/render/rock_texture.py: трещины, рельеф, оттенок. Одна на обе сцены */
let rockTex = null, rockIn = null;
function rockMap(gl) {
	if (rockTex) return rockTex;
	rockIn = new Promise((ok) => { rockTex = new T.TextureLoader().load(rockUrl, ok, undefined, ok); });
	rockTex.wrapS = rockTex.wrapT = T.RepeatWrapping; rockTex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
	return rockTex;
}

export default class World {
	/** now: номер текущей фазы. Если задан, строится сцена «Где я сейчас», иначе путь по свечам. own: свои камни и свет (stage.js). */
	constructor(gl, low, now = -1, own = null) {
		this.gl = gl; this.low = low; this.now = now; this.gap = phaseGap();
		const SUN = this.end = own ? own.sun : now < 0 ? PATH_SUN : new T.Vector3(this.gap * 4 + 16, 13, -46);
		this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(36, 1, 0.5, 900);
		this.lamp = new T.Vector3(); this.sun = new T.Vector3();
		const sh = this.shared = { lamp: u(this.lamp), glow: u(1), eye: u(new T.Vector3()), sun: u(this.sun), sunP: u(SUN), t: u(0), mask: u(), res: u(new T.Vector2()), dawn: u(0), n3: u(noise3()), rock: u(rockMap(gl)) };
		const list = own ? own.list : now < 0 ? stones() : phaseStones(this.gap, now), g = new T.BoxGeometry(1, 1, 1, low ? 6 : 14, low ? 12 : 26, low ? 6 : 14);
		g.setAttribute('dim', new T.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => s.dim)), 3));
		g.setAttribute('info', new T.InstancedBufferAttribute(new Float32Array(list.flatMap((s) => s.info)), 4));
		const rock = new T.ShaderMaterial({ uniforms: sh, vertexShader: HASH + `attribute vec3 dim; attribute vec4 info; varying vec3 W, P, N; varying vec4 I; varying vec3 D;
			void main(){ I = info; D = dim; vec3 p = position * dim; float m = min(dim.x, min(dim.y, dim.z)); float R = min(.13, m * .3);
				vec3 inner = clamp(p, -dim * .5 + R, dim * .5 - R); vec3 o = p - inner; float edge = step(1.5, dot(step(vec3(R * .3), abs(o)), vec3(1.))); vec3 n = normalize(o + normal * 1e-4); p = inner + n * R;
				vec3 s = p + info.y * 60.; float chip = vn(s.xy * 1.9 + s.z * 1.3) * .6 + vn(s.zy * 4.3 + s.x * 3.) * .4; p -= n * smoothstep(.50, .85, chip) * (edge * .13 + .015) * min(1., m);
				P = p; N = mat3(instanceMatrix) * n; vec4 w = instanceMatrix * vec4(p, 1.); W = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
			fragmentShader: HASH + `precision highp sampler3D; varying vec3 W, P, N; varying vec4 I; varying vec3 D; uniform vec3 lamp, sunP, eye; uniform float glow, t, dawn; uniform sampler2D mask; uniform sampler2D rock; uniform vec2 res;
			vec3 B3; vec3 tri(vec3 q){ return texture2D(rock, q.zy).rgb * B3.x + texture2D(rock, q.xz + .37).rgb * B3.y + texture2D(rock, q.xy + .71).rgb * B3.z; }
			void main(){ float m0 = smoothstep(.05, .9, texture2D(mask, gl_FragCoord.xy / res).r);
				if (I.x > 2.5) {
					// Пустая свеча: тёмное стекло и тонкий контур
					vec3 a = D * .5 - abs(P); float e1 = max(min(a.x, a.y), min(max(a.x, a.y), a.z)), px = fwidth(e1) + .004; float ed = (1. - smoothstep(.015, .015 + px * 1.6, e1)) + exp(-e1 * 7.) * .12;
					vec3 V = normalize(eye - W), n = normalize(N); float fr = pow(1. - max(dot(n, V), 0.), 3.), far = exp(-distance(W, sunP) * .02);
					vec3 L = lamp - W; vec3 c = max(-I.z, 0.) * (vec3(.42, .43, .56) * ed + vec3(.10, .11, .16) * fr) + vec3(.007, .009, .015) + vec3(.03, .035, .055) * fr + vec3(.17, .17, .24) * ed * (.55 + 1.4 * m0) + vec3(1., .55, .25) * (far * .10 * (.3 + ed * 2.) + ed * .9 / (dot(L, L) + 3.));
					gl_FragColor = vec4(c, 1.); return; }
				if (I.x > 1.5) { gl_FragColor = vec4(vec3(.004, .006, .010), 1.); return; }
				vec3 n = normalize(N), b = pow(abs(n), vec3(5.)); b /= b.x + b.y + b.z; vec3 q = P + I.y * 37.; float big = D.x > .3 ? 1. : 0.;
				// Крупный рисунок с одной грани, мелкий рельеф со всех трёх. Наклон берём из соседних точек карты
				B3 = b; vec3 qs = q * .19, qd = q * .83; vec3 T0 = tri(qs), T1 = tri(qd); float h = T0.g * .72 + T1.g * .28; float e = .0028;
				vec3 g = vec3(tri(qs + vec3(e, 0., 0.)).g, tri(qs + vec3(0., e, 0.)).g, tri(qs + vec3(0., 0., e)).g) - T0.g;
				vec3 g1 = vec3(tri(qd + vec3(e, 0., 0.)).g, tri(qd + vec3(0., e, 0.)).g, tri(qd + vec3(0., 0., e)).g) - T1.g; g = g * 1.0 + g1 * .7; g -= n * dot(g, n); n = normalize(n - g * 2.4);
				vec3 V = normalize(eye - W), S = normalize(sunP - W), Rf = reflect(-V, n);
				// Полированный камень: винный у падения, бутылочно-зелёный у роста
				vec3 tint = I.x < -.5 ? vec3(.052, .044, .046) : I.x < .5 ? vec3(.105, .016, .015) : vec3(.012, .052, .044); vec3 stone = mix(vec3(.030, .034, .041), tint, .78 * big) * (.18 + 1.5 * h * h + 1.1 * T0.b * T0.b); float fr = .045 + .6 * pow(1. - max(dot(n, V), 0.), 4.);
				vec3 c = stone * (vec3(.14, .19, .27) * (.4 + .7 * max(n.y, 0.)) + vec3(.62, .74, .95) * .75 * pow(max(dot(n, normalize(vec3(-.42, .38, .82))), 0.), 1.5));
				c += fr * vec3(.10, .135, .19) * smoothstep(-.2, .9, Rf.y); c += .07 * vec3(.6, .75, 1.) * pow(max(dot(Rf, normalize(vec3(-.35, .62, .70))), 0.), 24.);
				float far = exp(-distance(W, sunP) * .011); c += vec3(1., .60, .28) * far * (stone * 14. * max(dot(n, S), 0.) + fr * 1.9 * pow(max(dot(Rf, S), 0.), 10.));
				vec3 L = lamp - W; float dd = dot(L, L); c += stone * vec3(1., .47, .15) * glow * 13. * (max(dot(n, L / sqrt(dd)), 0.) + .06) / (dd + .5);
				// Редкие трещины с жаром внутри. Под курсором разгораются
				float m = m0;
				float cr = T0.r * T0.r, fine = T1.r * T1.r * smoothstep(.25, .7, T0.b + .5 * m); float pulse = .8 + .2 * sin(t * .7 + I.y * 30. + W.y * .4), heat = (I.x < .5 ? .25 + I.z : .6 + .6 * I.z) * pulse * big;
				float core = smoothstep(.45, .95, cr), halo = smoothstep(.0, .55, cr), thin = smoothstep(.45, .95, fine) * (.35 + m);
				vec3 deep = I.x < -.5 ? vec3(.40, .16, .03) : I.x < .5 ? vec3(.55, .035, .008) : vec3(.0, .16, .10), hot = I.x < -.5 ? vec3(1.7, .82, .24) : I.x < .5 ? vec3(1.9, .42, .09) : vec3(.12, 1.15, .74), white = I.x < -.5 ? vec3(3., 2.1, 1.1) : I.x < .5 ? vec3(3.2, 1.9, .75) : vec3(1.1, 2.6, 2.);
				// Глянец: холодная длинная полоса света и тёплый горизонт отражаются в полированной грани
				float strip = smoothstep(.10, .0, abs(dot(Rf, normalize(vec3(.75, -.12, -.1))) - .28)) * smoothstep(-.1, .5, Rf.y); c += big * (fr + .035) * (.4 + .9 * T0.g) * (vec3(.55, .70, 1.) * strip * .55 + vec3(1., .55, .25) * smoothstep(.25, .0, abs(Rf.y - .05)) * far * 1.4);
				c *= 1. - .55 * halo * big; c += heat * (1. + 2.2 * m) * (deep * halo * 1.1 + hot * (core * 1.7 + thin * .9) + white * smoothstep(.85, 1., cr) * .8) + deep * .05 * heat * (1. + 5. * m);
				gl_FragColor = vec4(c, 1.); }` });
		const mesh = new T.InstancedMesh(g, rock, list.length), M = new T.Matrix4(), one = new T.Vector3(1, 1, 1);
		list.forEach((s, i) => mesh.setMatrixAt(i, M.compose(s.p, s.q, one))); mesh.frustumCulled = false; this.scene.add(mesh); this.mesh = mesh;

		this.man = new Walker(); this.scene.add(this.man);

		// Пепел и искры в воздухе вокруг камеры
		const n = low ? 220 : 520, pos = new Float32Array(n * 3).map(() => Math.random()), pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3));
		this.ash = new T.ShaderMaterial({ uniforms: { ...sh, s: u(1), ember: u(0) }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: 'uniform vec3 eye; uniform float t, s, ember; varying float b; varying float e; void main(){ vec3 B = vec3(46., 26., 40.); vec3 q = position * B + vec3(sin(t * .3 + position.y * 40.) * .8 - t * .35, t * (.22 + .3 * position.x), cos(t * .23 + position.x * 50.) * .7); vec3 p = eye + mod(q - eye, B) - B * .5; vec4 v = viewMatrix * vec4(p, 1.); e = step(fract(position.z * 91.), ember); b = smoothstep(.8, 4., -v.z) * smoothstep(26., 8., -v.z) * (.5 + .5 * sin(t * 2. + position.x * 90.)); gl_PointSize = s * (.5 + fract(position.y * 71.)) / max(-v.z, .5) * (1. + e * .5); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying float b, e; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(vec3(.10, .13, .17), vec3(2.6, .6, .16), e) * b * exp(-d * d * 4.) * step(d, 1.), 1.); }' });
		const pts = new T.Points(pg, this.ash); pts.frustumCulled = false; this.scene.add(pts);

		this.fluid = new Fluid(gl, low ? 96 : 160, low ? 8 : 16);
		const steps = low ? 14 : 26;
		this.vol = new Pass(HASH + `precision highp sampler3D; uniform sampler2D depth, mask; uniform sampler3D n3; uniform mat4 ip, iv; uniform vec3 eye, sun, sunP, lamp; uniform float t, near, far, glow, dawn;
			void main(){ float z = texture2D(depth, v).r; vec4 q = ip * vec4(v * 2. - 1., 1., 1.); vec3 vd = normalize(q.xyz / q.w); vec3 rd = normalize(mat3(iv) * vd);
			float lin = near * far / (far - z * (far - near)); float D = z > .99999 ? 420. : lin / -vd.z;
			float m = texture2D(mask, v).r; m = smoothstep(.10, 1.0, m + (fbm(v * vec2(7., 11.) + vec2(t * .07, -t * .03)) - .48) * 1.1 * smoothstep(0., .3, m));
			float mu = max(dot(rd, sun), 0.); vec3 cold = vec3(.013, .021, .036) + vec3(.010, .016, .026) * smoothstep(-.2, .5, rd.y); vec3 warm = vec3(.085, .044, .021) * pow(mu, 12.) + vec3(.17, .095, .045) * pow(mu, 80.);
			float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + t * 3.7);
			vec3 L = vec3(0.); float tr = 1., prev = 1.;
			for(int i = 0; i < ${steps}; i++){ float k = (float(i) + j) / ${steps}.; float d = pow(420., k); if (d > D) { d = D; }
				vec3 p = eye + rd * d; float ds = d - prev; prev = d;
				vec3 w = p * vec3(.021, .044, .021); float a = texture(n3, w + vec3(t * .008, -t * .003, t * .005)).r; float b = texture(n3, w * 3.3 - vec3(t * .016, 0., 0.)).r;
				float h = exp(-max(p.y + 22., -6.) * .085); float s = h * smoothstep(.38, .74, a * .72 + b * .34 + .06) * .085 + .0022 * smoothstep(.3, .7, a) + .0010;
				s *= 1. - m * .9 * (1. - .8 * pow(mu, 8.)); s *= smoothstep(1., 26., d) + .06;
				float e = exp(-s * ds); vec3 c = cold * (.6 + .9 * smoothstep(-26., 14., p.y)) + warm * (.55 + 1.1 * smoothstep(-20., 30., p.y)) * (.7 + .5 * dawn) + vec3(.015, .0024, .0012) * (1. - dawn) * smoothstep(6., -20., p.y) * smoothstep(16., 40., d) * .7;
				L += tr * (1. - e) * c; tr *= e; if (d >= D) break; }
			vec3 o = eye - lamp; float bb = dot(o, rd), cc = sqrt(max(dot(o, o) - bb * bb, .0004)); float seg = (atan((D + bb) / cc) - atan(bb / cc)) / cc;
			L += vec3(1., .46, .15) * glow * seg * .011;
			gl_FragColor = vec4(L, tr); }`,
			{ depth: u(), ip: u(new T.Matrix4()), iv: u(new T.Matrix4()), near: u(0.5), far: u(900), ...sh });
		this.mix = new Pass(`uniform sampler2D q, f, depth; uniform vec2 px; float lin(vec2 p){ return 1. / (1.0011 - texture2D(depth, p).r); }
			// Туман посчитан в половину размера: берём соседей той же глубины, чтобы края были чистыми
			void main(){ float d = lin(v), W = 0.; vec4 s = vec4(0.); for (int i = 0; i < 9; i++) { vec2 p = v + vec2(float(i % 3) - 1., float(i / 3) - 1.) * px; float w = 1. / (.02 + abs(lin(p) - d) / d); s += texture2D(f, p) * w; W += w; } s /= W; gl_FragColor = vec4(texture2D(q, v).rgb * s.a + s.rgb, 1.); }`, { q: u(), f: u(), depth: u(), px: u(new T.Vector2()) });
		// Лучи: свет в конце пути пробивается между свечами
		this.rays = new Pass(`uniform sampler2D q; uniform vec2 c; void main(){ vec2 d = (c - v) / ${low ? 20 : 36}. * .85; vec3 s = vec3(0.); float w = 1., W = 0.; vec2 p = v + d * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); for (int i = 0; i < ${low ? 20 : 36}; i++) { vec3 k = min(texture2D(q, p).rgb, vec3(1.6)); s += k * smoothstep(.16, .7, k.r) * step(k.g * 1.02, k.r) * step(k.r, k.g * 3.2) * w; W += w; w *= .955; p += d; } gl_FragColor = vec4(s / W, 1.); }`, { q: u(), c: u(new T.Vector2()) });
		this.sum = new Pass('uniform sampler2D q, r; uniform float k; void main(){ gl_FragColor = vec4(texture2D(q, v).rgb + texture2D(r, v).rgb * k, 1.); }', { q: u(), r: u(), k: u(0.42) });
		const sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ip: this.vol.u.ip, iv: this.vol.u.iv, sun: sh.sun, t: sh.t, dawn: sh.dawn }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: HASH + `varying vec2 v; uniform mat4 ip, iv; uniform vec3 sun; uniform float t, dawn;
			void main(){ vec4 k = ip * vec4(v * 2. - 1., 1., 1.); vec3 rd = normalize(mat3(iv) * normalize(k.xyz / k.w)); float mu = max(dot(rd, sun), 0.); float a = acos(min(mu, 1.));
				vec3 c = mix(vec3(.016, .025, .042), vec3(.003, .005, .010), smoothstep(-.05, .5, rd.y)); vec2 cp = vec2(atan(rd.x, -rd.z) * 2.2, rd.y * 7.); float cl = fbm(cp + vec2(t * .012, 0.)) * .65 + fbm(cp * 2.7 + 5. - vec2(t * .02, 0.)) * .35;
				c += vec3(.030, .042, .062) * smoothstep(.40, .75, cl) * smoothstep(-.1, .3, rd.y); vec3 w = vec3(1.7, 1.12, .62) * exp(-a * 46.) * 1.5 + vec3(.95, .50, .21) * exp(-a * 13.) * .34 + vec3(.36, .15, .075) * exp(-a * 4.) * .16; c += w * (.45 + 1.0 * smoothstep(.70, .30, cl)) * (.75 + .45 * dawn);
				gl_FragColor = vec4(c, 1.); }` }));
		sky.frustumCulled = false; sky.renderOrder = -1; this.scene.add(sky);
		this.film = new Film({ bloom: 0.75, cut: 0.8, grain: 0.05, vig: 0.75, expo: 1.3, lift: [0.010, 0.013, 0.020] });
		this.look = new T.Vector2(); this.k = 0;
	}
	/** Собрать шейдеры в фоне. До этого рисовать нельзя: страница замрёт */
	async warm() { await breathe(); await warm(this.gl, [[this.scene, this.cam], ...[this.vol, this.mix, this.rays, this.sum].map((p) => [p.scene, p.cam]), ...this.film.jobs, ...this.fluid.jobs]); await upload(this.gl, rockTex, rockIn); }
	resize(w, h) {
		this.a?.depthTexture?.dispose(); [this.a, this.b, this.c, this.d, this.e].forEach((x) => x?.dispose());
		this.a = rt(w, h, { depthBuffer: true, samples: 4 }); this.a.depthTexture = new T.DepthTexture(this.a.width, this.a.height);
		this.b = rt(w / 2, h / 2, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.c = rt(w, h); this.d = rt(w / 4, h / 4); this.e = rt(w, h);
		const asp = w / h; this.tall = asp < 0.9; this.cam.aspect = asp; this.cam.fov = this.tall ? 48 : 36; if (this.tall || this.now >= 0) this.cam.clearViewOffset(); else this.cam.setViewOffset(w, h, -w * 0.15, 0, w, h); this.cam.updateProjectionMatrix();
		this.shared.res.value.set(w, h); this.ash.uniforms.s.value = h * 0.055; this.mix.u.px.value.set(2 / w, 2 / h); this.fluid.resize(asp); this.film.resize(w, h);
	}
	/** Освободить кадры, пока сцену не видно */
	rest() { [this.a?.depthTexture, this.a, this.b, this.c, this.d, this.e].forEach((x) => x?.dispose()); }
	auto(t) { return this.tall ? [0.55 + 0.34 * Math.sin(t * 0.36), 0.42 + 0.14 * Math.sin(t * 0.5 + 1)] : [0.62 + 0.28 * Math.sin(t * 0.3), 0.42 + 0.17 * Math.sin(t * 0.44 + 0.8)]; }
	/** Место на пути 0..1. Человек идёт без остановок, высоту меняет широкой дугой над краем свечи. */
	place(k, out) {
		const s = FIRST + k * (LAST - FIRST), i = Math.min(LAST - 1, Math.floor(s)), f = s - i, a = BARS[i], b = BARS[i + 1], d = b.top - a.top, big = Math.min(1, Math.abs(d) / 1.2 + 0.35);
		const q = d > 0 ? [0.04, 0.70] : [0.30, 0.96], e = Math.min(1, Math.max(0, (f - q[0]) / (q[1] - q[0]))), y = e * e * e * (e * (e * 6 - 15) + 10), arc = Math.sin(Math.min(1, Math.max(0, (f - 0.08) / 0.84)) * Math.PI) ** 2;
		out.air = arc * big; return out.set(lerp(a.x, b.x, f), a.top + d * y + 0.03 + arc * (0.35 + 0.05 * Math.abs(d)), 0.55);
	}
	/** Сразу поставить человека в точку пути, без движения */
	jump(k) { this.k = k; this.kv = 0; this.my = undefined; this.mv = 0; }
	/** Сглаженная высота пути для камеры */
	level(k) { const s = FIRST + k * (LAST - FIRST); let y = 0, w = 0; for (const b of BARS) { const g = Math.exp(-(((b.i - s) / 2.3) ** 2)); y += b.top * g; w += g; } return y / w; }
	/** Огибающая по верхушкам: по ней человек летит, когда страницу листают быстро */
	crest(k) { const s = FIRST + k * (LAST - FIRST); let y = 0, w = 0; for (const b of BARS) { const g = Math.exp(-(((b.i - s) / 1.5) ** 2) + b.top * 0.35); y += b.top * g; w += g; } return y / w + 0.6; }
	/** Камера плавно проходит через все ключевые точки, не притормаживая в них */
	rail(K, k, n, j) {
		let i = 0; while (i < K.length - 2 && k > K[i + 1][0]) i++;
		const P = (m) => K[Math.max(0, Math.min(K.length - 1, m))], S = (m) => { const a = P(m - 1), b = P(m + 1); return (b[n][j] - a[n][j]) / (b[0] - a[0]); }, a = K[i], b = K[i + 1], h = b[0] - a[0], f = (k - a[0]) / h, f2 = f * f, f3 = f2 * f;
		return (2 * f3 - 3 * f2 + 1) * a[n][j] + (f3 - 2 * f2 + f) * h * S(i) + (3 * f2 - 2 * f3) * b[n][j] + (f3 - f2) * h * S(i + 1);
	}
	/** «Где я сейчас»: камера отъезжает от человека, пока свечи не встанут над подписями фаз. cols: [где первая, шаг] в долях ширины */
	pull(t, dt, target, cols) {
		const { cam, gap } = this; this.k += (target - this.k) * (1 - Math.exp(-dt * 3.2));
		const e = ease(0, 1, this.k), w = 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect, d = gap / (cols[1] * w), hx = this.now * gap;
		const fx = (0.5 - cols[0]) * (d - 0.85) * w, fy = (cols[2] - 0.5) * (d - 0.85) * w / cam.aspect;
		const near = this.tall ? [hx - 3.4, 1.5, 7.6] : [hx - 5.4, 1.7, 8.2], aim = this.tall ? [hx + 1.6, 1.3, 0] : [hx + 1.9, 1.5, 0], sx = this.look.x * 1.1 + Math.sin(t * 0.11) * 0.12, sy = this.look.y * 0.5;
		cam.position.set(lerp(near[0], fx, e) + sx, lerp(near[1], fy, e) + sy, lerp(near[2], d, e));
		cam.lookAt(lerp(aim[0], fx, e) + sx * 0.9 * e, lerp(aim[1], fy, e) + sy * 0.9 * e, 0);
		cam.updateMatrixWorld(); return this.spot = (this.spot ?? new T.Vector3()).set(hx, PHASES[this.now][1] + 0.03, 0.5);
	}
	/** @param {[number, number, number] | null} cols */
	frame(t, dt, p, fade, target = 0, cols = null) {
		const { cam } = this; this.look.lerp(new T.Vector2(p.x - 0.5, p.y - 0.5), 1 - Math.exp(-dt * 1.6));
		const at = cols ? this.pull(t, dt, target, cols) : this.lead(t, dt, target);
		this.man.move(t, dt, at.x, at.y, at.z, cols ? 0 : at.air); this.man.rotation.y = Math.atan2(cam.position.x - at.x, cam.position.z - at.z); this.man.updateMatrixWorld(true);
		this.paint(t, dt, p, fade, cols ? 0.35 : ease(0.55, 1, this.k), cols ? 0.12 : 0.35 * ease(0.02, 0.2, this.k) * (1 - ease(0.6, 0.9, this.k)) + 0.08);
	}
	/** Путь: где сейчас человек и камера */
	lead(t, dt, target) {
		const { cam } = this;
		// Одна пружина ведёт и человека, и камеру. Прокрутка остановилась: дойти до ближайшей свечи
		const span = LAST - FIRST; this.quiet = Math.abs(target - (this.seen ?? target)) > 1e-5 ? 0 : (this.quiet ?? 9) + dt; this.seen = target;
		const goal = this.quiet > 0.22 ? Math.round(target * span) / span : target, n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n; this.kv ??= 0;
		for (let i = 0; i < n; i++) { this.kv += ((goal - this.k) * 6.8 - this.kv * 5.2) * h; const cap = 0.14 + 0.28 * Math.abs(goal - this.k); this.kv = Math.max(-cap, Math.min(cap, this.kv)); /* далеко отстал: летит быстрее */ this.k += this.kv * h; }
		const k = this.k = Math.min(1, Math.max(0, this.k));
		const K = this.tall ? TALL : KEYS, mixv = (n, j) => this.rail(K, k, n, j);
		const bx = (FIRST + k * (LAST - FIRST)) * STEP, by = this.level(k);
		cam.position.set(bx + mixv(1, 0) + this.look.x * 1.4 + Math.sin(t * 0.09) * 0.3, by + mixv(1, 1) + this.look.y * 0.8 + Math.sin(t * 0.13) * 0.1, mixv(1, 2)); cam.lookAt(bx + mixv(2, 0) + this.look.x * 2, by + mixv(2, 1) + this.look.y, mixv(2, 2)); cam.updateMatrixWorld();
		const at = this.place(k, (this.spot ??= new T.Vector3())), rush = ease(0.9, 3, Math.abs(this.kv) * span); this.rush = (this.rush ?? 0) + (rush - (this.rush ?? 0)) * (1 - Math.exp(-dt * 5));
		at.y = lerp(at.y, this.crest(k), this.rush); at.air = lerp(at.air, 1, this.rush);
		// Последнее сглаживание высоты: резкий перепад графика становится мягкой дугой
		this.my ??= at.y; this.mv ??= 0; for (let i = 0; i < n; i++) { this.mv += ((at.y - this.my) * 180 - this.mv * 27) * h; this.my += this.mv * h; } at.y = this.my; return at;
	}
	paint(t, dt, p, fade, dawn, ember) {
		const { gl, cam } = this, sh = this.shared, SUN = this.end;
		this.lamp.set(0, 0, 0.1).applyMatrix4(this.man.flame.matrixWorld);
		const g = 0.9 + 0.07 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 12.7 + 1); sh.glow.value = g; this.man.flame.scale.set(1, 0.9 + g * 0.12, 1);
		sh.eye.value.copy(cam.position); this.sun.copy(SUN).sub(cam.position).normalize(); sh.t.value = t; sh.dawn.value = dawn; this.ash.uniforms.ember.value = ember;
		if (p.moved) this.fluid.stroke(p.a, p.b, dt, p.auto ? 0.13 : 0.15); this.fluid.step(dt); sh.mask.value = this.fluid.mask;
		const v = this.vol.u; v.ip.value.copy(cam.projectionMatrixInverse); v.iv.value.copy(cam.matrixWorld);
		gl.setClearColor(0, 1); gl.setRenderTarget(this.a); gl.clear(); gl.render(this.scene, cam); gl.setRenderTarget(null);
		v.depth.value = this.mix.u.depth.value = this.a.depthTexture; this.vol.run(gl, this.b); this.mix.u.q.value = this.a.texture; this.mix.u.f.value = this.b.texture; this.mix.run(gl, this.c);
		const s = SUN.clone().project(cam), ry = this.rays.u; ry.q.value = this.c.texture; ry.c.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); this.rays.run(gl, this.d);
		this.sum.u.q.value = this.c.texture; this.sum.u.r.value = this.d.texture; this.sum.run(gl, this.e); this.film.render(gl, this.e.texture, t, fade);
	}
}
