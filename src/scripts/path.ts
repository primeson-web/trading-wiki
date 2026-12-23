// «Путь»: пять стел, каждая выше прошлой, как свечи растущего графика. Камера идёт вдоль них вместе со скроллом.
// Из латуни только фаза, на которой проект сейчас. Будущие стоят тёмным стеклом с тонким контуром: их ещё нет.
import * as THREE from 'three';
import { box, mat, studio, GROUND } from './models';
import { initialTier, maxDpr, fpsGuard, reducedMotion } from './quality';

/** Отражение: копия сцены вверх ногами под полупрозрачным полом. */
function mirror(scene: THREE.Scene, group: THREE.Object3D, opacity = 0.86) {
	const copy = group.clone();
	copy.scale.y = -1;
	scene.add(group, copy);
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshBasicMaterial({ color: GROUND, transparent: true, opacity, toneMapped: false }));
	floor.rotation.x = -Math.PI / 2;
	scene.add(floor);
	return copy;
}

export function initPath(section: HTMLElement, canvas: HTMLCanvasElement, labels: HTMLElement[], current: number) {
	const head = section.querySelector<HTMLElement>('.path-head')!;
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
	renderer.setPixelRatio(maxDpr(initialTier()));
	const scene = new THREE.Scene();
	const bg = new THREE.Color(GROUND);
	scene.background = bg;
	scene.fog = new THREE.Fog(bg, 14, 50);
	studio(renderer, scene, 1.1);
	const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 120);

	const P = labels.length, GAP = 7.4;
	const height = (i: number) => 2.2 + i * 1.15;
	const glass = new THREE.MeshPhysicalMaterial({ color: '#16382b', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.2, clearcoat: 1, depthWrite: false });
	const edge = new THREE.LineBasicMaterial({ color: '#c9a66b', transparent: true, opacity: 0.7 });
	const row = new THREE.Group();
	for (let i = 0; i < P; i++) {
		const h = height(i), x = i * GAP;
		const s = new THREE.Mesh(box(1.7, h, 1.7, 0.05), i < current ? mat('satin') : i === current ? mat('gold') : glass);
		s.position.set(x, h / 2 + 0.3, 0);
		s.rotation.y = 0.5;
		row.add(s);
		const base = new THREE.Mesh(box(2.5, 0.28, 2.5, 0.03), mat('stone'));
		base.position.set(x, 0.14, 0); base.rotation.y = 0.5;
		row.add(base);
		if (i > current) {
			const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.7, h, 1.7)), edge);
			e.position.copy(s.position); e.rotation.y = 0.5;
			row.add(e);
		}
		if (i < P - 1) {
			const rail = new THREE.Mesh(box(GAP - 3.1, 0.03, 0.03, 0.01), mat(i < current ? 'gold' : 'satin'));
			rail.position.set(x + GAP / 2, 0.12, 0);
			row.add(rail);
		}
	}
	mirror(scene, row, 0.82);

	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		cam.aspect = w / h;
		cam.updateProjectionMatrix();
	}
	new ResizeObserver(resize).observe(canvas);
	resize();

	const progress = () => {
		const r = section.getBoundingClientRect();
		return THREE.MathUtils.clamp(-r.top / Math.max(r.height - innerHeight, 1), 0, 1);
	};
	let focus = 0;
	const tmp = new THREE.Vector3();
	function place(u: number, k: number, t: number) {
		const x = u * (P - 1), i = Math.min(Math.floor(x), P - 2);
		const want = i + THREE.MathUtils.smoothstep(x - i, 0.2, 0.8);
		focus += (want - focus) * k;
		const wide = cam.aspect > 1, h = height(0) + focus * 1.15;
		const X = focus * GAP + (wide ? 1.7 : 0);
		cam.position.set(X - 2.6 + Math.sin(t * 0.12) * 0.3, 2.1 + focus * 0.35, wide ? 13.5 + focus * 1.1 : 17 + focus * 2);
		cam.lookAt(X, wide ? h * 0.52 : h * 0.3 - 0.6, 0);
		scene.environmentRotation.y = Math.sin(t * 0.2) * 0.6 + focus * 0.25;
	}
	function overlay() {
		const w = canvas.clientWidth, h = canvas.clientHeight, wide = w > 760;
		head.style.opacity = String(THREE.MathUtils.clamp(1 - focus * 3, 0, 1));
		labels.forEach((el, i) => {
			const o = THREE.MathUtils.clamp((1 - Math.abs(i - focus) / 0.42) * 1.8, 0, 1);
			el.style.opacity = String(o);
			el.style.visibility = o ? 'visible' : 'hidden';
			tmp.set(i * GAP, height(i) * 0.6, 0).project(cam);
			const x = ((tmp.x + 1) / 2) * w;
			el.style.transform = wide ? `translate(${Math.min(w - el.offsetWidth - 24, x + h * 0.2)}px, ${h * 0.34}px)` : `translate(16px, ${h - el.offsetHeight - 24}px)`;
		});
	}

	if (reducedMotion()) {
		const render = () => { place(progress(), 1, 0); renderer.render(scene, cam); overlay(); };
		addEventListener('scroll', render, { passive: true });
		new ResizeObserver(render).observe(canvas);
		render();
		return;
	}
	let visible = false, last = performance.now(), t = 0;
	new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(section);
	const guard = fpsGuard(() => renderer.setPixelRatio(1));
	(function frame(now = performance.now()) {
		requestAnimationFrame(frame);
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;
		if (!visible || document.hidden) return;
		t += dt;
		place(progress(), 1 - Math.exp(-dt * 4), t);
		guard(dt);
		renderer.render(scene, cam);
		overlay();
	})();
}
