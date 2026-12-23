// График игры «Выживи 30 сделок»: 3D на Three.js, плоский canvas, если WebGL недоступен.
// Оба рисуют одно и то же состояние View. Числа в View любые: цена или счёт.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Candle } from '../lib/replay';
import { light, NEON, samePaint, type Look } from '../lib/look';
import { initialTier, maxDpr, fpsGuard, reducedMotion } from './quality';

export interface Level { v: number; kind: 'entry' | 'stop' | 'target' | 'ghost' | 'order' | 'take'; /** Номер отложенного ордера. */ id?: number }
export interface View {
	candles: Candle[];
	/** Мест по горизонтали, включая ещё не открытое будущее. */
	slots: number;
	/** С какого места рисовать линии уровней и стену «сейчас»: место входа или край известного. */
	split: number;
	/** Стена и туман будущего видны, только когда правый край графика это «сейчас». */
	live?: boolean;
	/** Сразу поставить масштаб, без плавного перехода (смена таймфрейма, прыжок). */
	snap?: boolean;
	levels: Level[];
	/** Меньше движения свечей, чем span, на экран не растягиваем. */
	span: number;
	orbit?: boolean;
	/** Не менять масштаб цены: палец держит линию. */
	hold?: boolean;
	/** Камера прямо: поверх лежат линии игрока и индикаторы. */
	flat?: boolean;
	/** Прямо даже тогда, когда игрок сам повернул сцену: в руке инструмент. */
	strict?: boolean;
	/** Масштаб цены задал игрок. */
	range?: { lo: number; hi: number } | null;
	/** Сетка: цены и номера свечей. */
	gridV?: number[];
	gridI?: number[];
	/** Отступы плоского графика сверху и снизу: в маленьком окне они меньше. */
	pad?: [number, number];
}
export interface Chart {
	set(v: View): void;
	burst(kind: 'win' | 'loss'): void;
	/** Экранная высота уровня у правого края, пиксели канваса. */
	yOf(v: number): number;
	/** Экранная координата X свечи с номером i. */
	xOf(i: number): number;
	/** Точка на экране: место свечи (можно дробное) и цена. */
	at(i: number, v: number): [number, number];
	/** Обратно к yOf: какое значение под этой высотой. */
	valueAt(py: number): number;
	/** Цены у нижнего и верхнего края рабочей области. */
	range(): { lo: number; hi: number };
	look(l: Look): void;
	/** Не рисовать, пока выбран другой вид. */
	active: boolean;
	onFrame: (() => void) | null;
}

const MAX = 170;
const W = 20;
const COLORS = { bull: 0x19d38f, bear: 0xff4d5e, entry: 0xe8edf5, stop: 0xff4d5e, target: 0x19d38f, ghost: 0x6b7a90, order: 0xffb74d, take: 0x4fc3f7 };

function bounds(v: View) {
	if (v.range) return { ...v.range };
	let lo = Infinity, hi = -Infinity;
	for (const c of v.candles) { lo = Math.min(lo, c.l); hi = Math.max(hi, c.h); }
	// Далёкий ордер не должен сплющить свечи
	const reach = (hi - lo) * 0.7, a = lo - reach, b = hi + reach;
	for (const l of v.levels) if (l.kind !== 'order' || (l.v > a && l.v < b)) { lo = Math.min(lo, l.v); hi = Math.max(hi, l.v); }
	if (!Number.isFinite(lo)) { lo = -0.01; hi = 0.01; }
	const extra = Math.max(0, v.span - (hi - lo)) / 2;
	return { lo: lo - extra, hi: hi + extra };
}

/** Чем выше значение, тем меньше Y, поэтому хватает деления пополам. */
function invert(yOf: (v: number) => number, py: number, lo: number, hi: number) {
	for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (yOf(m) > py) lo = m; else hi = m; }
	return (lo + hi) / 2;
}

/** null, если WebGL недоступен. */
export function create3d(canvas: HTMLCanvasElement): Chart | null {
	try { return chart3d(canvas); } catch { return null; }
}

