// Сцены в статьях: человек с фонарём и каменные свечи, высоты которых считает src/lib/scenes.ts. Мир и свет те же, что на главной (world.js).
import * as T from 'three';
import World, { stoneList, farStones } from './world.js';

const TOP = 9, W = 1.9, GAP = 2.7, N = 20;

/** Свеча крупно. level: черта уровня */
const candle = {
	stones: [[1, 1], [1, 0.5], [1, 0.5], [-1, 3], [-1, 0.1]], half: 6,
	draw(S, { o, c, h, l, level }) {
		const k = Math.min(0.16, 8 / Math.max(1, h - l)), mid = (h + l) / 2, y = (p) => 4.7 + (p - mid) * k, a = y(Math.min(o, c)), b = Math.max(y(Math.max(o, c)), a + 0.12), up = c >= o ? 1 : 0, w = 3, side = level > 0.5 ? -1.2 : 0;
		for (let i = 0; i < 3; i++) S.kind(i, up);
		S.box(0, side, a, b, w, 0, 2.2); S.box(1, side, b, Math.max(b, y(h)), 0.2); S.box(2, side, Math.min(a, y(l)), a, 0.2);
		if (level > 0.5) S.box(3, 0, y(0) - 0.05, y(0) + 0.05, 10, -1.5, 0.12); else S.hide(3);
		// Человек стоит рядом на своей плите, чтобы не заслонять тень свечи
		S.box(4, side - 3.4, a - 0.3, a, 1.7);
		const R = side + 2.9, near = Math.abs(y(c) - y(o)) < 1.7;
		return { man: [side - 3.4, a], labels: level > 0.5 ? { high: [side, y(h) + 0.9], close: [R - 0.1, y(c) + (c < 0 ? -0.9 : 0.9)], level: [4.1, y(0) + 0.9] } : { high: [side, y(h) + 0.9], low: [side, y(l) - 0.9], close: [R, y(c) + (near ? (up ? 0.85 : -0.85) : 0)], open: [R, y(o) + (near ? (up ? -0.85 : 0.85) : 0)] } };
	},
};

/** График и линия под ним (стоп или средняя). Свечи после out ещё не случились или уже без сделки: они стеклянные */
const chart = (ends) => ({
	stones: [...Array.from({ length: N }, () => [1, 1]), ...Array.from({ length: N }, () => [-1, 2.6]), [3, -0.6]], half: 8,
	draw(S, { path, line, out }) {
		const n = Math.round(out), all = [...path, ...line.slice(0, n)], lo = Math.min(...all), hi = Math.max(...all), k = Math.min(0.13, 6.6 / Math.max(1, hi - lo)), y = (p) => 4.3 + (p - (lo + hi) / 2) * k, X = (i) => (S.wide ? -7.1 : -5.5) + i * 0.555;
		for (let i = 0; i < N; i++) {
			const a = path[i], b = path[i + 1], live = i < n;
			S.kind(i, live ? (b >= a ? 1 : 0) : 3, live ? 1 : -0.35); S.box(i, X(i), y(Math.min(a, b)), Math.max(y(Math.max(a, b)), y(Math.min(a, b)) + 0.08), 0.44, 0, 0.8);
			if (live) S.box(N + i, X(i), y(line[i]) - 0.045, y(line[i]) + 0.045, 0.555, 0.5, 0.1); else S.hide(N + i);
		}
		if (ends) S.hide(N * 2); else S.box(N * 2, X(N / 2), y(0) - 0.015, y(0) + 0.015, 12.4, -0.9, 0.05);
		const f = Math.max(1, Math.min(N, out)) - 1, i = Math.floor(f), top = (j) => y(Math.max(path[j], path[Math.min(N, j + 1)])), man = top(i) + (top(Math.min(N - 1, i + 1)) - top(i)) * (f - i), end = [X(f), man + 2.7];
		return { man: [X(f), man], labels: ends ? { end, stop: [X(n - 1) + 1, y(line[n - 1]) - 0.8] } : { start: [X(0) - 1.2, y(0) + 0.1], end, stop: [X(1), y(line[0]) - 0.9] } };
	},
});

