// Экран и ход игры «Выживи 30 сделок». Счёт: src/lib/survive.ts, лента рынка и таймфреймы: src/lib/replay.ts.
import fedUri from '../data/h10.bin?url&inline';
import fedMeta from '../data/h10.json';
import m5Meta from '../data/m5.json';
import newsData from '../data/news.json';
import { Feed, exitOn, exitOnFill, fedDaily, firstFill, keyOf, kindAt, leftOf, resultR, startOf, takeOn, toDate, DAY, TFS, type Bar, type Candle, type News, type Order, type PairMeta, type Position, type Tf } from '../lib/replay';
import { byId, INSTRUMENTS } from '../lib/instruments';
import { account as sums, banked, floating, limitAt, lots, moneyOf, notional, riskNow, swapOf, LEVERAGE, STOP_OUT, type Open } from '../lib/account';
import { dayFloor, isDead, isPassed, summarize, DAILY, MODES, RISKS, START, TOTAL, type Mode, type Trade } from '../lib/survive';
import { review, TAGS, type Review } from '../lib/review';
import { bollinger, ema, prevDay, INDICATORS, type IndicatorId } from '../lib/indicators';
import { restore, type Drawing } from '../lib/draw';
import { fixLook, light, NEON, samePaint, THEMES, type ColorKey, type Look } from '../lib/look';
import { createDraw, type Scene } from './survive-draw';
import { createOver, type Layer } from './survive-over';
import { create2d, create3d, type Chart, type Level } from './survive-chart';
import { drawCard, signed } from './survive-card';
import { reducedMotion } from './quality';
import { ding, soundOn, toggleSound } from './survive-sound';

const binUrls = import.meta.glob<string>('../data/m5/*.bin', { query: '?url', import: 'default', eager: true });

interface Save { v: 2; seed: number; pair: string; mode: Mode; segment: number;
	/** Часы партии: 5-минутка, общая для всех инструментов. starts: с какой начался каждый отрезок. */
	t: number; starts: number[];
	/** pair: главный инструмент, он в ссылке. pairs: всё, что подключено. on: что показано в окнах, у второго пусто: то же, что в первом. */
	pairs: string[]; on: [string, string | null];
	trades: Trade[]; book: Open[]; risk: number; rr: number; tf: Tf; spans: [number, number][];
	/** День «Графика дня», ГГГГ-ММ-ДД. */
	daily?: string;
	/** Счёт на начало торгового дня: от него считается дневной лимит. */
	day0?: { k: number; eq: number };
	/** Какой лимит нарушен. */
	out?: 'day' | 'max';
	/** Результат друга из ссылки. */
	rival?: Rival;
	draws: Record<string, Drawing[]>;
	/** Отложенные ордера. На одном инструменте сработал один, остальные на нём снимаются. */
	orders: Ticket[];
	/** Из партий, где инструмент был один. */
	now?: number; pos?: Position | null; draw?: Drawing[];
	logged?: boolean }
