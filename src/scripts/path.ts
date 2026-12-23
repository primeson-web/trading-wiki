// «Путь»: лестница из пяти площадок, камера поднимается по ней вместе со скроллом.
// Цветная только фаза, на которой проект сейчас. Будущие стоят белым гипсом: они ещё не построены.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { build, studio, C } from './models';
import { initialTier, maxDpr, fpsGuard, reducedMotion } from './quality';

const OBJ = ['bricks', 'bubble', 'magnifier', 'crate', 'trophy'];

export function initPath(section: HTMLElement, canvas: HTMLCanvasElement, labels: HTMLElement[], current: number) {
	const head = section.querySelector<HTMLElement>('.path-head')!;
	const tier = initialTier();
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
	renderer.setPixelRatio(maxDpr(tier));
	const scene = new THREE.Scene();
	const key = studio(renderer, scene, true);
	const bg = new THREE.Color(C.pink);
	scene.background = bg;
	scene.fog = new THREE.Fog(bg, 16, 44);
	const cam = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
	const sc = key.shadow.camera;
	sc.left = sc.bottom = -11; sc.right = sc.top = 11; sc.far = 50;
	scene.add(key.target);

	const plaster = new THREE.MeshStandardMaterial({ color: '#fff3fc', roughness: 0.75 });
	const cobalt = new THREE.MeshPhysicalMaterial({ color: C.cobalt, roughness: 0.3, clearcoat: 0.8 });
	const P = labels.length;
	const spot = Array.from({ length: P }, (_, i) => new THREE.Vector3(i % 2 ? 2.7 : -2.7, i * 2.5, -i * 5.2));
	const slab = new RoundedBoxGeometry(4.6, 1, 4.6, 5, 0.32);
	const objs: THREE.Group[] = [];
	const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p: THREE.Vector3) => {
		const x = new THREE.Mesh(g, m);
		x.position.copy(p); x.castShadow = x.receiveShadow = true;
		scene.add(x);
		return x;
	};
	spot.forEach((s, i) => {
		mesh(slab, i <= current ? cobalt : plaster, s);
		const o = build(OBJ[i]);
		if (i > current) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = plaster; });
		o.position.copy(s).y += 1.95;
		o.scale.setScalar(1.15);
		scene.add(o);
		objs.push(o);
	});
	// Ступеньки между площадками
	const stepGeo = new RoundedBoxGeometry(1.5, 0.45, 1, 4, 0.18);
	for (let i = 0; i < P - 1; i++) for (let k = 1; k <= 3; k++) {
		const p = spot[i].clone().lerp(spot[i + 1], 0.27 + k * 0.115);
		p.y += 0.1;
		mesh(stepGeo, plaster, p);
	}
	// Герой пути прыгает на текущей фазе
	const hero = build('smile');
	hero.scale.setScalar(0.5);
	const heroAt = spot[current].clone().add(new THREE.Vector3(1.55, 0.5 + 0.575, 1.45));
	scene.add(hero);

	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		cam.aspect = w / h;
		cam.fov = w / h < 1 ? 56 : 38;
		cam.updateProjectionMatrix();
	}
	new ResizeObserver(resize).observe(canvas);
	resize();

	const progress = () => {
		const r = section.getBoundingClientRect();
		return THREE.MathUtils.clamp(-r.top / Math.max(r.height - innerHeight, 1), 0, 1);
	};
	const at = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3();
	let focus = 0;
	function place(u: number, k: number) {
		// На каждой фазе задержка, между ними плавный переезд
		const x = u * (P - 1), i = Math.min(Math.floor(x), P - 2);
		focus = i + THREE.MathUtils.smoothstep(x - i, 0.25, 0.75);
		at.lerpVectors(spot[i], spot[i + 1], focus - i);
		const wide = cam.aspect > 1;
		want.set(at.x * 0.35 + (wide ? -1.5 : 0), at.y + 5.4, at.z + (wide ? 14.5 : 16));
		at.x = wide ? at.x * 0.55 : at.x * 0.8;
		at.y += wide ? 1.7 : 1.1;
		cam.position.lerp(want, k); look.lerp(at, k);
		cam.lookAt(look);
		key.target.position.copy(look);
		key.position.copy(look).add(tmp.set(-7, 13, 9));
	}
	function pose(t: number) {
		objs.forEach((o, i) => { o.rotation.set(0.06, -0.4 + Math.sin(t * 0.8 + i) * 0.35, 0); });
		const j = Math.abs(Math.sin(t * 2.6)), sq = 1 - Math.max(0, 0.25 - j) * 0.9;
		hero.position.copy(heroAt); hero.position.y += j * 1.1 - (1 - sq) * 0.5;
		hero.scale.set(0.5 / Math.sqrt(sq), 0.5 * sq, 0.5 / Math.sqrt(sq));
		hero.rotation.y = -0.2 + Math.sin(t * 1.3) * 0.3;
	}
	function overlay() {
		const w = canvas.clientWidth, h = canvas.clientHeight, wide = w > 760;
		head.style.opacity = String(THREE.MathUtils.clamp(1 - focus * 4, 0, 1));
		labels.forEach((el, i) => {
			const o = THREE.MathUtils.clamp((1 - Math.abs(i - focus) / 0.45) * 1.8, 0, 1);
			el.style.opacity = String(o);
			el.style.visibility = o ? 'visible' : 'hidden';
			// Подпись сбоку от площадки: с той стороны, где больше места
			tmp.copy(spot[i]).project(cam);
			const x = (tmp.x + 1) / 2 * w, lw = el.offsetWidth;
			const px = wide ? (i % 2 ? Math.max(24, x - lw - w * 0.17) : Math.min(w - lw - 24, x + w * 0.17)) : (w - lw) / 2;
			const py = wide ? h * 0.42 : h - el.offsetHeight - 20;
			el.style.transform = `translate(${px}px, ${py + (1 - o) * 30}px)`;
		});
	}

	place(progress(), 1); pose(0.6);
	if (reducedMotion()) {
		const render = () => { place(progress(), 1); renderer.render(scene, cam); overlay(); };
		addEventListener('scroll', render, { passive: true });
		new ResizeObserver(render).observe(canvas);
		render();
		return;
	}
	let visible = false, last = performance.now(), t = 0;
	new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(section);
	const guard = fpsGuard(() => { renderer.setPixelRatio(1); key.castShadow = false; resize(); });
	(function frame(now = performance.now()) {
		requestAnimationFrame(frame);
		const dt = Math.min((now - last) / 1000, 0.1);
		last = now;
		if (!visible || document.hidden) return;
		t += dt;
		place(progress(), 1 - Math.exp(-dt * 6));
		pose(t);
		guard(dt);
		renderer.render(scene, cam);
		overlay();
	})();
}
