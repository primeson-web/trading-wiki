// Набор глянцевых 3D-предметов сайта. Каждый собран из простых форм и вписан примерно в радиус 1,3.
// Используются на главной, в заголовках страниц и для картинок-заглушек (npm run objects).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const C = { cobalt: '#3a2bff', ink: '#17132e', white: '#ffffff', lime: '#c8ff2e', coral: '#ff5436', pink: '#ffb0ea', gold: '#ffc02e' };

/** Одинаковый свет и цвет для всех сцен с предметами. */
export function studio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, shadows = false) {
	renderer.toneMapping = THREE.NeutralToneMapping;
	const pm = new THREE.PMREMGenerator(renderer);
	scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
	scene.environmentIntensity = 0.75;
	pm.dispose();
	const key = new THREE.DirectionalLight(0xffffff, 2.1);
	key.position.set(-5, 9, 8);
	scene.add(key);
	if (shadows) {
		renderer.shadowMap.enabled = true;
		renderer.shadowMap.type = THREE.PCFShadowMap;
		key.castShadow = true;
		key.shadow.mapSize.set(1024, 1024);
		key.shadow.normalBias = 0.05;
	}
	return key;
}

const mats = new Map<string, THREE.MeshPhysicalMaterial>();
export function mat(color: string) {
	let m = mats.get(color);
	if (!m) mats.set(color, (m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12 })));
	return m;
}

