// Лента рынка для игры «Выживи 30 сделок»: 5-минутные свечи, все таймфреймы из них,
// а левее начала архива дневные курсы ФРС. Без DOM: ту же логику гоняет tools/check-game.mjs.
// Время: номер 5-минутки «терминального» времени (Нью-Йорк + 7 ч), день закрывается в 17:00 Нью-Йорка.
export interface Candle { o: number; h: number; l: number; c: number }
export interface Bar extends Candle { t: number }
export interface PairMeta { pair: string; scale: number; spread: number; t0: number; first: number; n: number }
export interface SeriesMeta { code: string; start: string; weeks: number; offset: number; first: number; scale: number }
export interface News { t: number; kind: string; cur: string[]; title: string; text: string; src: string; planned: boolean }

export const DAY = 288;
export const TFS = [
	{ id: 'M5', name: '5м', n: 1 }, { id: 'M15', name: '15м', n: 3 }, { id: 'M30', name: '30м', n: 6 }, { id: 'H1', name: '1ч', n: 12 },
	{ id: 'H4', name: '4ч', n: 48 }, { id: 'D', name: 'День', n: DAY }, { id: 'W', name: 'Нед', n: DAY * 7 }, { id: 'MN', name: 'Мес', n: 0 },
] as const;
export type Tf = (typeof TFS)[number]['id'];
const N = Object.fromEntries(TFS.map((x) => [x.id, x.n])) as Record<Tf, number>;
export const toDate = (t: number) => new Date(t * 300000);

