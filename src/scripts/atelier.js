// Мастерская предметов: один WebGL на все предметы страницы. Каждый рисуется по очереди и копируется в свой холст.
// Приём, свет и материалы взяты с сайта MOOD (primeson-site, v2/assets/3d), палитра наша: чёрный лак, янтарь, зелёный и красный свечей.
import * as T from 'three';
import { BUILD } from './objects.js';

const Q = Math.PI / 2, FOV = Math.tan(12 * Math.PI / 180), FIT = 1.6, BLEED = 0.14, K = 1 + 2 * BLEED;
export const FLOOR = -1.12;

function studio() {
	const R = new T.WebGLRenderer({ antialias: true, alpha: true }), lite = matchMedia('(max-width:760px)').matches || matchMedia('(pointer:coarse)').matches;
	R.setPixelRatio(1);
	R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
	R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
	const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 0.1, 60);

	// Тёмная комната с яркими софтбоксами: от них бегут блики по лаку
	const room = new T.Scene();
	room.background = new T.Color('#050507');
	const panel = (w, h, color, p, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(p), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
	panel(7, 1.6, '#ffffff', 9, 0, 8, 3); panel(1.1, 8, '#8fa6e0', 8, -8, 1, 2); panel(1.1, 8, '#f2b86f', 10, 8, 0, 1);
	panel(9, 0.8, '#e07f45', 5, 0, -7, 3); panel(3.4, 3.4, '#ffffff', 2.6, -3.5, 4, 8); panel(10, 0.6, '#ffffff', 3, 0, 3, -9);
	const pm = new T.PMREMGenerator(R);
	scene.environment = pm.fromScene(room, 0.03).texture;
	pm.dispose();
	const key = new T.DirectionalLight('#fff4e6', 1.7), la = new T.PointLight('#8fa6e0', 12, 9, 2), lb = new T.PointLight('#ffa458', 14, 9, 2);
	key.position.set(-2.5, 5, 5); la.position.set(-3, 0.4, 1.6); lb.position.set(3, -0.8, 1.8);
	key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 768 : 1024);
	key.shadow.radius = 4; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.012;
	Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 14 });
	scene.add(key, la, lb);

	const shell = new T.MeshPhysicalMaterial({ color: '#08080c', metalness: 0.15, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.45, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 420] });
	const metal = new T.MeshPhysicalMaterial({ color: '#d9a066', metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1 });
	// Горизонтальные площадки: матовее, иначе в них целиком отражается верхний софтбокс
	const deck = new T.MeshPhysicalMaterial({ color: '#0b0a10', roughness: 0.4, envMapIntensity: 0.14, specularIntensity: 0.4, clearcoat: 0.15, clearcoatRoughness: 0.3 });
	const paints = new Map();
	const S = { T, R, scene, cam, lite, shell, metal, deck, Q, FLOOR };
	S.candy = (c) => { if (!paints.has(c)) paints.set(c, new T.MeshPhysicalMaterial({ color: c, metalness: 0.5, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 })); return paints.get(c); };
	S.arc = (cx, cy, r, a, b, k = 6) => Array.from({ length: k + 1 }, (_, i) => { const t = a + (b - a) * i / k; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
	S.lathe = (pts, seg = lite ? 64 : 110) => new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg);
	S.smooth = (pts, n = 60) => new T.CatmullRomCurve3(pts.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'centripetal').getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
	/** Диск толщиной h с круглыми краями, низ на y = 0 */
	S.disc = (r, h, b = Math.min(0.05, h / 2.01)) => S.lathe([[0, 0], [r - b, 0], ...S.arc(r - b, b, b, -Q, 0), ...S.arc(r - b, h - b, b, 0, Q), [0, h]]);
	S.ball = (r) => new T.SphereGeometry(r, lite ? 24 : 36, lite ? 16 : 26);
	S.rod = (r, h) => new T.CylinderGeometry(r, r, h, 24);
	/** Плита со скруглением r, толщина d по z */
	S.slab = (w, h, r, d, b = 0.025) => {
		const W = w / 2 - b - (r = Math.max(0.001, r - b)), H = h / 2 - b - r, s = new T.Shape();
		s.absarc(W, -H, r, -Q, 0); s.absarc(W, H, r, 0, Q); s.absarc(-W, H, r, Q, 2 * Q); s.absarc(-W, -H, r, 2 * Q, 3 * Q);
		return new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 12 }).translate(0, 0, b - d / 2);
	};
	S.put = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
	S.group = (p, x = 0, y = 0, z = 0) => { const g = new T.Group(); p.add(g); return S.put(g, x, y, z); };
	S.mesh = (p, g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, typeof m === 'string' ? S.candy(m) : m); o.castShadow = o.receiveShadow = true; p.add(o); return S.put(o, x, y, z); };
	/** Кольцо в плоскости пола */
	S.ring = (p, r, w, y = 0, m = metal) => { const o = S.mesh(p, new T.TorusGeometry(r, w, 12, lite ? 72 : 120).rotateX(Q), m, 0, y); o.castShadow = false; return o; };
	/** Стекло двумя слоями: задняя стенка до содержимого, передняя после. Прибавляет к картинке только блики */
	S.glass = (p, g, x, y, z) => [[T.BackSide, 1], [T.FrontSide, 6]].map(([side, order]) => { const o = S.mesh(p, g, new T.MeshPhysicalMaterial({ color: '#17141d', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side }), x, y, z); o.castShadow = o.receiveShadow = false; o.renderOrder = order; return o; });
	/** Много одинаковых деталей: set(i, x, y, z, размер) */
	S.many = (p, g, m, n, color) => {
		const o = new T.InstancedMesh(g, typeof m === 'string' ? S.candy(m) : m, n), M = new T.Matrix4(), c = new T.Color();
		o.castShadow = o.receiveShadow = true; o.frustumCulled = false; p.add(o);
		o.set = (i, x, y, z, s = 1) => { M.makeScale(s, s, s).setPosition(x, y, z); o.setMatrixAt(i, M); o.instanceMatrix.needsUpdate = true; };
		o.tint = (i, h) => { o.setColorAt(i, c.set(h)); o.instanceColor.needsUpdate = true; };
		for (let i = 0; i < n; i++) { o.set(i, 0, -99, 0); if (color) o.tint(i, color(i)); }
		return o;
	};
	/** Подшипник: две обоймы и шарики, ось z */
	S.bearing = (p, n = 16, colors = ['#f2b86f', '#f2b86f', '#e07f45']) => {
		const g = S.group(p), H = 0.15, c = 0.04;
		const out = S.mesh(g, S.lathe([[1.1, -H], ...S.arc(1.25 - c, -H + c, c, -Q, 0), ...S.arc(1.25 - c, H - c, c, 0, Q), [1.1, H], [1.13, 0], [1.1, -H]]).rotateX(Q), shell), inn = S.mesh(g, S.lathe([[0.9, -H], [0.87, 0], [0.9, H], ...S.arc(0.765 + c, H - c, c, Q, 2 * Q), ...S.arc(0.765 + c, -H + c, c, 2 * Q, 3 * Q), [0.9, -H]]).rotateX(Q), metal);
		const b = S.many(g, S.ball(0.112), S.candy('#ffffff'), n, (i) => colors[i % colors.length]);
		g.turn = (a) => { for (let i = 0; i < n; i++) { const t = a + i / n * 4 * Q; b.set(i, Math.cos(t), Math.sin(t), 0); } out.rotation.z = a * 0.35; inn.rotation.z = -a * 0.6; };
		g.turn(0);
		return g;
	};
	/** Свеча графика: тело высотой h и тени */
	S.candle = (p, color, h, w = 0.24, up = 0.14, down = 0.14, x = 0, y = 0, z = 0) => { const g = S.group(p, x, y, z); S.mesh(g, S.slab(w, h, Math.min(0.05, w / 3), w, 0.02), color); S.mesh(g, S.rod(w * 0.09, h + up + down), metal, 0, (up - down) / 2); return g; };

	// Общая подставка с янтарным кантом и засечками
	const ped = S.group(scene, 0, FLOOR), r = 1.3, h = 0.2;
	S.mesh(ped, S.lathe([[0, -h], [r - 0.04, -h], ...S.arc(r - 0.05, -h + 0.05, 0.05, -Q, 0, 4), ...S.arc(r - 0.07, -0.07, 0.07, 0, Q, 5), [r * 0.88, 0], [r * 0.86, -0.02]]), shell);
	S.mesh(ped, new T.CircleGeometry(r * 0.862, 96).rotateX(-Q), deck, 0, -0.02);
	S.ring(ped, r * 0.87, 0.013);
	const tick = new T.InstancedMesh(new T.BoxGeometry(0.006, h * 0.3, 0.006), metal, 120), o = new T.Object3D();
	for (let i = 0; i < 120; i++) { const a = i / 60 * Math.PI; o.position.set(Math.sin(a) * r, -h * 0.55, Math.cos(a) * r); o.rotation.y = a; o.scale.y = i % 10 ? 0.55 : 1; o.updateMatrix(); tick.setMatrixAt(i, o.matrix); }
	ped.add(tick);
	S.rig = S.group(scene); S.rig.add(ped);
	return S;
}

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
let S = null;
const made = new Map(), dir = new T.Vector3();
/** Предмет строится один раз и доводится до выразительного момента rest */
function make(name) {
	S ??= studio();
	if (made.has(name)) return made.get(name);
	const g = S.group(S.rig), b = { g, dir: [0.3, 0.32, 1], at: -0.22, rest: 0, ...BUILD[name](S, g) };
	for (let t = 0; t < b.rest; t += 1 / 30) b.tick(t, 1 / 30);
	g.visible = false; made.set(name, b);
	return b;
}

