// Вторая сцена: «Путь». Светящаяся дорога поднимается вверх через пять фаз проекта.
// Пройденная часть яркая, будущая пунктирная. Камера едет по дороге вместе со скроллом.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initialTier, maxDpr, fpsGuard } from './quality';

export function initPath(section: HTMLElement, canvas: HTMLCanvasElement, labels: HTMLElement[], current: number) {
	const small = window.matchMedia('(max-width: 768px)').matches;
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	const head = section.querySelector<HTMLElement>('.path-head')!;
	const tier = initialTier();
	let useBloom = true; // дорога без свечения выглядит плоско; на слабых устройствах выключит fpsGuard
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 'high' });
	renderer.setPixelRatio(maxDpr(tier));
	const guard = fpsGuard(() => { useBloom = false; renderer.setPixelRatio(1); });
	renderer.toneMapping = THREE.ACESFilmicToneMapping;

	const scene = new THREE.Scene();
	const bg = new THREE.Color('#05070b');
	scene.background = bg;
	scene.fog = new THREE.Fog(bg, 10, 46);
	const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);

	// Дорога: спираль, которая поднимается вверх и уходит вдаль.
	const pts: THREE.Vector3[] = [];
	const TURNS = 1.6;
	for (let i = 0; i <= 60; i++) {
		const u = i / 60;
		const a = u * Math.PI * 2 * TURNS;
		const r = 7 - u * 2;
		pts.push(new THREE.Vector3(Math.sin(a) * r, u * 16 - 2, -Math.cos(a) * r - u * 10));
	}
	const curve = new THREE.CatmullRomCurve3(pts);

	// Позиции фаз на кривой
	const STOPS = [0.04, 0.26, 0.48, 0.7, 0.93];
	const PHASES = STOPS.length;

	const done = STOPS[current];
	const roadDone = new THREE.Mesh(
		new THREE.TubeGeometry(curve, 200, 0.08, 10, false),
		new THREE.MeshBasicMaterial({ color: 0x5fc9e0 }),
	);
	// Пройденную часть «рисуем» через drawRange.
	const segs = 200 * 10 * 6;
	roadDone.geometry.setDrawRange(0, Math.floor(segs * done));
	scene.add(roadDone);

	// Будущая часть: пунктир из маленьких сегментов
	const dashGeo = new THREE.BufferGeometry().setFromPoints(curve.getSpacedPoints(400));
	const dashes = new THREE.Line(
		dashGeo,
		new THREE.LineDashedMaterial({ color: 0x4a6fa8, dashSize: 0.25, gapSize: 0.25, transparent: true, opacity: 0.8 }),
	);
	dashes.computeLineDistances();
	scene.add(dashes);

	// Узлы фаз
	const nodes: THREE.Mesh[] = [];
	const rings: THREE.Mesh[] = [];
	for (let i = 0; i < PHASES; i++) {
		const isNow = i === current;
		const reached = i <= current;
		const node = new THREE.Mesh(
			new THREE.OctahedronGeometry(isNow ? 0.4 : 0.34, 0),
			new THREE.MeshBasicMaterial({ color: reached ? (isNow ? 0xc99a3a : 0x19d38f) : 0x3a5480, wireframe: !reached }),
		);
		node.position.copy(curve.getPointAt(STOPS[i]));
		scene.add(node);
		nodes.push(node);
		const ring = new THREE.Mesh(
			new THREE.TorusGeometry(isNow ? 0.85 : 0.7, 0.015, 8, 64),
			new THREE.MeshBasicMaterial({ color: isNow ? 0xffc14d : reached ? 0x19d38f : 0x2f4566, transparent: true, opacity: isNow ? 1 : 0.6 }),
		);
		ring.position.copy(node.position);
		scene.add(ring);
		rings.push(ring);
	}

	// Звёзды-частицы
	const P = small ? 400 : 1200;
	const sp = new Float32Array(P * 3);
	for (let i = 0; i < P; i++) {
		sp[i * 3] = (Math.random() - 0.5) * 70;
		sp[i * 3 + 1] = Math.random() * 40 - 10;
		sp[i * 3 + 2] = -Math.random() * 60 + 10;
	}
	const sg = new THREE.BufferGeometry();
	sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
	const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0x9fb8ff, size: 0.06, transparent: true, opacity: 0.7, depthWrite: false }));
	scene.add(stars);

	// Огоньки, которые бегут по дороге вверх: «движение по пути».
	const F = small ? 70 : 160;
	const fu = new Float32Array(F);
	const fPos = new Float32Array(F * 3);
	const fCol = new Float32Array(F * 3);
	for (let i = 0; i < F; i++) fu[i] = Math.random();
	const fGeo = new THREE.BufferGeometry();
	fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
	fGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 3));
	const flow = new THREE.Points(
		fGeo,
		new THREE.PointsMaterial({ size: small ? 0.16 : 0.13, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
	);
	scene.add(flow);
	const cDone = new THREE.Color(0x7fe9ff);
	const cAhead = new THREE.Color(0x3d64b0);
	const fp = new THREE.Vector3();
	function flowStep(dt: number) {
		for (let i = 0; i < F; i++) {
			fu[i] = (fu[i] + dt * 0.018 * (0.6 + (i % 7) / 7)) % 1;
			curve.getPointAt(fu[i], fp);
			const j = (i * 37) % 11 / 11 - 0.5;
			fPos[i * 3] = fp.x + j * 0.25;
			fPos[i * 3 + 1] = fp.y + ((i * 13) % 7 / 7 - 0.5) * 0.25;
			fPos[i * 3 + 2] = fp.z;
			const c = fu[i] <= done ? cDone : cAhead;
			const a = Math.sin(fu[i] * Math.PI * 40 + i) * 0.3 + 0.7;
			fCol[i * 3] = c.r * a; fCol[i * 3 + 1] = c.g * a; fCol[i * 3 + 2] = c.b * a;
		}
		fGeo.attributes.position.needsUpdate = true;
		fGeo.attributes.color.needsUpdate = true;
	}
	flowStep(0);

	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), small ? 0.6 : 0.8, 0.45, 0.35);
	composer.addPass(bloom);
	composer.addPass(new OutputPass());

	function resize() {
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		renderer.setSize(w, h, false);
		composer.setSize(w, h);
		camera.aspect = w / h;
		camera.fov = w / h < 1 ? 68 : 50;
		camera.updateProjectionMatrix();
	}
	new ResizeObserver(resize).observe(canvas);
	resize();

	// Прогресс скролла по секции: 0..1
	function progress() {
		const r = section.getBoundingClientRect();
		const total = r.height - window.innerHeight;
		return THREE.MathUtils.clamp(-r.top / Math.max(total, 1), 0, 1);
	}

	const tmp = new THREE.Vector3();
	const look = new THREE.Vector3();
	const want = new THREE.Vector3();
	const out = new THREE.Vector3();
	let focusK = STOPS[0];
	let smooth = 0;
	let ease = 0.12;
	function place(u: number, snap = false) {
		// Фокус едет по дороге от первой фазы к последней. Камера стоит снаружи спирали,
		// чуть выше точки фокуса, и смотрит на неё.
		// Задерживаемся на каждой фазе: между фазами плавный переезд.
		const x = u * (PHASES - 1);
		const i = Math.min(Math.floor(x), PHASES - 2);
		const f = THREE.MathUtils.smoothstep(x - i, 0.3, 0.7);
		const k = THREE.MathUtils.lerp(STOPS[i], STOPS[i + 1], f);
		focusK = k;
		const at = curve.getPointAt(k);
		out.set(at.x, 0, at.z + k * 10).normalize();
		want.copy(at).addScaledVector(out, small ? 9 : 7).add(tmp.set(0, 1.6, 0));
		if (snap) {
			camera.position.copy(want);
			look.copy(at);
		} else {
			camera.position.lerp(want, ease);
			look.lerp(at, ease);
		}
		camera.lookAt(look);
	}
	place(0, true);

	function updateLabels() {
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		for (let i = 0; i < PHASES; i++) {
			tmp.copy(nodes[i].position);
			tmp.y += 0.9;
			const d = camera.position.distanceTo(nodes[i].position);
			tmp.project(camera);
			const el = labels[i];
			const near = 1 - Math.abs(STOPS[i] - focusK) / 0.12;
			const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05 && near > 0;
			el.style.opacity = vis ? String(THREE.MathUtils.clamp(near * 1.4, 0, 1)) : '0';
			void d;
			const half = el.offsetWidth / 2 + 8;
			const px = THREE.MathUtils.clamp(((tmp.x + 1) / 2) * w, half, w - half);
			const py = Math.max(((1 - tmp.y) / 2) * h, el.offsetHeight + 64);
			el.style.transform = `translate(-50%, -100%) translate(${px}px, ${py}px)`;
		}
	}

	let visible = false;
	new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(section);

	const clock = new THREE.Clock();
	let t = 0;
	function frame() {
		requestAnimationFrame(frame);
		if (!visible || document.hidden) return;
		const dt = Math.min(clock.getDelta(), 0.1);
		t += dt;
		ease = 1 - Math.exp(-dt * 7);
		smooth += (progress() - smooth) * (1 - Math.exp(-dt * 5));
		flowStep(dt);
		place(smooth);
		head.style.opacity = String(THREE.MathUtils.clamp(1 - smooth * 8, 0, 1));
		rings.forEach((r, i) => {
			r.lookAt(camera.position);
			if (i === current) {
				const s = 1 + Math.sin(t * 2.4) * 0.12;
				r.scale.setScalar(s);
			}
		});
		nodes.forEach((n, i) => (n.rotation.y = t * (i === current ? 1.2 : 0.4)));
		stars.rotation.y = t * 0.008;
		guard(dt);
		if (useBloom) composer.render(); else renderer.render(scene, camera);
		updateLabels();
	}

	if (reduced) {
		const render = () => {
			place(progress(), true);
			head.style.opacity = String(THREE.MathUtils.clamp(1 - progress() * 8, 0, 1));
			rings.forEach((r) => r.lookAt(camera.position));
			composer.render();
			updateLabels();
		};
		window.addEventListener('scroll', render, { passive: true });
		render();
	} else {
		frame();
	}
}
