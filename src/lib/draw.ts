// Рисунки на графике игры: виды, точки, геометрия. Без DOM, поэтому всё проверяется в tests/draw.test.ts.
// Точка хранит время (номер 5-минутки) и цену, а не место на экране: рисунок одинаково стоит на любом таймфрейме.
import { keyOf, TFS, type Bar, type Tf } from './replay.ts';

export interface Pt { t: number; v: number }
export type Kind = 'trend' | 'hline' | 'rect' | 'fib' | 'long' | 'short' | 'measure' | 'ray' | 'channel' | 'text' | 'brush' | 'arrow' | 'hray' | 'vline' | 'line' | 'fibext';
export interface Drawing {
	id: number;
	kind: Kind;
	p: Pt[];
	/** Канал: сдвиг второй линии в цене. Позиция: цена стопа. */
	d?: number;
	color: string;
	w: number;
	/** 0 сплошная, 1 штрихи, 2 точки. */
	dash: number;
	text?: string;
	/** Фибоначчи: показать уровни дальше 1. */
	more?: boolean;
	lock?: boolean;
	hide?: boolean;
}
export type XY = [number, number];

/** n: сколько точек ставит игрок. 0: рисует, пока палец на экране. */
export const TOOLS: { id: Kind; name: string; n: number; icon: string }[] = [
	{ id: 'trend', name: 'Линия', n: 2, icon: 'M5 19 19 5M5 19h.01M19 5h.01' },
	{ id: 'hline', name: 'Уровень', n: 1, icon: 'M2 12h20M12 12h.01' },
	{ id: 'rect', name: 'Зона', n: 2, icon: 'M4 7h16v10H4zM4 7h.01M20 17h.01' },
	{ id: 'fib', name: 'Фибо', n: 2, icon: 'M3 4h18M3 10h18M3 14h18M3 20h18' },
	{ id: 'long', name: 'Покупка', n: 1, icon: 'M4 14h16M4 14V4h16v10M4 14v6h16v-6M12 11V7m-2 2 2-2 2 2' },
	{ id: 'short', name: 'Продажа', n: 1, icon: 'M4 10h16M4 10V4h16v6M4 10v10h16V10M12 13v4m-2-2 2 2 2-2' },
	{ id: 'measure', name: 'Линейка', n: 2, icon: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2' },
	{ id: 'brush', name: 'Кисть', n: 0, icon: 'M3 17c3-9 6-9 7-4s4 5 5 0 3-7 6-7' },
	{ id: 'ray', name: 'Луч', n: 2, icon: 'M4 18 21 6M4 18h.01M12 12.4h.01' },
	{ id: 'channel', name: 'Канал', n: 3, icon: 'M3 14 17 4M7 20 21 10' },
	{ id: 'text', name: 'Текст', n: 1, icon: 'M5 6V4h14v2M12 4v16M9 20h6' },
	{ id: 'arrow', name: 'Стрелка', n: 2, icon: 'M5 19 19 5M10 5h9v9' },
	{ id: 'hray', name: 'Уровень вправо', n: 1, icon: 'M5 12h17M5 12h.01' },
	{ id: 'vline', name: 'Момент', n: 1, icon: 'M12 2v20M12 12h.01' },
	{ id: 'line', name: 'Прямая', n: 2, icon: 'M2 20 22 4M8 15.2h.01M16 8.8h.01' },
	{ id: 'fibext', name: 'Фибо: цели', n: 3, icon: 'M3 20 9 12l4 5M14 4h7M14 9h7M14 14h7' },
];
export const toolOf = (k: Kind) => TOOLS.find((x) => x.id === k)!;
export const COLORS = ['#dfe7f2', '#7fe9ff', '#ffd166', '#ff9f6b', '#ff5d8f', '#b79bff', '#19d38f', '#ff4d5e'];
export const DASHES = [[], [8, 6], [2, 5]];
const isPos = (k: Kind) => k === 'long' || k === 'short';
export const dirOf = (o: Drawing) => (o.kind === 'long' ? 1 : -1);
/** Подпись можно добавить не ко всему. */
export const hasText = (k: Kind) => ['text', 'trend', 'ray', 'line', 'hline', 'hray', 'vline', 'rect', 'arrow', 'channel'].includes(k);

// ---------- Время и место ----------
// Терминальная неделя: 5 дней по 288 пятиминуток, без выходных. 1 января 1970 был четверг.
const WEEK = 1440;
const work = (t: number) => { const d = Math.floor(t / 288) + 3, w = Math.floor(d / 7); return w * WEEK + Math.min(WEEK, (d - w * 7) * 288 + (t - Math.floor(t / 288) * 288)); };
const unwork = (x: number) => { const w = Math.floor(x / WEEK); return (w * 7 - 3) * 288 + (x - w * WEEK); };

/** Время в номер свечи и обратно. Правее последней свечи место считается по календарю, будущих цен здесь нет. */
export class TimeAxis {
	readonly bars: Bar[];
	readonly tf: Tf;
	private per: number;
	constructor(bars: Bar[], tf: Tf) {
		this.bars = bars; this.tf = tf;
		const size = tf === 'MN' ? 6261 : tf === 'W' ? WEEK : TFS.find((x) => x.id === tf)!.n;
		const n = Math.min(500, bars.length), a = bars[bars.length - n], z = bars[bars.length - 1];
		// Индексы торгуются не круглые сутки: сколько рабочего времени приходится на свечу, видно по прошлому
		this.per = size >= 288 || n < 20 ? size : Math.max(size, (work(z.t) - work(a.t)) / (n - 1));
	}
	/** Свеча, в которую попадает время. free: можно между свечами (для кисти). */
	slot(t: number, free = false) {
		const { bars, tf } = this, L = bars.length - 1, last = bars[L];
		const far = (from: Bar, i: number) => i + (work(t) - work(from.t)) / this.per;
		if (t < bars[0].t && keyOf(tf, t) !== keyOf(tf, bars[0].t)) { const s = far(bars[0], 0); return free ? s : Math.min(-1, Math.round(s)); }
		if (t >= last.t) { if (free) return far(last, L); return keyOf(tf, t) === keyOf(tf, last.t) ? L : Math.max(L + 1, Math.round(far(last, L))); }
		let lo = 0, hi = L;
		if (free) {
			while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bars[m].t <= t) lo = m; else hi = m - 1; }
			return lo + (t - bars[lo].t) / (bars[lo + 1].t - bars[lo].t);
		}
		const key = keyOf(tf, t);
		while (lo < hi) { const m = (lo + hi) >> 1; if (keyOf(tf, bars[m].t) < key) lo = m + 1; else hi = m; }
		return lo;
	}
	time(s: number, free = false) {
		const { bars } = this, L = bars.length - 1;
		if (s < 0) return unwork(work(bars[0].t) + s * this.per);
		if (s > L) { const t = unwork(work(bars[L].t) + (s - L) * this.per); return free ? t : Math.round(t); }
		const i = Math.floor(s);
		return free && i < L ? bars[i].t + (s - i) * (bars[i + 1].t - bars[i].t) : bars[Math.round(s)].t;
	}
}

