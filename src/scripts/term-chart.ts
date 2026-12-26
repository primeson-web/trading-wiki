// График терминала: свечи и другие виды, индикаторы, шкалы, перекрестие, линии сделок. Плоский canvas без библиотек.
// Что показывать, решает src/scripts/survive.ts, рисунки игрока кладёт сверху src/scripts/survive-draw.ts.
import { defOf, type ChartType, type Series, type Use } from '../lib/indicators';
import { inkOn, light, type Look } from '../lib/look';
import { keyOf, minutesOf, toDate, type Bar, type Tf } from '../lib/replay';

/** Линия на графике: вход, стоп, цель, ордер. key: своя у каждой, по ней линию узнают после перерисовки. */
export interface Line { key: string; v: number; color: string; dash?: boolean; text: string; sign?: number; drag?: boolean; fill?: boolean; btns?: { act: string; text: string; title: string }[] }
export interface Mark { t: number; v: number; dir: 1 | -1 | 0; color: string; text?: string }
export interface Flag { t: number; color: string; key: string; text: string }
export interface Data {
	pair: string; tf: Tf; type: ChartType;
	/** bars: что рисуем (у ренко это кирпичи), real: сами свечи, по ним считаются индикаторы. */
	bars: Bar[]; real: Bar[];
	uses: Use[]; lines: Line[]; marks: Mark[]; links: { a: Mark; b: Mark }[]; flags: Flag[];
	/** Часы и до какого времени открыта свеча. */
	now: number; last: number; digits: number; pip: number; title: string; blind: boolean; ask?: number;
	/** Границы торговых сессий для подсветки, часы терминала. */
	sessions: { k: string; from: number; to: number }[];
}
export interface Hooks {
	/** Окно взяли в руки. */
	pick(): void;
	/** Рисование забирает жест себе. */
	down(e: PointerEvent, fingers: number): boolean; move(e: PointerEvent): boolean; up(e: PointerEvent): boolean; tap(e: PointerEvent): void; leave(): void;
	paint(c: CanvasRenderingContext2D): void;
	line(key: string, v: number, done: boolean): void;
	menu(x: number, y: number, v: number, t: number): void;
	/** Перекрестие и сдвиг: соседние окна могут повторить. */
	cross(t: number | null, v: number): void;
	view(): void;
	flag(key: string): void;
	tick(t: number, weight: number): string; when(t: number): string;
}
export interface Zoom { space: number; right: number }
export const AXIS = 66, FOOT = 24;
const GAP = 6;
const num = (n: number, d: number) => n.toFixed(d);

export class TermChart {
	readonly el: HTMLElement; readonly plot: HTMLElement; readonly base: HTMLCanvasElement; readonly over: HTMLCanvasElement;
	private chips: HTMLElement; private c: CanvasRenderingContext2D; private o: CanvasRenderingContext2D;
	private hooks: Hooks;
	d: Data | null = null;
	look!: Look;
	/** Ширина свечи с промежутком и сколько пустых мест справа. Меньше нуля: график отлистан назад. */
	space = 8; right = 8;
	/** null: масштаб цены подбирается сам. */
	scale: { lo: number; hi: number } | null = null;
	mode: 'lin' | 'log' | 'pct' = 'lin'; invert = false;
	/** Высота окна индикатора. */
	sub = 0.2;
	private lo = 0; private hi = 1; private ref = 1;
	private vals = new Map<number, Record<string, Series>>(); private valsOf: Bar[] | null = null; private valsKey = '';
	cross: { x: number; y: number; own: boolean } | null = null;
	private touches = new Map<number, PointerEvent>();
	private drag: { k: 'pan' | 'price' | 'time' | 'line' | 'pinch' | 'split' | 'cross' | 'wait'; x: number; y: number; space: number; right: number; lo: number; hi: number; gap: number; moved: boolean; key?: string; grab: number; timer: number; free: boolean; px: number; py: number } | null = null;
	private raf = 0; private dirty = 0;

	constructor(el: HTMLElement, hooks: Hooks) {
		this.el = el; this.hooks = hooks;
		this.base = document.createElement('canvas'); this.over = document.createElement('canvas');
		this.plot = Object.assign(document.createElement('div'), { className: 'c-plot' }); this.chips = Object.assign(document.createElement('div'), { className: 'c-chips' });
		this.over.className = 'c-over'; this.base.setAttribute('aria-hidden', 'true'); this.over.setAttribute('aria-hidden', 'true');
		el.prepend(this.base, this.over, this.plot, this.chips);
		this.c = this.base.getContext('2d')!; this.o = this.over.getContext('2d')!;
		new ResizeObserver(() => this.draw()).observe(el);
		this.listen();
	}

