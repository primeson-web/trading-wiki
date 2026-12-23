// Первый экран: рой глянцевых свечей и предметов в невесомости. Они тянутся к центру, сталкиваются,
// разлетаются от курсора и от тапа. Физика своя: каждое тело это капсула (отрезок + радиус).
// Свечи декоративные, это не котировки.
import * as THREE from 'three';
import { build, candle, studio, C } from './models';
import { initialTier, maxDpr, fpsGuard, reducedMotion } from './quality';

type Body = { g: THREE.Group; p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3; r: number; h: number; m: number; a: THREE.Vector3 };

export function initHero(section: HTMLElement, canvas: HTMLCanvasElement) {
	const tier = initialTier();
	const high = tier === 'high';
	const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
	renderer.setPixelRatio(maxDpr(tier));
	const scene = new THREE.Scene();
	const key = studio(renderer, scene, high);
	const cam = new THREE.PerspectiveCamera(30, 1, 1, 80);
	cam.position.z = 26;
	const sc = key.shadow.camera;
	sc.left = sc.bottom = -14; sc.right = sc.top = 14; sc.far = 40;

	// Одинаковая раскладка при каждом заходе
	let seed = 11;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const kinds = ['lime', 'coral', 'lime', 'coin', 'coral', 'lime', 'pink', 'die', 'coral', 'white', 'lime', 'smile', 'coral', 'stop', 'lime', 'coral'];
	const small = canvas.clientWidth < 768;
	const N = small ? 17 : high ? 34 : 24;
	const bodies: Body[] = [];
	for (let i = 0; i < N; i++) {
		const kind = i < kinds.length ? kinds[i] : ['lime', 'coral', 'lime', 'coral', 'white', 'pink'][i % 6];
		const isCandle = kind in C;
		const s = (isCandle ? 0.72 + rnd() * 0.6 : 0.95 + rnd() * 0.25) * (small ? 0.72 : 1);
		const g = isCandle ? candle(C[kind as keyof typeof C]) : build(kind);
		g.scale.setScalar(s);
		g.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
		scene.add(g);
		const ang = rnd() * Math.PI * 2;
		bodies.push({
			g, r: (isCandle ? 0.62 : 1.12) * s, h: isCandle ? 0.9 * s : 0, m: s * s * s, a: new THREE.Vector3(),
			p: new THREE.Vector3(Math.cos(ang) * 16, Math.sin(ang) * 12, (rnd() - 0.5) * 6),
			v: new THREE.Vector3(), w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(3),
		});
	}

	const home = new THREE.Vector3();
	const spread = new THREE.Vector2(1, 1);
	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		cam.aspect = w / h;
		cam.position.z = 26 * (cam.aspect > 1 ? THREE.MathUtils.clamp(1.65 / cam.aspect, 1, 1.5) : cam.aspect > 0.6 ? 1.45 : 1);
		cam.updateProjectionMatrix();
		const hh = Math.tan(THREE.MathUtils.degToRad(15)) * cam.position.z;
		// Широкий экран: рой справа снизу. Телефон: между заголовком и текстом.
		if (cam.aspect > 1) { home.set(hh * cam.aspect * (cam.aspect < 1.45 ? 0.52 : 0.44), -hh * 0.4, 0); spread.set(0.36, 0.85); }
		else { home.set(0, hh * 0.04, 0); spread.set(1, 1); }
	}
	new ResizeObserver(resize).observe(canvas);
	resize();

	// Указатель в плоскости z = 0
	const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ndc = new THREE.Vector2();
	const cur = new THREE.Vector3(99, 99, 0), prev = cur.clone(), curV = new THREE.Vector3();
	const locate = (e: PointerEvent) => {
		const b = canvas.getBoundingClientRect();
		ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
		ray.setFromCamera(ndc, cam);
		ray.ray.intersectPlane(plane, cur);
	};
	section.addEventListener('pointermove', (e) => { const far = cur.x > 90; locate(e); if (far) prev.copy(cur); }, { passive: true });
	section.addEventListener('pointerleave', () => { cur.set(99, 99, 0); prev.copy(cur); });
	const d = new THREE.Vector3();
	section.addEventListener('pointerdown', (e) => {
		if ((e.target as HTMLElement).closest('a, button')) return;
		locate(e); prev.copy(cur);
		for (const b of bodies) {
			d.copy(b.p).sub(cur);
			const l = Math.max(d.length(), 0.6);
			b.v.addScaledVector(d.normalize(), Math.min(34, 90 / l));
			b.w.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(14);
		}
	});
	let lastY = scrollY;
	addEventListener('scroll', () => {
		const dy = THREE.MathUtils.clamp(scrollY - lastY, -120, 120);
		lastY = scrollY;
		for (const b of bodies) { b.v.y += dy * 0.035; b.w.x += dy * 0.01; }
	}, { passive: true });

	const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), n = new THREE.Vector3(), ca = new THREE.Vector3(), cb = new THREE.Vector3(), rel = new THREE.Vector3(), q = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
	/** Ближайшие точки осей двух капсул. */
	function closest(A: Body, B: Body) {
		rel.copy(A.p).sub(B.p);
		const b = A.a.dot(B.a), c = A.a.dot(rel), f = B.a.dot(rel), den = 1 - b * b;
		let s = den > 1e-4 ? THREE.MathUtils.clamp((b * f - c) / den, -A.h, A.h) : 0;
		const t = THREE.MathUtils.clamp(b * s + f, -B.h, B.h);
		s = THREE.MathUtils.clamp(b * t - c, -A.h, A.h);
		ca.copy(A.a).multiplyScalar(s); cb.copy(B.a).multiplyScalar(t); // плечи относительно центров
	}
	function step(dt: number) {
		curV.copy(cur).sub(prev).divideScalar(dt).clampLength(0, 40);
		prev.copy(cur);
		const damp = Math.exp(-dt * 1.5), wd = Math.exp(-dt * 0.9);
		for (const b of bodies) {
			b.v.x += (home.x - b.p.x) * 5 * spread.x * dt;
			b.v.y += (home.y - b.p.y) * 5 * spread.y * dt;
			b.v.z += -b.p.z * 9 * dt;
			b.v.multiplyScalar(damp); b.w.multiplyScalar(wd);
			b.p.addScaledVector(b.v, dt);
			// Монеты, кубик и смайл поворачиваются лицом к зрителю
			if (!b.h) b.w.addScaledVector(n.set(0, 0, 1).applyQuaternion(b.g.quaternion).cross(Z), 7 * dt);
			const w = b.w.length();
			if (w > 1e-4) b.g.quaternion.premultiply(q.setFromAxisAngle(n.copy(b.w).divideScalar(w), w * dt));
			b.a.copy(UP).applyQuaternion(b.g.quaternion);
			// Курсор: невидимый шар
			if (cur.x < 90) {
				const s = THREE.MathUtils.clamp(rel.copy(cur).sub(b.p).dot(b.a), -b.h, b.h);
				ca.copy(b.a).multiplyScalar(s);
				n.copy(b.p).add(ca).sub(cur);
				const l = n.length() || 1, over = b.r + 1.1 - l;
				if (over > 0) {
					n.divideScalar(l);
					b.p.addScaledVector(n, over * 0.35);
					rel.copy(n).multiplyScalar(over * 9).addScaledVector(curV, 0.12);
					b.v.add(rel); b.w.add(ca.cross(rel).multiplyScalar(0.6));
				}
			}
		}
		for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
			const A = bodies[i], B = bodies[j], R = A.r + B.r;
			if (A.p.distanceToSquared(B.p) > (R + A.h + B.h) ** 2) continue;
			closest(A, B);
			n.copy(A.p).add(ca).sub(B.p).sub(cb);
			const l = n.length() || 1e-3;
			if (l >= R) continue;
			n.divideScalar(l);
			const mt = A.m + B.m, push = (R - l) * 0.5;
			A.p.addScaledVector(n, (push * B.m) / mt); B.p.addScaledVector(n, (-push * A.m) / mt);
			va.copy(A.w).cross(ca).add(A.v); vb.copy(B.w).cross(cb).add(B.v);
			const vn = va.sub(vb).dot(n);
			if (vn > 0) continue;
			const J = -1.35 * vn;
			A.v.addScaledVector(n, (J * B.m) / mt); B.v.addScaledVector(n, (-J * A.m) / mt);
			A.w.add(ca.cross(n).multiplyScalar(J * 0.35)); B.w.sub(cb.cross(n).multiplyScalar(J * 0.35));
		}
		for (const b of bodies) { b.w.clampLength(0, 9); b.v.clampLength(0, 45); b.g.position.copy(b.p); }
	}

	const draw = () => renderer.render(scene, cam);
	if (reducedMotion()) {
		for (let i = 0; i < 260; i++) step(1 / 60);
		new ResizeObserver(draw).observe(canvas);
		draw();
	} else {
		let visible = true, last = performance.now(), acc = 0;
		new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
		const guard = fpsGuard(() => { renderer.setPixelRatio(1); key.castShadow = false; resize(); });
		(function frame(now = performance.now()) {
			requestAnimationFrame(frame);
			const dt = Math.min((now - last) / 1000, 0.1);
			last = now;
			if (!visible || document.hidden) return;
			acc += dt;
			while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
			guard(dt);
			draw();
		})();
	}
	canvas.classList.add('is-ready');
}
