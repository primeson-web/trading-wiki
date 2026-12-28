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

/** Как двойник торгует с привычками. */
export interface Way {
	slip?: number; // как часто срывается, 0..1. По умолчанию каждый раз
	guard?: boolean; // правило: два убытка за день, и терминал закрыт до завтра
	perDay?: number; // плановых сделок в день
}
export const PER_DAY = 3;
export const GUARD_LOSSES = 2;

/** Условный проп-челлендж в долях стартового счёта. */
export interface Limits { target: number; daily: number; total: number }
export type Fate = 'pass' | 'daily' | 'total' | 'open';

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
	skipped: boolean; // правило закрыло день раньше этой сделки
}
export interface End { fate: Fate; at: number } // чем кончился челлендж и на какой сделке
export interface Series { plan: Float64Array; got: Float64Array; steps: Step[]; planEnd: End; gotEnd: End }

/** Следит за лимитами после каждого закрытия. Первое событие решает всё. */
class Judge {
	end: End = { fate: 'open', at: TRADES };
	private dayStart = 1;
	private limits: Limits;
	constructor(limits: Limits) { this.limits = limits; }
	morning(balance: number) { this.dayStart = balance; }
	see(balance: number, at: number) {
		if (this.end.fate !== 'open') return;
		const { target, daily, total } = this.limits, E = 1e-9;
		const fate: Fate = balance < 1 - total - E ? 'total' : balance < this.dayStart - daily - E ? 'daily' : balance >= 1 + target - E ? 'pass' : 'open';
		if (fate !== 'open') this.end = { fate, at };
	}
}
export const LIMITS: Limits = { target: 0.1, daily: 0.05, total: 0.1 };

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

/** Сделки по плану для первых тысячи зёрен. От привычек они не зависят, поэтому считаются один раз на систему. */
const KEEP = 1000;
class Plans {
	private r = new Float64Array(KEEP * TRADES).fill(NaN);
	get(sys: System, seed: number, t: number, s: number, up: number): Out {
		const i = seed * TRADES + t;
		let r = seed < KEEP ? this.r[i] : NaN;
		if (r !== r) { r = trade(s, up, sys.rr, {}, !!sys.coin).r; if (seed < KEEP) this.r[i] = r; }
		return { r, moved: false, early: false };
	}
}
let kept: { key: string; plans: Plans } | null = null;
const plansOf = (sys: System) => {
	const key = `${sys.winrate} ${sys.rr} ${!!sys.coin}`;
	return (kept?.key === key ? kept : (kept = { key, plans: new Plans() })).plans;
};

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
export function series(sys: System, h: Habits, seed: number, way: Way = {}, limits = LIMITS, detail = true, tuned = tune(sys.winrate, sys.rr), plans = plansOf(sys)): Series {
	const plan = new Float64Array(TRADES + 1), got = new Float64Array(TRADES + 1);
	const steps: Step[] = [];
	const coin = !!sys.coin, slip = way.slip ?? 1, perDay = way.perDay ?? PER_DAY;
	const jp = new Judge(limits), jg = new Judge(limits);
	let a = 1, b = 1, losses = 0, today = 0;
	plan[0] = got[0] = 1;
	// Срыв на каждой сделке решается один раз, поэтому реже срываться значит срываться в части тех же мест
	const slips = (t: number, n: number) => slip >= 1 || hash(seed, t, 20 + n) / 4294967296 < slip;
	const book = (r: number, size: number, t: number) => {
		b = Math.max(0, b * (1 + sys.risk * size * (r - sys.cost)));
		if (r > 0) losses = 0; else { losses++; today++; }
		jg.see(b, t);
	};
	for (let t = 0; t < TRADES; t++) {
		if (t % perDay === 0) {
			jp.morning(a); jg.morning(b);
			today = 0;
			if (way.guard) losses = 0; // новый день с обычного лота
		}
		const up = hash(seed, t, 1) / 4294967296 < tuned.good ? 0.5 + tuned.pull : 0.5 - tuned.pull;
		const s = hash(seed, t, 2);
		const p = plans.get(sys, seed, t, s, up);
		a = Math.max(0, a * (1 + sys.risk * (p.r - sys.cost)));
		jp.see(a, t);
		plan[t + 1] = a;
		const shut = () => !!way.guard && today >= GUARD_LOSSES;
		if (shut()) {
			got[t + 1] = b;
			if (detail) steps.push({ plan: p.r, got: 0, size: 0, moved: false, early: false, extra: [], skipped: true });
			continue;
		}
		const now: Habits = { stop: h.stop && slips(t, 0) ? h.stop : undefined, early: h.early && slips(t, 2) ? h.early : undefined };
		const size = () => (h.lot && slips(t, 1) ? h.lot ** Math.min(losses, LOT_STEPS) : 1);
		// Цель взята, а стоп не тронут: сдвинутый стоп ничего бы не изменил
		const g = now.early || (now.stop && p.r <= 0) ? trade(s, up, sys.rr, now, coin) : p;
		const load = size();
		book(g.r, load, t);
		const extra: Step['extra'] = [];
		// Отыгрыш: входы без идеи, поэтому цена для них просто монетка
		const again = h.revenge && g.r <= 0 && slips(t, 3) ? h.revenge : 0;
		for (let k = 0; k < again && !shut(); k++) {
			const e = trade(hash(seed, t, 3 + k), 0.5, sys.rr, now, coin);
			const n = size();
			extra.push({ r: e.r, size: n });
			book(e.r, n, t);
			if (e.r > 0) break;
		}
		got[t + 1] = b;
		if (detail) steps.push({ plan: p.r, got: g.r, size: load, moved: g.moved, early: g.early, extra, skipped: false });
	}
	return { plan, got, steps, planEnd: jp.end, gotEnd: jg.end };
}

