// Данные игры «Выживи 100 сделок»: дневные курсы ФРС (H.10) → недельные свечи.
// Без DOM, чтобы ту же логику гонял tools/check-game.mjs.
export interface SeriesMeta { code: string; start: string; weeks: number; offset: number; first: number; scale: number }
export interface Candle { o: number; h: number; l: number; c: number }
export interface Round {
	pair: string;
	cross: boolean;
	/** Недельные свечи до входа, цены делены на цену входа (вход = 1). */
	context: Candle[];
	/** Дневные курсы после входа по неделям, тоже в долях от входа. */
	future: number[][];
	/** Обычное недельное движение (среднеквадратичное), доля. */
	sigma: number;
	entryDate: Date;
	/** Дата каждого дня из future. */
	futureDates: Date[][];
}

export const CONTEXT = 40;
export const HORIZON = 20;

const PAIRS: [string, string?, ('mul' | 'div')?][] = [
	['EURUSD'], ['GBPUSD'], ['AUDUSD'], ['NZDUSD'], ['USDJPY'], ['USDCHF'], ['USDCAD'],
	['USDSEK'], ['USDNOK'], ['USDMXN'], ['USDZAR'],
	['EURUSD', 'USDJPY', 'mul'], ['GBPUSD', 'USDJPY', 'mul'], ['AUDUSD', 'USDJPY', 'mul'], ['EURUSD', 'GBPUSD', 'div'],
];
const label = (a: string, b?: string) => (b ? `${a.slice(0, 3)}/${b.startsWith('USD') ? b.slice(3) : b.slice(0, 3)}` : `${a.slice(0, 3)}/${a.slice(3)}`);

const DAY = 86400000;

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

export class Market {
	private s = new Map<string, { t0: number; weeks: number; v: Float64Array }>();

	constructor(buf: ArrayBuffer, meta: SeriesMeta[]) {
		const dv = new DataView(buf);
		for (const m of meta) {
			const v = new Float64Array(m.weeks * 5);
			let cur = m.first;
			for (let i = 0; i < v.length; i++) {
				const d = dv.getInt16((m.offset + i) * 2, true);
				if (d === -32768) { v[i] = NaN; continue; }
				cur += d;
				v[i] = cur / m.scale;
			}
			this.s.set(m.code, { t0: Date.parse(m.start), weeks: m.weeks, v });
		}
	}

	/** Раунд полностью определяется seed и номером: по ссылке-вызову друг видит те же графики. */
	round(seed: number, index: number): Round {
		const rnd = mulberry(Math.imul(seed ^ 0x9e3779b9, 2654435761) ^ Math.imul(index + 1, 0x85ebca6b));
		for (;;) {
			const [ca, cb, op] = PAIRS[Math.floor(rnd() * PAIRS.length)];
			const a = this.s.get(ca)!;
			const b = cb ? this.s.get(cb)! : null;
			const t0 = Math.max(a.t0, b?.t0 ?? 0);
			const end = Math.min(a.t0 + a.weeks * 7 * DAY, b ? b.t0 + b.weeks * 7 * DAY : Infinity);
			const weeks = Math.round((end - t0) / (7 * DAY));
			const w0 = Math.floor(rnd() * (weeks - CONTEXT - HORIZON - 1));
			const offA = Math.round((t0 - a.t0) / (7 * DAY)), offB = b ? Math.round((t0 - b.t0) / (7 * DAY)) : 0;

			const week = (w: number) => {
				const p: number[] = [], d: Date[] = [];
				for (let i = 0; i < 5; i++) {
					let x = a.v[(offA + w) * 5 + i];
					if (b) { const y = b.v[(offB + w) * 5 + i]; x = op === 'mul' ? x * y : x / y; }
					if (Number.isFinite(x)) { p.push(x); d.push(new Date(t0 + (w * 7 + i) * DAY)); }
				}
				return { p, d };
			};
			const all = Array.from({ length: CONTEXT + 1 + HORIZON }, (_, i) => week(w0 + i));
			if (all.some((w) => w.p.length < 2)) continue;

			const last = all[CONTEXT];
			const entry = last.p[last.p.length - 1];
			let prev = all[0].p[all[0].p.length - 1];
			let sq = 0;
			const context = all.slice(1, CONTEXT + 1).map(({ p }) => {
				const c = p[p.length - 1];
				sq += Math.log(c / prev) ** 2;
				const k = { o: prev / entry, h: Math.max(prev, ...p) / entry, l: Math.min(prev, ...p) / entry, c: c / entry };
				prev = c;
				return k;
			});
			const sigma = Math.sqrt(sq / CONTEXT);
			if (sigma < 0.004 || sigma > 0.06) continue; // мёртвый рынок или кризисный обвал: играть нечем
			const fut = all.slice(CONTEXT + 1);
			return {
				pair: label(ca, cb), cross: !!b, context, sigma,
				future: fut.map((w) => w.p.map((x) => x / entry)),
				futureDates: fut.map((w) => w.d),
				entryDate: last.d[last.d.length - 1],
			};
		}
	}
}
