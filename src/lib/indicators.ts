// Индикаторы графика. Считаются только по уже прошедшим свечам. NaN: значения ещё нет. Проверка: tests/indicators.test.ts.
import { DAY, type Bar } from './replay.ts';
export type Series = number[];
export interface Param { k: string; name: string; def: number; min: number; max: number; step?: number }
/** kind: line, hist (столбики от нуля), dots, steps (линия рвётся при смене цвета). */
export interface Plot { k: string; name: string; color: string; w?: number; kind?: 'line' | 'hist' | 'dots' | 'steps'; dash?: number }
export interface Def { id: string; name: string; short: string; about: string; pane: 'main' | 'own'; params: Param[]; plots: Plot[]; levels?: number[]; range?: [number, number]; fill?: [string, string];
	calc(b: Bar[], p: Record<string, number>, text?: string): Record<string, Series> }
/** Индикатор на графике. style: что игрок поменял. */
export interface Use { uid: number; id: string; p: Record<string, number>; style: Record<string, { color?: string; w?: number; dash?: number; off?: boolean }>; hide?: boolean; text?: string; pane?: 'main' | 'own';
	/** Показывать только на таймфреймах от и до, в минутах. */
	from?: number; to?: number }

const nan = (n: number): Series => new Array(n).fill(NaN);
const src = (b: Bar[], k: 'o' | 'h' | 'l' | 'c' | 'hl2' | 'hlc3' = 'c'): Series => b.map((x) => (k === 'hl2' ? (x.h + x.l) / 2 : k === 'hlc3' ? (x.h + x.l + x.c) / 3 : x[k]));
/** Средняя по n значениям. Начинается там, где у ряда набралось n чисел. */
export function sma(a: Series, n: number): Series {
	const out = nan(a.length); let s = 0, k = 0;
	for (let i = 0; i < a.length; i++) { if (Number.isNaN(a[i])) { s = 0; k = 0; continue; } s += a[i]; if (++k > n) s -= a[i - n]; if (k >= n) out[i] = s / n; }
	return out;
}
function smooth(a: Series, n: number, k: number): Series {
	const out = nan(a.length); let s = 0, c = 0, v = NaN;
	for (let i = 0; i < a.length; i++) {
		if (Number.isNaN(a[i])) continue;
		if (c < n) { s += a[i]; if (++c === n) out[i] = v = s / n; } else out[i] = v += (a[i] - v) * k;
	}
	return out;
}
export const ema = (a: Series, n: number) => smooth(a, n, 2 / (n + 1));
/** Сглаживание Уайлдера: на нём стоят RSI, ATR и ADX. */
export const rma = (a: Series, n: number) => smooth(a, n, 1 / n);
export function wma(a: Series, n: number): Series {
	const out = nan(a.length), d = (n * (n + 1)) / 2;
	for (let i = n - 1; i < a.length; i++) { let s = 0; for (let j = 0; j < n; j++) s += a[i - j] * (n - j); out[i] = s / d; }
	return out;
}
export function stdev(a: Series, n: number): Series {
	const m = sma(a, n);
	return a.map((_, i) => { if (Number.isNaN(m[i])) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += (a[j] - m[i]) ** 2; return Math.sqrt(s / n); });
}
const edge = (a: Series, n: number, f: (...x: number[]) => number): Series => a.map((_, i) => { if (i < n - 1) return NaN; let v = a[i]; for (let j = i - n + 1; j < i; j++) v = f(v, a[j]); return v; });
export const highest = (a: Series, n: number) => edge(a, n, Math.max);
export const lowest = (a: Series, n: number) => edge(a, n, Math.min);
const zip = (a: Series, b: Series, f: (x: number, y: number) => number): Series => a.map((x, i) => f(x, b[i]));
const move = (a: Series, n: number): Series => a.map((_, i) => a[i - n] ?? NaN);
export const trueRange = (b: Bar[]): Series => b.map((x, i) => (i ? Math.max(x.h, b[i - 1].c) - Math.min(x.l, b[i - 1].c) : x.h - x.l));
export const atr = (b: Bar[], n: number) => rma(trueRange(b), n);
export function rsi(a: Series, n: number): Series {
	const d = a.map((x, i) => (i ? x - a[i - 1] : NaN)), up = rma(d.map((x) => Math.max(x, 0)), n), dn = rma(d.map((x) => Math.max(-x, 0)), n);
	return zip(up, dn, (u, w) => (w === 0 ? (u === 0 ? 50 : 100) : 100 - 100 / (1 + u / w)));
}
const N = (def: number, name = 'Период', max = 500): Param => ({ k: 'n', name, def, min: 1, max });
const ma = (id: string, name: string, short: string, about: string, color: string, def: number, f: (a: Series, n: number) => Series): Def => ({ id, name, short, about, pane: 'main', params: [N(def)], plots: [{ k: 'v', name: 'Линия', color }], calc: (b, p) => ({ v: f(src(b), p.n) }) });