	// ---------- Место ----------
	get w() { return Math.max(40, this.el.clientWidth - AXIS); }
	private get all() { return Math.max(40, this.el.clientHeight - FOOT); }
	private get subs() { return (this.d?.uses ?? []).filter((u) => !u.hide && (u.pane ?? defOf(u.id).pane) === 'own' && this.fits(u)); }
	private fits(u: Use) { const m = minutesOf(this.d!.tf); return m >= (u.from ?? 0) && m <= (u.to ?? Infinity); }
	private subH() { const n = this.subs.length; return n ? Math.max(44, Math.min(this.all * this.sub, (this.all * 0.62) / n)) : 0; }
	get h() { return this.all - this.subH() * this.subs.length; }
	private get last() { return (this.d?.bars.length ?? 1) - 1; }
	xOf(i: number) { return this.w - (this.last + this.right - i + 0.5) * this.space; }
	slotAt(x: number) { return this.last + this.right + 0.5 - (this.w - x) / this.space; }
	private f(v: number) { return this.mode === 'log' ? Math.log(Math.max(v, 1e-9)) : v; }
	yOf(v: number) { const a = this.f(this.lo), b = this.f(this.hi), k = (this.f(v) - a) / (b - a || 1); return (this.invert ? k : 1 - k) * this.h; }
	valueAt(y: number) { const a = this.f(this.lo), b = this.f(this.hi), k = y / this.h, v = a + (this.invert ? k : 1 - k) * (b - a); return this.mode === 'log' ? Math.exp(v) : v; }
	at(i: number, v: number): [number, number] { return [this.xOf(i), this.yOf(v)]; }
	timeAt(x: number) { const b = this.d!.bars, i = Math.round(this.slotAt(x)); return b[Math.max(0, Math.min(this.last, i))]?.t ?? 0; }
	/** Номер свечи, в которую попадает время. */
	slotOf(t: number) {
		const { bars, tf } = this.d!, k = keyOf(tf, t);
		let lo = 0, hi = bars.length;
		while (lo < hi) { const m = (lo + hi) >> 1; if (keyOf(tf, bars[m].t) < k) lo = m + 1; else hi = m; }
		return Math.min(lo, bars.length - 1);
	}
	private window() { const a = Math.max(0, Math.floor(this.slotAt(0))), b = Math.min(this.last, Math.ceil(this.slotAt(this.w))); return [a, b] as const; }
	/** Начало и конец видимого времени. */
	span(): [number, number] { const [a, b] = this.window(), l = this.d!.bars; return [l[a]?.t ?? 0, l[b]?.t ?? 0]; }
	live() { return this.right >= 0; }
	toLive() { this.right = this.margin(); this.scale = null; this.draw(); this.hooks.view(); }
	private margin() { return Math.max(3, Math.min(14, Math.round((this.w / this.space) * 0.12))); }
	reset() { this.space = this.w < 500 ? 7 : 9; this.right = this.margin(); this.scale = null; this.draw(); }
	/** Показать отрезок времени целиком. */
	fit(t0: number, t1: number) { const a = this.slotOf(t0), b = this.slotOf(t1), n = Math.max(12, b - a + 1) * 1.15; this.space = Math.min(60, Math.max(0.3, this.w / n)); this.right = b + n * 0.07 - this.last; this.scale = null; this.draw(); }
	center(t: number) { this.right = this.slotOf(t) + this.w / this.space / 2 - this.last; this.draw(); }
	zoom(k: number, x = this.w) {
		const i = this.slotAt(x), s = Math.min(120, Math.max(0.3, this.space * k));
		if (x >= this.w - 1) this.space = s; else { this.right = i - 0.5 - this.last + (this.w - x) / s; this.space = s; }
		this.keep(); this.draw(); this.hooks.view();
	}
	pan(bars: number) { this.right += bars; this.keep(); this.draw(); this.hooks.view(); }
	private keep() { const n = this.w / this.space; this.right = Math.min(n * 0.9, Math.max(this.right, -(this.last - Math.min(5, this.last)))); }

	// ---------- Данные ----------
	set(d: Data) {
		const p = this.d;
		if (p && p.pair === d.pair && p.tf === d.tf && p.type === d.type) {
			// Отлистанный назад график стоит на месте, пока справа появляются новые свечи
			if (this.right < 0 && d.bars.length !== p.bars.length) this.right -= d.bars.length - p.bars.length;
			if (this.scale && this.live() && !this.drag) { const c = d.bars.at(-1)?.c ?? 0, a = Math.min(this.scale.lo, this.scale.hi), b = Math.max(this.scale.lo, this.scale.hi); if (c < a || c > b) this.scale = null; }
		} else { this.scale = null; if (p) this.right = this.margin(); }
		this.d = d;
		this.keep(); this.chipsUp(); this.draw();
	}
	draw() { this.dirty = 2; this.plan(); }
	/** Только верхний слой: перекрестие и рисунки. */
	drawOver() { this.dirty = Math.max(this.dirty, 1); this.plan(); }
	private plan() { if (!this.raf) this.raf = requestAnimationFrame(() => this.flush()); }
	flush() {
		cancelAnimationFrame(this.raf); this.raf = 0;
		if (!this.d || !this.el.clientWidth) return;
		if (this.dirty === 2) { this.paint(); this.place(); }
		this.paintOver(); this.dirty = 0;
	}
	values(u: Use) {
		const { real, bars } = this.d!, src = this.d!.type === 'renko' ? bars : real, key = this.d!.uses.map((x) => `${x.uid}${x.id}${Object.values(x.p)}${x.text ?? ''}`).join();
		if (this.valsOf !== src || this.valsKey !== key) { this.vals.clear(); this.valsOf = src; this.valsKey = key; }
		let v = this.vals.get(u.uid);
		if (!v) this.vals.set(u.uid, (v = defOf(u.id).calc(src, u.p, u.text)));
		return v;
	}

