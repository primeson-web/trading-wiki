// Первый экран: холст стоит на месте, прокрутка раздела ведёт человека по свечам (сцена в world.js).
import * as THREE from 'three';
import World from './world.js';
import { initialTier, reducedMotion } from './quality';

export function initJourney(section: HTMLElement, canvas: HTMLCanvasElement) {
	const low = initialTier() === 'low', still = reducedMotion();
	const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	gl.autoClear = false;
	gl.outputColorSpace = THREE.LinearSRGBColorSpace; // тон и гамму считает последний проход
	const world = new World(gl, low);
	let dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.5), t = 0, last = 0, fade = 0, W = 0, H = 0, run = 0, seen = true;

	const ptr = { x: 0.6, y: 0.45, a: new THREE.Vector2(0.6, 0.45), b: new THREE.Vector2(0.6, 0.45), moved: false, auto: true }, user = { x: 0.5, y: 0.5, at: -99 };
	const read = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); user.x = (e.clientX - r.left) / r.width; user.y = 1 - (e.clientY - r.top) / r.height; user.at = t; };
	addEventListener('pointermove', read, { passive: true });
	addEventListener('pointerdown', read, { passive: true });
	// Высота холста не меняется, когда на телефоне прячется панель браузера, поэтому путь не дёргается
	const way = () => { const r = section.getBoundingClientRect(); return THREE.MathUtils.clamp(-r.top / Math.max(1, r.height - canvas.clientHeight), 0, 1); };

	function step(dt: number) {
		t += dt;
		const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
		if (!w || !h) return;
		if (w !== W || h !== H) { W = w; H = h; gl.setSize(w, h, false); world.resize(w, h); }
		const auto = t - user.at > 2.5, [x, y] = auto ? world.auto(t) : [user.x, user.y], k = 1 - Math.exp(-dt * (auto ? 2.2 : 18));
		ptr.a.set(ptr.x, ptr.y); ptr.x += (x - ptr.x) * k; ptr.y += (y - ptr.y) * k; ptr.b.set(ptr.x, ptr.y);
		ptr.auto = auto; ptr.moved = ptr.a.distanceTo(ptr.b) > 1e-5;
		fade = Math.min(1, fade + dt * 0.7);
		world.frame(t, dt, ptr, fade * fade * (3 - 2 * fade), way());
	}
	if (still) {
		let id = 0;
		const draw = () => { fade = 1; user.at = -99; world.jump(way()); for (let i = 0; i < 12; i++) step(0.05); };
		const later = () => { clearTimeout(id); id = window.setTimeout(draw, 120); };
		draw(); addEventListener('scroll', later, { passive: true }); addEventListener('resize', later);
		return;
	}
	let pace = 1 / 60, tries = 0, before = 0, slow = 0, n = 0;
	function loop(ms: number) {
		run = requestAnimationFrame(loop);
		const raw = (ms - last) / 1000; last = ms;
		if (raw < 0.5) pace += (Math.min(0.05, raw) - pace) * 0.2; // одиночный медленный кадр не даёт рывка
		// Медленно: рисуем мельче, но не больше трёх раз и только пока это помогает
		if (raw < 0.5 && t > 2 && tries < 3) {
			slow += raw;
			if (++n === 60) { const avg = slow / n; if (avg > 0.022) { if (before && avg > before * 0.92) tries = 3; else { before = avg; tries++; dpr *= 0.8; } } slow = n = 0; }
		}
		step(Math.max(0.001, pace));
	}
	const sync = () => { cancelAnimationFrame(run); if (seen && !document.hidden) { last = performance.now(); run = requestAnimationFrame(loop); } };
	new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(section);
	document.addEventListener('visibilitychange', sync);
}
