// Ход торговой сессии: счёт, ордера, время. Без DOM, проверяется в tests/engine.test.ts. Экран слушает события.
import { account as sums, banked, contractOf, limitOn, moneyOf, riskNow, swapOf, usdOf, LEVERAGE, STOP_OUT, type Open } from './account.ts';
import { byId } from './instruments.ts';
import { exitOn, exitOnFill, firstFill, kindAt, leftOf, reached, resultR, DAY, MIN, type Feed, type Order, type OrderKind, type Take } from './replay.ts';
import { dayFloor, isDead, isPassed, MODES, type Mode, type Rules, type Trade } from './survive.ts';
import type { Drawing } from './draw.ts';

/** Объём: процент баланса на стоп, доллары на стоп или лоты. */
export interface Size { k: 'risk' | 'usd' | 'lots'; v: number }
export interface Ticket extends Order { pair: string; size: Size; takes?: Take[]; be?: number | null; tags?: string[]; note?: string; plan?: string[]; t?: number }
/** Условия сессии. spread: во сколько раз шире обычного, comm: доллары с лота за круг, slip: пункты проскальзывания, lev: плечо. */
export interface Costs { spread: number; comm: number; slip: number; lev: number }
export const COSTS: Costs = { spread: 1, comm: 0, slip: 0, lev: LEVERAGE };
export interface Rival { n: number; final: number }
export interface Save { v: 2; ver: 8; seed: number; pair: string; mode: Mode; segment: number; rules: Rules; costs: Costs;
	/** Своя сессия: имя, метка в списке, границы и когда её открывали. */
	id?: string; name?: string; from?: number; to?: number; made?: number; seen?: number; plan?: string[];
	/** Сколько секунд экран был открыт и сколько рыночного времени прошло. */
	spent?: number; passed?: number;
	/** Часы партии, общие для всех инструментов. starts: с какого времени начался каждый отрезок. */
	t: number; starts: number[]; spans: [number, number][];
	pairs: string[]; trades: Trade[]; book: Open[]; orders: Ticket[]; draws: Record<string, Drawing[]>;
	/** Что игрок выбрал в окне заявки в прошлый раз. */
	size: Size; rr: number;
	/** День «Графика дня», ГГГГ-ММ-ДД. */
	daily?: string;
	/** Счёт на начало торгового дня: от него считается дневной лимит. */
	day0?: { k: number; eq: number };
	/** Какой лимит нарушен. */
	out?: 'day' | 'max';
	rival?: Rival; logged?: boolean;
	/** Что показано в окнах. */
	on?: string[] }
export type Event =
	| { k: 'fill'; p: Open; o: Ticket } | { k: 'nofill'; o: Ticket } | { k: 'part'; p: Open; share: number; money: number } | { k: 'be'; p: Open }
	| { k: 'close'; p: Open; t: Trade; money: number } | { k: 'swap'; money: number } | { k: 'out' } | { k: 'gone'; pair: string };

const nextId = (l: { id?: number }[]) => l.reduce((a, x) => Math.max(a, x.id ?? 0), 0) + 1;

export class Engine {
	g: Save;
	readonly feeds: Map<string, Feed>;
	private tell: (e: Event) => void;
	constructor(g: Save, feeds: Map<string, Feed>, tell: (e: Event) => void) { this.g = g; this.feeds = feeds; this.tell = tell; }

