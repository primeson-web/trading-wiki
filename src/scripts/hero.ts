// Первый экран: мраморный циферблат, под которым живёт механизм. Курсор растекается по экрану жидким пятном
// и открывает второй слой. Без курсора (телефон, покой) пятно гуляет само.
import * as THREE from 'three';
import { studio, GROUND } from './models';
import { dial, movement } from './watch';
import { Fluid } from './fluid';
import { initialTier, maxDpr, fpsGuard, reducedMotion } from './quality';

export function initHero(section: HTMLElement, canvas: HTMLCanvasElement) {
	const high = initialTier() === 'high';
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	renderer.setPixelRatio(Math.min(1.5, maxDpr(high ? 'high' : 'low')));
	const outer = new THREE.Scene(), inner = new THREE.Scene();
	studio(renderer, outer, 0.95, 1.5);
	studio(renderer, inner, 1.2, 1.7);
	const cam = new THREE.PerspectiveCamera(26, 1, 1, 80);
	const A = dial(), B = movement();
	outer.add(A.g); inner.add(B.g);

	const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: high ? 4 : 2 });
	const ta = rt(), tb = rt();
	const fluid = new Fluid(renderer, high ? 150 : 96, high ? 14 : 8);
	const mix = new THREE.ShaderMaterial({
		depthTest: false, depthWrite: false,
		uniforms: { a: { value: ta.texture }, b: { value: tb.texture }, m: { value: null }, bg: { value: new THREE.Color(GROUND) }, bg2: { value: new THREE.Color('#12382b') }, line: { value: new THREE.Color('#c9a15c') }, t: { value: 0 }, asp: { value: 1 }, px: { value: new THREE.Vector2() } },
		vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
		fragmentShader: `
			varying vec2 v; uniform sampler2D a, b, m; uniform vec3 bg, bg2, line; uniform float t, asp; uniform vec2 px;
			float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
			float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
			void main(){
				vec2 e = px * 3.;
				float d = texture2D(m, v).x;
				vec2 g = vec2(texture2D(m, v + vec2(e.x, 0.)).x - texture2D(m, v - vec2(e.x, 0.)).x, texture2D(m, v + vec2(0., e.y)).x - texture2D(m, v - vec2(0., e.y)).x);
				float w = max(fwidth(d), .004), k = smoothstep(.34 - w, .34 + w, d);
				// Край работает как линза: оба слоя чуть сдвинуты вдоль наклона жидкости
				float rim = smoothstep(.16, .34, d) * (1. - smoothstep(.34, .6, d));
				vec2 o = v - normalize(g + 1e-5) * rim * .009 * vec2(1. / asp, 1.);
				vec4 A = texture2D(a, o), B = texture2D(b, o);
				// Тонкие горизонтали на фоне
				float f = n(vec2(v.x * asp, v.y) * 1.9 + vec2(t * .016, t * .011)) * .7 + n(vec2(v.x * asp, v.y) * 4.1 - t * .013) * .3;
				float c = f * 9., q = abs(fract(c) - .5) / max(fwidth(c), 1e-4), iso = 1. - smoothstep(.0, 1.1, q);
				vec3 ground = mix(bg, bg2, k) + line * iso * mix(.045, .16, k);
				vec3 col = mix(ground * (1. - A.a) + toneMapping(A.rgb), ground * (1. - B.a) + toneMapping(B.rgb), k);
				float edge = smoothstep(.34 - w * 2.5, .34, d) * (1. - smoothstep(.34, .34 + w * 2.5, d));
				col += line * edge * .5;
				gl_FragColor = vec4(col, 1.);
				#include <colorspace_fragment>
			}`,
	});
	const screen = new THREE.Scene(), flat = new THREE.Camera();
	const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mix);
	quad.frustumCulled = false;
	screen.add(quad);
	renderer.setClearColor(0x000000, 0);

	const center = new THREE.Vector2(0.5, 0.5); // центр часов на экране, 0..1
	let radius = 0.1, span = 0.4;
	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		const s = renderer.getDrawingBufferSize(new THREE.Vector2());
		ta.setSize(s.x, s.y); tb.setSize(s.x, s.y);
		cam.aspect = w / h;
		const wide = cam.aspect > 1.05;
		// Диаметр часов в долях высоты экрана
		const D = wide ? Math.min(0.98, cam.aspect * 0.56) : Math.min(0.5, cam.aspect * 0.86);
		cam.position.z = 11 / (2 * Math.tan(THREE.MathUtils.degToRad(13)) * D);
		center.set(wide ? 0.72 : 0.5, wide ? 0.47 : 0.695);
		cam.setViewOffset(w, h, (0.5 - center.x) * w, (center.y - 0.5) * h, w, h);
		span = D / 2; radius = D * 0.135;
		mix.uniforms.asp.value = cam.aspect; mix.uniforms.px.value.set(1 / w, 1 / h);
		fluid.resize(cam.aspect);
	}
	new ResizeObserver(() => { resize(); if (reducedMotion()) still(); }).observe(canvas);
	resize();

	const cur = new THREE.Vector2(), prev = new THREE.Vector2(), ptr = new THREE.Vector2();
	let idle = 9, tilt = new THREE.Vector2();
	section.addEventListener('pointermove', (e) => {
		const r = canvas.getBoundingClientRect();
		ptr.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
		if (idle > 1.4) prev.copy(ptr);
		idle = 0;
	}, { passive: true });

	const auto = (t: number) => cur.set(center.x + (Math.sin(t * 0.83) * 0.78 * span) / cam.aspect, center.y + Math.sin(t * 1.27 + 0.8) * 0.62 * span);
	let was = false;
	function advance(dt: number, t: number) {
		idle += dt;
		const self = idle > 1.4;
		if (self) auto(t); else cur.copy(ptr);
		if (self !== was) prev.copy(cur);
		was = self;
		// Стоячий курсор держит пятно открытым
		fluid.stroke(prev, cur, dt, radius);
		prev.copy(cur);
		fluid.step(dt);
		tilt.x += ((self ? Math.sin(t * 0.3) * 0.3 : cur.x - center.x) - tilt.x) * Math.min(1, dt * 2);
		tilt.y += ((self ? Math.cos(t * 0.23) * 0.2 : cur.y - center.y) - tilt.y) * Math.min(1, dt * 2);
	}
	function draw(t: number) {
		A.tick(); B.tick(t);
		for (const g of [A.g, B.g]) g.rotation.set(-tilt.y * 0.22, tilt.x * 0.26, 0);
		outer.environmentRotation.y = inner.environmentRotation.y = Math.sin(t * 0.18) * 0.3 + tilt.x * 0.5;
		mix.uniforms.t.value = t;
		mix.uniforms.m.value = fluid.mask;
		renderer.setRenderTarget(ta); renderer.clear(); renderer.render(outer, cam);
		renderer.setRenderTarget(tb); renderer.clear(); renderer.render(inner, cam);
		renderer.setRenderTarget(null); renderer.render(screen, flat);
	}
	function still() { for (let i = 0; i < 50; i++) advance(1 / 30, i / 30); draw(2); }

	if (reducedMotion()) still();
	else {
		let visible = true, last = performance.now(), t = 0;
		new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
		const guard = fpsGuard(() => { renderer.setPixelRatio(Math.min(1, devicePixelRatio)); resize(); });
		(function frame(now = performance.now()) {
			requestAnimationFrame(frame);
			const dt = Math.min((now - last) / 1000, 0.05);
			last = now;
			if (!visible || document.hidden || dt <= 0) return;
			t += dt;
			renderer.toneMappingExposure = 1.05 * THREE.MathUtils.smoothstep(t, 0, 1.6);
			advance(dt, t);
			guard(dt);
			draw(t);
		})();
	}
	canvas.classList.add('is-ready');
}
