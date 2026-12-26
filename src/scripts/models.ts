// Материалы, свет и набор 3D-предметов сайта: камень с трещинами, тёмная бронза, стекло. Те же материалы, что у свечей первого экрана. Каждый предмет вписан примерно в радиус 1,3.
// Используются в сценах главной, в заголовках страниц и для картинок-заглушек (npm run objects).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const GROUND = '#0c0d14';

/** Студийный свет: тёмная комната и длинные софтбоксы. Именно они дают металлу бегущие блики. */
export function studio(renderer: THREE.WebGLRenderer, scene: THREE.Scene, intensity = 1, front = 1) {
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const room = new THREE.Scene();
	room.background = new THREE.Color(0x0b0c14);
	const panel = (w: number, h: number, p: [number, number, number], color: number, k: number) => {
		const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
		m.position.set(...p); m.lookAt(0, 0, 0);
		room.add(m);
	};
	panel(3, 14, [-9, 3, 5], 0x8fa8dc, 5);
	panel(1.2, 14, [9, 2, 6], 0xffb866, 13);
	panel(12, 3, [0, 10, 1], 0xa9b8e0, 3.4);
	panel(2, 10, [5, 2, -10], 0xffa858, 9);
	panel(8, 1, [0, -8, 6], 0x6a4a80, 1);
	// Мягкий свет от зрителя: без него плоские грани, повёрнутые к камере, отражают темноту
	panel(16, 9, [-3, 5, 12], 0xb9b4d8, .5 * front);
	panel(14, 5, [4, -5, 12], 0xe09a60, 0.3 * front);
	const pm = new THREE.PMREMGenerator(renderer);
	scene.environment = pm.fromScene(room, 0.015).texture;
	scene.environmentIntensity = intensity;
	pm.dispose();
	const key = new THREE.DirectionalLight(0xffcf9a, 1.3);
	key.position.set(-4, 8, 7);
	scene.add(key);
	return key;
}

/** Камень и карта его светящихся трещин, считается один раз на лету. */
function marble(base: [number, number, number], cloud: [number, number, number], S = 320) {
	const g = new Float32Array(65536);
	let seed = 7;
	for (let i = 0; i < g.length; i++) g[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
	const noise = (x: number, y: number) => {
		const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
		const at = (i: number, j: number) => g[((j & 255) << 8) | (i & 255)];
		return (at(xi, yi) * (1 - a) + at(xi + 1, yi) * a) * (1 - b) + (at(xi, yi + 1) * (1 - a) + at(xi + 1, yi + 1) * a) * b;
	};
	const fbm = (x: number, y: number) => { let s = 0, k = 0.5; for (let o = 0; o < 5; o++) { s += noise(x, y) * k; x *= 2.03; y *= 2.03; k /= 2; } return s; };
	const cv = document.createElement('canvas');
	cv.width = cv.height = S;
	const hot = document.createElement('canvas');
	hot.width = hot.height = S;
	const ctx = cv.getContext('2d')!, im = ctx.createImageData(S, S), hc = hot.getContext('2d')!, hi = hc.createImageData(S, S);
	for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
		const X = (x / S) * 4, Y = (y / S) * 4;
		const wx = fbm(X + 3, Y), wy = fbm(X, Y + 9), n = fbm(X + wx * 3, Y + wy * 3);
		// Редкие трещины: тонкая линия и мягкий ореол, идут в карту свечения
		const d = Math.abs(n - 0.5), some = Math.max(0, Math.min(1, (fbm(X * 0.9 + 20, Y * 0.9) - 0.47) * 9)), v = (Math.max(0, 1 - d * 60) + 0.22 * Math.max(0, 1 - d * 14) ** 2) * some;
		const c = Math.max(0, n - 0.32) * 1.6, i = (y * S + x) * 4;
		for (let k = 0; k < 3; k++) im.data[i + k] = Math.min(255, base[k] + (cloud[k] - base[k]) * c);
		hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = Math.min(255, v * 255);
		im.data[i + 3] = hi.data[i + 3] = 255;
	}
	ctx.putImageData(im, 0, 0);
	hc.putImageData(hi, 0, 0);
	const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; return t; };
	return { map: tex(cv), emissiveMap: tex(hot) };
}

