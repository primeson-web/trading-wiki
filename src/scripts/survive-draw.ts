// Рисование на графике игры: пальцем и мышью. Геометрия и правка точек: src/lib/draw.ts.
import { COLORS, DASHES, dirOf, distance, hasText, moveHandle, shape, shift, simplify, TimeAxis, toolOf, TOOLS, type Drawing, type Kind, type Pt, type Shape, type View, type XY } from '../lib/draw';
import { inkOn, light } from '../lib/look';
import type { Bar, Tf } from '../lib/replay';
import type { Chart } from './survive-chart';

/** Что происходит на графике сейчас. */
/** hot: окно, где сейчас палец или мышь. Рисунки общие, поэтому второе окно рисует их же на своём таймфрейме. */
export interface Scene { /** Инструмент этого окна. mine: тот же, с которым сейчас работают. */ pair: string; mine: boolean; chart: Chart; el: HTMLElement; hot: boolean; canvas: HTMLCanvasElement; over: HTMLCanvasElement; bars: Bar[]; from: number; slots: number; tf: Tf; pip: number; /** Ближе ко входу стоп в игре не поставить. */ min: number; bg: string; price(v: number): string; when(t: number): string; exact(bar: Bar, high: boolean): number }
interface Host {
	root: HTMLElement; stage: HTMLElement;
	scene(): Scene;
	/** Рисунки инструмента. Без параметра: того, с которым сейчас работают. */
	list(pair?: string): Drawing[];
	save(list: Drawing[]): void;
	/** Полная перерисовка и только верхний слой. */
	render(): void; repaint(): void;
	toast(text: string): void;
	/** Есть ли под пальцем стоп или цель: они важнее рисунка. */
	busyAt(y: number): boolean;
	goTo(t: number): void;
	pick(): void;
}
const PREF = 'pfx-survive-draw', LOUPE = 124, ZOOM = 2.2;
type Style = Pick<Drawing, 'color' | 'w' | 'dash'>;
interface Pref { magnet: boolean; again: boolean; style: Partial<Record<Kind, Style>> }
type Press = { id: number; at: XY; now: XY; touch: boolean; moved: boolean } & ({ mode: 'place'; aim: boolean; drag: boolean; timer: number } | { mode: 'brush'; pts: XY[] } | { mode: 'handle'; h: number; grab: XY; was: Drawing } | { mode: 'body'; was: Drawing; start: XY });

