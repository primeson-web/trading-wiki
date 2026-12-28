// Сцена «Календаря новостей»: год это дорога, каждая новость это камень на ней. Расстояние между камнями это дни.
// Выбранный камень горит, и чем ближе новость, тем ярче. Камень и свет те же, что у предметов сайта (atelier.js).
import * as T from 'three';
import { softboxes } from './softboxes.js';
import { stoneMaps } from './atelier';
import { warm } from './warm.js';

const LANE = { nfp: -1.8, cpi: -0.6, fed: 0.6, ecb: 1.8 }, DAY = 0.36, TALL = 1.75, FOV = 30, AMBER = new T.Color('#ff9a48');
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

function glowMap() {
	const c = document.createElement('canvas'); c.width = c.height = 128;
	const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
	for (const [k, a] of [[0, 1], [0.2, 0.5], [0.45, 0.15], [0.75, 0.03], [1, 0]]) r.addColorStop(k, `rgba(255,255,255,${a})`);
	g.fillStyle = r; g.fillRect(0, 0, 128, 128);
	return new T.CanvasTexture(c);
}
/** Плита с неровными боками, кверху чуть уже */
function slab() {
	const g = new T.BoxGeometry(0.72, TALL, 0.3, 6, 14, 3), P = g.attributes.position, v = new T.Vector3();
	for (let i = 0; i < P.count; i++) {
		v.fromBufferAttribute(P, i);
		const y = v.y / TALL + 0.5, n = 0.03 * Math.sin(v.y * 7 + v.z * 9) + 0.02 * Math.sin(v.y * 17 + v.x * 8), k = 1 - 0.16 * y * y;
		P.setXYZ(i, v.x * k + n, v.y + TALL / 2 + y * 0.09 * Math.sin(v.x * 6 + 1), v.z * k + n * 0.5);
	}
	g.computeVertexNormals();
	return g;
}