type Mat = 'gold' | 'satin' | 'stone' | 'ember' | 'glass';
const cache = new Map<Mat, THREE.Material>();
export function mat(name: Mat): THREE.Material {
	let m = cache.get(name);
	if (m) return m;
	if (name === 'gold') m = new THREE.MeshStandardMaterial({ color: '#b07a48', metalness: 1, roughness: 0.3 });
	else if (name === 'satin') m = new THREE.MeshStandardMaterial({ color: '#5b4a4a', metalness: 1, roughness: 0.45 });
	else if (name === 'stone') m = new THREE.MeshPhysicalMaterial({ ...marble([12, 46, 40], [40, 122, 100]), emissive: '#3fe0ae', emissiveIntensity: 1.5, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.25 });
	else if (name === 'ember') m = new THREE.MeshPhysicalMaterial({ ...marble([78, 16, 14], [170, 48, 36]), emissive: '#ff6a2c', emissiveIntensity: 1.8, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25 });
	else m = new THREE.MeshPhysicalMaterial({ color: '#ffd9ac', transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
	cache.set(name, m);
	return m;
}

type V3 = [number, number, number];
const H = Math.PI / 2;
export const box = (w: number, h: number, d: number, r = 0.03) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
const ball = (r: number) => new THREE.SphereGeometry(r, 48, 32);
const rod = (r: number, len: number) => new THREE.CylinderGeometry(r, r, len, 32);
const ring = (R: number, r: number) => new THREE.TorusGeometry(R, r, 20, 96);
const lathe = (pts: [number, number][], smooth = false) => {
	const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
	return new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(v).getPoints(70) : v, 72);
};
/** Диск с тонкой фаской */
const disc = (r: number, h: number, b = 0.03) => lathe([[0, -h / 2], [r - b, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, -h / 2 + b], [r, h / 2 - b], [r, h / 2 - b], [r - b, h / 2], [r - b, h / 2], [0, h / 2]]);

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, m: Mat, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 = [1, 1, 1]) {
	const x = new THREE.Mesh(geo, mat(m));
	x.position.set(...p); x.rotation.set(...r); x.scale.set(...s);
	g.add(x);
	return x;
}

/** Свеча графика: h это тело, up и down длина теней. */
export function candle(m: Mat, h: number, up = 0.5, down = 0.5, w = 0.8) {
	const g = new THREE.Group();
	add(g, box(w, h, w, 0.035), m);
	add(g, rod(0.035, up), 'gold', [0, h / 2 + up / 2, 0]);
	add(g, rod(0.035, down), 'gold', [0, -h / 2 - down / 2, 0]);
	return g;
}

