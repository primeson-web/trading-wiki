// Первая сцена: «рыночный ландшафт». Ряды 3D-свечей текут к зрителю,
// над ними светится линия цены. Свечи генерируются шумом, это не реальные котировки.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initialTier, maxDpr, fpsGuard } from './quality';

const BULL = new THREE.Color('#19d38f');
const BEAR = new THREE.Color('#ff4d5e');

// Детерминированный гладкий «рынок»: сумма синусов разной частоты + немного «шума».
function price(t: number, seed: number) {
	return (
		Math.sin(t * 0.11 + seed) * 2.2 +
		Math.sin(t * 0.37 + seed * 2.3) * 0.9 +
		Math.sin(t * 0.93 + seed * 5.1) * 0.45 +
		Math.sin(t * 2.71 + seed * 7.7) * 0.18
	);
}

export function initHero(canvas: HTMLCanvasElement) {
	const small = window.matchMedia('(max-width: 768px)').matches;
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const tier = initialTier();
	let useBloom = tier === 'high';

	const renderer = new THREE.WebGLRenderer({ canvas, antialias: tier === 'high', alpha: false, powerPreference: 'high-performance' });
	renderer.setPixelRatio(maxDpr(tier));
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;

	const scene = new THREE.Scene();
	const bg = new THREE.Color('#05070b');
	scene.background = bg;
	scene.fog = new THREE.FogExp2(bg, small ? 0.045 : 0.035);

	const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
	camera.position.set(0, 6.5, 16);

	scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x05070b, 0.6));
	const key = new THREE.DirectionalLight(0xffffff, 1.4);
	key.position.set(5, 12, 8);
	scene.add(key);

	// ---- Свечи ----
	const COLS = small ? 34 : 56;
	const ROWS = small ? 9 : 15;
	const SPX = 0.62; // шаг по X
	const SPZ = 1.35; // шаг между рядами
	const N = COLS * ROWS;

	const bodyGeo = new THREE.BoxGeometry(0.36, 1, 0.36);
	const wickGeo = new THREE.BoxGeometry(0.05, 1, 0.05);
	// Цвет каждой свечи берём из instanceColor.
	const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.15, emissive: 0x000000 }), N);
	const wicks = new THREE.InstancedMesh(wickGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
	bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	wicks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	scene.add(bodies, wicks);

	// Свечение тел: отдельный «призрак» с аддитивным смешиванием даёт bloom мягкий ореол.
	const glow = new THREE.InstancedMesh(
		bodyGeo,
		new THREE.MeshBasicMaterial({ transparent: true, opacity: tier === 'high' ? 0.55 : 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
		N,
	);
	glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
	scene.add(glow);

	// Сетка-пол
	const grid = new THREE.GridHelper(120, 120, 0x1b2a3a, 0x0d1520);
	grid.position.y = -3.2;
	(grid.material as THREE.Material).transparent = true;
	(grid.material as THREE.Material).opacity = 0.7;
	scene.add(grid);

	// ---- Светящаяся линия цены (главный ряд) ----
	const LINE_PTS = small ? 120 : 220;
	const lineGeo = new THREE.BufferGeometry();
	const linePos = new Float32Array(LINE_PTS * 3);
	lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
	const lineMat = new THREE.LineBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.95 });
	const line = new THREE.Line(lineGeo, lineMat);
	scene.add(line);

	// Точка «текущей цены» на конце линии
	const dot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), new THREE.MeshBasicMaterial({ color: 0xbff6ff }));
	scene.add(dot);
	const halo = new THREE.Mesh(
		new THREE.RingGeometry(0.22, 0.3, 48),
		new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
	);
	scene.add(halo);

	// Частицы-«пыль» в воздухе
	const P = small ? 350 : 900;
	const pGeo = new THREE.BufferGeometry();
	const pPos = new Float32Array(P * 3);
	for (let i = 0; i < P; i++) {
		pPos[i * 3] = (Math.random() - 0.5) * 50;
		pPos[i * 3 + 1] = Math.random() * 14 - 2;
		pPos[i * 3 + 2] = -Math.random() * 40 + 8;
	}
	pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
	const dust = new THREE.Points(
		pGeo,
		new THREE.PointsMaterial({ color: 0x8fb8ff, size: small ? 0.05 : 0.04, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
	);
	scene.add(dust);

	// ---- Постобработка ----
	const composer = new EffectComposer(renderer);
	composer.addPass(new RenderPass(scene, camera));
	const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), small ? 0.7 : 0.95, 0.6, 0.18);
	composer.addPass(bloom);
	composer.addPass(new OutputPass());

	// ---- Обновление ----
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	const s = new THREE.Vector3();
	const p = new THREE.Vector3();
	const col = new THREE.Color();
	const x0 = -((COLS - 1) * SPX) / 2;

	let px = 999; // X курсора в мире сцены (передний ряд)
	function update(time: number) {
		const flow = time * 1.6; // свечей в секунду
		const shift = flow % 1;
		const base = Math.floor(flow);
		let k = 0;
		for (let r = 0; r < ROWS; r++) {
			const seed = r * 1.731 + 0.4;
			const z = -r * SPZ + 2;
			const amp = r === 0 ? 1 : 0.85;
			for (let c = 0; c < COLS; c++) {
				const t = base + c;
				const o = price(t, seed) * amp;
				const cl = price(t + 1, seed) * amp;
				const wiggle = Math.abs(Math.sin(t * 12.9898 + seed * 78.233)) * 0.35 + 0.08;
				const hi = Math.max(o, cl) + wiggle;
				const lo = Math.min(o, cl) - wiggle * 0.8;
				const h = Math.max(Math.abs(cl - o), 0.06);
				const x = x0 + (c - shift) * SPX;
				const up = cl >= o;
				// Появление и исчезновение по краям
				const edge = Math.min(1, (c - shift + 1) / 4, (COLS - c + shift) / 4);
				const sc = Math.max(0.001, edge);

				p.set(x, (o + cl) / 2, z);
				s.set(sc, h * sc, sc);
				m.compose(p, q, s);
				bodies.setMatrixAt(k, m);
				s.set(sc * 1.3, h * sc + 0.05, sc * 1.3);
				m.compose(p, q, s);
				glow.setMatrixAt(k, m);
				p.set(x, (hi + lo) / 2, z);
				s.set(sc, (hi - lo) * sc, sc);
				m.compose(p, q, s);
				wicks.setMatrixAt(k, m);

				const fade = 1 - r / ROWS;
				// Свечи рядом с курсором вспыхивают: «рынок отзывается на взгляд»
				const near = r < 5 ? Math.max(0, 1 - Math.abs(x - px) / 2.2) * (1 - r / 5) : 0;
				col.copy(up ? BULL : BEAR).multiplyScalar(0.35 + 0.65 * fade + near * 0.9);
				bodies.setColorAt(k, col);
				wicks.setColorAt(k, col);
				col.multiplyScalar(r === 0 ? 0.9 : 0.35 * fade + near * 0.6);
				glow.setColorAt(k, col);
				k++;
			}
		}
		bodies.instanceMatrix.needsUpdate = true;
		wicks.instanceMatrix.needsUpdate = true;
		glow.instanceMatrix.needsUpdate = true;
		if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
		if (wicks.instanceColor) wicks.instanceColor.needsUpdate = true;
		if (glow.instanceColor) glow.instanceColor.needsUpdate = true;

		// Линия цены над передним рядом: плавная скользящая средняя «рынка» первого ряда.
		const span = (COLS - 1) * SPX;
		for (let i = 0; i < LINE_PTS; i++) {
			const u = i / (LINE_PTS - 1);
			const t = base + u * (COLS - 1) + shift;
			const y = price(t + 0.5, 0.4) + 2.2;
			linePos[i * 3] = x0 + u * span;
			linePos[i * 3 + 1] = y;
			linePos[i * 3 + 2] = 3.2;
		}
		lineGeo.attributes.position.needsUpdate = true;
		const lastIdx = Math.floor((LINE_PTS - 1) * 0.81);
		dot.position.set(linePos[lastIdx * 3], linePos[lastIdx * 3 + 1], 3.2);
		halo.position.copy(dot.position);
		const pulse = (time * 0.8) % 1;
		halo.scale.setScalar(1 + pulse * 2.2);
		(halo.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - pulse);

		dust.rotation.y = time * 0.01;
	}

	// ---- Камера и мышь ----
	const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
	let pointerActive = false;
	window.addEventListener('pointermove', (e) => {
		pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
		pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
		pointerActive = e.pointerType === 'mouse';
	}, { passive: true });

	function resize() {
		const w = canvas.clientWidth;
		const h = canvas.clientHeight;
		renderer.setSize(w, h, false);
		composer.setSize(w, h);
		bloom.setSize(w, h);
		camera.aspect = w / h;
		camera.fov = w / h < 1 ? 62 : 48;
		camera.updateProjectionMatrix();
	}
	new ResizeObserver(resize).observe(canvas);
	resize();

	let visible = true;
	new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);

	const clock = new THREE.Clock();
	let t = 0;
	function frame() {
		requestAnimationFrame(frame);
		if (!visible || document.hidden) return;
		const dt = Math.min(clock.getDelta(), 0.05);
		t += dt;
		pointer.x += (pointer.tx - pointer.x) * 0.04;
		pointer.y += (pointer.ty - pointer.y) * 0.04;
		const drift = Math.sin(t * 0.07) * 1.2;
		camera.position.set(drift + pointer.x * 1.6, 5.6 - pointer.y * 0.9 + Math.sin(t * 0.11) * 0.3, 15.5);
		camera.lookAt(pointer.x * 0.6, 1.2, -4);
		px = pointerActive ? pointer.x * 9.5 : 999;
		update(t);
		guard(dt);
		if (useBloom) composer.render(); else renderer.render(scene, camera);
	}
	const guard = fpsGuard(() => { useBloom = false; renderer.setPixelRatio(1); });

	if (reduced) {
		update(12);
		camera.lookAt(0, 1.2, -4);
		const draw = () => (useBloom ? composer.render() : renderer.render(scene, camera));
		draw();
		window.addEventListener('resize', draw);
	} else {
		frame();
	}
	canvas.classList.add('is-ready');
}