	feed(pair: string) { return this.feeds.get(pair)!; }
	now(pair: string) { const f = this.feed(pair); return Math.max(0, f.at(this.g.t)); }
	price(pair: string) { return this.feed(pair).close(this.now(pair)); }
	spread(pair: string) { return this.feed(pair).spread * this.g.costs.spread; }
	quote = (pair: string) => ({ price: this.price(pair), spread: this.spread(pair) });
	/** Котировок нет больше получаса: биржа закрыта. */
	shut(pair: string) { return this.g.t - this.feed(pair).time(this.now(pair)) > 6; }
	/** Счёт по закрытым сделкам. */
	closed() { return this.g.trades.at(-1)?.eq ?? this.g.rules.start; }
	account() { return sums(this.closed(), this.g.book, this.quote, this.g.costs.lev); }
	balance() { return this.closed() + this.g.book.reduce((a, p) => a + banked(p), 0); }
	pl(p: Open) { const q = this.quote(p.pair); return moneyOf(p, q.price, q.spread); }
	on(pair: string) { return this.g.book.filter((p) => p.pair === pair); }
	used() { return this.g.trades.length + this.g.book.length; }
	room() { return (this.g.rules.total ?? Infinity) - this.used(); }
	contract(pair: string, price = this.price(pair)) { const id = byId(pair)!.id; return contractOf(id, price, usdOf(id, price, this.feed(pair).meta.t0 > 26500000)); }
	lots(p: Open) { return ((p.unit * leftOf(p)) / p.dist) * p.entry / this.contract(p.pair, p.entry); }

	/** Во что превращается размер при таком входе: цена 1R, расстояние 1R, объём в долларах. Без стопа за 1R берём 1% баланса. */
	sizeOf(o: { pair: string; at: number; stop: number | null; size: Size }) {
		const bal = this.balance(), d = o.stop === null ? null : Math.max(Math.abs(o.at - o.stop), this.feed(o.pair).pip * 0.1), { k, v } = o.size;
		/** Доллары за единицу движения цены. */
		const perLot = this.contract(o.pair, o.at) / o.at;
		const per = k === 'lots' ? v * perLot : (k === 'usd' ? v : (bal * v) / 100) / (d ?? o.at * 0.01);
		const unit = d === null ? bal * 0.01 : per * d;
		return { unit, dist: d ?? unit / per, volume: per * o.at, lots: per / perLot, risk: (unit / bal) * 100, margin: (per * o.at) / this.g.costs.lev };
	}
	/** Почему сделку сейчас не открыть. null: всё в порядке. */
	refuse(o: { pair: string; at: number; stop: number | null; size: Size }, market = true): string | null {
		if (this.over()) return 'Партия закончена';
		if (this.room() <= 0) return 'Сделки партии закончились. Дождись, чем кончатся открытые';
		if (market && this.shut(o.pair)) return 'Биржа закрыта, по рынку не войти. Поставь отложенный ордер';
		const s = this.sizeOf(o);
		if (!(s.volume > 0) || !Number.isFinite(s.volume)) return 'Укажи объём';
		if (s.margin > this.account().free) return 'Не хватает свободной маржи';
		return null;
	}
	market(o: Omit<Ticket, 'id' | 'kind' | 'at'>) {
		const at = this.slip(o.pair, o.dir, this.price(o.pair));
		if (this.refuse({ ...o, at })) return null;
		return this.enlist({ ...o, id: 0, kind: 'stop', at }, at);
	}
	private slip(pair: string, dir: number, price: number) { return price + dir * this.g.costs.slip * this.feed(pair).pip; }
	private enlist(o: Ticket, entry: number, via?: OrderKind) {
		const g = this.g, base = this.balance(), s = this.sizeOf({ pair: o.pair, at: o.at, stop: o.stop, size: o.size });
		const comm = -g.costs.comm * s.lots;
		const p: Open = { id: Math.max(nextId(g.book), nextId(g.trades)), pair: o.pair, dir: o.dir, entry, stop: o.stop, stop0: o.stop, target: o.target, dist: s.dist, risk: s.risk, unit: s.unit, base, fee: comm, comm, load: 0, t0: g.t, takes: o.takes?.map((x) => ({ ...x })), be: o.be ?? null, via, tags: o.tags, note: o.note, plan: o.plan, worst: entry, best: entry };
		g.book.push(p);
		p.load = riskNow(g.book, base, this.quote);
		if (this.room() <= 0) g.orders = [];
		this.newDay(g.t);
		return p;
	}
	/** Ставит отложенный ордер или меняет стоящий с тем же номером. */
	place(o: Omit<Ticket, 'id' | 'kind'> & { id?: number }) {
		const g = this.g, t: Ticket = { ...o, id: o.id ?? nextId(g.orders), kind: kindAt(o.dir, o.at, this.price(o.pair)), t: g.t };
		g.orders = o.id ? g.orders.map((x) => (x.id === o.id ? t : x)) : [...g.orders, t];
		return t;
	}
	drop(id: number) { this.g.orders = this.g.orders.filter((o) => o.id !== id); }