function chart3d(canvas: HTMLCanvasElement): Chart {
	const probe = document.createElement('canvas');
	if (!probe.getContext('webgl2')) throw new Error('no webgl');
	const tier = initialTier();
	const still = reducedMotion();
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.setPixelRatio(tier === 'high' ? maxDpr(tier) : Math.min(devicePixelRatio || 1, 2));
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const scene = new THREE.Scene();
	const bg = new THREE.Color('#05070b');
	scene.background = bg;
	scene.fog = new THREE.Fog(bg, 60, 130);
	const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 300);

	scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x0a1018, 1.5));
	const key = new THREE.DirectionalLight(0xffffff, 2.2);
	key.position.set(8, 14, 18);
	scene.add(key);

	const box = new THREE.BoxGeometry(1, 1, 1);
	const inst = (m: THREE.Material) => {
		const mesh = new THREE.InstancedMesh(box, m, MAX);
		mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
		mesh.setColorAt(0, new THREE.Color());
		mesh.frustumCulled = false;
		scene.add(mesh);
		return mesh;
	};
	const bodies = inst(new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 }));
	// Для своих цветов: на экране ровно тот цвет, который выбрал игрок, объём дают более тёмные бока
	const neon = bodies.material as THREE.Material;
	const shade = new Float32Array(24 * 3);
	[0.7, 0.7, 0.85, 0.55, 1, 1].forEach((k, f) => shade.fill(k, f * 12, f * 12 + 12));
	box.setAttribute('color', new THREE.BufferAttribute(shade, 3));
	const plain = new THREE.MeshBasicMaterial({ vertexColors: true });
	const edges = inst(new THREE.MeshBasicMaterial());
	const wicks = inst(new THREE.MeshBasicMaterial());
	const mirror = inst(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.1, depthWrite: false }));

	let grid = new THREE.GridHelper(120, 80, 0x1f3247, 0x101a27);
	scene.add(grid);
	// Сетка цен и времени за свечами
	const GRID = 80, netPos = new Float32Array(GRID * 6), netGeo = new THREE.BufferGeometry();
	netGeo.setAttribute('position', new THREE.BufferAttribute(netPos, 3).setUsage(THREE.DynamicDrawUsage));
	const net = new THREE.LineSegments(netGeo, new THREE.LineBasicMaterial({ color: NEON.grid }));
	net.frustumCulled = false; net.renderOrder = -1;
	scene.add(net);

	// Будущее: туман из точек, который рассеивается, пока цена идёт вперёд
	const DUST = tier === 'high' ? 420 : 200;
	const dustBase = new Float32Array(DUST * 3);
	for (let i = 0; i < DUST; i++) {
		dustBase[i * 3] = Math.random();
		dustBase[i * 3 + 1] = (Math.random() - 0.5) * 1.15;
		dustBase[i * 3 + 2] = (Math.random() - 0.5) * 5;
	}
	const dustGeo = new THREE.BufferGeometry();
	dustGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3), 3).setUsage(THREE.DynamicDrawUsage));
	const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0x7fe9ff, size: 0.09, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
	dust.frustumCulled = false;
	scene.add(dust);

	const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
	wall.rotation.y = Math.PI / 2;
	scene.add(wall);

	// Штрихи: одна текстура, длина штриха в мировых единицах постоянна
	const dashCanvas = Object.assign(document.createElement('canvas'), { width: 8, height: 1 });
	const dc = dashCanvas.getContext('2d')!;
	dc.fillStyle = '#fff'; dc.fillRect(0, 0, 5, 1);
	const dashTex = new THREE.CanvasTexture(dashCanvas);
	dashTex.wrapS = THREE.RepeatWrapping; dashTex.magFilter = THREE.NearestFilter; dashTex.minFilter = THREE.LinearFilter; dashTex.generateMipmaps = false;
	const LINE = W * 1.6;
	dashTex.repeat.set(LINE / 0.55, 1);
	const plane = new THREE.PlaneGeometry(1, 1);
	const levelMeshes = Array.from({ length: 9 }, () => {
		const m = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: dashTex, transparent: true, depthWrite: false, depthTest: false }));
		m.visible = false; m.renderOrder = 5;
		scene.add(m);
		return m;
	});
	const zones = [COLORS.stop, COLORS.target].map((color) => {
		const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12, depthWrite: false }));
		m.visible = false;
		scene.add(m);
		return m;
	});

	const SPARKS = tier === 'high' ? 260 : 130;
	const sparkPos = new Float32Array(SPARKS * 3), sparkVel = new Float32Array(SPARKS * 3);
	const sparkGeo = new THREE.BufferGeometry();
	sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
	const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
	sparks.frustumCulled = false;
	scene.add(sparks);

	let composer: EffectComposer | null = null;
	if (tier === 'high') {
		composer = new EffectComposer(renderer);
		composer.addPass(new RenderPass(scene, camera));
		composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.6, 0.55));
		composer.addPass(new OutputPass());
	}

	let view: View = { candles: [], slots: 60, split: 0, levels: [], span: 1, snap: true };
	const cur = { lo: -0.05, hi: 0.05 };
	const goal = { lo: -0.05, hi: 0.05 };
	let style: Look = NEON, exact = false;
	let H = 12, dirty = true, t = 0, shake = 0, sparkLife = 0, angle = 0.3, tilt = 5.14;
	const y = (v: number) => ((v - cur.lo) / (cur.hi - cur.lo) - 0.5) * H;
	const x = (i: number) => ((i + 0.5) / view.slots - 0.5) * W;
	const tmp = new THREE.Object3D(), col = new THREE.Color(), vec = new THREE.Vector3();

	function layout() {
		const sp = W / view.slots, bw = sp * style.body, floor = -H / 2 - 0.5;
		const n = Math.min(view.candles.length, MAX), rim = Math.min(bw * 0.3, (W * 1.5) / Math.max(1, canvas.clientWidth));
		for (let i = 0; i < n; i++) {
			const c = view.candles[i], top = y(Math.max(c.o, c.c)), bot = y(Math.min(c.o, c.c)), h = Math.max(top - bot, 0.05);
			const up = c.c >= c.o;
			if (style.edges) {
				tmp.position.set(x(i), (top + bot) / 2, Math.max(bw, 0.5) / 2 - 0.02); tmp.scale.set(bw, h, 0.03); tmp.updateMatrix();
				edges.setMatrixAt(i, tmp.matrix); edges.setColorAt(i, col.set(up ? style.edgeUp : style.edgeDown));
			}
			col.set(up ? style.up : style.down);
			tmp.position.set(x(i), (top + bot) / 2, 0); tmp.scale.set(style.edges ? bw - rim * 2 : bw, style.edges ? Math.max(0.01, h - rim * 2) : h, Math.max(bw, 0.5)); tmp.updateMatrix();
			bodies.setMatrixAt(i, tmp.matrix); bodies.setColorAt(i, col);
			tmp.position.y = 2 * floor - tmp.position.y; tmp.updateMatrix();
			mirror.setMatrixAt(i, tmp.matrix); mirror.setColorAt(i, col);
			const wh = y(c.h), wl = y(c.l);
			tmp.position.set(x(i), (wh + wl) / 2, 0); tmp.scale.set(Math.max(sp * 0.12, 0.03), Math.max(wh - wl, 0.05), 0.06); tmp.updateMatrix();
			wicks.setMatrixAt(i, tmp.matrix); wicks.setColorAt(i, col.set(up ? style.wickUp : style.wickDown));
		}
		edges.visible = style.edges;
		for (const m of [bodies, edges, wicks, mirror]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
		grid.position.y = floor;
		let q = 0;
		const seg = (...p: number[]) => { if (q < GRID) netPos.set(p, q++ * 6); };
		for (const v of view.gridV ?? []) seg(-W * 0.8, y(v), -0.5, W * 0.8, y(v), -0.5);
		for (const i of view.gridI ?? []) seg(x(i), -H, -0.5, x(i), H, -0.5);
		net.visible = style.showGrid && !view.orbit && q > 0;
		netGeo.setDrawRange(0, q * 2); netGeo.attributes.position.needsUpdate = true;

		const x0 = x(view.split - 0.5), x1 = W / 2;
		wall.visible = !!view.live && style.fx;
		wall.position.set(x(view.candles.length - 0.5), 0, 0); wall.scale.set(4.4, H * 1.08, 1);
		const entry = view.levels.find((l) => l.kind === 'entry');
		levelMeshes.forEach((m, i) => {
			const l = view.levels[i];
			m.visible = !!l;
			if (!l) return;
			const mat = m.material as THREE.MeshBasicMaterial;
			mat.color.set(l.kind === 'entry' && light(style.bg) > 0.5 ? 0x16202c : COLORS[l.kind]); mat.opacity = l.kind === 'ghost' ? 0.35 : 0.95;
			// толщина около полутора пикселей на любом экране
			m.position.set(0, y(l.v), 0.3); m.scale.set(LINE, Math.max(0.02, (W * (l.kind === 'ghost' ? 1.1 : 1.8)) / Math.max(1, canvas.clientWidth)), 1);
		});
		(['stop', 'target'] as const).forEach((kind, i) => {
			const l = view.levels.find((q) => q.kind === kind), m = zones[i];
			m.visible = !!l && !!entry;
			if (!l || !entry) return;
			m.position.set((x0 + x1) / 2, (y(l.v) + y(entry.v)) / 2, 0);
			m.scale.set(x1 - x0, Math.abs(y(l.v) - y(entry.v)), 2.4);
		});
	}

	function moveDust() {
		const p = dustGeo.attributes.position.array as Float32Array;
		const from = x(view.candles.length - 0.5), len = W / 2 - from;
		dust.visible = len > 0.3 && !!view.live && style.fx;
		if (!dust.visible) return;
		for (let i = 0; i < DUST; i++) {
			p[i * 3] = from + ((dustBase[i * 3] + t * 0.02) % 1) * len;
			p[i * 3 + 1] = (dustBase[i * 3 + 1] + Math.sin(t * 0.5 + i) * 0.02) * H;
			p[i * 3 + 2] = dustBase[i * 3 + 2];
		}
		dustGeo.attributes.position.needsUpdate = true;
	}

	function place() {
		// со стопом и целью камера встаёт прямо, чтобы пунктир шёл ровно через весь экран
		const straight = !view.orbit && (view.strict || (view.flat && style.turn === null) || view.levels.some((l) => l.kind === 'stop'));
		const own = !view.orbit && !straight && style.turn !== null ? (style.turn * Math.PI) / 180 : null;
		const target = straight ? 0 : own !== null ? own : view.orbit ? 0.15 + Math.sin(t * 0.22) * 0.5 : 0.13 + Math.sin(t * 0.35) * 0.025;
		angle += ((still ? (straight ? 0 : own ?? 0.13) : target) - angle) * (still ? 1 : 0.08);
		const tan = Math.tan((camera.fov * Math.PI) / 360);
		const d = Math.max((W * 1.13) / 2 / (tan * camera.aspect), (H * 1.22) / 2 / tan);
		const j = shake * 0.35;
		tilt += ((straight || view.orbit ? 5.14 : style.tilt) - tilt) * (still ? 1 : 0.12);
		const rise = Math.tan((tilt * Math.PI) / 180);
		camera.position.set(Math.sin(angle) * d + (Math.random() - 0.5) * j, d * rise + (Math.random() - 0.5) * j, Math.cos(angle) * d);
		// на телефоне сверху лежит плашка счёта: опускаем график под неё
		camera.lookAt(0, !view.orbit && camera.aspect < 1.15 ? H * 0.05 : -0.15, 0);
		camera.updateMatrixWorld();
	}

	function draw() {
		layout(); moveDust(); place();
		if (composer && !exact) composer.render(); else renderer.render(scene, camera);
		api.onFrame?.();
	}

	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		composer?.setPixelRatio(renderer.getPixelRatio());
		composer?.setSize(w, h);
		camera.aspect = w / h;
		H = THREE.MathUtils.clamp((W / camera.aspect) * (camera.aspect < 1.15 ? 0.74 : 0.84), 5.5, 24);
		camera.updateProjectionMatrix();
		dirty = true;
		if (still) draw();
	}

	const api: Chart = {
		onFrame: null,
		active: true,
		set(v) {
			view = v;
			if (!v.hold || v.range) Object.assign(goal, bounds(v));
			if (v.snap || still || v.range) Object.assign(cur, goal);
			dirty = true;
			if (still && api.active) requestAnimationFrame(draw);
		},
		range: () => ({ ...goal }),
		look(l) {
			style = l; exact = !samePaint(l, NEON);
			bg.set(l.bg); (scene.fog as THREE.Fog).color.set(l.bg);
			renderer.toneMapping = exact ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
			bodies.material = exact ? plain : neon;
			scene.remove(grid); grid.geometry.dispose(); (grid.material as THREE.Material).dispose();
			grid = exact ? new THREE.GridHelper(120, 80, l.grid, l.grid) : new THREE.GridHelper(120, 80, 0x1f3247, 0x101a27);
			grid.visible = l.showGrid; scene.add(grid);
			(net.material as THREE.LineBasicMaterial).color.set(l.grid);
			// На светлом фоне сложение цветов невидимо, поэтому там обычное смешивание
			const day = light(l.bg) > 0.5;
			for (const m of [dust.material, wall.material] as THREE.Material[]) { m.blending = day ? THREE.NormalBlending : THREE.AdditiveBlending; (m as THREE.PointsMaterial).color.set(day ? 0x3b6f86 : 0x7fe9ff); }
			scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
			if (still && api.active) draw();
		},
		burst(kind) {
			if (still) return;
			const i = view.candles.length - 1, py = y(view.candles[i]?.c ?? 0);
			for (let k = 0; k < SPARKS; k++) {
				sparkPos.set([x(i), py, 0], k * 3);
				const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = 2 + Math.random() * 9, q = Math.sqrt(1 - u * u);
				sparkVel.set([Math.cos(a) * q * s, Math.sin(a) * q * s, u * s], k * 3);
			}
			(sparks.material as THREE.PointsMaterial).color.set(kind === 'win' ? COLORS.bull : COLORS.bear);
			sparkLife = 1;
			shake = kind === 'loss' ? 1 : 0.25;
		},
		yOf(v) {
			vec.set(W / 2, y(v), 0).project(camera);
			return ((1 - vec.y) / 2) * canvas.clientHeight;
		},
		xOf(i) {
			vec.set(x(i), -H / 2, 0).project(camera);
			return ((1 + vec.x) / 2) * canvas.clientWidth;
		},
		at(i, v) {
			vec.set(x(i), y(v), 0.3).project(camera);
			return [((1 + vec.x) / 2) * canvas.clientWidth, ((1 - vec.y) / 2) * canvas.clientHeight];
		},
		valueAt: (py) => { const s = cur.hi - cur.lo; return invert(api.yOf, py, cur.lo - s, cur.hi + s); },
	};

	const guard = fpsGuard(() => { composer = null; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25)); resize(); });
	new ResizeObserver(resize).observe(canvas);
	resize();
	if (still) return api;

	let prev = performance.now();
	(function frame(now: number) {
		requestAnimationFrame(frame);
		const dt = Math.min(Math.max((now - prev) / 1000, 0), 0.1);
		prev = now;
		if (document.hidden || !api.active) return;
		guard(dt);
		t += dt;
		const k = 1 - Math.exp(-dt * 9);
		cur.lo += (goal.lo - cur.lo) * k;
		cur.hi += (goal.hi - cur.hi) * k;
		shake *= Math.exp(-dt * 7);
		if (sparkLife > 0) {
			sparkLife = Math.max(0, sparkLife - dt * 1.3);
			for (let i = 0; i < SPARKS * 3; i++) {
				if (i % 3 === 1) sparkVel[i] -= 9 * dt;
				sparkPos[i] += sparkVel[i] * dt;
			}
			sparkGeo.attributes.position.needsUpdate = true;
		}
		(sparks.material as THREE.PointsMaterial).opacity = sparkLife;
		draw();
	})(prev);
	return api;
}

