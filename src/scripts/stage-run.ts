// Запуск сцены в статье: рисует, пока блок на экране, и ставит подписи к камням.
import * as THREE from 'three';
import Stage from './stage.js';
import { initialTier, reducedMotion } from './quality';

type Goal = Record<string, number | number[]>;

export function runStage(kind: string, box: HTMLElement, labels: Record<string, HTMLElement>, goal: () => Goal) {
	const low = initialTier() === 'low', still = reducedMotion(), canvas = document.createElement('canvas');
	const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	gl.autoClear = false;
	gl.outputColorSpace = THREE.LinearSRGBColorSpace;
	const world = new Stage(gl, low, kind);
	box.prepend(canvas);
	let dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.5), t = 0, last = 0, fade = 0, W = 0, H = 0, run = 0, seen = false, slow = 0, n = 0, cuts = 0;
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
	box.classList.add('live');
	if (still) {
		const draw = () => { fade = 1; world.ease(goal(), null); for (let i = 0; i < 6; i++) step(0.05); };
		new ResizeObserver(draw).observe(box);
		world.shared.rock.value.image ? draw() : THREE.DefaultLoadingManager.onLoad = draw;
		return draw;
	}
	function loop(ms: number) {
		run = requestAnimationFrame(loop);
		const raw = (ms - last) / 1000; last = ms;
		// Медленно: рисуем мельче, но не больше трёх раз
		if (raw < 0.5 && t > 1.5 && cuts < 3) { slow += raw; if (++n === 60) { if (slow / n > 0.022) { dpr *= 0.8; cuts++; } slow = n = 0; } }
		step(Math.min(0.05, Math.max(0.001, raw)));
	}
	const sync = () => { cancelAnimationFrame(run); if (seen && !document.hidden) { last = performance.now(); run = requestAnimationFrame(loop); } };
	new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; sync(); }, { rootMargin: '60px' }).observe(box);
	document.addEventListener('visibilitychange', sync);
	return () => {};
}
