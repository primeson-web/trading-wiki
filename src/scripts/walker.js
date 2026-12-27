// Человек с фонарём: походка от пройденного пути, прыжок между свечами, плащ и фонарь с запаздыванием.
import * as T from 'three';

const mix = (a, b, k) => a + (b - a) * k, soft = (rate, dt) => 1 - Math.exp(-rate * dt);
const HIP = 0.84, THIGH = 0.42, SHIN = 0.42, STRIDE = 1.35;

function limb(len, a, b) {
	const s = new T.Shape(); s.moveTo(-a, 0.03); s.lineTo(a, 0.03); s.lineTo(b, -len); s.absarc(0, -len, b, 0, -Math.PI, true); s.lineTo(-a, 0.03); return new T.ShapeGeometry(s, 8);
}
function cloak() {
	const s = new T.Shape();
	s.moveTo(-0.30, 0.27); s.bezierCurveTo(-0.30, 0.62, -0.27, 0.94, -0.225, 1.18); s.bezierCurveTo(-0.215, 1.30, -0.19, 1.37, -0.155, 1.44);
	s.bezierCurveTo(-0.175, 1.54, -0.16, 1.66, -0.095, 1.735); s.bezierCurveTo(-0.05, 1.785, 0.01, 1.80, 0.06, 1.775); s.bezierCurveTo(0.10, 1.74, 0.125, 1.68, 0.125, 1.62);
	s.bezierCurveTo(0.112, 1.57, 0.105, 1.53, 0.115, 1.49); s.bezierCurveTo(0.125, 1.43, 0.185, 1.36, 0.20, 1.25); s.bezierCurveTo(0.21, 1.0, 0.21, 0.62, 0.25, 0.3);
	s.bezierCurveTo(0.17, 0.25, 0.1, 0.31, 0.02, 0.26); s.bezierCurveTo(-0.08, 0.22, -0.16, 0.31, -0.30, 0.27);
	return new T.ShapeGeometry(s, 28);
}