	/** Закрывает долю остатка. Сделка остаётся одной: в счёт партии она войдёт, когда закроется целиком. */
	part(p: Open, share: number, price: number, v?: number) {
		const r = resultR(p, price, this.spread(p.pair)), part = { share: leftOf(p) * share, r, price, t: this.g.t, ...(v === undefined ? {} : { v }) };
		p.parts = [...(p.parts ?? []), part];
		this.tell({ k: 'part', p, share: part.share, money: p.unit * part.share * r });
	}
	/** Закрывает рукой целиком или на долю остатка. */
	shutBy(p: Open, share = 1) {
		if (this.shut(p.pair)) return false;
		const at = this.slip(p.pair, -p.dir, this.price(p.pair));
		if (share < 0.9995) { this.part(p, share, at); p.takes = p.takes?.map((x) => ({ ...x, share: x.share * (1 - share) })); } // цели делят то, что осталось
		 else { this.close(p, at, 'hand'); this.after(); }
		return true;
	}
	close(p: Open, at: number, kind: Trade['kind']) {
		const g = this.g, m = moneyOf(p, at, this.spread(p.pair)), { unit, id: _, pair, dir, risk, base, fee, load, t0, entry, stop, stop0, target, dist, parts, via, tags, note, plan, takes, comm } = p;
		const t: Trade = { id: p.id, pair, dir, risk, r: m / unit, eq: Math.max(0, this.closed() + m), money: m, base, fee, comm, load, t0, t1: g.t, kind, entry, stop, stop0, target, dist, exit: at, parts, via, tags, note, plan, takes, worst: p.dir > 0 ? Math.min(p.worst ?? entry, at) : Math.max(p.worst ?? entry, at), best: p.dir > 0 ? Math.max(p.best ?? entry, at) : Math.min(p.best ?? entry, at) };
		g.trades.push(t);
		g.book = g.book.filter((x) => x !== p);
		this.tell({ k: 'close', p, t, money: m });
	}
	/** Ниже этих средств сделки закрываются сами: лимит партии или нехватка маржи. */
	floor() {
		const g = this.g, day = g.day0 ? dayFloor(g.day0.eq, g.rules) : -Infinity, max = g.rules.floor, need = this.account().margin * STOP_OUT;
		return need > Math.max(day, max) ? { v: need, kind: 'margin' as const } : { v: Math.max(day, max), kind: 'rule' as const, out: day > max ? 'day' as const : 'max' as const };
	}
	/** После закрытий: не нарушен ли лимит. */
	after() {
		const g = this.g, f = this.floor();
		if (!g.out && f.kind === 'rule' && this.account().equity <= f.v + 1e-6) {
			for (const p of [...g.book]) this.close(p, this.price(p.pair), 'rule');
			g.out = f.out; g.orders = [];
			this.tell({ k: 'out' });
		}
	}
	over() { const { g } = this; return !!g.out || (!g.book.length && (isDead(this.closed(), g.rules) || isPassed(this.closed(), g.rules))) || g.trades.length >= (g.rules.total ?? Infinity); }

