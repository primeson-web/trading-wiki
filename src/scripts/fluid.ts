// Маленькая симуляция жидкости на видеокарте (stable fluids). Курсор толкает её и оставляет «краску»;
// по порогу краски получается пятно с живым жидким краем, через которое виден второй слой.
import * as THREE from 'three';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const HEAD = 'precision highp float; varying vec2 v; uniform vec2 px; uniform float asp;';
const pass = (body: string, uniforms: Record<string, THREE.IUniform>) =>
	new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HEAD + body, depthTest: false, depthWrite: false, uniforms: { px: { value: new THREE.Vector2() }, asp: { value: 1 }, ...uniforms } });
const u = (value: unknown = null) => ({ value });

export class Fluid {
	private scene = new THREE.Scene();
	private cam = new THREE.Camera();
	private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
	private vel: THREE.WebGLRenderTarget[] = [];
	private dye: THREE.WebGLRenderTarget[] = [];
	private prs: THREE.WebGLRenderTarget[] = [];
	private div!: THREE.WebGLRenderTarget;
	private asp = 1;
	private advect = pass('uniform sampler2D q, w; uniform float dt, fade; void main(){ vec2 c = v - dt * texture2D(w, v).xy * vec2(1. / asp, 1.); gl_FragColor = texture2D(q, c) * fade; }', { q: u(), w: u(), dt: u(0), fade: u(1) });
	// Мазок вдоль отрезка a-b, чтобы быстрый курсор не оставлял разрывов
	private splat = pass('uniform sampler2D q; uniform vec2 a, b; uniform vec3 val; uniform float r, cap; void main(){ vec2 k = vec2(asp, 1.), p = v * k, A = a * k, d = b * k - A; float h = clamp(dot(p - A, d) / max(dot(d, d), 1e-6), 0., 1.); float g = exp(-dot(p - A - d * h, p - A - d * h) / (r * r)); vec4 o = texture2D(q, v); gl_FragColor = vec4(cap > 0. ? min(o.xyz + val * g, max(o.xyz, vec3(cap))) : o.xyz + val * g, 1.); }', { q: u(), a: u(new THREE.Vector2()), b: u(new THREE.Vector2()), val: u(new THREE.Vector3()), r: u(0.1), cap: u(0) });
	private diverge = pass('uniform sampler2D w; void main(){ float l = texture2D(w, v - vec2(px.x, 0.)).x, r = texture2D(w, v + vec2(px.x, 0.)).x, b = texture2D(w, v - vec2(0., px.y)).y, t = texture2D(w, v + vec2(0., px.y)).y; gl_FragColor = vec4(.5 * (r - l + t - b)); }', { w: u() });
	private jacobi = pass('uniform sampler2D p, d; void main(){ float l = texture2D(p, v - vec2(px.x, 0.)).x, r = texture2D(p, v + vec2(px.x, 0.)).x, b = texture2D(p, v - vec2(0., px.y)).x, t = texture2D(p, v + vec2(0., px.y)).x; gl_FragColor = vec4((l + r + b + t - texture2D(d, v).x) * .25); }', { p: u(), d: u() });
	private project = pass('uniform sampler2D p, w; void main(){ float l = texture2D(p, v - vec2(px.x, 0.)).x, r = texture2D(p, v + vec2(px.x, 0.)).x, b = texture2D(p, v - vec2(0., px.y)).x, t = texture2D(p, v + vec2(0., px.y)).x; gl_FragColor = vec4(texture2D(w, v).xy - .5 * vec2(r - l, t - b), 0., 1.); }', { p: u(), w: u() });

	constructor(private gl: THREE.WebGLRenderer, private size: number, private iters: number) {
		this.quad.frustumCulled = false;
		this.scene.add(this.quad);
	}
	/** Что собрать до первого кадра (warm.js) */
	get jobs(): [THREE.Scene, THREE.Camera][] {
		const all = new THREE.Scene();
		for (const m of [this.advect, this.splat, this.diverge, this.jacobi, this.project]) all.add(new THREE.Mesh(this.quad.geometry, m));
		return [[all, this.cam]];
	}
	get mask() { return this.dye[0].texture; }
	resize(asp: number) {
		[...this.vel, ...this.dye, ...this.prs, ...(this.div ? [this.div] : [])].forEach((t) => t.dispose());
		this.asp = asp;
		const w = Math.round(this.size * Math.max(1, asp)), h = Math.round(this.size / Math.min(1, asp));
		const rt = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
		this.vel = [rt(), rt()]; this.dye = [rt(), rt()]; this.prs = [rt(), rt()]; this.div = rt();
		for (const m of [this.advect, this.splat, this.diverge, this.jacobi, this.project]) { m.uniforms.px.value.set(1 / w, 1 / h); m.uniforms.asp.value = asp; }
	}
	private run(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) {
		this.quad.material = m;
		this.gl.setRenderTarget(to);
		this.gl.render(this.scene, this.cam);
		this.gl.setRenderTarget(null);
	}
	/** Мазок от a к b (координаты 0..1), скорость берётся из самого движения. */
	stroke(a: THREE.Vector2, b: THREE.Vector2, dt: number, radius: number) {
		const s = this.splat.uniforms;
		s.a.value.copy(a); s.b.value.copy(b);
		const vx = ((b.x - a.x) * this.asp) / dt, vy = (b.y - a.y) / dt, k = Math.min(1, 2.2 / (Math.hypot(vx, vy) || 1)) * 0.3;
		s.q.value = this.vel[0].texture; s.val.value.set(vx * k, vy * k, 0); s.r.value = radius * 0.9; s.cap.value = 0;
		this.run(this.splat, this.vel[1]); this.vel.reverse();
		s.q.value = this.dye[0].texture; s.val.value.setScalar(Math.min(0.5, dt * 14)); s.r.value = radius; s.cap.value = 1.1;
		this.run(this.splat, this.dye[1]); this.dye.reverse();
	}
	step(dt: number) {
		const a = this.advect.uniforms;
		a.dt.value = dt;
		a.w.value = a.q.value = this.vel[0].texture; a.fade.value = Math.exp(-dt * 1.1);
		this.run(this.advect, this.vel[1]); this.vel.reverse();
		this.diverge.uniforms.w.value = this.vel[0].texture;
		this.run(this.diverge, this.div);
		const j = this.jacobi.uniforms;
		j.d.value = this.div.texture;
		for (let i = 0; i < this.iters; i++) { j.p.value = this.prs[0].texture; this.run(this.jacobi, this.prs[1]); this.prs.reverse(); }
		this.project.uniforms.p.value = this.prs[0].texture; this.project.uniforms.w.value = this.vel[0].texture;
		this.run(this.project, this.vel[1]); this.vel.reverse();
		a.w.value = this.vel[0].texture; a.q.value = this.dye[0].texture; a.fade.value = Math.exp(-dt * 0.75);
		this.run(this.advect, this.dye[1]); this.dye.reverse();
	}
}
