// Две сцены на одном холсте: путь по свечам на первом экране и «Где я сейчас» ниже (обе в world.js).
// Холст переезжает в тот раздел, который сейчас на экране: видеокарта держит один контекст.
import * as THREE from 'three';
import World, { phaseGap } from './world.js';
import { initialTier, reducedMotion, touchy, tuner } from './quality';

type Cols = [number, number, number];
type Stage = { el: HTMLElement; box: HTMLElement; world?: InstanceType<typeof World>; now: number; seen: boolean; ready?: boolean };

export function initJourney(section: HTMLElement, canvas: HTMLCanvasElement, path?: HTMLElement | null) {
	const low = initialTier() === 'low', still = reducedMotion();
	const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	gl.autoClear = false;
	gl.outputColorSpace = THREE.LinearSRGBColorSpace; // тон и гамму считает последний проход
	const stage = (el: HTMLElement, now: number): Stage => ({ el, box: el.querySelector<HTMLElement>('.scene')!, now, seen: false });
	const stages = [stage(section, -1), ...(path ? [stage(path, Number(path.dataset.now))] : [])];
	let cur = stages[0];
	cur.world = new World(gl, low);
	let dpr = Math.min(devicePixelRatio || 1, low ? 1.25 : 1.5), t = 0, last = 0, fade = 0, W = 0, H = 0, run = 0;
	const sharp = dpr, phone = touchy();

	const ptr = { x: 0.6, y: 0.45, a: new THREE.Vector2(0.6, 0.45), b: new THREE.Vector2(0.6, 0.45), moved: false, auto: true }, user = { x: 0.5, y: 0.5, at: -99 };
	const read = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); user.x = (e.clientX - r.left) / r.width; user.y = 1 - (e.clientY - r.top) / r.height; user.at = t; };
	addEventListener('pointermove', read, { passive: true });
	addEventListener('pointerdown', read, { passive: true });
	// Высота холста не меняется, когда на телефоне прячется панель браузера, поэтому путь не дёргается
	const way = () => {
		const r = cur.el.getBoundingClientRect(), v = canvas.clientHeight;
		if (cur.now < 0) return THREE.MathUtils.clamp(-r.top / Math.max(1, r.height - v), 0, 1);
		// На телефоне сцена не прилипает: отъезд идёт, пока она поднимается по экрану
		const pinned = getComputedStyle(cur.box).position === 'sticky', b = cur.box.getBoundingClientRect();
		return THREE.MathUtils.clamp(pinned ? (-r.top + v * 0.25) / Math.max(1, (r.height - v) * 0.8 + v * 0.25) : (innerHeight * 0.55 - b.top) / (innerHeight * 0.5), 0, 1);
	};
	/** Куда поставить свечи, чтобы они стояли ровно над подписями: первая, шаг, высота ног человека */
	const cols = (): Cols | null => {
		if (cur.now < 0) return null;
		const c = canvas.getBoundingClientRect(), wide = innerWidth > 1000;
		if (!wide) return [0.12, 0.19, 0.7];
		const m = [...cur.el.querySelectorAll('.phases i')].map((i) => i.getBoundingClientRect()), x = m.map((r) => (r.left + r.width / 2 - c.left) / c.width), step = x[1] - x[0];
		// Низ первой свечи должен остаться над подписью
		const feet = (m[0].top - c.top - 3.7 * (step * c.width) / phaseGap()) / c.height;
		return [x[0], step, THREE.MathUtils.clamp(feet, 0.38, 0.52)];
	};
	const take = (s: Stage) => {
		if (s === cur) return;
		cur.world?.rest(); cur = s; s.box.append(canvas); W = H = 0; fade = 0; if (!s.world) { s.world = new World(gl, low, s.now); prepare(s); }
	};

	/** Шейдеры собираются в фоне, сцена проявляется, когда они готовы */
	function prepare(s: Stage) { if (still) s.ready = true; else s.world!.warm().catch(() => {}).then(() => { s.ready = true; }); }
	prepare(cur);

	function step(dt: number) {
		t += dt;
		const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
		if (!w || !h) return;
		const world = cur.world!;
		if (w !== W || h !== H) { W = w; H = h; gl.setSize(w, h, false); world.resize(w, h); }
		const auto = t - user.at > 2.5, [x, y] = auto ? world.auto(t) : [user.x, user.y], k = 1 - Math.exp(-dt * (auto ? 2.2 : 18));
		ptr.a.set(ptr.x, ptr.y); ptr.x += (x - ptr.x) * k; ptr.y += (y - ptr.y) * k; ptr.b.set(ptr.x, ptr.y);
		ptr.auto = auto; ptr.moved = ptr.a.distanceTo(ptr.b) > 1e-5;
		fade = Math.min(1, fade + dt * 0.7);
		world.frame(t, dt, ptr, fade * fade * (3 - 2 * fade), way(), cols());
		if (cur.now >= 0) cur.el.classList.toggle('shown', way() > 0.35);
	}
	if (still) {
		let id = 0;
		const draw = () => { fade = 1; user.at = -99; cur.world!.jump(way()); for (let i = 0; i < 12; i++) step(0.05); };
		const later = () => { clearTimeout(id); id = window.setTimeout(draw, 120); };
		draw(); const see = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { take(stages.find((s) => s.el === e.target)!); later(); } }); stages.forEach((s) => see.observe(s.el)); addEventListener('scroll', later, { passive: true }); addEventListener('resize', later);
		return;
	}
	let pace = 1 / 60, prev = 0, moved = performance.now();
	const tune = tuner((k) => { dpr = sharp * k; }), stir = () => { moved = performance.now(); };
	for (const e of ['scroll', 'pointerdown', 'pointermove']) addEventListener(e, stir, { passive: true });
	function loop(ms: number) {
		run = requestAnimationFrame(loop);
		if (!cur.ready) { last = prev = moved = ms; return; }
		const raw = (ms - last) / 1000; last = ms;
		// Страницу не трогают: телефону хватает 30 кадров, туман и пепел движутся медленно
		const calm = phone && ms - moved > 2500;
		if (calm && ms - prev < 28) return;
		if (!calm) tune(raw);
		const dt = (ms - prev) / 1000; prev = ms;
		if (dt < 0.5) pace += (Math.min(0.05, dt) - pace) * 0.2; // одиночный медленный кадр не даёт рывка
		step(Math.max(0.001, pace));
	}
	const sync = () => { cancelAnimationFrame(run); if (stages.some((s) => s.seen) && !document.hidden) { last = prev = performance.now(); run = requestAnimationFrame(loop); } };
	const io = new IntersectionObserver((es) => { for (const e of es) { const s = stages.find((x) => x.el === e.target)!; s.seen = e.isIntersecting; if (s.seen) take(s); } sync(); }, { rootMargin: '120px' });
	stages.forEach((s) => io.observe(s.el));
	document.addEventListener('visibilitychange', sync);
}