export class Walker extends T.Group {
	constructor() {
		super();
		const dark = new T.MeshBasicMaterial({ color: 0x010203, side: T.DoubleSide });
		this.body = new T.Group(); this.add(this.body);
		this.u = { t: { value: 0 }, drag: { value: 0 }, lift: { value: 0 }, swing: { value: 0 } };
		const cloth = new T.ShaderMaterial({ uniforms: this.u, side: T.DoubleSide, vertexShader: `uniform float t, drag, lift, swing; varying vec2 q; varying float fold; void main(){ vec3 p = position; q = p.xy; fold = drag * 1.5 + swing * .6; float w = smoothstep(1.25, .24, p.y); w *= w; float back = smoothstep(.25, -.3, p.x);
			p.x -= w * drag * (.10 + .34 * back); p.x += w * (sin(t * 2.1 + p.y * 5.) * .012 + swing * .035 * (1. - back) + sin(t * 7. + p.y * 9. + p.x * 6.) * .022 * abs(drag));
			p.y += w * (lift * (.10 + .30 * back) + drag * drag * .08 * back + sin(t * 6. + p.x * 14.) * .014 * (abs(drag) + abs(lift))); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`, fragmentShader: `uniform float t; varying vec2 q; varying float fold;
			// Ткань: складки расходятся от плеч, тёплый свет фонаря спереди, холодный кант сзади
			void main(){ float down = smoothstep(1.45, .3, q.y), x = q.x + .02, w = mix(.16, .27, down), s = clamp(x / w, -1., 1.); float a = s * (9. + 5. * down) + sin(q.y * 5. + s * 3.) * .7 + fold;
				vec3 n = normalize(vec3(s * .95 + cos(a) * .55 * down, .12, sqrt(max(.05, 1. - s * s)))); vec2 d = vec2(.50, 1.02) - q; float r = dot(d, d); vec3 L = normalize(vec3(d, .28));
				vec3 c = vec3(.0016, .0022, .0034) + vec3(1., .46, .15) * max(dot(n, L), 0.) * .013 / (r + .06) * (.6 + .4 * sin(a)) + vec3(.030, .042, .066) * pow(max(-n.x, 0.), 3.) * smoothstep(.2, 1.2, q.y) + vec3(.012, .016, .024) * max(n.y + .1, 0.) * max(sin(a), 0.) * down;
				float hood = smoothstep(.075, .045, length((q - vec2(.085, 1.62)) * vec2(1., .62))); gl_FragColor = vec4(c * (1. - .92 * hood), 1.); }` });
		this.body.add(new T.Mesh(cloak(), cloth));
		this.legs = [0, 1].map((i) => {
			const hip = new T.Group(), knee = new T.Group(), foot = new T.Group(); hip.position.set(0, HIP, -0.012 - i * 0.004); knee.position.y = -THIGH; foot.position.y = -SHIN;
			hip.add(new T.Mesh(limb(THIGH, 0.085, 0.062), dark), knee); knee.add(new T.Mesh(limb(SHIN, 0.062, 0.042), dark), foot);
			const b = new T.Shape(); b.moveTo(-0.055, 0.05); b.lineTo(0.05, 0.05); b.quadraticCurveTo(0.15, 0.0, 0.16, -0.045); b.lineTo(-0.06, -0.045); foot.add(new T.Mesh(new T.ShapeGeometry(b, 6), dark)); this.body.add(hip); return { hip, knee, foot };
		});
		// Рука и фонарь на петле: фонарь качается как маятник
		this.arm = new T.Group(); this.arm.position.set(0.06, 1.3, 0.002); this.body.add(this.arm);
		const a = new T.Shape(); a.moveTo(-0.07, 0.03); a.quadraticCurveTo(0.12, 0.02, 0.42, -0.24); a.lineTo(0.455, -0.285); a.lineTo(0.42, -0.315); a.quadraticCurveTo(0.2, -0.26, -0.06, -0.2); this.arm.add(new T.Mesh(new T.ShapeGeometry(a, 12), dark));
		this.hang = new T.Group(); this.hang.position.set(0.435, -0.285, 0); this.arm.add(this.hang);
		const box = (w, h, x, y) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), dark); m.position.set(x, y, 0.004); this.hang.add(m); };
		box(0.012, 0.1, 0, -0.05); box(0.07, 0.03, 0, -0.1); box(0.15, 0.022, 0, -0.125); box(0.17, 0.03, 0, -0.375); box(0.012, 0.25, -0.065, -0.25); box(0.012, 0.25, 0.065, -0.25);
		this.flame = new T.Mesh(new T.PlaneGeometry(0.1, 0.2), new T.MeshBasicMaterial({ color: new T.Color(9, 4.4, 1.3) })); this.flame.position.set(0, -0.25, 0.002); this.hang.add(this.flame);
		Object.assign(this, { phase: 0.6, walk: 0, air: 0, drag: 0, lift: 0, side: 1, ang: 0, av: 0, vx: 0, vy: 0, last: null });
	}
	/** x, y: место в мире; air 0..1: насколько человек в прыжке; face: куда идёт на экране. */
	move(t, dt, x, y, z, air) {
		if (!this.last) this.last = { x, y };
		const vx = (x - this.last.x) / dt, vy = (y - this.last.y) / dt, pv = this.vx; this.last.x = x; this.last.y = y;
		this.vx += (vx - this.vx) * soft(9, dt); this.vy += (vy - this.vy) * soft(9, dt);
		const sp = Math.abs(this.vx), going = Math.min(1, sp / 0.55);
		this.walk += (going - this.walk) * soft(7, dt); this.air += (air * going - this.air) * soft(10, dt);
		if (sp > 0.12) this.side += (Math.sign(this.vx) - this.side) * soft(6, dt);
		// Шаг привязан к пройденному пути; при быстрой прокрутке темп ограничен
		this.phase += Math.min((sp / STRIDE) * Math.PI * 2, 11) * dt * (1 - 0.75 * this.air);
		const lean = Math.min(0.2, sp * 0.028) * (1 - this.air * 0.4), w = this.walk, A = mix(0.36, 0.52, Math.min(1, sp / 5));
		let low = 9;
		this.legs.forEach((l, i) => {
			const f = this.phase + i * Math.PI, s = Math.sin(f), c = Math.cos(f);
			const hipW = s * A * w + (i ? -0.05 : 0.05) * (1 - w), kneeW = -(0.10 + 0.95 * Math.max(0, c) ** 1.5) * w - 0.02;
			const hipA = i ? -0.62 : 0.85, kneeA = i ? -0.55 : -1.05, h = mix(hipW, hipA, this.air), k = mix(kneeW, kneeA, this.air);
			l.hip.rotation.z = h; l.knee.rotation.z = k; l.foot.rotation.z = mix(-(h + k) * 0.75 + Math.max(0, -s) * 0.28 * w, -0.35, this.air);
			low = Math.min(low, HIP - Math.cos(h) * THIGH - Math.cos(h + k) * SHIN);
		});
		this.bob = (this.bob ?? 0) + (-low * (1 - this.air) - (this.bob ?? 0)) * soft(22, dt); // опорная стопа всегда на камне
		this.body.position.y = this.bob + 0.045 + Math.sin(t * 1.3) * 0.004 * (1 - w); this.body.rotation.z = -lean;
		const flow = Math.max(-1.6, Math.min(1.6, sp * 0.13)); this.drag += (flow - this.drag) * soft(4.5, dt); this.lift += (Math.max(-0.35, Math.min(1, -this.vy * 0.13)) - this.lift) * soft(5, dt);
		const push = Math.max(-14, Math.min(14, (Math.abs(this.vx) - Math.abs(pv)) / dt)); this.av += (-this.ang * 26 - this.av * 2.4 - push * 0.55 + Math.cos(this.phase * 2) * 1.3 * w) * dt; this.ang += this.av * dt; this.ang = Math.max(-0.7, Math.min(0.7, this.ang));
		this.arm.rotation.z = Math.sin(this.phase) * 0.05 * w + this.air * 0.22; this.hang.rotation.z = this.ang + lean - this.arm.rotation.z;
		this.u.t.value = t; this.u.drag.value = this.drag; this.u.lift.value = this.lift; this.u.swing.value = Math.sin(this.phase) * w;
		this.position.set(x, y, z); const sx = Math.abs(this.side) < 0.12 ? 0.12 * (this.side < 0 ? -1 : 1) : this.side; this.scale.set(0.92 * sx, 0.92, 0.92);
	}
}
