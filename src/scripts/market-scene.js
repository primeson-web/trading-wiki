// Сцена «Карты рынка»: новость висит раскалённым камнем, от неё по нитям бежит свет к трём каменным свечам.
// Свеча растёт вверх или вниз от общей черты. Камень и свет те же, что у предметов сайта (atelier.js).
import * as T from 'three';
import { softboxes } from './softboxes.js';
import { stoneMaps } from './atelier';
import { warm } from './warm.js';

const UP = new T.Color('#48b795'), DOWN = new T.Color('#ff5a3a'), CALM = new T.Color('#8d8aa6'), AMBER = '#ffab57';
const TALL = 5.1, FOV = 24, NEWS_Y = 1.78, ZERO = 0, REACH = 1.02, DIST = TALL / 2 / Math.tan(FOV / 2 * Math.PI / 180);
const spring = () => ({ x: 0, v: 0, to(goal, dt, k = 70, d = 9) { for (let i = 0; i < 3; i++) { const h = dt / 3; this.v += ((goal - this.x) * k - this.v * d) * h; this.x += this.v * h; } return this.x; } });
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

/** Мягкое пятно света */
function glowMap() {
	const c = document.createElement('canvas'); c.width = c.height = 128;
	const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
	for (const [k, a] of [[0, 1], [0.18, 0.55], [0.42, 0.17], [0.72, 0.035], [1, 0]]) r.addColorStop(k, `rgba(255,255,255,${a})`);
	g.fillStyle = r; g.fillRect(0, 0, 128, 128);
	return new T.CanvasTexture(c);
}