// stones: подвижные камни [вид, жар], по порядку. half: сколько места по ширине нужно на телефоне. draw: ставит камни и говорит, где стоит человек и подписи
const MODES = {
	candle, breakout: candle, trail: chart(false), sweep: chart(false), lag: chart(true),
	// Пятница, пустота, понедельник
	gap: {
		stones: [[1, 1], [3, -0.7], [0, 1.6], [-1, 3]], half: 6,
		draw(S, { stop, gap }) {
			const k = 0.072, top = Math.min(8.2, 5.8 + Math.max(gap, stop) * k / 2), y = top - gap * k, line = top - stop * k;
			S.box(0, -2.4, top - 2.4, top, W); S.box(1, 1.4, y, Math.max(top, y + 0.03), W * 0.92); S.box(2, 1.4, y - 1, y, W); S.box(3, -0.4, line - 0.05, line + 0.05, 7.4, 1.05, 0.12);
			return { man: [1.4, y], labels: { entry: [-2.4, top + 0.9], stop: [-4.6, line + 0.2], open: [1.4, y - 1.8] } };
		},
	},
	// Каждая ступень ниже на один убыток
	streak: {
		stones: [[-1, 0.15], ...Array.from({ length: 12 }, () => [0, 0.9])], half: 8,
		draw(S, { left, k }) {
			const n = Math.max(1, Math.round(k)), w = 0.86, x0 = (S.wide ? -6.6 : -5.6), X = (i) => x0 + i * (w + 0.06);
			S.box(0, X(0), 0, TOP, w, 0, 1.4);
			for (let i = 1; i <= 12; i++) if (i <= n) S.box(i, X(i), 0, TOP * left ** i, w, 0, 1.4); else S.hide(i);
			const f = Math.min(12, Math.max(0, k)), end = TOP * left ** f;
			return { man: [X(f), end], labels: { start: [X(0), TOP + 0.9], end: [X(f) + 1.5, end - 0.6] } };
		},
	},
	// Камни висят друг под другом: убытки пришли вместе. Черта: дневной лимит
	corr: {
		stones: [...Array.from({ length: 6 }, () => [0, 1]), [-1, 0.12], [-1, 0.12], [-1, 3]], half: 7,
		draw(S, { n, r }) {
			const m = Math.max(1, Math.round(n)), k = 7 / Math.max(6, m * r), w = 1.05, X = (i) => (S.wide ? -4.6 : -3.6) + i * (w + 0.08);
			for (let i = 0; i < 6; i++) if (i < m) S.box(i, X(i), TOP - (i + 1) * r * k, TOP - i * r * k, w, 0, 1.4); else S.hide(i);
			const end = TOP - m * r * k, lim = TOP - 5 * k;
			S.box(6, X(-1) - 0.3, TOP - 0.4, TOP, 1.6); S.box(7, X(m) + 0.3, end - 0.4, end, 1.6); S.box(8, X(2.5), lim - 0.05, lim + 0.05, 9, -1.4, 0.12);
			return { man: [X(m) + 0.3, end], labels: { start: [X(-1) - 0.3, TOP - 1.1], end: [X(m) + 0.3, end - 1.1], limit: [X(0.3), lim - 0.9] } };
		},
	},
	// Попытки складываются в стену, выплата стоит рядом. Высота это деньги
	fee: {
		stones: [...Array.from({ length: 20 }, () => [0, 0.8]), [1, 1.2]], half: 5.4,
		draw(S, { cost, n, pay }) {
			const m = Math.max(1, Math.round(n)), k = 8.4 / Math.max(cost * m, pay), h = cost * k;
			for (let i = 0; i < 20; i++) if (i < m) S.box(i, -2, i * h, (i + 1) * h - Math.min(0.05, h * 0.2), 2.4 + ((i * 7) % 5) * 0.05, 0, 2); else S.hide(i);
			const p = Math.max(0.1, pay * k);
			S.box(20, 2, 0, p, 2, 0, 1.9);
			return { man: [1.8, p], labels: { all: [-2, m * h + 0.9], pay: [2, p > 2.2 ? p / 2 : -0.7] } };
		},
	},
	// Слева весь счёт в настоящем масштабе, справа его верхушка крупно
	limit: {
		stones: [[3, -0.8], [-1, 2], ...Array.from({ length: 24 }, () => [-1, 0.5])], half: 5.4,
		draw(S, { lim, n }) {
			const cap = TOP * lim / 100, m = Math.max(1, Math.round(n)), h = 7.2 / m;
			S.box(0, -2.4, 0, TOP - cap, 2); S.box(1, -2.4, TOP - cap, TOP, 2.05, 0, 1.95);
			for (let i = 0; i < 24; i++) if (i < m) S.box(i + 2, 1.7, i * h, (i + 1) * h - Math.min(0.06, h * 0.2), 2.3, 0, 1.9); else S.hide(i + 2);
			return { man: [1.5, 7.2], labels: { all: [-2.4, 4.4], cap: [-2.4, TOP + 0.9], one: [4.2, 7.2 - h / 2] } };
		},
	},
	// Ожидание стеклом, факт камнем, разница висит между ними
	news: {
		stones: [[3, -0.8], [-1, 0.15], [1, 1.5]], half: 5.4,
		draw(S, { exp, fact }) {
			const k = 0.023, e = exp * k, f = fact * k, d = f - e;
			S.box(0, -2.9, 0, e, W); S.box(1, 0, 0, f, W); S.kind(2, d >= 0 ? 1 : 0); S.box(2, 2.7, Math.min(e, f), Math.max(e, f, Math.min(e, f) + 0.06), 1.5);
			return { man: [0, f], labels: { exp: [-2.9, e + 0.9], fact: [0, Math.min(f / 2, f - 0.6)], gap: [2.7, Math.min(e, f) - 0.8] } };
		},
	},
	// Стена из ста камней: сколько из них погасло
	crowd: {
		stones: Array.from({ length: 100 }, () => [1, 1]), half: 5.4,
		draw(S, { p }) {
			const w = 0.72, h = 0.78;
			for (let i = 0; i < 100; i++) { const x = i % 10, y = 9 - Math.floor(i / 10), lost = i >= 100 - Math.round(p); S.kind(i, lost ? 0 : 1, lost ? 0.35 : 1.6); S.box(i, (x - 4.5) * (w + 0.06), y * (h + 0.06), y * (h + 0.06) + h, w, 0, 0.9); }
			return { man: [-3.4, 10 * (h + 0.06)], labels: { rest: [2.2, 10 * (h + 0.06) + 0.8], lost: [0, -0.8] } };
		},
	},
	// Слева потеря, под ногами остаток, справа подъём. Высоты в одном масштабе
	pit: {
		half: 5, stones: [[0, 1.2], [-1, 0.12], [1, 1.3], [0, 0.6], [1, 0.6], [1, 0.7], [1, 0.4], [1, 0.4]],
		draw(S, { d }) {
			const low = TOP * (1 - d);
			S.box(0, -GAP, low, TOP, W); S.box(1, 0, 0, low, W); S.box(2, GAP, low, TOP, W);
			S.box(3, -GAP, low - 0.7, low, 0.14); S.box(4, GAP, TOP, TOP + 0.8, 0.14);
			S.box(5, -5.6, 6.1, TOP, W, -0.4); S.box(6, -5.6, 5.1, 6.1, 0.14, -0.4); S.box(7, -5.6, TOP, TOP + 0.7, 0.14, -0.6);
			return { man: [-0.1, low], labels: { loss: [-GAP, TOP + 1.5], need: [GAP, TOP + 1.5], left: [0, Math.min(low / 2, low - 0.6)] } };
		},
	},
	// Камень висит от входа вниз до стопа: высота это стоп, ширина это объём. Контур: объём, который не меняют
	size: {
		stones: [[0, 1.1], [3, -1], [-1, 0.1]],
		draw(S, { stop, lots, fixed }) {
			const h = stop * 0.105, k = Math.min(5, 5.5 / lots), w = Math.max(0.3, lots * k), f = Math.max(0.3, fixed * k), top = Math.min(TOP, 5 + h / 2), low = top - h, man = -Math.max(w / 2 + 1.6, 2.5);
			S.box(0, 0, low, top, w); S.box(1, w / 2 + f / 2 + 0.9, low, top, f); S.box(2, man, top - 0.35, top, 1.9);
			return { man: [man, top], labels: { lots: [0, top + 1], stop: [Math.min(man, -w / 2 - 1.8), Math.min((low + top) / 2, top - 1.4)], fixed: [w / 2 + f / 2 + 0.9, low - 0.9] } };
		},
	},
	// График из двадцати сделок. Человек стоит на итоге
	series: {
		stones: [...Array.from({ length: N }, () => [1, 1]), [-1, 0.2], [3, -0.6]],
		draw(S, { path }) {
			const lo = Math.min(...path), hi = Math.max(...path), k = Math.min(1.1, 7.6 / Math.max(1, hi - lo)), base = 4.4 - ((lo + hi) / 2) * k, y = (p) => base + p * k, X = (i) => (S.wide ? -7.1 : -5.5) + i * 0.555;
			for (let i = 0; i < N; i++) { const a = path[i], b = path[i + 1]; S.kind(i, b >= a ? 1 : 0); S.box(i, X(i), y(Math.min(a, b)), y(Math.max(a, b)), 0.46, 0, 0.9); }
			const end = y(path[N]); S.box(N, X(N) + 0.75, end - 0.4, end, 1.7);
			S.box(N + 1, X(N / 2), y(0) - 0.02, y(0) + 0.02, 13.4, -0.9, 0.06);
			return { man: [X(N) + 0.6, end], labels: { start: [X(0) - 1.2, y(0) + 0.1], end: [X(N) + 0.7, end - 1.1] } };
		},
	},
	// Средства рядом с залогом. Горячая плита поперёк контура: порог стоп-аута
	margin: {
		half: 5, stones: [[0, 1.1], [-1, 0.12], [3, -1], [0, 2.4]],
		draw(S, { eq, m, out }) {
			const e = eq * TOP, g = m * TOP;
			S.box(0, -GAP, e, TOP, W); S.box(1, 0, 0, e, W); S.box(2, GAP, 0, g, W); S.box(3, GAP, g / 2 - 0.09, g / 2 + 0.09, W * 1.14, 0, W * 1.14);
			S.kind(1, out > 0.5 ? 0 : -1, 0.12 + out * 1.6);
			return { man: [-0.1, e], labels: { loss: [-GAP, TOP + 0.9], eq: [0, Math.min(e / 2, e - 0.6)], m: [GAP, g + 0.9], out: [GAP, g > 2.8 ? g / 2 - 0.8 : -0.8] } };
		},
	},
};

