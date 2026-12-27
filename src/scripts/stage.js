// Студия для предметов сайта: рендер, софтбоксы, материалы, сон вне экрана.
// Основа взята из сайта MOOD (primeson-site, v2/assets/3d/kit.js), палитра наша: чёрный лак и янтарь.
import * as T from 'three';

const Q = Math.PI / 2;
export const AMBER = '#f2b86f', COPPER = '#e07f45', UP = '#48b795', DOWN = '#e0583f';

export function makeStage(el, { fov = 24, fit = [3, 3], dir = [0, 0.2, 1], at = [0, 0, 0], bleed = 0.12 } = {}) {
	const lite = matchMedia('(max-width:760px)').matches || matchMedia('(pointer:coarse)').matches;
	const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
	const R = new T.WebGLRenderer({ antialias: true, alpha: true });
	let dpr = Math.min(devicePixelRatio || 1, 2);
	R.setPixelRatio(dpr);
	R.toneMapping = T.ACESFilmicToneMapping;
	R.toneMappingExposure = 1.12;
	R.shadowMap.enabled = true;
	R.shadowMap.type = T.PCFShadowMap;
	const cv = R.domElement;
	cv.setAttribute('aria-hidden', 'true');
	// Холст больше блока на долю bleed: предмет не обрезается краем
	Object.assign(cv.style, { position: 'absolute', top: -bleed * 100 + '%', height: 100 + bleed * 200 + '%', maxWidth: 'none', pointerEvents: 'none' });
	el.style.touchAction = 'pan-y';
	el.appendChild(cv);
	const scene = new T.Scene(), cam = new T.PerspectiveCamera(fov, 1, 0.1, 60);

	// Тёмная комната с яркими софтбоксами: от них бегут блики по лаку
	const room = new T.Scene();
	room.background = new T.Color('#050507');
	const panel = (w, h, color, p, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(p), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
	panel(7, 1.6, '#ffffff', 9, 0, 8, 3); panel(1.1, 8, '#8fa6e0', 8, -8, 1, 2); panel(1.1, 8, AMBER, 10, 8, 0, 1);
	panel(9, 0.8, COPPER, 5, 0, -7, 3); panel(3.4, 3.4, '#ffffff', 2.6, -3.5, 4, 8); panel(10, 0.6, '#ffffff', 3, 0, 3, -9);
	const pm = new T.PMREMGenerator(R);
	scene.environment = pm.fromScene(room, 0.03).texture;
	pm.dispose();
	const key = new T.DirectionalLight('#fff4e6', 1.7), la = new T.PointLight('#8fa6e0', 12, 9, 2), lb = new T.PointLight('#ffa458', 14, 9, 2);
	key.position.set(-2.5, 5, 5); la.position.set(-3, 0.4, 1.6); lb.position.set(3, -0.8, 1.8);
	key.castShadow = true;
	key.shadow.mapSize.setScalar(lite ? 768 : 1536);
	key.shadow.radius = 4; key.shadow.bias = -0.0005; key.shadow.normalBias = 0.012;
	Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 14 });
	scene.add(key, la, lb);

	const shell = new T.MeshPhysicalMaterial({ color: '#08080c', metalness: 0.15, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.45, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 420] });
	const metal = new T.MeshPhysicalMaterial({ color: '#d9a066', metalness: 1, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.1 });
	const candy = (c) => new T.MeshPhysicalMaterial({ color: c, metalness: 0.5, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
	// Горизонтальные площадки: матовее, иначе в них целиком отражается верхний софтбокс
	const deck = new T.MeshPhysicalMaterial({ color: '#0b0a10', roughness: 0.4, envMapIntensity: 0.14, specularIntensity: 0.4, clearcoat: 0.15, clearcoatRoughness: 0.3 });
	const S = { T, scene, cam, el, lite, calm, shell, metal, candy, deck, step: null };

	let raf = 0, last = 0, seen = false, slow = 0, n = 0;
	const draw = () => R.render(scene, cam);
	function frame(now) {
		raf = 0;
		const dt = Math.max(0, Math.min(0.04, (now - last) / 1000 || 0.016));
		last = now;
		const busy = S.step?.(dt);
		draw();
		// Не успеваем: рисуем чуть мельче, движение остаётся плавным
		slow = slow * 0.95 + dt * 0.05;
		if (++n > 80 && slow > 0.024 && dpr > 1) { dpr = Math.max(1, dpr * 0.8); R.setPixelRatio(dpr); size(); draw(); n = slow = 0; }
		if (busy) S.wake();
	}
	S.wake = () => { if (!raf && seen && !document.hidden) { if (performance.now() - last > 100) last = performance.now(); raf = requestAnimationFrame(frame); } };
	function size() {
		const w = el.clientWidth, h = el.clientHeight, r = el.getBoundingClientRect(), page = document.documentElement.clientWidth;
		if (!w || !h) return;
		const b = Math.max(0, Math.min(bleed, r.left / w, (page - r.right) / w)), J = 1 + 2 * b, K = 1 + 2 * bleed;
		cv.style.left = -b * 100 + '%'; cv.style.width = J * 100 + '%';
		R.setSize(w * J, h * K, false);
		cam.aspect = w / h;
		cam.setViewOffset(w, h, -b * w, -bleed * h, w * J, h * K);
		// Камера сама отходит так, чтобы сцена fit помещалась в любой блок
		const k = Math.tan(fov * Math.PI / 360), d = Math.max(fit[1] / 2 / k, fit[0] / 2 / (k * cam.aspect));
		cam.position.set(...at).addScaledVector(new T.Vector3(...dir).normalize(), d);
		cam.lookAt(...at);
	}
	S.start = () => {
		size(); S.step?.(0); draw();
		new ResizeObserver(() => { size(); draw(); S.wake(); }).observe(el);
		new IntersectionObserver((e) => { seen = e.at(-1).isIntersecting; S.wake(); }).observe(el);
		document.addEventListener('visibilitychange', S.wake);
	};

	S.lathe = (pts, seg = lite ? 80 : 140) => new T.LatheGeometry(pts.map((p) => new T.Vector2(p[0], p[1])), seg);
	S.arc = (cx, cy, r, a, b, k = 7) => Array.from({ length: k + 1 }, (_, i) => { const t = a + (b - a) * i / k; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
	S.mesh = (p, g, m, cast = true) => { const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = cast; p.add(o); return o; };
	S.ring = (p, r, w, y = 0, m = metal) => { const o = S.mesh(p, new T.TorusGeometry(r, w, 12, lite ? 80 : 130).rotateX(Q), m, false); o.position.y = y; return o; };
	// Стекло двумя слоями: задняя стенка рисуется до содержимого, передняя после. Прибавляет к картинке только блики
	S.glass = (p, g) => [[T.BackSide, 1], [T.FrontSide, 6]].forEach(([side, order]) => { const o = S.mesh(p, g, new T.MeshPhysicalMaterial({ color: '#17141d', roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side }), false); o.renderOrder = order; });
	// Круглая подставка с янтарным кантом и засечками
	S.pedestal = (p, r, y, h = 0.22) => {
		const g = new T.Group(); g.position.y = y; p.add(g);
		S.mesh(g, S.lathe([[0, -h], [r - 0.04, -h], ...S.arc(r - 0.05, -h + 0.05, 0.05, -Q, 0, 4), ...S.arc(r - 0.07, -0.07, 0.07, 0, Q, 5), [r * 0.88, 0], [r * 0.86, -0.02]]), shell);
		S.mesh(g, new T.CircleGeometry(r * 0.862, 96).rotateX(-Q), deck).position.y = -0.02;
		S.ring(g, r * 0.87, 0.014);
		const tick = new T.InstancedMesh(new T.BoxGeometry(0.006, h * 0.3, 0.006), metal, 120), o = new T.Object3D();
		for (let i = 0; i < 120; i++) { const a = i / 60 * Math.PI; o.position.set(Math.sin(a) * r, -h * 0.55, Math.cos(a) * r); o.rotation.y = a; o.scale.y = i % 10 ? 0.55 : 1; o.updateMatrix(); tick.setMatrixAt(i, o.matrix); }
		g.add(tick);
		return g;
	};
	return S;
}