export function marketScene(host, { lite = false, dpr = 1.5 } = {}) {
	const R = new T.WebGLRenderer({ antialias: true, alpha: true });
	R.setPixelRatio(dpr); R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.15;
	host.append(R.domElement);
	const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, 0.1, 60), spot = glowMap();
	scene.environment = softboxes(R); scene.environmentIntensity = 0.8;
	const key = new T.DirectionalLight('#fff0dd', 1.5), rim = new T.DirectionalLight('#ffb978', 2.2), cold = new T.DirectionalLight('#9fb0ea', 1.4), core = new T.PointLight(AMBER, 14, 7, 1.6);
	key.position.set(-3, 4, 6); rim.position.set(4, 3, -5); cold.position.set(-5, 1, -3); core.position.set(0, NEWS_Y - 0.2, 0.9);
	scene.add(key, rim, cold, core);
	const glow = (color, size, x = 0, y = 0, z = 0) => { const s = new T.Sprite(new T.SpriteMaterial({ map: spot, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); s.position.set(x, y, z); scene.add(s); return s; };

	// Новость: треснувший камень и два кольца вокруг
	const stone = () => new T.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.55, emissive: '#ff7a2e', emissiveIntensity: 0, clearcoat: 0.35, clearcoatRoughness: 0.35, envMapIntensity: 0.6 });
	const metal = new T.MeshPhysicalMaterial({ color: '#d9a066', metalness: 1, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.1 });
	const news = new T.Group(), rock = stone(), geo = new T.IcosahedronGeometry(0.34, lite ? 4 : 7), P = geo.attributes.position, v = new T.Vector3();
	for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const n = v.clone().normalize(), k = 1 + 0.055 * Math.sin(n.x * 7 + n.y * 4) * Math.sin(n.y * 6 - n.z * 5) + 0.03 * Math.sin(n.z * 15 + n.x * 9); v.multiplyScalar(k); P.setXYZ(i, v.x, v.y, v.z); }
	geo.computeVertexNormals();
	const ball = new T.Mesh(geo, rock), rings = [0.52, 0.64].map((r, i) => { const m = new T.Mesh(new T.TorusGeometry(r, 0.013 + i * 0.004, 10, 96), metal); news.add(m); return m; });
	news.add(ball); news.position.y = NEWS_Y; scene.add(news);
	const halo = glow('#ff8a3c', 2.6, 0, NEWS_Y, -0.4), flash = glow('#ffd9a8', 0.1, 0, NEWS_Y, 0.5);
	const wave = new T.Mesh(new T.RingGeometry(0.97, 1, 96), new T.MeshBasicMaterial({ color: AMBER, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
	wave.position.y = NEWS_Y; scene.add(wave);

	// Свечи
	const body = new T.BoxGeometry(1, 1, 1, 1, 1, 1), wickGeo = new T.CylinderGeometry(0.028, 0.028, 1, 14), maps = [rock];
	const mats = [], candles = [0, 1, 2].map((i) => {
		const g = new T.Group(), m = stone(), wm = new T.MeshStandardMaterial({ color: '#b9b3c4', metalness: 0.7, roughness: 0.35, emissive: '#000000' });
		const b = new T.Mesh(body, m), w = new T.Mesh(wickGeo, wm), light = glow('#ffffff', 1.7, 0, ZERO, -0.5), hit = glow('#ffffff', 0.01, 0, ZERO, 0.6), lamp = new T.PointLight('#ffffff', 0, 3.2, 2);
		g.add(b, w, lamp); lamp.position.z = 0.9; g.position.y = ZERO; scene.add(g); mats.push(m);
		return { i, g, b, w, m, wm, light, hit, lamp, goal: 0, weak: false, h: spring(), at: 0, on: 0, c: CALM.clone(), burst: 9 };
	});
	const line = new T.Mesh(new T.PlaneGeometry(1, 0.012), new T.MeshBasicMaterial({ color: '#d8d3e4', transparent: true, opacity: 0.34, depthWrite: false }));
	line.position.set(0, ZERO, -0.45); scene.add(line);

	// Нити: тлеют всегда, по ним бежит свет
	const threadMat = () => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { p: { value: -1 }, on: { value: 0.3 } },
		vertexShader: 'varying float x; void main(){ x = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
		fragmentShader: 'varying float x; uniform float p, on; void main(){ float d = p - x, head = exp(-d*d*900.), tail = step(0., d) * exp(-d * 5.); vec3 c = vec3(1., .56, .22) * (on * .55 + tail * .9) + vec3(1., .86, .66) * head * 2.4; gl_FragColor = vec4(c, 1.); }' });
	const threads = candles.map(() => { const m = new T.Mesh(new T.BufferGeometry(), threadMat()); m.frustumCulled = false; scene.add(m); return m; });

	// Искры
	const N = lite ? 60 : 130, pos = new Float32Array(N * 3), seed = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
	const dust = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3)), new T.PointsMaterial({ map: spot, color: '#ffae66', size: 0.075, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
	dust.frustumCulled = false; scene.add(dust);

	let W = 0, H = 0, wide = 6, t = 0, beat = 9, live = false, px = 0, py = 0, mx = 0, my = 0;
	function size() {
		const w = host.clientWidth, h = host.clientHeight;
		if (!w || !h || (w === W && h === H)) return;
		W = w; H = h; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
		wide = TALL * cam.aspect;
		line.scale.x = wide;
		const step = wide / 3, thick = Math.min(0.62, step * 0.4);
		candles.forEach((c, i) => {
			const x = (i - 1) * step;
			c.g.position.x = c.light.position.x = c.hit.position.x = x; c.thick = thick;
			const curve = new T.CubicBezierCurve3(new T.Vector3(0, NEWS_Y - 0.3, 0), new T.Vector3(0, NEWS_Y - 0.95, 0.15), new T.Vector3(x, NEWS_Y - 0.35, 0.1), new T.Vector3(x, ZERO + 0.04, 0));
			threads[i].geometry.dispose(); threads[i].geometry = new T.TubeGeometry(curve, 60, 0.014, 6);
		});
	}
	let ready = false;
	stoneMaps().then((tex) => {
		Object.assign(rock, tex, { bumpScale: 2.4 }); rock.needsUpdate = true;
		mats.forEach((m) => { for (const k in tex) { m[k] = tex[k].clone(); m[k].needsUpdate = true; } m.bumpScale = 2.4; m.needsUpdate = true; });
	}).catch(() => {}).then(() => warm(R, [[scene, cam]])).then(() => { ready = true; });

	const goalOf = (c) => c.goal;
	/** Кадр через dt секунд */
	function step(dt) {
		size(); if (!W || !ready) return;
		t += dt; beat += dt;
		const f = 1 - Math.exp(-dt * 4); mx += (px - mx) * f; my += (py - my) * f;
		cam.position.set(mx * 0.55, 0.35 - my * 0.25, DIST); cam.lookAt(0, 0.06, 0);
		ball.rotation.set(t * 0.13, t * 0.22, 0); rings[0].rotation.set(1.2 + t * 0.35, t * 0.5, 0); rings[1].rotation.set(0.4 - t * 0.28, t * 0.24, 0.5);
		const heat = Math.exp(-beat * 1.6); news.scale.setScalar(1 + heat * 0.16 * Math.sin(Math.min(1, beat * 5) * Math.PI));
		rock.emissiveIntensity = 1.5 + 0.35 * Math.sin(t * 1.1) + heat * 5; core.intensity = 12 + heat * 40;
		halo.material.opacity = 0.42 + 0.06 * Math.sin(t * 1.3) + heat * 0.4; flash.scale.setScalar(0.2 + heat * 2.2); flash.material.opacity = heat * 0.85;
		const q = beat / 1.1; wave.visible = q < 1; wave.scale.setScalar(0.35 + q * wide * 0.42); wave.material.opacity = 0.5 * (1 - q) ** 2; wave.lookAt(cam.position);
		for (const c of candles) {
			const run = (beat - 0.12 - c.i * 0.09) / 0.75, thread = threads[c.i].material.uniforms;
			thread.p.value = beat < 3 ? run * 1.1 : -1; thread.on.value = 0.75 + 0.2 * Math.sin(t * 1.4 + c.i) + heat * 0.3;
			if (!live && run >= 1 && c.wait) { c.wait = false; c.burst = 0; c.goal = c.next; }
			const h = c.h.to(goalOf(c), dt, live ? 120 : 70, live ? 20 : 9), len = Math.max(0.045, Math.abs(h) * REACH), s = h < 0 ? -1 : 1, flat = Math.abs(h) < 0.05;
			c.c.lerp(flat ? CALM : h > 0 ? UP : DOWN, 1 - Math.exp(-dt * 7));
			c.b.scale.set(c.thick, len, c.thick); c.b.position.y = s * len / 2; c.b.rotation.y = c.w.rotation.y = 0.42 + 0.1 * Math.sin(t * 0.5 + c.i * 1.7);
			// Нейтральная свеча: длинные тени в обе стороны, тянет туда и сюда
			const sway = c.neutral ? 0.16 * Math.sin(t * 1.1 + c.i) : 0, up = flat ? (c.neutral ? 0.66 + sway : 0.12) : h > 0 ? len + 0.18 : 0.13, dn = flat ? (c.neutral ? 0.66 - sway : 0.12) : h < 0 ? len + 0.18 : 0.13;
			c.upNow = (c.upNow ?? up) + (up - (c.upNow ?? up)) * (1 - Math.exp(-dt * 10)); c.dnNow = (c.dnNow ?? dn) + (dn - (c.dnNow ?? dn)) * (1 - Math.exp(-dt * 10));
			c.w.scale.y = c.upNow + c.dnNow; c.w.position.y = (c.upNow - c.dnNow) / 2;
			c.burst += dt; const pop = Math.exp(-c.burst * 3), power = (c.weak ? 0.45 : 1) * (flat ? 0.5 : 1);
			c.m.emissive.copy(c.c); c.m.emissiveIntensity = (1.7 + 0.35 * Math.sin(t * 1.2 + c.i * 2)) * power + pop * 3 + c.on * 0.8; c.wm.emissive.copy(c.c).multiplyScalar(0.22 * power);
			if (c.m.map) for (const k of ['map', 'bumpMap', 'emissiveMap']) { c.m[k].repeat.set(0.42, Math.max(0.05, len * 0.62)); c.m[k].offset.set(c.i * 0.31, 0); }
			c.light.material.color.copy(c.c); c.light.position.y = ZERO + s * len / 2; c.light.scale.set(1.5 + c.on * 0.3, 1.2 + len * 1.5, 1); c.light.material.opacity = (flat ? 0.1 : 0.3 * power) + c.on * 0.09 + pop * 0.35;
			c.hit.material.color.copy(c.c); c.hit.scale.setScalar(0.2 + pop * 1.6); c.hit.material.opacity = pop * 0.7;
			c.lamp.color.copy(c.c); c.lamp.position.y = s * len * 0.6; c.lamp.intensity = flat ? 0.4 : 2.4 * power + pop * 8;
			c.sel = c.sel ?? 0; c.on += (c.sel - c.on) * (1 - Math.exp(-dt * 6));
		}
		for (let i = 0; i < N; i++) { const [a, b, d, e] = seed[i], y = (b + t * (0.018 + e * 0.03) + heat * 0.02) % 1; pos[i * 3] = (a - 0.5) * wide * 1.1 + Math.sin(t * 0.4 + i) * 0.12; pos[i * 3 + 1] = (y - 0.5) * TALL; pos[i * 3 + 2] = (d - 0.7) * 2.2; }
		dust.geometry.attributes.position.needsUpdate = true;
		R.render(scene, cam);
	}
	return {
		step, canvas: R.domElement,
		/** Новая новость: вспышка, свет бежит по нитям, свечи встают. to: { v: −1..1, weak, neutral } */
		hit(to) { live = false; beat = 0; candles.forEach((c, i) => { c.next = to[i].v; c.wait = true; c.weak = !!to[i].weak; c.neutral = !!to[i].neutral; c.goal *= 0.15; }); },
		/** Встать на места без вспышки: сменилась только фаза экономики */
		move(to) { live = false; candles.forEach((c, i) => { c.goal = c.next = to[i].v; c.wait = false; c.weak = !!to[i].weak; c.neutral = !!to[i].neutral; }); },
		/** Повтор реального дня: высоты ведёт цена */
		follow(vals) { live = true; candles.forEach((c, i) => { c.goal = vals[i]; c.wait = false; c.weak = c.neutral = false; }); },
		flash() { beat = 0; },
		select(i) { candles.forEach((c) => { c.sel = c.i === i ? 1 : 0; }); },
		look(x, y) { px = x; py = y; },
		quality(r) { R.setPixelRatio(r); W = 0; },
	};
}
