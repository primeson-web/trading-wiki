// «Цена ошибки»: два двойника торгуют на одном рынке, один по плану, другой с привычкой.
// Цена внутри сделки ходит шагами по 0,25R. Идеи бывают верные (цену чуть тянет к цели) и неверные
// (чуть тянет к стопу). Заранее их не различить. Отсюда всё остальное: дошла цена до стопа, значит
// идея скорее неверная, пошла в плюс, значит скорее верная. Силу тяги и долю верных идей задают винрейт и GOOD_AFTER_STOP.

export interface System {
	winrate: number; // доля сделок, дошедших до цели раньше стопа
	rr: number; // цель в R, кратна 0,25
	risk: number; // доля счёта на сделку
	cost: number; // расходы на сделку в R
	/** После стопа рынок считается монеткой: тянуть цену перестаёт. */
	coin?: boolean;
}
/** Нет поля, нет привычки. */
export interface Habits {
	stop?: number; // куда сдвинут стоп, в R (2 = минус 2R)
	lot?: number; // во сколько раз больше объём после каждого убытка подряд
	early?: number; // на каком плюсе закрывает, в R
	revenge?: number; // сколько лишних сделок подряд делает после убытка, пока не отыграется
}
export type Habit = keyof Habits;

export const TRADES = 100;
export const LOT_STEPS = 3; // объём растёт не больше трёх раз подряд
const Q = 4; // шагов в одном R

export interface Step {
	plan: number; // итог по плану в R, без расходов
	got: number; // итог той же сделки с привычкой
	size: number; // во сколько раз объём больше планового
	moved: boolean; // цена дошла до стопа, а он сдвинут
	early: boolean; // закрыта раньше цели
	extra: { r: number; size: number }[]; // лишние сделки: итог в R и объём
}
export interface Series { plan: Float64Array; got: Float64Array; steps: Step[] }

const hash = (a: number, b: number, c: number) => {
	let h = Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b) ^ Math.imul(c + 1, 0xc2b2ae35);
	h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
	h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
	return (h ^ (h >>> 15)) >>> 0;
};

/** Шанс пройти b шагов вверх раньше, чем a шагов вниз. */
export function reach(up: number, a: number, b: number): number {
	if (Math.abs(up - 0.5) < 1e-9) return a / (a + b);
	const r = (1 - up) / up;
	return (1 - r ** a) / (1 - r ** (a + b));
}

/** Доля верных идей среди сделок, которые выбило по стопу. Допущение модели: одна из трёх. */
export const GOOD_AFTER_STOP = 1 / 3;

/** Сила тяги и доля верных идей: винрейт ровно заданный, а из трёх выбитых стопом идей две неверные. */
export function tune(winrate: number, rr: number): { pull: number; good: number } {
	for (let pull = 0.01; ; pull += 0.002) {
		const hi = reach(0.5 + pull, Q, rr * Q), lo = reach(0.5 - pull, Q, rr * Q);
		const good = (winrate - lo) / (hi - lo);
		if ((good >= 0 && good <= 1 && (good * (1 - hi)) / (1 - winrate) <= GOOD_AFTER_STOP) || pull > 0.48) return { pull, good: Math.min(1, Math.max(0, good)) };
	}
}

interface Out { r: number; moved: boolean; early: boolean }

