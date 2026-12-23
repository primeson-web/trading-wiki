// Часы первого экрана, два слоя одного размера: снаружи мраморный циферблат, внутри механизм.
// Зубчатая передача честная: у колёс общий модуль, скорости считаются из числа зубьев.
import * as THREE from 'three';
import { box, candle, mat } from './models';

type V3 = [number, number, number];
const T = Math.PI * 2;
const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0]) => {
	const x = new THREE.Mesh(geo, m);
	x.position.set(...p); x.rotation.set(...r);
	g.add(x);
	return x;
};
const ring = (R: number, r: number) => new THREE.TorusGeometry(R, r, 20, 160);
const cyl = (r: number, h: number, seg = 48) => new THREE.CylinderGeometry(r, r, h, seg);
const steel = new THREE.MeshStandardMaterial({ color: '#c9d2cf', metalness: 1, roughness: 0.2 });
const ruby = new THREE.MeshPhysicalMaterial({ color: '#8e1230', roughness: 0.05, clearcoat: 1, emissive: '#3a0410' });
const plate = new THREE.MeshStandardMaterial({ color: '#16271f', metalness: 0.9, roughness: 0.5 });

function shell(g: THREE.Group) {
	put(g, ring(4.72, 0.3), mat('gold'));
	put(g, ring(4.34, 0.09), mat('satin'), [0, 0, 0.12]);
	// Рифлёный безель
	const n = 132, flutes = new THREE.InstancedMesh(box(0.34, 0.12, 0.2, 0.04), mat('gold'), n), o = new THREE.Object3D();
	for (let i = 0; i < n; i++) { const a = (i / n) * T; o.position.set(Math.cos(a) * 5.02, Math.sin(a) * 5.02, 0.06); o.rotation.z = a; o.updateMatrix(); flutes.setMatrixAt(i, o.matrix); }
	flutes.frustumCulled = false;
	g.add(flutes);
	put(g, cyl(0.42, 0.62, 40), mat('gold'), [5.5, 0, -0.05], [0, 0, T / 4]);
	put(g, cyl(0.2, 0.3), mat('satin'), [5.18, 0, -0.05], [0, 0, T / 4]);
}

export function dial() {
	const g = new THREE.Group();
	shell(g);
	const ivory = (mat('ivory') as THREE.MeshPhysicalMaterial).clone();
	put(g, new THREE.CircleGeometry(4.36, 128), ivory, [0, 0, -0.05]);
	put(g, ring(3.92, 0.018), mat('satin'), [0, 0, -0.03]);
	for (let i = 0; i < 60; i++) {
		const a = (i / 60) * T, big = i % 5 === 0, L = big ? (i % 15 ? 0.62 : 0.8) : 0.14;
		put(g, box(L, big ? 0.13 : 0.03, big ? 0.12 : 0.03, 0.02), mat('gold'), [Math.cos(a) * (3.84 - L / 2), Math.sin(a) * (3.84 - L / 2), 0], [0, 0, a]);
	}
	// Накладной график
	const o = [0, 0.32, 0.12, 0.62, 0.42, 0.3, 0.86, 1.12, 0.95, 1.4];
	for (let i = 0; i < o.length - 1; i++) {
		const c = candle(o[i + 1] >= o[i] ? 'gold' : 'stone', Math.max(0.12, Math.abs(o[i + 1] - o[i])), 0.14, 0.14, 0.17);
		c.scale.z = 0.4;
		c.position.set(-1.2 + i * 0.3, -2.55 + (o[i] + o[i + 1]) / 2, 0.02);
		g.add(c);
	}
	const hand = (len: number, w: number, z: number) => {
		const s = new THREE.Shape([[0, -0.5], [w, 0], [0, len], [-w, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
		return put(g, new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.05, bevelSegments: 2 }), mat('gold'), [0, 0, z]);
	};
	const hour = hand(2.1, 0.17, 0.2), min = hand(3.3, 0.13, 0.32);
	const sec = new THREE.Group();
	put(sec, box(0.025, 4.4, 0.02, 0.008), steel, [0, 1.3, 0.46]);
	put(g, cyl(0.16, 0.3), mat('gold'), [0, 0, 0.4], [T / 4, 0, 0]);
	g.add(sec);
	return {
		g,
		tick() {
			const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60;
			sec.rotation.z = -(s / 60) * T; min.rotation.z = -(m / 60) * T; hour.rotation.z = -(((d.getHours() % 12) + m / 60) / 12) * T;
		},
	};
}

const MOD = 0.055; // радиус на зуб
function gear(n: number, depth: number, spokes: number) {
	const R = n * MOD, s = new THREE.Shape();
	for (let i = 0; i < n; i++) for (const [k, r] of [[-0.3, -0.07], [-0.14, 0.06], [0.14, 0.06], [0.3, -0.07]] as const) {
		const a = ((i + k) / n) * T, x = Math.cos(a) * (R + r), y = Math.sin(a) * (R + r);
		if (i === 0 && k === -0.3) s.moveTo(x, y); else s.lineTo(x, y);
	}
	const r0 = R * 0.3, r1 = R - 0.26;
	for (let i = 0; i < spokes; i++) {
		const a = (i / spokes) * T, b = ((i + 1) / spokes) * T, h = new THREE.Path();
		h.absarc(0, 0, r1, a + 0.09 / r1, b - 0.09 / r1, false);
		h.absarc(0, 0, r0, b - 0.09 / r0, a + 0.09 / r0, true);
		s.holes.push(h);
	}
	return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 20 });
}