export function createDraw(host: Host) {
	const { root, stage } = host;
	const $ = <T extends HTMLElement = HTMLElement>(k: string) => root.querySelector(`[data-g=${k}]`) as T;
	const wide = matchMedia('(min-width: 900px) and (min-height: 600px)');
	const loupe = $<HTMLCanvasElement>('loupe'), lc = loupe.getContext('2d')!;
	const pref: Pref = { magnet: true, again: false, style: {} };
	try { Object.assign(pref, JSON.parse(localStorage.getItem(PREF) ?? '{}')); } catch { /* без сохранения */ }
	const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify(pref)); } catch { /* без сохранения */ } };

	let on = false, tool: Kind | null = null, sel: number | null = null, hover: number | null = null;
	/** Начатый рисунок и сколько его точек уже стоит. */
	let sketch: Drawing | null = null, placed = 0;
	let ruler: Drawing | null = null, press: Press | null = null, cursor: XY | null = null, typing = false;
	let undo: string[] = [], redo: string[] = [];
	/** Своя отмена у каждого инструмента. */
	let owner = '';
	const past = new Map<string, [string[], string[]]>();

	// ---------- Экран и данные ----------
	let painting: Scene | null = null;
	const scene = () => painting ?? host.scene();
	const box = () => { const r = scene().el.getBoundingClientRect(); return { x: r.left, y: r.top }; };
	const xy = (e: PointerEvent): XY => { const b = box(); return [e.clientX - b.x, e.clientY - b.y]; };
	const axes = new Map<string, { bars: Bar[]; axis: TimeAxis }>();
	function axis() {
		const s = scene();
		let a = axes.get(s.pair + s.tf);
		if (a?.bars !== s.bars) axes.set(s.pair + s.tf, (a = { bars: s.bars, axis: new TimeAxis(s.bars, s.tf) }));
		return a!.axis;
	}
	function view(): View {
		const s = scene();
		return { w: s.el.clientWidth, h: s.el.clientHeight, axis: axis(), at: (i, v) => s.chart.at(i - s.from, v), price: s.price, when: s.when, pips: (d) => `${(d / s.pip).toLocaleString('ru-RU', { maximumFractionDigits: d / s.pip < 100 ? 1 : 0 })} п.` };
	}
	/** Пиксели обратно в номер свечи и цену. Камера может быть под углом, поэтому приближаемся шагами. */
	function back([x, y]: XY): [number, number] {
		const s = scene(), c = s.chart, dv = s.pip * 20;
		let i = s.slots / 2, v = c.valueAt(y);
		for (let k = 0; k < 6; k++) {
			const p = c.at(i, v), a = c.at(i + 1, v), b = c.at(i, v + dv);
			const ax = a[0] - p[0], ay = a[1] - p[1], bx = (b[0] - p[0]) / dv, by = (b[1] - p[1]) / dv, det = ax * by - bx * ay;
			if (!det) break;
			i += ((x - p[0]) * by - bx * (y - p[1])) / det; v += (ax * (y - p[1]) - ay * (x - p[0])) / det;
		}
		return [i + s.from, v];
	}
	function point(at: XY, touch: boolean, invert = false): Pt {
		const s = scene(), a = axis(), [f, v] = back(at), i = Math.round(f), bar = s.bars[i];
		if (pref.magnet !== invert && bar) {
			const c = (['h', 'l', 'o', 'c'] as const).map((k) => ({ k, d: Math.abs(s.chart.at(i - s.from, bar[k])[1] - at[1]) })).sort((q, w) => q.d - w.d)[0];
			// Вершину запоминаем с точностью до 5-минутки: на младшем графике точка встанет ровно на неё
			if (c.d < (touch ? 24 : 13)) return { t: c.k === 'h' || c.k === 'l' ? s.exact(bar, c.k === 'h') : bar.t, v: bar[c.k] };
		}
		return { t: a.time(i), v };
	}
	const find = (id: number | null) => host.list().find((x) => x.id === id) ?? null;
	const shapeOf = (o: Drawing) => shape(o, view());

	// ---------- История ----------
	function change(next: Drawing[], before = host.list()) { undo.push(JSON.stringify(before)); undo = undo.slice(-100); redo = []; host.save(next.slice(-200)); }
	function step(a: string[], b: string[]) {
		if (sketch) return drop();
		if (!a.length) return;
		b.push(JSON.stringify(host.list()));
		host.save(JSON.parse(a.pop()!));
		if (!find(sel)) sel = null;
		done();
	}
	const edit = (id: number, patch: Partial<Drawing>) => { change(host.list().map((x) => (x.id === id ? { ...x, ...patch } : x))); done(); };
	const swap = (o: Drawing) => host.save(host.list().map((x) => (x.id === o.id ? o : x)));
	const done = () => { hud(); host.render(); };
	const style = (k: Kind): Style => pref.style[k] ?? { color: k === 'fib' || k === 'fibext' ? COLORS[2] : k === 'rect' ? COLORS[1] : COLORS[0], w: k === 'fib' || k === 'fibext' ? 1 : 2, dash: 0 };

	// ---------- Режим ----------
	function drop() { if (press?.mode === 'place') clearTimeout(press.timer); press = null; sketch = null; placed = 0; done(); }
	function take(k: Kind | null) {
		if (k) { host.pick(); on = true; }
		if (press?.mode === 'place') clearTimeout(press.timer);
		tool = tool === k ? null : k; sel = null; hover = null; sketch = null; placed = 0; press = null; ruler = null; cursor = null;
		done();
	}
	function open(v: boolean) { on = v; if (!v) { tool = null; sel = null; sketch = null; placed = 0; ruler = null; press = null; cursor = null; } done(); }
	function select(id: number | null) { sel = id; typing = false; if (id !== null) { on = true; if (find(id)?.hide) edit(id, { hide: false }); } done(); }
	function finish() {
		const o = sketch!, k = o.kind;
		sketch = null; placed = 0; cursor = null;
		if (k === 'measure') { ruler = o; tool = pref.again ? k : null; return done(); }
		const list = host.list(), id = Math.max(0, ...list.map((x) => x.id)) + 1;
		change([...list, { ...o, id }]);
		if (k !== 'brush' && !pref.again) { tool = null; sel = id; }
		navigator.vibrate?.(8);
		done();
		if (k === 'text' && sel === id) { const el = $<HTMLInputElement>('d-text'); el.focus(); el.select(); }
	}

	// ---------- Палец и мышь ----------
	/** Поставить очередную точку начатого рисунка. */
	function put(at: XY, touch: boolean, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) {
		const pt = point(at, touch, e.ctrlKey || e.metaKey), k = tool!;
		if (!sketch) {
			sketch = { id: 0, kind: k, p: [pt], ...style(k) };
			if (k === 'long' || k === 'short') {
				const s = scene(), now = s.bars[s.bars.length - 1].c;
				// Позицию чаще всего размечают от текущей цены
				if (Math.abs(s.chart.at(0, now)[1] - at[1]) < (touch ? 16 : 9)) pt.v = now;
				const d = dirOf(sketch), h = s.el.clientHeight, gap = Math.max(s.min, Math.abs(back([at[0], h * 0.4])[1] - back([at[0], h * 0.5])[1])), a = axis();
				sketch.p.push({ t: a.time(a.slot(pt.t) + Math.max(6, Math.round(s.slots * 0.25))), v: pt.v + d * gap * 2 }); sketch.d = pt.v - d * gap;
			}
			return;
		}
		if (k === 'long' || k === 'short') { sketch = null; return put(at, touch, e); }
		const o = sketch, prev = o.p[placed - 1];
		if (k === 'channel' && placed === 2) { sketch = moveHandle(o, 2, pt, axis(), 0); return; }
		if (prev && k !== 'measure' && k !== 'rect') { // почти горизонтальную линию выравниваем, с Shift всегда
			const y0 = view().at(axis().slot(prev.t), prev.v)[1];
			if (e.shiftKey || Math.abs(y0 - at[1]) < 4) pt.v = prev.v;
		}
		o.p = [...o.p.slice(0, placed), pt];
	}
	const need = () => toolOf(tool!).n;
	/** true: жест наш, график его не трогает. */
	function down(e: PointerEvent, fingers: number): boolean {
		if (fingers > 1) { // второй палец: масштаб. Поставленные точки остаются
			if (press?.mode === 'place') { clearTimeout(press.timer); if (!placed) sketch = null; else sketch!.p = sketch!.p.slice(0, placed); }
			else if (press?.mode === 'brush') sketch = null;
			else if (press?.mode === 'handle' || press?.mode === 'body') { swap(press.was); }
			press = null; hint();
			return false;
		}
		if (e.button > 0) return false;
		const at = xy(e), touch = e.pointerType !== 'mouse', base = { id: e.pointerId, at, now: at, touch, moved: false };
		if (ruler) { ruler = null; if (!tool) host.render(); }
		if (tool) {
			if (tool === 'brush') { press = { ...base, mode: 'brush', pts: [at] }; sketch = { id: 0, kind: 'brush', p: [], ...style('brush') }; return true; }
			const p: Press = { ...base, mode: 'place', aim: placed > 0 || need() === 1, drag: false, timer: 0 };
			// Подержал палец: точка едет за ним с лупой. Сразу повёл: рисуем от начала до конца одним движением
			if (!p.aim && touch) p.timer = window.setTimeout(() => { if (press === p && !p.moved) { p.aim = true; navigator.vibrate?.(8); host.render(); } }, 320);
			press = p; put(at, touch, e); hint(); host.render();
			return true;
		}
		const o = find(sel);
		if (o && !o.hide && !o.lock) {
			const s = shapeOf(o), r = touch ? 24 : 10;
			const h = s.handles.map((q, i) => ({ i, q, d: Math.hypot(q[0] - at[0], q[1] - at[1]) })).filter((x) => x.d < r).sort((a, b) => a.d - b.d)[0];
			if (h) { press = { ...base, mode: 'handle', h: h.i, grab: [h.q[0] - at[0], h.q[1] - at[1]], was: o }; navigator.vibrate?.(8); return true; }
			if (host.busyAt(at[1])) return false;
			if (distance(s, at, touch ? 16 : 7) < (touch ? 16 : 7)) { press = { ...base, mode: 'body', was: o, start: back(at) }; return true; }
		}
		if (!touch && !host.busyAt(at[1])) { // мышью можно тянуть сразу
			const u = under(at, 7);
			if (u && !u.lock) { sel = u.id; hud(); press = { ...base, mode: 'body', was: u, start: back(at) }; host.render(); return true; }
		}
		return false;
	}
	function under(at: XY, tol: number) {
		const l = host.list(scene().pair).filter((x) => !x.hide).map((o, i) => ({ o, i, d: distance(shapeOf(o), at, tol) })).filter((x) => x.d < tol);
		return l.sort((a, b) => a.d - b.d || b.i - a.i)[0]?.o ?? null;
	}
	function move(e: PointerEvent): boolean {
		const at = xy(e);
		if (!press) {
			if (e.pointerType !== 'mouse' || e.buttons) return false;
			if (tool) { cursor = at; if (sketch && placed && tool !== 'brush') put(at, false, e); host.repaint(); return true; }
			const u = under(at, 7)?.id ?? null, o = find(sel), h = o && !o.lock && !o.hide ? shapeOf(o).handles.some((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) < 10) : false;
			scene().el.style.cursor = h ? 'move' : u !== null ? 'pointer' : '';
			if (u !== hover) { hover = u; host.repaint(); }
			return false;
		}
		if (e.pointerId !== press.id) return true;
		press.now = at;
		const far = Math.hypot(at[0] - press.at[0], at[1] - press.at[1]);
		if (!press.moved && far < (press.touch ? 7 : 3)) return true;
		const first = !press.moved;
		press.moved = true;
		if (press.mode === 'place') {
			if (!press.aim) { clearTimeout(press.timer); press.aim = true; press.drag = true; placed = 1; }
			put(at, press.touch, e);
		} else if (press.mode === 'brush') {
			const l = press.pts[press.pts.length - 1];
			if (Math.hypot(at[0] - l[0], at[1] - l[1]) > 2) press.pts.push(at);
			sketch!.p = press.pts.map(free);
		} else {
			if (first) change(host.list());
			if (press.mode === 'handle') swap(moveHandle(press.was, press.h, point([at[0] + press.grab[0], at[1] + press.grab[1]], press.touch, e.ctrlKey || e.metaKey), axis(), scene().pip * 2));
			else { const [i, v] = back(at); swap(shift(press.was, press.was.kind === 'brush' ? i - press.start[0] : Math.round(i - press.start[0]), v - press.start[1], axis())); }
		}
		host.render();
		return true;
	}
	const free = (q: XY): Pt => { const [i, v] = back(q); return { t: axis().time(i, true), v }; };
	function up(e: PointerEvent): boolean {
		if (!press || e.pointerId !== press.id) return false;
		const p = press;
		press = null;
		if (p.mode === 'place') {
			clearTimeout(p.timer);
			if (e.type === 'pointercancel') { if (!placed || p.drag) { sketch = null; placed = 0; } done(); return true; }
			if (p.drag && Math.hypot(p.now[0] - p.at[0], p.now[1] - p.at[1]) < 14) { sketch!.p = sketch!.p.slice(0, 1); placed = 1; }
			else placed++;
			// две точки в одном месте: ждём вторую ещё раз
			if (placed === 2 && sketch!.p.length > 1 && sketch!.kind !== 'channel' && sketch!.p[0].t === sketch!.p[1].t && sketch!.p[0].v === sketch!.p[1].v) { sketch!.p.pop(); placed = 1; }
			if (placed >= need()) finish(); else { hint(); host.render(); }
		} else if (p.mode === 'brush') {
			if (p.pts.length > 2) { sketch!.p = simplify(p.pts, 1.2).map((i) => free(p.pts[i])); finish(); } else { sketch = null; host.render(); }
		} else { host.save(host.list()); done(); }
		return true;
	}
	/** Короткое нажатие по графику без инструмента: выбрать рисунок или снять выбор. */
	function tap(e: PointerEvent) {
		if (tool) return;
		const u = under(xy(e), e.pointerType === 'mouse' ? 7 : 18);
		if (u?.id !== sel || !u) { if (u || sel !== null) select(u?.id ?? null); }
	}
	function leave() { if (!press && (cursor || hover !== null)) { cursor = null; hover = null; host.repaint(); } }

	// ---------- Рисуем ----------
	function paintShape(c: CanvasRenderingContext2D, o: Drawing, s: Shape, glow: boolean) {
		// Белым по белому не видно: на светлом фоне основной цвет становится тёмным
		const bg = scene().bg, main = light(bg) > 0.5 && o.color === COLORS[0] ? '#1d2733' : o.color, tint = (x?: string) => (!x || x === o.color ? main : x);
		c.save();
		c.lineJoin = c.lineCap = 'round';
		for (const m of s.prims) {
			if (m.k === 'poly') { c.globalAlpha = m.alpha; c.fillStyle = tint(m.color); trace(c, m.pts); c.closePath(); c.fill(); continue; }
			if (m.k === 'text') {
				c.globalAlpha = 1; c.font = `600 ${m.size}px 'Manrope Variable', system-ui, sans-serif`; c.textBaseline = 'middle';
				const w = c.measureText(m.s).width, x = m.align === 'left' ? m.x : m.align === 'right' ? m.x - w - 5 : m.x - w / 2, y = m.align === 'center' && !m.bg ? m.y - 10 : m.y;
				if (m.bg) { c.fillStyle = tint(m.bg); c.beginPath(); c.roundRect(x - 5, y - m.size * 0.75, w + 10, m.size * 1.5, 4); c.fill(); } else { c.strokeStyle = `${bg}cc`; c.lineWidth = 3; c.setLineDash([]); c.strokeText(m.s, x, y); }
				c.fillStyle = m.color ?? (m.bg ? inkOn(tint(m.bg)) : main); c.fillText(m.s, x, y);
				continue;
			}
			const w = m.w ?? o.w;
			c.strokeStyle = main;
			if (glow) { c.globalAlpha = 0.28; c.lineWidth = w + 7; c.setLineDash([]); trace(c, m.pts); c.stroke(); }
			c.globalAlpha = m.alpha ?? 1; c.lineWidth = w; c.setLineDash(DASHES[m.dash ?? o.dash].map((x) => x * (0.7 + w * 0.15)));
			trace(c, m.pts); c.stroke();
		}
		c.restore();
	}
	const trace = (c: CanvasRenderingContext2D, pts: XY[]) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); };
	/** Пока палец на экране, подсказка не закрывает график. */
	const pressing = () => stage.classList.toggle('pressing', !!press);
	const busy = (pair?: string) => !!host.list(pair).length || !!sketch || !!ruler || !!cursor;
	function paint(c: CanvasRenderingContext2D, s: Scene) { painting = s; try { paintAll(c, s.hot); } finally { painting = null; } }
	function paintAll(c: CanvasRenderingContext2D, hot: boolean) {
		pressing();
		const V = view(), { pair, mine } = scene();
		for (const o of host.list(pair)) if (!o.hide) paintShape(c, o, shape(o, V), (hot && o.id === hover) || (mine && o.id === sel && (o.lock || o.kind === 'brush' || o.kind === 'text')));
		if (mine && ruler) paintShape(c, ruler, shape(ruler, V), false);
		if (mine && sketch && sketch.p.length >= (sketch.kind === 'fibext' || sketch.kind === 'brush' ? 1 : Math.min(2, toolOf(sketch.kind).n))) paintShape(c, sketch, shape(sketch, V), false);
		const o = mine ? find(sel) : null, dots: XY[] = !mine ? [] : o && !o.hide && !o.lock ? shape(o, V).handles : sketch && sketch.kind !== 'brush' ? sketch.p.map((p) => V.at(V.axis.slot(p.t), p.v)) : [];
		for (const [x, y] of dots) { c.beginPath(); c.arc(x, y, press ? 4 : 6, 0, 7); c.fillStyle = '#05070b'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#7fe9ff'; c.stroke(); }
		if (!hot) return;
		// Прицел: куда встанет точка
		const aim = press && press.mode !== 'body' && press.mode !== 'brush' ? press.now : cursor;
		if (aim && tool !== 'brush') {
			const last = sketch?.p[sketch.p.length - 1], q = press?.mode === 'handle' ? ([aim[0] + press.grab[0], aim[1] + press.grab[1]] as XY) : aim;
			const pt = press?.mode === 'place' && last && need() > 1 ? last : point(q, !!press?.touch), [x, y] = V.at(V.axis.slot(pt.t), pt.v);
			c.save(); c.strokeStyle = light(scene().bg) > 0.5 ? '#0b6f8a' : '#7fe9ff'; c.globalAlpha = 0.55; c.lineWidth = 1; c.setLineDash([3, 4]);
			trace(c, [[x, 0], [x, V.h]]); c.stroke(); trace(c, [[0, y], [V.w, y]]); c.stroke(); c.restore();
			c.font = "600 11px 'Manrope Variable', system-ui, sans-serif"; c.textBaseline = 'middle';
			const s = V.price(pt.v), w = c.measureText(s).width;
			c.fillStyle = '#7fe9ff'; c.beginPath(); c.roundRect(V.w - w - 16, y - 9, w + 12, 18, 4); c.fill(); c.fillStyle = '#05070b'; c.fillText(s, V.w - w - 10, y);
		}
		magnify();
	}
	/** Лупа над пальцем: палец закрывает место, куда ставится точка. */
	function magnify() {
		const show = !!press?.touch && ((press.mode === 'place' && (press.aim || press.moved)) || (press.mode === 'handle' && press.moved));
		loupe.hidden = !show;
		if (!show || !press) return;
		const g = press.mode === 'handle' ? press.grab : [0, 0], x = press.now[0] + g[0], y = press.now[1] + g[1], { el, over } = scene(), W = el.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2);
		if (loupe.width !== LOUPE * dpr) loupe.width = loupe.height = LOUPE * dpr;
		const up = press.now[1] > LOUPE + 56, left = up ? Math.min(W - LOUPE - 6, Math.max(6, press.now[0] - LOUPE / 2)) : press.now[0] > W / 2 ? press.now[0] - LOUPE - 50 : press.now[0] + 50;
		loupe.style.transform = `translate(${el.offsetLeft + Math.min(W - LOUPE - 6, Math.max(6, left))}px, ${el.offsetTop + (up ? press.now[1] - LOUPE - 48 : 8)}px)`;
		lc.setTransform(dpr, 0, 0, dpr, 0, 0);
		lc.fillStyle = scene().bg; lc.fillRect(0, 0, LOUPE, LOUPE);
		for (const src of [scene().canvas, over]) {
			const k = src.width / (src.clientWidth || 1), s = LOUPE / ZOOM;
			lc.drawImage(src, (x - s / 2) * k, (y - s / 2) * k, s * k, s * k, 0, 0, LOUPE, LOUPE);
		}
	}

	// ---------- Панель ----------
	function hint() {
		const el = $('d-hint'), n = tool && tool !== 'brush' ? need() : 0;
		el.hidden = !tool;
		if (!tool) return;
		const name = toolOf(tool).name;
		$('d-hint-t').textContent = tool === 'brush' ? 'Кисть: рисуй пальцем' : n === 1 ? `${name}: нажми на место` : placed === 0 ? `${name}: проведи от начала до конца или нажми первую точку` : placed === 2 ? (tool === 'channel' ? 'Канал: нажми, где вторая граница' : `${name}: нажми третью точку`) : `${name}: нажми вторую точку`;
	}
	function hud() {
		const o = find(sel), l = host.list();
		root.dataset.draw = on ? '1' : '';
		root.dataset.sel = o ? '1' : '';
		stage.classList.toggle('drawing', !!tool);
		$('d-count').textContent = l.length ? String(l.length) : '';
		$<HTMLButtonElement>('d-undo').disabled = !undo.length && !sketch; $<HTMLButtonElement>('d-redo').disabled = !redo.length;
		$('d-magnet').setAttribute('aria-pressed', String(pref.magnet)); $('d-again').setAttribute('aria-pressed', String(pref.again));
		root.querySelectorAll<HTMLElement>('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
		hint();
		if (!o) return;
		$('d-name').textContent = toolOf(o.kind).name;
		root.querySelectorAll<HTMLElement>('[data-color]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === o.color)));
		const pos = o.kind === 'long' || o.kind === 'short', $b = (k: string) => $<HTMLButtonElement>(k);
		$('d-colors').hidden = pos; $('d-width').hidden = $('d-dash').hidden = pos; $('d-dash').hidden ||= o.kind === 'text';
		$('d-width').style.setProperty('--w', `${o.w}px`); $('d-width').setAttribute('aria-label', `Толщина ${o.w} из 4`);
		$('d-dash').dataset.dash = String(o.dash);
		$('d-lock').setAttribute('aria-pressed', String(!!o.lock));
		$b('d-more').hidden = o.kind !== 'fib'; $('d-more').setAttribute('aria-pressed', String(!!o.more));
		$b('d-enter').hidden = !pos;
		const t = $<HTMLInputElement>('d-text');
		t.hidden = !hasText(o.kind);
		if (document.activeElement !== t) t.value = o.text ?? '';
	}
	function objects() {
		const s = scene(), l = host.list();
		$('objs').replaceChildren(...[...l].reverse().map((o) => {
			const li = document.createElement('li'), b = (act: string, text: string, label: string, pressed?: boolean) => { const x = Object.assign(document.createElement('button'), { type: 'button', textContent: text }); x.dataset.obj = act; x.dataset.id = String(o.id); x.setAttribute('aria-label', label); if (pressed !== undefined) x.setAttribute('aria-pressed', String(pressed)); return x; };
			const main = b('go', `${toolOf(o.kind).name}${o.text ? `: ${o.text}` : ''}`, `Показать: ${toolOf(o.kind).name}`);
			main.append(Object.assign(document.createElement('small'), { textContent: s.price(o.p[0].v) })); main.style.setProperty('--c', o.color);
			li.append(main, b('hide', o.hide ? 'Показать' : 'Скрыть', o.hide ? 'Показать' : 'Скрыть', !!o.hide), b('lock', o.lock ? 'Открепить' : 'Закрепить', o.lock ? 'Открепить' : 'Закрепить', !!o.lock), b('del', '✕', 'Удалить'));
			return li;
		}));
		$('objs-none').hidden = !!l.length; $('objs-all').hidden = !l.length;
		$('d-hideall').textContent = l.some((x) => !x.hide) ? 'Скрыть все' : 'Показать все';
		$('d-lockall').textContent = l.some((x) => !x.lock) ? 'Закрепить все' : 'Открепить все';
	}
	const remove = (id: number) => { change(host.list().filter((x) => x.id !== id)); if (sel === id) sel = null; done(); };
	const restyle = (patch: Partial<Style>) => { const o = find(sel); if (!o) return; pref.style[o.kind] = { color: o.color, w: o.w, dash: o.dash, ...patch }; savePref(); edit(o.id, patch); };
	const all = (patch: Partial<Drawing>) => { change(host.list().map((x) => ({ ...x, ...patch }))); done(); objects(); };
	function copy() {
		const o = find(sel);
		if (!o) return;
		const id = Math.max(...host.list().map((x) => x.id)) + 1, dv = Math.abs(back([0, 100])[1] - back([0, 122])[1]);
		change([...host.list(), { ...shift(o, o.kind === 'hline' ? 0 : 2, -dv, axis()), id, lock: false }]); sel = id; done();
	}
	const acts: Record<string, () => void> = {
		draw: () => open(!on), 'd-undo': () => step(undo, redo), 'd-redo': () => step(redo, undo), 'd-cancel': () => take(null), 'd-done': () => open(false), 'd-back': () => select(null),
		'd-magnet': () => { pref.magnet = !pref.magnet; savePref(); hud(); host.toast(pref.magnet ? 'Точки прилипают к ценам свечи' : 'Точки ставятся свободно'); },
		'd-again': () => { pref.again = !pref.again; savePref(); hud(); host.toast(pref.again ? 'Инструмент остаётся в руке: рисуй несколько подряд' : 'После рисунка инструмент убирается'); },
		'd-width': () => { const o = find(sel); if (o) restyle({ w: (o.w % 4) + 1 }); }, 'd-dash': () => { const o = find(sel); if (o) restyle({ dash: (o.dash + 1) % 3 }); },
		'd-lock': () => { const o = find(sel); if (o) edit(o.id, { lock: !o.lock }); }, 'd-more': () => { const o = find(sel); if (o) edit(o.id, { more: !o.more }); },
		'd-hide': () => { const o = find(sel); if (o) { sel = null; edit(o.id, { hide: true }); host.toast('Рисунок скрыт. Вернуть можно в списке'); } },
		'd-copy': copy, 'd-del': () => { if (sel !== null) remove(sel); },
		'd-list': () => { objects(); $<HTMLDialogElement>('list').showModal(); }, 'd-list-shut': () => $<HTMLDialogElement>('list').close(),
		'd-hideall': () => all({ hide: host.list().some((x) => !x.hide) }), 'd-lockall': () => all({ lock: host.list().some((x) => !x.lock) }),
		'd-wipe': () => { change([]); sel = null; done(); $<HTMLDialogElement>('list').close(); host.toast('Рисунки удалены. Вернуть их можно стрелкой назад'); },
	};
	/** true: кнопка наша. */
	function click(b: HTMLButtonElement) {
		const d = b.dataset;
		if (d.tool) take(d.tool as Kind);
		else if (d.color) restyle({ color: d.color });
		else if (d.obj) {
			const id = +d.id!, o = find(id);
			if (!o) return true;
			if (d.obj === 'go') { $<HTMLDialogElement>('list').close(); tool = null; select(id); if (o.kind !== 'hline') host.goTo(o.p[0].t); return true; }
			if (d.obj === 'del') remove(id); else edit(id, d.obj === 'hide' ? { hide: !o.hide } : { lock: !o.lock });
			objects();
		} else if (d.act && acts[d.act]) acts[d.act]();
		else return false;
		return true;
	}
	const input = $<HTMLInputElement>('d-text');
	input.addEventListener('input', () => {
		const o = find(sel);
		if (!o) return;
		if (!typing) { change(host.list()); typing = true; }
		swap({ ...o, text: input.value }); host.render();
	});
	input.addEventListener('blur', () => { typing = false; hud(); });
	input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') input.blur(); e.stopPropagation(); });
	const QUICK: Record<string, Kind> = { KeyT: 'trend', KeyH: 'hline', KeyV: 'vline', KeyF: 'fib', KeyR: 'rect', KeyB: 'brush', KeyM: 'measure' };
	function key(e: KeyboardEvent) {
		const mod = e.ctrlKey || e.metaKey;
		if (mod && e.code === 'KeyZ') acts[e.shiftKey ? 'd-redo' : 'd-undo']();
		else if (mod && e.code === 'KeyY') acts['d-redo']();
		else if (mod && e.code === 'KeyD' && sel !== null) copy();
		else if (e.altKey && !mod && QUICK[e.code]) take(QUICK[e.code]);
		else if (!mod && (e.key === 'Delete' || e.key === 'Backspace') && sel !== null) { if (!find(sel)?.lock) remove(sel); }
		else if (e.key === 'Escape' && (sketch || tool)) { if (sketch) drop(); else take(null); }
		else if (e.key === 'Escape' && sel !== null) select(null);
		else return false;
		e.preventDefault();
		return true;
	}
	return {
		down, move, up, tap, leave, paint, busy, click, key, hud,
		/** Масштаб цены не должен прыгать под пальцем. */
		held: () => !!press, flat: () => on || busy() || (wide.matches && root.dataset.phase === 'play'),
		/** Инструмент в руке: камера стоит прямо. */
		aiming: () => !!tool,
		close: () => { if (on || tool || sel !== null) open(false); },
		/** Переключили инструмент: начатое бросаем, отмена у каждого своя. */
		use(pair: string) {
			if (pair === owner) return;
			past.set(owner, [undo, redo]); [undo, redo] = past.get(pair) ?? [[], []]; owner = pair;
			sel = null; sketch = null; placed = 0; ruler = null; press = null; cursor = null; hover = null; hud();
		},
		reset: () => { past.clear(); undo = []; redo = []; tool = null; sel = null; sketch = null; placed = 0; ruler = null; press = null; cursor = null; on = false; hud(); },
		selected: () => find(sel),
		/** Разметка стала заявкой: те же линии рисовать дважды незачем. */
		conceal: (id: number) => edit(id, { hide: true }),
	};
}