/** Одна сделка. Одинаковое зерно даёт одинаковое движение цены, что бы трейдер с ней ни делал. */
function trade(seed: number, up: number, target: number, h: Habits, coin: boolean): Out {
	const goal = target * Q;
	const take = h.early !== undefined && h.early < target ? h.early * Q : goal;
	let stop = Q, x = 0, moved = false, a = seed;
	for (;;) {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = Math.imul(a ^ (a >>> 15), a | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		x += ((t ^ (t >>> 14)) >>> 0) / 4294967296 < up ? 1 : -1;
		if (x >= take) return { r: x / Q, moved, early: take < goal };
		if (x > -stop) continue;
		if (moved || h.stop === undefined || h.stop <= 1) return { r: x / Q, moved, early: false };
		moved = true;
		stop = h.stop * Q;
		if (coin) up = 0.5;
	}
}

/** Сто сделок двух двойников. Счёт на старте равен 1. */
export function series(sys: System, h: Habits, seed: number, detail = true, tuned = tune(sys.winrate, sys.rr)): Series {
	const plan = new Float64Array(TRADES + 1), got = new Float64Array(TRADES + 1);
	const steps: Step[] = [];
	const coin = !!sys.coin;
	let a = 1, b = 1, losses = 0;
	plan[0] = got[0] = 1;
	const size = () => (h.lot ? h.lot ** Math.min(losses, LOT_STEPS) : 1);
	const book = (r: number) => {
		b = Math.max(0, b * (1 + sys.risk * size() * (r - sys.cost)));
		losses = r > 0 ? 0 : losses + 1;
	};
	for (let t = 0; t < TRADES; t++) {
		const up = hash(seed, t, 1) / 4294967296 < tuned.good ? 0.5 + tuned.pull : 0.5 - tuned.pull;
		const s = hash(seed, t, 2);
		const p = trade(s, up, sys.rr, {}, coin);
		a = Math.max(0, a * (1 + sys.risk * (p.r - sys.cost)));
		const g = h.stop || h.early ? trade(s, up, sys.rr, h, coin) : p;
		const load = size();
		book(g.r);
		const extra: Step['extra'] = [];
		// Отыгрыш: входы без идеи, поэтому цена для них просто монетка
		for (let k = 0; g.r <= 0 && k < (h.revenge ?? 0); k++) {
			const e = trade(hash(seed, t, 3 + k), 0.5, sys.rr, h, coin);
			extra.push({ r: e.r, size: size() });
			book(e.r);
			if (e.r > 0) break;
		}
		plan[t + 1] = a;
		got[t + 1] = b;
		if (detail) steps.push({ plan: p.r, got: g.r, size: load, moved: g.moved, early: g.early, extra });
	}
	return { plan, got, steps };
}

export interface Sum { usual: number; bad: number; dip: number }
export interface Many {
	plan: Sum; got: Sum;
	/** Доля серий, в которых с привычкой вышло лучше, чем по плану. */
	luck: number;
	plans: Float64Array; gots: Float64Array;
}

/** Самое глубокое падение от максимума. */
export function dip(path: ArrayLike<number>): number {
	let top = path[0], worst = 0;
	for (let i = 1; i < path.length; i++) {
		if (path[i] > top) top = path[i];
		worst = Math.max(worst, 1 - path[i] / top);
	}
	return worst;
}
const at = (xs: Float64Array, p: number) => xs.slice().sort()[Math.round(p * (xs.length - 1))];
const sum = (ends: Float64Array, dips: Float64Array): Sum => ({ usual: at(ends, 0.5), bad: at(ends, 0.1), dip: at(dips, 0.5) });

/** Много серий с одними правилами: обычный итог (медиана), неудачный (каждая десятая серия хуже) и просадка. */
export function many(sys: System, h: Habits, n = 1000, from = 0): Many {
	const [plans, gots, d1, d2] = [0, 1, 2, 3].map(() => new Float64Array(n));
	const tuned = tune(sys.winrate, sys.rr);
	let luck = 0;
	for (let i = 0; i < n; i++) {
		const s = series(sys, h, from + i, false, tuned);
		plans[i] = s.plan[TRADES]; gots[i] = s.got[TRADES];
		d1[i] = dip(s.plan); d2[i] = dip(s.got);
		if (gots[i] > plans[i] + 1e-12) luck++;
	}
	return { plan: sum(plans, d1), got: sum(gots, d2), luck: luck / n, plans, gots };
}

/** Серия, которая ближе всего к обычной и по плану, и с каждой привычкой: её показываем первой. */
export function typical(runs: Many[]): number {
	let best = 0, low = Infinity;
	for (let i = 0; i < runs[0].plans.length; i++) {
		const d = runs.reduce((s, r) => s + Math.abs(r.gots[i] / r.got.usual - 1), Math.abs(runs[0].plans[i] / runs[0].plan.usual - 1));
		if (d < low) { low = d; best = i; }
	}
	return best;
}