export function movement() {
	const g = new THREE.Group();
	shell(g);
	put(g, new THREE.CircleGeometry(4.36, 128), plate, [0, 0, -1.1]);
	put(g, new THREE.CylinderGeometry(4.34, 4.34, 1.2, 128, 1, true), new THREE.MeshStandardMaterial({ color: '#7d6236', metalness: 1, roughness: 0.4, side: THREE.BackSide }), [0, 0, -0.5], [T / 4, 0, 0]);
	// Перляж: ряды тонких колец на платине
	const pearl = new THREE.InstancedMesh(new THREE.RingGeometry(0.185, 0.215, 28), new THREE.MeshStandardMaterial({ color: '#3a574a', metalness: 1, roughness: 0.45 }), 420), o = new THREE.Object3D();
	let k = 0;
	for (let y = -10; y <= 10; y++) for (let x = -10; x <= 10; x++) { const X = x * 0.42 + (y % 2) * 0.21, Y = y * 0.38; if (Math.hypot(X, Y) < 4.1 && k < 420) { o.position.set(X, Y, -1.09 + (k % 3) * 0.002); o.updateMatrix(); pearl.setMatrixAt(k++, o.matrix); } }
	pearl.count = k;
	g.add(pearl);

	// Оси: колесо на оси i крутит трубку (маленькую шестерню) оси i+1
	const Z = [-0.95, -0.62, -0.3];
	const axles = [
		{ n: 42, pin: 0, dir: 0, z: 0, sp: 6 }, { n: 30, pin: 12, dir: -35, z: 1, sp: 5 }, { n: 26, pin: 12, dir: 70, z: 2, sp: 5 },
		{ n: 26, pin: 10, dir: -65, z: 0, sp: 4 }, { n: 20, pin: 10, dir: -110, z: 2, sp: 4 },
	];
	const at = new THREE.Vector2(-1.5, 1.5);
	const train = axles.map((a, i) => {
		const phi = THREE.MathUtils.degToRad(a.dir);
		if (i) at.add(new THREE.Vector2(Math.cos(phi), Math.sin(phi)).multiplyScalar((axles[i - 1].n + a.pin) * MOD));
		const w = new THREE.Group();
		w.position.set(at.x, at.y, 0);
		put(w, gear(a.n, 0.13, a.sp), mat(i % 2 ? 'satin' : 'gold'), [0, 0, Z[a.z]]);
		if (a.pin) put(w, gear(a.pin, 0.24, 0), steel, [0, 0, Z[axles[i - 1].z] - 0.03]);
		put(w, cyl(0.1, 1.2, 24), steel, [0, 0, -0.5], [T / 4, 0, 0]);
		put(w, cyl(0.21, 0.09), mat('gold'), [0, 0, Z[a.z] + 0.18], [T / 4, 0, 0]);
		put(w, new THREE.SphereGeometry(0.12, 24, 16), ruby, [0, 0, Z[a.z] + 0.22]);
		g.add(w);
		return { w, phi, n: a.n, pin: a.pin };
	});
	const cap = (mat('stone') as THREE.MeshPhysicalMaterial).clone();
	cap.clearcoat = 0.15; cap.roughness = 0.6;
	put(train[0].w, cyl(1.35, 0.2, 96), cap, [0, 0, -0.76], [T / 4, 0, 0]);
	put(train[0].w, ring(1.35, 0.04), mat('gold'), [0, 0, -0.66]);

	// Баланс со спиралью
	const bal = new THREE.Group();
	bal.position.set(-1.5, -1.95, 0);
	put(bal, ring(1.45, 0.1), mat('gold'), [0, 0, -0.42]);
	[0, 1, 2].forEach((i) => put(bal, box(1.45, 0.12, 0.08, 0.03), mat('gold'), [Math.cos((i / 3) * T) * 0.72, Math.sin((i / 3) * T) * 0.72, -0.42], [0, 0, (i / 3) * T]));
	for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * T; put(bal, cyl(0.06, 0.16, 16), steel, [Math.cos(a) * 1.6, Math.sin(a) * 1.6, -0.42], [0, 0, a + T / 4]); }
	g.add(bal);
	const pts = Array.from({ length: 220 }, (_, i) => { const a = (i / 219) * T * 5, r = 0.2 + (i / 219) * 0.75; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0); });
	const spring = put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 440, 0.014, 6), steel, [-1.5, -1.95, -0.24]);
	// Мост баланса и винты
	put(g, box(2.7, 0.46, 0.16, 0.06), mat('stone'), [-2.55, -2.3, -0.05], [0, 0, 0.32]);
	put(g, cyl(0.24, 0.1), mat('gold'), [-1.5, -1.95, 0.06], [T / 4, 0, 0]);
	put(g, new THREE.SphereGeometry(0.14, 24, 16), ruby, [-1.5, -1.95, 0.1]);
	[20, 100, 165, 205, 262, 318].forEach((d) => { const a = THREE.MathUtils.degToRad(d); const p: V3 = [Math.cos(a) * 4.02, Math.sin(a) * 4.02, -0.95]; put(g, cyl(0.17, 0.2, 32), steel, p, [T / 4, 0, 0]); put(g, box(0.28, 0.045, 0.02, 0.005), plate, [p[0], p[1], -0.845], [0, 0, a * 3]); });

	return {
		g,
		tick(t: number) {
			let a = t * 0.16;
			train.forEach((x, i) => {
				if (i) { const N = train[i - 1].n; a = x.phi + Math.PI - (T / x.pin) * (0.5 - ((x.phi - a) * N) / T); }
				x.w.rotation.z = a;
			});
			const s = Math.sin(t * 5);
			bal.rotation.z = s * 1.5;
			spring.rotation.z = s * 0.35; spring.scale.setScalar(1 + s * 0.05);
		},
	};
}