	// ---------- Рисуем ----------
	private size(cv: HTMLCanvasElement, c: CanvasRenderingContext2D) {
		const w = this.el.clientWidth, h = this.el.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2.5), W = Math.round(w * dpr), H = Math.round(h * dpr);
		if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
		c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
	}
	private get ink() { return light(this.look.bg) > 0.5 ? { text: '#4a5361', dim: '#8a93a1', line: '#dfe3e9', chip: '#2a3340' } : { text: '#aab3c0', dim: '#6b7583', line: '#232a34', chip: '#39424f' }; }
	private font = (n = 11, w = 500) => `${w} ${n}px 'Manrope Variable', system-ui, sans-serif`;
	private autoscale(a: number, b: number) {
		const { bars, uses } = this.d!;
		let lo = Infinity, hi = -Infinity;
		const line = ['line', 'dots', 'area', 'base'].includes(this.d!.type);
		for (let i = a; i <= b; i++) { const x = bars[i]; if (!x) continue; lo = Math.min(lo, line ? x.c : x.l); hi = Math.max(hi, line ? x.c : x.h); }
		if (!Number.isFinite(lo)) return;
		const reach = (hi - lo) * 0.6 || this.d!.pip * 20, l0 = lo - reach, h0 = hi + reach;
		for (const u of uses) if (!u.hide && defOf(u.id).pane === 'main' && this.fits(u)) for (const s of Object.values(this.values(u))) for (let i = a; i <= b; i++) if (s[i] > l0 && s[i] < h0) { lo = Math.min(lo, s[i]); hi = Math.max(hi, s[i]); }
		for (const l of this.d!.lines) if (l.v > l0 && l.v < h0) { lo = Math.min(lo, l.v); hi = Math.max(hi, l.v); }
		const span = Math.max(hi - lo, this.d!.pip * 6), m = (hi + lo) / 2, top = this.h < 260 ? 0.62 : 0.58;
		this.lo = m - span * top; this.hi = m + span * (top + 0.02);
	}
	private paint() {
		const c = this.c, d = this.d!, L = this.look, k = this.ink, W = this.el.clientWidth, H = this.el.clientHeight, w = this.w, h = this.h, [a, b] = this.window();
		this.size(this.base, c);
		c.fillStyle = L.bg; c.fillRect(0, 0, W, H);
		if (this.scale) { this.lo = this.scale.lo; this.hi = this.scale.hi; } else if (!(this.drag?.k === 'line')) this.autoscale(a, b);
		this.ref = d.bars[a]?.c ?? 1;
		Object.assign(this.plot.style, { width: `${w}px`, height: `${h}px` });

		// сетка и подписи шкал
		const ticks = this.priceTicks(), times = this.timeTicks(a, b);
		if (L.showGrid) { c.strokeStyle = L.grid; c.lineWidth = 1; c.beginPath(); for (const v of ticks) { const y = Math.round(this.yOf(v)) + 0.5; c.moveTo(0, y); c.lineTo(w, y); } for (const x of times) { const q = Math.round(x.x) + 0.5; c.moveTo(q, 0); c.lineTo(q, this.all); } c.stroke(); }
		c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
		const main = d.uses.filter((u) => !u.hide && (u.pane ?? defOf(u.id).pane) === 'main' && this.fits(u));
		for (const u of main) if (u.id === 'sess') this.sessions(u, a, b); else this.fill(u, a, b, (v) => this.yOf(v));
		this.series(a, b);
		for (const u of main) this.plots(u, a, b, (v) => this.yOf(v), h);
		this.trades();
		c.restore();
		this.subs.forEach((u, i) => this.subPane(u, h + i * this.subH(), this.subH(), a, b));

		// шкала цены
		c.fillStyle = L.bg; c.fillRect(w, 0, AXIS, H); c.fillRect(0, this.all, W, FOOT);
		c.strokeStyle = k.line; c.beginPath(); c.moveTo(w + 0.5, 0); c.lineTo(w + 0.5, this.all); c.moveTo(0, this.all + 0.5); c.lineTo(W, this.all + 0.5); for (let i = 0; i < this.subs.length; i++) { const y = Math.round(h + i * this.subH()) + 0.5; c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
		c.font = this.font(); c.textBaseline = 'middle'; c.fillStyle = k.text; c.textAlign = 'left';
		for (const v of ticks) { const y = this.yOf(v); if (y > 8 && y < h - 6) c.fillText(this.label(v), w + 7, y); }
		this.subs.forEach((u, i) => this.subAxis(u, h + i * this.subH(), this.subH(), a, b));
		c.textAlign = 'center';
		for (const x of times) { c.font = this.font(11, x.w >= 3 ? 700 : 500); c.fillStyle = x.w >= 3 ? k.text : k.dim; c.fillText(x.s, x.x, this.all + FOOT / 2 + 1); }
		c.save(); c.beginPath(); c.rect(0, 0, w, this.all); c.clip();
		for (const f of d.flags) { const x = this.xOf(this.slotOf(f.t)); if (x < -8 || x > w + 8) continue; c.fillStyle = f.color; c.beginPath(); c.arc(x, h - 11, 7, 0, 7); c.fill(); c.fillStyle = inkOn(f.color); c.font = this.font(9, 800); c.fillText(f.text, x, h - 10.5); }
		c.restore();
		// последняя цена
		const z = d.bars.at(-1);
		if (z) {
			const y = this.yOf(d.last), col = z.c >= z.o ? L.wickUp : L.wickDown;
			if (y > 0 && y < h) {
				c.save(); c.strokeStyle = col; c.globalAlpha = 0.7; c.setLineDash([1, 3]); c.beginPath(); c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); c.stroke(); c.restore();
				const left = this.leftIn();
				this.tag(this.label(d.last), y, col, left);
			}
		}
	}
	/** Сколько осталось до закрытия свечи. */
	private leftIn() {
		const { tf, now } = this.d!, n = minutesOf(tf);
		if (n >= 1440 || n === 1) return '';
		const m = Math.round(now * 5) + 1, day = Math.floor((m - 1) / 1440) * 1440, end = Math.min(day + 1440, day + (Math.floor((m - 1 - day) / n) + 1) * n), left = end - m;
		return `${n > 60 ? `${Math.floor(left / 60)}:` : ''}${String(n > 60 ? left % 60 : left).padStart(2, '0')}:00`;
	}
	private tag(s: string, y: number, color: string, sub = '', c = this.c) {
		const w = this.w, hh = sub ? 28 : 17;
		c.fillStyle = color; c.fillRect(w + 1, Math.round(y - 8.5), AXIS - 1, hh);
		c.fillStyle = inkOn(color); c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = this.font(11, 700); c.fillText(s, w + 7, y + 0.5);
		if (sub) { c.font = this.font(10); c.fillText(sub, w + 7, y + 13); }
	}
	label(v: number) { return this.mode === 'pct' ? `${v >= this.ref ? '+' : '−'}${Math.abs((v / this.ref - 1) * 100).toFixed(2)}%` : num(v, this.d!.digits); }
	private nice(lo: number, hi: number, n: number) { const raw = (hi - lo) / Math.max(1, n), m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map((k) => k * m).find((k) => k >= raw)!, out: number[] = []; for (let v = Math.ceil(lo / s) * s; v <= hi + s * 1e-6; v += s) out.push(v); return out; }
	private priceTicks() {
		const n = this.h / 46;
		if (this.mode === 'pct') return this.nice((this.lo / this.ref - 1) * 100, (this.hi / this.ref - 1) * 100, n).map((p) => this.ref * (1 + p / 100));
		return this.nice(this.lo, this.hi, n);
	}
	/** Подписи времени: сначала годы и месяцы, потом дни, потом часы, чтобы не налезали. */
	private timeTicks(a: number, b: number) {
		const bars = this.d!.bars, all: { i: number; w: number }[] = [];
		for (let i = a; i <= b; i++) {
			const x = toDate(bars[i].t), p = i ? toDate(bars[i - 1].t) : null, m = x.getUTCHours() * 60 + x.getUTCMinutes(), pm = p ? p.getUTCHours() * 60 + p.getUTCMinutes() : 0;
			const w = !p || p.getUTCFullYear() !== x.getUTCFullYear() ? 5 : p.getUTCMonth() !== x.getUTCMonth() ? 4 : p.getUTCDate() !== x.getUTCDate() ? 3 : Math.floor(m / 360) !== Math.floor(pm / 360) ? 2 : Math.floor(m / 60) !== Math.floor(pm / 60) ? 1.5 : Math.floor(m / 30) !== Math.floor(pm / 30) ? 1 : Math.floor(m / 5) !== Math.floor(pm / 5) ? 0.5 : 0;
			all.push({ i, w });
		}
		all.sort((x, y) => y.w - x.w || x.i - y.i);
		const used: number[] = [], out: { x: number; s: string; w: number }[] = [], gap = 74;
		for (const q of all) { const x = this.xOf(q.i); if (x < 20 || x > this.w - 14 || used.some((u) => Math.abs(u - x) < gap)) continue; used.push(x); out.push({ x, s: this.hooks.tick(bars[q.i].t, q.w), w: q.w }); if (out.length > this.w / gap) break; }
		return out;
	}
	private series(a: number, b: number) {
		const c = this.c, L = this.look, { bars, type } = this.d!, s = this.space, up = (x: Bar) => x.c >= x.o;
		const path = () => { c.beginPath(); for (let i = Math.max(0, a - 1); i <= b; i++) { const x = this.xOf(i), y = this.yOf(bars[i].c); if (i === Math.max(0, a - 1)) c.moveTo(x, y); else c.lineTo(x, y); } };
		c.lineJoin = 'round'; c.lineWidth = 1; c.setLineDash([]);
		if (type === 'line' || type === 'dots' || type === 'area') {
			const col = L.up === L.bg ? L.wickUp : '#4a8dff';
			if (type === 'area') { path(); c.lineTo(this.xOf(b), this.h); c.lineTo(this.xOf(Math.max(0, a - 1)), this.h); const g = c.createLinearGradient(0, 0, 0, this.h); g.addColorStop(0, `${col}66`); g.addColorStop(1, `${col}05`); c.fillStyle = g; c.fill(); }
			path(); c.strokeStyle = col; c.lineWidth = 2; c.stroke();
			if (type === 'dots' && s > 4) { c.fillStyle = col; for (let i = a; i <= b; i++) { c.beginPath(); c.arc(this.xOf(i), this.yOf(bars[i].c), Math.min(3.5, s / 3), 0, 7); c.fill(); } }
			return;
		}
		if (type === 'base') {
			const y0 = this.h / 2;
			for (const [top, col] of [[true, L.wickUp], [false, L.wickDown]] as const) {
				c.save(); c.beginPath(); c.rect(0, top ? 0 : y0, this.w, y0); c.clip();
				path(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); c.lineTo(this.xOf(b), y0); c.lineTo(this.xOf(Math.max(0, a - 1)), y0); c.fillStyle = `${col}2b`; c.fill(); c.restore();
			}
			c.strokeStyle = this.ink.dim; c.setLineDash([2, 3]); c.beginPath(); c.moveTo(0, y0); c.lineTo(this.w, y0); c.stroke(); c.setLineDash([]);
			return;
		}
		const bw = Math.max(1, Math.round(s * L.body) - (Math.round(s * L.body) % 2 ? 0 : 1)), half = (bw - 1) / 2;
		for (const side of [true, false]) {
			const wick = new Path2D(), body = new Path2D(), box = new Path2D();
			for (let i = a; i <= b; i++) {
				const x = bars[i];
				// У пустых свечей цвет по закрытию прошлой, а заливка по самой свече
				const rise = type === 'hollow' ? x.c >= (bars[i - 1]?.c ?? x.o) : up(x);
				if (rise !== side) continue;
				const cx = Math.round(this.xOf(i)) + 0.5, yo = this.yOf(x.o), yc = this.yOf(x.c), top = Math.round(Math.min(yo, yc)), bot = Math.max(top + 1, Math.round(Math.max(yo, yc)));
				const hy = Math.round(this.yOf(x.h)), ly = Math.round(this.yOf(x.l));
				if (type === 'bars') { wick.moveTo(cx, hy); wick.lineTo(cx, ly); if (s > 3) { const q = Math.max(2, s * 0.34); wick.moveTo(cx - q, Math.round(yo) + 0.5); wick.lineTo(cx, Math.round(yo) + 0.5); wick.moveTo(cx, Math.round(yc) + 0.5); wick.lineTo(cx + q, Math.round(yc) + 0.5); } continue; }
				if (s < 2.4) { wick.moveTo(cx, hy); wick.lineTo(cx, Math.max(hy + 1, ly)); continue; }
				wick.moveTo(cx, hy); wick.lineTo(cx, top); wick.moveTo(cx, bot); wick.lineTo(cx, ly);
				if (type === 'hollow' && up(x)) box.rect(cx - half, top + 0.5, bw - 1 || 1, Math.max(1, bot - top - 1)); else body.rect(cx - half - 0.5, top, bw, bot - top);
			}
			c.lineWidth = type === 'bars' && s > 9 ? 2 : 1;
			c.strokeStyle = side ? L.wickUp : L.wickDown; c.stroke(wick); c.lineWidth = 1; c.stroke(box);
			c.fillStyle = side ? L.up : L.down; if (type === 'hollow') c.fillStyle = side ? L.wickUp : L.wickDown; c.fill(body);
			if (L.edges && type !== 'hollow' && s > 4) { c.strokeStyle = side ? L.edgeUp : L.edgeDown; c.stroke(body); }
		}
	}
	private fill(u: Use, a: number, b: number, y: (v: number) => number) {
		const D = defOf(u.id); if (!D.fill) return;
		const v = this.values(u), p = v[D.fill[0]], q = v[D.fill[1]], c = this.c, col = u.style[D.fill[0]]?.color ?? D.plots.find((x) => x.k === D.fill![0])!.color;
		c.beginPath(); let n = 0; const back: [number, number][] = [];
		for (let i = Math.max(0, a - 1); i <= b; i++) { if (Number.isNaN(p[i]) || Number.isNaN(q[i])) continue; const x = this.xOf(i); if (n++) c.lineTo(x, y(p[i])); else c.moveTo(x, y(p[i])); back.push([x, y(q[i])]); }
		for (const [x, z] of back.reverse()) c.lineTo(x, z);
		c.globalAlpha = 0.07; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
	}
	private plots(u: Use, a: number, b: number, y: (v: number) => number, _h: number) {
		const c = this.c, v = this.values(u);
		for (const p of defOf(u.id).plots) {
			const s = v[p.k], st = u.style[p.k] ?? {}; if (!s || st.off) continue;
			const col = st.color ?? p.color, w = st.w ?? p.w ?? 1.5;
			c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.setLineDash([[], [6, 4], [2, 3]][st.dash ?? p.dash ?? 0]);
			if (p.kind === 'hist') {
				const bw = Math.max(1, this.space * 0.7), z = y(0);
				for (let i = a; i <= b; i++) { if (Number.isNaN(s[i])) continue; c.fillStyle = s[i] >= 0 ? col : this.look.wickDown; c.globalAlpha = Math.abs(s[i]) >= Math.abs(s[i - 1] ?? 0) ? 0.85 : 0.45; const q = y(s[i]); c.fillRect(this.xOf(i) - bw / 2, Math.min(q, z), bw, Math.max(1, Math.abs(q - z))); }
				c.globalAlpha = 1; continue;
			}
			if (p.kind === 'dots') { const r = Math.min(3.2, Math.max(1.2, this.space * 0.2)) * Math.max(1, w / 1.5), off = u.id === 'frac' ? (p.k === 'up' ? -9 : 9) * (this.invert ? -1 : 1) : 0; for (let i = a; i <= b; i++) if (!Number.isNaN(s[i])) { c.beginPath(); c.arc(this.xOf(i), y(s[i]) + off, r, 0, 7); c.fill(); } continue; }
			c.beginPath(); let pen = false;
			for (let i = Math.max(0, a - 1); i <= b; i++) {
				if (s[i] === undefined || Number.isNaN(s[i])) { pen = false; continue; }
				const x = this.xOf(i), q = y(s[i]);
				// Уровни дня меняются ступенькой, наклонная между днями обманывала бы
				if (pen && p.kind === 'steps' && u.id !== 'st' && s[i] !== s[i - 1]) c.moveTo(x, q); else if (pen) c.lineTo(x, q); else c.moveTo(x, q);
				pen = true;
			}
			c.stroke();
		}
		c.setLineDash([]);
	}
	private sessions(u: Use, a: number, b: number) {
		const c = this.c, { bars, tf, sessions } = this.d!;
		if (minutesOf(tf) >= 240) return;
		const h = (t: number) => ((t * 5) % 1440) / 60, on = (s: { from: number; to: number }, x: number) => (s.from < s.to ? x >= s.from && x < s.to : x >= s.from || x < s.to);
		sessions.forEach((s, n) => {
			const p = defOf('sess').plots.find((x) => x.k === s.k)!, st = u.style[s.k] ?? {}; if (st.off) return;
			c.fillStyle = st.color ?? p.color;
			for (let i = a; i <= b; i++) { if (!on(s, h(bars[i].t))) continue; const from = i; while (i < b && on(s, h(bars[i + 1].t)) && bars[i + 1].t - bars[i].t < 36) i++; const x = this.xOf(from) - this.space / 2, w = (i - from + 1) * this.space; c.globalAlpha = 0.06; c.fillRect(x, 0, w, this.h); c.globalAlpha = 0.7; c.fillRect(x, this.h - 3 - n * 3, w, 2); c.globalAlpha = 1; if (w > 46) { c.font = this.font(10, 600); c.textAlign = 'left'; c.textBaseline = 'middle'; c.globalAlpha = 0.8; c.fillText(p.name, x + 5, 60 + n * 12); c.globalAlpha = 1; } }
		});
	}
	private rangeOf(u: Use, a: number, b: number): [number, number] {
		const D = defOf(u.id); if (D.range) return D.range;
		let lo = Infinity, hi = -Infinity; const v = this.values(u);
		for (const [k, s] of Object.entries(v)) if (!u.style[k]?.off) for (let i = a; i <= b; i++) if (Number.isFinite(s[i])) { lo = Math.min(lo, s[i]); hi = Math.max(hi, s[i]); }
		if (!Number.isFinite(lo)) return [0, 1];
		if (D.plots.some((p) => p.kind === 'hist')) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
		const m = (hi - lo) * 0.08 || Math.abs(hi) * 0.1 || 1; return [lo - m, hi + m];
	}
	private subPane(u: Use, top: number, h: number, a: number, b: number) {
		const c = this.c, [lo, hi] = this.rangeOf(u, a, b), y = (v: number) => top + 4 + (1 - (v - lo) / (hi - lo)) * (h - 8), D = defOf(u.id);
		c.save(); c.beginPath(); c.rect(0, top, this.w, h); c.clip(); c.fillStyle = this.look.bg; c.fillRect(0, top, this.w, h);
		c.strokeStyle = this.ink.dim; c.globalAlpha = 0.5; c.lineWidth = 1; c.setLineDash([3, 4]); c.beginPath(); for (const l of D.levels ?? []) if (l >= lo && l <= hi) { const q = Math.round(y(l)) + 0.5; c.moveTo(0, q); c.lineTo(this.w, q); } c.stroke(); c.globalAlpha = 1; c.setLineDash([]);
		if (D.levels && D.range) { c.fillStyle = D.plots[0].color; c.globalAlpha = 0.05; const p = y(Math.max(...D.levels)); c.fillRect(0, p, this.w, y(Math.min(...D.levels)) - p); c.globalAlpha = 1; }
		this.plots(u, a, b, y, h); c.restore();
	}
	private subAxis(u: Use, top: number, h: number, a: number, b: number) {
		const c = this.c, [lo, hi] = this.rangeOf(u, a, b), y = (v: number) => top + 4 + (1 - (v - lo) / (hi - lo)) * (h - 8), d = this.dig(hi - lo), D = defOf(u.id);
		c.fillStyle = this.ink.dim;
		for (const v of D.levels && D.range ? D.levels : this.nice(lo, hi, h / 34)) { const q = y(v); if (q > top + 7 && q < top + h - 6) c.fillText(num(v, d), this.w + 7, q); }
		const p = D.plots[0], s = this.values(u)[p.k], v = s?.at(-1);
		if (v !== undefined && Number.isFinite(v)) { const q = Math.min(top + h - 9, Math.max(top + 9, y(v))); this.tag(num(v, d), q, u.style[p.k]?.color ?? p.color); c.font = this.font(); }
	}
	private dig(span: number) { return span > 50 ? 1 : span > 5 ? 2 : Math.min(6, Math.max(2, 2 - Math.floor(Math.log10(span || 1)))); }
	digitsOf(u: Use) { const [a, b] = this.window(), [lo, hi] = this.rangeOf(u, a, b); return defOf(u.id).pane === 'main' ? this.d!.digits : this.dig(hi - lo); }
	/** Где начинается окно индикатора. */
	topOf(u: Use) { const i = this.subs.indexOf(u); return i < 0 ? 0 : this.h + i * this.subH(); }
	private trades() {
		const c = this.c, d = this.d!;
		for (const { a, b } of d.links) { c.strokeStyle = b.color; c.lineWidth = 1.5; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(this.xOf(this.slotOf(a.t)), this.yOf(a.v)); c.lineTo(this.xOf(this.slotOf(b.t)), this.yOf(b.v)); c.stroke(); }
		c.setLineDash([]);
		for (const m of d.marks) {
			const x = this.xOf(this.slotOf(m.t)), y = this.yOf(m.v); if (x < -10 || x > this.w + 10) continue;
			c.fillStyle = m.color; c.strokeStyle = this.look.bg; c.lineWidth = 2; c.beginPath();
			if (m.dir) { const s = m.dir * (this.invert ? -1 : 1) * 7; c.moveTo(x, y + s * 0.3); c.lineTo(x - 6, y + s * 1.8); c.lineTo(x + 6, y + s * 1.8); c.closePath(); } else c.arc(x, y, 4, 0, 7);
			c.stroke(); c.fill();
		}
	}
	private paintOver() {
		const c = this.o, d = this.d!, w = this.w, h = this.h;
		this.size(this.over, c);
		c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
		for (const l of d.lines) {
			const y = Math.round(this.yOf(l.v)) + 0.5;
			c.strokeStyle = l.color; c.lineWidth = this.drag?.key === l.key ? 2 : 1; c.setLineDash(l.dash ? [5, 4] : []); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
		}
		c.setLineDash([]);
		this.hooks.paint(c);
		c.restore();
		for (const l of d.lines) { const y = this.yOf(l.v); if (y > 0 && y < h) this.tag(this.label(l.v), y, l.color, '', c); }
		const x = this.cross;
		if (!x) return;
		c.strokeStyle = this.ink.dim; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath();
		const s = Math.round(this.slotAt(x.x)), px = Math.round(this.xOf(s)) + 0.5;
		c.moveTo(px, 0); c.lineTo(px, this.all); if (x.y < this.all) { c.moveTo(0, Math.round(x.y) + 0.5); c.lineTo(w, Math.round(x.y) + 0.5); } c.stroke(); c.setLineDash([]);
		if (x.y < h) this.tag(this.label(this.valueAt(x.y)), x.y, this.ink.chip, '', c);
		const b = d.bars[s];
		if (b) { const t = this.hooks.when(b.t); c.font = this.font(11, 600); const tw = c.measureText(t).width + 14, l = Math.min(w - tw, Math.max(0, px - tw / 2)); c.fillStyle = this.ink.chip; c.fillRect(l, this.all + 1, tw, FOOT - 3); c.fillStyle = '#fff'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(t, l + 7, this.all + FOOT / 2); }
	}
	/** Свеча под перекрестием, а без него последняя. */
	hover() { const b = this.d!.bars, i = this.cross ? Math.max(0, Math.min(this.last, Math.round(this.slotAt(this.cross.x)))) : this.last; return { i, b: b[i], p: b[i - 1] }; }
	setCross(t: number | null, v = 0) { this.cross = t === null || !this.d?.bars.length ? null : { x: this.xOf(this.slotOf(t)), y: this.yOf(v), own: false }; this.drawOver(); }

	// ---------- Ярлыки линий ----------
	private chipsUp() {
		const l = this.d!.lines, have = [...this.chips.children] as HTMLElement[];
		if (have.length !== l.length || have.some((x, i) => x.dataset.key !== l[i].key || x.dataset.n !== String(l[i].btns?.length ?? 0))) this.chips.replaceChildren(...l.map((x) => {
			const e = document.createElement('div'), t = document.createElement('span'); e.dataset.key = x.key; e.dataset.n = String(x.btns?.length ?? 0); e.append(t);
			for (const b of x.btns ?? []) { const q = Object.assign(document.createElement('button'), { type: 'button', textContent: b.text, title: b.title }); q.setAttribute('aria-label', b.title); q.dataset.lineAct = b.act; q.dataset.line = x.key; e.append(q); }
			return e;
		}));
		l.forEach((x, i) => { const e = this.chips.children[i] as HTMLElement, t = e.firstElementChild!; if (t.textContent !== x.text) t.textContent = x.text; e.style.setProperty('--c', x.color); e.dataset.sign = x.sign ? (x.sign > 0 ? 'pos' : 'neg') : ''; e.classList.toggle('fill', !!x.fill); });
	}
	private place() {
		const l = this.d!.lines, ys = l.map((x) => this.yOf(x.v)), order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]), top = this.w < 500 ? 23 : 22;
		const at = [...ys];
		for (let i = 1; i < order.length; i++) at[order[i]] = Math.max(at[order[i]], at[order[i - 1]] + top);
		l.forEach((_, i) => { const e = this.chips.children[i] as HTMLElement; e.style.transform = `translateY(${at[i].toFixed(1)}px) translateY(-50%)`; e.hidden = ys[i] < -4 || ys[i] > this.h + 4 || at[i] > this.h - 8; });
	}

	// ---------- Мышь и палец ----------
	private listen() {
		const el = this.el, H = this.hooks;
		const pos = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
		const gap = () => { const [a, b] = [...this.touches.values()]; return b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0; };
		const hit = (y: number, tol: number) => this.d!.lines.filter((l) => l.drag && Math.abs(this.yOf(l.v) - y) < tol).sort((a, b) => Math.abs(this.yOf(a.v) - y) - Math.abs(this.yOf(b.v) - y))[0];
		this.busyAt = (y) => !!hit(y, 7);
		const flagAt = (x: number, y: number) => (Math.abs(y - (this.h - 11)) < 13 ? this.d!.flags.find((f) => Math.abs(this.xOf(this.slotOf(f.t)) - x) < 11) : undefined);
		const splitAt = (y: number) => this.subs.some((_, i) => Math.abs(this.h + i * this.subH() - y) < 5);
		el.addEventListener('pointerdown', (e) => {
			if (!this.d || (e.target as HTMLElement).closest('button, .c-legend, .c-quick')) return;
			H.pick();
			if (e.button === 1) e.preventDefault();
			if (e.button === 2) return;
			this.touches.set(e.pointerId, e); el.setPointerCapture(e.pointerId);
			const [x, y] = pos(e), n = this.touches.size, touch = e.pointerType !== 'mouse', base = { x: e.clientX, y: e.clientY, space: this.space, right: this.right, lo: this.lo, hi: this.hi, gap: gap(), moved: false, grab: 0, timer: 0, free: !!this.scale, px: this.cross?.x ?? 0, py: this.cross?.y ?? 0 };
			if (this.drag) clearTimeout(this.drag.timer);
			if (n === 2) { if (this.drag?.k === 'line') H.line(this.drag.key!, this.valueAt(y), true); H.down(e, 2); this.drag = { ...base, k: 'pinch', moved: true }; return; }
			if (n > 2) return;
			if (x > this.w) { this.drag = { ...base, k: 'price' }; return; }
			if (y > this.all) { this.drag = { ...base, k: 'time' }; return; }
			if (splitAt(y)) { this.drag = { ...base, k: 'split' }; return; }
			const chip = (e.target as HTMLElement).closest<HTMLElement>('[data-key]'), l = chip ? this.d.lines.find((q) => q.key === chip.dataset.key && q.drag) : hit(y, touch ? 18 : 6);
			if (l && y <= this.h && !flagAt(x, y)) { this.drag = { ...base, k: 'line', key: l.key, grab: this.yOf(l.v) - y }; navigator.vibrate?.(8); this.drawOver(); return; }
			if (y <= this.h && H.down(e, 1)) { this.drag = null; return; }
			this.drag = { ...base, k: this.cross && touch ? 'cross' : 'pan' };
			if (touch && this.drag.k === 'pan') { const d = this.drag; d.timer = window.setTimeout(() => { if (this.drag === d && !d.moved) { d.k = 'cross'; navigator.vibrate?.(8); const [cx, cy] = pos(this.touches.get(e.pointerId) ?? e); this.cross = { x: cx, y: cy - 40, own: true }; d.px = cx; d.py = cy - 40; H.cross(this.timeAt(cx), this.valueAt(cy - 40)); this.drawOver(); } }, 380); }
		});
		el.addEventListener('pointermove', (e) => {
			if (!this.d) return;
			const [x, y] = pos(e), d = this.drag;
			if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, e);
			if (!d) {
				if (H.move(e) && this.touches.size) return;
				if (e.pointerType !== 'mouse') return;
				const inside = x <= this.w && y <= this.all && !(e.target as HTMLElement).closest('button, .c-legend, .c-quick');
				el.style.cursor = x > this.w && y < this.all ? 'ns-resize' : y > this.all ? 'ew-resize' : splitAt(y) || hit(y, 6) ? 'ns-resize' : el.style.cursor && el.style.cursor !== 'ns-resize' && el.style.cursor !== 'ew-resize' ? el.style.cursor : '';
				this.cross = inside ? { x, y, own: true } : null; H.cross(inside ? this.timeAt(x) : null, this.valueAt(y)); this.drawOver();
				return;
			}
			const dx = e.clientX - d.x, dy = e.clientY - d.y;
			if (d.k === 'pinch') { if (this.touches.size === 2 && d.gap) { this.space = d.space; this.right = d.right; const [p, q] = [...this.touches.values()].map((t) => pos(t)[0]); this.zoom(gap() / d.gap, (p + q) / 2); } return; }
			if (!d.moved && Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 7)) return;
			d.moved = true; clearTimeout(d.timer);
			if (d.k === 'line') { H.line(d.key!, this.valueAt(Math.max(0, Math.min(this.h, y + d.grab))), false); return; }
			if (d.k === 'cross') { this.cross = { x: Math.max(0, Math.min(this.w, d.px + dx)), y: Math.max(0, Math.min(this.all - 1, d.py + dy)), own: true }; H.cross(this.timeAt(this.cross.x), this.valueAt(this.cross.y)); this.drawOver(); return; }
			if (d.k === 'split') { this.sub = Math.min(0.5, Math.max(0.08, (this.all - y) / this.subs.length / this.all)); this.draw(); return; }
			if (d.k === 'time') { this.space = Math.min(120, Math.max(0.3, d.space * Math.exp(-dx / 160))); this.keep(); this.draw(); H.view(); return; }
			if (d.k === 'price') { const m = (d.lo + d.hi) / 2, s = ((d.hi - d.lo) / 2) * Math.exp(dy / 160); this.scale = { lo: m - s, hi: m + s }; this.draw(); return; }
			this.right = d.right - dx / this.space; this.keep();
			// Вверх и вниз двигаем, только если масштаб уже свой или мышь явно увели по вертикали
			if (d.free || (e.pointerType === 'mouse' && Math.abs(dy) > 24)) { d.free = true; const s = ((d.hi - d.lo) * dy * (this.invert ? -1 : 1)) / this.h; this.scale = { lo: d.lo + s, hi: d.hi + s }; }
			this.draw(); H.view();
		});
		const end = (e: PointerEvent) => {
			if (!this.d) return;
			const d = this.drag, was = this.touches.delete(e.pointerId), [x, y] = pos(e);
			if (!d) { if (was) H.up(e); return; }
			clearTimeout(d.timer);
			if (this.touches.size) { if (d.k === 'pinch') this.drag = null; return; }
			this.drag = null;
			if (d.k === 'line') { if (d.moved) H.line(d.key!, this.valueAt(Math.max(0, Math.min(this.h, y + d.grab))), true); this.draw(); return; }
			if (d.moved || e.type === 'pointercancel') return;
			// Перекрестие от долгого нажатия остаётся, следующее касание его убирает
			if (d.k === 'cross') { if (!d.timer) { this.cross = null; H.cross(null, 0); this.drawOver(); } return; }
			if (d.k !== 'pan') return;
			const f = flagAt(x, y); if (f) return H.flag(f.key);
			H.tap(e);
		};
		el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
		el.addEventListener('pointerleave', () => { if (!this.drag) { this.cross = null; H.cross(null, 0); H.leave(); this.drawOver(); } });
		el.addEventListener('dblclick', (e) => { const [x, y] = pos(e); if ((e.target as HTMLElement).closest('button')) return; if (x > this.w) { this.scale = null; this.draw(); } else if (y > this.all) this.reset(); });
		el.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!this.d || (e.target as HTMLElement).closest('button, .c-legend')) return; const [x, y] = pos(e); if (x <= this.w && y <= this.h) H.menu(e.clientX, e.clientY, this.valueAt(y), this.timeAt(x)); });
		el.addEventListener('wheel', (e) => {
			if (!this.d) return;
			e.preventDefault();
			const [x] = pos(e);
			if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) this.pan((e.deltaX || e.deltaY) / this.space / 1.5);
			else if (x > this.w) { const m = (this.lo + this.hi) / 2, s = ((this.hi - this.lo) / 2) * Math.exp(e.deltaY / 600); this.scale = { lo: m - s, hi: m + s }; this.draw(); }
			else this.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) / 500), e.ctrlKey || e.metaKey ? Math.min(x, this.w) : this.live() ? this.w : Math.min(x, this.w));
		}, { passive: false });
	}
	busyAt: (y: number) => boolean = () => false;
	held() { return this.drag?.k === 'line'; }
	/** Картинка графика вместе с рисунками и подписью. */
	async shot(caption: string): Promise<Blob> {
		this.flush(); this.dirty = 2; this.flush();
		const cv = document.createElement('canvas'), top = Math.round(34 * (this.base.width / this.el.clientWidth)); cv.width = this.base.width; cv.height = this.base.height + top;
		const c = cv.getContext('2d')!, k = this.base.width / this.el.clientWidth;
		c.fillStyle = this.look.bg; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(this.base, 0, top); c.drawImage(this.over, 0, top);
		c.scale(k, k); c.fillStyle = this.ink.text; c.font = this.font(13, 700); c.textBaseline = 'middle'; c.fillText(caption, GAP * 2, 18);
		return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('shot'))), 'image/png'));
	}
}