export const DEFS: Def[] = [
	ma('ema', 'Экспоненциальная средняя', 'EMA', 'Средняя цена, где последние свечи важнее', '#ffd166', 20, ema),
	ma('sma', 'Простая средняя', 'SMA', 'Средняя цена закрытия за период', '#4aa3ff', 50, sma),
	ma('wma', 'Взвешенная средняя', 'WMA', 'Вес свечи растёт к последней', '#ff9f6b', 20, wma),
	ma('hma', 'Средняя Халла', 'HMA', 'Быстрая средняя с меньшим запозданием', '#b79bff', 21, (a, n) => wma(zip(wma(a, Math.max(1, Math.floor(n / 2))), wma(a, n), (x, y) => 2 * x - y).map((x) => (Number.isNaN(x) ? 0 : x)), Math.max(1, Math.round(Math.sqrt(n)))).map((x, i) => (i < n + Math.round(Math.sqrt(n)) ? NaN : x))),
	ma('smma', 'Сглаженная средняя', 'SMMA', 'Медленная средняя Уайлдера', '#7fe9ff', 14, rma),
	{ id: 'bb', name: 'Полосы Боллинджера', short: 'BB', about: 'Средняя и две полосы на расстоянии нескольких отклонений', pane: 'main', params: [N(20), { k: 'k', name: 'Отклонений', def: 2, min: 0.1, max: 10, step: 0.1 }], fill: ['up', 'dn'],
		plots: [{ k: 'mid', name: 'Средняя', color: '#ff9f6b' }, { k: 'up', name: 'Верхняя', color: '#4a7dff' }, { k: 'dn', name: 'Нижняя', color: '#4a7dff' }],
		calc(b, p) { const c = src(b), mid = sma(c, p.n), d = stdev(c, p.n); return { mid, up: zip(mid, d, (m, s) => m + p.k * s), dn: zip(mid, d, (m, s) => m - p.k * s) }; } },
	{ id: 'kc', name: 'Канал Кельтнера', short: 'KC', about: 'Средняя и полосы по ATR', pane: 'main', params: [N(20), { k: 'k', name: 'Множитель', def: 2, min: 0.1, max: 10, step: 0.1 }], fill: ['up', 'dn'],
		plots: [{ k: 'mid', name: 'Средняя', color: '#2bb6c4' }, { k: 'up', name: 'Верхняя', color: '#2bb6c4' }, { k: 'dn', name: 'Нижняя', color: '#2bb6c4' }],
		calc(b, p) { const mid = ema(src(b), p.n), a = atr(b, p.n); return { mid, up: zip(mid, a, (m, s) => m + p.k * s), dn: zip(mid, a, (m, s) => m - p.k * s) }; } },
	{ id: 'dc', name: 'Канал Дончиана', short: 'DC', about: 'Максимум и минимум за период', pane: 'main', params: [N(20)], fill: ['up', 'dn'],
		plots: [{ k: 'up', name: 'Максимум', color: '#4aa3ff' }, { k: 'dn', name: 'Минимум', color: '#4aa3ff' }, { k: 'mid', name: 'Середина', color: '#ff9f6b' }],
		calc(b, p) { const up = highest(src(b, 'h'), p.n), dn = lowest(src(b, 'l'), p.n); return { up, dn, mid: zip(up, dn, (x, y) => (x + y) / 2) }; } },
	{ id: 'st', name: 'Supertrend', short: 'ST', about: 'Линия тренда по ATR: под ценой рост, над ценой падение', pane: 'main', params: [N(10), { k: 'k', name: 'Множитель', def: 3, min: 0.1, max: 20, step: 0.1 }],
		plots: [{ k: 'up', name: 'Рост', color: '#22b573', w: 2, kind: 'steps' }, { k: 'dn', name: 'Падение', color: '#ef4a5a', w: 2, kind: 'steps' }],
		calc(b, p) {
			const a = atr(b, p.n), up = nan(b.length), dn = nan(b.length); let hi = NaN, lo = NaN, dir = 1;
			for (let i = 0; i < b.length; i++) {
				if (Number.isNaN(a[i])) continue;
				const m = (b[i].h + b[i].l) / 2, u = m + p.k * a[i], d = m - p.k * a[i], c0 = b[i - 1]?.c ?? b[i].c;
				hi = Number.isNaN(hi) || u < hi || c0 > hi ? u : hi; lo = Number.isNaN(lo) || d > lo || c0 < lo ? d : lo;
				if (dir > 0 && b[i].c < lo) { dir = -1; hi = u; } else if (dir < 0 && b[i].c > hi) { dir = 1; lo = d; }
				if (dir > 0) up[i] = lo; else dn[i] = hi;
			}
			return { up, dn };
		} },
	{ id: 'psar', name: 'Parabolic SAR', short: 'SAR', about: 'Точки, за которыми тянут стоп', pane: 'main', params: [{ k: 's', name: 'Шаг', def: 0.02, min: 0.001, max: 0.5, step: 0.001 }, { k: 'm', name: 'Предел', def: 0.2, min: 0.01, max: 1, step: 0.01 }], plots: [{ k: 'v', name: 'Точки', color: '#4aa3ff', kind: 'dots' }],
		calc(b, p) {
			const v = nan(b.length); let dir = 1, af = p.s, ep = b[0]?.h ?? 0, sar = b[0]?.l ?? 0;
			for (let i = 1; i < b.length; i++) {
				sar += af * (ep - sar);
				sar = dir > 0 ? Math.min(sar, b[i - 1].l, b[i - 2]?.l ?? Infinity) : Math.max(sar, b[i - 1].h, b[i - 2]?.h ?? -Infinity);
				if (dir > 0 ? b[i].l < sar : b[i].h > sar) { dir = -dir; sar = ep; ep = dir > 0 ? b[i].h : b[i].l; af = p.s; }
				else if (dir > 0 ? b[i].h > ep : b[i].l < ep) { ep = dir > 0 ? b[i].h : b[i].l; af = Math.min(p.m, af + p.s); }
				v[i] = sar;
			}
			return { v };
		} },
	{ id: 'ichi', name: 'Облако Ишимоку', short: 'Ишимоку', about: 'Две средние, облако и запаздывающая линия. Облако вперёд не рисуем', pane: 'main', params: [{ k: 'a', name: 'Тенкан', def: 9, min: 1, max: 200 }, { k: 'b', name: 'Киджун', def: 26, min: 1, max: 200 }, { k: 'c', name: 'Сенкоу B', def: 52, min: 1, max: 400 }], fill: ['sa', 'sb'],
		plots: [{ k: 'ten', name: 'Тенкан', color: '#4aa3ff' }, { k: 'kij', name: 'Киджун', color: '#ef4a5a' }, { k: 'sa', name: 'Сенкоу A', color: '#22b573' }, { k: 'sb', name: 'Сенкоу B', color: '#ff9f6b' }],
		calc(b, p) { const mid = (n: number) => zip(highest(src(b, 'h'), n), lowest(src(b, 'l'), n), (x, y) => (x + y) / 2), ten = mid(p.a), kij = mid(p.b); return { ten, kij, sa: move(zip(ten, kij, (x, y) => (x + y) / 2), p.b), sb: move(mid(p.c), p.b) }; } },
	{ id: 'alli', name: 'Аллигатор Вильямса', short: 'Аллигатор', about: 'Три сглаженные средние со сдвигом', pane: 'main', params: [{ k: 'j', name: 'Челюсть', def: 13, min: 1, max: 200 }, { k: 't', name: 'Зубы', def: 8, min: 1, max: 200 }, { k: 'l', name: 'Губы', def: 5, min: 1, max: 200 }],
		plots: [{ k: 'jaw', name: 'Челюсть', color: '#4a7dff' }, { k: 'teeth', name: 'Зубы', color: '#ef4a5a' }, { k: 'lips', name: 'Губы', color: '#22b573' }],
		calc(b, p) { const m = src(b, 'hl2'); return { jaw: move(rma(m, p.j), 8), teeth: move(rma(m, p.t), 5), lips: move(rma(m, p.l), 3) }; } },
	{ id: 'frac', name: 'Фракталы Вильямса', short: 'Фракталы', about: 'Местные вершины и впадины. Появляются через n свечей после самой вершины', pane: 'main', params: [{ k: 'n', name: 'Свечей по бокам', def: 2, min: 1, max: 20 }], plots: [{ k: 'up', name: 'Вершины', color: '#22b573', kind: 'dots' }, { k: 'dn', name: 'Впадины', color: '#ef4a5a', kind: 'dots' }],
		calc(b, p) {
			const up = nan(b.length), dn = nan(b.length);
			for (let i = p.n; i < b.length - p.n; i++) { let u = true, d = true; for (let j = 1; j <= p.n; j++) { u &&= b[i].h > b[i - j].h && b[i].h > b[i + j].h; d &&= b[i].l < b[i - j].l && b[i].l < b[i + j].l; } if (u) up[i] = b[i].h; if (d) dn[i] = b[i].l; }
			return { up, dn };
		} },
	{ id: 'twap', name: 'Средняя цена дня', short: 'TWAP', about: 'Средняя цена с начала дня. Вместо VWAP: объёмов в архиве нет', pane: 'main', params: [], plots: [{ k: 'v', name: 'Линия', color: '#b79bff', w: 2 }],
		calc(b) { let day = NaN, s = 0, n = 0; return { v: b.map((x) => { const d = Math.floor(x.t / DAY); if (d !== day) { day = d; s = 0; n = 0; } s += (x.h + x.l + x.c) / 3; return s / ++n; }) }; } },
	{ id: 'pd', name: 'Вчерашние максимум и минимум', short: 'Вчера', about: 'Уровни прошлого торгового дня', pane: 'main', params: [], plots: [{ k: 'hi', name: 'Максимум', color: '#ff9f5a', kind: 'steps', dash: 2 }, { k: 'lo', name: 'Минимум', color: '#ff9f5a', kind: 'steps', dash: 2 }],
		calc(b) {
			const hi = nan(b.length), lo = nan(b.length); let day = NaN, h = NaN, l = NaN, ph = NaN, pl = NaN;
			b.forEach((x, i) => { const d = Math.floor(x.t / DAY); if (d !== day) { if (day === day) { ph = h; pl = l; } day = d; h = x.h; l = x.l; } else { h = Math.max(h, x.h); l = Math.min(l, x.l); } hi[i] = ph; lo[i] = pl; });
			return { hi, lo };
		} },
	{ id: 'pivot', name: 'Точки разворота', short: 'Pivot', about: 'Классические уровни по прошлому дню', pane: 'main', params: [], plots: [{ k: 'p', name: 'P', color: '#ffd166', kind: 'steps' }, { k: 'r1', name: 'R1', color: '#ef4a5a', kind: 'steps' }, { k: 's1', name: 'S1', color: '#22b573', kind: 'steps' }, { k: 'r2', name: 'R2', color: '#ef4a5a', kind: 'steps', dash: 1 }, { k: 's2', name: 'S2', color: '#22b573', kind: 'steps', dash: 1 }],
		calc(b) {
			const out = { p: nan(b.length), r1: nan(b.length), s1: nan(b.length), r2: nan(b.length), s2: nan(b.length) }; let day = NaN, h = NaN, l = NaN, c = NaN, q = [NaN, NaN, NaN];
			b.forEach((x, i) => { const d = Math.floor(x.t / DAY); if (d !== day) { q = [h, l, c]; day = d; h = x.h; l = x.l; } else { h = Math.max(h, x.h); l = Math.min(l, x.l); } c = x.c; const p = (q[0] + q[1] + q[2]) / 3; out.p[i] = p; out.r1[i] = 2 * p - q[1]; out.s1[i] = 2 * p - q[0]; out.r2[i] = p + q[0] - q[1]; out.s2[i] = p - q[0] + q[1]; });
			return out;
		} },
	{ id: 'sess', name: 'Торговые сессии', short: 'Сессии', about: 'Подсвечивает Азию, Лондон и Нью-Йорк на внутридневных графиках', pane: 'main', params: [], plots: [{ k: 'asia', name: 'Азия', color: '#b79bff' }, { k: 'london', name: 'Лондон', color: '#4aa3ff' }, { k: 'ny', name: 'Нью-Йорк', color: '#ff9f6b' }], calc: () => ({}) },
	{ id: 'rsi', name: 'Индекс относительной силы', short: 'RSI', about: 'Насколько рост сильнее падения, от 0 до 100', pane: 'own', params: [N(14)], levels: [70, 50, 30], range: [0, 100], plots: [{ k: 'v', name: 'RSI', color: '#b79bff' }], calc: (b, p) => ({ v: rsi(src(b), p.n) }) },
	{ id: 'macd', name: 'MACD', short: 'MACD', about: 'Расстояние между быстрой и медленной средней', pane: 'own', params: [{ k: 'a', name: 'Быстрая', def: 12, min: 1, max: 200 }, { k: 'b', name: 'Медленная', def: 26, min: 1, max: 400 }, { k: 's', name: 'Сигнал', def: 9, min: 1, max: 200 }], levels: [0],
		plots: [{ k: 'h', name: 'Гистограмма', color: '#22b573', kind: 'hist' }, { k: 'm', name: 'MACD', color: '#4aa3ff' }, { k: 's', name: 'Сигнал', color: '#ff9f6b' }],
		calc(b, p) { const c = src(b), m = zip(ema(c, p.a), ema(c, p.b), (x, y) => x - y), s = ema(m, p.s); return { m, s, h: zip(m, s, (x, y) => x - y) }; } },
	{ id: 'stoch', name: 'Стохастик', short: 'Stoch', about: 'Где закрытие внутри размаха за период', pane: 'own', params: [{ k: 'n', name: 'Период', def: 14, min: 1, max: 200 }, { k: 'k', name: 'Сглаживание K', def: 3, min: 1, max: 50 }, { k: 'd', name: 'Период D', def: 3, min: 1, max: 50 }], levels: [80, 20], range: [0, 100],
		plots: [{ k: 'k', name: '%K', color: '#4aa3ff' }, { k: 'd', name: '%D', color: '#ff9f6b' }],
		calc(b, p) { const h = highest(src(b, 'h'), p.n), l = lowest(src(b, 'l'), p.n), k = sma(b.map((x, i) => (h[i] === l[i] ? 50 : ((x.c - l[i]) / (h[i] - l[i])) * 100)), p.k); return { k, d: sma(k, p.d) }; } },
	{ id: 'atr', name: 'Средний истинный размах', short: 'ATR', about: 'Обычный размах свечи вместе с разрывами', pane: 'own', params: [N(14)], plots: [{ k: 'v', name: 'ATR', color: '#ef6a78' }], calc: (b, p) => ({ v: atr(b, p.n) }) },
	{ id: 'adx', name: 'ADX и DI', short: 'ADX', about: 'Сила тренда без направления и две линии направления', pane: 'own', params: [N(14)], levels: [25], plots: [{ k: 'adx', name: 'ADX', color: '#ffd166', w: 2 }, { k: 'p', name: 'DI+', color: '#22b573' }, { k: 'm', name: 'DI−', color: '#ef4a5a' }],
		calc(b, p) {
			const up = b.map((x, i) => (i ? x.h - b[i - 1].h : NaN)), dn = b.map((x, i) => (i ? b[i - 1].l - x.l : NaN)), t = atr(b, p.n);
			const di = (a: Series, c: Series) => zip(rma(zip(a, c, (x, y) => (Number.isNaN(x) ? NaN : x > y && x > 0 ? x : 0)), p.n), t, (x, y) => (100 * x) / y), P = di(up, dn), M = di(dn, up);
			return { p: P, m: M, adx: rma(zip(P, M, (x, y) => (x + y ? (100 * Math.abs(x - y)) / (x + y) : 0)).map((x, i) => (Number.isNaN(P[i]) ? NaN : x)), p.n) };
		} },
	{ id: 'cci', name: 'Индекс товарного канала', short: 'CCI', about: 'Насколько цена ушла от своей средней', pane: 'own', params: [N(20)], levels: [100, 0, -100], plots: [{ k: 'v', name: 'CCI', color: '#4aa3ff' }],
		calc(b, p) { const t = src(b, 'hlc3'), m = sma(t, p.n); return { v: t.map((x, i) => { if (Number.isNaN(m[i])) return NaN; let s = 0; for (let j = i - p.n + 1; j <= i; j++) s += Math.abs(t[j] - m[i]); return s ? (x - m[i]) / ((0.015 * s) / p.n) : 0; }) }; } },
	{ id: 'wpr', name: 'Процентный диапазон Вильямса', short: '%R', about: 'Как стохастик, только от −100 до 0', pane: 'own', params: [N(14)], levels: [-20, -80], range: [-100, 0], plots: [{ k: 'v', name: '%R', color: '#b79bff' }], calc(b, p) { const h = highest(src(b, 'h'), p.n), l = lowest(src(b, 'l'), p.n); return { v: b.map((x, i) => (h[i] === l[i] ? -50 : (-100 * (h[i] - x.c)) / (h[i] - l[i]))) }; } },
	{ id: 'roc', name: 'Скорость изменения', short: 'ROC', about: 'На сколько процентов цена ушла за период', pane: 'own', params: [N(9)], levels: [0], plots: [{ k: 'v', name: 'ROC', color: '#4aa3ff' }], calc: (b, p) => ({ v: b.map((x, i) => (b[i - p.n] ? (x.c / b[i - p.n].c - 1) * 100 : NaN)) }) },
	{ id: 'ao', name: 'Чудесный осциллятор', short: 'AO', about: 'Разница средних 5 и 34 по середине свечи', pane: 'own', params: [{ k: 'a', name: 'Быстрая', def: 5, min: 1, max: 100 }, { k: 'b', name: 'Медленная', def: 34, min: 1, max: 300 }], levels: [0], plots: [{ k: 'h', name: 'Столбики', color: '#22b573', kind: 'hist' }], calc(b, p) { const m = src(b, 'hl2'); return { h: zip(sma(m, p.a), sma(m, p.b), (x, y) => x - y) }; } },
	{ id: 'own', name: 'Свой индикатор', short: 'Свой', about: 'Формула из цен и функций, до трёх линий через точку с запятой', pane: 'own', params: [], plots: [{ k: 'a', name: 'Линия 1', color: '#ffd166' }, { k: 'b', name: 'Линия 2', color: '#4aa3ff' }, { k: 'c', name: 'Линия 3', color: '#ef4a5a' }],
		calc(b, _p, text = '') { try { return Object.fromEntries(formula(text).slice(0, 3).map((f, i) => ['abc'[i], f(b)])); } catch { return {}; } } },
];
export const defOf = (id: string) => DEFS.find((x) => x.id === id)!;
export const newUse = (id: string, uid: number, p: Record<string, number> = {}): Use => ({ uid, id, p: { ...Object.fromEntries(defOf(id).params.map((x) => [x.k, x.def])), ...p }, style: {}, text: id === 'own' ? 'ema(close, 12) - ema(close, 26); 0' : undefined });
export const labelOf = (u: Use) => { const d = defOf(u.id), v = d.params.map((x) => u.p[x.k]); return `${d.short}${v.length ? ` ${v.join(' ')}` : ''}`; };
/** Запись из браузера могла испортиться. */
export function fixUses(raw: unknown): Use[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter((u) => u && defOf(u.id)).slice(0, 20).map((u, i) => { const d = defOf(u.id), base = newUse(u.id, i + 1); for (const x of d.params) { const v = +u.p?.[x.k]; if (Number.isFinite(v)) base.p[x.k] = Math.min(x.max, Math.max(x.min, v)); } return { ...base, style: u.style && typeof u.style === 'object' ? u.style : {}, hide: !!u.hide, text: typeof u.text === 'string' ? u.text.slice(0, 500) : base.text, pane: u.pane, from: u.from, to: u.to }; });
}