type V3 = [number, number, number];
const box = (w: number, h: number, d: number, r = 0.12) => new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const ball = (r: number) => new THREE.SphereGeometry(r, 32, 24);
const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 20);
const ring = (R: number, r: number, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 18, 56, arc);
const disc = (r: number, h: number, b = 0.07) => {
	const p = [new THREE.Vector2(0, -h / 2)];
	for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); p.push(new THREE.Vector2(r - b + Math.cos(a) * b, -h / 2 + b + Math.sin(a) * b)); }
	for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); p.push(new THREE.Vector2(r - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b)); }
	p.push(new THREE.Vector2(0, h / 2));
	return new THREE.LatheGeometry(p, 56);
};
const extrude = (s: THREE.Shape, depth: number, bevel = 0.1) => {
	const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 24 });
	g.center();
	return g;
};
const poly = (pts: [number, number][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const tube = (pts: V3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 14);

function add(g: THREE.Group, geo: THREE.BufferGeometry, color: string, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
	const m = new THREE.Mesh(geo, mat(color));
	m.position.set(...p); m.rotation.set(...r); m.scale.set(...s);
	m.castShadow = m.receiveShadow = true;
	g.add(m);
	return m;
}
const H = Math.PI / 2;

function percent(g: THREE.Group, color: string, z: number, k = 1) {
	add(g, ring(0.17 * k, 0.065 * k), color, [-0.27 * k, 0.27 * k, z]);
	add(g, ring(0.17 * k, 0.065 * k), color, [0.27 * k, -0.27 * k, z]);
	add(g, pill(0.065 * k, 0.8 * k), color, [0, 0, z], [0, 0, -0.75]);
}

export const candle = (color: string, wick = color) => {
	const g = new THREE.Group();
	add(g, box(0.95, 1.5, 0.95, 0.26), color);
	add(g, pill(0.11, 2.5), wick);
	return g;
};

const make: Record<string, (g: THREE.Group) => void> = {
	coin(g) { add(g, disc(1.1, 0.34, 0.12), C.gold, [0, 0, 0], [H, 0, 0]); add(g, ring(0.86, 0.05), C.gold, [0, 0, 0.17]); percent(g, C.ink, 0.17, 1.05); },
	die(g) {
		add(g, box(1.6, 1.6, 1.6, 0.3), C.white);
		const dot = new THREE.SphereGeometry(0.17, 20, 14), o = 0.42, f = 0.79;
		const at = (p: V3, axis: number) => add(g, dot, C.coral, p, [0, 0, 0], [axis === 0 ? 0.25 : 1, axis === 1 ? 0.25 : 1, axis === 2 ? 0.25 : 1]);
		([[-o, -o], [o, o], [0, 0], [-o, o], [o, -o]] as const).forEach(([a, b]) => at([a, b, f], 2));
		([[-o, -o], [0, 0], [o, o]] as const).forEach(([a, b]) => at([f, a, b], 0));
		([[-o, -o], [o, o]] as const).forEach(([a, b]) => { at([a, f, b], 1); at([a, -f, b], 1); at([-f, a, b], 0); at([a, -b, -f], 2); });
	},
	stop(g) {
		const oct = (r: number) => poly(Array.from({ length: 8 }, (_, i) => { const a = Math.PI / 8 + (i * Math.PI) / 4; return [Math.cos(a) * r, Math.sin(a) * r] as [number, number]; }));
		add(g, extrude(oct(1.12), 0.18, 0.1), C.white); add(g, extrude(oct(0.96), 0.22, 0.09), C.coral, [0, 0, 0.04]);
		add(g, box(1.2, 0.34, 0.3, 0.12), C.white, [0, 0, 0.16]);
	},
	book(g) {
		add(g, box(1.6, 2.05, 0.14, 0.07), C.cobalt, [0, 0, 0.3]); add(g, box(1.6, 2.05, 0.14, 0.07), C.cobalt, [0, 0, -0.3]);
		add(g, box(0.2, 2.05, 0.74, 0.09), C.cobalt, [-0.76, 0, 0]); add(g, box(1.42, 1.86, 0.5, 0.04), C.white, [0.02, 0, 0]);
		add(g, box(0.26, 0.62, 0.12, 0.08), C.lime, [-0.15, -0.12, 0.4]); add(g, pill(0.035, 0.95), C.lime, [-0.15, -0.12, 0.4]);
		add(g, box(0.26, 0.5, 0.12, 0.08), C.coral, [0.3, 0.22, 0.4]); add(g, pill(0.035, 0.8), C.coral, [0.3, 0.22, 0.4]);
		add(g, box(0.2, 0.6, 0.06, 0.03), C.coral, [0.45, -1.1, 0]);
	},
	ingots(g) {
		const bar = extrude(poly([[-0.5, -0.24], [0.5, -0.24], [0.33, 0.24], [-0.33, 0.24]]), 1.3, 0.07);
		add(g, bar, C.gold, [-0.62, -0.42, 0]); add(g, bar, C.gold, [0.62, -0.42, 0]); add(g, bar, C.gold, [0, 0.24, 0]);
	},
	shield(g) {
		const s = (k: number) => { const h = new THREE.Shape(); h.moveTo(0, 1.15 * k); h.bezierCurveTo(0.4 * k, 0.9 * k, 0.7 * k, 0.85 * k, 0.98 * k, 0.82 * k); h.bezierCurveTo(1.05 * k, -0.2 * k, 0.6 * k, -0.85 * k, 0, -1.2 * k); h.bezierCurveTo(-0.6 * k, -0.85 * k, -1.05 * k, -0.2 * k, -0.98 * k, 0.82 * k); h.bezierCurveTo(-0.7 * k, 0.85 * k, -0.4 * k, 0.9 * k, 0, 1.15 * k); return h; };
		add(g, extrude(s(1), 0.2, 0.12), C.white); add(g, extrude(s(0.8), 0.26, 0.1), C.cobalt, [0, 0, 0.06]); percent(g, C.lime, 0.32, 1.05);
	},
	magnifier(g) {
		add(g, ring(0.82, 0.16), C.white, [-0.2, 0.3, 0]); add(g, pill(0.2, 0.85), C.coral, [0.85, -0.78, 0], [0, 0, 0.78]);
		const c1 = candle(C.lime); c1.scale.setScalar(0.36); c1.position.set(-0.42, 0.22, 0); const c2 = candle(C.coral); c2.scale.setScalar(0.36); c2.position.set(0.06, 0.42, 0); g.add(c1, c2);
	},
	calendar(g) {
		add(g, box(2, 1.95, 0.4, 0.18), C.white); add(g, box(2.04, 0.56, 0.46, 0.18), C.coral, [0, 0.74, 0]);
		[-0.5, 0.5].forEach((x) => add(g, pill(0.09, 0.34), C.ink, [x, 1.02, 0.12]));
		for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) add(g, box(0.28, 0.28, 0.12, 0.05), x === 2 && y === 1 ? C.lime : C.cobalt, [-0.63 + x * 0.42, 0.16 - y * 0.42, 0.2]);
	},
	question(g) { add(g, tube([[-0.62, 0.55, 0], [-0.4, 1.02, 0], [0.1, 1.15, 0], [0.6, 0.8, 0], [0.52, 0.25, 0], [0.1, -0.05, 0], [0, -0.5, 0]], 0.25), C.lime); add(g, ball(0.25), C.lime, [-0.62, 0.55, 0]); add(g, ball(0.25), C.lime, [0, -0.5, 0]); add(g, ball(0.29), C.coral, [0, -1.1, 0]); },
	smile(g) {
		add(g, ball(1.15), C.lime);
		[-0.36, 0.36].forEach((x) => add(g, pill(0.11, 0.2), C.ink, [x, 0.28, 1.05], [-0.22, x * 0.9, 0]));
		add(g, tube([[-0.5, -0.24, 1.02], [-0.25, -0.46, 1.04], [0.05, -0.5, 1.06], [0.35, -0.38, 1.05], [0.52, -0.16, 1.03]], 0.07), C.ink);
	},
	trophy(g) {
		const p = [[0, -0.35], [0.22, -0.33], [0.62, -0.05], [0.82, 0.45], [0.86, 1.05], [0.78, 1.08], [0.72, 0.5], [0, 0.1]].map(([x, y]) => new THREE.Vector2(x, y));
		const cup = add(g, new THREE.LatheGeometry(p, 48), C.gold); cup.material = mat(C.gold).clone(); (cup.material as THREE.Material).side = THREE.DoubleSide;
		add(g, pill(0.13, 0.5), C.gold, [0, -0.55, 0]); add(g, disc(0.5, 0.16), C.gold, [0, -0.82, 0]); add(g, box(1.15, 0.38, 1.15, 0.1), C.cobalt, [0, -1.06, 0]);
		add(g, ring(0.34, 0.09), C.gold, [0.92, 0.55, 0]); add(g, ring(0.34, 0.09), C.gold, [-0.92, 0.55, 0]);
	},
	calculator(g) {
		add(g, box(1.6, 2.2, 0.42, 0.2), C.ink); add(g, box(1.28, 0.5, 0.14, 0.06), C.lime, [0, 0.72, 0.2]);
		for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) add(g, box(0.34, 0.28, 0.2, 0.08), x === 2 ? C.coral : C.white, [-0.46 + x * 0.46, 0.2 - y * 0.37, 0.22]);
	},
	dumbbell(g) { add(g, pill(0.13, 2), C.white, [0, 0, 0], [0, 0, H]); [-1, 1].forEach((s) => { add(g, disc(0.78, 0.32, 0.12), C.coral, [s * 0.62, 0, 0], [0, 0, H]); add(g, disc(0.56, 0.28, 0.1), C.cobalt, [s * 0.95, 0, 0], [0, 0, H]); }); },
	zigzag(g) {
		add(g, extrude(poly([[-1.25, 0.75], [-0.95, 1.0], [-0.3, 0.05], [0.0, 0.4], [0.62, -0.42], [0.86, -0.2], [0.95, -1.0], [0.16, -0.86], [0.38, -0.65], [0.0, -0.12], [-0.32, -0.48]]), 0.4, 0.09), C.coral, [-0.12, 0.1, 0]);
		add(g, extrude(poly([[-0.13, -0.5], [0.13, -0.5], [0.13, 0.1], [0.36, 0.1], [0, 0.55], [-0.36, 0.1], [-0.13, 0.1]]), 0.3, 0.08), C.lime, [0.85, 0.55, 0.1]);
	},
	compass(g) { add(g, disc(1.12, 0.36, 0.12), C.coral, [0, 0, 0], [H, 0, 0]); add(g, disc(0.92, 0.1, 0.04), C.white, [0, 0, 0.17], [H, 0, 0]); add(g, new THREE.ConeGeometry(0.2, 0.72, 4), C.cobalt, [0.25, 0.25, 0.28], [0, 0, -0.78], [1, 1, 0.4]); add(g, new THREE.ConeGeometry(0.2, 0.72, 4), C.ink, [-0.25, -0.25, 0.28], [0, 0, 2.36], [1, 1, 0.4]); add(g, ball(0.1), C.lime, [0, 0, 0.36]); },
	flag(g) {
		add(g, pill(0.08, 2.1), C.white, [-0.6, 0, 0]); add(g, disc(0.5, 0.18), C.ink, [-0.6, -1.1, 0]);
		const f = new THREE.BoxGeometry(1.5, 0.95, 0.1, 24, 6, 1), a = f.attributes.position;
		for (let i = 0; i < a.count; i++) { const x = a.getX(i) + 0.75; a.setZ(i, a.getZ(i) + Math.sin(x * 4) * 0.13 * Math.min(1, x * 2)); }
		f.computeVertexNormals(); add(g, f, C.coral, [0.2, 0.62, 0]);
	},
	gamepad(g) {
		add(g, box(2.3, 1.15, 0.5, 0.25), C.white); add(g, pill(0.34, 0.55), C.white, [-0.95, -0.42, 0], [0, 0, -0.4]); add(g, pill(0.34, 0.55), C.white, [0.95, -0.42, 0], [0, 0, 0.4]);
		add(g, box(0.56, 0.18, 0.2, 0.06), C.ink, [-0.68, 0.12, 0.26]); add(g, box(0.18, 0.56, 0.2, 0.06), C.ink, [-0.68, 0.12, 0.26]);
		add(g, ball(0.16), C.lime, [0.5, 0.0, 0.26]); add(g, ball(0.16), C.coral, [0.88, 0.0, 0.26]); add(g, ball(0.16), C.cobalt, [0.69, 0.3, 0.26]);
		[-0.25, 0.25].forEach((x) => { add(g, disc(0.2, 0.2, 0.06), C.ink, [x, -0.3, 0.3], [H, 0, 0]); });
	},
	coins(g) { [C.gold, C.gold, C.coral, C.gold].forEach((c, i) => add(g, disc(0.85, 0.34, 0.1), c, [[0, 0.1, -0.08, 0.05][i] - 0.25, -0.85 + i * 0.36, 0])); add(g, disc(0.7, 0.28, 0.1), C.gold, [0.85, -0.3, 0.55], [1.2, 0, -0.4]); },
	bubble(g) { add(g, box(2.1, 1.4, 0.6, 0.3), C.cobalt, [0, 0.2, 0]); add(g, new THREE.ConeGeometry(0.3, 0.7, 24), C.cobalt, [-0.5, -0.7, 0], [Math.PI, 0, 0.35]); [-0.55, 0, 0.55].forEach((x, i) => add(g, ball(0.19), [C.lime, C.white, C.coral][i], [x, 0.2, 0.3])); },
	bricks(g) { const b = box(1.1, 0.5, 0.8, 0.09); ([[-0.58, -0.72], [0.58, -0.72], [0, -0.18], [-0.58, 0.36]] as const).forEach(([x, y], i) => add(g, b, i === 3 ? C.lime : C.coral, [x, y, 0])); add(g, b, C.coral, [0.75, 0.62, 0.1], [0, 0.3, 0.35]); },
	crate(g) { add(g, box(1.8, 1.5, 1.8, 0.12), C.cobalt, [0, -0.2, 0]); add(g, box(1.95, 0.4, 1.95, 0.12), C.lime, [0, 0.62, 0]); add(g, box(0.34, 1.52, 1.84, 0.04), C.lime, [0, -0.2, 0]); add(g, ring(0.3, 0.1), C.coral, [-0.28, 1.0, 0], [0, 0, 0.4]); add(g, ring(0.3, 0.1), C.coral, [0.28, 1.0, 0], [0, 0, -0.4]); },
	candles(g) { ([[C.coral, -0.95, 0.3, 0.6], [C.lime, 0, -0.25, 0.72], [C.lime, 0.98, 0.35, 0.66]] as const).forEach(([c, x, y, s]) => { const k = candle(c); k.position.set(x, y, 0); k.scale.setScalar(s); g.add(k); }); },
};

export const NAMES = Object.keys(make);
export function build(name: string) {
	const g = new THREE.Group();
	(make[name] ?? make.candles)(g);
	return g;
}

/** Ракурс предмета в покое: чуть сверху и сбоку. */
export const REST = { x: 0.3, y: -0.5 };
export function objectCamera() {
	const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
	cam.position.z = 7.2;
	return cam;
}