/** К какой свече таймфрейма относится 5-минутка: растущий номер. 1 января 1970 был четверг, неделя с понедельника. */
export function keyOf(tf: Tf, t: number) {
	if (tf === 'MN') { const d = toDate(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
	if (tf === 'W') return Math.floor((Math.floor(t / DAY) + 3) / 7);
	return Math.floor(t / N[tf]);
}

/** Дневные курсы ФРС до начала архива. Кроссы считаются через доллар. */
export function fedDaily(buf: ArrayBuffer, meta: SeriesMeta[], pair: string, before: number): Bar[] {
	const dv = new DataView(buf);
	const read = (code: string) => {
		const m = meta.find((x) => x.code === code)!;
		const day0 = Math.round(Date.parse(m.start) / 86400000);
		const out = new Map<number, number>();
		for (let i = 0, cur = m.first; i < m.weeks * 5; i++) {
			const d = dv.getInt16((m.offset + i) * 2, true);
			if (d === -32768) continue;
			cur += d;
			out.set(day0 + Math.floor(i / 5) * 7 + (i % 5), cur / m.scale);
		}
		return out;
	};
	const known = (p: string) => meta.some((m) => m.code === p);
	const [base, quote] = [pair.slice(0, 3), pair.slice(3)];
	if (!known(pair) && !(known(`${base}USD`) && known(`USD${quote}`))) return [];
	let src: Map<number, number>;
	if (meta.some((m) => m.code === pair)) src = read(pair);
	else {
		const a = read(`${base}USD`), b = read(`USD${quote}`);
		src = new Map([...a].filter(([d]) => b.has(d)).map(([d, v]) => [d, v * b.get(d)!]));
	}
	const out: Bar[] = [];
	let prev = NaN;
	for (const [d, c] of src) {
		if (d * DAY >= before) break;
		const o = Number.isNaN(prev) ? c : prev;
		out.push({ t: d * DAY, o, h: Math.max(o, c), l: Math.min(o, c), c });
		prev = c;
	}
	return out;
}

function group(bars: Bar[], tf: Tf) {
	const out: Bar[] = [];
	let key = NaN;
	for (const b of bars) {
		const k = keyOf(tf, b.t);
		if (k !== key) { out.push({ ...b }); key = k; continue; }
		const g = out[out.length - 1];
		g.h = Math.max(g.h, b.h); g.l = Math.min(g.l, b.l); g.c = b.c;
	}
	return out;
}

export class Feed {
	readonly meta: PairMeta;
	readonly n: number;
	readonly pip: number;
	/** Условный спред в цене. */
	readonly spread: number;
	private bars: Bar[] = [];
	/** Закрытые свечи по всему архиву. Наружу отдаём только то, что уже наступило. */
	private agg = new Map<Tf, Bar[]>();
	private old: Bar[];
	/** Есть ли дневная история левее архива. */
	readonly deep: boolean;

	constructor(meta: PairMeta, buf: ArrayBuffer, fed: (before: number) => Bar[]) {
		this.meta = meta;
		const b = new Uint8Array(buf);
		let p = 0, t = meta.t0 - 1, prev = meta.first;
		const v = () => { let n = 0, s = 0, x; do { x = b[p++]; n |= (x & 127) << s; s += 7; } while (x > 127); return n; };
		const z = () => { const n = v(); return n & 1 ? -((n + 1) >> 1) : n >> 1; };
		for (let i = 0; i < meta.n; i++) {
			t += v();
			const o = prev + z(), up = v(), dn = v(), c = o + z();
			this.bars.push({ t, o: o / meta.scale, h: (Math.max(o, c) + up) / meta.scale, l: (Math.min(o, c) - dn) / meta.scale, c: c / meta.scale });
			prev = c;
		}
		this.n = meta.n;
		this.pip = 10 / meta.scale;
		this.spread = meta.spread / meta.scale;
		this.old = fed(Math.floor(meta.t0 / DAY) * DAY);
		this.deep = this.old.length > 0;
	}

	bar(i: number) { return this.bars[i]; }

	/** Первая 5-минутка не раньше t. */
	find(t: number) {
		let lo = 0, hi = this.n;
		while (lo < hi) { const m = (lo + hi) >> 1; if (this.bars[m].t < t) lo = m + 1; else hi = m; }
		return lo;
	}

	/** Последняя 5-минутка, которая уже открылась к моменту t. −1, если архив ещё не начался. */
	at(t: number) { return this.find(t + 1) - 1; }

	private whole(tf: Tf) {
		let a = this.agg.get(tf);
		if (!a) { a = group(this.bars, tf); this.agg.set(tf, a); }
		return a;
	}

	/** Все свечи таймфрейма на момент now (номер последней открытой 5-минутки). Последняя собрана только из прошедшего. */
	candles(tf: Tf, now: number): Bar[] {
		if (tf === 'W' || tf === 'MN') return group(this.candles('D', now), tf);
		const all = this.whole(tf), key = keyOf(tf, this.bars[now].t);
		let lo = 0, hi = all.length;
		while (lo < hi) { const m = (lo + hi) >> 1; if (keyOf(tf, all[m].t) < key) lo = m + 1; else hi = m; }
		const out = tf === 'D' ? this.old.concat(all.slice(0, lo)) : all.slice(Math.max(0, lo - 4000), lo);
		out.push(group(this.bars.slice(this.find(all[lo].t), now + 1), tf)[0]);
		return out;
	}

	/** Сколько 5-минуток открыть, чтобы закрылась ближайшая свеча таймфрейма. */
	stepEnd(tf: Tf, now: number) {
		if (now + 1 >= this.n) return now;
		const key = keyOf(tf, this.bars[now + 1].t);
		let i = now + 1;
		while (i + 1 < this.n && keyOf(tf, this.bars[i + 1].t) === key) i++;
		return i;
	}
}

/** Закрытая часть сделки. share: доля от начального объёма, r: результат этой доли, если бы она была всей сделкой. */
export interface Part { share: number; r: number; price: number; i: number; t: number }
export interface Position { dir: 1 | -1; entry: number; stop: number; target: number | null; dist: number; risk: number; open: number;
	parts?: Part[];
	/** Закрыть долю остатка, когда цена дойдёт до v. */
	take?: { v: number; share: number } | null;
	/** Сделку открыл отложенный ордер. */
	via?: Order['kind'] }
/** Отложенный ордер. limit ждёт цену лучше текущей, stop ждёт пробоя. */
export interface Order { id: number; dir: 1 | -1; kind: 'limit' | 'stop'; at: number; stop: number; target: number; risk: number }

/** Закрылась ли сделка на этой 5-минутке. Если внутри свечи задеты и стоп, и цель, считаем стоп: порядок неизвестен. */
export function exitOn(p: Position, b: Candle): { price: number; kind: 'stop' | 'target' } | null {
	const d = p.dir, far = d > 0 ? b.l : b.h, near = d > 0 ? b.h : b.l;
	if (d * (b.o - p.stop) <= 0) return { price: b.o, kind: 'stop' };
	if (p.target !== null && d * (b.o - p.target) >= 0) return { price: b.o, kind: 'target' };
	if (d * (far - p.stop) <= 0) return { price: p.stop, kind: 'stop' };
	if (p.target !== null && d * (near - p.target) >= 0) return { price: p.target, kind: 'target' };
	return null;
}
/** Результат в R вместе со спредом. */
export const resultR = (p: Position, price: number, spread: number) => (p.dir * (price - p.entry) - spread) / p.dist;
type Split = { parts?: Part[] };
/** Какая доля начального объёма ещё открыта и сколько R уже принесли закрытые части. */
export const leftOf = (p: Split) => 1 - (p.parts ?? []).reduce((a, x) => a + x.share, 0);
export const gotOf = (p: Split) => (p.parts ?? []).reduce((a, x) => a + x.share * x.r, 0);
/** Результат всей сделки, если остаток закрыть по этой цене. */
export const totalR = (p: Position, price: number, spread: number) => gotOf(p) + leftOf(p) * resultR(p, price, spread);

export const kindAt = (dir: 1 | -1, at: number, price: number): Order['kind'] => (dir * (at - price) < 0 ? 'limit' : 'stop');
/** Сработал ли ордер на этой 5-минутке. Если рынок открылся за его ценой, исполняем по открытию, как на настоящем рынке. */
export function fillOn(o: Pick<Order, 'dir' | 'kind' | 'at'>, b: Candle): { price: number; gap: boolean } | null {
	const up = (o.kind === 'stop') === (o.dir > 0);
	if (up ? b.o >= o.at : b.o <= o.at) return { price: b.o, gap: true };
	if (up ? b.h >= o.at : b.l <= o.at) return { price: o.at, gap: false };
	return null;
}
/** Какой из ордеров сработал первым: сначала пропущенные на открытии, потом ближний к открытию. */
export function firstFill(orders: Order[], b: Candle) {
	const hit = orders.flatMap((o) => { const f = fillOn(o, b); return f ? [{ o, ...f, d: Math.abs(o.at - b.o) }] : []; });
	const gaps = hit.filter((x) => x.gap);
	return gaps.length ? gaps.sort((a, c) => c.d - a.d)[0] : (hit.sort((a, c) => a.d - c.d)[0] ?? null);
}
/** Закрылась ли сделка на той же 5-минутке, где сработал ордер. Что было внутри свечи раньше входа, не считаем, а спорное считаем против игрока. */
export function exitOnFill(p: Position, kind: Order['kind'], b: Candle): { price: number; kind: 'stop' | 'target' } | null {
	const d = p.dir, far = d > 0 ? b.l : b.h, near = d > 0 ? b.h : b.l;
	// Пробой начался из-за стопа: край свечи мог быть до входа, смотрим на закрытие
	const low = kind === 'stop' && d * (b.o - p.stop) <= 0 ? b.c : far;
	if (d * (low - p.stop) <= 0) return { price: p.stop, kind: 'stop' };
	// Лимитный ордер: вершина могла быть до входа, цель засчитываем только по закрытию
	if (p.target !== null && d * ((kind === 'limit' ? b.c : near) - p.target) >= 0) return { price: p.target, kind: 'target' };
	return null;
}
/** Дошла ли цена до уровня частичного закрытия. */
export function takeOn(p: Position, b: Candle): number | null {
	if (!p.take) return null;
	if (p.dir * (b.o - p.take.v) >= 0) return b.o;
	return p.dir * ((p.dir > 0 ? b.h : b.l) - p.take.v) >= 0 ? p.take.v : null;
}

export function mulberry(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
/** Начало отрезка: 09:00 будня, слева минимум месяц 5-минуток, справа минимум два. По seed у друга те же отрезки. */
export function startOf(feed: Feed, seed: number, segment: number) {
	const rnd = mulberry(Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(segment + 1, 0x85ebca6b));
	// У индексов и золота нет дневных курсов до архива: начинаем позже, чтобы слева было что смотреть
	const from = Math.floor(feed.meta.t0 / DAY) + (feed.deep ? 30 : 90), to = Math.floor(feed.bar(feed.n - 1).t / DAY) - 60;
	for (;;) {
		const day = from + Math.floor(rnd() * (to - from));
		const i = feed.find(day * DAY + 108);
		if (feed.bar(i).t === day * DAY + 108) return i;
	}
}