export interface Sum { usual: number; bad: number; dip: number }
export interface Many {
	plan: Sum; got: Sum;
	/** Доля серий, в которых с привычкой вышло лучше, чем по плану. */
	luck: number;
	plans: Float64Array; gots: Float64Array;
	/** Сколько серий чем кончились на челлендже. */
	planFates: Record<Fate, number>; gotFates: Record<Fate, number>;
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

/** Много серий с одними правилами: обычный итог (медиана), неудачный (каждая десятая серия хуже) и просадка.
 *  Генератор отдаёт управление каждые двадцать серий, чтобы страница не замирала. */
export function* batches(sys: System, h: Habits, way: Way = {}, limits = LIMITS, n = 1000): Generator<void, Many> {
	const [plans, gots, d1, d2] = [0, 1, 2, 3].map(() => new Float64Array(n));
	const tuned = tune(sys.winrate, sys.rr), known = plansOf(sys);
	const none = () => ({ pass: 0, daily: 0, total: 0, open: 0 });
	const planFates = none(), gotFates = none();
	let luck = 0;
	for (let i = 0; i < n; i++) {
		const s = series(sys, h, i, way, limits, false, tuned, known);
		plans[i] = s.plan[TRADES]; gots[i] = s.got[TRADES];
		d1[i] = dip(s.plan); d2[i] = dip(s.got);
		planFates[s.planEnd.fate]++; gotFates[s.gotEnd.fate]++;
		if (gots[i] > plans[i] + 1e-12) luck++;
		if (i % 20 === 19) yield;
	}
	return { plan: sum(plans, d1), got: sum(gots, d2), luck: luck / n, plans, gots, planFates, gotFates };
}
export function many(sys: System, h: Habits, way: Way = {}, limits = LIMITS, n = 1000): Many {
	const g = batches(sys, h, way, limits, n);
	for (;;) { const x = g.next(); if (x.done) return x.value; }
}

/** Доли в целых процентах, которые в сумме дают ровно 100. */
export function hundred(xs: number[]): number[] {
	const all = xs.reduce((a, b) => a + b, 0) || 1, exact = xs.map((x) => (x / all) * 100), out = exact.map(Math.floor);
	const left = 100 - out.reduce((a, b) => a + b, 0);
	exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++);
	return out;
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