/** Рисует предмет в холст w×h. Холст больше блока на поля BLEED, чтобы предмет не обрезался. */
function paint(it) {
	const { b, cv } = it, w = cv.width, h = cv.height;
	if (!w || !h) return;
	for (const x of made.values()) x.g.visible = x === b;
	b.tick(it.t, it.dt); it.dt = 0;
	S.rig.rotation.set(it.my * 0.1, it.mx, 0);
	const { cam, R } = S, fw = w / K, fh = h / K, size = R.domElement;
	cam.aspect = fw / fh;
	cam.position.copy(dir.set(...b.dir).normalize()).multiplyScalar(FIT / FOV / Math.min(1, cam.aspect)); cam.position.y += b.at; cam.lookAt(0, b.at, 0);
	cam.setViewOffset(fw, fh, -BLEED * fw, -BLEED * fh, w, h);
	if (size.width < w || size.height < h) R.setSize(Math.max(size.width, w), Math.max(size.height, h), false);
	R.setScissorTest(true); R.setViewport(0, 0, w, h); R.setScissor(0, 0, w, h);
	R.render(S.scene, cam);
	it.x2.clearRect(0, 0, w, h);
	it.x2.drawImage(size, 0, size.height - h, w, h, 0, 0, w, h);
}

const canvas = () => { const cv = document.createElement('canvas'); return { cv, x2: cv.getContext('2d') }; };