// ---------- Геометрия ----------
export interface View {
	w: number; h: number;
	axis: TimeAxis;
	/** Номер свечи и цена в пиксели. */
	at(slot: number, v: number): XY;
	price(v: number): string;
	/** Расстояние в пунктах словами. */
	pips(d: number): string;
	when(t: number): string;
}
export type Prim =
	| { k: 'line'; pts: XY[]; w?: number; dash?: number; alpha?: number }
	| { k: 'poly'; pts: XY[]; color?: string; alpha: number }
	| { k: 'text'; x: number; y: number; s: string; size: number; align: 'left' | 'center' | 'right'; bg?: string; color?: string };
export interface Shape { prims: Prim[]; handles: XY[] }

const ru = (n: number, d = 2) => n.toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
const sign = (n: number, d = 2) => (n > 0 ? '+' : '') + ru(n, d);
const mid = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1], FIB_MORE = [1.272, 1.618], EXT = [0, 0.618, 1, 1.272, 1.618, 2];
/** Продолжить отрезок за край экрана. */
const past = (a: XY, b: XY, reach: number): XY => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + ((b[0] - a[0]) / l) * reach, b[1] + ((b[1] - a[1]) / l) * reach]; };
const plural = (n: number) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'свеча' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'свечи' : 'свечей'; };