// ---------- Свой индикатор ----------
// Маленький язык формул: числа, цены, + − * /, сравнения и функции. Код страницы он не трогает.
type Val = number | Series;
type Fn = (b: Bar[]) => Val;
const VARS: Record<string, (b: Bar[]) => Series> = { open: (b) => src(b, 'o'), high: (b) => src(b, 'h'), low: (b) => src(b, 'l'), close: (b) => src(b), hl2: (b) => src(b, 'hl2'), hlc3: (b) => src(b, 'hlc3') };
const list = (v: Val, n: number): Series => (typeof v === 'number' ? new Array(n).fill(v) : v), num = (v: Val, name: string) => { if (typeof v !== 'number') throw new Error(`${name}: период должен быть числом`); return Math.min(2000, Math.max(1, Math.round(v))); };
const PERIOD: Record<string, (a: Series, n: number) => Series> = { sma, ema, wma, rma, rsi, stdev, highest, lowest, prev: move, change: (a, n) => zip(a, move(a, n), (x, y) => x - y) };
const MATH: Record<string, (...x: number[]) => number> = { abs: Math.abs, sqrt: Math.sqrt, log: Math.log, max: Math.max, min: Math.min };
export const FORMULA_WORDS = [...Object.keys(VARS), ...Object.keys(PERIOD), ...Object.keys(MATH), 'atr'];
export function formula(text: string): ((b: Bar[]) => Series)[] {
	return text.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).map((line) => {
		const tk = line.match(/\d+(?:\.\d+)?|[a-z_]\w*|[<>]=?|[-+*/(),]|\S/gi) ?? [];
		let i = 0;
		const eat = (s: string) => { if (tk[i] !== s) throw new Error(tk[i] ? `Не понимаю «${tk[i]}», ждал «${s}»` : `Не хватает «${s}»`); i++; };
		const each = (a: Fn, b: Fn, f: (x: number, y: number) => number): Fn => (d) => { const x = a(d), y = b(d); return typeof x === 'number' && typeof y === 'number' ? f(x, y) : zip(list(x, d.length), list(y, d.length), f); };
		const OPS: Record<string, (x: number, y: number) => number> = { '+': (x, y) => x + y, '-': (x, y) => x - y, '*': (x, y) => x * y, '/': (x, y) => x / y, '<': (x, y) => +(x < y), '>': (x, y) => +(x > y), '<=': (x, y) => +(x <= y), '>=': (x, y) => +(x >= y) };
		const level = (ops: string[], next: () => Fn) => (): Fn => { let a = next(); while (ops.includes(tk[i])) { const f = OPS[tk[i++]]; a = each(a, next(), f); } return a; };
		const atom = (): Fn => {
			const t = tk[i++];
			if (t === undefined) throw new Error('Формула обрывается');
			if (t === '-') { const a = atom(); return each(() => 0, a, OPS['-']); }
			if (t === '(') { const a = expr(); eat(')'); return a; }
			if (/^\d/.test(t)) return () => +t;
			const w = t.toLowerCase();
			if (VARS[w]) return VARS[w];
			if (!PERIOD[w] && !MATH[w] && w !== 'atr') throw new Error(`Не знаю слова «${t}»`);
			eat('('); const args = [expr()]; while (tk[i] === ',') { i++; args.push(expr()); } eat(')');
			if (w === 'atr') return (d) => atr(d, num(args[0](d), w));
			if (PERIOD[w]) { if (args.length !== 2) throw new Error(`${w}: нужны ряд и период, например ${w}(close, 14)`); return (d) => PERIOD[w](list(args[0](d), d.length), num(args[1](d), w)); }
			return (d) => { const v = args.map((a) => list(a(d), d.length)); return v[0].map((_, k) => MATH[w](...v.map((x) => x[k]))); };
		};
		const expr: () => Fn = level(['<', '>', '<=', '>='], level(['+', '-'], level(['*', '/'], atom)));
		const f = expr();
		if (i < tk.length) throw new Error(`Лишнее в формуле: «${tk[i]}»`);
		return (b) => list(f(b), b.length);
	});
}
/** Что не так с формулой. Пусто: всё понятно. */
export function wrong(text: string) { try { const f = formula(text); if (!f.length) return 'Напиши формулу'; const b = Array.from({ length: 5 }, (_, t) => ({ t, o: 1, h: 1, l: 1, c: 1 })); f.forEach((x) => x(b)); return ''; } catch (e) { return (e as Error).message; } }

