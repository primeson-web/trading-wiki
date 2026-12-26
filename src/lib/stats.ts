// Аналитика сделок: счёт, часы, дни, просадка внутри сделки, симуляторы. Чистые функции. Проверка: tests/stats.test.ts.
import { exitOn, mulberry, toDate, type Feed, type Position } from './replay.ts';
import type { Rules, Trade } from './survive.ts';

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const moneyIn = (t: Trade, prev: number) => t.money ?? t.eq - prev;
export interface Group { k: string; n: number; wins: number; money: number; r: number }
export interface Stats {
	n: number; wins: number; money: number; r: number; factor: number | null; expect: number; avgWin: number; avgLoss: number; best: number; worst: number;
	winRun: number; lossRun: number; maxDD: number; hold: number; curve: number[]; rate: number[]; dd: number[];
	pairs: Group[]; hours: Group[]; days: Group[]; sides: Group[]; tags: Group[];
	/** Насколько прибыльные сделки сначала уходили в минус, в R. */
	mae: { n: number; max: number; min: number; avg: number } | null;
	/** Сколько прибыли была максимально, в R, у всех сделок. */
	mfe: number;
}
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];
export function stats(trades: Trade[], rules: Rules): Stats {
	const money: number[] = [], curve = [rules.start], rate: number[] = [], dd: number[] = [0];
	let prev = rules.start, peak = rules.start, wins = 0, run = 0, winRun = 0, lossRun = 0, maxDD = 0;
	const maps = { pairs: new Map<string, Group>(), hours: new Map<string, Group>(), days: new Map<string, Group>(), sides: new Map<string, Group>(), tags: new Map<string, Group>() };
	const put = (m: Map<string, Group>, k: string, t: Trade, v: number) => { const g = m.get(k) ?? { k, n: 0, wins: 0, money: 0, r: 0 }; g.n++; g.money += v; g.r += t.r; if (v > 0) g.wins++; m.set(k, g); };
	for (const t of trades) {
		const v = moneyIn(t, prev), d = toDate(t.t0);
		money.push(v); prev = t.eq; curve.push(t.eq); peak = Math.max(peak, t.eq); maxDD = Math.max(maxDD, 1 - t.eq / peak); dd.push(1 - t.eq / peak);
		if (v > 0) { wins++; run = run > 0 ? run + 1 : 1; } else run = run < 0 ? run - 1 : -1;
		winRun = Math.max(winRun, run); lossRun = Math.max(lossRun, -run);
		rate.push(wins / money.length);
		put(maps.pairs, t.pair ?? '', t, v); put(maps.hours, String(d.getUTCHours()).padStart(2, '0'), t, v); put(maps.days, WD[(d.getUTCDay() + 6) % 7] ?? '', t, v); put(maps.sides, t.dir > 0 ? 'Покупки' : 'Продажи', t, v);
		for (const x of t.tags ?? []) put(maps.tags, x, t, v);
	}
	const up = money.filter((x) => x > 0), dn = money.filter((x) => x <= 0), minus = -dn.reduce((a, b) => a + b, 0), all = (m: Map<string, Group>) => [...m.values()].filter((x) => x.k);
	const heat = trades.filter((t) => t.r > 0 && t.worst !== undefined && t.stop0 != null).map((t) => Math.max(0, (t.dir * (t.entry! - t.worst!)) / t.dist!));
	return {
		n: trades.length, wins, money: prev - rules.start, r: trades.reduce((a, t) => a + t.r, 0), factor: minus > 0 ? up.reduce((a, b) => a + b, 0) / minus : null, expect: mean(money), avgWin: mean(up), avgLoss: mean(dn), best: Math.max(0, ...money), worst: Math.min(0, ...money),
		winRun, lossRun, maxDD, hold: mean(trades.map((t) => t.t1 - t.t0)), curve, rate, dd,
		pairs: all(maps.pairs).sort((a, b) => b.money - a.money), hours: all(maps.hours).sort((a, b) => +a.k - +b.k), days: WD.flatMap((k) => maps.days.get(k) ?? []), sides: all(maps.sides), tags: all(maps.tags).sort((a, b) => b.n - a.n),
		mae: heat.length ? { n: heat.length, max: Math.max(...heat), min: Math.min(...heat), avg: mean(heat) } : null,
		mfe: mean(trades.filter((t) => t.best !== undefined && t.dist).map((t) => Math.max(0, (t.dir * (t.best! - t.entry!)) / t.dist!))),
	};
}
/** Те же входы и стопы, но цель у всех одна: rr. Смотрим только рынок до момента till. */
export function rrSim(trades: Trade[], feedOf: (t: Trade) => Feed, rr: number, till: number) {
	let n = 0, wins = 0, r = 0, open = 0; const curve = [0];
	for (const t of trades) {
		if (t.entry === undefined || t.stop0 == null || !t.dist) continue;
		const f = feedOf(t), p: Position = { dir: t.dir, entry: t.entry, stop: t.stop0, target: t.entry + t.dir * t.dist * rr, dist: t.dist, risk: t.risk, t0: t.t0 };
		let x = null; const end = f.at(till);
		for (let i = f.at(t.t0) + 1; i <= end && !x; i++) x = exitOn(p, f.bar(i));
		if (!x) { open++; continue; }
		const v = (t.dir * (x.price - t.entry) - f.spread) / t.dist;
		n++; r += v; if (x.kind === 'target') wins++; curve.push(r);
	}
	return { n, wins, r, open, curve };
}
export interface Monte { sims: number; trades: number; start: number; win: number; loss: number; rate: number }
/** Много случайных историй с одной и той же статистикой. win и loss в процентах счёта. */
export function monte({ sims, trades, start, win, loss, rate }: Monte, seed = 1) {
	const rnd = mulberry(seed), ends: number[] = [], paths: number[][] = [], runs: number[] = [], wr: number[] = [], depth: number[] = [];
	for (let i = 0; i < sims; i++) {
		let e = start, peak = start, deep = 0, run = 0, max = 0, won = 0; const p = [e];
		for (let k = 0; k < trades; k++) {
			if (rnd() < rate) { e *= 1 + win / 100; run = 0; won++; } else { e *= 1 - loss / 100; max = Math.max(max, ++run); }
			peak = Math.max(peak, e); deep = Math.max(deep, 1 - e / peak); p.push(e);
		}
		ends.push(e); runs.push(max); wr.push(won); depth.push(deep); if (i < 40) paths.push(p);
	}
	const s = [...ends].sort((a, b) => a - b), at = (q: number) => s[Math.min(s.length - 1, Math.floor(q * s.length))];
	return { avg: mean(ends), max: s[s.length - 1], min: s[0], mid: at(0.5), low: at(0.05), high: at(0.95), plus: ends.filter((x) => x > start).length / sims, run: mean(runs), runMax: Math.max(...runs), dd: mean(depth), ddMax: Math.max(...depth), paths };
}
const cell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+@\t]/.test(s) ? `'${s}` : s; };
/** Таблица для Excel: точка с запятой и метка кодировки, чтобы русские буквы открылись сразу. */
export const csv = (rows: unknown[][]) => `\ufeff${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`;