export default class Stage extends World {
	constructor(gl, low, kind) {
		const mode = typeof kind === 'string' ? MODES[kind] : kind; let r = 41; const rnd = () => { r = (r * 16807) % 2147483647; return (r - 1) / 2147483646; };
		super(gl, low, 0, { sun: new T.Vector3(26, 17, -46), list: stoneList((add) => { for (const [k, heat] of mode.stones) add(0, -60, 0, 1, 1, W, k, heat); if (!mode.clear) farStones((x, y, ...o) => add(x, y + 4, ...o), rnd); }) });
		this.mode = mode; this.now3 = null; this.speed = null; this.spots = {}; this.matrix = new T.Matrix4();
	}
	resize(w, h) {
		super.resize(w, h);
		this.wide = matchMedia('(min-width: 68.01rem)').matches; this.cam.fov = 30;
		// На широком экране слева стоит текст, поэтому сцена сдвинута вправо
		if (this.wide) this.cam.setViewOffset(w, h, -w * 0.17, 0, w, h); else this.cam.clearViewOffset();
		this.cam.updateProjectionMatrix();
	}
	/** Камень номер i от a до b по высоте */
	box(i, x, a, b, w, z = 0, deep = w < 0.2 ? w : W) {
		const d = this.mesh.geometry.attributes.dim, h = Math.max(0.03, b - a);
		d.setXYZ(i, w, h, deep); d.needsUpdate = true;
		this.mesh.setMatrixAt(i, this.matrix.makeTranslation(x, a + h / 2, z)); this.mesh.instanceMatrix.needsUpdate = true;
	}
	hide(i) { this.mesh.setMatrixAt(i, this.matrix.makeTranslation(0, -60, 0)); this.mesh.instanceMatrix.needsUpdate = true; }
	kind(i, k, heat) {
		const a = this.mesh.geometry.attributes.info;
		if (a.getX(i) === k && (heat === undefined || a.getZ(i) === heat)) return;
		a.setX(i, k); if (heat !== undefined) a.setZ(i, heat); a.needsUpdate = true;
	}
	/** Числа не прыгают, а догоняют цель пружиной */
	ease(goal, dt) {
		if (!this.now3 || dt === null) { this.now3 = structuredClone(goal); this.speed = {}; return; }
		const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, one = (x, v, g) => { for (let i = 0; i < n; i++) { v += ((g - x) * 30 - v * 10) * h; x += v * h; } return [x, v]; };
		for (const [k, g] of Object.entries(goal)) {
			if (Array.isArray(g)) { const v = this.speed[k] ??= g.map(() => 0); g.forEach((q, i) => { [this.now3[k][i], v[i]] = one(this.now3[k][i], v[i], q); }); }
			else [this.now3[k], this.speed[k]] = one(this.now3[k], this.speed[k] ?? 0, g);
		}
	}
	/** dt = null в ease ставит сцену сразу на место */
	view(t, dt, p, fade, goal) {
		this.ease(goal, dt);
		const at = this.mode.draw(this, this.now3), { cam } = this;
		this.look.lerp((this.to ??= new T.Vector2()).set(p.x - 0.5, p.y - 0.5), 1 - Math.exp(-dt * 1.6));
		const half = Math.tan(cam.fov * Math.PI / 360), far = Math.max(6.6 / half, (this.wide ? 12.5 : this.mode.half ?? 8) / (half * cam.aspect)), cx = this.wide ? -1.5 : 0;
		cam.position.set(cx + this.look.x * 3 + Math.sin(t * 0.11) * 0.3 - 1.5, 5.6 + this.look.y * 1.4, far); cam.lookAt(cx, 4.75, 0); cam.updateMatrixWorld();
		this.man.move(t, dt, at.man[0], at.man[1] + 0.03, 0.55, 0); this.man.updateMatrixWorld(true);
		this.paint(t, dt, p, fade, 0.1, 0.35);
		const v = this.at ??= new T.Vector3();
		for (const [k, [x, y]] of Object.entries(at.labels)) { v.set(x, y, W / 2).project(cam); this.spots[k] = [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; }
		return this.spots;
	}
}