export function shape(o: Drawing, V: View): Shape {
	const free = o.kind === 'brush', xs = o.p.map((p) => V.axis.slot(p.t, free)), q = o.p.map((p, i) => V.at(xs[i], p.v));
	const prims: Prim[] = [], [a, b] = q, far = (V.w + V.h) * 3;
	/** Прямая через точку вдоль цены или времени. Сцену можно повернуть, поэтому направление берём у графика. */
	const flatTo = V.at(xs[0] + 8, o.p[0].v), corner = (i: number, k: number): XY => V.at(xs[i], o.p[k].v);
	const line = (...pts: XY[]) => prims.push({ k: 'line', pts });
	const say = (x: number, y: number, s: string | undefined, align: 'left' | 'center' | 'right' = 'left', extra = {}) => { if (s) prims.push({ k: 'text', x, y, s, size: 12, align, ...extra }); };
	switch (o.kind) {
		case 'trend': case 'arrow': line(a, b); if (o.kind === 'arrow') {
			const g = Math.atan2(b[1] - a[1], b[0] - a[0]), r = 8 + o.w * 2.5, wing = (k: number): XY => [b[0] - r * Math.cos(g + k), b[1] - r * Math.sin(g + k)];
			prims.push({ k: 'line', pts: [wing(0.5), b, wing(-0.5)], dash: 0 });
		} say(...mid(a, b), o.text, 'center'); break;
		case 'ray': line(a, past(a, b, far)); say(...mid(a, b), o.text, 'center'); break;
		case 'line': line(past(b, a, far), past(a, b, far)); say(...mid(a, b), o.text, 'center'); break;
		case 'hline': case 'hray': {
			const slope = (flatTo[1] - a[1]) / (flatTo[0] - a[0] || 1), yAt = (x: number) => a[1] + (x - a[0]) * slope, x = o.kind === 'hline' ? 0 : a[0];
			line([x, yAt(x)], [Math.max(V.w, x), yAt(Math.max(V.w, x))]);
			say(Math.max(x, 0) + 60, yAt(Math.max(x, 0) + 60) - 9, o.text);
			prims.push({ k: 'text', x: V.w - 6, y: yAt(V.w - 6), s: V.price(o.p[0].v), size: 11, align: 'right', bg: o.color });
			return { prims, handles: [o.kind === 'hline' ? [V.w / 2, yAt(V.w / 2)] : a] };
		}
		case 'vline': {
			const up = V.at(xs[0], o.p[0].v * 1.001), xAt = (y: number) => a[0] + ((y - a[1]) * (up[0] - a[0])) / (up[1] - a[1] || 1);
			line([xAt(0), 0], [xAt(V.h), V.h]); say(xAt(V.h * 0.72) + 6, V.h * 0.72, o.text); say(xAt(V.h - 30), V.h - 30, V.when(o.p[0].t), 'center', { bg: o.color, size: 11 }); return { prims, handles: [[xAt(V.h / 2), V.h / 2]] };
		}
		case 'rect': {
			const c = corner(1, 0), d = corner(0, 1), pts: XY[] = [a, c, b, d];
			prims.push({ k: 'poly', pts, alpha: 0.14 }); line(...pts, a); say(Math.min(a[0], b[0]) + 6, Math.min(a[1], b[1]) + 11, o.text);
			return { prims, handles: [a, b, d, c, mid(a, c), mid(d, b), mid(a, d), mid(c, b)] };
		}
		case 'channel': {
			const d = o.d ?? 0, c = V.at(xs[0], o.p[0].v + d), e = V.at(xs[1], o.p[1].v + d);
			line(a, b);
			if (d) { prims.push({ k: 'poly', pts: [a, b, e, c], alpha: 0.1 }); line(c, e); prims.push({ k: 'line', pts: [mid(a, c), mid(b, e)], dash: 1, w: 1, alpha: 0.6 }); }
			say(...mid(a, b), o.text, 'center');
			return { prims, handles: [a, b, mid(c, e)] };
		}
		case 'fib': case 'fibext': {
			const ext = o.kind === 'fibext';
			if (ext) { prims.push({ k: 'line', pts: q, dash: 1, w: 1, alpha: 0.7 }); if (q.length < 3) break; } else prims.push({ k: 'line', pts: [a, b], dash: 1, w: 1, alpha: 0.6 });
			const [p0, p1, p2] = o.p, ks = ext ? EXT : o.more ? [...FIB, ...FIB_MORE] : FIB;
			const sl = ext ? [xs[2], xs[2] + Math.max(8, Math.abs(xs[1] - xs[0]))] : [Math.min(xs[0], xs[1]), Math.max(xs[0], xs[1])];
			let prev: XY[] | null = null;
			ks.forEach((k, i) => {
				const v = ext ? p2.v + (p1.v - p0.v) * k : p1.v + (p0.v - p1.v) * k, l = V.at(sl[0], v), r = V.at(sl[1], v);
				if (prev) prims.push({ k: 'poly', pts: [...prev, r, l], alpha: i % 2 ? 0.13 : 0.06 });
				line(l, r); say(l[0] + 4, l[1] - 8, `${ru(k, 3).replace(/,?0+$/, '')}  ${V.price(v)}`, 'left', { size: 11 });
				prev = [l, r];
			});
			break;
		}
		case 'long': case 'short': {
			const e = o.p[0].v, tp = o.p[1].v, sl = o.d ?? e, z = V.at(xs[1], e), m = (xs[0] + xs[1]) / 2, c = V.at(m, e);
			const box = (v: number, color: string) => prims.push({ k: 'poly', pts: [a, z, V.at(xs[1], v), V.at(xs[0], v)], color, alpha: 0.2 });
			box(tp, '#19d38f'); box(sl, '#ff4d5e');
			line(a, z);
			const top = V.at(m, tp), low = V.at(m, sl), out = (q: XY) => q[1] + (q[1] < c[1] ? -11 : 11), pc = (v: number) => ru(Math.abs(v / e - 1) * 100);
			say(top[0], out(top), `Цель ${V.pips(Math.abs(tp - e))}, ${pc(tp)}%`, 'center', { size: 11, bg: '#0d3b2b', color: '#7ff0c4' });
			say(low[0], out(low), `Стоп ${V.pips(Math.abs(sl - e))}, ${pc(sl)}%`, 'center', { size: 11, bg: '#43141b', color: '#ffb3ba' });
			say(...c, `1:${ru(Math.abs((tp - e) / (sl - e || 1e-9)), 1)}`, 'center', { size: 11, bg: '#101a27', color: '#e8edf5' });
			return { prims, handles: [a, top, low, z] };
		}
		case 'measure': {
			const n = xs[1] - xs[0], dv = o.p[1].v - o.p[0].v, up = dv >= 0, color = up ? '#19d38f' : '#ff4d5e', c = corner(1, 0), e = corner(0, 1), pts: XY[] = [a, c, b, e], m = (a[0] + b[0]) / 2;
			prims.push({ k: 'poly', pts, color, alpha: 0.18 }); line(mid(a, c), mid(e, b)); line(mid(a, e), mid(c, b));
			const y = b[1] + (up ? -30 : 16), top = Math.min(V.h - 60, Math.max(16, y)), x = Math.min(V.w - 85, Math.max(85, m)), st = { size: 12, bg: up ? '#0d3b2b' : '#43141b', color: '#ffffff' };
			say(x, top, `${up ? '+' : '−'}${V.pips(Math.abs(dv))}, ${sign((dv / o.p[0].v) * 100)}%`, 'center', st); say(x, top + 19, `${Math.abs(n)} ${plural(Math.abs(n))}`, 'center', st);
			break;
		}
		case 'text': prims.push({ k: 'text', x: a[0], y: a[1], s: o.text || 'Текст', size: 11 + o.w * 3, align: 'left' }); return { prims, handles: [] };
		case 'brush': line(...q); return { prims, handles: [] };
	}
	return { prims, handles: q };
}