type Ticket = Order & { pair: string };
interface Rival { n: number; final: number }
/** Короткая запись о прошлой партии. r: результаты сделок, их читает проверка готовности. */
interface Log { d: string; pair: string; mode: Mode; daily?: boolean; final: number; clean: number; r: number[] }
const KEY = 'pfx-survive', DAILY_KEY = 'pfx-survive-day', LOG = 'pfx-survive-log', IND = 'pfx-survive-ind', VIEW = 'pfx-survive-view', LOOK = 'pfx-survive-look', TWO = 'pfx-survive-two';
/** Больше ордеров на одном инструменте не поставить. */
const MAX_ORDERS = 4;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayNo = (d: string) => Math.round(Date.parse(d) / 86400000);
/** У всех в этот день один и тот же рынок. */
const dailyOf = (d: string) => { const m = INSTRUMENTS.filter((x) => x.main), n = dayNo(d); return { seed: 700000000 + n * 7919, pair: m[n % m.length].id }; };
function read<T>(key: string, or: T): T { try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? or; } catch { return or; } }
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* приватный режим: играем без сохранения */ } }
const nf = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
const money = (n: number) => `${nf(Math.round(n))}\u00a0$`;
const minus = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${nf(Math.abs(n), d)}`;
const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
const utc = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('ru-RU', { ...o, timeZone: 'UTC' }); return (t: number) => f.format(toDate(t)); };
const hm = utc({ hour: '2-digit', minute: '2-digit' }), wd = utc({ weekday: 'short' }), full = utc({ day: 'numeric', month: 'long', year: 'numeric' });
const nameOf = (p: string) => byId(p)?.name ?? p;
const NEWS = newsData as News[];

/** Окно графика. Их одно или два, у каждого свой таймфрейм и, если нужно, свой инструмент. */
interface Pane {
	k: 0 | 1; el: HTMLElement; c2: Chart; c3: Chart | null; chart: Chart; tfEl: HTMLElement;
	over2d: ReturnType<typeof createOver>; over: HTMLCanvasElement; tags: HTMLElement; axis: HTMLElement; dots: HTMLElement;
	slots: number; off: number; bars: Bar[]; from: number; levels: Level[]; marks: { i: number; list: News[] }[]; layer: Layer; pad: [number, number];
	/** Масштаб цены, если игрок сдвинул график сам. null: подбирается по свечам. */
	scale: { lo: number; hi: number } | null;
	drag: Drag | null; touches: Map<number, PointerEvent>;
}
type Line = 'entry' | 'stop' | 'target' | 'order' | 'take';
/** grab: на сколько палец промахнулся мимо линии. edge: палец у края, масштаб пора раздвинуть. */
interface Drag { x: number; y: number; off: number; line: Line | null; id?: number; slots: number; gap: number; grab: number; edge: boolean; moved: boolean; range: { lo: number; hi: number }; perPx: number; axis: boolean; spin: boolean; turn: number; tilt: number }
/** at: цена отложенного ордера, null: вход по рынку. id: правим уже поставленный ордер. */
interface Draft { pair: string; dir: 1 | -1; stop: number; target: number; at: number | null; id?: number }

function decode(uri: string) {
	const s = atob(uri.slice(uri.indexOf(',') + 1));
	return Uint8Array.from(s, (c) => c.charCodeAt(0)).buffer;
}

export function initSurvive(root: HTMLElement) {
	const $ = <T extends HTMLElement = HTMLElement>(k: string) => root.querySelector(`[data-g=${k}]`) as T;
	const stage = root.querySelector<HTMLElement>('.g-stage')!;
	const mk = (k: 0 | 1): Pane => {
		const el = root.querySelectorAll<HTMLElement>('.g-pane')[k], q = <T extends HTMLElement = HTMLElement>(c: string) => el.querySelector(c) as T;
		const c2 = create2d(q<HTMLCanvasElement>('.c2')), over = q<HTMLCanvasElement>('.over');
		return { k, el, c2, c3: k ? null : create3d(q<HTMLCanvasElement>('.c3')), chart: c2, tfEl: q('.g-tf'), over, over2d: createOver(over), tags: q('.g-tags'), axis: q('.g-axis'), dots: q('.g-dots'), slots: innerWidth < 700 ? 60 : 100, off: 0, bars: [], from: 0, levels: [], marks: [], layer: { strokes: [], marks: [] }, pad: [70, 44], scale: null, drag: null, touches: new Map() };
	};
	/** act: окно, которым управляют кнопки таймфрейма и «Следующая свеча». hot: окно под пальцем или мышью. */
	const A = mk(0), B = mk(1);
	let act = A, hot = A;
	const two = { on: false, tf: 'M15' as Tf, ...read<{ on?: boolean; tf?: Tf }>(TWO, {}) };
	if (!TFS.some((x) => x.id === two.tf)) two.tf = 'M15';
	const has3d = !!A.c3;
	let flat = !has3d;
	try { flat ||= localStorage.getItem(VIEW) === '2d'; } catch { /* без сохранения */ }
	const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? location.href;
	const q = new URLSearchParams(location.search);
	const invited = /^\d{1,9}$/.test(q.get('s') ?? '') ? {
		seed: +q.get('s')!, pair: m5Meta.some((m) => m.pair === q.get('p')) ? q.get('p')! : 'EURUSD', mode: (q.get('m') === 'prop' ? 'prop' : 'own') as Mode,
		rival: ((x) => (x && +x[1] >= 1 && +x[1] <= TOTAL ? { n: +x[1], final: +x[2] } : undefined))(/^(\d{1,2})\.(\d{1,7})$/.exec(q.get('r') ?? '')),
	} : null;

	const feeds = new Map<string, Promise<Feed>>();
	const getFeed = (pair: string) => {
		let f = feeds.get(pair);
		if (!f) {
			f = (async () => {
				const r = await fetch(binUrls[`../data/m5/${pair}.bin`]);
				if (!r.ok) throw new Error(`${pair}: ${r.status}`);
				const fed = decode(fedUri);
				return new Feed(m5Meta.find((m) => m.pair === pair) as PairMeta, await r.arrayBuffer(), (before) => fedDaily(fed, fedMeta, byId(pair)!.id, before));
			})();
			f.catch(() => feeds.delete(pair));
			feeds.set(pair, f);
		}
		return f;
	};

	let g: Save | null = null;
	/** Загруженные котировки. feed: инструмент окна, с которым сейчас работают. */
	const F = new Map<string, Feed>();
	let feed: Feed;
	/** Сколько процентов остатка закроет кнопка. */
	let pct = 100;
	let phase: 'intro' | 'play' | 'end' = 'intro';
	let draft: Draft | null = null;
	let playing = false, busy = false, speed = 1, runId = 0;
	let news: News[] = [];
	let card: Promise<Blob> | null = null;
	let toastTimer = 0;
	let rev: Review | null = null, shown = -1;
	const ind = new Set<IndicatorId>(read<IndicatorId[]>(IND, []).filter((x) => INDICATORS.some((q) => q.id === x)));
	let look: Look = fixLook(read<unknown>(LOOK, null));
	/** Перекрестие мыши из соседнего окна. */
	let cross: { p: Pane; t: number; v: number } | null = null;
	const panes = () => (two.on && phase === 'play' ? [A, B] : [A]);
	const tfOf = (p: Pane) => (p === A ? g!.tf : two.tf);
	const each = (f: (p: Pane) => void) => [A, B].forEach(f);

	const pairOf = (p: Pane) => (p === B && g!.on[1]) || g!.on[0];
	const feedOf = (p: Pane) => F.get(pairOf(p))!;
	const T = () => g!.t;
	const nowOf = (f: Feed) => Math.max(0, f.at(T()));
	const price = (f = feed) => f.bar(nowOf(f)).c;
	const digits = (f = feed) => Math.round(Math.log10(f.meta.scale));
	const quote = (pair: string) => { const f = F.get(pair)!; return { price: price(f), spread: f.spread }; };
	/** Открытая сделка на инструменте. Она там одна. */
	const posOn = (pair: string) => g!.book.find((p) => p.pair === pair) ?? null;
	const mine = () => posOn(pairOf(act));
	const ordersOn = (pair: string) => g!.orders.filter((o) => o.pair === pair);
	/** Котировок нет больше получаса: биржа закрыта. */
	const shut = (pair: string) => { const f = F.get(pair)!; return T() - f.bar(nowOf(f)).t > 6; };
	/** Имя инструмента перед сообщением, когда их несколько. */
	const tag = (pair: string) => (g!.pairs.length > 1 ? `${nameOf(pair)}. ` : '');
	/** Закрытые сделки. */
	const eq = () => g!.trades.at(-1)?.eq ?? START;
	/** Баланс, средства, маржа. */
	const acc = () => sums(eq(), g!.book, quote);
	const bal = () => eq() + g!.book.reduce((a, p) => a + banked(p), 0);
	/** Места в партии: закрытые сделки вместе с открытыми. */
	const used = () => g!.trades.length + g!.book.length;
	const pips = (d: number) => d / feed.pip;
	const store = () => write(g!.daily ? DAILY_KEY : KEY, g);
	const total = () => (g!.daily ? DAILY : TOTAL);
	function load(key = KEY): Save | null {
		try {
			const s = JSON.parse(localStorage.getItem(key) ?? 'null') as Save | null;
			return s?.v === 2 && s.mode in MODES && m5Meta.some((m) => m.pair === s.pair && (Number.isFinite(s.t) ? s.pairs.every((k) => m5Meta.some((x) => x.pair === k)) && s.pairs.includes(s.on[0]) && Array.isArray(s.book) : s.now! >= 0 && s.now! < m.n)) && TFS.some((x) => x.id === s.tf) && s.trades.length <= TOTAL && s.trades.every((t) => Number.isFinite(t.eq)) ? { ...s, draw: undefined, draws: Object.fromEntries(Object.entries(s.draws ?? { [s.pair]: s.draw ?? [] }).map(([k, l]) => [k, restore(l)])), orders: (Array.isArray(s.orders) ? s.orders : []).map((o) => ({ ...o, pair: o.pair ?? s.pair })).filter((o) => [o.at, o.stop, o.target, o.risk].every(Number.isFinite)) } : null;
		} catch { return null; }
	}
	function setPhase(p: typeof phase) { phase = p; root.dataset.phase = p; }
	function toast(text: string, kind = '') {
		const el = $('toast');
		el.textContent = text; el.dataset.kind = kind; el.classList.add('on');
		clearTimeout(toastTimer);
		toastTimer = window.setTimeout(() => el.classList.remove('on'), 3600);
	}

	/** Подсказка, которую достаточно показать один раз. */
	const told = new Set<string>();
	const hint = (text: string) => { if (!told.has(text)) toast(text); told.add(text); };

	// ---------- График ----------
	const sceneOf = (p: Pane, feed = feedOf(p)): Scene => ({
		pair: pairOf(p), mine: pairOf(p) === pairOf(act), chart: p.chart, el: p.el, hot: p === hot, canvas: p.el.querySelector<HTMLCanvasElement>(p.chart === p.c2 ? '.c2' : '.c3')!, over: p.over, bars: p.bars, from: p.from, slots: p.slots, tf: tfOf(p), pip: feed.pip, min: minDist(feed) * 1.2, bg: look.bg, price: (v) => v.toFixed(digits(feed)),
		when: (t) => (t <= T() ? ago(t, tfOf(p)) : t - T() < DAY * 5 ? `${wd(t)} ${hm(t)}` : `через ${Math.round((t - T()) / DAY)} дн.`),
		exact(b, high) {
			// 5-минутка, на которой внутри свечи была вершина. Только из уже прошедших
			const tf = tfOf(p), k = keyOf(tf, b.t);
			let i = feed.find(b.t);
			if (feed.bar(i)?.t !== b.t) return b.t;
			for (; i <= nowOf(feed) && keyOf(tf, feed.bar(i).t) === k; i++) if (high ? feed.bar(i).h >= b.h : feed.bar(i).l <= b.l) return feed.bar(i).t;
			return b.t;
		},
	});
	/** Верхний слой: индикаторы, сделки, рисунки и перекрестие. */
	function top(p: Pane) {
		const live = phase === 'play' && g && p.bars.length, x = cross && cross.p !== p && live && two.on && pairOf(A) === pairOf(B) ? cross : null;
		p.over2d(p.chart, p.layer, live && (D.busy(pairOf(p)) || x) ? (c) => {
			if (D.busy(pairOf(p))) D.paint(c, sceneOf(p));
			if (!x) return;
			const [cx, cy] = p.chart.at(slotOf(p, p.bars, x.t, tfOf(p)), x.v);
			c.save(); c.strokeStyle = light(look.bg) > 0.5 ? '#0b6f8a' : '#7fe9ff'; c.globalAlpha = 0.45; c.lineWidth = 1; c.setLineDash([3, 4]);
			c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, p.el.clientHeight); c.moveTo(0, cy); c.lineTo(p.el.clientWidth, cy); c.stroke(); c.restore();
		} : undefined);
	}
	const repaint = () => { for (const p of panes()) if (reducedMotion() || p.chart === p.c2) top(p); };
	function onFrame({ k, el, tags, axis, dots, levels, marks, chart }: Pane) {
		const h = el.clientHeight, els = tags.children;
		const ys = levels.map((l) => Math.min(h - 34, Math.max(12, chart.yOf(l.v))));
		const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
		for (let i = 1; i < order.length; i++) ys[order[i]] = Math.max(ys[order[i]], ys[order[i - 1]] + 19);
		levels.forEach((_, i) => { const t = els[i] as HTMLElement | undefined; if (t) t.style.transform = `translateY(${ys[i].toFixed(1)}px) translateY(-50%)`; });
		for (const el of axis.children as unknown as HTMLElement[]) {
			const d = el.dataset;
			if (d.v) { const y = chart.yOf(+d.v); el.style.transform = `translateY(${y.toFixed(1)}px) translateY(-50%)`; el.hidden = y < (k ? 8 : 46) || y > h - 30 || ys.some((q) => Math.abs(q - y) < 16); }
			else el.style.transform = `translateX(${chart.xOf(+d.i!).toFixed(1)}px) translateX(-50%)`;
		}
		marks.forEach((m, i) => { const t = dots.children[i] as HTMLElement | undefined; if (t) t.style.transform = `translateX(${chart.xOf(m.i).toFixed(1)}px) translateX(-50%)`; });
	}
	/** Подключает график к окну: какой из видов рисует и куда ставить подписи. */
	function wire() {
		// Второй 3D-график включаем только на большом экране: телефону хватит одного
		if (two.on && !flat && !B.c3 && matchMedia('(min-width: 900px)').matches) { B.c3 = create3d(B.el.querySelector<HTMLCanvasElement>('.c3')!); B.c3?.look(look); }
		each((p) => {
			p.chart = !flat && p.c3 ? p.c3 : p.c2;
			for (const c of [p.c2, p.c3]) if (c) { c.active = c === p.chart && (p === A || two.on); c.onFrame = () => { if (c === p.chart) { onFrame(p); top(p); } }; }
			p.el.dataset.view = p.chart === p.c2 ? '2d' : '3d';
		});
		stage.dataset.view = flat ? '2d' : '3d';
		root.dataset.two = two.on ? '1' : '';
		if (!two.on) setAct(A);
	}
	let seen = '';
	function setAct(p: Pane) {
		hot = p;
		act = p;
		if (g && phase === 'play') {
			feed = feedOf(p);
			if (draft && draft.pair !== pairOf(p)) draft = null;
			if (seen !== pairOf(p)) { seen = pairOf(p); pct = 100; }
			D.use(seen);
		}
		each((q) => q.el.classList.toggle('act', q === p));
		root.querySelectorAll<HTMLButtonElement>('[data-tf]').forEach((b) => b.setAttribute('aria-pressed', String(!!g && b.dataset.tf === tfOf(p))));
		$('next').textContent = two.on && g ? `Свеча ${TFS.find((x) => x.id === tfOf(p))!.name.toLowerCase()} →` : 'Следующая свеча →';
	}

	/** Подпись времени без даты: дата выдала бы, что будет дальше. */
	function ago(t: number, tf: Tf) {
		if (tf !== 'D' && tf !== 'W' && tf !== 'MN') return Math.floor(t / DAY) === Math.floor(T() / DAY) ? hm(t) : `${wd(t)} ${hm(t)}`;
		const d = Math.round((T() - t) / DAY);
		return d < 14 ? `${d} дн. назад` : d < 60 ? `${Math.round(d / 7)} нед. назад` : d < 700 ? `${Math.round(d / 30.4)} мес. назад` : `${nf(d / 365.25, 0)} г. назад`;
	}

	/** Сколько денег принесёт закрытие на этом уровне, вместе со спредом. */
	function cash(p: { dir: 1 | -1; stop: number }, entry: number, at: number) {
		return sgn((bal() * g!.risk * (p.dir * (at - entry) - feed.spread)) / Math.abs(entry - p.stop) / 100);
	}
	/** То же для открытой сделки: вместе с тем, что уже закрыто частями. */
	const cashOpen = (p: Open, at: number) => sgn(moneyOf(p, at, quote(p.pair).spread));

	/** Место свечи, в которую попадает время t. Левее окна меньше нуля. */
	function slotOf(p: Pane, all: Bar[], t: number, tf: Tf) {
		const key = keyOf(tf, t);
		let lo = 0, hi = all.length;
		while (lo < hi) { const m = (lo + hi) >> 1; if (keyOf(tf, all[m].t) < key) lo = m + 1; else hi = m; }
		return Math.min(lo, all.length - 1) - p.from;
	}
	function overlay(p: Pane, win: Bar[], tf: Tf) {
		const { from, slots, bars } = p, pair = pairOf(p), feed = feedOf(p);
		const strokes: Layer['strokes'] = [], marks: Layer['marks'] = [], end = from + win.length;
		const color = (id: IndicatorId) => INDICATORS.find((x) => x.id === id)!.color;
		const curve = (vals: (number | null)[], c: string) => strokes.push({ color: c, pts: vals.slice(from, end).map((v, i) => (v === null ? null : [i, v])) });
		if (ind.has('ema20')) curve(ema(bars, 20), color('ema20'));
		if (ind.has('ema50')) curve(ema(bars, 50), color('ema50'));
		if (ind.has('bb')) { const b = bollinger(bars); curve(b.map((x) => x.up), color('bb')); curve(b.map((x) => x.dn), color('bb')); }
		if (ind.has('pd') && tf !== 'W' && tf !== 'MN') { const d = prevDay(feed.candles('D', nowOf(feed)), T()); if (d) for (const v of [d.hi, d.lo]) strokes.push({ color: color('pd'), dash: [2, 4], pts: [[-2, v], [slots + 2, v]] }); }
		for (const t of g!.trades) if ((t.pair ?? g!.pair) === pair && t.entry !== undefined && t.t1 >= (win[0]?.t ?? 0)) tradeMarks(p, t, bars, tf, strokes, marks);
		for (const x of posOn(pair)?.parts ?? []) { const i = slotOf(p, bars, x.t, tf); if (i < slots) marks.push({ i, v: x.price, dir: 0, color: x.r > 0 ? '#19d38f' : '#ff4d5e' }); }
		p.layer = { strokes, marks };
	}
	function tradeMarks(p: Pane, t: Trade, all: Bar[], tf: Tf, strokes: Layer['strokes'], marks: Layer['marks']) {
		const i = slotOf(p, all, t.t0, tf), j = slotOf(p, all, t.t1, tf), c = t.r > 0 ? '#19d38f' : '#ff4d5e';
		if (j >= p.slots) return;
		strokes.push({ color: c, dash: [3, 3], pts: [[i, t.entry!], [j, t.exit!]] });
		marks.push({ i, v: t.entry!, dir: t.dir, color: '#e8edf5' }, { i: j, v: t.exit!, dir: 0, color: c });
		for (const x of t.parts ?? []) marks.push({ i: slotOf(p, all, x.t, tf), v: x.price, dir: 0, color: x.r > 0 ? '#19d38f' : '#ff4d5e' });
	}

	const render = (snap = false) => { for (const p of panes()) renderPane(p, snap); };
	const verb = (dir: number) => (dir > 0 ? 'покупка' : 'продажа'), kindName = (k: Order['kind']) => (k === 'limit' ? 'лимит' : 'стоп');
	function renderPane(P: Pane, snap: boolean, plan = draft) {
		if (!g || phase !== 'play') return;
		const pair = pairOf(P), feed = feedOf(P), px = price(feed), tf = tfOf(P), { slots, el, tags, axis, dots, chart, drag } = P, bars = (P.bars = feed.candles(tf, nowOf(feed)));
		const live = P.off < 0.5, margin = live ? Math.round(slots * 0.16) : 0, count = slots - margin;
		P.off = Math.max(0, Math.min(P.off, bars.length - Math.min(20, bars.length)));
		const end = bars.length - Math.round(P.off), from = (P.from = Math.max(0, end - count));
		const win = bars.slice(from, end);
		P.pad = el.clientHeight < 300 ? (P === A ? [46, 30] : [30, 30]) : [70, 44];
		P.tfEl.textContent = `${nameOf(pair)}, ${TFS.find((x) => x.id === tf)!.name.toLowerCase()}`;

		// уровни
		const f = digits(feed), list: { level: Level; text: string }[] = [];
		const p = posOn(pair), draft = plan?.pair === pair ? plan : null;
		let split = win.length;
		if (draft) {
			const entry = draft.at ?? px;
			list.push({ level: { v: entry, kind: 'entry' }, text: draft.at === null ? entry.toFixed(f) : `↕ ${kindName(kindAt(draft.dir, draft.at, px))} ${entry.toFixed(f)}` }, { level: { v: draft.stop, kind: 'stop' }, text: `стоп ${cash(draft, entry, draft.stop)}` }, { level: { v: draft.target, kind: 'target' }, text: `цель ${cash(draft, entry, draft.target)}` });
		} else if (p) {
			const ek = keyOf(tf, feed.bar(p.open).t);
			split = Math.max(0, win.findIndex((b) => keyOf(tf, b.t) >= ek));
			list.push({ level: { v: p.entry, kind: 'entry' }, text: 'вход' }, { level: { v: p.stop, kind: 'stop' }, text: p.stop === p.entry && !p.parts ? 'стоп в ноль' : `стоп ${cashOpen(p, p.stop)}` });
			if (p.target !== null) list.push({ level: { v: p.target, kind: 'target' }, text: `цель ${cashOpen(p, p.target)}` });
			if (p.take) list.push({ level: { v: p.take.v, kind: 'take' }, text: `часть ${nf(p.take.share * 100)}% ${sgn(p.unit * leftOf(p) * p.take.share * resultR(p, p.take.v, feed.spread))}` });
		}
		for (const o of ordersOn(pair)) if (o.id !== draft?.id) list.push({ level: { v: o.at, kind: 'order', id: o.id }, text: `${verb(o.dir)} ${kindName(o.kind)} ${o.at.toFixed(f)}` });
		if (live && !p && (!draft || draft.at !== null)) list.push({ level: { v: px, kind: 'ghost' }, text: px.toFixed(f) });
		const levels = (P.levels = list.map((x) => x.level));
		tags.replaceChildren(...list.map(({ level, text }) => Object.assign(document.createElement('span'), { className: level.kind, textContent: text })));
		if (drag?.line) [...tags.children].forEach((t, i) => t.classList.toggle('held', levels[i].kind === drag.line && levels[i].id === drag.id));

		// ось цены и времени
		let lo = Infinity, hi = -Infinity;
		for (const b of win) { lo = Math.min(lo, b.l); hi = Math.max(hi, b.h); }
		// Цена ушла за край сдвинутого графика: возвращаем автоматический масштаб
		if (P.scale && live && !drag && playing && (px > P.scale.hi || px < P.scale.lo)) P.scale = null;
		if (P.scale) ({ lo, hi } = P.scale);
		const raw = (hi - lo) / 4 || feed.pip, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((k) => k * mag).find((k) => k >= raw)!;
		const labels: HTMLElement[] = [], gridV: number[] = [], gridI: number[] = [];
		const dec = Math.max(0, Math.min(f, -Math.floor(Math.log10(step) + 1e-9)));
		for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { const el = document.createElement('i'); el.dataset.v = String(v); el.textContent = v.toFixed(dec); labels.push(el); gridV.push(v); }
		const every = Math.ceil(slots / (el.clientWidth < 600 ? 3 : 6));
		for (let i = Math.floor(every / 2); i < win.length; i += every) { const el = document.createElement('i'); el.className = 'x'; el.dataset.i = String(i); el.textContent = ago(win[i].t, tf); labels.push(el); gridI.push(i); }
		axis.replaceChildren(...labels);

		// новости: только уже вышедшие
		const marks: Pane['marks'] = (P.marks = []);
		if (tf !== 'W' && tf !== 'MN') {
			const at = new Map<number, News[]>();
			const t0 = win[0]?.t ?? 0;
			for (const n of news) if (n.t >= t0 && n.t <= T() && n.cur.some((c) => byId(pair)!.cur.includes(c))) { const k = keyOf(tf, n.t); at.set(k, [...(at.get(k) ?? []), n]); }
			win.forEach((b, i) => { const l = at.get(keyOf(tf, b.t)); if (l) marks.push({ i, list: l }); });
		}
		dots.replaceChildren(...marks.map((m) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Новость: ${m.list[0].title}`); b.onclick = () => openNews(m.list); return b; }));

		chart.set({ candles: win, slots, split, levels, live, span: feed.pip * 6, snap, hold: (!!drag?.line && !drag.edge) || D.held(), flat: ind.size > 0 || D.flat(), strict: D.aiming(), range: P.scale, gridV, gridI, pad: P.pad });
		overlay(P, win, tf);
		if (reducedMotion() || chart === P.c2) top(P);
		el.querySelector<HTMLElement>('.live-btn')!.hidden = live;
		el.querySelector<HTMLElement>('.g-auto')!.hidden = !P.scale;
	}

	const D = createDraw({
		root, stage,
		scene: () => sceneOf(hot),
		list: (pair) => (g && phase === 'play' ? g.draws[pair ?? pairOf(act)] ?? [] : []),
		save(l) { g!.draws[pairOf(act)] = l; if (!D.held()) store(); },
		render: () => render(), repaint, toast,
		busyAt: (y) => hot.levels.some((l) => canDrag(l) && Math.abs(hot.chart.yOf(l.v) - y) < 14),
		goTo(t) { const p = act; p.off = Math.max(0, p.bars.length - slotOf(p, p.bars, t, tfOf(p)) - p.from - p.slots * 0.6); render(true); },
		pick() { playing = false; if (draft) { draft = null; hud(); } },
	});
	/** Заявка со стопом и целью из нарисованной позиции. Вход нарисован у текущей цены: по рынку, в стороне: отложенный ордер. */
	function enterDrawn() {
		const o = D.selected();
		if (!o || (o.kind !== 'long' && o.kind !== 'short')) return;
		if (mine()) return toast('На этом инструменте сделка уже открыта. Сначала закрой её');
		const dir = o.kind === 'long' ? 1 : -1, stop = o.d!, target = o.p[1].v, far = Math.abs(o.p[0].v - price()) > minAt() * 1.5, px = far ? o.p[0].v : price();
		if (dir * (px - stop) < minDist() || dir * (target - px) < minDist()) return toast(far ? 'Стоп или цель слишком близко ко входу. Передвинь разметку' : 'Цена уже ушла за стоп или цель. Передвинь разметку');
		D.close(); propose(dir);
		if (!draft) return;
		D.conceal(o.id);
		draft.at = far ? px : null; draft.stop = stop; draft.target = target; g!.rr = Math.abs(target - px) / Math.abs(px - stop);
		refresh();
	}

	// ---------- Панель ----------
	/** Обновляет список, не пересоздавая кнопки: иначе при включённом времени по ним было бы не попасть. */
	function rows<T>(box: HTMLElement, list: T[], key: (x: T) => string, make: (x: T) => HTMLElement, fill: (el: HTMLElement, x: T) => void) {
		const have = [...box.children] as HTMLElement[];
		if (have.length !== list.length || have.some((el, i) => el.dataset.k !== key(list[i]))) box.replaceChildren(...list.map((x) => { const el = make(x); el.dataset.k = key(x); return el; }));
		list.forEach((x, i) => fill(box.children[i] as HTMLElement, x));
	}
	const button = (cls: string, ...parts: HTMLElement[]) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: cls }); b.append(...parts); return b; };
	const text = (el: Element | null, s: string, sign?: number) => { if (el!.textContent !== s) el!.textContent = s; if (sign !== undefined) (el as HTMLElement).dataset.sign = sign > 0 ? 'pos' : sign < 0 ? 'neg' : ''; };
	/** Объём в лотах. У кросс-курсов и европейских индексов доллар берём средний за годы архива, поэтому примерно. */
	function lotsOf(pair: string, size: number) {
		const id = byId(pair)!.id, late = F.get(pair)!.meta.t0 > 5300000, base = id === 'GER40' || id === 'EU50' ? 'EUR' : id.slice(0, 3), px = price(F.get(pair));
		const usd = /USD$/.test(id) ? px : ({ EUR: late ? 1.17 : 1.12, GBP: late ? 1.37 : 1.28 } as Record<string, number>)[base] ?? 1;
		const n = lots(id, size, px, usd);
		return `${nf(n, n < 10 ? 2 : 1)} лота`;
	}
	const plOf = (p: Open) => moneyOf(p, quote(p.pair).price, quote(p.pair).spread);
	function strip() {
		rows($('tabs'), g!.pairs, (k) => k, (k) => { const b = button('', node('b', nameOf(k)), node('i', '')); b.dataset.go = k; return b; }, (el, k) => {
			const p = posOn(k), n = ordersOn(k).length;
			el.setAttribute('aria-pressed', String(pairOf(act) === k));
			text(el.children[1], p ? sgn(plOf(p)) : n ? `${n} орд.` : '', p ? plOf(p) : 0);
		});
	}
	/** Счёт, сделки и ордера, как внизу настоящего терминала. */
	function terminal() {
		const a = acc(), busyNow = g!.book.length + g!.orders.length;
		root.dataset.term = busyNow ? '1' : '';
		for (const box of root.querySelectorAll<HTMLElement>('.g-term')) {
			if (!box.offsetParent) continue;
			const q = (k: string) => box.querySelector<HTMLElement>(`.${k}`)!;
			rows(q('t-sum'), [['Баланс', money(a.balance)], ['Средства', money(a.equity)], ['Маржа', money(a.margin)], ['Свободно', money(a.free)], ['Уровень маржи', a.level === null ? 'нет сделок' : `${nf(a.level * 100)}%`], ['Риск по стопам', `${nf(riskNow(g!.book, a.balance, quote), 1)}%`]], (x) => x[0], (x) => { const d = document.createElement('div'); d.append(node('dt', x[0]), node('dd', '')); return d; }, (el, x) => text(el.children[1], x[1]));
			rows(q('t-book'), g!.book, (p) => p.pair, (p) => {
				const li = document.createElement('li'), go = button('', node('b', ''), node('strong', ''), node('small', '')), x = button('t-x', node('span', 'Закрыть'));
				go.dataset.go = p.pair; x.dataset.shut = p.pair; x.setAttribute('aria-label', `Закрыть сделку: ${nameOf(p.pair)}`); li.append(go, x); return li;
			}, (el, p) => {
				const [name, pl, info] = el.children[0].children, f = F.get(p.pair)!, d = digits(f);
				text(name, `${nameOf(p.pair)}, ${verb(p.dir)}`); text(pl, sgn(plOf(p)), plOf(p));
				text(info, `${lotsOf(p.pair, notional(p))}, ${p.entry.toFixed(d)} → ${price(f).toFixed(d)}${p.parts ? `, осталось ${nf(leftOf(p) * 100)}%` : ''}${p.fee ? `, своп ${cents(p.fee)}` : ''}${shut(p.pair) ? ', биржа закрыта' : ''}`);
			});
			rows(q('t-orders'), g!.orders, (o) => String(o.id), (o) => {
				const li = document.createElement('li'), go = button('', node('b', ''), node('small', '')), x = button('t-x', node('span', 'Снять'));
				go.dataset.order = String(o.id); x.dataset.drop = String(o.id); x.setAttribute('aria-label', `Снять ордер: ${nameOf(o.pair)}`); li.append(go, x); return li;
			}, (el, o) => { const [name, info] = el.children[0].children; text(name, `${nameOf(o.pair)}, ${verb(o.dir)}`); text(info, `${kindName(o.kind)} ${o.at.toFixed(digits(F.get(o.pair)))}, риск ${nf(o.risk, o.risk % 1 ? 1 : 0)}%`); });
			q('t-none').hidden = !!busyNow; q('t-all').hidden = g!.book.length < 2;
		}
	}
	function hud() {
		if (!g || phase === 'intro') return;
		if (phase === 'play') setAct(act);
		const a = acc(), e = a.equity, floor = START * MODES[g!.mode].floor, n = g!.trades.length, pair = pairOf(act), p = posOn(pair), orders = ordersOn(pair);
		$('n').textContent = `${n}`; $('of').textContent = `/${total()}`;
		if ($('cells').childElementCount !== total()) { $('cells').replaceChildren(...Array.from({ length: total() }, () => document.createElement('i'))); $('cells').style.gridTemplateColumns = `repeat(${total()}, 1fr)`; }
		$('eq').textContent = money(e);
		const ch = (e / START - 1) * 100;
		$('ch').textContent = signed(ch);
		$('ch').dataset.sign = ch > 0.05 ? 'pos' : ch < -0.05 ? 'neg' : '';
		const rules = MODES[g!.mode], today0 = g!.day0?.eq ?? e;
		$('left').textContent = rules.target ? `до цели ${money(Math.max(0, START * rules.target - e))}` : `до конца игры ${money(Math.max(0, e - floor))}`;
		$('left2').textContent = rules.day ? `сегодня можно потерять ${money(Math.max(0, Math.min(e - dayFloor(today0, g!.mode), e - floor)))}` : g!.daily ? 'график дня' : '';
		$('life').style.setProperty('--life', `${Math.min(1, Math.max(0, (e - floor) / (START - floor)))}`);
		[...$('cells').children].forEach((el, i) => { const t = g!.trades[i]; (el as HTMLElement).dataset.r = t ? (t.r > 0 ? 'pos' : 'neg') : i < used() ? 'open' : ''; });
		if (phase !== 'play') return;
		strip(); terminal();
		$('pair').textContent = nameOf(pairOf(A));
		const day = Math.floor(T() / DAY) - Math.floor(g!.starts.at(-1)! / DAY) + 1;
		$('clock').textContent = `день ${day}, ${wd(T() + 1)} ${hm(T() + 1)}`;
		root.dataset.pos = p ? 'open' : draft ? 'draft' : 'flat';
		$('bid').textContent = price().toFixed(digits()); $('ask').textContent = (price() + feed.spread).toFixed(digits());
		if (p) {
			const m = plOf(p), left = leftOf(p), tk = p.take, k = tk ? Math.round(tk.share * 100) : pct;
			text($('pl'), `${sgn(m)} (${minus(m / p.unit, 2)}R)`, m >= 0 ? 1 : -1);
			$('pos-t').textContent = `${p.dir > 0 ? 'Покупка' : 'Продажа'} ${lotsOf(pair, notional(p))}${left < 0.9995 ? `, осталось ${nf(left * 100)}%` : ''}`;
			$('part-t').textContent = tk ? 'На линии' : 'Закрыть';
			$('take').setAttribute('aria-pressed', String(!!tk));
			const range = $<HTMLInputElement>('pct'), num = $<HTMLInputElement>('pct-n');
			range.max = num.max = tk ? '99' : '100'; range.value = String(k); range.style.setProperty('--v', `${k}%`);
			if (document.activeElement !== num) num.value = String(k);
			root.querySelectorAll<HTMLButtonElement>('[data-part]').forEach((b) => { b.disabled = !!tk && b.dataset.part === '100'; b.setAttribute('aria-pressed', String(k === +b.dataset.part!)); });
			$('shut').textContent = tk || pct === 100 ? `Закрыть ${left < 0.9995 ? 'остаток' : 'всё'}: ${sgn(floating(p, quote(pair)))}` : `Закрыть ${pct}%: ${sgn((floating(p, quote(pair)) * pct) / 100)}`;
			$<HTMLButtonElement>('be').disabled = p.dir * (price() - p.entry) <= feed.spread || p.stop === p.entry;
		}
		$('jump').hidden = !!g!.orders.length || !!g!.book.length;
		$('orders').hidden = !orders.length;
		rows($('orders'), orders, (o) => String(o.id), (o) => { const b = button(''); b.dataset.order = String(o.id); return b; }, (b, o) => {
			text(b, `${o.dir > 0 ? '↑' : '↓'} ${kindName(o.kind)} ${o.at.toFixed(digits())}`);
			b.dataset.dir = String(o.dir); b.setAttribute('aria-label', `Изменить ордер: ${verb(o.dir)}, ${kindName(o.kind)}, цена ${o.at.toFixed(digits())}, риск ${nf(o.risk, o.risk % 1 ? 1 : 0)}%`);
		});
		$('play').textContent = playing ? 'Пауза' : 'Пуск';
		$('play').setAttribute('aria-pressed', String(playing));
		// строка новостей: свежая новость или ближайшая из календаря (без результата)
		const last = news.findLast((x) => x.t <= T()), next = news.find((x) => x.t > T() && x.planned);
		const el = $('news');
		if (last && T() - last.t < 36) { el.textContent = `${hm(last.t)} ${last.title}. ${last.text}`; el.dataset.hot = '1'; }
		else if (next) { el.textContent = `${inTime(next.t)}: ${next.title}`; el.dataset.hot = next.t - T() <= 24 ? '1' : ''; }
		else { el.textContent = 'Важных новостей впереди нет'; el.dataset.hot = ''; }
	}
	function inTime(t: number) {
		const m = (t - T() - 1) * 5;
		return m <= 0 ? 'Сейчас выйдет' : m < 60 ? `Через ${m} мин` : m < 1440 ? `Через ${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}` : `Через ${Math.floor(m / 1440)} ${plural(Math.floor(m / 1440), 'день', 'дня', 'дней')}, ${wd(t)} ${hm(t)}`;
	}
	function ticket() {
		if (!draft || !g) return;
		const entry = entryOf(), at = draft.at, dist = Math.abs(entry - draft.stop), size = (bal() * g!.risk) / 100 / (dist / entry), lev = size / bal(), a = acc(), lot = lotsOf(draft.pair, size), rr = Math.abs(draft.target - entry) / dist;
		root.querySelectorAll<HTMLButtonElement>('[data-risk]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.risk! === g!.risk)));
		$('stop-v').textContent = `${nf(pips(dist), pips(dist) < 100 ? 1 : 0)} п.`;
		$('rr-v').textContent = `1:${nf(rr, 1)}`;
		const over = size / LEVERAGE > a.free;
		$('vol').textContent = over ? `Маржи не хватает: нужно ${money(size / LEVERAGE)}, свободно ${money(Math.max(0, a.free))}. Поставь стоп дальше или снизь риск.` : `${at === null ? '' : kindAt(draft.dir, at, price()) === 'limit' ? 'Лимитный. ' : 'Стоповый. '}Объём ${lot}, плечо 1:${nf(lev, 1)}, маржа ${money(size / LEVERAGE)}`;
		$('vol').dataset.bad = over ? '1' : '';
		const b = $<HTMLButtonElement>('confirm');
		b.disabled = over;
		b.textContent = draft.id ? 'Сохранить' : at !== null ? 'Поставить ордер' : draft.dir > 0 ? 'Открыть покупку' : 'Открыть продажу';
		$('cancel').textContent = draft.id ? 'Снять ордер' : 'Не входить';
		$('at-now').setAttribute('aria-pressed', String(at === null)); $('at-price').setAttribute('aria-pressed', String(at !== null));
		$('at-now').hidden = !!draft.id;
		$('at-steps').hidden = at === null;
		if (at !== null) $('at-v').textContent = at.toFixed(digits());
		b.className = `big ${draft.dir > 0 ? 'buy' : 'sell'}`;
	}
	const refresh = (snap = false) => { hud(); ticket(); render(snap); };

	// ---------- Заявка и позиция ----------
	const minDist = (f = feed) => f.spread * 3;
	/** Ближе к текущей цене отложенный ордер не поставить. */
	const minAt = () => feed.spread * 2;
	/** Цена с точностью котировки. */
	const snap = (v: number) => Math.round(v * feed.meta.scale) / feed.meta.scale;
	const entryOf = () => draft?.at ?? price();
	function propose(dir: 1 | -1) {
		if (over()) return;
		if (mine() || busy) return;
		const pair = pairOf(act);
		if (used() >= total()) return toast('Это последняя сделка партии. Дождись, чем она кончится');
		D.close();
		playing = false; each((p) => { p.off = 0; p.scale = null; });
		$('toast').classList.remove('on');
		// Стоп по умолчанию: полтора обычных размаха свечи выбранного таймфрейма, но не ближе восьми спредов
		const last = feed.candles(tfOf(act), nowOf(feed)).slice(-15, -1);
		const range = last.reduce((a, b) => a + b.h - b.l, 0) / Math.max(1, last.length);
		const dist = Math.max(feed.spread * 8, Math.round(pips(range * 1.5)) * feed.pip);
		draft = { pair, dir, stop: price() - dir * dist, target: price() + dir * dist * g!.rr, at: null };
		if (shut(pair)) { byPrice(); toast(`${nameOf(pair)}: биржа закрыта. Можно поставить ордер, он сработает после открытия`); }
		const losing = g!.trades.slice(-2);
		if (losing.length === 2 && losing.every((t) => t.r <= 0) && g!.risk > losing[0].risk) toast('Два минуса подряд, а риск выше, чем был. Это отыгрыш?');
		refresh();
	}
	/** Переносит вход вместе со стопом и целью. null: вернуться ко входу по рынку. */
	function setAt(at: number | null) {
		const was = entryOf(), px = price();
		if (at !== null && Math.abs(at - px) < minAt()) at = px + (at >= px ? 1 : -1) * minAt();
		if (at !== null) at = snap(at);
		const d = (at ?? px) - was;
		draft!.at = at; draft!.stop += d; draft!.target += d;
	}
	function byPrice() {
		if (draft!.at !== null) return;
		if (ordersOn(draft!.pair).length >= MAX_ORDERS) return toast(`Больше ${MAX_ORDERS} ордеров на одном инструменте не поставить`);
		// Для начала лимитный: чуть лучше текущей цены. Стоповым он станет, если перетащить линию на другую сторону
		setAt(price() - draft!.dir * Math.max(minAt(), Math.abs(price() - draft!.stop) * 0.6));
		hint('Тяни линию входа. Ордер сработает, когда цена до неё дойдёт');
	}
	function setStop(d: number) {
		const e = entryOf(), rr = Math.abs(draft!.target - e) / Math.abs(e - draft!.stop);
		const dist = Math.max(minDist(), Math.min(d, e * 0.2));
		draft!.stop = e - draft!.dir * dist; draft!.target = e + draft!.dir * dist * rr;
	}
	function setRr(rr: number) {
		const e = entryOf();
		g!.rr = Math.min(20, Math.max(0.5, rr));
		draft!.target = e + draft!.dir * Math.abs(e - draft!.stop) * g!.rr;
	}
	function open() {
		if (!draft) return;
		const { pair, at, dir, stop, target, id } = draft, orders = g!.orders, near = ordersOn(pair).length;
		if (at !== null) {
			const o: Ticket = { pair, id: id ?? Math.max(0, ...orders.map((x) => x.id)) + 1, dir, kind: kindAt(dir, at, price()), at, stop, target, risk: g!.risk };
			g!.orders = id ? orders.map((x) => (x.id === id ? o : x)) : [...orders, o];
			draft = null;
			toast(`${o.kind === 'limit' ? 'Лимитный' : 'Стоповый'} ордер стоит. ${near === 1 && !id ? 'Сработает один, второй снимется' : 'Листай свечи дальше'}`);
			store(); refresh();
			return;
		}
		const entry = price();
		if (shut(pair)) return toast('Биржа закрыта, по рынку не войти');
		enlist({ pair, dir, entry, stop, target, dist: Math.abs(entry - stop), risk: g!.risk, open: nowOf(feed) });
		if (near) toast('Сделка открыта, ордера на этом инструменте сняты');
		draft = null;
		newDay();
		store(); refresh();
	}
	/** Заносит сделку в счёт: сколько стоит 1R и какой теперь общий риск. */
	function enlist(p: Omit<Open, 'unit' | 'base' | 'fee' | 'load'>) {
		const base = bal(), o: Open = { ...p, base, unit: (base * p.risk) / 100, fee: 0, load: 0 };
		g!.book.push(o);
		g!.orders = g!.orders.filter((x) => x.pair !== p.pair);
		o.load = riskNow(g!.book, base, quote);
		pct = 100;
		if (used() >= total()) g!.orders = [];
		ding('open');
		return o;
	}
	function editOrder(id: number) {
		const o = g!.orders.find((x) => x.id === id);
		if (!o || busy) return;
		D.close(); playing = false; showPair(o.pair); each((p) => { p.off = 0; p.scale = null; });
		g!.risk = o.risk; g!.rr = Math.abs(o.target - o.at) / Math.abs(o.at - o.stop);
		draft = { pair: o.pair, dir: o.dir, stop: o.stop, target: o.target, at: o.at, id };
		refresh();
	}
	function cancel(drop: boolean) {
		if (drop && draft?.id) { g!.orders = g!.orders.filter((x) => x.id !== draft!.id); toast('Ордер снят'); store(); }
		draft = null; refresh();
	}
	/** prev: какая 5-минутка была до этой. Если между ними кончился день, за каждую сделку приходит своп. */
	function newDay(prev = T()) {
		const k = Math.floor(T() / DAY);
		let paid = 0;
		for (let d = Math.floor(prev / DAY); d < k; d++) if ((d + 4) % 7 % 6) for (const p of g!.book) { const s = swapOf(p, byId(p.pair)!.id, d); p.fee += s; paid += s; }
		if (paid) hint(`Сделка перешла через ночь. Своп ${cents(paid)}`);
		if (MODES[g!.mode].day && g!.day0?.k !== k) g!.day0 = { k, eq: bal() };
	}
	/** Закрывает долю остатка. Сделка остаётся одной сделкой: в счёт партии она войдёт, когда закроется целиком. */
	function part(p: Open, share: number, at: number) {
		const f = F.get(p.pair)!, x = { share: leftOf(p) * share, r: resultR(p, at, f.spread), price: at, i: nowOf(f), t: T() };
		p.parts = [...(p.parts ?? []), x];
		const m = p.unit * x.share * x.r;
		burst(p.pair, m >= 0); ding(m >= 0 ? 'win' : 'loss');
		toast(`${tag(p.pair)}Закрыто ${nf(share * 100)}%${p.parts.length > 1 ? ' остатка' : ''}: ${sgn(m)}`, m >= 0 ? 'pos' : 'neg');
	}
	const burst = (pair: string, win: boolean) => { for (const q of panes()) if (pairOf(q) === pair) q.chart.burst(win ? 'win' : 'loss'); };
	/** Доля для кнопки, а если стоит линия «часть», то для неё. */
	function setPct(n: number) {
		const p = mine();
		if (!p || !Number.isFinite(n)) return;
		n = Math.round(Math.max(1, Math.min(p.take ? 99 : 100, n)));
		if (p.take) { p.take.share = n / 100; store(); } else pct = n;
		hud(); render();
	}
	/** Линия, на которой часть закроется сама. */
	function takeLine() {
		const p = mine();
		if (!p) return;
		if (p.take) p.take = null;
		else {
			const px = price(), end = p.target ?? px + p.dir * p.dist;
			p.take = { v: px + p.dir * Math.max(feed.spread * 1.5, (p.dir * (end - px)) / 2), share: pct < 100 ? pct / 100 : 0.5 };
			hint('Тяни линию «часть». На ней закроется доля сделки');
		}
		pct = 100;
		store(); refresh();
	}
	/** Закрывает сделку рукой, целиком или на выбранный процент. */
	function closeByHand(p = mine(), share = p?.take ? 1 : pct / 100) {
		if (!p || busy) return;
		if (shut(p.pair)) return toast(`${nameOf(p.pair)}: биржа закрыта, сделку пока не закрыть`);
		if (share < 1) { part(p, share, price(F.get(p.pair))); pct = 100; store(); } else { close(p, price(F.get(p.pair)), 'hand'); after(); }
		refresh();
	}
	function closeAll() {
		const open = g!.book.filter((p) => !shut(p.pair));
		if (busy || !g!.book.length) return;
		if (!open.length) return toast('Биржа закрыта, сделки пока не закрыть');
		for (const p of open) close(p, price(F.get(p.pair)), 'hand');
		after(); refresh();
	}
	function close(p: Open, at: number, kind: Trade['kind']) {
		const f = F.get(p.pair)!, m = moneyOf(p, at, f.spread), r = m / p.unit;
		g!.trades.push({ pair: p.pair, dir: p.dir, risk: p.risk, r, eq: Math.max(0, eq() + m), money: m, base: p.base, fee: p.fee, load: p.load, t0: f.bar(p.open).t, t1: T(), kind, entry: p.entry, stop: p.stop, target: p.target, dist: p.dist, exit: at, i0: p.open, i1: nowOf(f), parts: p.parts, via: p.via });
		g!.book = g!.book.filter((x) => x !== p);
		playing = false; pct = 100;
		root.dataset.win = String(m > 0);
		stage.classList.remove('flash'); void stage.offsetWidth; stage.classList.add('flash');
		burst(p.pair, m > 0); ding(m > 0 ? 'win' : 'loss');
		toast(`${tag(p.pair)}${{ stop: 'Стоп', target: 'Цель', rule: 'Лимит', margin: 'Не хватило маржи', hand: 'Закрыто' }[kind]}: ${sgn(m)} (${minus(r, 2)}R${p.parts ? ' за всю сделку' : ''})`, m > 0 ? 'pos' : 'neg');
	}
	/** Ниже этих средств сделки закрываются сами: лимит игры или нехватка маржи. */
	function floorOf() {
		const day = g!.day0 ? dayFloor(g!.day0.eq, g!.mode) : -Infinity, max = START * MODES[g!.mode].floor, need = acc().margin * STOP_OUT;
		return need > Math.max(day, max) ? { v: need, kind: 'margin' as const } : { v: Math.max(day, max), kind: 'rule' as const, out: day > max ? 'day' as const : 'max' as const };
	}
	/** После закрытий: не нарушен ли лимит и не кончилась ли партия. */
	function after() {
		const f = floorOf();
		if (!g!.out && f.kind === 'rule' && acc().equity <= f.v + 1e-6) {
			for (const p of [...g!.book]) close(p, price(F.get(p.pair)), 'rule');
			g!.out = f.out;
		}
		store();
		if (over()) { g!.orders = []; const id = ++runId; setTimeout(() => id === runId && finish(), reducedMotion() ? 300 : 1300); }
		else if (g!.book.length && isPassed(eq(), g!.mode)) toast('Цель набрана. Закрой остальные сделки, и челлендж пройден', 'pos');
	}
	const over = () => !!g!.out || (!g!.book.length && (isDead(eq(), g!.mode) || isPassed(eq(), g!.mode))) || g!.trades.length >= total();

	// ---------- Время ----------
	/** Что стало с открытой сделкой на этой 5-минутке. via: на ней же сработал ордер. true: время останавливается. */
	function watch(p: Open, b: Candle, via?: Order['kind']): boolean {
		// Лимит считается по средствам всего счёта: если его цена ближе стопа, она и сработает
		const f = floorOf(), lim = limitAt(p, eq(), g!.book, quote, f.v);
		const near = p.dir * (lim - p.stop) > 0, eff = near ? { ...p, stop: lim } : p;
		const x = via ? exitOnFill(eff, via, b) : exitOn(eff, b);
		if (x?.kind === 'stop') {
			close(p, x.price, near ? f.kind : 'stop');
			// Лимит или нехватка маржи закрывают и всё остальное
			if (near) { for (const q of [...g!.book]) close(q, price(F.get(q.pair)), f.kind); if (f.kind === 'rule') g!.out = f.out; }
			return true;
		}
		const v = via ? null : takeOn(p, b);
		if (v !== null) { part(p, p.take!.share, v); p.take = null; }
		if (x) close(p, x.price, 'target');
		return !!x || v !== null;
	}
	/** Когда откроется следующая 5-минутка хоть на одном инструменте. */
	const nextT = () => Math.min(...g!.pairs.map((k) => { const f = F.get(k)!, i = f.at(T()) + 1; return i < f.n ? f.bar(i).t : Infinity; }));
	/** Одна 5-минутка вперёд на всех инструментах. true: на ней что-то случилось. */
	function tick(tf: Tf): boolean {
		const prev = T();
		g!.t = nextT();
		newDay(prev);
		let halt = false;
		for (const k of g!.pairs) {
			const f = F.get(k)!, b = f.bar(nowOf(f)), p = posOn(k);
			if (b.t !== T()) { if (p && nowOf(f) === f.n - 1) { close(p, b.c, 'hand'); halt = true; toast(`${nameOf(k)}: архив закончился, сделка закрыта`); } continue; }
			if (p) halt = watch(p, b) || halt;
			else if (ordersOn(k).length && used() < total()) halt = fill(k, f, b) || halt;
			if (g!.out) break;
		}
		if (halt) { playing = false; after(); return true; }
		if ((tf === 'M5' || tf === 'M15' || tf === 'M30' || tf === 'H1') && news.some((n) => n.t <= T() && n.t > prev)) { playing = false; return true; }
		return false;
	}
	function fill(pair: string, f: Feed, b: Candle): boolean {
		const list = ordersOn(pair), x = firstFill(list, b);
		if (!x) return false;
		const o = x.o as Ticket, dist = Math.abs(o.at - o.stop), rest = list.length - 1;
		if ((bal() * o.risk * x.price) / 100 / dist / LEVERAGE > acc().free) {
			g!.orders = g!.orders.filter((q) => q !== o);
			toast(`${tag(pair)}Ордер не сработал: не хватило свободной маржи`, 'neg');
			return true;
		}
		const p = enlist({ pair, dir: o.dir, entry: x.price, stop: o.stop, target: o.target, dist, risk: o.risk, open: nowOf(f), via: o.kind });
		toast(`${tag(pair)}Ордер сработал: ${verb(o.dir)} по ${x.price.toFixed(digits(f))}${rest ? '. Остальные на нём сняты' : ''}`);
		watch(p, b, x.gap ? undefined : o.kind);
		return true;
	}
	/** Открывает рынок до закрытия ближайшей свечи. Сделка и новость останавливают на своей 5-минутке. */
	async function step() {
		if (busy || phase !== 'play' || over()) return;
		const id = runId, tf = tfOf(act);
		// Свеча закрывается по инструменту активного окна. Если его архив кончился, ведёт другой
		const lead = [feed, ...g!.pairs.map((k) => F.get(k)!)].find((f) => f.at(T()) < f.n - 1);
		if (!lead) return jump(true);
		const end = lead.bar(lead.stepEnd(tf, nowOf(lead))).t;
		busy = true; each((p) => { p.off = 0; });
		const total = Math.max(1, end - T()), frames = reducedMotion() ? 1 : Math.min(total, playing ? 4 : 10), chunk = Math.ceil(total / frames);
		let halted = false;
		while (T() < end && !halted) {
			for (const to = T() + chunk; T() < Math.min(to, end) && !halted;) halted = tick(tf);
			if (T() < end && !halted && frames > 1) { refresh(); await new Promise((r) => setTimeout(r, 28)); if (id !== runId) { busy = false; return; } }
		}
		if (draft && draft.at !== null) setAt(draft.at);
		else if (draft) { const d = Math.abs(draft.stop - draft.target) / (1 + g!.rr); draft.stop = price() - draft.dir * d; draft.target = price() + draft.dir * d * g!.rr; }
		busy = false;
		store(); refresh();
	}
	async function run() {
		const id = runId;
		while (playing && id === runId && phase === 'play') { await step(); await new Promise((r) => setTimeout(r, 620 / speed)); }
	}
	/** Другой случайный момент. С открытой сделкой не прыгаем: убыток нельзя пропустить. */
	function jump(ended = false) {
		if (g!.book.length) { if (!ended) return; for (const p of [...g!.book]) close(p, price(F.get(p.pair)), 'hand'); after(); if (over()) return refresh(); }
		playing = false; draft = null;
		g!.spans.push([g!.starts.at(-1)!, T()]);
		g!.segment++;
		const main = F.get(g!.pair)!;
		g!.t = main.bar(startOf(main, g!.seed, g!.segment)).t;
		g!.starts.push(g!.t);
		g!.draws = {}; g!.orders = []; D.reset(); g!.day0 = undefined; newDay();
		each((p) => { p.off = 0; p.scale = null; }); store(); refresh(true);
		toast(ended ? 'Архив закончился. Перенёс тебя в другой момент.' : 'Другой момент рынка');
	}

	// ---------- Инструменты ----------
	/** Котировки за тот же период. В двух архивах один инструмент может лежать под разными именами. */
	const era = (pair: string) => m5Meta.find((m) => m.pair === pair)!.t0 > 5300000;
	const peer = (x: (typeof INSTRUMENTS)[number]) => [x.id, x.also].find((k) => k && era(k) === era(g!.pair));
	/** Показывает инструмент в активном окне, а если он уже есть в другом, переходит туда. */
	function showPair(pair: string) {
		const has = panes().find((p) => pairOf(p) === pair);
		if (has && (has === act || (two.on && pairOf(A) !== pairOf(B)))) return setAct(has);
		if (pairOf(act) === pair) return;
		// Второе окно шло за первым: пусть останется на своём
		if (act === A && two.on && !g!.on[1]) g!.on[1] = g!.on[0];
		if (act === A) g!.on[0] = pair; else g!.on[1] = pair;
		act.off = 0; act.scale = null; cross = null;
		setAct(act); store(); refresh(true);
	}
	async function addPair(pair: string) {
		$<HTMLDialogElement>('market').close();
		if (!g!.pairs.includes(pair)) {
			const id = runId;
			root.classList.add('loading');
			try {
				const f = await getFeed(pair);
				if (id !== runId || !g || phase !== 'play') return;
				F.set(pair, f); g.pairs.push(pair); tune();
			} catch { return toast('Котировки не загрузились. Проверь интернет и попробуй ещё раз'); } finally { root.classList.remove('loading'); }
		}
		showPair(pair); refresh(true);
		$('tabs').lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}
	function dropPair(pair: string) {
		if (g!.on[0] === pair) g!.on[0] = g!.pair;
		if (g!.on[1] === pair) g!.on[1] = null;
		g!.pairs = g!.pairs.filter((k) => k !== pair);
		tune(); setAct(act); store(); refresh(true); market();
	}
	function market() {
		const list = INSTRUMENTS.map((x) => ({ x, k: peer(x) })), off = list.filter((q) => !q.k);
		$('m-list').replaceChildren(...list.filter((q) => q.k).map(({ x, k }) => {
			const li = document.createElement('li'), here = g!.pairs.includes(k!), p = here ? posOn(k!) : null;
			const b = button('', node('b', x.name), node('small', here ? `${price(F.get(k!)).toFixed(digits(F.get(k!)))}${shut(k!) ? ', биржа закрыта' : ''}` : x.note), node('strong', p ? sgn(plOf(p)) : here ? 'открыт' : 'добавить', p ? (plOf(p) < 0 ? 'neg' : 'pos') : ''));
			b.dataset.add = k!; b.setAttribute('aria-pressed', String(pairOf(act) === k)); li.append(b);
			if (here && k !== g!.pair && !p && !ordersOn(k!).length) { const d = button('t-x', node('span', 'Убрать')); d.dataset.off = k!; li.append(d); }
			return li;
		}));
		$('m-off').hidden = !off.length;
		$('m-off').textContent = `Нет котировок за этот период: ${off.map((q) => q.x.name).join(', ')}.`;
	}
	const openMarket = () => { playing = false; hud(); market(); $<HTMLDialogElement>('market').showModal(); };

	// ---------- Новости ----------
	function openNews(list?: News[]) {
		const past = list ?? news.filter((n) => n.t <= T()).slice(-8).reverse(), next = list ? [] : news.filter((n) => n.t > T() && n.planned).slice(0, 4);
		const item = (n: News, future: boolean) => {
			const li = document.createElement('li');
			const when = future ? inTime(n.t) : T() - n.t < DAY ? hm(n.t) : `${ago(n.t, 'D')}, ${hm(n.t)}`;
			li.append(Object.assign(document.createElement('small'), { textContent: when }), Object.assign(document.createElement('b'), { textContent: n.title }), Object.assign(document.createElement('span'), { textContent: future ? 'Результат узнаешь, когда выйдет' : `${n.text}${/[.!]$/.test(n.text) ? '' : '.'} Источник: ${n.src}` }));
			return li;
		};
		$('sheet-next').replaceChildren(...next.map((n) => item(n, true)));
		$('sheet-past').replaceChildren(...past.map((n) => item(n, false)));
		$('sheet-next-h').hidden = !next.length;
		$('sheet-past-h').textContent = list ? 'В этой свече' : past.length ? 'Уже вышло' : 'Пока ничего не вышло';
		playing = false; hud();
		$<HTMLDialogElement>('sheet').showModal();
	}

	// ---------- Итог ----------
	function finish() {
		D.close();
		playing = false; draft = null; runId++; cross = null;
		if (g!.starts.length > g!.spans.length) g!.spans.push([g!.starts.at(-1)!, T()]);
		setPhase('end'); setAct(A);
		$('toast').classList.remove('on');
		hud();
		const { trades, mode, seed, pair } = g!, s = summarize(trades, mode, !!g!.out), passed = isPassed(s.final, mode), rules = MODES[mode];
		root.dataset.win = String(!s.dead && (!rules.target || passed));
		$('e-sum').dataset.up = String(s.final >= START);
		const count = `${s.n} ${plural(s.n, 'сделка', 'сделки', 'сделок')}`;
		const title = passed ? 'Челлендж пройден' : g!.out === 'day' ? 'Дневной лимит нарушен' : rules.target && s.dead ? 'Общий лимит нарушен' : s.dead ? `Конец на ${s.n}-й сделке` : rules.target ? 'Сделки кончились, цели нет' : `${count} пройдено`;
		$('e-title').textContent = title;
		$('e-sum').textContent = `${money(s.final)} (${signed((s.final / START - 1) * 100)})`;
		const rv = g!.rival;
		$('e-duel').hidden = !rv;
		if (rv) { const d = s.final - rv.final; $('e-duel').textContent = `У друга ${money(rv.final)} за ${rv.n} ${plural(rv.n, 'сделку', 'сделки', 'сделок')}. ${Math.abs(d) < 1 ? 'Ничья.' : d > 0 ? `Ты впереди на ${money(d)}.` : `Друг впереди на ${money(-d)}.`}`; }
		$('e-dd').textContent = `−${nf(s.maxDD * 100, 1)}%`;
		$('e-win').textContent = `${nf((s.wins / s.n) * 100)}%`;
		$('e-r').textContent = `${minus(s.avgR, 2)}R`;
		$('e-streak').textContent = `${s.lossStreak}`;
		$('e-when').replaceChildren(...g!.spans.map(([a, b]) => Object.assign(document.createElement('li'), { textContent: Math.floor(a / DAY) === Math.floor(b / DAY) ? full(a) : `${full(a)} – ${full(b)}` })));
		$('e-pair').textContent = [...new Set(trades.map((t) => nameOf(t.pair ?? pair)))].join(', ') || nameOf(pair);
		const notes: string[] = [];
		if (trades.some((t) => t.risk !== 1)) notes.push(s.at1Dead
			? `Те же сделки с риском 1%: счёт закончился бы на ${s.at1Dead}-й. Тут дело не только в риске.`
			: `${s.n === 1 ? 'Та же сделка' : `Те же ${s.n} ${plural(s.n, 'сделка', 'сделки', 'сделок')}`} с риском 1%: на счёте было бы ${money(s.at1)}${s.dead ? ', и игра не закончилась бы' : ''}.`);
		const days = g!.spans.reduce((a, [x, y]) => a + Math.max(1, Math.ceil(((y - x) / DAY / 7) * 5)), 0);
		if (s.n / days > 5) notes.push(`В среднем ${nf(s.n / days)} сделок за торговый день. Чем их больше, тем больше уходит на спред.`);
		notes.push(s.dead ? (s.n === 1 ? 'Одной сделки хватило. Ни одна сделка не должна решать судьбу счёта.' : 'Серия убытков бывает у всех. Вопрос в том, какую серию выдержит счёт.') : `По ${s.n} ${plural(s.n, 'сделке', 'сделкам', 'сделкам')} ещё нельзя отличить умение от удачи. Смотри на ошибки, а не на итог.`);
		$('e-notes').replaceChildren(...notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));

		rev = review(trades, (t) => F.get(t.pair ?? pair)!, news);
		root.querySelector<HTMLElement>('[data-act=same]')!.hidden = !!g!.daily;
		saveLog(rev);
		report(rev);
		account();

		const label = g!.daily ? `График дня, ${full(dayNo(g!.daily) * DAY)}` : `Игра «Выживи ${TOTAL} сделок»`;
		const head: [string, string] = rules.target ? ['Проп-челлендж', passed ? `Пройден за ${count.replace('сделка', 'сделку')}` : g!.out === 'day' ? 'Дневной лимит нарушен' : s.dead ? 'Общий лимит нарушен' : 'Цель не набрана'] : [s.dead ? 'Счёт не дожил' : 'Счёт дожил', s.dead ? `Конец на ${s.n}-й из ${total()}` : `${count} пройдено`];
		card = drawCard(trades, s, mode, canonical, head, label);
		card.then((b) => { const img = $<HTMLImageElement>('e-card'); URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(b); }).catch(() => { $('e-card').hidden = true; });
		link = new URL(canonical);
		if (!g!.daily) link.search = `?s=${seed}&p=${pair}&m=${mode}&r=${s.n}.${Math.round(s.final)}`;
		$('share').textContent = shareName();
	}
	/** Счёт за партию как график: одна свеча = одна сделка. */
	function account() {
		const { trades, mode } = g!;
		shown = -1; $('back').hidden = true;
		root.querySelectorAll('[data-trade]').forEach((b) => b.setAttribute('aria-pressed', 'false'));
		let prev = START;
		const candles = trades.map((t) => { const a = Math.log(prev / START), b = Math.log(Math.max(t.eq, 1) / START); prev = t.eq; return { o: a, h: Math.max(a, b), l: Math.min(a, b), c: b }; });
		const goal = MODES[mode].target;
		A.levels = [{ v: 0, kind: 'entry' }, { v: Math.log(MODES[mode].floor), kind: 'stop' }, ...(goal ? [{ v: Math.log(goal), kind: 'target' as const }] : [])];
		A.tags.replaceChildren(...['старт', 'конец игры', 'цель'].slice(0, A.levels.length).map((t, i) => Object.assign(document.createElement('span'), { className: A.levels[i].kind, textContent: t })));
		A.axis.replaceChildren(); A.dots.replaceChildren(); A.marks = [];
		A.chart.set({ candles, slots: Math.max(candles.length, 12), split: 0, levels: A.levels, span: 0.1, orbit: true, snap: true });

		A.layer = { strokes: [], marks: [] };
		if (flat) top(A);
	}
	/** Сделка из журнала на графике: вход, выход и что было потом. */
	function showTrade(k: number) {
		const t = g!.trades[k];
		if (t.i0 === undefined) return;
		shown = k;
		const feed = F.get(t.pair ?? g!.pair)!;
		const tf = TFS.find((x) => x.id !== 'MN' && (t.t1 - t.t0) / x.n <= 24)?.id ?? 'W', n = TFS.find((x) => x.id === tf)!.n;
		const all = feed.candles(tf, Math.min(feed.n - 1, t.i1! + n * 12));
		const keep = A.slots;
		A.slots = 60;
		const end = all.length;
		A.from = Math.max(0, end - 54);
		const win = all.slice(A.from, end);
		const levels: Level[] = (A.levels = [{ v: t.entry!, kind: 'entry' }, { v: t.stop!, kind: 'stop' }, ...(t.target ? [{ v: t.target, kind: 'target' as const }] : [])]);
		A.tags.replaceChildren(...['вход', 'стоп', 'цель'].slice(0, levels.length).map((x, i) => Object.assign(document.createElement('span'), { className: levels[i].kind, textContent: x })));
		const strokes: Layer['strokes'] = [], m: Layer['marks'] = [];
		tradeMarks(A, t, all, tf, strokes, m);
		A.layer = { strokes, marks: m };
		A.chart.set({ candles: win, slots: 60, split: Math.max(0, slotOf(A, all, t.t0, tf)), levels, span: feed.pip * 6, snap: true, flat: true });
		if (reducedMotion() || flat) top(A);
		A.slots = keep;
		$('back').hidden = false;
		$('back').textContent = `← Весь счёт. Сделка ${k + 1}, ${nameOf(t.pair ?? g!.pair)}, ${TFS.find((x) => x.id === tf)!.name.toLowerCase()}`;
		root.querySelectorAll<HTMLElement>('[data-trade]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.trade! === k)));
	}
	function saveLog(rv: Review) {
		if (g!.logged) return;
		g!.logged = true; store();
		const all = read<Log[]>(LOG, []);
		all.push({ d: today(), pair: g!.pair, mode: g!.mode, daily: !!g!.daily || undefined, final: Math.round(eq()), clean: rv.clean, r: g!.trades.map((t) => Math.round(t.r * 100) / 100) });
		write(LOG, all.slice(-100));
	}
	const cents = (n: number) => `${minus(n, 2)}\u00a0$`;
	const sgn = (n: number) => `${n >= 0 ? '+' : '−'}${money(Math.abs(n))}`;
	const node = (tag: string, text: string, cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
	function report(rv: Review) {
		const n = rv.rows.length;
		$('r-clean').textContent = `${rv.clean} из ${n}`;
		$('r-clean-t').textContent = rv.clean === n ? 'Ни одной ошибки из тех, что мы проверяем. Так и держи.' : 'сделок без ошибок. Вот что нашлось в остальных:';
		$('r-list').replaceChildren(...rv.mistakes.map((m) => {
			const li = document.createElement('li'), x = TAGS[m.tag], top = document.createElement('div');
			top.append(node('b', x.title), node('strong', sgn(m.money), m.money < 0 ? 'neg' : 'pos'));
			li.append(top, node('span', `${m.n} ${plural(m.n, 'раз', 'раза', 'раз')}. ${m.money >= 0 ? 'В этот раз повезло, но привычка опасная.' : x.why}`));
			return li;
		}));
		const h = rv.hand, d = h.wait - h.got;
		$('r-hand').hidden = !h.n;
		if (h.n) $('r-hand').textContent = `Рукой ты закрыл ${h.n} ${plural(h.n, 'сделку', 'сделки', 'сделок')} и получил ${minus(h.got)}R. Если бы ждал стоп или цель, вышло бы ${minus(h.wait)}R. ${Math.abs(d) < 0.3 ? 'Разницы почти нет.' : d > 0 ? 'Ждать было выгоднее.' : 'Закрывать было выгоднее.'}`;
		const pt = rv.parts, pd = pt.got - pt.whole;
		$('r-parts').hidden = !pt.n;
		if (pt.n) $('r-parts').textContent = `Частями ты закрывал ${pt.n} ${plural(pt.n, 'сделку', 'сделки', 'сделок')} и получил ${minus(pt.got)}R. Весь объём до того же выхода дал бы ${minus(pt.whole)}R. ${Math.abs(pd) < 0.3 ? 'Разницы почти нет.' : pd > 0 ? 'Частичное закрытие помогло.' : 'Частичное закрытие съело часть прибыли.'}`;
		const side = (x: { n: number; r: number }) => (x.n ? `${minus(x.r)}R за ${x.n}` : 'не было');
		$('r-stats').replaceChildren(...([
			['Прибыль к убытку', rv.factor === null ? 'без убытков' : nf(rv.factor, 2)], ['Средний плюс', rv.avgWin ? `${minus(rv.avgWin, 2)}R` : 'не было'],
			['Средний минус', rv.avgLoss ? `${minus(rv.avgLoss, 2)}R` : 'не было'], ['Покупки', side(rv.long)], ['Продажи', side(rv.short)], ['Ушло на спред', money(rv.costs.spread)], ['Свопы', rv.costs.swap ? cents(rv.costs.swap) : 'не было'],
		] as const).map(([k, v]) => { const el = document.createElement('div'); el.append(node('dt', k), node('dd', v)); return el; }));
		const how = { stop: 'стоп', target: 'цель', hand: 'рукой', rule: 'лимит', margin: 'маржа' };
		const many = new Set(rv.rows.map(({ t }) => t.pair ?? g!.pair)).size > 1;
		$('r-log').replaceChildren(...rv.rows.map(({ i, t, money: m, tags: tg }) => {
			const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button' });
			b.dataset.trade = String(i); b.disabled = t.i0 === undefined;
			b.append(node('i', `${i + 1}`), node('span', `${many ? `${nameOf(t.pair ?? g!.pair)}: ${verb(t.dir)}` : t.dir > 0 ? 'Покупка' : 'Продажа'}, риск ${nf(t.risk, t.risk % 1 ? 1 : 0)}%, ${how[t.kind]}${t.via ? `, ${t.via === 'limit' ? 'лимитный' : 'стоповый'} ордер` : ''}`), node('strong', `${sgn(m)}`, m < 0 ? 'neg' : 'pos'));
			if (t.parts?.length) b.append(node('em', `частями: ${t.parts.map((x) => `${nf(x.share * 100)}% на ${minus(x.r)}R`).join(', ')}`));
			if (tg.length) b.append(node('small', tg.map((x) => TAGS[x].short).join(', ')));
			li.append(b);
			return li;
		}));
		const all = read<Log[]>(LOG, []), rs = all.flatMap((x) => x.r), clean = all.reduce((q, x) => q + x.clean, 0);
		$('r-all').hidden = all.length < 2;
		if (rs.length) $('r-all').textContent = `За все партии: ${all.length} ${plural(all.length, 'партия', 'партии', 'партий')}, ${rs.length} ${plural(rs.length, 'сделка', 'сделки', 'сделок')}, в среднем ${minus(rs.reduce((q, x) => q + x, 0) / rs.length, 2)}R. Без ошибок ${nf((clean / rs.length) * 100)}% сделок.${rs.length < 100 ? ' Выводы о стратегии делай хотя бы после 100 сделок.' : ''}`;
	}
	const traded = () => { const l = [...new Set([g!.pair, ...g!.trades.map((t) => t.pair ?? g!.pair)])]; return `${nameOf(l[0])}${l.length > 1 ? ` и ещё ${l.length - 1}` : ''}`; };
	const shareName = () => (g?.daily ? 'Поделиться результатом' : 'Бросить вызов другу');
	let link = new URL(canonical);
	async function share() {
		const s = summarize(g!.trades, g!.mode, !!g!.out), btn = $('share'), pct = signed((s.final / START - 1) * 100);
		const cells = g!.trades.map((t, i) => (t.r > 0 ? '🟩' : '🟥') + (i % 10 === 9 ? '\n' : '')).join('').trim();
		const first = g!.daily ? `График дня, ${full(dayNo(g!.daily) * DAY)}, ${traded()}: ${pct}` : g!.mode === 'prop' ? `Проп-челлендж, ${traded()}: ${isPassed(s.final, g!.mode) ? 'пройден' : 'не пройден'}, ${pct}` : `Выживи ${TOTAL} сделок, ${traded()}: ${pct}`;
		const text = `${first}\n${cells}\n${g!.daily ? 'Сегодня у всех один рынок. Попробуй:' : 'Обгони меня на том же рынке:'}`;
		const file = await card?.then((b) => new File([b], 'vyzhivi-30-sdelok.png', { type: 'image/png' })).catch(() => null);
		try {
			if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${text} ${link.href}` });
			if (navigator.share) return await navigator.share({ text, url: link.href });
			await navigator.clipboard.writeText(`${text} ${link.href}`);
			btn.textContent = 'Ссылка скопирована';
		} catch (e) {
			if ((e as Error).name !== 'AbortError') btn.textContent = 'Не вышло. Скачай картинку';
		}
		setTimeout(() => (btn.textContent = shareName()), 2500);
	}
	async function saveCard() {
		const b = await card;
		if (!b) return;
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: 'vyzhivi-30-sdelok.png' });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 5000);
	}

	// ---------- Старт ----------
	const picked = () => root.querySelector<HTMLInputElement>('[name=pair]:checked')?.value ?? 'EURUSD';
	async function enter(pair: string, make: (f: Feed) => Save) {
		const id = ++runId;
		root.classList.add('loading');
		try {
			const f = await getFeed(pair), s = make(f);
			if (s.t === undefined && s.now !== undefined) { // партия прошлой версии: номера 5-минуток вместо времени и одна сделка
				const p = s.pos, e = s.trades.at(-1)?.eq ?? START, at = (i: number) => f.bar(i).t;
				Object.assign(s, { t: at(s.now), starts: s.starts.map(at), pairs: [pair], on: [pair, null], book: p ? [{ ...p, pair, base: e, unit: (e * p.risk) / 100, fee: 0, load: p.risk }] : [], now: undefined, pos: undefined });
			}
			const all = await Promise.all(s.pairs.map(getFeed));
			if (id !== runId) return;
			F.clear(); s.pairs.forEach((k, i) => F.set(k, all[i]));
			feed = F.get(s.on[0])!; g = s; seen = '';
			tune();
			draft = null; each((p) => { p.off = 0; p.scale = null; }); playing = false; busy = false;
			setPhase('play'); wire(); setAct(A);
			D.reset(); newDay();
			store(); refresh(true);
			if (over()) finish();
			else if (!used() && g.segment === 0 && g.t === g.starts[0]) toast('Листай свечи и жди своего момента. Входить не обязательно.');
		} catch (e) {
			console.error(e);
			$('err').hidden = false;
		} finally { root.classList.remove('loading'); }
	}
	/** Новости всех подключённых валют. */
	const tune = () => { const cur = new Set(g!.pairs.flatMap((k) => byId(k)!.cur)); news = NEWS.filter((n) => n.cur.some((c) => cur.has(c))); };
	const start = (mode: Mode, seed: number, pair: string, extra: Partial<Save> = {}) => enter(pair, (f) => {
		const t = f.bar(startOf(f, seed, 0)).t;
		return { v: 2, seed, pair, mode, segment: 0, t, starts: [t], pairs: [pair], on: [pair, null], trades: [], book: [], orders: [], draws: {}, risk: 1, rr: 2, tf: 'H1', spans: [], ...extra };
	});
	function playDaily() {
		const d = today(), was = load(DAILY_KEY);
		if (was?.daily === d) return enter(was.pair, () => was);
		const { seed, pair } = dailyOf(d);
		return start('own', seed, pair, { daily: d });
	}
	function dailyCard() {
		const d = today(), was = load(DAILY_KEY), mine = was?.daily === d ? was : null;
		const done = !!mine && (!!mine.logged || mine.trades.length >= DAILY), e = mine?.trades.at(-1)?.eq ?? START;
		$('day-t').textContent = `График дня: ${nameOf(dailyOf(d).pair)}`;
		$('day-s').textContent = done ? `Сыграно: ${signed((e / START - 1) * 100)}. Завтра новый` : mine ? `Продолжить: ${mine.trades.length} из ${DAILY}` : `${DAILY} сделок, рынок сегодня один для всех`;
		// серия: сколько дней подряд сыгран график дня
		const days = new Set(read<Log[]>(LOG, []).filter((x) => x.daily).map((x) => dayNo(x.d)));
		let k = dayNo(d), run = 0;
		if (!days.has(k)) k--;
		while (days.has(k--)) run++;
		$('day-run').textContent = run > 1 ? `${run} ${plural(run, 'день', 'дня', 'дней')} подряд` : '';
	}
	const newSeed = () => 1 + Math.floor(Math.random() * 999999998);
	function intro() {
		runId++; playing = false;
		setPhase('intro');
		const s = load(), e = s?.trades.at(-1)?.eq ?? START, alive = s && !s.out && !isDead(e, s.mode) && !isPassed(e, s.mode) && s.trades.length < TOTAL;
		dailyCard();
		A.layer = { strokes: [], marks: [] };
		$('resume').hidden = !alive;
		if (alive) $('resume').textContent = `Продолжить: ${nameOf(s.pair)}, ${s.trades.length} из ${TOTAL}`;
		$('invite').hidden = !invited; $('err').hidden = true;
		if (invited) {
			const rv = invited.rival;
			$('invite').textContent = `Тебе бросили вызов: ${nameOf(invited.pair)}, ${MODES[invited.mode].name.toLowerCase()}. ${rv ? `У друга ${signed((rv.final / START - 1) * 100)} за ${rv.n} ${plural(rv.n, 'сделку', 'сделки', 'сделок')}. ` : ''}Рынок начнётся с того же места.`;
			root.querySelector(`[data-act=${invited.mode}]`)!.classList.add('called');
		}
		if (invited) root.querySelector<HTMLInputElement>(`[name=pair][value=${byId(invited.pair)!.id}]`)!.checked = true;
		if (invited && !byId(invited.pair)?.main) $<HTMLDetailsElement>('more').open = true;
		A.tags.replaceChildren(); A.axis.replaceChildren(); A.dots.replaceChildren(); A.levels = []; A.marks = [];
		getFeed(invited?.pair ?? 'EURUSD').then((f) => {
			if (phase !== 'intro') return;
			const i = startOf(f, invited?.seed ?? newSeed(), 0);
			A.chart.set({ candles: f.candles('H4', i).slice(-44), slots: 44, split: 0, levels: [], span: f.pip, orbit: true, snap: true });
		}).catch(() => {});
	}

	// ---------- Ввод ----------
	const begin = (mode: Mode) => {
		const same = invited && byId(invited.pair)!.id === picked(), seed = newSeed(), also = byId(picked())!.also;
		// У многих пар два архива, за разные годы. Какой выпал, видно в ссылке и в конце партии
		return start(mode, same ? invited!.seed : seed, same ? invited!.pair : also && seed % 2 ? also : picked(), same && invited.mode === mode ? { rival: invited.rival } : {});
	};
	function toolsHud() {
		root.querySelectorAll<HTMLElement>('[data-ind]').forEach((b) => b.setAttribute('aria-pressed', String(ind.has(b.dataset.ind as IndicatorId))));
	}
	// ---------- Внешний вид ----------
	function applyLook() {
		each((p) => { p.c2.look(look); p.c3?.look(look); });
		stage.style.setProperty('--bg', look.bg);
		stage.dataset.light = light(look.bg) > 0.5 ? '1' : '';
	}
	function setLook(p: Partial<Look>) {
		look = fixLook({ ...look, ...p }); write(LOOK, look);
		applyLook(); lookHud(); render();
	}
	function lookHud() {
		root.querySelectorAll<HTMLElement>('[data-theme-id]').forEach((b) => b.setAttribute('aria-pressed', String(samePaint(THEMES.find((x) => x.id === b.dataset.themeId)!.look, look))));
		root.querySelectorAll<HTMLInputElement>('[data-look]').forEach((el) => { el.value = String(look[el.dataset.look as keyof Look] ?? 0); });
		for (const [k, v] of [['look-grid', look.showGrid], ['look-edges', look.edges], ['look-fx', look.fx]] as const) $(k).setAttribute('aria-pressed', String(v));
		$('edge-row').hidden = !look.edges;
	}
	root.addEventListener('input', (e) => {
		const el = e.target as HTMLInputElement, k = el.dataset.look as keyof Look | undefined;
		if (el === $('pct') || el === $('pct-n')) { if (el.value) setPct(+el.value); return; }
		if (!k) return;
		if (el.type === 'range') return setLook({ [k]: +el.value });
		// Тень и граница того же цвета, что тело, меняются вместе с ним. Отдельный цвет не трогаем
		const next: Partial<Look> = { [k]: el.value };
		if (k === 'up' || k === 'down') for (const q of (k === 'up' ? ['wickUp', 'edgeUp'] : ['wickDown', 'edgeDown']) as ColorKey[]) if (look[q] === look[k]) next[q] = el.value;
		setLook(next);
	});
	const acts: Record<string, () => void> = {
		market: openMarket, 'market-shut': () => $<HTMLDialogElement>('market').close(), 'close-all': closeAll,
		terminal: () => { playing = false; $<HTMLDialogElement>('term').showModal(); hud(); }, 'term-shut': () => $<HTMLDialogElement>('term').close(),
		sound: () => { toggleSound(); soundHud(); ding('open'); },
		buy: () => propose(1), sell: () => propose(-1), confirm: open, cancel: () => cancel(true), 'at-now': () => { setAt(null); refresh(); }, 'at-price': () => { byPrice(); refresh(); }, take: takeLine,
		'at-': () => { setAt(draft!.at! - atStep()); refresh(); }, 'at+': () => { setAt(draft!.at! + atStep()); refresh(); }, close: () => closeByHand(),
		be: () => { const p = mine(); if (p) { p.stop = p.entry; store(); refresh(); } },
		step: () => { playing = false; step(); },
		play: () => { playing = !playing; draft = null; refresh(); if (playing) run(); },
		speed: () => { speed = speed === 1 ? 3 : speed === 3 ? 8 : 1; $('speed').textContent = `×${speed}`; },
		jump: () => jump(), live: () => { act.off = 0; act.scale = null; render(true); }, auto: () => { act.scale = null; render(); },
		two: () => { two.on = !two.on; write(TWO, two); wire(); hud(); twoHud(); requestAnimationFrame(() => render(true)); if (two.on) toast('Нажми на график, и кнопки сверху поменяют его инструмент и таймфрейм'); },
		look: () => { $<HTMLDialogElement>('tools').close(); lookHud(); $<HTMLDialogElement>('look').showModal(); }, 'look-shut': () => $<HTMLDialogElement>('look').close(),
		'look-grid': () => setLook({ showGrid: !look.showGrid }), 'look-edges': () => setLook({ edges: !look.edges }), 'look-fx': () => setLook({ fx: !look.fx }),
		'look-cam': () => setLook({ turn: null, tilt: NEON.tilt }), 'look-reset': () => setLook({ ...NEON }), news: () => openNews(),
		'stop-': () => { setStop(Math.abs(entryOf() - draft!.stop) * 0.9); refresh(); }, 'stop+': () => { setStop(Math.abs(entryOf() - draft!.stop) * 1.1); refresh(); },
		'rr-': () => { setRr(Math.round((g!.rr - 0.5) * 2) / 2); refresh(); }, 'rr+': () => { setRr(Math.round((g!.rr + 0.5) * 2) / 2); refresh(); },
		view: () => {
			if (!has3d) return;
			flat = !flat; wire();
			try { localStorage.setItem(VIEW, stage.dataset.view!); } catch { /* без сохранения */ }
			viewHud();
			requestAnimationFrame(() => render(true));
		},
		own: () => begin('own'), prop: () => begin('prop'), daily: playDaily,
		tools: () => { toolsHud(); $<HTMLDialogElement>('tools').showModal(); }, 'tools-shut': () => $<HTMLDialogElement>('tools').close(),
		'd-enter': enterDrawn, account,
		resume: () => { const s = load(); if (s) enter(s.pair, () => s); },
		again: () => start(g!.mode, newSeed(), g!.pair), same: () => (g!.daily ? intro() : start(g!.mode, g!.seed, g!.pair, { rival: g!.rival })),
		menu: intro, share, save: saveCard, shut: () => $<HTMLDialogElement>('sheet').close(),
	};
	const viewHud = () => { $('view').textContent = flat ? '3D' : '2D'; $('look-3d').hidden = flat; $('look-view').textContent = flat ? 'Включить 3D' : 'Включить 2D'; $('look-view').hidden = !has3d; };
	const soundHud = () => { $('sound').setAttribute('aria-pressed', String(soundOn())); $('sound').textContent = soundOn() ? 'Звук сделок включён' : 'Звук сделок выключен'; };
	const twoHud = () => $('two').setAttribute('aria-pressed', String(two.on));
	/** Шаг кнопок «плюс» и «минус» у цены ордера: десятая часть стопа, но не мельче пункта. */
	const atStep = () => Math.max(feed.pip, Math.round((Math.abs(entryOf() - draft!.stop) * 0.1) / feed.pip) * feed.pip);
	viewHud(); twoHud(); soundHud();
	$('view').hidden = !has3d;
	root.addEventListener('click', (e) => {
		const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
		if (!b) { if (e.target === $('sheet')) acts.shut(); if (e.target === $('tools') || e.target === $('list') || e.target === $('look') || e.target === $('market') || e.target === $('term')) (e.target as HTMLDialogElement).close(); return; }
		const own = b.closest('.g-pane');
		if (own && phase === 'play' && act !== (own === B.el ? B : A)) { setAct(own === B.el ? B : A); hud(); render(); }
		if (D.click(b)) return;
		if (b.dataset.act) acts[b.dataset.act]();
		else if (b.dataset.tf && g) {
			const tf = b.dataset.tf as Tf;
			if (act === A) { g.tf = tf; store(); } else { two.tf = tf; write(TWO, two); }
			act.off = 0; act.scale = null; refresh(true);
			if (!feed.deep && (tf === 'W' || tf === 'MN')) toast('У этого инструмента история в архиве короткая, свечей мало');
		}
		else if (b.dataset.ind) { const k = b.dataset.ind as IndicatorId; if (!ind.delete(k)) ind.add(k); write(IND, [...ind]); toolsHud(); refresh(); }
		else if (b.dataset.themeId) { const { turn, tilt, body, showGrid, fx } = look; setLook({ ...THEMES.find((x) => x.id === b.dataset.themeId)!.look, turn, tilt, body, showGrid, fx }); }
		else if (b.dataset.order) { $<HTMLDialogElement>('term').close(); editOrder(+b.dataset.order); }
		else if (b.dataset.part) setPct(+b.dataset.part);
		else if (b.dataset.go) { $<HTMLDialogElement>('term').close(); if (!busy) showPair(b.dataset.go); refresh(); }
		else if (b.dataset.add) addPair(b.dataset.add);
		else if (b.dataset.off) dropPair(b.dataset.off);
		else if (b.dataset.shut) closeByHand(posOn(b.dataset.shut), 1);
		else if (b.dataset.drop) { g!.orders = g!.orders.filter((o) => o.id !== +b.dataset.drop!); if (draft?.id === +b.dataset.drop) draft = null; toast('Ордер снят'); store(); refresh(); }
		else if (b.dataset.trade) showTrade(+b.dataset.trade);
		else if (b.dataset.risk && g) { g.risk = +b.dataset.risk; store(); refresh(); }
	});

	// Прокрутка пальцем, масштаб щипком и колесом, перетаскивание стопа и цели
	const canDrag = (l: Level) => (draft ? ['stop', 'target'].includes(l.kind) || (l.kind === 'entry' && draft.at !== null) : mine() ? ['stop', 'target', 'take'].includes(l.kind) : l.kind === 'order');
	function place(line: Line, v: number) {
		const e = entryOf(), d = draft!.dir * (v - e);
		if (line === 'entry') return setAt(v);
		if (line === 'stop') draft!.stop = e - draft!.dir * Math.min(e * 0.2, Math.max(minDist(), -d));
		else draft!.target = e + draft!.dir * Math.max(minDist(), d);
		g!.rr = Math.abs(draft!.target - e) / Math.abs(e - draft!.stop);
	}
	/** Поставленный ордер тянут целиком: стоп и цель едут вместе с ним. */
	function moveOrder(id: number, v: number) {
		const o = g!.orders.find((x) => x.id === id)!, px = price();
		if (Math.abs(v - px) < minAt()) v = px + (v >= px ? 1 : -1) * minAt();
		v = snap(v);
		const d = v - o.at;
		o.at = v; o.stop += d; o.target += d; o.kind = kindAt(o.dir, v, px);
	}
	stage.addEventListener('contextmenu', (e) => e.preventDefault());
	function bind(p: Pane) {
		const { el, touches } = p;
		const gap = () => { const [a, b] = [...touches.values()]; return b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0; };
		const yIn = (e: PointerEvent) => e.clientY - el.getBoundingClientRect().top;
		/** Что понадобится, чтобы двигать цену: видимые цены и сколько цены в одном пикселе. */
		const hold0 = (e: PointerEvent, one: boolean) => {
			const range = p.chart.range(), px = p.chart.yOf(range.lo) - p.chart.yOf(range.hi);
			return { range, perPx: (range.hi - range.lo) / Math.max(1, px), axis: one && e.clientX - el.getBoundingClientRect().left > el.clientWidth - 54, spin: one && e.button === 2 && !flat, turn: look.turn ?? 7, tilt: look.tilt };
		};
		const zoom = (n: number) => { p.slots = Math.round(Math.min(160, Math.max(24, n))); render(true); };
		el.addEventListener('dblclick', () => { if (phase === 'play' && p.scale && !D.aiming()) acts.auto(); });
		el.addEventListener('pointerdown', (e) => {
			if (phase !== 'play' || (e.target as HTMLElement).closest('button')) return;
			if (act !== p) { setAct(p); hud(); ticket(); render(); }
			hot = p; cross = null;
			touches.set(e.pointerId, e); el.setPointerCapture(e.pointerId);
			if (!draft && D.down(e, touches.size)) { $('toast').classList.remove('on'); return; }
			const y = yIn(e), at = (l: Level) => Math.abs(p.chart.yOf(l.v) - y);
			const near = p.levels.filter((l) => canDrag(l) && at(l) < 26).sort((a, b) => at(a) - at(b))[0];
			const line = near && touches.size === 1 && !playing && !busy && !D.aiming() ? (near.kind as Line) : null;
			p.drag = { x: e.clientX, y: e.clientY, off: p.off, line, id: line ? near.id : undefined, slots: p.slots, gap: gap(), grab: line ? p.chart.yOf(near.v) - y : 0, edge: false, moved: touches.size > 1, ...hold0(e, !line && touches.size === 1) };
			if (line) { navigator.vibrate?.(8); $('toast').classList.remove('on'); render(); }
		});
		el.addEventListener('pointermove', (e) => {
			const drag = p.drag;
			if (phase !== 'play') return;
			if (!drag) hot = p;
			if (two.on && e.pointerType === 'mouse' && !e.buttons && p.bars.length) {
				const x = e.clientX - el.getBoundingClientRect().left, [x0] = p.chart.at(0, p.levels[0]?.v ?? price()), [x1] = p.chart.at(1, p.levels[0]?.v ?? price());
				cross = { p, t: p.bars[Math.max(0, Math.min(p.bars.length - 1, p.from + Math.round((x - x0) / (x1 - x0))))].t, v: p.chart.valueAt(yIn(e)) };
				repaint();
			}
			if (!draft && !drag && D.move(e)) return;
			if (!drag || !touches.has(e.pointerId)) return;
			touches.set(e.pointerId, e);
			if (touches.size === 2) { if (drag.gap) zoom((drag.slots * drag.gap) / Math.max(20, gap())); return; }
			if (drag.line) {
				const y = yIn(e) + drag.grab, v = p.chart.valueAt(y), px = price(), q = mine();
				if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
				if (!drag.moved) return;
				drag.edge = y < p.pad[0] || y > el.clientHeight - p.pad[1];
				if (draft) place(drag.line, v);
				else if (drag.line === 'order') moveOrder(drag.id!, v);
				else if (q) {
					// Открытый стоп можно только подтягивать, отодвигать нельзя
					if (drag.line === 'stop') { const s = q.dir > 0 ? Math.min(v, px - feed.spread) : Math.max(v, px + feed.spread); if (q.dir * (s - q.stop) > 0) q.stop = s; }
					else if (q.dir * (v - px) > feed.spread) { if (drag.line === 'target') q.target = v; else if (q.take && (q.target === null || q.dir * (q.target - v) > 0)) q.take.v = v; }
				}
				refresh();
				return;
			}
			const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
			if (Math.hypot(dx, dy) > 8) drag.moved = true;
			if (!drag.moved) return;
			if (drag.spin) { // правая кнопка мыши поворачивает сцену
				setLook({ turn: drag.turn - dx * 0.2, tilt: drag.tilt + dy * 0.15 });
				return;
			}
			if (drag.axis) { // шкала цены справа: тянем вверх или вниз, свечи становятся выше или ниже
				const { lo, hi } = drag.range, m = (lo + hi) / 2, half = ((hi - lo) / 2) * Math.exp(Math.max(-2.5, Math.min(2.5, dy * 0.007)));
				p.scale = { lo: m - half, hi: m + half };
				render(); return;
			}
			// Вверх и вниз график едет только после явного движения, иначе при листании терялся бы масштаб
			if (p.scale || (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx) * 0.7)) p.scale = { lo: drag.range.lo + dy * drag.perPx, hi: drag.range.hi + dy * drag.perPx };
			p.off = Math.max(0, drag.off + dx / (el.clientWidth / p.slots));
			render(true);
		});
		const up = (e: PointerEvent) => {
			if (!touches.delete(e.pointerId)) return;
			if (D.up(e)) return;
			if (!p.drag) return;
			const { line, moved, id } = p.drag, tap = e.type === 'pointerup' && !line && !moved && !touches.size;
			const rest = [...touches.values()][0];
			p.drag = rest ? { ...p.drag, ...hold0(rest, false), x: rest.clientX, y: rest.clientY, off: p.off, line: null, gap: 0, moved: true } : null;
			// Нажал на линию ордера и не потянул: открываем его, чтобы поменять
			if (line === 'order' && !moved && e.type === 'pointerup') return editOrder(id!);
			// Короткое нажатие по графику ставит туда стоп или цель: с какой стороны от входа, та линия и переедет
			if (tap && draft && p.off < 0.5) {
				const v = p.chart.valueAt(yIn(e));
				place(draft.dir * (v - entryOf()) < 0 ? 'stop' : 'target', v);
			}
			if (line || (tap && draft)) { store(); refresh(); } else if (tap && phase === 'play') D.tap(e);
		};
		el.addEventListener('pointerup', up);
		el.addEventListener('pointercancel', up);
		el.addEventListener('pointerleave', () => { D.leave(); if (cross) { cross = null; repaint(); } });
		el.addEventListener('wheel', (e) => {
			if (phase !== 'play') return;
			e.preventDefault();
			if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) { p.off = Math.max(0, p.off - (e.deltaX || e.deltaY) / 12); render(true); } else zoom(p.slots * Math.exp(e.deltaY * 0.0015));
		}, { passive: false });
		new ResizeObserver(() => { render(); if (phase === 'end' && flat && p === A) top(A); }).observe(el);
	}
	$('pct-n').addEventListener('blur', () => hud());
	each(bind);
	addEventListener('keydown', (e) => {
		if (phase !== 'play' || root.querySelector('dialog[open]') || (e.target as HTMLElement).matches('input')) return;
		if (!draft && D.key(e)) return;
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (e.key === 'ArrowRight') { e.preventDefault(); acts.step(); }
		else if (e.key === 'ArrowLeft') { e.preventDefault(); act.off += act.slots / 8; render(true); }
		else if (e.key === ' ' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); acts.play(); }
		else if (e.key === 'Escape' && draft) cancel(false);
	});
	document.addEventListener('visibilitychange', () => { if (document.hidden && playing) { playing = false; hud(); } });
	wire();
	applyLook();
	intro();
	root.classList.add('is-ready');
}
