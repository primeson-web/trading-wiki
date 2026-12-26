// Лента рынка для игры: минутные свечи, все таймфреймы из них, а левее начала архива дневные курсы ФРС.
// Без DOM: ту же логику гоняет tools/check-game.mjs.
// Время «терминальное», Нью-Йорк + 7 ч: день закрывается в 17:00 Нью-Йорка. Единица времени 5 минут,
// минута это 0,2 (так хранят время старые партии и новости). t свечи: когда она открылась.
export interface Candle { o: number; h: number; l: number; c: number }
export interface Bar extends Candle { t: number }
/** t0: минута первой свечи. */
export interface PairMeta { pair: string; scale: number; spread: number; t0: number; first: number; n: number }
export interface SeriesMeta { code: string; start: string; weeks: number; offset: number; first: number; scale: number }
export interface News { t: number; kind: string; cur: string[]; title: string; text: string; src: string; planned: boolean }

export const DAY = 288, MIN = 0.2;
/** M<минуты>, H<часы>, D, W, MN. Игрок может задать свой: M7, H6. */
export type Tf = string;
export const TFS: { id: Tf; name: string }[] = [
	['M1', '1м'], ['M2', '2м'], ['M3', '3м'], ['M5', '5м'], ['M10', '10м'], ['M15', '15м'], ['M30', '30м'], ['M45', '45м'], ['H1', '1ч'], ['H2', '2ч'], ['H3', '3ч'], ['H4', '4ч'], ['H6', '6ч'], ['H8', '8ч'], ['H12', '12ч'], ['D', 'День'], ['W', 'Нед'], ['MN', 'Мес'],
].map(([id, name]) => ({ id, name }));
const cache = new Map<Tf, number>();
/** Сколько минут в свече. Месяц в среднем. */
export function minutesOf(tf: Tf) {
	let n = cache.get(tf);
	if (n === undefined) { n = tf === 'D' ? 1440 : tf === 'W' ? 7200 : tf === 'MN' ? 31305 : +tf.slice(1) * (tf[0] === 'H' ? 60 : 1); cache.set(tf, n); }
	return n;
}
export const isTf = (x: unknown): x is Tf => typeof x === 'string' && (['D', 'W', 'MN'].includes(x) || (/^[MH]\d{1,3}$/.test(x) && minutesOf(x) >= 1 && minutesOf(x) <= 720));
export const tfName = (tf: Tf) => TFS.find((x) => x.id === tf)?.name ?? `${tf.slice(1)}${tf[0] === 'H' ? 'ч' : 'м'}`;
/** Что игрок набрал с клавиатуры: 15, 4h, 1d, 90. */
export function parseTf(s: string): Tf | null {
	const m = /^(\d{1,4})?\s*([a-zа-я]*)$/i.exec(s.trim());
	if (!m || (!m[1] && !m[2])) return null;
	const n = +(m[1] ?? 1), u = m[2].toLowerCase();
	if (/^(d|д)/.test(u)) return n === 1 ? 'D' : null;
	if (/^(w|н)/.test(u)) return n === 1 ? 'W' : null;
	if (/^(mo|mn|ме)/.test(u)) return n === 1 ? 'MN' : null;
	if (u && !/^(h|ч|m|м)/.test(u)) return null;
	const min = n * (/^(h|ч)/.test(u) ? 60 : 1);
	if (min === 1440) return 'D';
	const tf = min % 60 ? `M${min}` : `H${min / 60}`;
	return isTf(tf) ? tf : null;
}
export const toDate = (t: number) => new Date(Math.round(t * 5) * 60000);