/** Плавный ход 0..1 на отрезке a..b */
const span = (a: number, b: number, k: number) => { const x = Math.min(1, Math.max(0, (k - a) / (b - a))); return x * x * (3 - 2 * x); };
const chessBase: [number, number][] = [[0, -1.25], [0.72, -1.25], [0.74, -1.1], [0.66, -1.0], [0.62, -0.92], [0.5, -0.84], [0.34, -0.6], [0.24, -0.1]];
const make: Record<string, (g: THREE.Group) => void> = {
	candles(g) { ([['ember', -0.85, -0.1, 1.0], ['stone', 0, -0.25, 1.35], ['stone', 0.85, 0.3, 1.1]] as const).forEach(([m, x, y, h]) => { const c = candle(m, h, 0.45, 0.4, 0.52); c.position.set(x, y, 0); g.add(c); }); },
	book(g) {
		const leaf = (m: Mat, w: number, d: number, z: number) => { const h = new THREE.Group(); h.position.set(-0.78, 0, z); g.add(h); return { h, page: add(h, box(w, m === 'stone' ? 2.1 : 1.96, d, 0.01), m, [w / 2, 0, 0]) }; };
		add(g, box(1.6, 2.1, 0.1, 0.02), 'stone', [0, 0, -0.24]); add(g, box(0.1, 2.1, 0.58, 0.02), 'stone', [-0.78, 0, 0]);
		add(g, box(1.48, 1.96, 0.3, 0.01), 'satin', [0.01, 0, -0.04]);
		// На развороте: рельефный график
		([[-0.42, -0.35, 0.5, 'ember'], [-0.08, -0.3, 0.36, 'stone'], [0.24, 0.02, 0.6, 'stone'], [0.54, 0.38, 0.5, 'gold']] as const).forEach(([x, y, h, m]) => { const c = candle(m, h, 0.16, 0.16, 0.17); c.scale.z = 0.35; c.position.set(x, y, 0.13); g.add(c); });
		const leaves = [0, 1, 2, 3].map((i) => leaf('satin', 1.44, 0.012, 0.13 + i * 0.022).h);
		const { h: cover } = leaf('stone', 1.6, 0.1, 0.24), f = 0.057;
		[0.9, -0.9].forEach((y) => add(cover, box(1.3, 0.018, 0.012, 0.004), 'gold', [0.78, y, f])); [-0.65, 0.65].forEach((x) => add(cover, box(0.018, 1.8, 0.012, 0.004), 'gold', [0.78 + x, 0, f]));
		const c = candle('gold', 0.55, 0.22, 0.22, 0.16); c.scale.z = 0.2; c.position.set(0.78, 0, f); cover.add(c);
		g.userData.pose = (k: number) => { cover.rotation.y = -2.55 * span(0, 0.8, k); leaves.forEach((l, i) => { l.rotation.y = -(2.3 - (3 - i) * 0.16) * span(0.1 + (3 - i) * 0.07, 0.85 + (3 - i) * 0.05, k); }); const o = span(0, 0.8, k); g.position.x = 0.42 * o; g.userData.size = 1 - 0.2 * o; };
	},
	hourglass(g) {
		const b = new THREE.Group(); g.add(b);
		[-1, 1].forEach((s) => { add(b, disc(0.86, 0.14), 'gold', [0, s * 1.2, 0]); add(b, disc(0.74, 0.08), 'stone', [0, s * 1.08, 0]); });
		for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; add(b, rod(0.045, 2.2), 'gold', [Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72]); }
		// Песок: после переворота верхний тает, нижний растёт
		const cone = new THREE.ConeGeometry(0.5, 0.6, 48), from = add(b, cone, 'gold'), to = add(b, cone, 'gold', [0, 0, 0], [Math.PI, 0, 0]), flow = add(b, rod(0.012, 0.95), 'gold', [0, 0.42, 0]);
		add(b, lathe([[0.12, -1.03], [0.55, -0.92], [0.6, -0.6], [0.36, -0.22], [0.06, 0], [0.36, 0.22], [0.6, 0.6], [0.55, 0.92], [0.12, 1.03]], true), 'glass');
		g.userData.pose = (k: number) => {
			const turn = span(0, 0.45, k), run = Math.min(1, Math.max(0, (k - 0.42) / 0.58)), a = Math.cbrt(Math.max(0.001, 1 - run * 0.9)), z = Math.cbrt(Math.max(0.001, run * 0.9));
			b.rotation.z = Math.PI * turn; from.scale.setScalar(a); from.position.y = (turn < 1 ? -0.4 + 0.34 * turn : -0.06) - 0.3 * a; to.scale.set(z * 1.1, z * 0.8, z * 1.1); to.position.y = 1.02 - 0.24 * z; flow.visible = run > 0 && run < 1; to.visible = run > 0;
		};
		g.userData.rest = 0.7;
	},
	king(g) {
		add(g, lathe([...chessBase, [0.22, 0.3], [0.42, 0.38], [0.42, 0.46], [0.26, 0.5], [0.4, 0.86], [0.38, 0.94], [0.12, 1.02], [0, 1.03]]), 'gold');
		add(g, box(0.09, 0.4, 0.09, 0.02), 'gold', [0, 1.2, 0]); add(g, box(0.28, 0.09, 0.09, 0.02), 'gold', [0, 1.23, 0]); add(g, ring(0.705, 0.03), 'stone', [0, -1.1, 0], [H, 0, 0]);
	},
	pawn(g) { const p = add(g, lathe([...chessBase, [0.2, 0.16], [0.4, 0.24], [0.4, 0.32], [0.16, 0.38]]), 'stone'); p.position.y = 0.15; add(g, ball(0.42), 'ember', [0, 0.83, 0]); add(g, ring(0.41, 0.03), 'gold', [0, 0.43, 0], [H, 0, 0]); add(g, ring(0.735, 0.035), 'gold', [0, -0.98, 0], [H, 0, 0]); },
	scales(g) {
		add(g, disc(0.62, 0.12), 'stone', [0, -1.2, 0]); add(g, lathe([[0.2, -1.14], [0.07, -0.9], [0.05, 0.9], [0.09, 0.96], [0, 1.0]]), 'gold'); add(g, ball(0.1), 'gold', [0, 1.08, 0]);
		const b = new THREE.Group(); b.position.y = 0.86; b.rotation.z = -0.1; g.add(b);
		add(b, rod(0.035, 2.3), 'gold', [0, 0, 0], [0, 0, H]);
		[-1, 1].forEach((s) => { const h = new THREE.Group(); h.position.x = s * 1.12; h.rotation.z = 0.1; b.add(h); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; add(h, rod(0.009, 1.12), 'gold', [Math.cos(a) * 0.23, -0.53, Math.sin(a) * 0.23], [Math.sin(a) * -0.42, 0, Math.cos(a) * 0.42]); } add(h, lathe([[0, -1.2], [0.3, -1.14], [0.48, -1.03], [0.46, -1.02], [0.3, -1.1], [0, -1.16]]), 'gold'); add(h, s < 0 ? disc(0.2, 0.2) : box(0.24, 0.26, 0.24), s < 0 ? 'ember' : 'stone', [0, -1.0, 0]); });
	},
	weights(g) { ([[0.5, 1.15, -0.55, 0.15], [0.38, 0.85, 0.5, 0.3], [0.27, 0.58, 0.05, 0.95], [0.18, 0.38, 0.75, 1.0]] as const).forEach(([r, h, x, z]) => { const y = -1 + h / 2; add(g, disc(r, h, 0.05), 'gold', [x, y, z - 0.4]); add(g, rod(r * 0.28, h * 0.22), 'gold', [x, y + h * 0.6, z - 0.4]); add(g, disc(r * 0.52, h * 0.2, 0.03), 'gold', [x, y + h * 0.78, z - 0.4]); }); add(g, box(2.5, 0.16, 1.7, 0.03), 'stone', [0.05, -1.08, 0.1]); },
	die(g) {
		add(g, box(1.55, 1.55, 1.55, 0.12), 'ember');
		const f = 0.775, o = 0.4, pip = new THREE.SphereGeometry(0.13, 24, 16);
		const at = (p: V3, a: number) => add(g, pip, 'gold', p, [0, 0, 0], [a === 0 ? 0.25 : 1, a === 1 ? 0.25 : 1, a === 2 ? 0.25 : 1]);
		([[-o, -o], [o, o], [0, 0], [-o, o], [o, -o]] as const).forEach(([a, b]) => at([a, b, f], 2));
		([[-o, -o], [0, 0], [o, o]] as const).forEach(([a, b]) => { at([f, a, b], 0); at([-f, a, b], 0); });
		([[-o, -o], [o, o]] as const).forEach(([a, b]) => { at([a, f, b], 1); at([a, -f, b], 1); at([a, -b, -f], 2); });
	},
	steps(g) { for (let i = 0; i < 4; i++) { const h = 1.9 - i * 0.48; add(g, box(0.6, h, 1.1, 0.02), 'stone', [-0.93 + i * 0.62, -1.05 + h / 2, 0]); add(g, box(0.6, 0.035, 1.1, 0.01), 'gold', [-0.93 + i * 0.62, -1.03 + h, 0]); } add(g, ball(0.24), 'gold', [0.31, 0.17, 0]); },
	vault(g) {
		// Рама и то, что внутри: видно, когда дверь открыта
		add(g, ring(1.16, 0.09), 'gold', [0, 0, -0.12]); add(g, lathe([[1.12, -0.75], [1.2, -0.7], [1.2, 0], [1.1, 0], [1.1, -0.66], [0, -0.68]]), 'satin', [0, 0, -0.1], [H, 0, 0]);
		([[-0.5, -0.25, 0.5, 'ember'], [0, -0.05, 0.75, 'stone'], [0.5, 0.25, 0.7, 'gold']] as const).forEach(([x, y, h, m]) => { const c = candle(m, h, 0.2, 0.2, 0.3); c.position.set(x, y, -0.45); g.add(c); });
		const door = new THREE.Group(); door.position.x = -1.2; g.add(door); const d = new THREE.Group(); d.position.x = 1.2; door.add(d);
		add(d, disc(1.2, 0.34, 0.06), 'satin', [0, 0, 0.05], [H, 0, 0]); add(d, disc(0.98, 0.1, 0.03), 'stone', [0, 0, 0.23], [H, 0, 0]); add(d, ring(1.0, 0.03), 'gold', [0, 0, 0.25]);
		for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(d, disc(0.05, 0.08, 0.015), 'gold', [Math.cos(a) * 1.1, Math.sin(a) * 1.1, 0.23], [H, 0, 0]); }
		add(d, ring(0.86, 0.035), 'gold', [0, 0, -0.13]); for (let i = 0; i < 4; i++) add(d, rod(0.05, 0.5), 'gold', [Math.cos(i * H) * 0.8, Math.sin(i * H) * 0.8, -0.14], [0, 0, i * H - H]); add(d, disc(0.3, 0.06, 0.02), 'gold', [0, 0, -0.14], [H, 0, 0]);
		const w = new THREE.Group(); d.add(w); add(w, ring(0.46, 0.04), 'gold', [0, 0, 0.47]); add(w, disc(0.14, 0.34, 0.03), 'gold', [0, 0, 0.41], [H, 0, 0]);
		for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; add(w, rod(0.03, 0.62), 'gold', [Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0.47], [0, 0, a - H]); add(w, ball(0.06), 'gold', [Math.cos(a) * 0.63, Math.sin(a) * 0.63, 0.47]); }
		g.userData.pose = (k: number) => { w.rotation.z = -7 * span(0, 0.55, k); const o = span(0.45, 1, k); door.rotation.y = -1.75 * o; g.position.x = 0.62 * o; g.userData.size = 1 - 0.26 * o; };
	},
	key(g) { const k = new THREE.Group(); k.rotation.z = -0.7; g.add(k); add(k, ring(0.42, 0.085), 'gold', [0, 0.82, 0]); add(k, ring(0.2, 0.04), 'gold', [0, 0.82, 0]); add(k, disc(0.14, 0.16), 'stone', [0, 0.82, 0], [H, 0, 0]); add(k, rod(0.085, 1.75), 'gold', [0, -0.5, 0]); [0.3, 0.16].forEach((y) => add(k, disc(0.17, 0.06, 0.02), 'gold', [0, y, 0])); add(k, ball(0.1), 'gold', [0, -1.38, 0]); add(k, box(0.42, 0.13, 0.08), 'gold', [0.24, -1.22, 0]); add(k, box(0.3, 0.13, 0.08), 'gold', [0.18, -0.98, 0]); add(k, box(0.42, 0.1, 0.08), 'gold', [0.24, -0.78, 0]); },
	lens(g) { add(g, ring(0.82, 0.09), 'gold', [-0.25, 0.35, 0]); add(g, disc(0.8, 0.05, 0.02), 'glass', [-0.25, 0.35, 0], [H, 0, 0]); const h = new THREE.Group(); h.position.set(-0.25, 0.35, 0); h.rotation.z = 0.78; g.add(h); add(h, rod(0.06, 0.3), 'gold', [0, -1.0, 0]); add(h, disc(0.13, 0.1), 'gold', [0, -1.16, 0]); add(h, rod(0.115, 0.9), 'stone', [0, -1.65, 0]); add(h, disc(0.13, 0.08), 'gold', [0, -2.13, 0]); const c = candle('gold', 0.42, 0.2, 0.2, 0.2); c.position.set(-0.1, 0.36, -0.15); const d = candle('stone', 0.36, 0.16, 0.2, 0.2); d.position.set(-0.45, 0.28, -0.15); g.add(c, d); },
	armillary(g) { add(g, ball(0.42), 'stone'); ([[1.12, 0, 0], [1.02, H, 0.4], [0.94, H, -0.45], [0.86, 1.2, 1.2]] as const).forEach(([R, x, y]) => add(g, ring(R, 0.035), 'gold', [0, 0, 0], [x, y, 0], [1, 1, 1])); add(g, rod(0.018, 2.6), 'gold', [0, 0, 0], [0, 0, 0.4]); [-1, 1].forEach((s) => add(g, ball(0.06), 'gold', [-s * 0.5, s * 1.19, 0])); },
	stones(g) { ([[0.98, 0.34, 0, -0.9, 'stone'], [0.72, 0.3, 0.1, -0.28, 'ember'], [0.52, 0.24, -0.06, 0.26, 'stone'], [0.3, 0.3, 0.02, 0.8, 'gold']] as const).forEach(([r, h, x, y, m]) => add(g, ball(1), m, [x, y, 0], [0, x * 9, 0], [r, h, r * 0.86])); },
	ingots(g) {
		const s = new THREE.Shape([[-0.5, -0.22], [0.5, -0.22], [0.37, 0.22], [-0.37, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)));
		const b = new THREE.ExtrudeGeometry(s, { depth: 1.7, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 }); b.center();
		add(g, b, 'gold', [-0.56, -0.5, 0]); add(g, b, 'gold', [0.56, -0.5, 0]); add(g, b, 'gold', [0, 0.02, 0]); add(g, box(2.5, 0.14, 2.1, 0.03), 'stone', [0, -0.85, 0]);
	},
	compass(g) {
		add(g, disc(1.15, 0.3, 0.05), 'gold', [0, 0, 0], [H, 0, 0]); add(g, disc(1.0, 0.05, 0.01), 'stone', [0, 0, 0.14], [H, 0, 0]); add(g, ring(1.0, 0.025), 'gold', [0, 0, 0.17]);
		for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, L = i % 6 ? 0.08 : 0.2; add(g, box(L, 0.022, 0.02, 0.004), 'gold', [Math.cos(a) * (0.9 - L / 2), Math.sin(a) * (0.9 - L / 2), 0.175], [0, 0, a]); }
		add(g, new THREE.ConeGeometry(0.11, 0.66, 4), 'gold', [0.23, 0.23, 0.24], [0, 0, -H / 2], [1, 1, 0.3]); add(g, new THREE.ConeGeometry(0.11, 0.66, 4), 'ember', [-0.23, -0.23, 0.24], [0, 0, Math.PI - H / 2], [1, 1, 0.3]); add(g, disc(0.07, 0.1, 0.02), 'gold', [0, 0, 0.26], [H, 0, 0]);
	},
	coin(g) { add(g, disc(1.15, 0.2, 0.04), 'gold', [0, 0, 0], [H, 0, 0]); [1, -1].forEach((s) => { add(g, ring(1.02, 0.03), 'gold', [0, 0, s * 0.1]); add(g, disc(0.94, 0.02, 0.005), 'satin', [0, 0, s * 0.095], [H, 0, 0]); [[-0.36, -0.08, 0.5], [0, 0.02, 0.8], [0.36, 0.18, 0.55]].forEach(([x, y, h]) => { const c = candle('gold', h, 0.18, 0.18, 0.2); c.scale.z = 0.3; c.position.set(x, y, s * 0.11); g.add(c); }); }); },
};

export const NAMES = Object.keys(make);
export function build(name: string) {
	const g = new THREE.Group();
	(make[name] ?? make.candles)(g);
	g.userData.pose?.(g.userData.rest ?? 0);
	return g;
}

/** Ракурс предмета в покое: чуть сверху и сбоку. */
export const REST = { x: 0.26, y: -0.5 };
export function objectCamera() {
	const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
	cam.position.z = 7.4;
	return cam;
}