export function create2d(canvas: HTMLCanvasElement): Chart {
	const c = canvas.getContext('2d')!;
	let view: View = { candles: [], slots: 60, split: 0, levels: [], span: 1 };
	let style: Look = NEON;
	const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
	let range = bounds(view);
	const yOf = (v: number) => { const b = range, h = canvas.clientHeight; const [top, bot] = view.orbit ? [h * 0.06, h * 0.06] : (view.pad ?? [70, 44]); return top + (1 - (v - b.lo) / (b.hi - b.lo)) * Math.max(40, h - top - bot); };
	function draw() {
		const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
		if (!w || !h) return;
		canvas.width = w * dpr; canvas.height = h * dpr;
		c.setTransform(dpr, 0, 0, dpr, 0, 0);
		c.fillStyle = style.bg; c.fillRect(0, 0, w, h);
		const sp = w / view.slots;
		if (style.showGrid && !view.orbit) {
			c.strokeStyle = style.grid; c.lineWidth = 1; c.beginPath();
			for (const v of view.gridV ?? []) { const y = Math.round(yOf(v)) + 0.5; c.moveTo(0, y); c.lineTo(w, y); }
			for (const i of view.gridI ?? []) { const x = Math.round((i + 0.5) * sp) + 0.5; c.moveTo(x, 0); c.lineTo(x, h); }
			c.stroke();
		}
		const lines = () => { for (const l of view.levels) { c.globalAlpha = l.kind === 'ghost' ? 0.5 : 1; c.strokeStyle = l.kind === 'entry' && light(style.bg) > 0.5 ? '#16202c' : css(COLORS[l.kind]); c.lineWidth = 1.5; c.setLineDash([7, 5]); c.beginPath(); c.moveTo(0, yOf(l.v)); c.lineTo(w, yOf(l.v)); c.stroke(); }
		};
		view.candles.forEach((k, i) => {
			const up = k.c >= k.o, mid = (i + 0.5) * sp, top = yOf(Math.max(k.o, k.c)), bw = sp * style.body, bh = Math.max(1, yOf(Math.min(k.o, k.c)) - top);
			c.fillStyle = up ? style.wickUp : style.wickDown;
			c.fillRect(mid - 0.5, yOf(k.h), 1, yOf(k.l) - yOf(k.h));
			if (style.edges) { c.fillStyle = up ? style.edgeUp : style.edgeDown; c.fillRect(mid - bw / 2, top, bw, bh); }
			c.fillStyle = up ? style.up : style.down;
			const e = style.edges ? Math.min(1.2, bw * 0.3) : 0;
			if (bh > e * 2) c.fillRect(mid - bw / 2 + e, top + e, bw - e * 2, bh - e * 2);
		});
		lines(); c.globalAlpha = 1; c.setLineDash([]);
		api.onFrame?.();
	}
	const api: Chart = {
		onFrame: null, active: true, burst() {}, yOf,
		range: () => ({ ...range }),
		look(l) { style = l; if (api.active) draw(); },
		set(v) { view = v; if (!v.hold || v.range) range = bounds(v); if (api.active) draw(); },
		xOf: (i) => (i + 0.5) * (canvas.clientWidth / view.slots),
		at: (i, v) => [(i + 0.5) * (canvas.clientWidth / view.slots), yOf(v)],
		valueAt: (py) => { const b = range, s = b.hi - b.lo; return invert(yOf, py, b.lo - s, b.hi + s); },
	};
	new ResizeObserver(draw).observe(canvas);
	return api;
}