export function segDist(p: XY, a: XY, b: XY) {
	const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
	return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy);
}
const inside = ([x, y]: XY, pts: XY[]) => pts.reduce((r, [xi, yi], i) => { const [xj, yj] = pts[(i + pts.length - 1) % pts.length]; return yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi ? !r : r; }, false);
/** Насколько палец далеко от рисунка. Попадание внутрь заливки слабее попадания в линию. */
export function distance(s: Shape, p: XY, tol: number) {
	let best = Infinity;
	for (const m of s.prims) {
		if (m.k === 'line') { for (let i = 1; i < m.pts.length; i++) best = Math.min(best, segDist(p, m.pts[i - 1], m.pts[i])); if (m.pts.length === 1) best = Math.min(best, segDist(p, m.pts[0], m.pts[0])); }
		else if (m.k === 'poly') { if (inside(p, m.pts)) best = Math.min(best, tol * 0.9); }
		else {
			const w = m.s.length * m.size * 0.56, x = m.align === 'left' ? m.x : m.align === 'right' ? m.x - w : m.x - w / 2;
			const dx = Math.max(x - p[0], 0, p[0] - x - w), dy = Math.max(0, Math.abs(p[1] - m.y) - m.size * 0.7);
			best = Math.min(best, Math.hypot(dx, dy) + 1);
		}
	}
	return best;
}