	// ---------- Время ----------
	/** prev: какое время было до этого. Если между ними кончился день, за каждую сделку приходит своп. */
	newDay(prev: number) {
		const g = this.g, k = Math.floor(g.t / DAY);
		let paid = 0;
		for (let d = Math.floor(prev / DAY); d < k; d++) if ((d + 4) % 7 % 6) for (const p of g.book) { const s = swapOf(p, byId(p.pair)!.id, d); p.fee += s; paid += s; }
		if (g.rules.day && g.day0?.k !== k) g.day0 = { k, eq: this.balance() };
		if (paid) this.tell({ k: 'swap', money: paid });
	}
	/** Когда откроется следующая минута хоть на одном инструменте. */
	next() {
		let t = Infinity;
		for (const k of this.g.pairs) { const f = this.feed(k), i = f.at(this.g.t) + 1; if (i < f.n) t = Math.min(t, f.time(i)); }
		return this.g.to && t > this.g.to ? Infinity : t;
	}
	/** Одна минута вперёд на всех инструментах. true: на ней что-то случилось со сделкой или ордером. */
	tick(): boolean {
		const g = this.g, prev = g.t, t = this.next();
		if (t === Infinity) return true;
		g.t = t;
		g.passed = (g.passed ?? 0) + Math.min(1, t - prev);
		this.newDay(prev);
		let hit = false;
		for (const k of g.pairs) {
			if (!g.book.length && !g.orders.length) break;
			const f = this.feed(k), i = this.now(k), b = f.bar(i);
			if (b.t !== t) {
				if (i === f.n - 1) for (const p of this.on(k)) { this.close(p, b.c, 'hand'); this.tell({ k: 'gone', pair: k }); hit = true; }
				continue;
			}
			hit = this.watch(k, b) || hit;
			hit = this.fill(k, b) || hit;
			if (g.out) break;
		}
		if (hit) this.after();
		return hit;
	}
	/** Что стало с открытыми сделками инструмента на этой минуте: сначала всё плохое по порядку от открытия, потом цели. */
	private watch(pair: string, b: { t: number; o: number; h: number; l: number; c: number }): boolean {
		const g = this.g;
		let hit = false;
		const slip = (p: Open, price: number) => price - p.dir * g.costs.slip * this.feed(pair).pip;
		for (;;) {
			const book = this.on(pair);
			if (!book.length) return hit;
			const f = this.floor(), lim = limitOn(pair, this.closed(), g.book, this.quote, f.v);
			// Лимит считается по средствам всего счёта: если его цена ближе стопа, он и сработает
			const at = lim && (lim.dir * (b.o - lim.price) <= 0 ? b.o : lim.dir * ((lim.dir > 0 ? b.l : b.h) - lim.price) <= 0 ? lim.price : null);
			const stops = book.flatMap((p) => { const x = exitOn({ ...p, target: null }, b); return x ? [{ p, at: x.price, d: Math.abs(x.price - b.o) }] : []; }).sort((x, y) => x.d - y.d);
			if (at !== null && f.v > -Infinity && (!stops.length || Math.abs(at - b.o) < stops[0].d)) {
				for (const p of book) this.close(p, at, f.kind);
				if (f.kind === 'rule') { for (const p of [...g.book]) this.close(p, this.price(p.pair), 'rule'); g.out = f.out; g.orders = []; this.tell({ k: 'out' }); }
				return true;
			}
			if (!stops.length) break;
			this.close(stops[0].p, slip(stops[0].p, stops[0].at), 'stop');
			hit = true;
		}
		for (const p of this.on(pair)) hit = this.good(p, b) || hit;
		return hit;
	}
	/** Цели и безубыток. */
	private good(p: Open, b: { o: number; h: number; l: number; c: number }) {
		let hit = false;
		for (const x of [...(p.takes ?? [])].sort((q, w) => p.dir * (q.v - w.v))) {
			const at = reached(p.dir, x.v, b);
			if (at === null) break;
			const left = leftOf(p);
			p.takes = p.takes!.filter((q) => q !== x);
			hit = true;
			if (x.share >= left - 1e-4) { this.close(p, at, 'target'); return true; }
			this.part(p, x.share / left, at, x.v);
		}
		const at = p.target === null ? null : reached(p.dir, p.target, b);
		if (at !== null) { this.close(p, at, 'target'); return true; }
		if (p.be != null && reached(p.dir, p.be, b) !== null) {
			p.be = null;
			if (p.stop === null || p.dir * (p.entry - p.stop) > 0) { p.stop = p.entry; this.tell({ k: 'be', p }); hit = true; }
		}
		p.best = p.dir > 0 ? Math.max(p.best ?? p.entry, b.h) : Math.min(p.best ?? p.entry, b.l);
		p.worst = p.dir > 0 ? Math.min(p.worst ?? p.entry, b.l) : Math.max(p.worst ?? p.entry, b.h);
		return hit;
	}
	private fill(pair: string, b: { t: number; o: number; h: number; l: number; c: number }): boolean {
		const g = this.g;
		let hit = false;
		for (let n = 0; n < 20 && !g.out; n++) {
			const x = firstFill(g.orders.filter((o) => o.pair === pair), b);
			if (!x || this.room() <= 0) return hit;
			const o = x.o as Ticket;
			hit = true;
			g.orders = g.orders.filter((q) => q !== o);
			if (this.sizeOf(o).margin > this.account().free) { this.tell({ k: 'nofill', o }); continue; }
			const p = this.enlist(o, o.kind === 'stop' ? this.slip(pair, o.dir, x.price) : x.price, o.kind);
			this.tell({ k: 'fill', p, o });
			const e = x.gap ? exitOn(p, b) : exitOnFill(p, o.kind, b);
			if (e) this.close(p, e.price, e.kind);
		}
		return hit;
	}
	/** Мотает время, пока не наступит t или не случится что-то со сделкой. until может остановить раньше. */
	run(t: number, until?: () => boolean): boolean {
		const g = this.g;
		if (!g.book.length && !g.orders.length && !until) { // сделок нет: можно сразу перескочить
			const prev = g.t, last = Math.max(prev, ...g.pairs.map((k) => { const f = this.feed(k), i = f.at(g.to ? Math.min(t, g.to) : t); return i < 0 ? prev : f.time(i); }));
			g.t = last; g.passed = (g.passed ?? 0) + (last - prev);
			const end = this.next() === Infinity;
			if (!end) g.t = Math.max(last, t);
			this.newDay(prev);
			return end;
		}
		while (g.t < t - 1e-6 && !this.over()) {
			if (this.next() === Infinity) return true;
			if (this.next() > t + 1e-6) { const prev = g.t; g.t = t; this.newDay(prev); break; } // биржа закрыта, а часы идут
			if (this.tick() || until?.()) return true;
		}
		return false;
	}
	/** Возвращает сессию к моменту t: то, что было позже, отменяется, а закрытые позже сделки снова открыты. */
	rewind(t: number) {
		const g = this.g, back = g.trades.filter((x) => x.t0 <= t && x.t1 > t && x.entry !== undefined);
		t = Math.max(t, g.starts.at(-1)!);
		g.trades = g.trades.filter((x) => x.t1 <= t);
		const open: Open[] = back.map((x) => ({ id: x.id ?? 0, pair: x.pair ?? g.pair, dir: x.dir, entry: x.entry!, stop: x.stop0 !== undefined ? x.stop0 : x.stop ?? null, stop0: x.stop0, target: x.target ?? null, dist: x.dist!, risk: x.risk, unit: (x.money ?? 0) && x.r ? x.money! / x.r : (x.base ?? g.rules.start) * x.risk / 100, base: x.base ?? g.rules.start, fee: x.comm ?? 0, comm: x.comm, load: x.load ?? x.risk, t0: x.t0, parts: x.parts, takes: x.takes, be: null, via: x.via, tags: x.tags, note: x.note, plan: x.plan }));
		g.book = [...g.book.filter((p) => p.t0 <= t), ...open];
		for (const p of g.book) {
			// Цели, которые сработали позже t, снова стоят
			const undone = (p.parts ?? []).filter((x) => x.t > t && x.v !== undefined).map((x) => ({ v: x.v!, share: x.share }));
			if (undone.length) p.takes = [...undone, ...(p.takes ?? [])];
			p.parts = p.parts?.filter((x) => x.t <= t);
			if (!p.parts?.length) p.parts = undefined;
			p.fee = p.comm ?? 0;
			for (let d = Math.floor(p.t0 / DAY); d < Math.floor(t / DAY); d++) if ((d + 4) % 7 % 6) p.fee += swapOf(p, byId(p.pair)!.id, d);
			const f = this.feed(p.pair);
			p.best = p.worst = p.entry;
			for (let i = f.at(p.t0) + 1, e = f.at(t); i <= e; i++) { const b = f.bar(i); p.best = p.dir > 0 ? Math.max(p.best, b.h) : Math.min(p.best, b.l); p.worst = p.dir > 0 ? Math.min(p.worst, b.l) : Math.max(p.worst, b.h); }
		}
		g.orders = g.orders.filter((o) => (o.t ?? 0) <= t);
		g.t = t; g.out = undefined; g.logged = undefined; g.day0 = undefined;
		this.newDay(t);
	}
}

