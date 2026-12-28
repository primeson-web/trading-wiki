// «Лаборатория»: 100 трейдеров с одной и той же системой. Каждая линия это кривая капитала
// одного трейдера на 200 сделок. Линии прорисовываются по скроллу; параметры меняются слайдерами.
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { simulate, type SimParams, pct, signedPct } from '../lib/sim';
import { softboxes } from './softboxes';
import { initialTier, maxDpr, tuner, reducedMotion } from './quality';

const TRADES = 200;
const TRADERS = 100;
const W = 26; // ширина по X
const D = 16; // глубина по Z

export function initLab(section: HTMLElement) {
	const canvas = section.querySelector('canvas') as HTMLCanvasElement;
	const tier = initialTier();
	const reduced = reducedMotion();
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
	renderer.setPixelRatio(maxDpr(tier));

	const scene = new THREE.Scene();
	scene.environment = softboxes(renderer);
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

	// Уровень старта
	const startPlane = new THREE.Mesh(
		new THREE.PlaneGeometry(W + 2, D + 2),
		new THREE.MeshBasicMaterial({ color: 0xf2b86f, transparent: true, opacity: 0.05, side: THREE.DoubleSide, depthWrite: false }),
	);
	startPlane.rotation.x = -Math.PI / 2;
	scene.add(startPlane);
	const startEdge = new THREE.LineSegments(
		new THREE.EdgesGeometry(new THREE.PlaneGeometry(W + 2, D + 2)),
		new THREE.LineBasicMaterial({ color: 0xf2b86f, transparent: true, opacity: 0.35 }),
	);
	startEdge.rotation.x = -Math.PI / 2;
	scene.add(startEdge);

	const group = new THREE.Group();
	scene.add(group);
	let lines: THREE.Line[] = [];
	let median: Line2 | null = null;
	const medianMat = new LineMaterial({ color: 0xf2b86f, linewidth: 4 });
	// Шарик на конце каждой линии: сам трейдер
	const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.MeshPhysicalMaterial({ metalness: 0.5, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }), TRADERS);
	heads.frustumCulled = false;
	scene.add(heads, new THREE.HemisphereLight(0xffffff, 0x2a2838, 0.6));
	const sun = new THREE.DirectionalLight(0xffffff, 2);
	sun.position.set(-6, 12, 10);
	scene.add(sun);
	const hm = new THREE.Matrix4();
	let yScale = 4;

	const GREEN = new THREE.Color('#48b795');
	const RED = new THREE.Color('#e0583f');
	const DIM = new THREE.Color('#8a3a2c');

	// UI
	const $ = <T extends HTMLElement>(s: string) => section.querySelector(s) as T;
	const inputs = {
		winrate: $<HTMLInputElement>('[name=winrate]'),
		rr: $<HTMLInputElement>('[name=rr]'),
		risk: $<HTMLInputElement>('[name=risk]'),
	};
	const out = {
		winrate: $('[data-out=winrate]'), rr: $('[data-out=rr]'), risk: $('[data-out=risk]'),
		profitable: $('[data-stat=profitable]'), median: $('[data-stat=median]'), dd: $('[data-stat=dd]'),
		ruined: $('[data-stat=ruined]'), exp: $('[data-stat=exp]'), streak: $('[data-stat=streak]'),
		verdict: $('[data-stat=verdict]'),
	};
	let seed = 7;

	function params(): SimParams {
		return {
			winrate: +inputs.winrate.value / 100,
			rr: +inputs.rr.value,
			risk: +inputs.risk.value / 100,
			trades: TRADES, traders: TRADERS, seed, ruin: 0.5,
		};
	}

	function rebuild() {
		const p = params();
		out.winrate.textContent = `${inputs.winrate.value}%`;
		out.rr.textContent = `1:${(+inputs.rr.value).toFixed(1).replace('.', ',')}`;
		out.risk.textContent = `${(+inputs.risk.value).toFixed(2).replace('.', ',').replace(/,?0+$/, '')}%`;
		const r = simulate(p);
		const full = section.querySelector<HTMLAnchorElement>('[data-act=full]');
		if (full) full.search = new URLSearchParams({ w: inputs.winrate.value, rr: inputs.rr.value, risk: inputs.risk.value, n: String(TRADES) }).toString();
		const s = r.stats;
		out.profitable.textContent = `${Math.round(s.profitable * TRADERS)} из ${TRADERS}`;
		out.median.textContent = signedPct(s.median);
		out.dd.textContent = `−${pct(s.medianDD)}`;
		out.ruined.textContent = `${Math.round(s.ruined * TRADERS)}`;
		out.exp.textContent = `${s.expectancyR >= 0 ? '+' : '−'}${Math.abs(s.expectancyR).toFixed(2).replace('.', ',')}R`;
		out.streak.textContent = `${s.maxLosingStreakMedian}`;
		out.verdict.textContent =
			s.expectancyR <= 0
				? 'У системы отрицательное ожидание: на дистанции большинство теряет, как бы ни везло отдельным.'
				: s.ruined > 0.1
					? 'Ожидание положительное, но риск на сделку слишком высокий: заметная часть трейдеров теряет половину счёта.'
					: s.profitable < 0.8
						? 'Система в плюсе, но разброс большой: одна и та же стратегия даёт очень разные результаты.'
						: 'Положительное ожидание и умеренный риск: большинство в плюсе, но просадки всё равно есть у всех.';

		// Масштаб по Y: логарифм капитала, чтобы ×2 и ÷2 были симметричны
		let maxAbs = 0.1;
		for (const path of r.paths) for (let i = 0; i < path.length; i++) maxAbs = Math.max(maxAbs, Math.abs(Math.log(path[i])));
		yScale = 5.5 / maxAbs;

		for (const l of lines) { l.geometry.dispose(); (l.material as THREE.Material).dispose(); group.remove(l); }
		if (median) { median.geometry.dispose(); group.remove(median); }
		lines = r.paths.map((path, i) => {
			const pos = new Float32Array((TRADES + 1) * 3);
			const z = -D / 2 + (i / (TRADERS - 1)) * D;
			for (let t = 0; t <= TRADES; t++) {
				pos[t * 3] = -W / 2 + (t / TRADES) * W;
				pos[t * 3 + 1] = Math.log(path[t]) * yScale;
				pos[t * 3 + 2] = z;
			}
			const g = new THREE.BufferGeometry();
			g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
			const final = path[TRADES];
			const ruined = r.maxDD[i] >= 0.5 && final < 0.6;
			const c = final > 1 ? GREEN : ruined ? DIM : RED;
			const m = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: (final > 1 ? 0.6 : 0.5) * (innerWidth < 700 ? 0.5 : 1), blending: THREE.AdditiveBlending, depthWrite: false });
			heads.setColorAt(i, c);
			const line = new THREE.Line(g, m);
			group.add(line);
			return line;
		});
		// Медиана по каждой сделке: золотая линия перед всеми
		const mp = new Float32Array((TRADES + 1) * 3);
		const col = new Array(TRADERS);
		for (let t = 0; t <= TRADES; t++) {
			for (let i = 0; i < TRADERS; i++) col[i] = r.paths[i][t];
			col.sort((a: number, b: number) => a - b);
			mp[t * 3] = -W / 2 + (t / TRADES) * W;
			mp[t * 3 + 1] = Math.log(col[TRADERS >> 1]) * yScale;
			mp[t * 3 + 2] = D / 2 + 0.8;
		}
		if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
		median = new Line2(new LineGeometry().setPositions(mp), medianMat);
		group.add(median);
		applyDraw(drawn);
		if (reduced) render();
	}

	let drawn = 1;
	function applyDraw(f: number) {
		const n = Math.max(2, Math.floor(f * (TRADES + 1)));
		for (const l of lines) l.geometry.setDrawRange(0, n);
		if (median) median.geometry.instanceCount = n - 1;
		lines.forEach((l, i) => {
			const a = l.geometry.attributes.position;
			hm.setPosition(a.getX(n - 1), a.getY(n - 1), a.getZ(n - 1));
			heads.setMatrixAt(i, hm);
		});
		heads.instanceMatrix.needsUpdate = true;
	}

	for (const el of Object.values(inputs)) el.addEventListener('input', rebuild);
	section.querySelector('[data-act=reseed]')?.addEventListener('click', () => { seed = (seed * 9301 + 49297) % 233280; rebuild(); });
	section.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
		b.addEventListener('click', () => {
			const [w, rr, risk] = b.dataset.preset!.split(',');
			inputs.winrate.value = w; inputs.rr.value = rr; inputs.risk.value = risk;
			rebuild();
		}),
	);

	function resize() {
		const w = canvas.clientWidth, h = canvas.clientHeight;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		camera.fov = w / h < 1 ? 60 : w / h < 1.2 ? 48 : 42;
		camera.updateProjectionMatrix();
		if (reduced) render();
	}
	new ResizeObserver(resize).observe(canvas);

	function progress() {
		const r = section.getBoundingClientRect();
		return THREE.MathUtils.clamp(-r.top / Math.max(r.height - window.innerHeight, 1), 0, 1);
	}

	const look = new THREE.Vector3(0, 0, 0);
	function place(u: number, t: number) {
		// Камера облетает веер: сначала спереди и ниже, к концу сбоку и выше.
		// На широком экране сдвигаем фокус влево, чтобы веер был справа от панели.
		const wide = camera.aspect > 1.2;
		look.set(wide ? -4 : 1, 0, 0);
		const a = THREE.MathUtils.lerp(wide ? 0.2 : 0.7, wide ? 0.9 : 1.15, u) + Math.sin(t * 0.1) * 0.03;
		const rad = wide ? THREE.MathUtils.lerp(41, 43, u) : THREE.MathUtils.lerp(33, 36, u);
		camera.position.set(look.x + Math.sin(a) * rad, wide ? THREE.MathUtils.lerp(7, 15, u) : THREE.MathUtils.lerp(6, 12, u), Math.cos(a) * rad);
		camera.lookAt(look);
	}

	function render() {
		const u = progress();
		place(u, 0);
		applyDraw(reduced ? 1 : drawn);
		renderer.render(scene, camera);
	}

	let visible = false;
	new IntersectionObserver(([e]) => (visible = e.isIntersecting), { rootMargin: '100px' }).observe(section);
	const guard = tuner((k) => { renderer.setPixelRatio(maxDpr(tier) * k); resize(); });
	const clock = new THREE.Clock();
	let t = 0, smooth = 0;

	resize();
	rebuild();

	if (reduced) {
		window.addEventListener('scroll', render, { passive: true });
		render();
		return;
	}
	(function frame() {
		requestAnimationFrame(frame);
		if (!visible || document.hidden) { clock.getDelta(); return; }
		const dt = Math.min(clock.getDelta(), 0.1);
		t += dt;
		guard(dt);
		smooth += (progress() - smooth) * (1 - Math.exp(-dt * 5));
		// Линии дорисовываются в первой половине скролла
		drawn = THREE.MathUtils.clamp(smooth * 1.6 + 0.4, 0.4, 1);
		applyDraw(drawn);
		place(smooth, t);
		renderer.render(scene, camera);
	})();
}