/** news: [{ kind, day }], day считается от начала года, past: уже вышла */
export function calendarScene(host, news, { lite = false, dpr = 1.5, isWide = () => host.clientWidth > 640 } = {}) {
	const R = new T.WebGLRenderer({ antialias: !lite, alpha: true });
	R.setPixelRatio(dpr); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
	host.append(R.domElement);
	const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 0.1, 60), spot = glowMap();
	scene.fog = new T.Fog('#15131b', 7, 24);
	scene.environment = softboxes(R); scene.environmentIntensity = 0.55;
	const key = new T.DirectionalLight('#ffe2c0', 1.3), cold = new T.DirectionalLight('#9fb0ea', 1.5), lamp = new T.PointLight(AMBER, 10, 6, 1.7);
	key.position.set(-3, 5, 6); cold.position.set(4, 3, -5); scene.add(key, cold, lamp);

	const mat = () => new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.62, emissive: AMBER, emissiveIntensity: 0, envMapIntensity: 0.8 });
	const geo = slab(), dim = mat(), hot = mat(), gone = mat(), ground = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, envMapIntensity: 0.25 });
	const stones = news.map((n, i) => {
		const m = new T.Mesh(geo, n.past ? gone : dim);
		m.position.set(LANE[n.kind], 0, -n.day * DAY); m.rotation.y = 0.32 * Math.sin(i * 2.4) + 0.12; scene.add(m);
		return m;
	});
	const floor = new T.Mesh(new T.PlaneGeometry(40, 60).rotateX(-Math.PI / 2), ground); scene.add(floor);
	const glow = (color, size, opacity) => { const s = new T.Sprite(new T.SpriteMaterial({ map: spot, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false })); s.scale.set(size, size, 1); scene.add(s); return s; };
	const halo = glow('#ff8a3c', 4.4, 0.35), pool = new T.Mesh(new T.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: spot, color: '#ff7a2e', blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.4 }));
	pool.position.y = 0.01; scene.add(pool);
	const N = lite ? 40 : 90, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random()]);
	const dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3)), new T.PointsMaterial({ map: spot, color: '#ffae66', size: 0.07, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false }));
	dust.frustumCulled = false; scene.add(dust);

	let ready = false;
	stoneMaps().then((tex) => {
		for (const m of [dim, hot, gone]) { for (const k in tex) { m[k] = tex[k].clone(); m[k].repeat.set(0.45, 0.9); m[k].needsUpdate = true; } m.bumpScale = 2.4; m.needsUpdate = true; }
		ground.map = tex.map.clone(); ground.bumpMap = tex.bumpMap.clone(); ground.bumpScale = 3;
		for (const m of [ground.map, ground.bumpMap]) { m.repeat.set(12, 18); m.needsUpdate = true; }
		ground.needsUpdate = true;
	}).catch(() => {}).then(() => warm(R, [[scene, cam]])).then(() => { ready = true; });

	let W = 0, H = 0, wide = true, t = 0, sel = 0, near = 0.5, px = 0, mx = 0, trip = 1;
	const from = new T.Vector3(), at = new T.Vector3(), goal = new T.Vector3(), v = new T.Vector3();
	function size() {
		const w = host.clientWidth, h = host.clientHeight;
		if (!w || !h || (w === W && h === H)) return;
		W = w; H = h; wide = isWide(); R.setSize(w, h, false); cam.aspect = w / h;
		// На широком экране слева текст, поэтому камень сдвинут вправо
		if (wide) cam.setViewOffset(w, h, -w * 0.2, 0, w, h); else cam.clearViewOffset();
		cam.updateProjectionMatrix();
	}
	function step(dt) {
		size(); if (!W || !ready) return;
		t += dt; trip = Math.min(1, trip + dt / 1.3); mx += (px - mx) * (1 - Math.exp(-dt * 4));
		at.lerpVectors(from, goal, ease(trip));
		const far = wide ? 7.3 : 6.6;
		cam.position.set(at.x * 0.8 + 0.9 + mx * 0.5, 1.75, at.z + far); cam.lookAt(at.x * 0.92 + 0.05, 1.02, at.z);
		const beat = 1 + 0.14 * Math.sin(t * (1.1 + near * 1.6));
		dim.emissiveIntensity = 0.55; hot.emissiveIntensity = (1.6 + near * 3.2) * beat * ease(trip * 1.4);
		lamp.position.set(at.x, 0.9, at.z + 0.9); lamp.intensity = (5 + near * 9) * beat;
		halo.position.set(at.x, 0.95, at.z - 0.35); halo.material.opacity = (0.2 + near * 0.28) * beat;
		pool.position.x = at.x; pool.position.z = at.z; pool.material.opacity = (0.2 + near * 0.3) * beat;
		floor.position.z = at.z - 14; for (const m of [ground.map, ground.bumpMap]) if (m) m.offset.y = -at.z * (18 / 60);
		for (let i = 0; i < N; i++) { const [a, b, c] = seed[i]; pos[i * 3] = at.x + (a - 0.5) * 8 + Math.sin(t * 0.3 + i) * 0.15; pos[i * 3 + 1] = ((b + t * 0.03) % 1) * 3.2; pos[i * 3 + 2] = at.z + 2 - c * 9; }
		dust.geometry.attributes.position.needsUpdate = true;
		R.render(scene, cam);
	}
	return {
		step, canvas: R.domElement, get wide() { return wide; },
		/** heat: 0..1, насколько близко новость. now: без проезда камеры */
		select(i, heat, now) {
			if (stones[sel]) stones[sel].material = news[sel].past ? gone : dim;
			sel = i; near = heat; stones[i].material = hot;
			from.copy(at); goal.copy(stones[i].position); trip = now ? 1 : 0; if (now) at.copy(goal);
		},
		/** Где на экране верх камня. null: за кадром или далеко */
		spot(i) {
			if (!ready) return null;
			v.copy(stones[i].position); const deep = at.z - v.z; if (deep < -0.5 || deep > 11) return null;
			v.y = TALL + 0.2; v.project(cam);
			const x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H;
			return x < 24 || x > W - 24 ? null : [x, y, 1 - Math.max(0, deep) / 13];
		},
		look(x) { px = x; },
		quality(r) { R.setPixelRatio(r); W = 0; },
	};
}