/** Партия из браузера: проверяет и переводит старую запись в нынешнюю. null: играть в неё нельзя. */
export function openSave(raw: unknown, feeds: Map<string, Feed>): Save | null {
	const s = raw as any;
	if (s?.v !== 2 || !(s.mode in MODES) || !Array.isArray(s.trades)) return null;
	if (s.ver === 8) return s;
	/** Раньше свечи были по 5 минут, а время стояло на их начале. Рынок при этом был виден до конца пятиминутки. */
	const late = (t: number) => Math.round(t * 5 + 4) / 5;
	const nth = (pair: string, i: number) => { // номер 5-минутки в старом архиве
		const f = feeds.get(pair)!;
		let k = -1, was = NaN;
		for (let j = 0; j < f.n; j++) { const q = Math.floor(f.time(j) + 1e-6); if (q !== was) { was = q; if (++k === i) return late(q); } }
		return f.time(f.n - 1);
	};
	const old = s.t === undefined, pair: string = s.pair, eq = s.trades.at(-1)?.eq ?? MODES.own.start;
	const g: Save = { v: 2, ver: 8, seed: s.seed, pair, mode: s.mode, segment: s.segment ?? 0, rules: rulesFor(s.mode, s.daily), costs: { ...COSTS }, t: old ? nth(pair, s.now) : late(s.t), starts: s.starts.map((x: number) => (old ? nth(pair, x) : late(x))), spans: (s.spans ?? []).map((x: number[]) => (old ? x.map((i) => nth(pair, i)) : x.map(late))), pairs: s.pairs ?? [pair], trades: [], book: [], orders: [], draws: s.draws ?? { [pair]: s.draw ?? [] }, size: { k: 'risk', v: s.risk ?? 1 }, rr: s.rr ?? 2, daily: s.daily, day0: s.day0, out: s.out, rival: s.rival, logged: s.logged };
	const parts = (l: any[] | undefined, k: string) => l?.map((x) => ({ share: x.share, r: x.r, price: x.price, t: x.t === undefined ? nth(k, x.i) : late(x.t) }));
	g.trades = s.trades.map((t: any, i: number) => { const { i0: _a, i1: _b, ...x } = t; return { ...x, id: x.id ?? i + 1, stop0: x.stop, t0: late(x.t0), t1: late(x.t1), parts: parts(x.parts, x.pair ?? pair) }; });
	const book: any[] = s.book ?? (s.pos ? [{ ...s.pos, pair, base: eq, unit: (eq * s.pos.risk) / 100, fee: 0, load: s.pos.risk }] : []);
	g.book = book.map((p, i): Open => { const { open, take, ...x } = p; return { ...x, id: g.trades.length + i + 1, stop0: x.stop, t0: nth(x.pair, open), parts: parts(x.parts, x.pair), takes: take ? [{ v: take.v, share: take.share * leftOf(x) }] : undefined }; });
	g.orders = (s.orders ?? []).filter((o: any) => [o.at, o.stop, o.target, o.risk].every(Number.isFinite)).map((o: any): Ticket => ({ id: o.id, pair: o.pair ?? pair, dir: o.dir, kind: o.kind, at: o.at, stop: o.stop, target: o.target, size: { k: 'risk', v: o.risk } }));
	return g;
}
export const rulesFor = (mode: Mode, daily?: string): Rules => { const { name: _n, rule: _r, ...x } = MODES[mode]; return daily ? { ...x, total: 10 } : x; };
export { MIN };