/** Кадр для картинки-заглушки (tools/objects.mjs) */
export function shoot(name, px) {
	const it = { ...canvas(), b: make(name), t: 0, dt: 0, mx: -0.12, my: 0 }, out = canvas();
	it.t = it.b.rest; it.cv.width = it.cv.height = Math.round(px * K);
	S.R.setSize(it.cv.width, it.cv.height, false); paint(it);
	out.cv.width = out.cv.height = px;
	out.x2.drawImage(it.cv, -Math.round(px * BLEED), -Math.round(px * BLEED));
	return out.cv.toDataURL('image/png');
}

export function initObjects(els) {
	const items = els.map((el, i) => {
		const it = { ...canvas(), el, i, b: null, t: 0, dt: 0, acc: 0, mx: 0, my: 0, px: 0, py: 0, seen: false };
		Object.assign(it.cv.style, { inset: 'auto', left: -BLEED * 100 + '%', top: -BLEED * 100 + '%', width: K * 100 + '%', height: K * 100 + '%', maxWidth: 'none' });
		const hit = el.closest('a') ?? el;
		if (matchMedia('(hover:hover)').matches) {
			hit.addEventListener('pointermove', (e) => { const r = hit.getBoundingClientRect(); it.px = (e.clientX - r.left) / r.width * 2 - 1; it.py = (e.clientY - r.top) / r.height * 2 - 1; }, { passive: true });
			hit.addEventListener('pointerleave', () => { it.px = it.py = 0; });
		}
		return it;
	});
	const of = (el) => items.find((x) => x.el === el);
	let dpr = Math.min(devicePixelRatio || 1, 2), raf = 0, last = 0, n = 0, slow = 0;
	const fit = (it) => { const px = Math.round(it.el.clientWidth * K * dpr); if (px && it.cv.width !== px) it.cv.width = it.cv.height = px; };
	function start(it) {
		it.b = make(it.el.dataset.obj); it.t = it.b.rest; fit(it); paint(it);
		it.el.append(it.cv); it.el.classList.add('live');
	}
	function frame(now) {
		raf = 0;
		const dt = Math.max(0, Math.min(0.05, (now - last) / 1000 || 0.016)), vis = items.filter((x) => x.seen);
		last = now; n++;
		for (const it of vis) {
			it.acc += dt;
			// Рядом много предметов: рисуем через кадр
			if (vis.length > 2 && (it.i + n) % 2) continue;
			if (!it.b) { start(it); break; }
			const d = it.acc, f = 1 - Math.exp(-d * 5), r = it.el.getBoundingClientRect(); it.acc = 0; it.dt = d; it.t += d;
			// Поворот за прокруткой и курсором, плюс медленное покачивание
			const turn = (0.5 - (r.top + r.height / 2) / innerHeight) * 0.7 + it.px * 0.3 + Math.sin(it.t * 0.5) * 0.1;
			it.mx += (turn - it.mx) * f; it.my += (it.py - it.my) * f;
			paint(it);
		}
		slow = slow * 0.95 + dt * 0.05;
		if (n > 80 && slow > 0.026 && dpr > 1) { dpr = Math.max(1, dpr * 0.8); items.forEach((x) => x.b && fit(x)); n = slow = 0; }
		wake();
	}
	function wake() { if (!raf && !document.hidden && items.some((x) => x.seen)) { if (performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(frame); } }
	if (calm) return;
	const near = new IntersectionObserver((es) => { for (const e of es) of(e.target).seen = e.isIntersecting; wake(); }, { rootMargin: '60px' });
	items.forEach((x) => near.observe(x.el));
	new ResizeObserver(() => items.forEach((x) => x.b && fit(x))).observe(document.documentElement);
	document.addEventListener('visibilitychange', wake);
}
