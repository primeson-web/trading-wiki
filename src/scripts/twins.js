// Сцена «Цены ошибки»: два ряда каменных свечей, по свече на сделку. По дальнему идёт двойник с планом,
// по ближнему двойник с привычкой. Чем дальше расходятся счета, тем дальше отходит камера.
import * as T from 'three';
import { rt, u, seeded, HASH, Film } from './passes.js';
import { Walker } from './walker.js';
import { upload, warm } from './warm.js';
import rockUrl from '../data/rock.webp?url';

const STEP = 1.3, WIDE = 0.86, BACK = -4.4, MIN = 0.45, FOV = 34;
const TAN = Math.tan((FOV * Math.PI) / 360);
const soft = (rate, dt) => 1 - Math.exp(-rate * dt);

export default class Twins {
	/** @param {HTMLCanvasElement} canvas */
	constructor(canvas, low, dpr) {
		const gl = this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
		gl.setPixelRatio(1); gl.autoClear = true; gl.outputColorSpace = T.LinearSRGBColorSpace;
		this.dpr = dpr; this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(FOV, 1, 0.5, 700);
		this.ready = new Promise((ok) => { this.rock = new T.TextureLoader().load(rockUrl, () => ok(true), undefined, () => ok(false)); });
		this.rock.wrapS = this.rock.wrapT = T.RepeatWrapping; this.rock.anisotropy = 4;
		const sh = this.sh = { rock: u(this.rock), eye: u(new T.Vector3()), l0: u(new T.Vector3()), l1: u(new T.Vector3()), t: u(0), cur: u(0), glow: u(1), floor: u(-6) };

		// Ряды: в каждом тело и тень на сделку. Высоты переливаются, когда меняется привычка
		this.n = 0; this.cur = null; this.y = null; this.eye = new T.Vector3(); this.aim = new T.Vector3();
		const base = new T.BoxGeometry(1, 1, 1, low ? 5 : 10, low ? 8 : 18, low ? 5 : 10);
		this.geo = new T.InstancedBufferGeometry(); this.geo.index = base.index; for (const k of ['position', 'normal']) this.geo.setAttribute(k, base.attributes[k]);
		this.mat = new T.ShaderMaterial({ uniforms: sh, vertexShader: HASH + `attribute vec3 at, dim; attribute vec4 info; varying vec3 W, P, N, D; varying vec4 I;
			void main(){ I = info; D = dim; vec3 p = position * dim; float m = min(dim.x, min(dim.y, dim.z)), R = min(.11, m * .3);
				vec3 inner = clamp(p, -dim * .5 + R, dim * .5 - R), o = p - inner; float edge = step(1.5, dot(step(vec3(R * .3), abs(o)), vec3(1.))); vec3 n = normalize(o + normal * 1e-4); p = inner + n * R;
				vec3 s = p + info.y * 60.; float chip = vn(s.xy * 1.9 + s.z * 1.3) * .6 + vn(s.zy * 4.3 + s.x * 3.) * .4; p -= n * smoothstep(.5, .85, chip) * (edge * .12 + .015) * min(1., m);
				P = p; N = n; W = p + at; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.); }`,
			fragmentShader: HASH + `varying vec3 W, P, N, D; varying vec4 I; uniform sampler2D rock; uniform vec3 eye, l0, l1; uniform float t, cur, glow, floor;
			vec3 B; vec3 tri(vec3 q){ return texture2D(rock, q.zy).rgb * B.x + texture2D(rock, q.xz + .37).rgb * B.y + texture2D(rock, q.xy + .71).rgb * B.z; }
			vec3 lamp(vec3 l, vec3 n, vec3 stone){ vec3 L = l - W; float d = dot(L, L); return stone * vec3(1., .5, .18) * glow * 46. * (max(dot(n, L / sqrt(d)), 0.) + .08) / (d + .6); }
			void main(){ vec3 n = normalize(N), b = pow(abs(n), vec3(5.)); B = b / (b.x + b.y + b.z); vec3 q = P + I.y * 37., qs = q * .19, qd = q * .83; vec3 A = tri(qs), F = tri(qd); float e = .003, h = A.g * .72 + F.g * .28;
				vec3 g = vec3(tri(qs + vec3(e, 0., 0.)).g, tri(qs + vec3(0., e, 0.)).g, tri(qs + vec3(0., 0., e)).g) - A.g; g -= n * dot(g, n); n = normalize(n - g * 3.);
				vec3 V = normalize(eye - W), R = reflect(-V, n); float big = step(.3, D.x), habit = I.x, bad = step(0., I.z), heat = abs(I.z);
				float past = smoothstep(cur + .9, cur - .1, I.w), here = exp(-(I.w - cur) * (I.w - cur) * .5);
				vec3 tint = habit < .5 ? vec3(.085, .055, .026) : mix(vec3(.014, .062, .052), vec3(.115, .020, .017), bad);
				vec3 stone = mix(vec3(.032, .035, .043), tint, .8 * big * past) * (.2 + 1.5 * h * h + A.b * A.b);
				float fr = .045 + .6 * pow(1. - max(dot(n, V), 0.), 4.);
				vec3 c = stone * (vec3(.24, .29, .40) * (.4 + .7 * max(n.y, 0.)) + vec3(.62, .74, .95) * 1.5 * pow(max(dot(n, normalize(vec3(.5, .42, .75))), 0.), 1.5));
				c += fr * vec3(.09, .12, .17) * smoothstep(-.2, .9, R.y); c += vec3(1., .55, .25) * fr * pow(max(dot(R, normalize(vec3(-.75, .12, -.65))), 0.), 8.) * .6;
				c += lamp(l0, n, stone) + lamp(l1, n, stone);
				float cr = A.r * A.r, thin = F.r * F.r * smoothstep(.25, .7, A.b); float core = smoothstep(.45, .95, cr) + smoothstep(.5, .95, thin) * .35, halo = smoothstep(0., .55, cr);
				vec3 hot = habit < .5 ? vec3(1.6, .78, .24) : mix(vec3(.12, 1.2, .8), vec3(2.1, .40, .09), bad), deep = hot * hot * vec3(.22, .12, .10);
				float k = ((habit < .5 ? .75 : .16 + 2.1 * heat) + .5 * here) * past * big * (.82 + .18 * sin(t * .8 + I.y * 30. + W.y * .4));
				c *= 1. - .5 * halo * big * past; c += k * (deep * halo + hot * core * 1.7 + vec3(2., 1.5, .9) * smoothstep(.86, 1., cr) * k);
				// Ещё не случившиеся сделки: тёмные силуэты
				c *= mix(.30, 1., past);
				float d = distance(eye, W), low = smoothstep(floor + 7., floor - 5., W.y); vec3 fog = mix(vec3(.013, .015, .024), vec3(.022, .010, .008), low);
				c = mix(c, fog, clamp((1. - exp(-d * .005)) + low * .62, 0., .97)); gl_FragColor = vec4(c, 1.); }` });
		const mesh = new T.Mesh(this.geo, this.mat); mesh.frustumCulled = false; this.scene.add(mesh);

		// Граница челленджа: тонкая раскалённая линия, ниже которой счёт закрыт
		this.line = new T.Mesh(new T.BoxGeometry(1, 0.05, 0.05), new T.MeshBasicMaterial({ color: new T.Color(2.2, 0.2, 0.08), transparent: true, opacity: 0.85 })); this.scene.add(this.line);

		this.men = [0, 1].map(() => { const m = new Walker(); this.scene.add(m); return m; });
		// Дальние графики в дымке
		const r = seeded(77), far = [], q = new T.Matrix4(); let v = 0;
		for (let i = 0; i < 26; i++) { const h = Math.abs((r() - 0.46) * 22) + 3, x = -60 + i * 12; v = Math.max(-16, Math.min(14, v + (r() - 0.48) * 14)); far.push([x, v, -50 - r() * 26, 4.4, h], [x, v, -52 - r() * 26, 0.5, h + 8 + r() * 9]); }
		this.far = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: new T.Color(0.0085, 0.0075, 0.010) }), far.length);
		far.forEach(([x, y, z, w, h], i) => this.far.setMatrixAt(i, q.makeScale(w, h, w).setPosition(x, y, z))); this.far.frustumCulled = false; this.scene.add(this.far);

		const sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ip: u(new T.Matrix4()), iv: u(new T.Matrix4()), t: sh.t }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: HASH + `varying vec2 v; uniform mat4 ip, iv; uniform float t;
			void main(){ vec4 k = ip * vec4(v * 2. - 1., 1., 1.); vec3 d = normalize(mat3(iv) * normalize(k.xyz / k.w)); float a = acos(clamp(dot(d, normalize(vec3(-.62, .05, -.78))), -1., 1.));
				float cl = fbm(vec2(atan(d.x, -d.z) * 2.4 + t * .012, d.y * 7.)); vec3 c = mix(vec3(.017, .020, .034), vec3(.004, .005, .010), smoothstep(-.05, .45, d.y)); c += vec3(.03, .034, .05) * smoothstep(.4, .75, cl) * smoothstep(-.1, .3, d.y);
				c += (vec3(.62, .27, .09) * exp(-a * 7.) + vec3(.10, .034, .016) * exp(-a * 2.6)) * (.2 + 1. * cl) * .55; c = mix(c, vec3(.016, .0085, .008), smoothstep(.06, -.3, d.y)); gl_FragColor = vec4(c, 1.); }` }));
		sky.frustumCulled = false; sky.renderOrder = -1; this.sky = sky; this.scene.add(sky);

		const n = low ? 120 : 320, pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3).map(() => Math.random()), 3));
		this.ash = new T.ShaderMaterial({ uniforms: { eye: sh.eye, t: sh.t, s: u(1) }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexShader: `uniform vec3 eye; uniform float t, s; varying float b; void main(){ vec3 B = vec3(44., 26., 40.); vec3 p = position * B + vec3(t * .5 * (position.y - .3), t * (.5 + position.x), t * .2); vec3 o = eye - vec3(B.x * .6, B.y * .5, B.z); p = o + mod(p - o, B); vec4 w = viewMatrix * vec4(p, 1.); b = (.4 + .6 * sin(t * 2. + position.z * 40.)) * smoothstep(1., 5., -w.z); gl_Position = projectionMatrix * w; gl_PointSize = s * (.5 + position.x) / max(1., -w.z); }`, fragmentShader: 'varying float b; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.5, .55, .16) * b * exp(-d * d * 4.), 1.); }' });
		const pts = new T.Points(pg, this.ash); pts.frustumCulled = false; this.scene.add(pts);
		this.film = new Film({ bloom: 0.7, cut: 0.75, grain: 0.045, vig: 0.7, expo: 1.35, lift: [0.010, 0.012, 0.019] });
	}
	/** Собрать шейдеры в фоне до первого кадра */
	async warm() { await warm(this.gl, [[this.scene, this.cam], ...this.film.jobs]); await upload(this.gl, this.rock, this.ready); }
	resize(w, h) {
		w = Math.round(w * this.dpr); h = Math.round(h * this.dpr); if (w === this.w && h === this.h) return;
		this.w = w; this.h = h; this.gl.setSize(w, h, false); this.a?.dispose(); this.a = rt(w, h, { depthBuffer: true, samples: 4 });
		this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.film.resize(w, h); this.ash.uniforms.s.value = h * 0.09;
	}
	/** plan, got: счёт после каждой сделки, старт = 1. harm: вклад привычки в сделку в R, минус значит вред. floor: граница челленджа. */
	set(plan, got, harm, risk, floor, snap = false) {
		const n = plan.length - 1;
		const range = Math.max(...[plan, got].map((a) => Math.max(...a) - Math.min(...a)), 0.02), k = Math.min(1.15 / risk, 25 / range);
		const y = (e) => (e - 1) * k, rows = [plan, got], goal = new Float32Array(n * 4);
		rows.forEach((a, r) => { for (let i = 0; i < n; i++) { goal[(r * n + i) * 2] = y(a[i]); goal[(r * n + i) * 2 + 1] = y(a[i + 1]); } });
		if (n !== this.n) this.build(n);
		this.goal = goal; this.floorY = y(floor); this.low = Math.min(...goal);
		if (snap || !this.now) { this.now = goal.slice(); this.lineY = this.floorY; }
		const info = this.geo.attributes.info; for (let i = 0; i < n; i++) for (let p = 0; p < 2; p++) info.setZ((n + i) * 2 + p, -Math.sign(harm[i]) * Math.min(1, Math.sqrt(Math.abs(harm[i]) / 3)) || 0.0001);
		info.needsUpdate = true; this.dirty = true;
	}
	build(n) {
		this.n = n; const m = n * 4, r = seeded(41), info = new Float32Array(m * 4); this.wick = Float32Array.from({ length: n * 4 }, () => 0.25 + r() * 0.9);
		for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) for (let p = 0; p < 2; p++) info.set([row, r(), 0.0001, i], ((row * n + i) * 2 + p) * 4);
		const attr = (name, size, data) => this.geo.setAttribute(name, new T.InstancedBufferAttribute(data, size)); attr('at', 3, new Float32Array(m * 3)); attr('dim', 3, new Float32Array(m * 3)); attr('info', 4, info); this.geo.instanceCount = m;
		this.line.scale.x = n * STEP + 60; this.line.position.set((n * STEP) / 2, 0, BACK / 2);
	}
	shape() {
		const { at, dim } = this.geo.attributes, a = this.now, n = this.n;
		for (let c = 0; c < n * 2; c++) {
			const lo = Math.min(a[c * 2], a[c * 2 + 1]), hi = Math.max(a[c * 2], a[c * 2 + 1]), h = Math.max(MIN, hi - lo), mid = (lo + hi) / 2, x = (c % n) * STEP, z = c < n ? BACK : 0;
			const up = this.wick[c * 2], dn = this.wick[c * 2 + 1];
			at.setXYZ(c * 2, x, mid, z); dim.setXYZ(c * 2, WIDE, h, WIDE); at.setXYZ(c * 2 + 1, x, mid + (up - dn) / 2, z - 0.2); dim.setXYZ(c * 2 + 1, 0.1, h + up + dn, 0.1);
		}
		at.needsUpdate = dim.needsUpdate = true;
	}
	top(row, i) { const c = (row * this.n + Math.max(0, Math.min(this.n - 1, i))) * 2, a = this.now[c], b = this.now[c + 1]; return Math.max(a, b, (a + b + MIN) / 2); }
	/** Высота под ногами между двумя свечами: мягкая дуга прыжка */
	foot(row, s) { const i = Math.floor(s), f = s - i, a = this.top(row, i), b = this.top(row, i + 1), e = f * f * (3 - 2 * f); return a + (b - a) * e + Math.sin(f * Math.PI) ** 2 * (0.3 + 0.12 * Math.abs(b - a)); }
	frame(t, dt, target, look, snap = false) {
		const { cam, sh } = this; if (!this.goal || !this.a) return;
		if (this.dirty) {
			let left = 0; const k = snap ? 1 : soft(5, dt); for (let i = 0; i < this.now.length; i++) { const d = this.goal[i] - this.now[i]; this.now[i] += d * k; left = Math.max(left, Math.abs(d)); }
			if (left < 0.004) { this.now.set(this.goal); this.dirty = false; } this.shape();
		}
		this.lineY += (this.floorY - this.lineY) * (snap ? 1 : soft(5, dt)); this.line.position.y = this.lineY;
		this.cur = this.cur === null || snap ? target : this.cur + (target - this.cur) * soft(3.4, dt);
		const s = this.cur, fast = Math.min(1, Math.abs(target - s) / 6), a = this.foot(0, s), b = this.foot(1, s), x = s * STEP;
		// Оба двойника в кадре: чем больше разрыв, тем дальше камера
		const gap = Math.abs(a - b), narrow = Math.min(1, cam.aspect), D = Math.max(13.5 / narrow ** 0.5, (gap + 6) / (2 * TAN * 0.74)), mid = (a + b) / 2 + 1.1;
		const goalEye = [x + D * 0.42, mid + D * 0.13, D * 0.94], goalAim = [x - D * 0.17 * narrow, mid - D * 0.015, BACK / 2], first = this.y === null || snap; this.y = mid;
		const e = first ? 1 : soft(2.4, dt); this.eye.lerp(new T.Vector3(...goalEye), e); this.aim.lerp(new T.Vector3(...goalAim), e);
		cam.position.copy(this.eye); cam.position.x += Math.sin(t * 0.11) * D * 0.02 + look.x * D * 0.1; cam.position.y += Math.sin(t * 0.14) * D * 0.01 + look.y * D * 0.06; cam.lookAt(this.aim); cam.updateMatrixWorld();
		sh.eye.value.copy(cam.position); sh.t.value = t; sh.cur.value = s; sh.floor.value = Math.min(this.y - D * 0.3, this.low); sh.glow.value = 0.92 + 0.08 * Math.sin(t * 7.3);
		this.far.position.set(x - 90, mid, 0);
		this.men.forEach((m, r) => {
			const f = s - Math.floor(s); m.move(t, Math.max(dt, 1e-3), x, r ? b : a, (r ? 0 : BACK) + 0.3, Math.max(fast, Math.sin(f * Math.PI) ** 2 * 0.8)); m.rotation.y = Math.atan2(cam.position.x - x, cam.position.z) * 0.8;
			const big = Math.max(1, D / 17); m.scale.multiplyScalar(big); // издали человек чуть крупнее, иначе он теряется
			m.updateMatrixWorld(true); (r ? sh.l1 : sh.l0).value.set(0, 0, 0.2).applyMatrix4(m.flame.matrixWorld);
		});
		const k = this.sky.material.uniforms; k.ip.value.copy(cam.projectionMatrixInverse); k.iv.value.copy(cam.matrixWorld);
		this.gl.setRenderTarget(this.a); this.gl.render(this.scene, cam); this.gl.setRenderTarget(null); this.film.render(this.gl, this.a.texture, t, 1);
	}
}
