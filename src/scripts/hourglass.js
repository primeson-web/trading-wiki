// Песочные часы на оси: шарики пересыпаются по физике, пустая колба опускается, и всё начинается заново.
// Палец или мышь поворачивает сцену, нажатие переворачивает часы сразу.
import { makeStage, AMBER, COPPER, UP, DOWN } from './stage.js';

const Q = Math.PI / 2, H = 1.08, R = 0.074;
// Внутренний радиус колбы по высоте от горлышка
const KNOTS = [[0.128, 0], [0.136, 0.07], [0.25, 0.22], [0.45, 0.42], [0.585, 0.64], [0.6, 0.84], [0.52, 1.0], [0.42, H]];

export function mountHourglass(el) {
	const S = makeStage(el, { fit: [3.3, 3.75], dir: [0.16, 0.2, 1], at: [0, -0.13, 0] }), { T, scene, lite, calm, shell, metal, deck } = S;
	const rig = new T.Group(), body = new T.Group();
	scene.add(rig); rig.add(body);

	const curve = new T.CatmullRomCurve3(KNOTS.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'centripetal').getPoints(60).map((p) => [p.x, p.y]);
	const TAB = 128, wall = new Float32Array(TAB + 2); // радиус стенки таблицей: по ней шарики упираются в стекло
	for (let i = 0, j = 0; i < TAB + 2; i++) { const y = Math.min(H, i / TAB * H); while (j < curve.length - 2 && curve[j + 1][1] < y) j++; const [a, b] = [curve[j], curve[j + 1]]; wall[i] = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); }

	S.glass(body, S.lathe([...curve.slice(1).reverse().map(([r, y]) => [r + 0.02, -y]), ...curve.map(([r, y]) => [r + 0.02, y])]));
	// Крышки: чёрный лак, янтарные канты и пояс из свечей
	const lid = S.lathe([[0.7, H], [0.72, H], ...S.arc(0.76, H + 0.05, 0.05, -Q, 0, 5), ...S.arc(0.75, H + 0.15, 0.06, 0, Q, 6), [0.66, H + 0.21], [0.64, H + 0.18]]), plate = new T.CircleGeometry(0.71, 80).rotateX(-Q);
	const seat = S.lathe([[0.4, H - 0.09], ...S.arc(0.5, H - 0.06, 0.035, -Q, 0, 5), [0.56, H + 0.01], [0.4, H + 0.01]]), stud = new T.SphereGeometry(0.045, 24, 16);
	const post = S.lathe([[0, -H], [0.045, -H], [0.045, -H + 0.1], [0.024, -H + 0.14], [0.024, -0.1], ...S.arc(0.024, 0, 0.05, -1.1, 1.1, 8), [0.024, 0.1], [0.024, H - 0.14], [0.045, H - 0.1], [0.045, H], [0, H]], 28);
	[0, 1].forEach((k) => {
		const c = new T.Group(); c.rotation.z = k * Math.PI; body.add(c);
		S.mesh(c, lid, shell); S.mesh(c, seat, metal); S.mesh(c, plate, deck).position.y = H + 0.18; const under = S.mesh(c, plate, deck); under.rotation.x = Math.PI; under.position.y = H + 0.004; S.ring(c, 0.808, 0.013, H + 0.1); S.ring(c, 0.65, 0.012, H + 0.205);
		const m = S.mesh(c, stud, S.candy(AMBER)); m.position.y = H + 0.18; m.scale.set(2.4, 0.9, 2.4);
	});
	for (let i = 0; i < 4; i++) { const p = S.mesh(body, post, metal); p.position.set(Math.cos(Q * (i + 0.5)) * 0.68, 0, Math.sin(Q * (i + 0.5)) * 0.68); }
	S.mesh(body, S.lathe([[0.15, -0.075], ...S.arc(0.185, -0.045, 0.03, -Q, 0, 4), ...S.arc(0.185, 0.045, 0.03, 0, Q, 4), [0.15, 0.075], [0.15, -0.075]], 64), S.candy(COPPER));
	S.mesh(body, new T.CylinderGeometry(0.032, 0.032, 0.84, 20).rotateZ(Q).translate(0.63, 0, 0), metal);
	S.mesh(body, new T.CylinderGeometry(0.032, 0.032, 0.84, 20).rotateZ(Q).translate(-0.63, 0, 0), metal);

	// Опора: две стойки с подшипниками, в них лежит ось
	const FLOOR = -1.62, race = S.lathe([[0.17, -0.06], ...S.arc(0.215, -0.035, 0.025, -Q, 0, 4), ...S.arc(0.215, 0.035, 0.025, 0, Q, 4), [0.17, 0.06], [0.17, -0.06]], 64).rotateZ(Q), hub = S.lathe([[0, -0.07], [0.07, -0.07], [0.09, -0.05], [0.09, 0.05], [0.07, 0.07], [0, 0.07]], 40).rotateZ(Q);
	const leg = S.lathe([[0, 0], [0.2, 0], ...S.arc(0.2, 0.03, 0.03, -Q, Q, 5), [0.09, 0.09], [0.05, 0.22], [0.042, -FLOOR - 0.34], [0.07, -FLOOR - 0.24], [0, -FLOOR - 0.2]], 48);
	const spin = [-1, 1].map((s) => {
		const g = new T.Group(); g.position.x = s * 1.1; rig.add(g);
		S.mesh(g, leg, shell).position.y = FLOOR; S.mesh(g, race, shell);
		const r = S.mesh(g, new T.TorusGeometry(0.241, 0.009, 8, 60).rotateY(Q), metal, false); r.position.x = 0;
		const b = new T.Group(); g.add(b); S.mesh(b, hub, metal);
		for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; S.mesh(b, new T.SphereGeometry(0.036, 18, 12), S.candy(i % 3 ? AMBER : COPPER)).position.set(0, Math.cos(a) * 0.13, Math.sin(a) * 0.13); }
		return b;
	});
	S.pedestal(rig, 1.5, FLOOR);

	// Шарики: положение, скорость, столкновения друг с другом и со стенкой. Считаем в системе часов, а силу тяжести поворачиваем
	const N = lite ? 105 : 120, P = new Float32Array(N * 3), V = new Float32Array(N * 3), O = new Float32Array(N * 3);
	const balls = new T.InstancedMesh(new T.SphereGeometry(R, lite ? 20 : 28, lite ? 14 : 20), S.candy('#ffffff'), N), M = new T.Matrix4(), C = new T.Color();
	balls.castShadow = balls.receiveShadow = true; balls.frustumCulled = false; body.add(balls);
	const tint = [AMBER, AMBER, COPPER, AMBER, UP, AMBER, COPPER, DOWN, AMBER, COPPER];
	let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
	for (let i = 0; i < N; i++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()) * 0.4; P[i * 3] = Math.cos(a) * r; P[i * 3 + 1] = 0.3 + rnd() * 0.65; P[i * 3 + 2] = Math.sin(a) * r; balls.setColorAt(i, C.set(tint[i % tint.length])); }
	const radius = (y) => { const f = Math.min(TAB, Math.abs(y) / H * TAB), i = f | 0; return wall[i] + (wall[i + 1] - wall[i]) * (f - i); };

	// Шарики над горлышком умеют складываться в свод и застревать. Поэтому ближайший к нему проходит без толкотни с соседями
	let lead = -1;
	function solve(h, gy, gz) {
		const down = Math.sign(gy);
		if (lead < 0 || P[lead * 3 + 1] * down > 0.02) { lead = -1; let best = -0.5; for (let i = 0; i < N; i++) { const y = P[i * 3 + 1] * down; if (y < 0.02 && y > best) { best = y; lead = i; } } }
		for (let i = 0; i < N * 3; i += 3) { V[i + 1] += gy * h; V[i + 2] += gz * h; for (let k = 0; k < 3; k++) { O[i + k] = P[i + k]; P[i + k] += V[i + k] * h; } }
		for (let it = 0; it < 3; it++) {
			for (let i = 0; i < N; i++) if (i !== lead) for (let j = i + 1, a = i * 3; j < N; j++) {
				if (j === lead) continue;
				const b = j * 3, y = P[b + 1] - P[a + 1]; if (y > 2 * R || y < -2 * R) continue;
				const x = P[b] - P[a], z = P[b + 2] - P[a + 2], d2 = x * x + y * y + z * z;
				if (d2 >= 4 * R * R || d2 < 1e-9) continue;
				const d = Math.sqrt(d2), k = (2 * R - d) / d * 0.5;
				P[a] -= x * k; P[a + 1] -= y * k; P[a + 2] -= z * k; P[b] += x * k; P[b + 1] += y * k; P[b + 2] += z * k;
			}
			for (let i = 0; i < N * 3; i += 3) {
				P[i + 1] = Math.max(R - H, Math.min(H - R, P[i + 1]));
				const y = P[i + 1], q = Math.hypot(P[i], P[i + 2]), e = 0.01, slope = (radius(y + e) - radius(y - e)) / (2 * e), L = Math.hypot(1, slope), gap = (radius(y) - q) / L;
				if (gap < R) { const m = (R - gap) / L, k = q > 1e-5 ? (q - m) / q : 1; P[i] *= k; P[i + 2] *= k; P[i + 1] += m * slope; }
			}
		}
		const damp = Math.exp(-h * 1.6);
		for (let i = 0; i < N * 3; i++) { V[i] = Math.max(-5, Math.min(5, (P[i] - O[i]) / h)) * damp; }
	}

	const STEP = 1 / 150;
	let lag = 0, from = 0, to = 0, k = 1, th = 0, rest = 0, yaw = 0, yv = 0, t = 0;
	const flip = () => { if (k < 0.7) return; from = th; to = (Math.round(to / Math.PI) + 1) * Math.PI; k = 0; rest = 0; api.onflip?.(); S.wake(); };
	const over = (x) => 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2; // лёгкий перелёт в конце, часы качнутся на оси
	function place() { for (let i = 0; i < N; i++) balls.setMatrixAt(i, M.makeTranslation(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); balls.instanceMatrix.needsUpdate = true; }
	S.step = (dt) => {
		t += dt;
		if (k < 1) { k = Math.min(1, k + dt / 1.7); th = from + (to - from) * over(k * k * (3 - 2 * k)); }
		body.rotation.x = th; spin.forEach((b) => { b.rotation.x = th; });
		// Тяжесть в системе часов; сверху ничего не осталось: ждём и переворачиваем
		const gy = -Math.cos(th) * 7, gz = Math.sin(th) * 7;
		for (lag += dt; lag >= STEP; lag -= STEP) solve(STEP, gy, gz);
		let left = 0; const s = Math.cos(th); for (let i = 1; i < N * 3; i += 3) if (P[i] * s > 0.05) left++;
		rest = left || k < 1 ? 0 : rest + dt; if (rest > 0.9 && !calm) flip();
		place();
		if (!held) { yaw += yv * dt; yv *= Math.exp(-dt * 2.2); yaw *= Math.exp(-dt * 0.5); }
		rig.rotation.set(0, yaw + (calm ? 0 : Math.sin(t * 0.5) * 0.22), 0);
		return !calm || k < 1 || left > 0 || Math.abs(yv) > 0.01;
	};
	// Палец и мышь: вести в сторону значит повернуть, нажать значит перевернуть
	let held = false, x0 = 0, xl = 0, tl = 0;
	el.style.cursor = 'grab';
	el.addEventListener('pointerdown', (e) => { held = true; x0 = xl = e.clientX; tl = e.timeStamp; yv = 0; el.setPointerCapture(e.pointerId); });
	el.addEventListener('pointermove', (e) => { if (!held) return; const d = (e.clientX - xl) * 0.009; yaw += d; yv = d / Math.max(0.008, (e.timeStamp - tl) / 1000); xl = e.clientX; tl = e.timeStamp; S.wake(); });
	const up = () => { held = false; };
	el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
	el.addEventListener('click', (e) => { if (Math.abs(e.clientX - x0) < 6) flip(); });
	for (let i = 0; i < 260; i++) solve(0.008, 7, 0); // к началу шарики уже лежат наверху, первый кадр показывает поток
	S.start();
	const api = { flip, step: S.step, onflip: null, left: () => { let c = 0; for (let i = 1; i < N * 3; i += 3) if (P[i] * Math.cos(th) > 0.05) c++; return c; } };
	return api;
}
