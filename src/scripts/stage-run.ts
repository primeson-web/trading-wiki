// Запуск сцены в статье: рисует, пока блок на экране, и ставит подписи к камням.
import * as THREE from 'three';
import Stage from './stage.js';
import { initialTier, reducedMotion, touchy, tuner } from './quality';

type Goal = Record<string, number | number[]>;

export function runStage(kind: string, box: HTMLElement, labels: Record<string, HTMLElement>, goal: () => Goal) {
	const low = initialTier() === 'low', still = reducedMotion(), canvas = document.createElement('canvas');
	const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	gl.autoClear = false;
	gl.outputColorSpace = THREE.LinearSRGBColorSpace;
	const world = new Stage(gl, low, kind);
	let dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.5), t = 0, last = 0, fade = 0, W = 0, H = 0, run = 0, seen = false, ready = false, prev = 0, moved = 0;
	const sharp = dpr, phone = touchy(), tune = tuner((k) => { dpr = sharp * k; }), stir = () => { moved = performance.now(); };
	const ptr = { x: 0.6, y: 0.5, a: new THREE.Vector2(0.6, 0.5), b: new THREE.Vector2(0.6, 0.5), moved: false, auto: true }, user = { x: 0.5, y: 0.5, at: -99 };
	box.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); user.x = (e.clientX - r.left) / r.width; user.y = 1 - (e.clientY - r.top) / r.height; user.at = t; }, { passive: true });

	function step(dt: number) {
		t += dt;
		const cw = canvas.clientWidth, ch = canvas.clientHeight, w = Math.round(cw * dpr), h = Math.round(ch * dpr);
		if (!w || !h) return;
		if (w !== W || h !== H) { W = w; H = h; gl.setSize(w, h, false); world.resize(w, h); }
		const auto = t - user.at > 2.5, [x, y] = auto ? world.auto(t) : [user.x, user.y], k = 1 - Math.exp(-dt * (auto ? 2.2 : 18));
		ptr.a.set(ptr.x, ptr.y); ptr.x += (x - ptr.x) * k; ptr.y += (y - ptr.y) * k; ptr.b.set(ptr.x, ptr.y);
		ptr.auto = auto; ptr.moved = ptr.a.distanceTo(ptr.b) > 1e-5;
		fade = Math.min(1, fade + dt * 0.9);
		const spots = world.view(t, dt, ptr, fade * fade * (3 - 2 * fade), goal());
		for (const [key, [px, py]] of Object.entries(spots) as [string, [number, number]][]) labels[key].style.transform = `translate(${(px * cw).toFixed(1)}px, ${(py * ch).toFixed(1)}px)`;
	}
	if (still) {
		box.prepend(canvas); box.classList.add('live');
		const draw = () => { fade = 1; world.ease(goal(), null); for (let i = 0; i < 6; i++) step(0.05); };
		new ResizeObserver(draw).observe(box);
		world.shared.rock.value.image ? draw() : THREE.DefaultLoadingManager.onLoad = draw;
		return draw;
	}
	function loop(ms: number) {
		run = requestAnimationFrame(loop);
		const raw = (ms - last) / 1000; last = ms;
		// Страницу не трогают и камни встали на место: телефону хватает 30 кадров
		const calm = phone && ms - moved > 2500;
		if (calm && ms - prev < 28) return;
		if (!calm) tune(raw);
		const dt = (ms - prev) / 1000; prev = ms;
		step(Math.min(0.05, Math.max(0.001, dt)));
	}
	const sync = () => { cancelAnimationFrame(run); if (ready && seen && !document.hidden) { last = prev = moved = performance.now(); run = requestAnimationFrame(loop); } };
	new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; sync(); }, { rootMargin: '60px' }).observe(box);
	document.addEventListener('visibilitychange', sync);
	for (const e of ['scroll', 'pointerdown', 'pointermove', 'input']) addEventListener(e, stir, { passive: true });
	// Пока шейдеры собираются в фоне, на месте сцены остаются цифры и подписи
	world.warm().then(() => { box.prepend(canvas); box.classList.add('live'); ready = true; sync(); }).catch(() => box.parentElement?.classList.add('flat'));
	return stir;
}
