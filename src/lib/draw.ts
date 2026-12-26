// Рисунки на графике игры: виды, точки, геометрия. Без DOM, поэтому всё проверяется в tests/draw.test.ts.
// Точка хранит время (номер 5-минутки) и цену, а не место на экране: рисунок одинаково стоит на любом таймфрейме.
import { keyOf, minutesOf, type Bar, type Tf } from './replay.ts';

export interface Pt { t: number; v: number }
export type Kind = 'trend' | 'hline' | 'rect' | 'fib' | 'long' | 'short' | 'measure' | 'ray' | 'channel' | 'text' | 'brush' | 'arrow' | 'hray' | 'vline' | 'line' | 'fibext'
	| 'cross' | 'info' | 'ellipse' | 'triangle' | 'path' | 'pitchfork' | 'gann' | 'fibfan' | 'fibtime' | 'wave' | 'abc' | 'xabcd' | 'hs' | 'emoji' | 'note' | 'price' | 'dates' | 'prices' | 'mark' | 'regress';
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

/** n: сколько точек ставит игрок. 0: рисует, пока палец на экране. 99: сколько захочет. */
export const TOOLS: { id: Kind; name: string; n: number; icon: string; g: Group }[] = [
	{ id: 'trend', g: 'lines', name: 'Линия тренда', n: 2, icon: 'M5 19 19 5M5 19h.01M19 5h.01' },
	{ id: 'ray', g: 'lines', name: 'Луч', n: 2, icon: 'M4 18 21 6M4 18h.01M12 12.4h.01' },
	{ id: 'line', g: 'lines', name: 'Прямая', n: 2, icon: 'M2 20 22 4M8 15.2h.01M16 8.8h.01' },
	{ id: 'info', g: 'lines', name: 'Линия с данными', n: 2, icon: 'M4 20 20 8M4 20h.01M20 8h.01M4 5h9M4 9h6' },
	{ id: 'hline', g: 'lines', name: 'Уровень', n: 1, icon: 'M2 12h20M12 12h.01' },
	{ id: 'hray', g: 'lines', name: 'Уровень вправо', n: 1, icon: 'M5 12h17M5 12h.01' },
	{ id: 'vline', g: 'lines', name: 'Вертикаль', n: 1, icon: 'M12 2v20M12 12h.01' },
	{ id: 'cross', g: 'lines', name: 'Перекрестие', n: 1, icon: 'M12 2v20M2 12h20M12 12h.01' },
	{ id: 'channel', g: 'lines', name: 'Канал', n: 3, icon: 'M3 14 17 4M7 20 21 10' },
	{ id: 'regress', g: 'lines', name: 'Канал регрессии', n: 2, icon: 'M3 15 21 7M3 10 21 2M3 20 21 12' },
	{ id: 'pitchfork', g: 'lines', name: 'Вилы', n: 3, icon: 'M3 12h18M9 5h12M9 19h12M9 5v14' },
	{ id: 'fib', g: 'fib', name: 'Фибоначчи', n: 2, icon: 'M3 4h18M3 10h18M3 14h18M3 20h18' },
	{ id: 'fibext', g: 'fib', name: 'Фибо: цели', n: 3, icon: 'M3 20 9 12l4 5M14 4h7M14 9h7M14 14h7' },
	{ id: 'fibfan', g: 'fib', name: 'Веер Фибо', n: 2, icon: 'M3 20 21 4M3 20 21 9M3 20l18-6' },
	{ id: 'fibtime', g: 'fib', name: 'Зоны времени', n: 2, icon: 'M4 4v16M7 4v16M12 4v16M20 4v16' },
	{ id: 'gann', g: 'fib', name: 'Веер Ганна', n: 2, icon: 'M4 20V4M4 20 12 4M4 20 20 4M4 20l16-8M4 20h16' },
	{ id: 'xabcd', g: 'patterns', name: 'XABCD', n: 5, icon: 'M3 18 8 6l4 8 4-7 5 11' },
	{ id: 'hs', g: 'patterns', name: 'Голова и плечи', n: 7, icon: 'M2 19l3-7 3 4 4-11 4 11 3-4 3 7' },
	{ id: 'wave', g: 'patterns', name: 'Волны 1–5', n: 6, icon: 'M2 20l4-7 3 3 5-10 3 5 5-8' },
	{ id: 'abc', g: 'patterns', name: 'Волны ABC', n: 4, icon: 'M3 5l6 9 4-5 7 10' },
	{ id: 'triangle', g: 'patterns', name: 'Треугольник', n: 3, icon: 'M4 19 12 5l8 14z' },
	{ id: 'long', g: 'forecast', name: 'Длинная позиция', n: 1, icon: 'M4 14h16M4 14V4h16v10M4 14v6h16v-6M12 11V7m-2 2 2-2 2 2' },
	{ id: 'short', g: 'forecast', name: 'Короткая позиция', n: 1, icon: 'M4 10h16M4 10V4h16v6M4 10v10h16V10M12 13v4m-2-2 2 2 2-2' },
	{ id: 'prices', g: 'forecast', name: 'Диапазон цен', n: 2, icon: 'M5 4h14M5 20h14M12 5v14m-3-11 3-3 3 3M9 16l3 3 3-3' },
	{ id: 'dates', g: 'forecast', name: 'Диапазон времени', n: 2, icon: 'M4 5v14M20 5v14M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3' },
	{ id: 'measure', g: 'forecast', name: 'Линейка', n: 2, icon: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2' },
	{ id: 'brush', g: 'shapes', name: 'Кисть', n: 0, icon: 'M3 17c3-9 6-9 7-4s4 5 5 0 3-7 6-7' },
	{ id: 'mark', g: 'shapes', name: 'Маркер', n: 0, icon: 'M4 20h8M6 15l8-10 4 3-8 10H6z' },
	{ id: 'arrow', g: 'shapes', name: 'Стрелка', n: 2, icon: 'M5 19 19 5M10 5h9v9' },
	{ id: 'rect', g: 'shapes', name: 'Зона', n: 2, icon: 'M4 7h16v10H4zM4 7h.01M20 17h.01' },
	{ id: 'ellipse', g: 'shapes', name: 'Эллипс', n: 2, icon: 'M3 12c0-4 4-7 9-7s9 3 9 7-4 7-9 7-9-3-9-7z' },
	{ id: 'path', g: 'shapes', name: 'Ломаная', n: 99, icon: 'M3 18l5-9 5 5 8-10' },
	{ id: 'text', g: 'text', name: 'Текст', n: 1, icon: 'M5 6V4h14v2M12 4v16M9 20h6' },
	{ id: 'note', g: 'text', name: 'Выноска', n: 2, icon: 'M4 5h16v9h-9l-5 5v-5H4z' },
	{ id: 'price', g: 'text', name: 'Метка цены', n: 1, icon: 'M4 12l4-5h12v10H8zM11 12h5' },
	{ id: 'emoji', g: 'text', name: 'Значок', n: 1, icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 10h.01M15 10h.01M8.500 14.500c2 2 5 2 7 0' },
];
export type Group = 'lines' | 'fib' | 'patterns' | 'forecast' | 'shapes' | 'text';
export const GROUPS: { id: Group; name: string }[] = [
	{ id: 'lines', name: 'Линии' }, { id: 'fib', name: 'Фибоначчи и Ганн' }, { id: 'patterns', name: 'Фигуры' }, { id: 'forecast', name: 'Прогноз и замеры' }, { id: 'shapes', name: 'Кисти и формы' }, { id: 'text', name: 'Текст и метки' },
];
export const EMOJI = ['👍', '👎', '🔥', '🎯', '⚠️', '❓', '❗', '✅', '❌', '⭐', '💡', '💰', '🐂', '🐻', '🚀', '🧊', '😱', '🤔', '👀', '🛑'];
/** Рисуется, пока палец на экране. */
export const freehand = (k: Kind) => k === 'brush' || k === 'mark';
export const toolOf = (k: Kind) => TOOLS.find((x) => x.id === k)!;
export const COLORS = ['#dfe7f2', '#7fe9ff', '#ffd166', '#ff9f6b', '#ff5d8f', '#b79bff', '#19d38f', '#ff4d5e'];
export const DASHES = [[], [8, 6], [2, 5]];
const isPos = (k: Kind) => k === 'long' || k === 'short';
export const dirOf = (o: Drawing) => (o.kind === 'long' ? 1 : -1);
/** Подпись можно добавить не ко всему. */
export const hasText = (k: Kind) => ['text', 'trend', 'ray', 'line', 'hline', 'hray', 'vline', 'rect', 'arrow', 'channel', 'ellipse', 'triangle', 'note', 'emoji'].includes(k);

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
		const size = minutesOf(tf) / 5;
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
	const free = freehand(o.kind), xs = o.p.map((p) => V.axis.slot(p.t, free)), q = o.p.map((p, i) => V.at(xs[i], p.v));
	const prims: Prim[] = [], [a, b] = q, far = (V.w + V.h) * 3;
		const corner = (i: number, k: number): XY => V.at(xs[i], o.p[k].v);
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
			const x = o.kind === 'hline' ? 0 : a[0], y = a[1];
			line([x, y], [Math.max(V.w, x), y]); say(Math.max(x, 0) + 60, y - 9, o.text);
			prims.push({ k: 'text', x: V.w - 6, y, s: V.price(o.p[0].v), size: 11, align: 'right', bg: o.color });
			return { prims, handles: [o.kind === 'hline' ? [V.w / 2, y] : a] };
		}
		case 'vline': line([a[0], 0], [a[0], V.h]); say(a[0] + 6, V.h * 0.72, o.text); say(a[0], V.h - 30, V.when(o.p[0].t), 'center', { bg: o.color, size: 11 }); return { prims, handles: [[a[0], V.h / 2]] };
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
		case 'mark': prims.push({ k: 'line', pts: q, w: 8 + o.w * 4, alpha: 0.35 }); return { prims, handles: [] };
		case 'emoji': prims.push({ k: 'text', x: a[0], y: a[1], s: o.text || '🎯', size: 14 + o.w * 7, align: 'center' }); prims[0] = { ...prims[0], y: a[1] + 10 } as Prim; return { prims, handles: [] };
		case 'price': prims.push({ k: 'line', pts: [a, [a[0] + 16, a[1] - 18]], w: 1, dash: 0 }, { k: 'text', x: a[0] + 20, y: a[1] - 20, s: V.price(o.p[0].v), size: 12, align: 'left', bg: o.color }); break;
		case 'note': line(a, b); prims.push({ k: 'text', x: b[0], y: b[1], s: o.text || 'Заметка', size: 12, align: b[0] < a[0] ? 'right' : 'left', bg: o.color }); break;
		case 'cross': line([a[0], 0], [a[0], V.h]); line([0, a[1]], [V.w, a[1]]); say(V.w - 6, a[1], V.price(o.p[0].v), 'right', { size: 11, bg: o.color }); say(a[0], V.h - 30, V.when(o.p[0].t), 'center', { size: 11, bg: o.color }); break;
		case 'path': line(...q); if (q.length > 1) { const [m, n] = q.slice(-2), g = Math.atan2(n[1] - m[1], n[0] - m[0]), r = 8 + o.w * 2, w = (k: number): XY => [n[0] - r * Math.cos(g + k), n[1] - r * Math.sin(g + k)]; prims.push({ k: 'line', pts: [w(0.5), n, w(-0.5)], dash: 0 }); } break;
		case 'triangle': if (q.length > 2) prims.push({ k: 'poly', pts: q, alpha: 0.14 }); line(...q, ...(q.length > 2 ? [a] : [])); say(...mid(a, b), o.text, 'center'); break;
		case 'ellipse': {
			const rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2, [cx, cy] = mid(a, b), pts = Array.from({ length: 41 }, (_, i): XY => [cx + rx * Math.cos((i / 20) * Math.PI), cy + ry * Math.sin((i / 20) * Math.PI)]);
			prims.push({ k: 'poly', pts, alpha: 0.12 }); line(...pts); say(cx, cy, o.text, 'center'); break;
		}
		case 'info': {
			const dv = o.p[1].v - o.p[0].v, n = xs[1] - xs[0], g = (Math.atan2(a[1] - b[1], b[0] - a[0]) * 180) / Math.PI;
			line(a, b); const [x, y] = mid(a, b), st = { size: 11, bg: '#101a27', color: '#e8edf5' };
			say(x, y - 24, `${dv < 0 ? '−' : '+'}${V.pips(Math.abs(dv))}, ${sign((dv / o.p[0].v) * 100)}%`, 'center', st); say(x, y - 6, `${Math.abs(n)} ${plural(Math.abs(n))}, ${ru(g, 0)}°`, 'center', st); break;
		}
		case 'prices': {
			const l = Math.min(a[0], b[0]), r = Math.max(a[0], b[0]), m = (l + r) / 2, dv = o.p[1].v - o.p[0].v;
			prims.push({ k: 'poly', pts: [[l, a[1]], [r, a[1]], [r, b[1]], [l, b[1]]], alpha: 0.1 }); line([l, a[1]], [r, a[1]]); line([l, b[1]], [r, b[1]]); line([m, a[1]], [m, b[1]]);
			say(m, b[1] + (dv >= 0 ? -12 : 12), `${dv < 0 ? '−' : '+'}${V.pips(Math.abs(dv))}, ${sign((dv / o.p[0].v) * 100)}%`, 'center', { size: 11, bg: '#101a27', color: '#e8edf5' }); break;
		}
		case 'dates': {
			const t = Math.min(a[1], b[1]), z = Math.max(a[1], b[1]), m = (t + z) / 2, n = Math.abs(xs[1] - xs[0]), h = Math.abs(work(o.p[1].t) - work(o.p[0].t)) / 12;
			prims.push({ k: 'poly', pts: [[a[0], t], [b[0], t], [b[0], z], [a[0], z]], alpha: 0.1 }); line([a[0], t], [a[0], z]); line([b[0], t], [b[0], z]); line([a[0], m], [b[0], m]);
			say((a[0] + b[0]) / 2, z + 12, `${n} ${plural(n)}, ${h < 48 ? `${ru(h, h < 10 ? 1 : 0)} ч` : `${ru(h / 24, 1)} дн.`}`, 'center', { size: 11, bg: '#101a27', color: '#e8edf5' }); break;
		}
		case 'pitchfork': {
			if (q.length < 3) { line(...q); break; }
			const c = q[2], m = mid(b, c), d: XY = [m[0] - a[0], m[1] - a[1]], go = (p: XY): XY => past(p, [p[0] + d[0], p[1] + d[1]], far);
			line(a, go(a)); line(b, go(b)); line(c, go(c)); line(b, c); prims.push({ k: 'poly', pts: [b, go(b), go(c), c], alpha: 0.07 }); break;
		}
		case 'regress': {
			const l = Math.max(0, Math.min(xs[0], xs[1])), r = Math.min(V.axis.bars.length - 1, Math.max(xs[0], xs[1])), n = r - l + 1;
			if (n < 3) { line(a, b); break; }
			let sx = 0, sy = 0, sxy = 0, sxx = 0;
			for (let i = 0; i < n; i++) { const y = V.axis.bars[l + i].c; sx += i; sy += y; sxy += i * y; sxx += i * i; }
			const k = (n * sxy - sx * sy) / (n * sxx - sx * sx), z = (sy - k * sx) / n;
			let dev = 0; for (let i = 0; i < n; i++) dev += (V.axis.bars[l + i].c - z - k * i) ** 2; dev = 2 * Math.sqrt(dev / n);
			const seg = (d: number): [XY, XY] => [V.at(l, z + d), V.at(r, z + k * (n - 1) + d)], up = seg(dev), dn = seg(-dev);
			prims.push({ k: 'poly', pts: [...up, dn[1], dn[0]], alpha: 0.1 }); line(...up); line(...dn); prims.push({ k: 'line', pts: seg(0), dash: 1, w: 1 }); break;
		}
		case 'fibfan': {
			prims.push({ k: 'line', pts: [a, b], w: 1, dash: 1, alpha: 0.6 });
			for (const k of [0.236, 0.382, 0.5, 0.618, 0.786]) { const y = V.at(xs[1], o.p[1].v + (o.p[0].v - o.p[1].v) * k), e = past(a, y, far); line(a, e); say(y[0] + 4, y[1], ru(k, 3), 'left', { size: 10 }); } break;
		}
		case 'fibtime': {
			const n = Math.max(1, Math.abs(xs[1] - xs[0])), s = xs[1] < xs[0] ? -1 : 1;
			for (const k of [0, 1, 2, 3, 5, 8, 13, 21, 34, 55]) { const x = V.at(xs[0] + s * k * n, o.p[0].v)[0]; if (x < -20 || x > V.w + 20) continue; line([x, 0], [x, V.h]); say(x + 4, V.h - 30, String(k), 'left', { size: 10 }); } break;
		}
		case 'gann': {
			const dx = b[0] - a[0], dy = b[1] - a[1];
			for (const [k, n] of [[8, '1×8'], [4, '1×4'], [2, '1×2'], [1, '1×1'], [0.5, '2×1'], [0.25, '4×1'], [0.125, '8×1']] as const) { const e: XY = k >= 1 ? [a[0] + dx / k, b[1]] : [b[0], a[1] + dy * k]; line(a, past(a, e, far)); say(e[0] + 3, e[1], n, 'left', { size: 10 }); } break;
		}
		case 'wave': case 'abc': case 'xabcd': case 'hs': {
			const names = { wave: ['0', '1', '2', '3', '4', '5'], abc: ['0', 'A', 'B', 'C'], xabcd: ['X', 'A', 'B', 'C', 'D'], hs: ['', 'Плечо', '', 'Голова', '', 'Плечо', ''] }[o.kind];
			line(...q);
			if (o.kind === 'xabcd') { if (q.length > 2) prims.push({ k: 'poly', pts: q.slice(0, 3), alpha: 0.12 }); if (q.length > 4) prims.push({ k: 'poly', pts: q.slice(2, 5), alpha: 0.12 }); }
			if (o.kind === 'hs' && q.length > 4) prims.push({ k: 'line', pts: [past(q[4], q[2], 60), past(q[2], q[4], 60)], dash: 1, w: 1 });
			q.forEach((p, i) => { const near = q[i ? i - 1 : 1], up = !near || p[1] < near[1]; if (names[i]) prims.push({ k: 'text', x: p[0], y: p[1] + (up ? -14 : 14), s: names[i], size: 11, align: 'center', bg: o.color }); });
			if (o.kind === 'xabcd') for (let i = 2; i < q.length; i++) { const v = o.p, r = Math.abs((v[i].v - v[i - 1].v) / (v[i - 1].v - v[i - 2].v || 1e-9)); say(...mid(q[i - 2], q[i]), ru(r, 3), 'center', { size: 10 }); }
			break;
		}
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
	const free = freehand(o.kind);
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
		if (!tool || !Array.isArray(x.p) || !x.p.every(pt) || x.p.length < (isPos(x.kind) || x.kind === 'channel' || tool.n === 99 ? 2 : tool.n || 2)) return [];
		if ((isPos(x.kind) || x.kind === 'channel') && !Number.isFinite(x.d)) return [];
		return [{ ...x, id: id++, color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : COLORS[0], w: Math.min(4, Math.max(1, Math.round(x.w) || 2)), dash: DASHES[x.dash] ? x.dash : 0, text: typeof x.text === 'string' ? x.text.slice(0, 80) : undefined }];
	}).slice(-200);
}
