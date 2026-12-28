// Общие части трёх сцен: полноэкранный проход, шум, плёночная обработка кадра.
import * as T from 'three';

export const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export const u = (value = null) => ({ value });

export class Pass {
	constructor(fragmentShader, uniforms = {}, extra = {}) {
		this.u = uniforms;
		this.mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'precision highp float; varying vec2 v;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
		this.scene = new T.Scene();
		this.cam = new T.Camera();
		const q = new T.Mesh(new T.PlaneGeometry(2, 2), this.mat);
		q.frustumCulled = false;
		this.scene.add(q);
	}
	run(gl, to = null) { gl.setRenderTarget(to); gl.render(this.scene, this.cam); gl.setRenderTarget(null); }
}

export const rt = (w, h, o = {}) => new T.WebGLRenderTarget(Math.max(2, Math.round(w)), Math.max(2, Math.round(h)), { type: T.HalfFloatType, depthBuffer: false, ...o });

/** Генератор с зерном: одна и та же картинка при каждом запуске. */
export function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/** Повторяющийся трёхмерный шум 32³ (туман, дым) в одном канале. */
let fogNoise = null;
export function noise3() {
	if (fogNoise) return fogNoise;
	const n = 32, d = new Uint8Array(n * n * n), r = seeded(7);
	const grid = (g) => { const a = Array.from({ length: g * g * g }, r); return (x, y, z) => {
		const f = (t) => t * t * (3 - 2 * t), X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = f(x - X), fy = f(y - Y), fz = f(z - Z);
		const at = (i, j, k) => a[((X + i) % g) + ((Y + j) % g) * g + ((Z + k) % g) * g * g];
		const l = (p, q, t) => p + (q - p) * t;
		return l(l(l(at(0, 0, 0), at(1, 0, 0), fx), l(at(0, 1, 0), at(1, 1, 0), fx), fy), l(l(at(0, 0, 1), at(1, 0, 1), fx), l(at(0, 1, 1), at(1, 1, 1), fx), fy), fz);
	}; };
	const a = grid(4), b = grid(8), c = grid(16);
	for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++)
		d[i] = 255 * (0.55 * a(x / 8, y / 8, z / 8) + 0.3 * b(x / 4, y / 4, z / 4) + 0.15 * c(x / 2, y / 2, z / 2));
	const t = new T.Data3DTexture(d, n, n, n);
	t.format = T.RedFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
	return fogNoise = t;
}

export const HASH = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }
`;

/** Свечение ярких мест, тональная кривая, виньетка и зерно плёнки. */
export class Film {
	constructor(o = {}) {
		this.cut = o.cut ?? 0.8;
		this.down = new Pass('uniform sampler2D q; uniform vec2 px; uniform float cut; void main(){ vec3 c = vec3(0.); for(int i=0;i<4;i++){ vec2 o = vec2(i<2?-1.:1., (i==0||i==2)?-1.:1.); c += min(texture2D(q, v + o*px).rgb, vec3(12.)); } c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(cut*.5, cut*1.5, l), 1.); }', { q: u(), px: u(new T.Vector2()), cut: u(o.cut ?? 0.8) });
		this.blur = new Pass('uniform sampler2D q; uniform vec2 d; void main(){ vec3 c = texture2D(q, v).rgb * .1964; vec2 o1 = d*1.411, o2 = d*3.294, o3 = d*5.176; c += (texture2D(q, v+o1).rgb + texture2D(q, v-o1).rgb) * .2969; c += (texture2D(q, v+o2).rgb + texture2D(q, v-o2).rgb) * .0945; c += (texture2D(q, v+o3).rgb + texture2D(q, v-o3).rgb) * .0104; gl_FragColor = vec4(c, 1.); }', { q: u(), d: u(new T.Vector2()) });
		this.out = new Pass(HASH + `uniform sampler2D q, g1, g2; uniform float bloom, t, fade, grain, vig, expo; uniform vec3 lift; uniform vec2 res;
			vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
			void main(){ vec3 c = texture2D(q, v).rgb + bloom * (texture2D(g1, v).rgb * .55 + texture2D(g2, v).rgb * .8);
			vec2 p = v - .5; c *= 1. - vig * smoothstep(.1, .62, dot(p, p) * 1.6);
			c = aces(c * expo * fade) ; c = pow(c, vec3(1./2.2)); c = c + lift * (1. - c) * fade;
			float n = hash(v * res + fract(t) * 91.7) + hash(v * res * .5 + fract(t*1.3) * 57.) - 1.;
			c += n * grain * (1. - .6 * dot(c, vec3(.33))); gl_FragColor = vec4(c, 1.); }`,
			{ q: u(), g1: u(), g2: u(), bloom: u(o.bloom ?? 0.6), t: u(0), fade: u(1), grain: u(o.grain ?? 0.055), vig: u(o.vig ?? 0.8), expo: u(o.expo ?? 1), lift: u(new T.Color(...(o.lift ?? [0, 0, 0]))), res: u(new T.Vector2()) });
	}
	/** Что собрать до первого кадра (warm.js) */
	get jobs() { return [this.down, this.blur, this.out].map((p) => [p.scene, p.cam]); }
	resize(w, h) {
		this.r?.forEach((x) => x.dispose()); this.half?.dispose();
		this.s = [w / 4, h / 4, w / 16, h / 16]; this.half = rt(w / 8, h / 8);
		this.r = [rt(w / 4, h / 4), rt(w / 4, h / 4), rt(w / 16, h / 16), rt(w / 16, h / 16)];
		this.px = [1 / w, 1 / h]; this.out.u.res.value.set(w, h);
	}
	render(gl, tex, t, fade) {
		const [a, b, c, d] = this.r, [w, h, W, H] = this.s, bl = this.blur.u;
		const dn = this.down.u, cut = this.cut; const shrink = (from, to, k, c) => { dn.q.value = from; dn.px.value.set(this.px[0] * k, this.px[1] * k); dn.cut.value = c; this.down.run(gl, to); };
		shrink(tex, a, 1, cut);
		const go = (from, to, x, y) => { bl.q.value = from.texture; bl.d.value.set(x, y); this.blur.run(gl, to); };
		go(a, b, 1 / w, 0); go(b, a, 0, 1 / h); go(a, b, 1.6 / w, 0); go(b, a, 0, 1.6 / h);
		shrink(a.texture, this.half, 2, 0.0001); shrink(this.half.texture, c, 4, 0.0001);
		go(c, d, 1 / W, 0); go(d, c, 0, 1 / H); go(c, d, 1.6 / W, 0); go(d, c, 0, 1.6 / H);
		const o = this.out.u;
		o.q.value = tex; o.g1.value = a.texture; o.g2.value = c.texture; o.t.value = t; o.fade.value = fade;
		this.out.run(gl);
	}
	dispose() { this.r?.forEach((x) => x.dispose()); }
}
