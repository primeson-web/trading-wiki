// Индикаторы для графика игры. Считаются только по уже открытым свечам.
import { DAY, type Bar } from './replay';
export const INDICATORS = [
	{ id: 'ema20', name: 'EMA 20', color: '#ffd166' },
	{ id: 'ema50', name: 'EMA 50', color: '#7fe9ff' },
	{ id: 'bb', name: 'Боллинджер', color: '#a99bff' },
	{ id: 'pd', name: 'Вчерашние max и min', color: '#ff9f5a' },
] as const;
export type IndicatorId = (typeof INDICATORS)[number]['id'];

/** Первые n−1 значений null: средней ещё не из чего считаться. */
export function ema(b: Bar[], n: number): (number | null)[] {
	const k = 2 / (n + 1);
	let sum = 0, v = 0;
	return b.map((x, i) => {
		if (i < n) { sum += x.c; if (i < n - 1) return null; v = sum / n; return v; }
		v += (x.c - v) * k;
		return v;
	});
}
export function bollinger(b: Bar[], n = 20, k = 2): { up: number | null; dn: number | null }[] {
	let s = 0, q = 0;
	return b.map((x, i) => {
		s += x.c; q += x.c * x.c;
		if (i >= n) { s -= b[i - n].c; q -= b[i - n].c ** 2; }
		if (i < n - 1) return { up: null, dn: null };
		const m = s / n, d = k * Math.sqrt(Math.max(0, q / n - m * m));
		return { up: m + d, dn: m - d };
	});
}
/** Максимум и минимум последнего закрытого дня. */
export function prevDay(days: Bar[], now: number) {
	const d = days.findLast((x) => Math.floor(x.t / DAY) < Math.floor(now / DAY));
	return d ? { hi: d.h, lo: d.l } : null;
}