// ---------- Виды графика ----------
export const TYPES = [['candles', 'Свечи'], ['hollow', 'Пустые свечи'], ['bars', 'Бары'], ['line', 'Линия'], ['dots', 'Линия с точками'], ['area', 'Область'], ['base', 'Базовая линия'], ['ha', 'Хейкен-Аши'], ['renko', 'Ренко']] as const;
export type ChartType = (typeof TYPES)[number][0];
export function heikin(b: Bar[]): Bar[] {
	let o = NaN, c = NaN;
	return b.map((x) => { const k = (x.o + x.h + x.l + x.c) / 4; o = Number.isNaN(o) ? (x.o + x.c) / 2 : (o + c) / 2; c = k; return { t: x.t, o, c, h: Math.max(x.h, o, c), l: Math.min(x.l, o, c) }; });
}
/** Кирпичи по закрытиям. box: размер в цене. Разворот через два кирпича. */
export function renko(b: Bar[], box: number): Bar[] {
	const out: Bar[] = [];
	if (!b.length || !(box > 0)) return out;
	let top = Math.round(b[0].c / box) * box, low = top;
	for (const x of b) {
		for (let n = 0; x.c >= top + box && n < 500; n++) { out.push({ t: x.t, o: top, l: top, h: top + box, c: top + box }); low = top; top += box; }
		for (let n = 0; x.c <= low - box && n < 500; n++) { out.push({ t: x.t, o: low, h: low, l: low - box, c: low - box }); top = low; low -= box; }
	}
	return out;
}
/** Круглый размер кирпича около обычного размаха свечи. */
export function boxOf(b: Bar[], pip: number) { const a = trueRange(b.slice(-200)), v = Math.max(pip, a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)), m = 10 ** Math.floor(Math.log10(v)); return ([1, 2, 5, 10].map((k) => k * m).find((k) => k >= v * 0.8) ?? v); }