/** К какой свече таймфрейма относится момент: растущий номер. 1 января 1970 был четверг, неделя с понедельника. Внутри дня счёт идёт от полуночи. */
export function keyOf(tf: Tf, t: number) {
	if (tf === 'MN') { const d = toDate(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
	const m = Math.floor(t * 5 + 1e-6), day = Math.floor(m / 1440);
	if (tf === 'W') return Math.floor((day + 3) / 7);
	const n = minutesOf(tf);
	return n === 1 ? m : day * Math.ceil(1440 / n) + Math.floor((m - day * 1440) / n);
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

/** Столько свечей собираем сразу, дальше список только растёт. */
const DEEP = 12000;
interface Agg { next: number; closed: Bar[]; cur: Bar; key: number; now: number; out: Bar[] }

export class Feed {
	readonly meta: PairMeta;
	readonly n: number;
	readonly pip: number;
	/** Условный спред в цене. */
	spread: number;
	private t: Int32Array;
	private p: Float64Array;
	/** Свечи, собранные только из прошедших минут. */
	private agg = new Map<Tf, Agg>();
	private old: Bar[];
	/** Есть ли дневная история левее архива. */
	readonly deep: boolean;

	constructor(meta: PairMeta, buf: ArrayBuffer, fed: (before: number) => Bar[]) {
		this.meta = meta;
		this.t = new Int32Array(meta.n); this.p = new Float64Array(meta.n * 4);
		const b = new Uint8Array(buf);
		let p = 0, t = meta.t0 - 1, prev = meta.first;
		const v = () => { let n = 0, s = 0, x; do { x = b[p++]; n |= (x & 127) << s; s += 7; } while (x > 127); return n; };
		const z = () => { const n = v(); return n & 1 ? -((n + 1) >> 1) : n >> 1; };
		for (let i = 0; i < meta.n; i++) {
			t += v();
			const o = prev + z(), up = v(), dn = v(), c = o + z(), k = i * 4;
			this.t[i] = t;
			this.p[k] = o / meta.scale; this.p[k + 1] = (Math.max(o, c) + up) / meta.scale; this.p[k + 2] = (Math.min(o, c) - dn) / meta.scale; this.p[k + 3] = c / meta.scale;
			prev = c;
		}
		this.n = meta.n;
		this.pip = 10 / meta.scale;
		this.spread = meta.spread / meta.scale;
		this.old = fed(Math.floor(meta.t0 / 1440) * DAY);
		this.deep = this.old.length > 0;
	}

	bar(i: number): Bar { const k = i * 4, p = this.p; return { t: this.t[i] / 5, o: p[k], h: p[k + 1], l: p[k + 2], c: p[k + 3] }; }
	time(i: number) { return this.t[i] / 5; }
	close(i: number) { return this.p[i * 4 + 3]; }

	/** Первая минута не раньше t. */
	find(t: number) {
		const m = Math.ceil(t * 5 - 1e-6);
		let lo = 0, hi = this.n;
		while (lo < hi) { const x = (lo + hi) >> 1; if (this.t[x] < m) lo = x + 1; else hi = x; }
		return lo;
	}

	/** Последняя минута, которая уже открылась к моменту t. −1, если архив ещё не начался. */
	at(t: number) { return this.find(t + MIN) - 1; }

	/** Все свечи таймфрейма на момент now (номер последней прошедшей минуты). Последняя собрана только из прошедшего. */
	candles(tf: Tf, now: number): Bar[] {
		let a = this.agg.get(tf);
		if (a?.now === now) return a.out;
		if (!a || now < a.now) {
			const n = minutesOf(tf);
			let i = n >= 1440 ? 0 : Math.max(0, now - DEEP * n);
			if (i) { const k = keyOf(tf, this.time(i)); while (i < now && keyOf(tf, this.time(i)) === k) i++; }
			a = { next: i, closed: [], cur: null!, key: NaN, now: -1, out: [] };
			if (n >= 1440) for (const b of this.old) add(a, tf, b);
			this.agg.set(tf, a);
		}
		for (; a.next <= now; a.next++) add(a, tf, this.bar(a.next));
		a.now = now;
		return (a.out = [...a.closed, { ...a.cur }]);
	}

	/** До какой минуты открыть рынок, чтобы закрылась ближайшая свеча таймфрейма. */
	stepEnd(tf: Tf, now: number) {
		if (now + 1 >= this.n) return now;
		const key = keyOf(tf, this.time(now + 1));
		let i = now + 1;
		while (i + 1 < this.n && keyOf(tf, this.time(i + 1)) === key) i++;
		return i;
	}
}
function add(a: Agg, tf: Tf, b: Bar) {
	const k = keyOf(tf, b.t);
	if (k !== a.key) { if (a.cur) a.closed.push(a.cur); a.cur = { ...b }; a.key = k; return; }
	const g = a.cur;
	if (b.h > g.h) g.h = b.h;
	if (b.l < g.l) g.l = b.l;
	g.c = b.c;
}

/** Закрытая часть сделки. share: доля от начального объёма, r: результат этой доли, если бы она была всей сделкой. */
export interface Part { share: number; r: number; price: number; t: number; /** Цель, на которой часть закрылась сама. */ v?: number }
/** Уровень, на котором закроется доля начального объёма. */
export interface Take { v: number; share: number }
export interface Position { dir: 1 | -1; entry: number;
	/** null: стопа нет. Тогда R считается от 1% баланса. */
	stop: number | null;
	/** Последняя цель, на ней закрывается всё, что осталось. */
	target: number | null;
	dist: number; risk: number; t0: number;
	parts?: Part[]; takes?: Take[];
	/** Автобезубыток: когда цена дойдёт сюда, стоп встанет на вход. */
	be?: number | null;
	/** Сделку открыл отложенный ордер. */
	via?: OrderKind }
export type OrderKind = 'limit' | 'stop';
/** Отложенный ордер. limit ждёт цену лучше текущей, stop ждёт пробоя. */
export interface Order { id: number; dir: 1 | -1; kind: OrderKind; at: number; stop: number | null; target: number | null }

/** Закрылась ли сделка на этой минуте. Если внутри свечи задеты и стоп, и цель, считаем стоп: порядок неизвестен. */
export function exitOn(p: Position, b: Candle): { price: number; kind: 'stop' | 'target' } | null {
	const d = p.dir, far = d > 0 ? b.l : b.h, near = d > 0 ? b.h : b.l;
	if (p.stop !== null && d * (b.o - p.stop) <= 0) return { price: b.o, kind: 'stop' };
	if (p.target !== null && d * (b.o - p.target) >= 0) return { price: b.o, kind: 'target' };
	if (p.stop !== null && d * (far - p.stop) <= 0) return { price: p.stop, kind: 'stop' };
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

export const kindAt = (dir: 1 | -1, at: number, price: number): OrderKind => (dir * (at - price) < 0 ? 'limit' : 'stop');
/** Сработал ли ордер на этой минуте. Если рынок открылся за его ценой, исполняем по открытию, как на настоящем рынке. */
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
/** Закрылась ли сделка на той же минуте, где сработал ордер. Что было внутри свечи раньше входа, не считаем, а спорное считаем против игрока. */
export function exitOnFill(p: Position, kind: OrderKind, b: Candle): { price: number; kind: 'stop' | 'target' } | null {
	const d = p.dir, far = d > 0 ? b.l : b.h, near = d > 0 ? b.h : b.l;
	// Пробой начался из-за стопа: край свечи мог быть до входа, смотрим на закрытие
	const low = p.stop !== null && kind === 'stop' && d * (b.o - p.stop) <= 0 ? b.c : far;
	if (p.stop !== null && d * (low - p.stop) <= 0) return { price: p.stop, kind: 'stop' };
	// Лимитный ордер: вершина могла быть до входа, цель засчитываем только по закрытию
	if (p.target !== null && d * ((kind === 'limit' ? b.c : near) - p.target) >= 0) return { price: p.target, kind: 'target' };
	return null;
}
/** Дошла ли цена до уровня. На разрыве цена исполнения это открытие. */
export function reached(dir: 1 | -1, v: number, b: Candle): number | null {
	if (dir * (b.o - v) >= 0) return b.o;
	return dir * ((dir > 0 ? b.h : b.l) - v) >= 0 ? v : null;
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
/** Начало отрезка: 09:00 будня, слева минимум месяц котировок, справа минимум два. По seed у друга те же отрезки. */
export function startOf(feed: Feed, seed: number, segment: number) {
	const rnd = mulberry(Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(segment + 1, 0x85ebca6b));
	// У индексов и золота нет дневных курсов до архива: начинаем позже, чтобы слева было что смотреть
	const from = Math.floor(feed.meta.t0 / 1440) + (feed.deep ? 30 : 90), to = Math.floor(feed.time(feed.n - 1) / DAY) - 60;
	for (;;) {
		const day = from + Math.floor(rnd() * (to - from));
		const i = feed.find(day * DAY + 108);
		// В 09:00 минуты может не быть: важно, чтобы рынок в это время шёл
		if (feed.time(i) < day * DAY + 109) return i;
	}
}
