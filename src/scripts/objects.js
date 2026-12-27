// Предметы сайта: маленькие механизмы, каждый живёт по кругу. BUILD[имя](S, g) собирает предмет в группу g
// и возвращает tick(t, dt), rest (момент для картинки) и dir (откуда смотрит камера). Пол на S.FLOOR, предмет вписан в радиус 1,3.
const A = '#f2b86f', C = '#e07f45', UP = '#48b795', DOWN = '#e0583f', PALE = '#8f8aa8', W = '#ffffff', P2 = Math.PI * 2;
/** Плавный ход 0..1 на отрезке a..b */
const seg = (t, a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Лёгкий перелёт в конце */
const back = (x) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
/** Падение с отскоками: 1 в начале, 0 на месте */
const drop = (t) => t <= 0 ? 1 : t < 0.4 ? 1 - (t / 0.4) ** 2 : t < 0.7 ? 0.14 * (1 - ((t - 0.55) / 0.15) ** 2) : t < 0.86 ? 0.035 * (1 - ((t - 0.78) / 0.08) ** 2) : 0;
const rand = (s) => () => (s = s * 16807 % 2147483647) / 2147483647;
/** Пружина: value догоняет цель и качается */
const spring = (k = 60, d = 5) => { const s = { x: 0, v: 0, to(target, dt) { for (let i = 0; i < 4; i++) { const h = dt / 4; s.v += ((target - s.x) * k - s.v * d) * h; s.x += s.v * h; } return s.x; } }; return s; };

export const BUILD = {
	/** Доска Гальтона: каждый шарик это серия случайностей, вместе они складываются в колокол */
	galton(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g, 0, FLOOR + 1.3), ROWS = 8, DX = 0.205, DY = 0.125, R = 0.05, TOP = 0.86, BASE = -1.12, N = 74, BIN = 0.92;
		S.mesh(w, S.slab(2.16, 2.62, 0.2, 0.1, 0.04), S.shell, 0, 0.02, -0.14); S.mesh(w, S.slab(2.02, 2.48, 0.14, 0.03, 0.01), S.deck, 0, 0.02, -0.085);
		// Рамка держит стекло
		const f = new T.Shape(), hole = new T.Path(), rr = (p, W2, H2, r) => { p.absarc(W2 - r, -H2 + r, r, -Q, 0); p.absarc(W2 - r, H2 - r, r, 0, Q); p.absarc(-W2 + r, H2 - r, r, Q, 2 * Q); p.absarc(-W2 + r, -H2 + r, r, 2 * Q, 3 * Q); p.closePath(); };
		rr(f, 1.08, 1.31, 0.2); rr(hole, 1.0, 1.23, 0.13); f.holes.push(hole);
		S.mesh(w, new T.ExtrudeGeometry(f, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 4, curveSegments: 14 }), S.shell, 0, 0.02, -0.1);
		const rim = new T.Shape(), rh = new T.Path(); rr(rim, 1.015, 1.245, 0.145); rr(rh, 0.995, 1.225, 0.125); rim.holes.push(rh); S.mesh(w, new T.ExtrudeGeometry(rim, { depth: 0.012, bevelEnabled: false, curveSegments: 14 }), S.metal, 0, 0.02, 0.118);
		const peg = S.many(w, new T.CylinderGeometry(0.017, 0.017, 0.15, 14).rotateX(Q), S.metal, ROWS * (ROWS + 1) / 2);
		for (let r = 0, i = 0; r < ROWS; r++) for (let c = 0; c <= r; c++) peg.set(i++, (c - r / 2) * DX, TOP - 0.1 - r * DY, 0);
		const wall = S.many(w, S.slab(0.014, BIN, 0.006, 0.14, 0.003), S.metal, ROWS + 2); for (let i = 0; i < ROWS + 2; i++) wall.set(i, (i - (ROWS + 1) / 2) * DX, BASE + BIN / 2, 0);
		[-1, 1].forEach((s) => { const m = S.mesh(w, S.slab(0.42, 0.045, 0.02, 0.15, 0.01), A, s * 0.235, TOP + 0.16, 0); m.rotation.z = s * 0.7; });
		const flap = S.mesh(w, S.slab(ROWS * DX + 0.24, 0.03, 0.012, 0.15, 0.008), A, 0, BASE - 0.015, 0);
		S.glass(w, S.slab(2.0, 2.46, 0.13, 0.02, 0.005), 0, 0.02, 0.1)[0].visible = false;
		[-0.62, 0.62].forEach((x) => S.mesh(w, S.slab(0.16, 0.1, 0.04, 0.5, 0.03), S.shell, x, -1.27, 0));
		// Маршрут каждого шарика известен заранее: направо или налево на каждом ряду
		const rnd = rand(11), T0 = 0.2, HOP = 0.17, fill = Array(ROWS + 1).fill(0), way = Array.from({ length: N }, () => { const turns = Array.from({ length: ROWS }, () => (rnd() < 0.5 ? 0 : 1)), bin = turns.reduce((a, b) => a + b, 0), k = fill[bin]++; return { turns, bin, x: (bin - ROWS / 2) * DX + (k % 2 ? 0.044 : -0.044) + (rnd() - 0.5) * 0.008, y: BASE + R + (k >> 1) * 0.088 + (k % 2) * 0.03, z: (rnd() - 0.5) * 0.03 }; });
		const tone = [DOWN, DOWN, DOWN, C, A, A, UP, UP, UP], balls = S.many(w, S.ball(R), W, N, (i) => tone[way[i].bin]), END = N * T0 + 3.2, LEN = END + 3.4;
		return { dir: [0.28, 0.1, 1], at: 0.04, rest: 13.5, tick(t) {
			t %= LEN; const out = Math.max(0, t - END); flap.rotation.x = seg(out, 0, 0.35) * 1.5 * (1 - seg(out, 2.2, 2.7)); flap.position.z = flap.rotation.x * -0.04;
			for (let i = 0; i < N; i++) {
				const b = way[i]; let u = t - i * T0, x, y;
				if (u < 0) { balls.set(i, 0, -99, 0); continue; }
				if (u < 0.22) { x = 0; y = TOP + 0.34 - (u / 0.22) ** 2 * 0.34 + 0.02; } else {
					u = (u - 0.22) / HOP; const r = Math.min(ROWS, Math.floor(u)); let c = 0; for (let j = 0; j < r; j++) c += b.turns[j] - 0.5;
					if (r < ROWS) { const q = u - r; x = (c + (b.turns[r] - 0.5) * q) * DX; y = TOP + 0.02 - r * DY - DY * q + Math.sin(q * Math.PI) * 0.045; }
					else { const q = (u - ROWS) * HOP, y0 = TOP + 0.02 - ROWS * DY, tf = Math.sqrt((y0 - b.y) / 4), a = Math.min(1, q / tf), e = Math.max(0, q - tf); x = c * DX + (b.x - c * DX) * Math.min(1, a * 1.6); y = y0 + (b.y - y0) * a * a + (e < 0.2 ? Math.sin(e / 0.2 * Math.PI) * 0.03 : 0); }
				}
				// В конце дно открывается, шарики уходят вниз, и всё начинается заново
				const e = Math.max(0, out - 0.12 - (b.y - BASE) * 0.35); y -= 3.4 * e * e;
				balls.set(i, x, y, b.z, y < BASE - 0.02 ? Math.max(0.001, 1 - (BASE - 0.02 - y) / 0.12) : 1);
			}
		} };
	},

	/** Книга открывается, страницы перелистываются, из разворота поднимается график */
	book(S, g) {
		const { Q, FLOOR } = S, w = S.group(g, 0, FLOOR + 0.12, 0), flat = (a, b, r, d, e) => S.slab(a, b, r, d, e).rotateX(-Q), BW = 1.06, BH = 1.5;
		const half = (s) => { const h = S.group(w); S.mesh(h, flat(BW, BH, 0.06, 0.07, 0.025), S.shell, s * BW / 2, 0, 0); return h; };
		const right = half(1), left = half(-1); S.mesh(right, flat(BW - 0.1, BH - 0.12, 0.03, 0.14, 0.01), '#d8cbb8', BW / 2 - 0.02, 0.1, 0); S.mesh(left, flat(BW - 0.1, BH - 0.12, 0.03, 0.1, 0.01), '#d8cbb8', -BW / 2 + 0.02, 0.08, 0);
		S.mesh(w, S.rod(0.055, BH).rotateX(Q), S.metal, 0, -0.005, 0);
		[-1, 1].forEach((s) => [-1, 1].forEach((q) => S.mesh(s < 0 ? left : right, S.disc(0.07, 0.03, 0.012), A, s * (BW - 0.1), -0.055, q * (BH / 2 - 0.1))));
		const cover = S.group(left, -BW / 2, -0.04); cover.rotation.x = Math.PI; S.ring(cover, 0.3, 0.018, 0.0); S.mesh(cover, S.slab(0.12, 0.3, 0.03, 0.05, 0.015).rotateX(-Q), A, 0, 0.01, 0); S.mesh(cover, S.slab(0.02, 0.46, 0.008, 0.03, 0.006).rotateX(-Q), S.metal, 0, 0.005, 0);
		const pages = Array.from({ length: 5 }, () => { const p = S.group(w, 0, 0.15, 0); S.mesh(p, flat(BW - 0.12, BH - 0.14, 0.03, 0.012, 0.004), '#e6dccb', (BW - 0.12) / 2, 0, 0); return p; });
		const bars = [[-0.72, 0.42, DOWN, 0.1], [-0.4, 0.34, DOWN, 0.02], [0.3, 0.4, A, 0.02], [0.56, 0.56, UP, 0.16], [0.82, 0.48, UP, 0.34]].map(([x, h, c, y], i) => { const o = S.group(w, x, 0.17, -0.1 + (i % 2) * 0.22); S.candle(o, c, h, 0.17, 0.12, 0.12, 0, h / 2 + 0.12 + y, 0); return o; });
		const LEN = 10;
		return { dir: [0.24, 0.62, 1], rest: 5, tick(t) {
			t %= LEN; const shut = seg(t, 8.2, 9.6), open = back(seg(t, 0.4, 1.8)) * (1 - shut);
			left.rotation.z = -Math.PI * (1 - open) * 0.985; left.position.y = 0.17 * (1 - open); w.position.x = -0.42 * (1 - Math.min(1, open));
			pages.forEach((p, i) => { const q = seg(t, 1.0 + i * 0.28, 2.0 + i * 0.28) * (1 - seg(t, 8.0 - i * 0.05, 9.2 - i * 0.05)); p.rotation.z = q * (Math.PI - 0.03); p.position.y = 0.176 + (q > 0.5 ? i * 0.006 - 0.03 : (4 - i) * 0.002); });
			bars.forEach((b, i) => { const k = back(seg(t, 2.6 + i * 0.22, 3.4 + i * 0.22)) * (1 - seg(t, 7.2 + i * 0.08, 7.8 + i * 0.08)); b.visible = k > 0.01; b.scale.setScalar(Math.max(0.01, k)); b.rotation.y = Math.sin(t * 0.8 + i) * 0.12; });
			w.position.y = FLOOR + 0.12 + 0.03 * Math.sin(t / LEN * P2);
		} };
	},

	/** Сейф: штурвал крутится, засовы уходят, дверь открывается, внутри шарики */
	vault(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g, 0, FLOOR + 0.93, -0.1), Z = (geo) => geo.rotateX(Q);
		S.mesh(w, Z(S.lathe([[0.86, -0.5], [0.98, -0.5], ...S.arc(1.02, -0.42, 0.08, -Q, 0), ...S.arc(1.02, 0.36, 0.08, 0, Q), [0.9, 0.44], [0.86, 0.4], [0.86, -0.5]])), S.shell);
		S.mesh(w, new T.CircleGeometry(0.87, 80), S.deck, 0, 0, -0.42); S.mesh(w, new T.TorusGeometry(0.9, 0.022, 12, 110), S.metal, 0, 0, 0.45); [-0.28, 0.2].forEach((z) => S.mesh(w, new T.TorusGeometry(1.1, 0.014, 8, 110), S.metal, 0, 0, z));
		[-1, 1].forEach((s) => { const f = S.mesh(w, S.slab(0.24, 0.34, 0.06, 0.8, 0.03), S.shell, s * 0.62, -1.02, 0); f.rotation.z = s * 0.35; });
		const inside = [], rnd = rand(5); for (let r = 0; r < 5; r++) for (let i = -4; i <= 4; i++) { const x = (i + (r % 2) * 0.5) * 0.205, y = -0.72 + r * 0.178; if (Math.hypot(x, y) < 0.76) for (const z of [-0.2, 0.02]) inside.push([x, y, z]); }
		const tone = [A, A, C, A, UP, A, DOWN, C], load = S.many(w, S.ball(0.1), W, inside.length, () => tone[Math.floor(rnd() * tone.length)]); inside.forEach((p, i) => load.set(i, ...p));
		const lamp = new T.PointLight('#ffc27a', 0, 2.4, 2); lamp.position.set(0, 0.45, 0.2); w.add(lamp);
		const hinge = S.group(w, -1.02, 0, 0.46), d = S.group(hinge, 1.02, 0, 0); S.mesh(hinge, S.rod(0.07, 0.6), S.metal);
		S.mesh(d, Z(S.lathe([[0, -0.1], [0.8, -0.1], [0.84, 0], [0.96, 0], ...S.arc(0.95, 0.07, 0.05, -Q, 0), ...S.arc(0.95, 0.12, 0.05, 0, Q), [0.84, 0.17], [0.8, 0.13], [0, 0.13]])), S.shell);
		S.mesh(d, new T.CircleGeometry(0.8, 80), S.deck, 0, 0, 0.132); S.mesh(d, new T.TorusGeometry(0.82, 0.016, 10, 110), S.metal, 0, 0, 0.16); S.mesh(d, new T.TorusGeometry(0.62, 0.012, 10, 100), S.metal, 0, 0, 0.14);
		const bolts = Array.from({ length: 8 }, (_, i) => { const p = S.group(d); p.rotation.z = i / 8 * P2 + Q / 4; return S.mesh(p, S.rod(0.045, 0.3).rotateZ(Q), i % 2 ? S.metal : A, 0.68, 0, 0.17); });
		const wheel = S.group(d, 0, 0, 0.3); S.mesh(wheel, new T.TorusGeometry(0.36, 0.038, 14, 80), A); S.mesh(wheel, Z(S.disc(0.12, 0.24, 0.04)), S.metal, 0, 0, -0.16); for (let i = 0; i < 3; i++) { const p = S.group(wheel); p.rotation.z = i / 3 * P2; S.mesh(p, S.rod(0.026, 0.36).rotateZ(Q), S.metal, 0.18, 0, 0); S.mesh(p, S.ball(0.062), C, 0.42, 0, 0); }
		const LEN = 9; w.scale.setScalar(0.78);
		return { dir: [0.42, 0.22, 1], rest: 4.6, fit: 1.12, x: -0.3, tick(t) {
			t %= LEN; const un = seg(t, 0.4, 2) * (1 - seg(t, 7.4, 8.8)), o = back(seg(t, 2.1, 3.6)) * (1 - seg(t, 5.9, 7.2));
			wheel.rotation.z = -un * 7; bolts.forEach((b) => { b.position.x = 0.68 - 0.12 * seg(un, 0.5, 1); }); hinge.rotation.y = -2.2 * o; lamp.intensity = 5 * Math.max(0, o); w.position.x = 0.44 * o;
		} };
	},

	/** Король приземляется, пешки вокруг подпрыгивают волной */
	king(S, g) {
		const { Q, FLOOR } = S, k = S.group(g, 0, FLOOR); k.scale.setScalar(0.94);
		S.mesh(k, S.lathe([[0, 0], ...S.arc(0.46, 0.07, 0.07, -Q, Q), [0.42, 0.18], ...S.smooth([[0.38, 0.2], [0.33, 0.32], [0.2, 0.56], [0.155, 0.9], [0.18, 1.22]], 30), ...S.arc(0.24, 1.27, 0.045, -Q, Q), [0.17, 1.33], ...S.smooth([[0.17, 1.34], [0.2, 1.46], [0.3, 1.7], [0.29, 1.76], [0.18, 1.82], [0.06, 1.86]], 30), [0, 1.86]]), S.shell);
		S.ring(k, 0.44, 0.022, 0.17); S.ring(k, 0.235, 0.02, 1.36); S.ring(k, 0.3, 0.018, 1.74, S.candy(A)); S.mesh(k, S.ball(0.07), A, 0, 1.9); S.mesh(k, S.slab(0.07, 0.3, 0.02, 0.07, 0.015), A, 0, 2.07); S.mesh(k, S.slab(0.22, 0.07, 0.02, 0.07, 0.015), A, 0, 2.09);
		const pawn = S.lathe([[0, 0], ...S.arc(0.12, 0.025, 0.025, -Q, Q), ...S.smooth([[0.1, 0.06], [0.05, 0.16], [0.045, 0.22]], 10), ...S.arc(0.07, 0.235, 0.015, -Q, Q, 4), ...S.arc(0, 0.32, 0.085, -0.9, Q, 12)], 40), ring = Array.from({ length: 9 }, (_, i) => S.mesh(g, pawn, i % 3 ? S.metal : i % 2 ? UP : DOWN));
		return { dir: [0.2, 0.34, 1], at: -0.02, rest: 3.4, tick(t) {
			const u = t % 5, up = seg(u, 0, 1.1), fall = drop(u - 1.6); k.position.y = FLOOR + 0.42 * up * (u < 1.6 ? 1 : fall); k.rotation.y = -t * 0.35 - seg(u, 0.2, 1.7) * P2;
			ring.forEach((p, i) => { const a = i / 9 * P2 + t * 0.12, q = (u - 2.0 - Math.abs(((i / 9 + 0.5) % 1) - 0.5) * 0.7) / 0.45; S.put(p, Math.sin(a) * 0.88, FLOOR + (q > 0 && q < 1 ? Math.sin(q * Math.PI) * 0.24 : 0), Math.cos(a) * 0.88); });
		} };
	},

	/** Пешка учится: прыгает с тумбы на тумбу */
	pawn(S, g) {
		const { Q, FLOOR } = S, at = [0, 1, 2].map((i) => { const a = i / 3 * P2 + 0.5, h = 0.24 + i * 0.26; return { x: Math.sin(a) * 0.62, z: Math.cos(a) * 0.62, h }; });
		const pads = at.map((p, i) => { const o = S.group(g, p.x, FLOOR, p.z); S.mesh(o, S.disc(0.4, p.h, 0.05), i === 2 ? C : S.shell); S.ring(o, 0.34, 0.012, p.h); return o; });
		const w = S.group(g), b = S.group(w); S.mesh(b, S.lathe([[0, 0], ...S.arc(0.27, 0.05, 0.05, -Q, Q), [0.24, 0.13], ...S.smooth([[0.21, 0.14], [0.13, 0.3], [0.095, 0.52]], 20), ...S.arc(0.17, 0.545, 0.028, -Q, Q, 5), [0.1, 0.58], ...S.arc(0, 0.76, 0.2, -1.05, Q, 16)]), A); S.ring(b, 0.25, 0.016, 0.115); S.ring(b, 0.155, 0.014, 0.58);
		return { dir: [0.1, 0.42, 1], rest: 2.75, tick(t) {
			const u = t / 1.3, i = Math.floor(u) % 3, q = u % 1, a = at[i], c = at[(i + 1) % 3], f = seg(q, 0.3, 0.8), land = q - 0.8, sq = q < 0.3 ? -0.16 * Math.sin(q / 0.3 * Math.PI) : land > 0 ? -0.2 * Math.exp(-land * 14) * Math.cos(land * 40) : 0.1 * Math.sin(f * Math.PI);
			S.put(w, a.x + (c.x - a.x) * f, FLOOR + a.h + (c.h - a.h) * f + Math.sin(f * Math.PI) * 0.5, a.z + (c.z - a.z) * f); b.scale.set(1 - sq * 0.5, 1 + sq, 1 - sq * 0.5); b.rotation.x = Math.sin(f * P2) * 0.18;
			pads.forEach((p, j) => { p.position.y = FLOOR - (j === (i + 1) % 3 && land > 0 ? 0.06 * Math.exp(-land * 12) : 0); });
		} };
	},

	/** Весы: шарики падают то в одну чашу, то в другую */
	scales(S, g) {
		const { Q, FLOOR } = S; S.mesh(g, S.lathe([[0, 0], ...S.arc(0.36, 0.05, 0.05, -Q, Q), ...S.smooth([[0.3, 0.11], [0.1, 0.24], [0.055, 0.5], [0.05, 1.7]], 30), ...S.arc(0.07, 1.76, 0.05, -Q, Q), [0, 1.82]]), S.shell, 0, FLOOR); S.ring(g, 0.33, 0.016, FLOOR + 0.1);
		const beam = S.group(g, 0, FLOOR + 1.84); S.mesh(beam, S.slab(1.9, 0.075, 0.035, 0.075, 0.02), S.metal); S.mesh(beam, S.ball(0.1), A); [-1, 1].forEach((s) => S.mesh(beam, S.ball(0.065), C, s * 0.92, 0, 0));
		const bowl = S.lathe([[0, -0.02], ...S.smooth([[0.1, -0.015], [0.26, 0.04], [0.36, 0.14]], 14), ...S.arc(0.365, 0.15, 0.014, 0, Math.PI, 4), ...S.smooth([[0.34, 0.14], [0.25, 0.06], [0.1, 0.01]], 14), [0, 0.005]]), L = 1.0;
		const pans = [-1, 1].map(() => { const p = S.group(g), b = S.group(p, 0, -L); S.mesh(b, bowl, S.shell); S.ring(b, 0.365, 0.014, 0.16); for (let i = 0; i < 3; i++) { const a = i / 3 * P2, r = S.mesh(p, S.rod(0.008, Math.hypot(0.36, L - 0.16)), S.metal, Math.cos(a) * 0.18, -(L - 0.16) / 2, Math.sin(a) * 0.18); r.quaternion.setFromUnitVectors(new S.T.Vector3(0, 1, 0), new S.T.Vector3(-Math.cos(a) * 0.36, L - 0.16, -Math.sin(a) * 0.36).normalize()); } return b; });
		const order = [0, 1, 0, 0, 1, 1, 0, 1], cnt = [0, 0], spots = [[0, 0.1, 0.11], [-0.11, 0.1, -0.06], [0.11, 0.1, -0.06], [0, 0.26, 0]], R = 0.105;
		const balls = order.map((s, i) => { const p = spots[cnt[s]++]; return { s, p, at: 0.6 + i * 0.85, m: S.mesh(pans[s], S.ball(R), s ? [UP, A, UP, A][i % 4] : [DOWN, C, DOWN, C][i % 4]) }; }), sp = spring(28, 2.6), LEN = 10;
		return { dir: [0.16, 0.2, 1], rest: 4.4, tick(t, dt) {
			t %= LEN; let load = 0; const go = seg(t, 9, 9.7);
			balls.forEach(({ s, p, at, m }) => { const u = t - at, k = drop(u); m.visible = u > 0 && go < 0.99; S.put(m, p[0], p[1] + k * 1.0, p[2]); m.scale.setScalar(Math.max(0.01, Math.min(1, u * 6) * (1 - go))); if (u > 0.38) load += (s ? -1 : 1) * (1 - go); });
			const a = sp.to(load * 0.13, dt); beam.rotation.z = a; pans.forEach((b, i) => { const s = i ? 1 : -1, p = b.parent; S.put(p, Math.cos(a) * s * 0.92, FLOOR + 1.84 + Math.sin(a) * s * 0.92, 0); p.rotation.z = -sp.v * 0.06; });
		} };
	},

	/** Гири ложатся на платформу, стрелка показывает вес */
	weights(S, g) {
		const { T, Q, FLOOR } = S, base = S.group(g, 0, FLOOR); S.mesh(base, S.slab(1.7, 0.56, 0.12, 0.95, 0.05), S.shell, 0, 0.3, 0);
		const dial = S.group(base, 0, 0.3, 0.485); S.mesh(dial, new T.CircleGeometry(0.21, 60), '#d8cbb8'); S.mesh(dial, new T.TorusGeometry(0.215, 0.016, 10, 80), S.metal, 0, 0, 0.004); const arrow = S.group(dial, 0, -0.03, 0.014); S.mesh(arrow, S.slab(0.018, 0.17, 0.006, 0.012, 0.003), DOWN, 0, 0.075, 0); S.mesh(dial, S.ball(0.024), S.shell, 0, -0.03, 0.015);
		for (let i = 0; i < 9; i++) { const a = -2 + i * 0.5, m = S.mesh(dial, new T.BoxGeometry(0.007, 0.03, 0.004), S.shell, Math.sin(a) * 0.175, Math.cos(a) * 0.175 - 0.0, 0.004); m.rotation.z = -a; }
		const plate = S.group(g); S.mesh(plate, S.disc(0.8, 0.07, 0.03), S.shell); S.ring(plate, 0.72, 0.014, 0.07); S.mesh(plate, S.rod(0.07, 0.24), S.metal, 0, -0.1, 0);
		const mk = (r, h, c) => { const o = S.group(plate); S.mesh(o, S.lathe([[0, 0], ...S.arc(r - 0.03, 0.03, 0.03, -Q, 0), ...S.arc(r - 0.05, h - 0.05, 0.05, 0, Q), [r * 0.36, h], ...S.smooth([[r * 0.3, h + 0.01], [r * 0.22, h + r * 0.22], [r * 0.4, h + r * 0.44], [r * 0.3, h + r * 0.62], [0, h + r * 0.66]], 24)]), c); S.ring(o, r * 0.99, 0.01, h * 0.5); return o; };
		const items = [[mk(0.34, 0.5, A), -0.32, 0.05, 0.6, 3], [mk(0.26, 0.38, S.metal), 0.3, -0.18, 1.7, 2], [mk(0.19, 0.28, C), 0.28, 0.34, 2.7, 1], [mk(0.13, 0.2, UP), 0.62, 0.08, 3.6, 0.6]], sp = spring(90, 6), LEN = 8.5;
		return { dir: [0.24, 0.34, 1], rest: 5, tick(t, dt) {
			t %= LEN; let load = 0; items.forEach(([o, x, z, at, m], i) => { const u = t - at, off = seg(t, 7.0 + i * 0.12, 7.7 + i * 0.12); o.visible = u > 0 && off < 0.99; S.put(o, x, 0.075 + drop(u) * 1.2 + off * 0.9, z); o.scale.setScalar(Math.max(0.01, Math.min(1, u * 5) * (1 - off))); if (u > 0.39) load += m * (1 - off); });
			const x = sp.to(load, dt); plate.position.y = FLOOR + 0.72 - x * 0.012; arrow.rotation.z = 2 - x * 0.56;
		} };
	},

	/** Кубик подпрыгивает и ложится новой стороной */
	die(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g), d = S.group(w), H = 0.56, o = 0.29, pip = S.lathe([[0, 0], [0.1, 0], [0.1, 0.012], [0.085, 0.022], [0, 0.022]], 32);
		S.mesh(d, S.slab(2 * H, 2 * H, 0.2, 2 * H, 0.13), A);
		const face = [[1], [2], [3], [4], [5], [6]].map(([n]) => ({ 1: [[0, 0]], 2: [[-o, -o], [o, o]], 3: [[-o, -o], [0, 0], [o, o]], 4: [[-o, -o], [o, o], [-o, o], [o, -o]], 5: [[-o, -o], [o, o], [-o, o], [o, -o], [0, 0]], 6: [[-o, -o], [o, o], [-o, o], [o, -o], [-o, 0], [o, 0]] })[n]);
		[[0, 0], [-Q, 0], [0, -Q], [0, Q], [Q, 0], [2 * Q, 0]].forEach(([x, z], i) => { const f = S.group(d); f.rotation.set(x, 0, z); face[i].forEach(([a, b]) => S.mesh(f, pip, i === 0 ? DOWN : S.shell, a, H - 0.004, b)); });
		const axes = [[1, 0, 0], [0, 0, 1], [1, 0, 0], [0, 0, -1]].map((a) => new T.Vector3(...a)), q0 = new T.Quaternion(), q1 = new T.Quaternion(); let was = 0;
		return { dir: [0.5, 0.5, 1], rest: 2.2, tick(t) {
			const u = t / 1.9, n = Math.floor(u), q = u - n; for (; was < n; was++) q0.premultiply(q1.setFromAxisAngle(axes[was % 4], Q));
			const f = seg(q, 0.1, 0.52), k = q < 0.52 ? Math.sin(Math.min(1, Math.max(0, (q - 0.08) / 0.44)) * Math.PI) * 0.62 : q < 0.7 ? Math.sin((q - 0.52) / 0.18 * Math.PI) * 0.06 : 0;
			d.quaternion.copy(q1.setFromAxisAngle(axes[n % 4], Q * f).multiply(q0)); const tilt = Math.abs(Math.sin(2 * Q * f)) * 0.1; S.put(w, 0, FLOOR + H + k + tilt, 0); w.rotation.y = 0.35 + t * 0.12;
		} };
	},

	/** Просадка: вниз шарик летит быстро, обратно поднимается долго */
	steps(S, g) {
		const { FLOOR } = S, H = [1.5, 1.02, 0.6, 0.26, 0.44, 0.66, 0.9], X = (i) => (i - 3) * 0.34, Z = (i) => 0.42 - (i - 3) ** 2 * 0.07;
		const bars = H.map((h, i) => { const b = S.group(g, X(i), FLOOR, Z(i)); S.mesh(b, S.disc(0.15, h, 0.04), i < 3 ? S.shell : i === 3 ? DOWN : i === 6 ? UP : S.shell); S.ring(b, 0.153, 0.011, h - 0.07, i < 3 ? S.candy(DOWN) : S.metal); return b; }), ball = S.mesh(g, S.ball(0.13), A);
		const hop = [0.42, 0.38, 0.34, 1.0, 1.0, 1.0], LEN = 7.6;
		return { dir: [-0.12, 0.34, 1], rest: 3.35, tick(t) {
			let u = t % LEN - 0.7, i = 0; while (i < 6 && u > hop[i]) u -= hop[i++];
			let x = X(i), y = H[i], z = Z(i), hit = i ? u : 9;
			if (i < 6 && u > 0) { const f = i < 3 ? u / hop[i] : seg(u, 0.35, 0.95), j = i + 1; hit = f > 0 && i >= 3 ? u : 9; x += (X(j) - x) * f; z += (Z(j) - z) * f; y += (H[j] - y) * (i < 3 ? f * f : f) + Math.sin(f * Math.PI) * (i < 3 ? 0.1 : 0.2); }
			const home = seg(t % LEN, LEN - 0.9, LEN - 0.1); if (home) { x += (X(0) - X(6)) * home; y += (H[0] - H[6]) * home + Math.sin(home * Math.PI) * 0.5; z += Math.sin(home * Math.PI) * 0.5; }
			S.put(ball, x, FLOOR + y + 0.13, z); ball.rotation.z = -x * 6; bars.forEach((b, j) => { b.position.y = FLOOR - (j === i && hit < 1 ? 0.05 * Math.exp(-hit * 9) * Math.cos(hit * 26) : 0); });
		} };
	},

	/** Монета со свечами: подлетает, крутится и встаёт на место */
	coin(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g), c = S.group(w), Z = (x) => x.rotateX(Q); S.mesh(c, Z(S.lathe([[0, -0.05], [0.68, -0.05], [0.71, -0.1], ...S.arc(0.8, -0.05, 0.05, -Q, 0), ...S.arc(0.8, 0.05, 0.05, 0, Q), [0.71, 0.1], [0.68, 0.05], [0, 0.05]])), S.metal);
		[1, -1].forEach((s) => { const f = S.group(c); f.rotation.y = s > 0 ? 0 : Math.PI; S.mesh(f, new T.CircleGeometry(0.67, 80), S.shell, 0, 0, 0.052); S.mesh(f, new T.TorusGeometry(0.58, 0.01, 8, 90), S.metal, 0, 0, 0.055); [[-0.28, -0.1, 0.3, DOWN], [0, 0.0, 0.44, A], [0.28, 0.1, 0.34, UP]].forEach(([x, y, h, col]) => { const k = S.candle(f, col, h, 0.15, 0.1, 0.1, x, y, 0.07); k.scale.z = 0.45; }); });
		S.mesh(g, S.lathe([[0, 0], ...S.arc(0.34, 0.05, 0.05, -Q, Q), [0.22, 0.12], [0.2, 0.09], [0, 0.09]]), S.shell, 0, FLOOR); S.ring(g, 0.32, 0.013, FLOOR + 0.1);
		return { dir: [0.24, 0.16, 1], rest: 0.1, tick(t) { const u = t % 6, f = seg(u, 0.8, 2.6); S.put(w, 0, FLOOR + 0.95 + Math.sin(Math.min(1, Math.max(0, (u - 0.8) / 1.8)) * Math.PI) * 0.3 + Math.sin(t * 1.2) * 0.02, 0); c.rotation.x = f * P2; w.rotation.y = 0.2 + seg(u, 3, 5.4) * P2; } };
	},

	/** Живой график: пять свечей меняют рост и цвет */
	candles(S, g) {
		const { FLOOR } = S, list = [0, 1, 2, 3, 4].map((i) => { const o = S.group(g, (i - 2) * 0.42, 0, 0.1 - Math.abs(i - 2) * 0.08), up = S.mesh(o, S.slab(0.28, 1, 0.05, 0.28, 0.02), UP), dn = S.mesh(o, S.slab(0.28, 1, 0.05, 0.28, 0.02), DOWN), st = S.mesh(o, S.rod(0.02, 1), S.metal); return { o, up, dn, st }; });
		const p = (x) => 0.95 + 0.34 * Math.sin(x * 1.1) + 0.24 * Math.sin(x * 2.3 + 1);
		return { dir: [0.3, 0.24, 1], rest: 2, tick(t) { list.forEach(({ o, up, dn, st }, i) => { const a = p(t * 0.5 + i * 0.8), b = p(t * 0.5 + i * 0.8 + 0.8), h = Math.max(0.1, Math.abs(b - a)); o.position.y = FLOOR + 0.2 + (a + b) / 2; up.visible = b >= a; dn.visible = b < a; up.scale.y = dn.scale.y = h; st.scale.y = h + 0.36; }); } };
	},

	/** Слитки: верхний поднимается, поворачивается и ложится обратно */
	ingots(S, g) {
		const { T, FLOOR } = S, sh = new T.Shape([[-0.32, 0], [0.32, 0], [0.23, 0.26], [-0.23, 0.26]].map(([x, y]) => new T.Vector2(x, y))), geo = new T.ExtrudeGeometry(sh, { depth: 1.05, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 4 }).translate(0, 0.03, -0.525);
		S.mesh(g, S.slab(1.62, 0.12, 0.05, 1.3, 0.03), S.shell, 0, FLOOR + 0.06); const Y = FLOOR + 0.12; S.mesh(g, geo, C, -0.37, Y); S.mesh(g, geo, C, 0.37, Y);
		const top = S.group(g), mark = (o) => { S.mesh(o, geo, A); const m = S.candle(o, S.shell, 0.3, 0.12, 0.09, 0.09); m.rotation.x = -Math.PI / 2; m.position.y = 0.3; m.scale.z = 0.35; }; mark(top);
		return { dir: [0.55, 0.42, 1], rest: 1.5, tick(t) { const u = t % 6, up = seg(u, 0.4, 1.7), d = u > 3.2 ? drop(u - 3.2) : 1; S.put(top, 0, Y + 0.33 + 0.62 * up * d + (u < 3.2 ? Math.sin(t * 2) * 0.02 * up : 0), 0); top.rotation.y = seg(u, 1, 3.1) * Math.PI; top.rotation.z = Math.sin(u * 2) * 0.06 * up * (u < 3.1 ? 1 - seg(u, 2.6, 3.1) : 0); } };
	},

	/** Замок: ключ входит, поворачивается, дужка отщёлкивается */
	key(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g, 0, FLOOR + 0.72), Z = (x) => x.rotateX(Q); S.mesh(w, S.slab(1.3, 1.16, 0.2, 0.46, 0.07), S.shell); S.mesh(w, S.slab(1.32, 0.035, 0.015, 0.48, 0.01), S.metal, 0, 0.36, 0); S.mesh(w, S.slab(1.32, 0.035, 0.015, 0.48, 0.01), S.metal, 0, -0.4, 0);
		const bow = S.group(w), c = new T.CatmullRomCurve3([[-0.4, 0.3], [-0.4, 0.78], [-0.36, 1.0], [-0.2, 1.16], [0, 1.2], [0.2, 1.16], [0.36, 1.0], [0.4, 0.78], [0.4, 0.52]].map(([x, y]) => new T.Vector3(x, y, 0))); S.mesh(bow, new T.TubeGeometry(c, 70, 0.085, 18), S.metal); S.mesh(bow, S.ball(0.085), S.metal, 0.4, 0.52);
		S.mesh(w, Z(S.lathe([[0.1, 0], [0.24, 0], ...S.arc(0.235, 0.03, 0.03, -Q, Q), [0.12, 0.05], [0.1, 0]])), A, 0, -0.03, 0.22); S.mesh(w, new T.CircleGeometry(0.12, 40), S.deck, 0, -0.03, 0.235);
		const k = S.group(w); S.mesh(k, S.rod(0.045, 0.6).rotateX(Q), S.metal, 0, 0, 0.05); S.mesh(k, new T.TorusGeometry(0.17, 0.05, 16, 60).rotateY(Q), A, 0, 0, 0.52); S.mesh(k, S.ball(0.05), C, 0, 0, 0.29); [-0.16, -0.06].forEach((z) => S.mesh(k, S.slab(0.03, 0.15, 0.01, 0.06, 0.005), S.metal, 0, -0.09, z));
		return { dir: [0.62, 0.3, 1], rest: 3.4, tick(t) { const u = t % 7, inn = seg(u, 0.3, 1.2) * (1 - seg(u, 6.0, 6.8)), r = seg(u, 1.4, 2.1) * (1 - seg(u, 5.0, 5.7)), o = back(seg(u, 2.1, 2.6)) * (1 - seg(u, 4.4, 4.9)); S.put(k, 0, -0.03, 0.85 - inn * 0.55); k.rotation.z = -r * Q; bow.position.y = o * 0.3; bow.rotation.y = seg(u, 2.6, 3.2) * (1 - seg(u, 3.8, 4.4)) * 0.5; w.position.y = FLOOR + 0.72 + 0.02 * Math.sin(t * 1.4); } };
	},

	/** Лупа идёт вдоль графика, свеча под ней подрастает */
	lens(S, g) {
		const { T, Q, FLOOR } = S, D = [[0.34, DOWN, 0.5], [0.46, DOWN, 0.36], [0.3, A, 0.42], [0.5, UP, 0.62], [0.4, UP, 0.86]], X = (i) => (i - 2) * 0.4; S.mesh(g, S.slab(2.05, 0.1, 0.05, 0.5, 0.03), S.deck, 0, FLOOR + 0.05);
		const bars = D.map(([h, c, y], i) => S.candle(g, c, h, 0.21, 0.13, 0.13, X(i), FLOOR + 0.2 + y, 0));
		const l = S.group(g); S.mesh(l, new T.TorusGeometry(0.4, 0.055, 18, 90), A); S.glass(l, new T.SphereGeometry(0.39, 48, 24).scale(1, 1, 0.16)); const hd = S.group(l); hd.rotation.z = Q * 0.55; S.mesh(hd, S.rod(0.035, 0.16), S.metal, 0, -0.5, 0); S.mesh(hd, S.lathe([[0, -1.1], ...S.arc(0.05, -1.07, 0.04, -Q, 0), [0.075, -0.66], [0.045, -0.56], [0, -0.56]], 48), S.shell); S.ring(hd, 0.062, 0.016, -0.6);
		return { dir: [0.18, 0.2, 1], rest: 1.3, tick(t) { const s = Math.sin(t * 0.7) * 2, x = s * 0.4, i = s + 2; let y = 0; D.forEach((d, j) => { y += d[2] * Math.max(0, 1 - Math.abs(i - j)); }); S.put(l, x, FLOOR + 0.2 + y, 0.5); l.rotation.set(0, -0.12, Math.sin(t * 1.4) * 0.05); bars.forEach((b, j) => b.scale.setScalar(1 + 0.42 * Math.exp(-((i - j) ** 2) * 3))); } };
	},

	/** Экономика: кольца с шариками крутятся вокруг ядра */
	armillary(S, g) {
		const { FLOOR } = S, w = S.group(g, 0, 0.09), a = S.bearing(w, 20), h = S.group(w), b = S.bearing(h, 14, [A, UP, A, DOWN]), core = S.mesh(w, S.ball(0.27), C); a.scale.setScalar(0.88); b.scale.setScalar(0.55);
		S.ring(w, 0.36, 0.01, 0); S.mesh(g, S.lathe([[0, 0], ...S.arc(0.36, 0.05, 0.05, -S.Q, S.Q), ...S.smooth([[0.26, 0.12], [0.1, 0.18], [0.12, 0.24]], 12), [0, 0.24]]), S.shell, 0, FLOOR - 0.08); S.ring(g, 0.32, 0.013, FLOOR + 0.03);
		return { dir: [0.3, 0.24, 1], rest: 2, tick(t) { a.turn(t * 0.5); b.turn(-t * 0.8); a.rotation.y = 0.3 + Math.sin(t * 0.4) * 0.25; h.rotation.set(t * 0.55, t * 0.4, 0); core.rotation.y = t; } };
	},

	/** Компас: стрелка срывается, качается и находит направление */
	compass(S, g) {
		const { T, Q, FLOOR } = S, w = S.group(g, 0, 0.0), f = S.group(w); f.rotation.x = 0.95; S.mesh(f, S.lathe([[0, -0.12], [0.86, -0.12], ...S.arc(0.92, -0.05, 0.07, -Q, 0), ...S.arc(0.92, 0.07, 0.07, 0, Q), [0.84, 0.14], [0.82, 0.03], [0, 0.03]]), S.shell); S.ring(f, 0.83, 0.016, 0.13); S.mesh(f, new T.CircleGeometry(0.82, 80).rotateX(-Q), S.deck, 0, 0.034);
		for (let i = 0; i < 24; i++) { const a = i / 24 * P2, L = i % 6 ? 0.07 : 0.17, m = S.mesh(f, S.slab(0.022, L, 0.008, 0.014, 0.004).rotateX(-Q), i % 6 ? S.metal : i ? A : DOWN, Math.sin(a) * (0.76 - L / 2), 0.045, -Math.cos(a) * (0.76 - L / 2)); m.rotation.y = -a; }
		const n = S.group(f, 0, 0.1), arm = (c, s) => { const q = new T.ConeGeometry(0.09, 0.56, 4).rotateY(Q / 2).scale(1, 1, 0.32).translate(0, 0.28, 0).rotateX(-Q); const m = S.mesh(n, q, c); m.rotation.y = s; }; arm(DOWN, 0); arm(S.metal, Math.PI); S.mesh(n, S.disc(0.08, 0.07, 0.025), A, 0, -0.02);
		S.glass(f, new T.CircleGeometry(0.83, 80).rotateX(-Q), 0, 0.15); S.mesh(g, S.lathe([[0, 0], ...S.arc(0.4, 0.05, 0.05, -Q, Q), ...S.smooth([[0.3, 0.12], [0.1, 0.3], [0.08, 0.95]], 20), [0, 0.95]]), S.shell, 0, FLOOR, -0.12); S.ring(g, 0.36, 0.014, FLOOR + 0.1).position.z = -0.12;
		const sp = spring(9, 1.1); return { dir: [0.12, 0.3, 1], rest: 3, tick(t, dt) { n.rotation.y = sp.to(t % 9 < 1.4 ? 2.6 : t % 9 < 5 ? -0.5 : 0.35, dt); w.position.y = 0.05 + Math.sin(t * 1.1) * 0.025; f.rotation.z = Math.sin(t * 0.8) * 0.05; } };
	},

	/** Равновесие: камни стоят друг на друге, верхний падает, и башня качается, но держится */
	stones(S, g) {
		const { FLOOR } = S, L = [[0.7, 0.24, S.shell], [0.52, 0.2, C], [0.38, 0.17, S.shell], [0.27, 0.14, A]], pile = []; let p = S.group(g, 0, FLOOR);
		L.forEach(([r, h, m], i) => { const o = S.group(p, 0, i ? L[i - 1][1] * 1.94 : 0); const k = S.mesh(o, S.ball(1), m, (i % 2 ? 1 : -1) * 0.03, h, 0); k.scale.set(r, h, r * 0.86); if (m === S.shell) { const q = S.ring(o, r * 1.0, 0.012, h); q.scale.z = 0.86; q.position.x = -0.03; } pile.push(o); p = o; });
		const top = S.mesh(p, S.ball(0.14), UP), sp = spring(26, 1.5);
		return { dir: [0.3, 0.26, 1], rest: 4.2, tick(t, dt) { const u = t % 7, d = drop(u - 0.5), off = seg(u, 6.1, 6.8); if (u >= 0.9 && u - dt < 0.9) sp.v += 1.1; const a = sp.to(0, dt) + Math.sin(t * 1.1) * 0.012; pile.forEach((o, i) => { o.rotation.z = a * (0.25 + i * 0.22) * (i % 2 ? -1 : 1.3); o.rotation.x = a * 0.2 * i; }); S.put(top, 0, 0.14 * 1.94 + 0.13 + d * 0.8 + off * 0.8, 0); top.scale.setScalar(Math.max(0.01, seg(u, 0.05, 0.4) * (1 - off))); } };
	},
};