// ---------- Правка ----------
/** Тянут ручку h в точку to. Возвращает новый рисунок. */
export function moveHandle(o: Drawing, h: number, to: Pt, axis: TimeAxis, gap: number): Drawing {
	const p = o.p.map((x) => ({ ...x })), n = { ...o, p };
	if (o.kind === 'rect') {
		if ([0, 2, 6].includes(h)) p[0].t = to.t;
		if ([1, 3, 7].includes(h)) p[1].t = to.t;
		if ([0, 3, 4].includes(h)) p[0].v = to.v;
		if ([1, 2, 5].includes(h)) p[1].v = to.v;
	} else if (o.kind === 'channel' && h === 2) {
		const [s0, s1, s] = [axis.slot(p[0].t), axis.slot(p[1].t), axis.slot(to.t)];
		n.d = to.v - (s1 === s0 ? p[0].v : p[0].v + ((p[1].v - p[0].v) * (s - s0)) / (s1 - s0));
	} else if (isPos(o.kind)) {
		// Цель и стоп всегда по разные стороны от входа
		const d = dirOf(o), far = (v: number, from: number, side: number) => (side * (v - from) > gap ? v : from + side * gap);
		if (h === 0) { const lo = Math.min(o.d!, p[1].v) + gap, hi = Math.max(o.d!, p[1].v) - gap; p[0].v = lo > hi ? p[0].v : Math.min(hi, Math.max(lo, to.v)); if (axis.slot(to.t) < axis.slot(p[1].t)) p[0].t = to.t; }
		else if (h === 1) p[1].v = far(to.v, p[0].v, d);
		else if (h === 2) n.d = far(to.v, p[0].v, -d);
		else if (axis.slot(to.t) > axis.slot(p[0].t)) p[1].t = to.t;
	} else p[h] = to;
	return n;
}
export function shift(o: Drawing, ds: number, dv: number, axis: TimeAxis): Drawing {
	const free = o.kind === 'brush';
	return { ...o, p: o.p.map((x) => ({ t: ds ? axis.time(axis.slot(x.t, free) + ds, free) : x.t, v: x.v + dv })), ...(isPos(o.kind) ? { d: o.d! + dv } : {}) };
}
/** Убрать лишние точки кисти: Рамер, Дуглас, Пекер. Номера точек, которые остаются. */
export function simplify(pts: XY[], tol: number): number[] {
	const keep = new Set([0, pts.length - 1]), todo: [number, number][] = [[0, pts.length - 1]];
	while (todo.length) {
		const [a, b] = todo.pop()!;
		let far = -1, max = tol;
		for (let i = a + 1; i < b; i++) { const d = segDist(pts[i], pts[a], pts[b]); if (d > max) { max = d; far = i; } }
		if (far > 0) { keep.add(far); todo.push([a, far], [far, b]); }
	}
	return [...keep].sort((x, y) => x - y);
}
/** Что лежит в браузере, могло устареть или испортиться. Старые линии (a, b) переводим в новые. */
export function restore(raw: unknown): Drawing[] {
	if (!Array.isArray(raw)) return [];
	const pt = (x: Pt) => Number.isFinite(x?.t) && Number.isFinite(x?.v);
	let id = 1;
	return raw.flatMap((x): Drawing[] => {
		if (x?.a) return [x.a, ...(x.b ? [x.b] : [])].every(pt) ? [{ id: id++, kind: x.b ? 'ray' : 'hline', p: x.b ? [x.a, x.b].sort((q, w) => q.t - w.t) : [x.a], color: COLORS[0], w: 2, dash: 0 }] : [];
		const tool = TOOLS.find((q) => q.id === x?.kind);
		if (!tool || !Array.isArray(x.p) || !x.p.every(pt) || x.p.length < (isPos(x.kind) || x.kind === 'channel' ? 2 : tool.n || 2)) return [];
		if ((isPos(x.kind) || x.kind === 'channel') && !Number.isFinite(x.d)) return [];
		return [{ ...x, id: id++, color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : COLORS[0], w: Math.min(4, Math.max(1, Math.round(x.w) || 2)), dash: DASHES[x.dash] ? x.dash : 0, text: typeof x.text === 'string' ? x.text.slice(0, 80) : undefined }];
	}).slice(-200);
}
