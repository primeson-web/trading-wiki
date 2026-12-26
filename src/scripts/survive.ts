// Экран игры: терминал, повтор рынка, партии. Ход торговли: src/lib/engine.ts, график: term-chart.ts, заявки: term-order.ts,
// рисование: survive-draw.ts, аналитика: term-dash.ts, список сессий: term-home.ts.
import fedUri from '../data/h10.bin?url&inline';
import fedMeta from '../data/h10.json';
import m1Meta from '../data/m1.json';
import newsData from '../data/news.json';
import { notional } from '../lib/account';
import { format, nextAt, TIMES, TIME_NAMES, ZONES, type Times } from '../lib/clock';
import { EMOJI, GROUPS, restore, TOOLS, toolOf, type Kind } from '../lib/draw';
import { COSTS, Engine, openSave, rulesFor, type Event as Ev, type Rival, type Save } from '../lib/engine';
import { boxOf, defOf, DEFS, fixUses, FORMULA_WORDS, heikin, labelOf, newUse, renko, TYPES, wrong, type Use } from '../lib/indicators';
import { byId, INSTRUMENTS } from '../lib/instruments';
import { BASE, fixLook, light, samePaint, THEMES, type ColorKey, type Look } from '../lib/look';
import { DAY, Feed, fedDaily, isTf, keyOf, minutesOf, MIN, parseTf, startOf, TFS, tfName, toDate, type Bar, type News, type PairMeta, type Tf } from '../lib/replay';
import { dayFloor, DAILY, isDead, isPassed, MODES, START, summarize, TOTAL, type Mode, type Trade } from '../lib/survive';
import { csv } from '../lib/stats';
import { review } from '../lib/review';
import { createDraw, type Scene } from './survive-draw';
import { drawCard, signed } from './survive-card';
import { ding, soundOn, toggleSound } from './survive-sound';
import { countOf, LAYOUTS, type App, type LayoutId, type PaneCfg, type PanelId, type Ws } from './term-app';
import { TermChart, type Flag, type Mark } from './term-chart';
import { analytics, entryForm, side, tradesCsv } from './term-dash';
import { closeMenu, dialog, fill, h, ib, icon, lotsText, menu, minus, money, nf, plural, rows, save, sgn, span, text, toNum, type Item } from './term-dom';
import { propDialog, sessions, setupDialog, type Setup } from './term-home';
import { createOrder, PRESET } from './term-order';

const binUrls = import.meta.glob<string>('../data/m1/*.bin', { query: '?url', import: 'default', eager: true });
const META = m1Meta as PairMeta[], NEWS = newsData as News[];
/** r: результаты сделок, их читает проверка готовности (src/lib/game-trades.ts). */
interface Log { d: string; pair: string; mode: Mode; daily?: boolean; final: number; clean: number; r: number[] }
const KEY = 'pfx-survive', DAILY_KEY = 'pfx-survive-day', LOG = 'pfx-survive-log', LOOK = 'pfx-survive-look', FREE = 'pfx-survive-free', WS = 'pfx-survive-ws';
const SPEEDS = [0.5, 1, 2, 3, 5, 10, 20, 40], STEPS: (Tf | 'sync')[] = ['sync', 'M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D'], MAX_PAIRS = 6;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dayNo = (d: string) => Math.round(Date.parse(d) / 86400000), full = (t: number) => format(t, 'terminal', { day: 'numeric', month: 'long', year: 'numeric' });
/** У всех в этот день один и тот же рынок. */
const dailyOf = (d: string) => { const m = INSTRUMENTS.filter((x) => x.main), n = dayNo(d); return { seed: 700000000 + n * 7919, pair: m[n % m.length].id }; };
function read<T>(key: string, or: T): T { try { return (JSON.parse(localStorage.getItem(key) ?? 'null') as T) ?? or; } catch { return or; } }
let full0 = false;
function write(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); full0 = false; } catch { full0 = true; } }
const nameOf = (p: string) => byId(p)?.name ?? p, metaOf = (p: string) => META.find((m) => m.pair === p)!, late = (p: string) => metaOf(p).t0 > 26500000;
const phone = matchMedia('(max-width: 899px)');
const pane = (pair: string, tf: Tf): PaneCfg => ({ pair, tf, type: 'candles', inds: [], mode: 'lin', invert: false });
function workspace(): Ws {
	const w = read<Partial<Ws>>(WS, {}), base: Ws = { v: 1, layout: '1', panes: [], favTf: ['M1', 'M5', 'M15', 'H1', 'H4', 'D'], favTools: [], favGo: ['london', 'ny', 'day', 'news'], sync: { symbol: true, tf: false, cross: true, time: false }, step: 'sync', speed: 1, right: null, bottom: false, bottomH: 190, tab: 'pos', one: { open: false, edit: true, close: false }, hideBal: false, hidePos: false, hideInd: false, hideDraw: false, zone: 'terminal', times: { ...TIMES }, skip: 0, light: false, presets: [], preset: -1, saved: [], plan: ['Есть причина войти, и я могу её назвать', 'Стоп стоит там, где идея сломана', 'Риск не больше обычного'], tags: ['пробой', 'откат', 'разворот', 'новость', 'на эмоциях'], stop: { trade: true, news: true }, bar: null, news: { big: false, mine: true, chart: true } };
	const out = { ...base, ...w, sync: { ...base.sync, ...w.sync }, one: { ...base.one, ...w.one }, times: { ...TIMES, ...w.times }, stop: { ...base.stop, ...w.stop }, news: { ...base.news, ...w.news } };
	const fix = (l: PaneCfg[] | undefined) => (Array.isArray(l) ? l : []).filter((p) => p && isTf(p.tf)).map((p) => ({ ...pane(p.pair, p.tf), ...p, inds: fixUses(p.inds), type: TYPES.some((t) => t[0] === p.type) ? p.type : 'candles' as const }));
	out.panes = fix(out.panes); out.saved = (Array.isArray(out.saved) ? out.saved : []).map((s) => ({ ...s, panes: fix(s.panes) }));
	if (!LAYOUTS.some((x) => x[0] === out.layout)) out.layout = '1';
	if (!SPEEDS[out.speed]) out.speed = 1;
	out.favTf = out.favTf.filter(isTf);
	for (const [i, tf] of ['H1', 'M15', 'H4', 'M5', 'D', 'M1', 'M30', 'W'].entries()) out.panes[i] ??= pane('EURUSD', tf);
	return out;
}
function decode(uri: string) { return Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer; }
interface Pane { i: number; el: HTMLElement; chart: TermChart; legend: HTMLElement; quick: HTMLElement; subs: HTMLElement; ha: { of: Bar[]; out: Bar[]; box: number } | null }

export function initSurvive(root: HTMLElement) {
	const $ = <T extends HTMLElement = HTMLElement>(k: string) => root.querySelector(`[data-g=${k}]`) as T;
	const ws = workspace(), canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? location.href, q = new URLSearchParams(location.search);
	const invited = /^\d{1,9}$/.test(q.get('s') ?? '') ? { seed: +q.get('s')!, pair: META.some((m) => m.pair === q.get('p')) ? q.get('p')! : 'EURUSD', mode: (q.get('m') === 'prop' ? 'prop' : 'own') as 'own' | 'prop', rival: ((x) => (x && +x[1] >= 1 && +x[1] <= TOTAL ? { n: +x[1], final: +x[2] } : undefined))(/^(\d{1,2})\.(\d{1,7})$/.exec(q.get('r') ?? '')) as Rival | undefined } : null;
	const fed = decode(fedUri), loading = new Map<string, Promise<Feed>>();
	const getFeed = (pair: string) => {
		let f = loading.get(pair);
		if (!f) {
			f = (async () => {
				const r = await fetch(binUrls[`../data/m1/${pair}.bin`]);
				if (!r.ok || !r.body) throw new Error(`${pair}: ${r.status}`);
				const raw = new Uint8Array(await r.arrayBuffer()), zip = raw[0] === 0x1f && raw[1] === 0x8b;
				const buf = zip ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw.buffer;
				return new Feed(metaOf(pair), buf, (before) => fedDaily(fed, fedMeta, byId(pair)!.id, before));
			})();
			f.catch(() => loading.delete(pair));
			loading.set(pair, f);
		}
		return f;
	};

	const F = new Map<string, Feed>();
	let E: Engine, g: Save | null = null, phase: 'intro' | 'play' | 'end' = 'intro', look: Look = fixLook(read<unknown>(LOOK, null));
	let playing = false, runId = 0, timer = 0, toastTimer = 0, news: News[] = [], card: Promise<Blob> | null = null, link = new URL(canonical), opened = Date.now();
	const P: Pane[] = [];
	let act = 0, hot = 0;
	const cfg = (i = act) => ws.panes[i], count = () => countOf(ws.layout), T = () => g!.t, pair = () => cfg().pair;
	const digits = (p: string) => Math.round(Math.log10(metaOf(p).scale));
	const blind = () => !!g && g.mode !== 'free' && phase !== 'end';
	const keep = () => write(WS, ws);
	let storing = 0;
	function store(now = false) {
		clearTimeout(storing);
		const go = () => {
			if (!g) return;
			g.seen = Date.now(); g.on = ws.panes.slice(0, count()).map((p) => p.pair);
			if (g.mode === 'free') { const l = read<Save[]>(FREE, []).filter((s) => s.id !== g!.id); l.unshift(g); write(FREE, l.slice(0, 12)); } else write(g.daily ? DAILY_KEY : KEY, g);
			if (full0) hint('В браузере кончилось место для сохранений. Удали старые сессии или снимки в журнале');
		};
		if (now) go(); else storing = window.setTimeout(go, playing ? 1500 : 250);
	}
	function toast(t: string, kind = '') { const el = $('toast'); el.textContent = t; el.dataset.kind = kind; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = window.setTimeout(() => el.classList.remove('on'), 3800); }
	const told = new Set<string>(), hint = (t: string) => { if (!told.has(t)) toast(t); told.add(t); };
	const sure = (title: string, about: string, yes: string, run: () => void) => { const close = dialog(root, title, [h('p', null, about), h('div', { class: 'duo' }, h('button', { type: 'button', class: 'line', on: { click: () => close() } }, 'Не надо'), h('button', { type: 'button', class: 'sell', on: { click: () => { close(); run(); } } }, yes))]); };

	// ---------- Время словами ----------
	const hm = (t: number) => format(t, ws.zone, { hour: '2-digit', minute: '2-digit' }), wd = (t: number) => format(t, ws.zone, { weekday: 'short' });
	/** Вслепую дат нет: они выдали бы, что будет дальше. */
	function ago(t: number) { const d = Math.floor(T() / DAY) - Math.floor(t / DAY); return d <= 0 ? 'сегодня' : d < 14 ? `${d} дн. назад` : d < 60 ? `${Math.round(d / 7)} нед. назад` : d < 700 ? `${Math.round(d / 30.4)} мес. назад` : `${nf(d / 365.25)} г. назад`; }
	const when = (t: number, long = false) => blind() ? (Math.floor(t / DAY) === Math.floor(T() / DAY) ? hm(t) : `${wd(t)} ${hm(t)}${long ? `, ${ago(t)}` : ''}`) : `${format(t, ws.zone, long ? { day: 'numeric', month: 'short', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })} ${hm(t)}`;
	const tickText = (t: number, w: number, tf: Tf) => {
		if (w < 3 && minutesOf(tf) < 1440) return hm(t);
		if (blind()) return minutesOf(tf) < 1440 ? wd(t) : ago(t);
		return w >= 5 ? format(t, ws.zone, { year: 'numeric' }) : w >= 4 ? format(t, ws.zone, { month: 'short' }) : format(t, ws.zone, { day: 'numeric', ...(minutesOf(tf) >= 1440 ? {} : { month: 'short' }) });
	};
	const barWhen = (t: number, tf: Tf) => minutesOf(tf) >= 1440 ? (blind() ? ago(t) : format(t, 'terminal', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })) : when(t);
	function inTime(t: number) { const m = Math.round((t - T()) * 5) - 1; return m <= 0 ? 'сейчас' : m < 60 ? `через ${m} мин` : m < 1440 ? `через ${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}` : `через ${Math.floor(m / 1440)} ${plural(Math.floor(m / 1440), 'день', 'дня', 'дней')}`; }

	// ---------- Окна графиков ----------
	const mkPane = (i: number): Pane => {
		const el = h('div', { class: 'pane', data: { pane: i } }), legend = h('div', { class: 'c-legend' }), subs = h('div', { class: 'c-subs' }), quick = h('div', { class: 'c-quick' });
		el.append(legend, subs, quick, h('button', { type: 'button', class: 'c-live', data: { act: 'live' }, hidden: true }, 'К текущей цене'));
		$('grid').append(el);
		const chart = new TermChart(el, {
			pick: () => { if (act !== i) { act = i; hot = i; focus(); refresh(); } hot = i; },
			down: (e, n) => { hot = i; return D.down(e, n); }, move: (e) => { if (!e.buttons) hot = i; return D.move(e); }, up: (e) => D.up(e), tap: (e) => D.tap(e), leave: () => D.leave(),
			paint: (c) => { if (!ws.hideDraw && D.busy(cfg(i).pair)) D.paint(c, sceneOf(p)); },
			line: (k, v, done) => O.drag(k, v, done), menu: (x, y, v, t) => ctx(x, y, v, t),
			cross: (t, v) => { legendOf(p); if (ws.sync.cross) for (const o of P.slice(0, count())) if (o !== p) o.chart.setCross(t, cfg(o.i).pair === cfg(i).pair ? v : NaN); },
			view: () => { live(p); if (ws.sync.time) for (const o of P.slice(0, count())) if (o !== p && o.chart.d) { if (chart.live()) { if (!o.chart.live()) o.chart.toLive(); } else o.chart.center((chart.span()[0] + chart.span()[1]) / 2); live(o); } },
			flag: (k) => { ws.right = 'news'; panels(); $('rp').querySelector(`[data-news="${k}"]`)?.scrollIntoView({ block: 'center' }); }, tick: (t, w) => tickText(t, w, cfg(i).tf), when: (t) => barWhen(t, cfg(i).tf),
		});
		const p: Pane = { i, el, chart, legend, quick, subs, ha: null };
		chart.look = look; el.classList.add('on');
		return p;
	};
	const live = (p: Pane) => { p.el.querySelector<HTMLElement>('.c-live')!.hidden = p.chart.live(); };
	function layout() {
		const n = count();
		while (P.length < n) P.push(mkPane(P.length));
		P.forEach((p, i) => { p.el.hidden = i >= n; });
		$('grid').dataset.l = ws.layout;
		if (act >= n) act = 0;
		if (hot >= n) hot = act;
		for (let i = 0; i < n; i++) if (!F.has(cfg(i).pair)) cfg(i).pair = g!.pairs[0];
		focus(); topbar();
	}
	/** Другое окно стало главным. */
	function focus() { P.forEach((p, i) => p.el.classList.toggle('act', i === act && count() > 1)); if (g) { D.use(pair()); O.follow(); topbar(); panels(); } }
	const sceneOf = (p: Pane): Scene => {
		const c = cfg(p.i), f = F.get(c.pair)!;
		return { pair: c.pair, mine: c.pair === pair(), chart: p.chart, el: p.chart.plot, hot: p.i === hot, canvas: p.chart.base, over: p.chart.over, bars: p.chart.d?.bars ?? [], slots: p.chart.w / p.chart.space, tf: c.tf, pip: f.pip, min: E.spread(c.pair) * 4, bg: look.bg, price: (v) => p.chart.label(v), when: (t) => (t <= T() ? barWhen(t, c.tf) : blind() ? inTime(t) : barWhen(t, c.tf)),
			exact(b, high) { // минута, на которой внутри свечи была вершина. Только из уже прошедших
				const k = keyOf(c.tf, b.t), now = E.now(c.pair); let i = f.find(b.t);
				if (minutesOf(c.tf) >= 1440 && b.t * 5 < f.meta.t0) return b.t;
				for (; i <= now && keyOf(c.tf, f.time(i)) === k; i++) { const x = f.bar(i); if (high ? x.h >= b.h : x.l <= b.l) return x.t; }
				return b.t;
			} };
	};
	const D = createDraw({
		root, stage: $('mid'), scene: () => sceneOf(P[Math.min(hot, P.length - 1)]),
		list: (k) => (g && phase === 'play' ? g.draws[k ?? pair()] ?? [] : []), save(l) { g!.draws[pair()] = l; if (!D.held()) store(); },
		render: () => { for (const p of P.slice(0, count())) p.chart.drawOver(); }, repaint: () => { for (const p of P.slice(0, count())) p.chart.drawOver(); }, toast,
		busyAt: (y) => P[hot].chart.busyAt(y), goTo: (t) => { P[act].chart.center(t); live(P[act]); }, zoomTo: (a, b) => { P[hot].chart.fit(a, b); live(P[hot]); },
		pick: () => pause(), changed: () => { toolbar(); if (ws.right === 'objects') D.objects(); },
	});
	const range = () => { const f = F.get(pair())!, l = f.candles(cfg().tf, E.now(pair())).slice(-15, -1); return l.reduce((a, b) => a + b.h - b.l, 0) / Math.max(1, l.length) || f.pip * 10; };
	const app: App = { root, E: () => E, g: () => g!, ws, keep, store, refresh: () => refresh(), toast, pair, name: nameOf, digits, range, blind, when, panel, goTo(k, t) { if (cfg().pair !== k) setPair(k); P[act].chart.center(t); live(P[act]); }, pause: () => pause(), shot: snapshot, ding };
	const O = createOrder(app);

	function flagsOf(p: string): Flag[] {
		if (!ws.news.chart) return [];
		const seen = new Map<string, Flag>(), tf = cfg().tf, cur = byId(p)!.cur;
		for (const n of news) if (n.t <= T() + MIN && n.cur.some((c) => cur.includes(c))) seen.set(`${keyOf(tf, n.t)}`, { t: n.t, color: n.planned ? '#4a8dff' : '#f0a43a', key: String(n.t), text: n.planned ? 'Н' : '!' });
		return [...seen.values()];
	}
	const SESS = () => (['asia', 'london', 'ny'] as const).map((k) => ({ k, from: ((ws.times[k] + 420) % 1440) / 60, to: ((ws.times[k] + 420 + (k === 'asia' ? 420 : 540)) % 1440) / 60 }));
	function render() {
		if (!g || phase !== 'play') return;
		for (const p of P.slice(0, count())) {
			const c = cfg(p.i), f = F.get(c.pair)!, now = E.now(c.pair), real = f.candles(c.tf, now);
			let bars = real;
			if (c.type === 'ha') bars = heikin(real);
			else if (c.type === 'renko') { if (!p.ha || p.ha.of[0]?.t !== real[0]?.t) p.ha = { of: real, out: [], box: boxOf(real, f.pip) }; bars = renko(real, p.ha.box); if (!bars.length) bars = real; }
			const marks: Mark[] = [], links: { a: Mark; b: Mark }[] = [];
			if (!ws.hidePos) {
				for (const t of g.trades) if ((t.pair ?? g.pair) === c.pair && t.entry !== undefined) { const col = t.r > 0 ? '#22a884' : '#e5484d', a: Mark = { t: t.t0, v: t.entry, dir: t.dir, color: t.dir > 0 ? '#4a8dff' : '#f0a43a' }, b: Mark = { t: t.t1, v: t.exit!, dir: 0, color: col }; marks.push(a, b, ...(t.parts ?? []).map((x): Mark => ({ t: x.t, v: x.price, dir: 0, color: x.r > 0 ? '#22a884' : '#e5484d' }))); links.push({ a, b }); }
				for (const x of E.on(c.pair)) marks.push({ t: x.t0, v: x.entry, dir: x.dir, color: x.dir > 0 ? '#4a8dff' : '#f0a43a' }, ...(x.parts ?? []).map((y): Mark => ({ t: y.t, v: y.price, dir: 0, color: y.r > 0 ? '#22a884' : '#e5484d' })));
			}
			p.chart.mode = c.mode; p.chart.invert = c.invert;
			p.chart.set({ pair: c.pair, tf: c.tf, type: c.type, bars, real, uses: ws.hideInd ? [] : c.inds, lines: O.lines(c.pair), marks, links, flags: flagsOf(c.pair), now: T(), last: f.close(now), digits: digits(c.pair), pip: f.pip, title: nameOf(c.pair), blind: blind(), sessions: SESS() });
			legendOf(p); live(p); quickOf(p);
		}
	}
	/** Подпись окна: инструмент, свеча под курсором, индикаторы. */
	function legendOf(p: Pane) {
		const d = p.chart.d; if (!d) return;
		const c = cfg(p.i), { i, b, p: was } = p.chart.hover(), key = `${c.inds.map((u) => `${u.uid}${labelOf(u)}${u.hide}${u.pane}`)}|${ws.hideInd}|${phone.matches}`;
		if (p.legend.dataset.key !== key) {
			p.legend.dataset.key = key;
			const row = (u: Use) => h('div', { class: `lg-i ${u.hide ? 'off' : ''}`, data: { uid: u.uid } }, h('span', null, labelOf(u)), h('b'), ib(u.hide ? 'hide' : 'eye', u.hide ? 'Показать' : 'Скрыть', 'ind-eye', { data: { uid: u.uid, pane: p.i } }), ib('gear', 'Настроить', 'ind-set', { data: { uid: u.uid, pane: p.i } }), ib('close', 'Убрать', 'ind-del', { data: { uid: u.uid, pane: p.i } }));
			const own = (u: Use) => (u.pane ?? defOf(u.id).pane) === 'own', l = ws.hideInd ? [] : c.inds;
			fill(p.legend, h('div', { class: 'lg-h' }, h('button', { type: 'button', data: { act: 'symbol', pane: p.i } }), h('span', { class: 'ohlc' })), l.filter((u) => !own(u) || u.hide).map(row));
			fill(p.subs, l.filter((u) => own(u) && !u.hide).map(row));
		}
		const head = p.legend.firstElementChild!, f = d.digits;
		text(head.children[0], `${d.title}, ${tfName(c.tf)}`);
		if (b) { const ch = was ? b.c - was.c : b.c - b.o; text(head.children[1], phone.matches && count() > 1 ? '' : `${phone.matches || count() > 3 ? '' : `Откр ${b.o.toFixed(f)}  Макс ${b.h.toFixed(f)}  Мин ${b.l.toFixed(f)}  Закр `}${b.c.toFixed(f)}  ${minus((ch / (was?.c ?? b.o)) * 100, 2)}%`, b.c - b.o); }
		for (const el of [...p.legend.querySelectorAll<HTMLElement>('.lg-i'), ...p.subs.querySelectorAll<HTMLElement>('.lg-i')]) {
			const u = c.inds.find((x) => x.uid === +el.dataset.uid!); if (!u || u.hide || u.id === 'sess') continue;
			const v = p.chart.values(u), n = p.chart.digitsOf(u);
			const out = el.querySelector('b')!, parts = defOf(u.id).plots.filter((x) => v[x.k] && !u.style[x.k]?.off).map((x) => ({ c: u.style[x.k]?.color ?? x.color, s: Number.isFinite(v[x.k][i]) ? v[x.k][i].toFixed(n) : '' })).filter((x) => x.s);
			rows(out, parts, (x) => x.c, (x) => h('i', { style: `color:${x.c}` }), (el2, x) => text(el2, x.s));
			if (el.parentElement === p.subs) el.style.top = `${p.chart.topOf(u) + 3}px`;
		}
	}
	function quickOf(p: Pane) {
		const on = p.i === act && !phone.matches && !O.draft();
		p.quick.hidden = !on; if (!on) return;
		if (!p.quick.childElementCount) fill(p.quick, h('button', { type: 'button', class: 'sell', data: { act: 'qsell' }, title: 'Продать (Alt+Shift+Q)' }, h('b'), 'Продать'), h('button', { type: 'button', class: 'q-size', data: { act: 'qsize' }, title: 'Объём и заготовка' }), h('button', { type: 'button', class: 'buy', data: { act: 'qbuy' }, title: 'Купить (Alt+Q)' }, h('b'), 'Купить'));
		const k = pair(), f = digits(k), [s, z, b] = p.quick.children, px = E.price(k);
		text(s.firstElementChild!, px.toFixed(f)); text(b.firstElementChild!, (px + E.spread(k)).toFixed(f)); text(z, sizeText());
	}
	const sizeText = () => { const { k, v } = g!.size; return k === 'risk' ? `${nf(v, v % 1 ? 1 : 0)}%` : k === 'usd' ? money(v) : `${lotsText(v)} л`; };

	// ---------- Верхняя панель и инструменты ----------
	function topbar() {
		if (!g) return;
		const c = cfg(), fav = [...new Set([...ws.favTf, c.tf])].sort((a, b) => minutesOf(a) - minutesOf(b));
		text($('tb-sym').lastElementChild!, nameOf(c.pair));
		fill($('tb-tf'), (phone.matches ? [c.tf] : fav).map((t) => h('button', { type: 'button', data: phone.matches ? { act: 'tf-menu' } : { tf: t }, 'aria-pressed': t === c.tf }, tfName(t))), phone.matches ? null : ib('down', 'Все таймфреймы', 'tf-menu', { class: 'sm' }));
		text($('tb-type').lastElementChild!, TYPES.find((t) => t[0] === c.type)![1]);
	}
	const EXTRA: Record<string, number> = {};
	function toolbar() {
		const cur = D.tool(), box = $('lt'), fav = ws.favTools.filter((k) => TOOLS.some((t) => t.id === k)) as Kind[], tb = (k: Kind) => h('button', { type: 'button', class: 'ib', title: toolOf(k).name, 'aria-label': toolOf(k).name, 'aria-pressed': cur === k, data: { tool: k } }, icon('', toolOf(k).icon));
		const hid = ws.hideDraw || ws.hideInd || ws.hidePos, list = g?.draws[pair()] ?? [];
		fill(box, h('button', { type: 'button', class: 'ib', title: 'Курсор (Esc)', 'aria-label': 'Курсор', 'aria-pressed': !cur, data: { act: 'cursor' } }, icon('cursor')), fav.map(tb), fav.length ? h('hr') : null,
			GROUPS.map((x) => { const l = TOOLS.filter((t) => t.g === x.id), t = l[EXTRA[x.id] ?? 0], on = !!cur && toolOf(cur).g === x.id; return h('button', { type: 'button', class: 'ib grp', title: x.name, 'aria-label': x.name, 'aria-pressed': on, data: { group: x.id } }, icon('', (on ? toolOf(cur!) : t).icon)); }), h('hr'),
			tb('measure'), ib('zoom', 'Приблизить выбранное', 'd-zoom'), ib('magnet', 'Магнит: точки прилипают к ценам свечи', 'd-magnet', { 'aria-pressed': D.pref.magnet, data: { act: 'd-magnet', g: 'd-magnet' } }), ib('again', 'Рисовать несколько подряд', 'd-again', { 'aria-pressed': D.pref.again, data: { act: 'd-again', g: 'd-again' } }), ib('lock', 'Закрепить все рисунки', 'd-lockall', { 'aria-pressed': list.length > 0 && list.every((o) => o.lock) }), ib(hid ? 'hide' : 'eye', 'Скрыть или показать', 'hide-menu', { 'aria-pressed': hid }), ib('trash', 'Убрать', 'wipe-menu'));
	}
	const hideMenu = (at: HTMLElement) => menu(root, at, () => ([['hideDraw', 'Рисунки'], ['hideInd', 'Индикаторы'], ['hidePos', 'Сделки и ордера']] as const).map(([k, n]): Item => ({ name: `${ws[k] ? 'Показать' : 'Скрыть'}: ${n.toLowerCase()}`, icon: ws[k] ? 'eye' : 'hide', on: ws[k], keep: true, run: () => { ws[k] = !ws[k]; keep(); toolbar(); refresh(); } })).concat({ name: ws.hideDraw && ws.hideInd && ws.hidePos ? 'Показать всё' : 'Скрыть всё', icon: 'layers', run: () => { const v = !(ws.hideDraw && ws.hideInd && ws.hidePos); ws.hideDraw = ws.hideInd = ws.hidePos = v; keep(); toolbar(); refresh(); } }));
	const wipeMenu = (at: HTMLElement) => menu(root, at, [{ name: `Рисунки: ${(g!.draws[pair()] ?? []).length}`, icon: 'pencil', run: () => D.click(h('button', { data: { act: 'd-wipe' } })) }, { name: `Индикаторы: ${cfg().inds.length}`, icon: 'ind', run: () => { cfg().inds = []; keep(); refresh(); } }]);
	const groupMenu = (at: HTMLElement, id: string) => menu(root, at, () => [{ head: GROUPS.find((x) => x.id === id)!.name }, ...TOOLS.filter((t) => t.g === id).map((t, i): Item => ({ name: t.name, path: t.icon, on: D.tool() === t.id, hint: HOT[t.id], run: () => { EXTRA[id] = i; if (t.id === 'emoji') return emojiMenu(at); if (D.tool() !== t.id) D.take(t.id); }, star: { on: ws.favTools.includes(t.id), run: () => { ws.favTools = ws.favTools.includes(t.id) ? ws.favTools.filter((x) => x !== t.id) : [...ws.favTools, t.id]; keep(); setTimeout(toolbar); } } }))]);
	const emojiMenu = (at: HTMLElement) => { const b = menu(root, at, [], 'emoji'); b?.append(...EMOJI.map((x) => h('button', { type: 'button', on: { click: () => { closeMenu(); D.setEmoji(x); } } }, x))); };
	const HOT: Record<string, string> = { trend: 'Alt+T', hline: 'Alt+H', hray: 'Alt+J', vline: 'Alt+V', cross: 'Alt+C', fib: 'Alt+F', rect: 'Alt+Shift+R', measure: 'Shift+мышь' };

	// ---------- Смена инструмента, таймфрейма, вида ----------
	function setPair(k: string, i = act) { const all = ws.sync.symbol && count() > 1 ? P.slice(0, count()).map((p) => p.i) : [i]; for (const n of all) { cfg(n).pair = k; P[n].ha = null; } if (O.draft() && O.draft()!.pair !== pair()) O.cancel(); keep(); D.use(pair()); topbar(); refresh(); store(); }
	function setTf(tf: Tf, i = act) { for (const n of ws.sync.tf && count() > 1 ? P.slice(0, count()).map((p) => p.i) : [i]) { cfg(n).tf = tf; P[n].ha = null; } keep(); topbar(); refresh(); replayHud(); if (!F.get(pair())!.deep && (tf === 'W' || tf === 'MN')) hint('У этого инструмента история в архиве короткая, свечей мало'); }
	const tfMenu = (at: HTMLElement) => menu(root, at, () => [{ head: 'Таймфреймы. Звезда выносит наверх' }, ...[...new Set([...TFS.map((x) => x.id), ...ws.favTf])].sort((a, b) => minutesOf(a) - minutesOf(b)).map((t): Item => ({ name: tfName(t), on: cfg().tf === t, run: () => setTf(t), star: { on: ws.favTf.includes(t), run: () => { ws.favTf = ws.favTf.includes(t) ? ws.favTf.filter((x) => x !== t) : [...ws.favTf, t]; keep(); topbar(); } } })), { line: true }, { name: 'Свой таймфрейм', icon: 'plus', hint: 'набери число', run: () => askTf() }], 'tfs');
	function askTf(first = '') {
		const el = h('input', { type: 'text', value: first, placeholder: '7, 90, 6h, 1d', 'aria-label': 'Таймфрейм' }), about = h('p', { class: 'mute' }), show = () => { const t = parseTf(el.value); about.textContent = t ? `Откроется ${tfName(t)}` : 'Число это минуты. Часы: 2h или 2ч, день: 1d, неделя: 1w, месяц: 1mo'; return t; };
		const go = () => { const t = show(); if (t) { close(); setTf(t); } }, close = dialog(root, 'Сменить таймфрейм', [el, about, h('button', { type: 'button', class: 'buy', on: { click: go } }, 'Открыть')], { class: 'small' });
		el.addEventListener('input', show); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); show(); el.focus(); el.setSelectionRange(9, 9);
	}
	const typeMenu = (at: HTMLElement) => menu(root, at, TYPES.map(([k, n]): Item => ({ name: n, on: cfg().type === k, run: () => { cfg().type = k; P[act].ha = null; keep(); topbar(); refresh(); } })));
	const layoutMenu = (at: HTMLElement) => menu(root, at, () => [
		{ head: 'Сколько графиков' }, ...LAYOUTS.filter((x) => !phone.matches || x[2] <= 2).map(([k, n, c]): Item => ({ name: n, hint: String(c), on: ws.layout === k, run: () => { ws.layout = k; keep(); layout(); refresh(); } })), { line: true }, { head: 'Менять во всех окнах сразу' },
		...([['symbol', 'Инструмент'], ['tf', 'Таймфрейм'], ['cross', 'Перекрестие'], ['time', 'Прокрутка по времени']] as const).map(([k, n]): Item => ({ name: n, on: ws.sync[k], keep: true, run: () => { ws.sync[k] = !ws.sync[k]; keep(); } })), { line: true }, { head: 'Свои раскладки' },
		{ name: 'Сохранить эту', icon: 'plus', hint: 'Ctrl+S', run: saveLayout }, ...ws.saved.map((s, i): Item => ({ name: s.name, icon: 'layout', run: () => { ws.layout = s.layout; ws.panes = [...structuredClone(s.panes), ...ws.panes.slice(s.panes.length)]; keep(); layout(); refresh(); }, star: { on: false, run: () => { ws.saved.splice(i, 1); keep(); } } })),
	], 'lay');
	function saveLayout() { const el = h('input', { type: 'text', maxLength: 40, value: `${LAYOUTS.find((x) => x[0] === ws.layout)![1]}, ${ws.panes.slice(0, count()).map((p) => tfName(p.tf)).join(' ')}`, 'aria-label': 'Имя раскладки' }); const close = dialog(root, 'Сохранить раскладку', [h('p', { class: 'mute' }, 'Запомнит число графиков, таймфреймы, индикаторы и вид. В меню звезда рядом с раскладкой удаляет её.'), el, h('button', { type: 'button', class: 'buy', on: { click: () => { ws.saved = [...ws.saved.filter((s) => s.name !== el.value), { name: el.value.trim() || 'Моя', layout: ws.layout, panes: structuredClone(ws.panes.slice(0, count())) }].slice(-12); keep(); close(); toast('Раскладка сохранена'); } } }, 'Сохранить')], { class: 'small' }); el.select(); }

	// ---------- Индикаторы ----------
	function indDialog() {
		const list = h('ul', { class: 'inds' }), find = h('input', { type: 'search', placeholder: 'Найти: RSI, средняя, канал', 'aria-label': 'Поиск индикатора' });
		const draw = () => { const s = find.value.trim().toLowerCase(); fill(list, DEFS.filter((d) => !s || `${d.name} ${d.short} ${d.about}`.toLowerCase().includes(s)).map((d) => { const n = cfg().inds.filter((u) => u.id === d.id).length; return h('li', null, h('button', { type: 'button', on: { click: () => { if (cfg().inds.length >= 12) return toast('На одном графике до 12 индикаторов'); const u = newUse(d.id, Math.max(0, ...cfg().inds.map((x) => x.uid)) + 1); cfg().inds.push(u); keep(); refresh(); draw(); if (d.id === 'own') { close(); indSet(u, act); } } } }, h('b', null, d.name), h('small', null, d.about)), n ? h('em', null, `на графике: ${n}`) : null); })); };
		find.addEventListener('input', draw);
		const close = dialog(root, 'Индикаторы', [find, list], { class: 'big' }); draw(); if (!phone.matches) find.focus();
	}
	function indSet(u: Use, i: number) {
		const d = defOf(u.id), up = () => { keep(); refresh(); }, tabs = h('div', { class: 'grid2' }), look0 = h('div', { class: 'styles' });
		fill(tabs, d.params.map((x) => h('label', { class: 'fld' }, h('span', null, x.name), h('input', { type: 'number', min: x.min, max: x.max, step: x.step ?? 1, value: String(u.p[x.k]), on: { input: (e: Event) => { const v = +(e.target as HTMLInputElement).value; if (Number.isFinite(v) && v >= x.min && v <= x.max) { u.p[x.k] = x.step ? v : Math.round(v); up(); } } } }))));
		fill(look0, d.plots.map((p) => { const st = (u.style[p.k] ??= {}); return h('div', null, h('label', null, h('input', { type: 'checkbox', checked: !st.off, on: { change: (e: Event) => { st.off = !(e.target as HTMLInputElement).checked; up(); } } }), p.name), h('input', { type: 'color', value: st.color ?? p.color, 'aria-label': `Цвет: ${p.name}`, on: { input: (e: Event) => { st.color = (e.target as HTMLInputElement).value; up(); } } }), h('select', { 'aria-label': `Толщина: ${p.name}`, on: { change: (e: Event) => { st.w = +(e.target as HTMLSelectElement).value; up(); } } }, [1, 1.5, 2, 3, 4].map((w) => h('option', { value: w, selected: (st.w ?? p.w ?? 1.5) === w }, `${nf(w, w % 1 ? 1 : 0)} px`))), h('select', { 'aria-label': `Линия: ${p.name}`, on: { change: (e: Event) => { st.dash = +(e.target as HTMLSelectElement).value; up(); } } }, ['сплошная', 'штрихи', 'точки'].map((n, k) => h('option', { value: k, selected: (st.dash ?? p.dash ?? 0) === k }, n)))); }));
		const mins = [[0, 'любого'], ...TFS.map((x) => [minutesOf(x.id), x.name])] as [number, string][], sel = (cur: number | undefined, set: (v?: number) => void, none: string) => h('select', { on: { change: (e: Event) => { const v = +(e.target as HTMLSelectElement).value; set(v || undefined); up(); } } }, mins.map(([v, n]) => h('option', { value: v, selected: (cur ?? 0) === v }, v ? n : none)));
		const err = h('p', { class: 'err' }), code = u.id === 'own' ? h('div', null, h('p', { class: 'mute' }, `Напиши формулу. Точка с запятой начинает новую линию, всего до трёх. Слова: ${FORMULA_WORDS.join(', ')}.`), h('textarea', { class: 'code', rows: 5, spellcheck: false, 'aria-label': 'Формула', value: u.text ?? '', on: { input: (e: Event) => { const v = (e.target as HTMLTextAreaElement).value; err.textContent = wrong(v); if (!err.textContent) { u.text = v; up(); } } } }), err, h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: u.pane === 'main', on: { change: (e: Event) => { u.pane = (e.target as HTMLInputElement).checked ? 'main' : 'own'; up(); } } }), h('i'), h('span', null, 'Рисовать прямо на цене'))) : null;
		dialog(root, d.name, [code, d.params.length ? h('h4', null, 'Настройки') : null, tabs, h('h4', null, 'Вид'), look0, h('h4', null, 'На каких таймфреймах показывать'), h('div', { class: 'row' }, 'от', sel(u.from, (v) => { u.from = v; }, 'любого'), 'до', sel(u.to, (v) => { u.to = v; }, 'любого')), h('div', { class: 'row' }, h('button', { type: 'button', class: 'mini', on: { click: (e: Event) => { const x = newUse(u.id, u.uid); u.p = x.p; u.style = {}; u.from = u.to = undefined; up(); (e.target as HTMLElement).closest('dialog')!.close(); indSet(u, i); } } }, 'Сбросить'), h('button', { type: 'button', class: 'mini', on: { click: (e: Event) => { cfg(i).inds = cfg(i).inds.filter((x) => x !== u); up(); (e.target as HTMLElement).closest('dialog')!.close(); } } }, 'Убрать с графика'))]);
	}

	// ---------- Инструменты ----------
	const peer = (x: (typeof INSTRUMENTS)[number], base = g!.pairs[0]) => [x.id, x.also].find((k) => k && META.some((m) => m.pair === k) && late(k) === late(base));
	function market(i = act) {
		const find = h('input', { type: 'search', placeholder: 'Найти инструмент', 'aria-label': 'Поиск инструмента' }), list = h('ul', { class: 'inds' });
		const draw = () => { const s = find.value.trim().toLowerCase(), all = INSTRUMENTS.map((x) => ({ x, k: peer(x) })), off = all.filter((z) => !z.k); fill(list, all.filter((z) => z.k && (!s || `${z.x.name} ${z.x.id} ${z.x.note}`.toLowerCase().includes(s))).map(({ x, k }) => { const here = g!.pairs.includes(k!); return h('li', null, h('button', { type: 'button', on: { click: () => { close(); addPair(k!, i); } } }, h('b', null, x.name), h('small', null, x.note)), h('em', null, here ? E.price(k!).toFixed(digits(k!)) : 'добавить')); }), off.length ? h('p', { class: 'mute' }, `Нет котировок за этот период: ${off.map((z) => z.x.name).join(', ')}.`) : null); };
		find.addEventListener('input', draw);
		const close = dialog(root, 'Инструменты', [h('p', { class: 'mute' }, `Часы и счёт у всех общие. В одной сессии до ${MAX_PAIRS} инструментов.`), find, list], { class: 'big' }); draw(); if (!phone.matches) find.focus();
	}
	async function addPair(k: string, i = act) {
		if (!g!.pairs.includes(k)) {
			if (g!.pairs.length >= MAX_PAIRS) return toast(`В одной сессии до ${MAX_PAIRS} инструментов. Убери лишний в списке справа`);
			const id = runId; root.classList.add('loading');
			try { const f = await getFeed(k); if (id !== runId || !g) return; F.set(k, f); g.pairs.push(k); tune(); } catch { return toast('Котировки не загрузились. Проверь интернет и попробуй ещё раз'); } finally { root.classList.remove('loading'); }
		}
		setPair(k, i);
	}
	function dropPair(k: string) { if (E.on(k).length || g!.orders.some((o) => o.pair === k)) return toast('На этом инструменте есть сделка или ордер'); if (g!.pairs.length < 2) return; g!.pairs = g!.pairs.filter((x) => x !== k); for (const p of ws.panes) if (p.pair === k) p.pair = g!.pairs[0]; tune(); keep(); layout(); store(); refresh(); }
	/** Новости всех подключённых валют. */
	const tune = () => { const cur = new Set(g!.pairs.flatMap((k) => byId(k)!.cur)); news = NEWS.filter((n) => n.cur.some((c) => cur.has(c))); };

	// ---------- Правая панель ----------
	const PANELS: [PanelId, string, string][] = [['order', 'Заявка', 'order'], ['watch', 'Список инструментов', 'list'], ['objects', 'Рисунки и индикаторы', 'layers'], ['journal', 'Журнал', 'book'], ['news', 'Новости', 'news'], ['plan', 'План сделки', 'check']];
	function panel(id: PanelId | null) { if (ws.right === 'order' && id !== 'order' && O.draft()) O.cancel(); ws.right = id; if (id && phone.matches) sheet(false); keep(); panels(); }
	let shown: PanelId | null | undefined;
	function panels() {
		if (!g) return;
		const id = ws.right, box = $('rp'); root.dataset.right = id ?? '';
		root.querySelectorAll<HTMLElement>('[data-panel]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.panel === id)));
		if (!id) { shown = id; box.replaceChildren(); return; }
		const body = shown === id ? box.querySelector<HTMLElement>('.rp-b')! : h('div', { class: 'rp-b' });
		if (shown !== id) { fill(box, h('header', null, h('h3', null, PANELS.find((x) => x[0] === id)![1]), h('button', { type: 'button', class: 'ib', title: 'Закрыть', 'aria-label': 'Закрыть панель', data: { act: 'panel-shut' } }, icon('close'))), body); shown = id; body.dataset.p = id; if (id === 'order') body.append(O.box); }
		if (id === 'watch') watch(body);
		if (id === 'objects') objects(body);
		if (id === 'journal') journal(body);
		if (id === 'news') newsPanel(body);
		if (id === 'plan') planPanel(body);
	}
	const plOf = (k: string) => E.on(k).reduce((a, p) => a + E.pl(p), 0);
	const dayOpen = (k: string) => { const f = F.get(k)!, d = f.candles('D', E.now(k)); return d.at(-2)?.c ?? d.at(-1)!.o; };
	function watch(box: HTMLElement) {
		if (!box.childElementCount) fill(box, h('ul', { class: 'wl' }), h('button', { type: 'button', class: 'mini', data: { act: 'symbol' } }, '+ Добавить инструмент'), h('p', { class: 'mute' }, 'Shift+пробел показывает следующий. Процент считается от закрытия прошлого дня.'));
		rows(box.firstElementChild as HTMLElement, g!.pairs, (k) => k, (k) => h('li', null, h('button', { type: 'button', data: { show: k } }, h('b', null, nameOf(k)), h('span'), h('em'), h('small')), h('button', { type: 'button', class: 'ib', title: 'Убрать из сессии', 'aria-label': `Убрать ${nameOf(k)}`, data: { off: k } }, icon('close'))), (el, k) => { const [, px, ch, sm] = el.firstElementChild!.children, v = E.price(k), c = (v / dayOpen(k) - 1) * 100, n = E.on(k).length; el.classList.toggle('on', k === pair()); text(px, v.toFixed(digits(k))); text(ch, `${minus(c, 2)}%`, c); text(sm, E.shut(k) ? 'биржа закрыта' : n ? sgn(plOf(k)) : `спред ${nf(E.spread(k) / F.get(k)!.pip, 1)} п.`, n ? plOf(k) : 0); });
	}
	function objects(box: HTMLElement) {
		if (!box.childElementCount) fill(box, h('h4', null, 'Индикаторы'), h('ul', { class: 'objs', data: { g: 'obj-inds' } }), h('h4', null, 'Рисунки'), h('p', { class: 'mute', data: { g: 'objs-none' } }, 'Здесь появится всё, что ты нарисуешь на этом инструменте.'), h('ul', { class: 'objs', data: { g: 'objs' } }));
		const l = cfg().inds;
		fill($('obj-inds'), l.length ? l.map((u) => h('li', null, h('button', { type: 'button', class: 'o-name', data: { act: 'ind-set', uid: u.uid, pane: act } }, icon('ind'), labelOf(u)), ib(u.hide ? 'hide' : 'eye', 'Скрыть или показать', 'ind-eye', { data: { uid: u.uid, pane: act } }), ib('trash', 'Убрать', 'ind-del', { data: { uid: u.uid, pane: act } }))) : h('p', { class: 'mute' }, 'Индикаторов нет.'));
		D.objects();
	}
	let jKey = '';
	function journal(box: HTMLElement) {
		const key = `${g!.trades.length}|${g!.book.map((p) => p.id)}`; if (box.childElementCount && jKey === key) return; jKey = key;
		const last = g!.trades.map((t, i) => ({ t, i })).slice(-30).reverse();
		fill(box, g!.book.map((p) => h('section', { class: 'blk' }, h('h4', null, `Открыта: ${nameOf(p.pair)}, ${side(p).toLowerCase()}`), entryForm(app, p as unknown as Trade, () => {}))), last.length ? h('ol', { class: 'jr' }, last.map(({ t, i }) => { const d = h('details', { on: { toggle: () => { if (d.open && d.children.length === 1) d.append(entryForm(app, t, () => {}), h('button', { type: 'button', class: 'mini', on: { click: () => app.goTo(t.pair ?? g!.pair, t.t0) } }, 'Показать на графике')); } } }, h('summary', null, h('i', null, String(i + 1)), h('span', null, `${nameOf(t.pair ?? g!.pair)}, ${side(t).toLowerCase()}`, h('small', null, `${when(t.t0)}${t.note ? ', есть заметка' : ''}`)), h('b', { data: { sign: t.r > 0 ? 'pos' : 'neg' } }, `${minus(t.r, 2)}R`))); return h('li', null, d); })) : g!.book.length ? null : h('p', { class: 'mute' }, 'Здесь будут твои сделки. К каждой можно добавить метки, заметку и снимок графика.'));
	}
	let nKey = '';
	function newsPanel(box: HTMLElement) {
		const cur = byId(pair())!.cur, L = news.filter((n) => (!ws.news.mine || n.cur.some((c) => cur.includes(c))) && (!ws.news.big || ['nfp', 'cpi', 'fed', 'fomc'].includes(n.kind))), past = L.filter((n) => n.t <= T() + 1e-6).slice(-14).reverse(), next = L.filter((n) => n.t > T() + 1e-6 && n.planned && (!g!.to || n.t < g!.to)).slice(0, 8), key = `${past[0]?.t}|${next[0]?.t}|${JSON.stringify(ws.news)}|${pair()}`;
		if (!box.childElementCount || nKey !== key) {
			nKey = key;
			const sw = (k: keyof Ws['news'], n: string) => h('button', { type: 'button', class: 'mini', 'aria-pressed': ws.news[k], on: { click: () => { ws.news[k] = !ws.news[k]; keep(); refresh(); } } }, n);
			const item = (n: News, f: boolean) => h('li', { data: { news: n.t } }, h('small', null, h('i', { class: 'imp', title: 'Сильно двигает рынок' }), `${n.cur.join(', ')}, `, h('span', { data: f ? { in: n.t } : {} }, f ? inTime(n.t) : when(n.t, true))), h('b', null, n.title), h('span', null, f ? 'Результат узнаешь, когда выйдет.' : `${n.text}${/[.!]$/.test(n.text) ? '' : '.'} Источник: ${n.src}`));
			fill(box, h('div', { class: 'row' }, sw('mine', 'Только мой инструмент'), sw('big', 'Только США'), sw('chart', 'Метки на графике')), h('h4', null, 'Впереди'), next.length ? h('ul', { class: 'nw' }, next.map((n) => item(n, true))) : h('p', { class: 'mute' }, 'Важных новостей впереди нет.'), h('h4', null, 'Уже вышло'), past.length ? h('ul', { class: 'nw' }, past.map((n) => item(n, false))) : h('p', { class: 'mute' }, 'Пока ничего не вышло.'), h('p', { class: 'mute' }, 'Здесь решения ФРС, ЕЦБ и Банка Англии, инфляция и рынок труда США. Это не все новости. Прогнозов аналитиков нет: их нельзя свободно публиковать.'));
		}
		box.querySelectorAll<HTMLElement>('[data-in]').forEach((el) => text(el, inTime(+el.dataset.in!)));
	}
	function planPanel(box: HTMLElement) {
		if (box.childElementCount) return;
		const list = () => g!.plan ?? ws.plan, put = (l: string[]) => { if (g!.plan) g!.plan = l; else ws.plan = l; keep(); store(); box.replaceChildren(); planPanel(box); }, el = h('input', { type: 'text', maxLength: 80, placeholder: 'Новый пункт', 'aria-label': 'Новый пункт плана' }), add = () => { const v = el.value.trim(); if (v && list().length < 10) put([...list(), v]); };
		el.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
		fill(box, h('p', { class: 'mute' }, 'Твои правила входа. Перед сделкой отметь в заявке, что выполнено. В аналитике увидишь, помогает ли план.'), h('ul', { class: 'objs' }, list().map((x, i) => h('li', null, h('span', { class: 'o-name' }, x), h('button', { type: 'button', class: 'ib', title: 'Убрать пункт', 'aria-label': `Убрать: ${x}`, on: { click: () => put(list().filter((_, k) => k !== i)) } }, icon('close'))))), h('div', { class: 'join' }, el, h('button', { type: 'button', class: 'mini', on: { click: add } }, 'Добавить')));
	}

	// ---------- Нижняя панель ----------
	function sheet(v: boolean) { ws.bottom = v; root.dataset.bottom = v ? '1' : ''; keep(); if (v && phone.matches && ws.right) panel(null); if (g) bottom(); }
	const TABS: [Ws['tab'], string][] = [['pos', 'Сделки'], ['ord', 'Ордера'], ['hist', 'История'], ['acc', 'Счёт']];
	function bottom() {
		const a = E.account(), hide = ws.hideBal, m = (n: number, d = 0) => (hide ? '•••' : money(n, d)), pl = a.equity - a.balance, box = $('bt-num');
		rows(box, [['Баланс', m(a.balance), 0], ['Средства', m(a.equity), 0], ['Открытый итог', hide ? '•••' : sgn(pl), pl], ['Свободно', m(a.free), 0]] as [string, string, number][], (x) => x[0], () => h('div', null, h('span'), h('b')), (el, x) => { text(el.children[0], x[0]); text(el.children[1], x[1], x[2]); });
		const n = { pos: g!.book.length, ord: g!.orders.length, hist: g!.trades.length, acc: 0 };
		rows($('bt-tabs'), TABS, (x) => x[0], (x) => h('button', { type: 'button', role: 'tab', data: { tab: x[0] } }), (el, [k, t]) => { text(el, n[k] ? `${t} ${n[k]}` : t); el.setAttribute('aria-selected', String(ws.tab === k && ws.bottom)); });
		if (!ws.bottom) return;
		const body = $('bt-body'), t = ws.tab;
		if (body.dataset.t !== t) { body.dataset.t = t; body.replaceChildren(); }
		const none = (s: string) => fill(body, h('p', { class: 'mute' }, s)), table = (cls: string, head: string[]) => (body.querySelector<HTMLElement>(`.${cls}`) ?? (fill(body, h('div', { class: `tr th ${cls}-h` }, head.map((x) => h('span', null, x))), h('div', { class: cls })), body.querySelector<HTMLElement>(`.${cls}`)!));
		if (t === 'pos') {
			if (!g!.book.length) return void none('Открытых сделок нет.');
			rows(table('pos', ['Инструмент', 'Объём', 'Вход', 'Цена', 'Стоп', 'Цель', 'Итог', '']), g!.book, (p) => String(p.id), (p) => h('div', { class: 'tr' }, h('button', { type: 'button', class: 'nm', data: { show: p.pair } }), Array.from({ length: 6 }, () => h('span')), h('div', { class: 'ops' }, h('button', { type: 'button', class: 'mini', data: { line: `p${p.id}`, lineAct: 'be' }, title: 'Стоп в безубыток' }, 'БУ'), h('button', { type: 'button', class: 'mini', data: { part: p.id }, title: 'Закрыть часть' }, 'Часть'), h('button', { type: 'button', class: 'mini red', data: { shut: p.id } }, 'Закрыть'))),
				(el, p) => { const f = digits(p.pair), c = el.children, v = E.pl(p); text(c[0], `${p.dir > 0 ? '↑' : '↓'} ${nameOf(p.pair)}`, p.dir); text(c[1], lotsText(E.lots(p))); text(c[2], p.entry.toFixed(f)); text(c[3], E.shut(p.pair) ? 'закрыто' : E.price(p.pair).toFixed(f)); text(c[4], p.stop === null ? 'нет' : p.stop.toFixed(f)); text(c[5], p.target === null ? (p.takes?.length ? `${p.takes.length} част.` : 'нет') : p.target.toFixed(f)); text(c[6], hide ? `${minus(v / p.unit, 2)}R` : `${sgn(v)} (${minus(v / p.unit, 2)}R)`, v); });
			if (g!.book.length > 1 && !body.querySelector('.all')) body.append(h('button', { type: 'button', class: 'mini red all', data: { act: 'close-all' } }, 'Закрыть все сделки')); else if (g!.book.length < 2) body.querySelector('.all')?.remove();
		} else if (t === 'ord') {
			if (!g!.orders.length) return void none('Отложенных ордеров нет.');
			rows(table('ordr', ['Инструмент', 'Вид', 'Цена', 'Объём', 'Стоп', 'Цель', '']), g!.orders, (o) => String(o.id), (o) => h('div', { class: 'tr' }, h('button', { type: 'button', class: 'nm', data: { show: o.pair } }), Array.from({ length: 5 }, () => h('span')), h('div', { class: 'ops' }, h('button', { type: 'button', class: 'mini', data: { order: o.id } }, 'Изменить'), h('button', { type: 'button', class: 'mini red', data: { drop: o.id } }, 'Снять'))),
				(el, o) => { const f = digits(o.pair), c = el.children; text(c[0], `${o.dir > 0 ? '↑' : '↓'} ${nameOf(o.pair)}`, o.dir); text(c[1], o.kind === 'limit' ? 'лимитный' : 'стоповый'); text(c[2], o.at.toFixed(f)); text(c[3], lotsText(E.sizeOf(o).lots)); text(c[4], o.stop === null ? 'нет' : o.stop.toFixed(f)); text(c[5], o.target === null ? (o.takes?.length ? `${o.takes.length} част.` : 'нет') : o.target.toFixed(f)); });
		} else if (t === 'hist') {
			if (!g!.trades.length) return void none('Закрытых сделок пока нет.');
			rows(table('hist', ['Инструмент', 'Время', 'Вход', 'Выход', 'Чем', 'Итог', '']), [...g!.trades].reverse().slice(0, 200), (x) => String(x.id ?? x.t1), (x) => h('div', { class: 'tr' }, h('button', { type: 'button', class: 'nm', data: { sign: x.dir > 0 ? 'pos' : 'neg', trade: g!.trades.indexOf(x) } }, `${x.dir > 0 ? '↑' : '↓'} ${nameOf(x.pair ?? g!.pair)}`), h('span', null, when(x.t0)), h('span', null, x.entry?.toFixed(digits(x.pair ?? g!.pair)) ?? ''), h('span', null, x.exit?.toFixed(digits(x.pair ?? g!.pair)) ?? ''), h('span', null, { stop: 'стоп', target: 'цель', hand: 'рукой', rule: 'лимит', margin: 'маржа' }[x.kind]), h('span', { data: { sign: x.r > 0 ? 'pos' : 'neg' } }), h('div', { class: 'ops' })), (el, x) => text(el.children[5], hide || x.money === undefined ? `${minus(x.r, 2)}R` : `${sgn(x.money)} (${minus(x.r, 2)}R)`, x.r));
			if (!body.querySelector('.all')) body.append(h('button', { type: 'button', class: 'mini all', data: { act: 'csv' } }, 'Скачать CSV'));
		} else {
			const r = g!.rules, use = g!.book.reduce((x, p) => x + notional(p), 0) / a.equity;
			const l: [string, string][] = [['Маржа', m(a.margin)], ['Уровень маржи', a.level === null ? 'нет сделок' : `${nf(a.level * 100)}%`], ['Плечо сейчас', use ? `1:${nf(use, 1)} из 1:${g!.costs.lev}` : `до 1:${g!.costs.lev}`], ['Начальный баланс', m(r.start)], ...(r.target ? [['До цели', m(Math.max(0, r.target - a.equity))] as [string, string]] : []), ...(r.day && g!.day0 ? [['Сегодня можно потерять', m(Math.max(0, Math.min(a.equity - dayFloor(g!.day0.eq, r), a.equity - r.floor)))] as [string, string]] : []), ...(r.floor ? [['До конца партии', m(Math.max(0, a.equity - r.floor))] as [string, string]] : []), ['Спред', `обычный ×${nf(g!.costs.spread, 1)}`], ['Комиссия', g!.costs.comm ? `${money(g!.costs.comm, 1)} за лот` : 'нет'], ['Проскальзывание', g!.costs.slip ? `${nf(g!.costs.slip, 1)} п.` : 'нет']];
			let dl = body.querySelector<HTMLElement>('dl'); if (!dl) { fill(body, (dl = h('dl', { class: 'acc' }))); }
			rows(dl, l, (x) => x[0], () => h('div', null, h('dt'), h('dd')), (el, x) => { text(el.children[0], x[0]); text(el.children[1], x[1]); });
		}
	}
	function hud() {
		const a = E.account(), r = g!.rules, ch = (a.equity / r.start - 1) * 100, n = g!.trades.length;
		text($('h-n'), g!.mode === 'free' ? g!.name ?? 'Своя сессия' : `${n}/${r.total ?? '∞'}`);
		text($('h-eq'), ws.hideBal ? '•••' : money(a.equity)); text($('h-ch'), signed(ch), Math.abs(ch) < 0.05 ? 0 : ch);
		const floor = Math.max(r.floor, g!.day0 ? dayFloor(g!.day0.eq, r) : -Infinity);
		text($('h-lim'), r.floor || r.day ? `${r.target ? `до цели ${ws.hideBal ? '•••' : money(Math.max(0, r.target - a.equity))}, ` : ''}до лимита ${ws.hideBal ? '•••' : money(Math.max(0, a.equity - floor))}` : '');
		$('h-life').style.setProperty('--life', String(r.floor ? Math.min(1, Math.max(0, (a.equity - floor) / (r.start - r.floor))) : 1));
		text($('clock'), blind() ? `день ${Math.floor(T() / DAY) - Math.floor(g!.starts.at(-1)! / DAY) + 1}, ${wd(T() + MIN)} ${hm(T() + MIN)}` : phone.matches ? format(T() + MIN, ws.zone, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : when(T() + MIN, true));
		if (phone.matches) { const k = pair(), f = digits(k); text($('m-sell').lastElementChild!, E.price(k).toFixed(f)); text($('m-buy').lastElementChild!, (E.price(k) + E.spread(k)).toFixed(f)); }
	}
	const refresh = () => { if (!g || phase !== 'play') return; render(); hud(); bottom(); if (ws.right && ws.right !== 'order') panels(); O.sync(); };

	// ---------- Повтор ----------
	const speedOf = () => SPEEDS[ws.speed] ?? 1, stepTf = () => (ws.step === 'sync' ? cfg().tf : ws.step);
	/** Инструмент, по которому закрываются свечи. Если его архив кончился, ведёт другой. */
	const lead = () => [pair(), ...g!.pairs].find((k) => E.now(k) < F.get(k)!.n - 1);
	function replayHud() {
		if (!g) return;
		const b = $('r-play'); b.replaceChildren(icon(playing ? 'pause' : 'play')); b.setAttribute('aria-pressed', String(playing)); b.title = playing ? 'Пауза (пробел)' : 'Пуск (пробел)'; b.setAttribute('aria-label', playing ? 'Пауза' : 'Пуск');
		$<HTMLInputElement>('r-speed').value = String(ws.speed); text($('r-sv'), `×${nf(speedOf(), speedOf() % 1 ? 1 : 0)}`);
		text($('r-step'), ws.step === 'sync' && !phone.matches ? `как график (${tfName(cfg().tf)})` : tfName(stepTf())); $('r-back').toggleAttribute('data-no', g.mode !== 'free'); $('r-date').toggleAttribute('data-no', g.mode !== 'free');
	}
	function pause() { if (playing) { playing = false; clearTimeout(timer); replayHud(); store(); } }
	function play() { if (playing) return pause(); if (over()) return finish(); if (O.draft()) O.cancel(); playing = true; replayHud(); loop(); }
	function loop() { if (!playing) return; if (!step()) return pause(); timer = window.setTimeout(loop, 1000 / speedOf()); }
	/** Открывает рынок до закрытия ближайшей свечи. false: дальше листать нельзя. */
	function step(): boolean {
		if (!g || phase !== 'play') return false;
		if (over()) { finish(); return false; }
		const k = lead(); if (!k || (g.to && T() >= g.to - MIN)) { ended(); return false; }
		const f = F.get(k)!, to = f.time(f.stepEnd(stepTf(), E.now(k))), was = T();
		return move(to, was);
	}
	let halted = false;
	/** Мотает до времени t. Сделка, а если попросили, и новость останавливают раньше. */
	function move(t: number, was = T()): boolean {
		halted = false;
		const n = ws.stop.news ? news.find((x) => x.t > was + 1e-6 && x.t <= t + 1e-6) : undefined;
		if (n) t = Math.max(n.t, was + MIN);
		E.run(t); O.follow(); store();
		const stop = (halted && ws.stop.trade) || !!n;
		if (n && !halted) toast(`${n.title}. ${n.text}`);
		refresh();
		if (over()) { pause(); const id = ++runId; setTimeout(() => id === runId && finish(), 1100); return false; }
		return !stop;
	}
	function ended() {
		pause();
		if (g!.mode === 'free') return toast('Сессия дошла до конца котировок');
		// Архив кончился: переносим партию в другой момент
		for (const p of [...g!.book]) E.close(p, E.price(p.pair), 'hand');
		E.after(); if (over()) return finish(); jump(true);
	}
	/** Другой случайный момент. С открытой сделкой не прыгаем: убыток нельзя пропустить. */
	function jump(auto = false) {
		if (g!.book.length) return toast('Сначала закрой сделки');
		const main = F.get(g!.pair)!; g!.spans.push([g!.starts.at(-1)!, T()]); g!.segment++; g!.t = main.time(startOf(main, g!.seed, g!.segment)); g!.starts.push(g!.t); g!.draws = {}; g!.orders = []; g!.day0 = undefined; D.reset(); E.newDay(T()); P.forEach((p) => p.chart.reset()); store(); refresh();
		toast(auto ? 'Архив закончился. Перенёс тебя в другой момент.' : 'Другой момент рынка');
	}
	/** Перемотка вперёд с объяснением, куда. */
	function go(t: number, name: string) {
		pause(); if (over()) return finish();
		if (!Number.isFinite(t) || (g!.to && t > g!.to)) return toast('Дальше котировок в этой сессии нет');
		O.close(); O.build(); halted = false; E.run(t); store(); refresh();
		if (over()) { setTimeout(finish, 900); return; }
		if (!halted) toast(E.next() === Infinity ? 'Котировки закончились' : `${name}: ${when(T() + MIN, true)}`);
	}
	const nextNews = () => { const cur = byId(pair())!.cur; return news.find((n) => n.planned && n.t > T() + MIN * 1.5 && n.cur.some((c) => cur.includes(c))); };
	const GO: [string, string, string, () => void][] = [
		...(['asia', 'london', 'ny', 'day', 'sbLondon', 'sbAm', 'sbPm'] as (keyof Times)[]).map((k): [string, string, string, () => void] => [k, TIME_NAMES[k], { asia: 'Shift+I', london: 'Shift+L', ny: 'Shift+N', day: 'Shift+Y', sbLondon: '', sbAm: '', sbPm: '' }[k], () => go(nextAt(T() + MIN, [ws.times[k]], ws.skip) - MIN, TIME_NAMES[k])]),
		['next', 'Ближайшая сессия', 'Shift+Z', () => go(nextAt(T() + MIN, [ws.times.asia, ws.times.london, ws.times.ny], ws.skip) - MIN, 'Ближайшая сессия')],
		['sb', 'Ближайший Silver Bullet', 'Shift+V', () => go(nextAt(T() + MIN, [ws.times.sbLondon, ws.times.sbAm, ws.times.sbPm], ws.skip) - MIN, 'Silver Bullet')],
		['news', 'Следующая новость', 'Shift+W', () => { const n = nextNews(); if (!n) return toast('Важных новостей впереди нет'); go(n.t - MIN, `Минута до новости. ${n.title}`); }],
	];
	const goMenu = (at: HTMLElement) => menu(root, at, () => [{ head: 'Перейти вперёд к' }, ...[...GO].sort((a, b) => +ws.favGo.includes(b[0]) - +ws.favGo.includes(a[0])).map(([k, n, hot2, run]): Item => ({ name: n, hint: hot2, run, star: { on: ws.favGo.includes(k), run: () => { ws.favGo = ws.favGo.includes(k) ? ws.favGo.filter((x) => x !== k) : [...ws.favGo, k]; keep(); } } })), { name: 'Дата и время', icon: 'go', hint: 'Alt+G', off: blind(), run: goDate }, { name: 'Цена', icon: 'target', run: () => goPrice() }, { line: true }, { name: 'Настроить время сессий', icon: 'gear', run: goSet }, ...(g!.mode === 'free' ? [] : [{ name: 'Другой момент рынка', icon: 'sync', off: !!g!.book.length || !!g!.orders.length || !!g!.daily, run: () => jump() }])]);
	function goDate() {
		if (blind()) return toast('В этой партии даты спрятаны до конца. Открой свою сессию, там они видны');
		const last = Math.min(g!.to ?? Infinity, ...g!.pairs.map((k) => F.get(k)!.time(F.get(k)!.n - 1))), iso = (t: number) => toDate(t).toISOString().slice(0, 16), el = h('input', { type: 'datetime-local', min: iso(g!.starts.at(-1)!), max: iso(last), value: iso(T() + MIN), 'aria-label': 'Дата и время терминала' });
		const close = dialog(root, 'Перейти к дате', [h('p', { class: 'mute' }, 'Время терминала. Вперёд рынок проматывается со всеми сделками и ордерами, назад отменяется то, что было позже.'), el, h('button', { type: 'button', class: 'buy', on: { click: () => { const t = Date.parse(`${el.value}Z`) / 300000 - MIN; if (!Number.isFinite(t)) return; close(); if (t < T()) rewind(t); else go(t, 'Дата'); } } }, 'Перейти')], { class: 'small' });
	}
	function goPrice(v0?: number) {
		const k = pair(), f = digits(k), el = h('input', { type: 'text', inputMode: 'decimal', value: (v0 ?? E.price(k)).toFixed(f), 'aria-label': 'Цена' }), days = h('input', { type: 'number', min: 1, max: 90, value: '5', 'aria-label': 'Сколько дней искать' });
		const run = () => { const v = toNum(el.value), n = Math.min(90, Math.max(1, +days.value || 5)); if (!Number.isFinite(v)) return; close(); toPrice(v, n); };
		const close = dialog(root, 'Перейти к цене', [h('p', { class: 'mute' }, 'Рынок промотается до минуты, когда цена коснётся этого уровня.'), h('div', { class: 'grid2' }, h('label', { class: 'fld' }, h('span', null, 'Цена'), el), h('label', { class: 'fld' }, h('span', null, 'Искать не дольше, дней'), days)), h('button', { type: 'button', class: 'buy', on: { click: run } }, 'Перейти')], { class: 'small' });
	}
	function toPrice(v: number, days: number) {
		pause(); const k = pair(), f = F.get(k)!, up = v >= E.price(k); let hit = false; halted = false; O.close(); O.build();
		E.run(T() + days * DAY, () => { const b = f.bar(E.now(k)); return (hit = b.t === T() && (up ? b.h >= v : b.l <= v)); });
		store(); refresh(); if (over()) { setTimeout(finish, 900); return; } if (hit) toast(`Цена ${v.toFixed(digits(k))}: ${when(T() + MIN, true)}`); else if (!halted) toast(`За ${days} ${plural(days, 'день', 'дня', 'дней')} цена туда не пришла`);
	}
	function goSet() {
		const keys = Object.keys(TIMES) as (keyof Times)[], hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, els = keys.map((k) => h('input', { type: 'time', value: hhmm(ws.times[k]), 'aria-label': TIME_NAMES[k] })), skip = h('input', { type: 'number', min: 0, max: 30, value: String(ws.skip), 'aria-label': 'Сколько дней пропускать' });
		const close = dialog(root, 'Время сессий', [h('p', { class: 'mute' }, 'По Нью-Йорку. Летнее и зимнее время учтено.'), h('div', { class: 'grid2' }, keys.map((k, i) => h('label', { class: 'fld' }, h('span', null, TIME_NAMES[k]), els[i])), h('label', { class: 'fld' }, h('span', null, 'Пропускать дней'), skip)), h('div', { class: 'duo' }, h('button', { type: 'button', class: 'line', on: { click: () => { ws.times = { ...TIMES }; ws.skip = 0; keep(); close(); refresh(); } } }, 'Вернуть обычные'), h('button', { type: 'button', class: 'buy', on: { click: () => { keys.forEach((k, i) => { const [a, b] = els[i].value.split(':').map(Number); if (Number.isFinite(a + b)) ws.times[k] = a * 60 + b; }); ws.skip = Math.min(30, Math.max(0, Math.round(+skip.value) || 0)); keep(); close(); refresh(); } } }, 'Сохранить'))]);
	}
	function canBack() { if (g!.mode === 'free') return true; toast('В этой партии назад нельзя: иначе можно переиграть любой убыток. В своей сессии можно'); return false; }
	/** Назад к моменту t. Если пропадут сделки, сначала спрашиваем. */
	function rewind(t: number, ask = true) {
		const was = T();
		pause(); if (!canBack()) return;
		if (t < g!.starts.at(-1)! - 1e-6) { if (T() <= g!.starts.at(-1)! + 1e-6) return toast('Раньше начала сессии нельзя'); t = g!.starts.at(-1)!; }
		const n = g!.trades.filter((x) => x.t1 > t).length + g!.book.filter((x) => x.t0 > t).length + g!.orders.filter((o) => (o.t ?? 0) > t).length, run = () => { E.rewind(t); jKey = ''; O.close(); O.build(); store(); refresh(); if (ask && t < was - 13) toast(`Вернулись: ${when(T() + MIN, true)}`); };
		if (n && ask) sure('Вернуться назад?', `Всё, что было после этого момента, отменится: ${n} ${plural(n, 'сделка или ордер', 'сделки или ордера', 'сделок и ордеров')}. Сделки, открытые раньше, снова станут открытыми.`, 'Вернуться', run); else run();
	}
	function back() { const k = pair(), f = F.get(k)!, tf = stepTf(); let i = E.now(k); const key = keyOf(tf, f.time(i)); while (i > 0 && keyOf(tf, f.time(i)) === key) i--; rewind(f.time(i)); }
	const speedMenu = (at: HTMLElement) => menu(root, at, STEPS.map((s): Item => ({ name: s === 'sync' ? 'Как у графика' : tfName(s), on: ws.step === s, run: () => { ws.step = s; keep(); replayHud(); } })));

	/** Правая кнопка на графике. */
	function ctx(x: number, y: number, v: number, t: number) {
		const k = pair(), px = E.price(k), s = v.toFixed(digits(k)), up = v > px;
		pause();
		menu(root, { x, y }, [
			...(up ? [{ name: `Sell Limit ${s}`, color: '#e5484d', run: () => O.start(-1, 'limit', v) }, { name: `Buy Stop ${s}`, color: '#22a884', run: () => O.start(1, 'stop', v) }] : [{ name: `Buy Limit ${s}`, color: '#22a884', run: () => O.start(1, 'limit', v) }, { name: `Sell Stop ${s}`, color: '#e5484d', run: () => O.start(-1, 'stop', v) }]),
			{ line: true }, { name: `Перемотать до цены ${s}`, icon: 'go', run: () => toPrice(v, 20) }, { name: 'Вернуться к этой свече', icon: 'back', off: t >= T() || g!.mode !== 'free', run: () => { const f = F.get(k)!, n = minutesOf(cfg().tf); rewind(f.time(Math.max(0, n >= 1440 ? f.find(t + (n / 5)) - 1 : f.stepEnd(cfg().tf, f.find(t) - 1)))); } },
			{ line: true }, { name: 'Уровень здесь', icon: 'pencil', hint: 'Alt+H', run: () => { D.take('hline'); } }, { name: `Скопировать цену ${s}`, icon: 'copy', run: () => navigator.clipboard?.writeText(s).then(() => toast('Цена скопирована'), () => {}) }, { name: 'Сбросить масштаб', icon: 'sync', hint: 'Alt+R', run: () => P[act].chart.reset() }, { name: 'Настройки графика', icon: 'gear', run: settings },
		]);
	}

	// ---------- События сделок ----------
	const tag = (k: string) => (g!.pairs.length > 1 ? `${nameOf(k)}. ` : '');
	function onEvent(e: Ev) {
		if (e.k !== 'swap') halted = true;
		if (e.k === 'fill') { ding('open'); toast(`${tag(e.p.pair)}Ордер сработал: ${side(e.p).toLowerCase()} по ${e.p.entry.toFixed(digits(e.p.pair))}`); }
		if (e.k === 'nofill') toast(`${tag(e.o.pair)}Ордер не сработал: не хватило свободной маржи`, 'neg');
		if (e.k === 'part') { ding(e.money >= 0 ? 'win' : 'loss'); toast(`${tag(e.p.pair)}Закрыто ${nf(e.share * 100)}%: ${sgn(e.money)}`, e.money >= 0 ? 'pos' : 'neg'); }
		if (e.k === 'be') toast(`${tag(e.p.pair)}Стоп встал в безубыток`);
		if (e.k === 'close') { ding(e.money > 0 ? 'win' : 'loss'); toast(`${tag(e.p.pair)}${{ stop: 'Стоп', target: 'Цель', rule: 'Лимит', margin: 'Не хватило маржи', hand: 'Закрыто' }[e.t.kind]}: ${sgn(e.money)} (${minus(e.t.r, 2)}R)`, e.money > 0 ? 'pos' : 'neg'); if (e.t.kind !== 'rule' && isPassed(E.closed(), g!.rules) && E.g.book.length) toast('Цель набрана. Закрой остальные сделки, и челлендж пройден', 'pos'); }
		if (e.k === 'swap') hint(`Сделка перешла через ночь. Своп ${sgn(e.money, 2)}`);
		if (e.k === 'gone') toast(`${nameOf(e.pair)}: архив закончился, сделка закрыта`);
	}
	const over = () => E.over();

	// ---------- Снимок, вид, настройки ----------
	async function snapshot(small = false): Promise<string> {
		const p = P[act], b = await p.chart.shot(`${nameOf(pair())}, ${tfName(cfg().tf)}${blind() ? '' : `, ${when(T() + MIN, true)}`}`);
		if (!small) { save(`${byId(pair())!.id}-${cfg().tf}.png`, b); return ''; }
		const img = await createImageBitmap(b), k = Math.min(1, 720 / img.width), cv = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) }); cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height); return cv.toDataURL('image/jpeg', 0.72);
	}
	async function copyShot() { try { const b = P[act].chart.shot(`${nameOf(pair())}, ${tfName(cfg().tf)}`); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toast('Снимок скопирован'); } catch { toast('Браузер не дал скопировать. Скачай картинку'); } }
	const shotMenu = (at: HTMLElement) => menu(root, at, [{ name: 'Скачать картинку', icon: 'csv', hint: 'Ctrl+Alt+S', run: () => void snapshot() }, { name: 'Скопировать', icon: 'copy', hint: 'Ctrl+Shift+S', run: () => void copyShot() }]);
	function applyLook() { P.forEach((p) => { p.chart.look = look; p.chart.draw(); }); root.dataset.light = ws.light ? '1' : ''; const day = light(look.bg) > 0.5; root.style.setProperty('--chart', look.bg); root.style.setProperty('--ci', day ? '#1b2430' : '#dfe4ec'); root.style.setProperty('--cm', day ? '#5f6b7a' : '#8b95a5'); }
	function setLook(x: Partial<Look>) { look = fixLook({ ...look, ...x }); write(LOOK, look); applyLook(); refresh(); }
	function theme() { ws.light = !ws.light; keep(); const a = THEMES[0].look, b = THEMES[1].look; if (samePaint(look, ws.light ? a : b)) setLook({ ...(ws.light ? b : a), body: look.body, showGrid: look.showGrid }); applyLook(); }
	function settings() {
		const box = h('div'), draw = () => {
			const sw = (name: string, on: boolean, set: (v: boolean) => void, note = '') => h('label', { class: 'sw' }, h('input', { type: 'checkbox', checked: on, on: { change: (e: Event) => { set((e.target as HTMLInputElement).checked); keep(); refresh(); } } }), h('i'), h('span', null, name, note ? h('small', null, note) : null));
			const col = (k: ColorKey, n: string) => h('input', { type: 'color', value: look[k], 'aria-label': n, on: { input: (e: Event) => { const v = (e.target as HTMLInputElement).value, next: Partial<Look> = { [k]: v }; if (k === 'up' || k === 'down') for (const z of (k === 'up' ? ['wickUp', 'edgeUp'] : ['wickDown', 'edgeDown']) as ColorKey[]) if (look[z] === look[k]) next[z] = v; setLook(next); }, change: () => draw() } });
			const line = (n: string, ...k: (Node | null)[]) => h('div', { class: 'lk' }, h('span', null, n), k), c = cfg();
			fill(box, h('h4', null, 'Цвета'), h('div', { class: 'themes' }, THEMES.map(({ id, name, look: l }) => { const b = h('button', { type: 'button', title: name, 'aria-pressed': samePaint(l, look), on: { click: () => { setLook({ ...l, body: look.body, showGrid: look.showGrid }); draw(); } } }); b.innerHTML = `<svg viewBox="0 0 48 30" aria-hidden="true"><rect width="48" height="30" fill="${l.bg}"/>${[[8, 9, 13, 1], [20, 5, 12, 0], [32, 11, 12, 1]].map(([x, y, hh, u]) => `<path d="M${x + 4} ${y - 4}v${hh + 8}" stroke="${u ? l.wickUp : l.wickDown}"/><rect x="${x}" y="${y}" width="8" height="${hh}" fill="${u ? l.up : l.down}" stroke="${u ? l.edgeUp : l.edgeDown}"/>`).join('')}</svg>`; b.append(h('span', null, name)); return b; })),
				line('Фон и сетка', col('bg', 'Фон'), col('grid', 'Сетка')), line('Тело, рост и падение', col('up', 'Рост'), col('down', 'Падение')), line('Тень', col('wickUp', 'Тень, рост'), col('wickDown', 'Тень, падение')), look.edges ? line('Граница', col('edgeUp', 'Граница, рост'), col('edgeDown', 'Граница, падение')) : null, line('Толщина свечи', h('input', { type: 'range', min: 0.3, max: 0.95, step: 0.01, value: String(look.body), 'aria-label': 'Толщина свечи', on: { input: (e: Event) => setLook({ body: +(e.target as HTMLInputElement).value }) } })),
				sw('Сетка', look.showGrid, (v) => setLook({ showGrid: v })), sw('Граница у свечей', look.edges, (v) => { setLook({ edges: v }); draw(); }), sw('Светлые панели', ws.light, () => theme()),
				h('h4', null, 'Шкала цены этого окна'), h('div', { class: 'seg' }, ([['lin', 'Обычная'], ['pct', 'Проценты'], ['log', 'Логарифм']] as const).map(([k, n]) => h('button', { type: 'button', 'aria-pressed': c.mode === k, on: { click: () => { c.mode = k; keep(); refresh(); draw(); } } }, n))), sw('Перевернуть', c.invert, (v) => { c.invert = v; }),
				h('label', { class: 'fld' }, h('span', null, 'Часовой пояс'), h('select', { on: { change: (e: Event) => { ws.zone = (e.target as HTMLSelectElement).value; keep(); refresh(); } } }, ZONES.map(([k, n]) => h('option', { value: k, selected: ws.zone === k }, n)))),
				h('h4', null, 'Торговля'), sw('Купить и продать одним нажатием', ws.one.open, (v) => { ws.one.open = v; }, 'Без окна заявки, по выбранной заготовке'), sw('Закрывать сделку одним нажатием', ws.one.close, (v) => { ws.one.close = v; }, 'Без вопроса, какую часть закрыть'), sw('Двигать стоп и цель без подтверждения', ws.one.edit, (v) => { ws.one.edit = v; }), sw('Спрятать деньги', ws.hideBal, (v) => { ws.hideBal = v; }, 'Результат останется в R и процентах'),
				h('h4', null, 'Повтор'), sw('Останавливать время, когда что-то случилось со сделкой', ws.stop.trade, (v) => { ws.stop.trade = v; }), sw('Останавливать на новостях', ws.stop.news, (v) => { ws.stop.news = v; }), sw('Звук сделок', soundOn(), () => { toggleSound(); ding('open'); }), h('button', { type: 'button', class: 'mini', on: { click: () => { setLook({ ...BASE }); draw(); } } }, 'Вернуть обычный вид'));
		};
		draw(); dialog(root, 'Настройки', box);
	}
	const KEYS: [string, string, (() => void) | null][] = [
		['Пробел или Alt+1', 'Пуск и пауза', () => play()], ['Ctrl+Пробел или →', 'Следующая свеча', () => { pause(); step(); }], ['Ctrl+Alt+R или ←', 'Предыдущая свеча', () => back()], ['Alt+2, Alt+3', 'Медленнее, быстрее', null], ['Alt+4, Alt+5', 'Шаг повтора меньше, больше', null], ['Alt+6', 'Шаг как у графика', null], ['Alt+G', 'Перейти к дате', null], ['Shift+Z', 'Ближайшая сессия', null], ['Shift+I, L, N', 'Азия, Лондон, Нью-Йорк', null], ['Shift+Y', 'Новый торговый день', null], ['Shift+V', 'Silver Bullet', null], ['Shift+W', 'Следующая новость', null],
		['Alt+Q, Alt+Shift+Q', 'Купить, продать', null], ['Alt+M, B, N', 'Заявка: по рынку, лимитная, стоповая', null], ['Alt+,', 'Окно заявки', null], ['Ctrl+Enter', 'Отправить заявку', null], ['Цифры', 'Сменить таймфрейм: 15, 4h, 1d', null], ['Alt+Shift+4, 5', 'Таймфрейм меньше, больше', null], ['+ и −', 'Масштаб', null], ['Alt+←, Alt+→', 'Листать график', null], ['Alt+R', 'Сбросить масштаб', null], ['Alt+I', 'Перевернуть шкалу', null], ['Tab, Shift+Tab', 'Следующее окно', null], ['Alt+Enter', 'Одно окно на весь экран', null], ['Shift+F', 'Только график', null], ['Shift+Пробел', 'Следующий инструмент', null],
		['Alt+T, H, J, V, C, F', 'Линия, уровень, уровень вправо, вертикаль, перекрестие, Фибоначчи', null], ['Alt+Shift+R', 'Зона', null], ['Shift+мышь', 'Быстрый замер', null], ['Ctrl+Z, Ctrl+Y', 'Отменить и вернуть рисунок', null], ['Ctrl+C, V, D', 'Скопировать, вставить, удвоить', null], ['Стрелки', 'Сдвинуть выбранный рисунок', null], ['Delete, Esc', 'Удалить, снять выбор', null], ['Ctrl+Alt+S, Ctrl+Shift+S', 'Снимок: скачать, скопировать', null], ['Ctrl+S', 'Сохранить раскладку', null], ['Ctrl+J', 'Журнал', null], ['Alt+Shift+E', 'Новости', null], ['Alt+K', 'Эта подсказка', null],
	];
	const keysDialog = () => dialog(root, 'Горячие клавиши', h('dl', { class: 'keys' }, KEYS.map(([k, n]) => h('div', null, h('dt', null, k), h('dd', null, n)))), { class: 'big' });
	const cycle = (d: number) => { const l = [...new Set([...ws.favTf, cfg().tf])].sort((a, b) => minutesOf(a) - minutesOf(b)); setTf(l[Math.max(0, Math.min(l.length - 1, l.indexOf(cfg().tf) + d))]); };
	let solo: LayoutId | null = null;
	function maximize() { if (solo) { const i = act; ws.layout = solo; solo = null; [ws.panes[0], ws.panes[i]] = [ws.panes[i], ws.panes[0]]; } else if (count() > 1) { solo = ws.layout; [ws.panes[0], ws.panes[act]] = [ws.panes[act], ws.panes[0]]; ws.layout = '1'; act = hot = 0; } else return; keep(); layout(); refresh(); }
	const zen = () => { root.dataset.zen = root.dataset.zen ? '' : '1'; if (root.dataset.zen) hint('Только график. Shift+F вернёт панели'); };
	function key(e: KeyboardEvent) {
		if (phase !== 'play' || !g || root.querySelector('dialog[open]')) return;
		const t = e.target as HTMLElement;
		if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== 'range') { return; }
		const mod = e.ctrlKey || e.metaKey, k = e.code, only = (a: boolean, s: boolean, m = false) => e.altKey === a && e.shiftKey === s && mod === m;
		if ((k === 'Space' || k === 'Enter') && t.tagName === 'BUTTON' && !mod && !e.altKey && !e.shiftKey) return;
		const run = (f: () => void) => { e.preventDefault(); f(); }, plain = only(false, false);
		if (k === 'Space') return run(mod ? () => { pause(); step(); } : e.shiftKey ? () => { const l = g!.pairs; setPair(l[(l.indexOf(pair()) + 1) % l.length]); } : play);
		if (only(true, false)) {
			const m: Record<string, () => void> = { Digit1: play, Digit2: () => speed(-1), Digit3: () => speed(1), Digit4: () => stepBy(-1), Digit5: () => stepBy(1), Digit6: () => { ws.step = 'sync'; keep(); replayHud(); }, KeyG: goDate, KeyQ: () => O.quick(1), KeyM: () => O.start(1), KeyB: () => O.start(1, 'limit'), KeyN: () => O.start(1, 'stop'), Comma: () => panel('order'), KeyR: () => P[act].chart.reset(), KeyI: () => { cfg().invert = !cfg().invert; keep(); refresh(); }, Enter: maximize, KeyK: keysDialog, ArrowLeft: () => P[act].chart.pan(-5), ArrowRight: () => P[act].chart.pan(5) };
			if (m[k]) return run(m[k]);
		}
		if (only(true, true)) { const m: Record<string, () => void> = { KeyQ: () => O.quick(-1), Digit4: () => cycle(-1), Digit5: () => cycle(1), KeyE: () => panel('news') }; if (m[k]) return run(m[k]); }
		if (only(false, true)) { const m: Record<string, () => void> = { KeyF: zen, KeyI: () => goto('asia'), KeyL: () => goto('london'), KeyN: () => goto('ny'), KeyY: () => goto('day'), KeyZ: () => goto('next'), KeyV: () => goto('sb'), KeyW: () => goto('news') }; if (m[k]) return run(m[k]); }
		if (mod && e.altKey && k === 'KeyS') return run(() => void snapshot());
		if (mod && e.shiftKey && k === 'KeyS') return run(() => void copyShot());
		if (mod && e.altKey && k === 'KeyR') return run(back);
		if (only(false, false, true)) { const m: Record<string, () => void> = { KeyS: saveLayout, KeyJ: () => panel('journal'), Enter: () => O.submit() }; if (m[k]) return run(m[k]); }
		if (D.key(e)) return;
		if (k === 'Escape' && O.draft()) return run(() => O.cancel());
		if (k === 'Tab' && count() > 1 && (t === document.body || t.closest('.pane'))) return run(() => { act = hot = (act + (e.shiftKey ? count() - 1 : 1)) % count(); focus(); refresh(); });
		if (!mod && !e.altKey && (e.key === '+' || e.key === '=' || e.key === '-')) return run(() => P[act].chart.zoom(e.key === '-' ? 0.8 : 1.25));
		if (plain && k === 'ArrowRight') return run(() => { pause(); step(); });
		if (plain && k === 'ArrowLeft') return run(back);
		if (plain && /^\d$/.test(e.key) && e.key !== '0') return run(() => askTf(e.key));
	}
	const goto = (id: string) => GO.find((x) => x[0] === id)![3]();
	const speed = (d: number) => { ws.speed = Math.max(0, Math.min(SPEEDS.length - 1, ws.speed + d)); keep(); replayHud(); }, stepBy = (d: number) => { const i = STEPS.indexOf(ws.step); ws.step = STEPS[Math.max(1, Math.min(STEPS.length - 1, (i < 1 ? Math.max(1, STEPS.findIndex((s) => s === cfg().tf)) : i) + d))]; keep(); replayHud(); };

	// ---------- Итог и аналитика ----------
	const feedFor = (t: Trade) => F.get(t.pair ?? g!.pair)!;
	/** Сделка на графике: возвращаемся в терминал и ставим её в середину. */
	function showTrade(i: number) { const t = g!.trades[i]; if (phase === 'end') { setPhase('play'); layout(); } root.dataset.stats = ''; const n = [...TFS].reverse().find((x) => minutesOf(x.id) <= 1440 && (t.t1 - t.t0) * 5 / minutesOf(x.id) >= 12)?.id ?? 'M1'; if (cfg().pair !== (t.pair ?? g!.pair)) setPair(t.pair ?? g!.pair); setTf(n); const gap = Math.max(4, t.t1 - t.t0); P[act].chart.fit(t.t0 - gap, t.t1 + gap); live(P[act]); }
	function openStats() { pause(); root.dataset.stats = '1'; $('res-head').replaceChildren(h('button', { type: 'button', class: 'mini', data: { act: 'stats-shut' } }, '← К графику'), h('h2', null, 'Аналитика')); $('res-end').hidden = true; analytics(app, $('an'), news, feedFor, showTrade); $('res').scrollTop = 0; }
	function finish() {
		pause(); D.close(); O.close(); O.build(); runId++; closeMenu();
		if (g!.starts.length > g!.spans.length) g!.spans.push([g!.starts.at(-1)!, T()]);
		const { trades, rules, seed, mode } = g!, s = summarize(trades, rules, !!g!.out), passed = isPassed(s.final, rules);
		setPhase('end'); root.dataset.stats = '';
		const count2 = `${s.n} ${plural(s.n, 'сделка', 'сделки', 'сделок')}`, title = passed ? 'Челлендж пройден' : g!.out === 'day' ? 'Дневной лимит нарушен' : rules.target && s.dead ? 'Общий лимит нарушен' : s.dead ? `Конец на ${s.n}-й сделке` : rules.target ? 'Сделки кончились, цели нет' : `${count2} пройдено`;
		const rv = g!.rival, d = rv ? s.final - rv.final : 0, notes: string[] = [];
		if (s.tilt) notes.push(`Риск после убытка поднимали ${s.tilt} ${plural(s.tilt, 'раз', 'раза', 'раз')}. Эти сделки принесли ${minus(s.tiltR)}R.`);
		if (mode !== 'free' && s.n) notes.push(s.at1Dead === null ? `Те же сделки с риском 1% дали бы ${signed((s.at1 / rules.start - 1) * 100)}.` : `Даже с риском 1% счёт кончился бы на ${s.at1Dead}-й сделке.`);
		notes.push(s.dead ? (s.n === 1 ? 'Одной сделки хватило. Ни одна сделка не должна решать судьбу счёта.' : 'Серия убытков бывает у всех. Вопрос в том, какую серию выдержит счёт.') : `По ${s.n} ${plural(s.n, 'сделке', 'сделкам', 'сделкам')} ещё нельзя отличить умение от удачи. Смотри на ошибки, а не на итог.`);
		fill($('res-head'), h('h2', { data: { g: 'e-title' } }, title), h('p', { class: 'e-sum', data: { sign: s.final >= rules.start ? 'pos' : 'neg', g: 'e-sum' } }, `${money(s.final)} (${signed((s.final / rules.start - 1) * 100)})`), rv ? h('p', null, `У друга ${money(rv.final)} за ${rv.n} ${plural(rv.n, 'сделку', 'сделки', 'сделок')}. ${Math.abs(d) < 1 ? 'Ничья.' : d > 0 ? `Ты впереди на ${money(d)}.` : `Друг впереди на ${money(-d)}.`}`) : null, h('ul', { class: 'e-notes' }, notes.map((n) => h('li', null, n))), h('p', { class: 'mute' }, `Это был ${[...new Set(trades.map((t) => nameOf(t.pair ?? g!.pair)))].join(', ') || nameOf(g!.pair)}: ${g!.spans.map(([a, b]) => (Math.floor(a / DAY) === Math.floor(b / DAY) ? full(a) : `${full(a)} – ${full(b)}`)).join('; ')}`));
		$('res-end').hidden = false; $('e-same').hidden = !!g!.daily || mode === 'free'; $('e-again').hidden = mode === 'free'; $('share').textContent = shareName(); $('e-play').hidden = mode !== 'free' || !!g!.out;
		if (!g!.logged && mode !== 'free') { g!.logged = true; const all = read<Log[]>(LOG, []); all.push({ d: today(), pair: g!.pair, mode, daily: !!g!.daily || undefined, final: Math.round(E.closed()), clean: review(trades, feedFor, news, rules.start).clean, r: trades.map((t) => Math.round(t.r * 100) / 100) }); write(LOG, all.slice(-100)); }
		store(true); analytics(app, $('an'), news, feedFor, showTrade); $('res').scrollTop = 0;
		const label = g!.daily ? `График дня, ${full(dayNo(g!.daily) * DAY)}` : mode === 'free' ? g!.name ?? 'Своя сессия' : `Игра «Выживи ${TOTAL} сделок»`;
		card = drawCard(trades, s, rules, canonical, rules.target ? ['Проп-челлендж', passed ? `Пройден за ${count2.replace('сделка', 'сделку')}` : g!.out === 'day' ? 'Дневной лимит нарушен' : s.dead ? 'Общий лимит нарушен' : 'Цель не набрана'] : [s.dead ? 'Счёт не дожил' : 'Счёт дожил', s.dead ? `Конец на ${s.n}-й` : `${count2} пройдено`], label);
		card.then((b) => { const img = $<HTMLImageElement>('e-card'); URL.revokeObjectURL(img.src); img.src = URL.createObjectURL(b); }).catch(() => { $('e-card').hidden = true; });
		link = new URL(canonical); if (!g!.daily && mode !== 'free' && rules.start === START) link.search = `?s=${seed}&p=${g!.pair}&m=${mode}&r=${s.n}.${Math.round(s.final)}`;
	}
	const shareName = () => (g?.daily || g?.mode === 'free' ? 'Поделиться результатом' : 'Бросить вызов другу');
	async function share() {
		const s = summarize(g!.trades, g!.rules, !!g!.out), btn = $('share'), pct = signed((s.final / g!.rules.start - 1) * 100), cells = g!.trades.map((t, i) => (t.r > 0 ? '🟩' : '🟥') + (i % 10 === 9 ? '\n' : '')).join('').trim(), who = nameOf(g!.trades[0]?.pair ?? g!.pair);
		const first = g!.daily ? `График дня, ${full(dayNo(g!.daily) * DAY)}, ${who}: ${pct}` : g!.rules.target ? `Проп-челлендж, ${who}: ${isPassed(s.final, g!.rules) ? 'пройден' : 'не пройден'}, ${pct}` : `Выживи ${TOTAL} сделок, ${who}: ${pct}`, txt = `${first}\n${cells}\n${g!.daily ? 'Сегодня у всех один рынок. Попробуй:' : 'Обгони меня на том же рынке:'}`;
		const file = await card?.then((b) => new File([b], 'vyzhivi-30-sdelok.png', { type: 'image/png' })).catch(() => null);
		try { if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${txt} ${link.href}` }); if (navigator.share) return await navigator.share({ text: txt, url: link.href }); await navigator.clipboard.writeText(`${txt} ${link.href}`); btn.textContent = 'Ссылка скопирована'; } catch (e) { if ((e as Error).name !== 'AbortError') btn.textContent = 'Не вышло. Скачай картинку'; }
		setTimeout(() => (btn.textContent = shareName()), 2500);
	}

	// ---------- Начало ----------
	function setPhase(p: typeof phase) { phase = p; root.dataset.phase = p; document.body.classList.toggle('in-term', p === 'play'); }
	const pairsOf = (s: any): string[] => s.pairs ?? [s.pair];
	const good = (s: any): boolean => s?.v === 2 && s.mode in MODES && Array.isArray(s.trades) && s.trades.every((t: Trade) => Number.isFinite(t.eq)) && pairsOf(s).length > 0 && pairsOf(s).every((k) => META.some((m) => m.pair === k));
	const load = (k = KEY): Save | null => { const s = read<any>(k, null); return good(s) ? s : null; };
	async function enter(raw: Save | ((f: Map<string, Feed>) => Save), pairs: string[]) {
		const id = ++runId; root.classList.add('loading'); $('err').hidden = true;
		try {
			const all = await Promise.all(pairs.map(getFeed)); if (id !== runId) return;
			F.clear(); pairs.forEach((k, i) => F.set(k, all[i]));
			const s = typeof raw === 'function' ? raw(F) : openSave(raw, F); if (!s) throw new Error('save');
			s.draws = Object.fromEntries(Object.entries(s.draws ?? {}).map(([k, l]) => [k, restore(l)]));
			g = s; E = new Engine(g, F, onEvent); act = hot = 0; tune(); opened = Date.now();
			ws.panes.forEach((p, i) => { p.pair = s.on?.[i] && F.has(s.on[i]) ? s.on[i] : s.pairs[ws.sync.symbol ? 0 : i % s.pairs.length]; });
			shown = undefined; jKey = nKey = ''; O.close(); setPhase('play'); root.dataset.stats = ''; if (phone.matches) { ws.right = null; ws.bottom = false; }
			root.dataset.bottom = ws.bottom ? '1' : ''; root.dataset.mode = g.mode;
			toolbar(); layout(); applyLook(); D.reset(); D.use(pair()); E.newDay(T()); O.build(); panels(); replayHud(); toolbar(); placeBar();
			P.forEach((p) => p.chart.reset()); store(); refresh();
			if (over() && g.mode !== 'free') finish(); else if (!E.used() && g.segment === 0 && g.t === g.starts[0]) toast(g.mode === 'free' ? 'Сессия началась. Листай рынок кнопкой «следующая свеча» или нажми пуск' : 'Листай свечи и жди своего момента. Входить не обязательно.');
		} catch (e) { console.error(e); $('err').hidden = false; if (phase !== 'intro') intro(); } finally { root.classList.remove('loading'); }
	}
	const fresh = (mode: Mode, seed: number, k: string, extra: Partial<Save> = {}) => (f: Map<string, Feed>): Save => { const F0 = f.get(k)!, t = F0.time(startOf(F0, seed, 0)); return { v: 2, ver: 8, seed, pair: k, mode, segment: 0, rules: rulesFor(mode, extra.daily), costs: { ...COSTS }, t, starts: [t], spans: [], pairs: [k], trades: [], book: [], orders: [], draws: {}, size: { k: 'risk', v: 1 }, rr: 2, ...extra }; };
	const newSeed = () => 1 + Math.floor(Math.random() * 999999998), picked = () => root.querySelector<HTMLInputElement>('[name=pair]:checked')?.value ?? 'EURUSD';
	function begin(mode: 'own' | 'prop', extra: Partial<Save> = {}) {
		// У многих пар два архива, за разные годы. Какой выпал, видно в ссылке и в конце партии
		const same = invited && byId(invited.pair)!.id === picked(), seed = same ? invited!.seed : newSeed(), also = byId(picked())!.also, k = same ? invited!.pair : also && seed % 2 ? also : picked();
		return enter(fresh(mode, seed, k, { ...(same && invited!.mode === mode && !extra.rules ? { rival: invited!.rival } : {}), ...extra }), [k]);
	}
	function daily() { const d = today(), was = load(DAILY_KEY); if (was?.daily === d) return enter(was, pairsOf(was)); const x = dailyOf(d); return enter(fresh('own', x.seed, x.pair, { daily: d }), [x.pair]); }
	const own = (s: Setup) => enter((f) => { const F0 = f.get(s.pairs[0])!, t = F0.time(Math.max(0, F0.find(s.from!) - 1)); return { ...fresh('free', 1, s.pairs[0])(f), id: `s${Date.now().toString(36)}`, name: s.name, made: Date.now(), pairs: s.pairs, rules: s.rules, costs: s.costs, from: t, to: s.to ?? undefined, plan: s.plan.length ? s.plan : undefined, t, starts: [t] }; }, s.pairs);
	function intro() {
		pause(); store(true); runId++; closeMenu(); O.close(); g = null; setPhase('intro'); root.dataset.stats = ''; ws.right = ws.right === 'order' ? null : ws.right;
		const s = load(), e = s?.trades.at(-1)?.eq ?? START, r = s?.rules ?? (s ? rulesFor(s.mode) : null), alive = s && r && !s.out && !isDead(e, r) && !isPassed(e, r) && s.trades.length < TOTAL, free = read<Save[]>(FREE, []).filter(good), log = read<Log[]>(LOG, []);
		sessions($('ses'), [...(alive ? [s] : []), ...free], nameOf, (x) => enter(x, pairsOf(x)), (x) => sure('Удалить сессию?', 'Сделки, заметки и рисунки этой сессии пропадут. Вернуть их будет нельзя.', 'Удалить', () => { if (x.mode === 'free') write(FREE, read<Save[]>(FREE, []).filter((q) => q.id !== x.id)); else { try { localStorage.removeItem(KEY); } catch { /* без сохранения */ } } intro(); }));
		$('ses-none').hidden = !!(alive || free.length);
		const T0 = [...free.flatMap((x) => x.trades), ...(alive ? s.trades : [])].map((t) => t.r), done = [...log.flatMap((x) => x.r), ...T0], spent = [...free, ...(s ? [s] : [])].reduce((a, x) => a + (x.spent ?? 0), 0), passed = [...free, ...(s ? [s] : [])].reduce((a, x) => a + (x.passed ?? 0), 0);
		const days = new Set([...log.map((x) => dayNo(x.d)), ...free.flatMap((x) => (x.seen ? [dayNo(new Date(x.seen).toISOString().slice(0, 10))] : []))]); let k = dayNo(today()), run = 0; if (!days.has(k)) k--; while (days.has(k--)) run++;
		$('home-stats').hidden = !done.length;
		fill($('home-stats'), ([['Сделок всего', String(done.length)], ['Прибыльных', done.length ? `${nf((done.filter((x) => x > 0).length / done.length) * 100)}%` : 'нет'], ['В среднем', done.length ? `${minus(done.reduce((a, b) => a + b, 0) / done.length, 2)}R` : 'нет'], ['Просидел за графиком', spent < 60 ? '< 1 мин' : spent < 3600 ? `${Math.round(spent / 60)} мин` : `${nf(spent / 3600, 1)} ч`], ['Прожил рынка', span(passed)], ['Дней подряд', String(run)]] as [string, string][]).map(([a, b]) => h('div', null, h('span', null, a), h('b', null, b))));
		const d = today(), was = load(DAILY_KEY), mine = was?.daily === d ? was : null, fin = !!mine && (!!mine.logged || mine.trades.length >= DAILY);
		$('day-t').textContent = `График дня: ${nameOf(dailyOf(d).pair)}`; $('day-s').textContent = fin ? `Сыграно: ${signed(((mine!.trades.at(-1)?.eq ?? START) / START - 1) * 100)}. Завтра новый` : mine ? `Продолжить: ${mine.trades.length} из ${DAILY}` : `${DAILY} сделок, рынок сегодня один для всех`;
		$('invite').hidden = !invited;
		if (invited) { const rv = invited.rival; $('invite').textContent = `Тебе бросили вызов: ${nameOf(invited.pair)}, ${MODES[invited.mode].name.toLowerCase()}. ${rv ? `У друга ${signed((rv.final / START - 1) * 100)} за ${rv.n} ${plural(rv.n, 'сделку', 'сделки', 'сделок')}. ` : ''}Рынок начнётся с того же места.`; root.querySelector(`[data-act=${invited.mode}]`)!.classList.add('called'); root.querySelector<HTMLInputElement>(`[name=pair][value=${byId(invited.pair)!.id}]`)!.checked = true; if (!byId(invited.pair)?.main) $<HTMLDetailsElement>('more').open = true; }
	}

	// ---------- Панель повтора: её можно перетащить ----------
	function placeBar() { const b = $('rbar'); if (phone.matches || !ws.bar) { b.style.left = b.style.top = b.style.bottom = b.style.transform = ''; return; } const m = $('mid').getBoundingClientRect(); b.style.left = `${Math.max(0, Math.min(m.width - b.offsetWidth, ws.bar.x * m.width))}px`; b.style.top = `${Math.max(0, Math.min(m.height - b.offsetHeight, ws.bar.y * m.height))}px`; b.style.bottom = 'auto'; b.style.transform = 'none'; }
	$('r-grip').addEventListener('pointerdown', (e) => {
		const b = $('rbar'), r = b.getBoundingClientRect(), m = $('mid').getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; e.preventDefault(); $('r-grip').setPointerCapture(e.pointerId);
		const mv = (q2: PointerEvent) => { ws.bar = { x: (q2.clientX - dx - m.left) / m.width, y: (q2.clientY - dy - m.top) / m.height }; placeBar(); }, up = () => { $('r-grip').removeEventListener('pointermove', mv); keep(); };
		$('r-grip').addEventListener('pointermove', mv); $('r-grip').addEventListener('pointerup', up, { once: true }); $('r-grip').addEventListener('pointercancel', up, { once: true });
	});
	$('r-grip').addEventListener('dblclick', () => { ws.bar = null; keep(); placeBar(); });
	$('r-speed').addEventListener('input', () => { ws.speed = +$<HTMLInputElement>('r-speed').value; keep(); replayHud(); });
	$('bt-grip').addEventListener('pointerdown', (e) => { const y = e.clientY, h0 = ws.bottomH; $('bt-grip').setPointerCapture(e.pointerId); const mv = (x: PointerEvent) => { ws.bottomH = Math.max(90, Math.min(innerHeight * 0.6, h0 + y - x.clientY)); root.style.setProperty('--bt', `${ws.bottomH}px`); }, up = () => { $('bt-grip').removeEventListener('pointermove', mv); keep(); }; $('bt-grip').addEventListener('pointermove', mv); $('bt-grip').addEventListener('pointerup', up, { once: true }); });
	root.style.setProperty('--bt', `${ws.bottomH}px`);
	const ranges: [string, number, Tf][] = [['1Д', 1, 'M5'], ['5Д', 7, 'M15'], ['1М', 30, 'H1'], ['3М', 91, 'H4'], ['6М', 182, 'D'], ['1Г', 365, 'D'], ['5Л', 1826, 'W']];
	fill($('ranges'), ranges.map(([n, d, tf]) => h('button', { type: 'button', on: { click: () => { setTf(tf); P[act].chart.fit(T() - d * DAY, T()); } } }, n)));
	fill($('rt'), PANELS.map(([k, n, ic]) => h('button', { type: 'button', class: 'ib', title: n, 'aria-label': n, data: { panel: k } }, icon(ic))));

	const acts: Record<string, (b: HTMLElement) => void> = {
		home: () => intro(), menu: () => intro(), symbol: (b) => { pause(); market(b.dataset.pane ? +b.dataset.pane : act); }, 'tf-menu': tfMenu, type: typeMenu, ind: () => { pause(); indDialog(); }, layout: layoutMenu, stats: openStats, 'stats-shut': () => { root.dataset.stats = ''; }, theme: () => theme(), keys: () => { keysDialog(); }, shot: shotMenu, settings: () => { pause(); settings(); },
		full: () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.().catch(() => zen()); }, zen, cursor: () => { const t = D.tool(); if (t) D.take(null); else D.close(); },
		'hide-menu': hideMenu, 'wipe-menu': wipeMenu, live: (b) => { const p = P[+(b.closest<HTMLElement>('.pane')!.dataset.pane!)]; p.chart.toLive(); live(p); },
		play, next: () => { pause(); step(); }, back, 'go-menu': goMenu, 'go-date': () => (blind() ? canBack() : goDate()), step: speedMenu,
		qbuy: () => O.quick(1), qsell: () => O.quick(-1), qsize: (b) => menu(root, b, () => [{ head: 'Риск на сделку' }, ...[0.5, 1, 2, 5, 10].map((v): Item => ({ name: `${nf(v, v % 1 ? 1 : 0)}% баланса`, on: g!.size.k === 'risk' && g!.size.v === v, run: () => { g!.size = { k: 'risk', v }; store(); refresh(); } })), { line: true }, { head: 'Заготовка' }, ...[PRESET, ...ws.presets].map((p, i): Item => ({ name: p.name, on: ws.preset === i - 1, run: () => { ws.preset = i - 1; if (i) g!.size = { ...p.size }; keep(); refresh(); } })), { line: true }, { name: 'Купить и продать одним нажатием', on: ws.one.open, keep: true, run: () => { ws.one.open = !ws.one.open; keep(); } }]),
		'panel-shut': () => panel(null), more: (b) => menu(root, b, () => [{ name: 'Аналитика', icon: 'stats', run: openStats }, ...PANELS.slice(1).map(([k, n, ic]): Item => ({ name: n, icon: ic, run: () => panel(k) })), { line: true }, { name: 'Вид графика', icon: 'candles', run: () => typeMenu(b) }, { name: 'Сколько графиков', icon: 'layout', run: () => layoutMenu(b) }, { name: 'Снимок', icon: 'shot', run: () => void snapshot() }, { name: ws.light ? 'Тёмные панели' : 'Светлые панели', icon: 'sun', run: theme }, { name: 'Настройки', icon: 'gear', run: settings }, { line: true }, { name: 'Выйти к сессиям', icon: 'home', run: intro }]),
		pencil: () => { root.dataset.tools = root.dataset.tools ? '' : '1'; if (!root.dataset.tools) D.close(); }, bottom: () => sheet(!ws.bottom), 'close-all': () => { pause(); const l = g!.book.filter((p) => !E.shut(p.pair)); if (!l.length) return toast('Биржа закрыта, сделки пока не закрыть'); for (const p of l) E.shutBy(p); store(); refresh(); if (over()) setTimeout(finish, 900); },
		csv: () => save('sdelki.csv', tradesCsv(app, g!.trades)), 'bars-csv': () => { const f = F.get(pair())!, l = f.candles(cfg().tf, E.now(pair())); save(`${byId(pair())!.id}-${cfg().tf}.csv`, csv([['Время', 'Открытие', 'Максимум', 'Минимум', 'Закрытие'], ...l.map((b, i) => [blind() ? i - l.length + 1 : toDate(b.t).toISOString().slice(0, 16).replace('T', ' '), ...[b.o, b.h, b.l, b.c].map((v) => v.toFixed(digits(pair())).replace('.', ','))])])); },
		zone: (b) => menu(root, b, ZONES.map(([k, n]): Item => ({ name: n, on: ws.zone === k, run: () => { ws.zone = k; keep(); footer(); refresh(); } }))), pct: () => scale('pct'), log: () => scale('log'), auto: () => { P[act].chart.scale = null; P[act].chart.draw(); }, bal: () => { ws.hideBal = !ws.hideBal; keep(); refresh(); },
		own: () => begin('own'), prop: () => propDialog(root, (r) => begin('prop', { rules: r })), daily: () => daily(), setup: () => setupDialog(root, META, ws, own), 'e-play': () => { setPhase('play'); layout(); refresh(); }, again: () => { const m = g!.mode === 'prop' ? 'prop' : 'own', k = g!.pair, r = g!.rules, d = g!.daily; enter(fresh(m, newSeed(), k, d ? {} : { rules: r }), [k]); }, same: () => { const { mode, seed, pair: k, rival, rules } = g!; enter(fresh(mode, seed, k, { rival, rules }), [k]); }, share: () => void share(), save: async () => { const b = await card; if (b) save('vyzhivi-30-sdelok.png', b); },
		'ind-eye': (b) => { const u = useOf(b); u.hide = !u.hide; keep(); refresh(); }, 'ind-del': (b) => { const i = +b.dataset.pane!; cfg(i).inds = cfg(i).inds.filter((x) => x !== useOf(b)); keep(); refresh(); }, 'ind-set': (b) => { pause(); indSet(useOf(b), +b.dataset.pane!); },
		'd-enter': () => { const o = D.selected(); if (!o || (o.kind !== 'long' && o.kind !== 'short')) return; const dir = o.kind === 'long' ? 1 : -1, far = Math.abs(o.p[0].v - E.price(pair())) > E.spread(pair()) * 3; D.conceal(o.id); D.close(); O.from(dir, o.p[0].v, o.d!, o.p[1].v, far); }, 'd-emoji': (b) => emojiMenu(b),
		'd-tpl': (b) => { const o = D.selected(); if (!o) return; menu(root, b, () => [{ name: 'Запомнить этот вид', icon: 'plus', run: () => { D.pref.templates = [...D.pref.templates, { name: `Вид ${D.pref.templates.length + 1}`, style: { color: o.color, w: o.w, dash: o.dash } }].slice(-12); D.savePref(); toast('Вид сохранён. Его можно надеть на любой рисунок'); } }, ...D.pref.templates.map((t, i): Item => ({ name: t.name, color: t.style.color, run: () => D.restyle(t.style), star: { on: false, run: () => { D.pref.templates.splice(i, 1); D.savePref(); } } }))]); },
	};
	const useOf = (b: HTMLElement) => cfg(+b.dataset.pane!).inds.find((u) => u.uid === +b.dataset.uid!)!;
	const scale = (m: 'pct' | 'log') => { const c = cfg(); c.mode = c.mode === m ? 'lin' : m; P[act].chart.scale = null; keep(); footer(); refresh(); };
	const footer = () => { text($('f-zone'), ZONES.find((z) => z[0] === ws.zone)?.[1] ?? 'Терминал'); };
	footer();
	root.addEventListener('click', (e) => {
		const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button'); if (!b) return;
		const d = b.dataset;
		if (b.closest('.pane') && phase === 'play') { const i = +b.closest<HTMLElement>('.pane')!.dataset.pane!; if (i !== act) { act = hot = i; focus(); refresh(); } }
		if (d.lineAct && d.line) return O.act(d.line, d.lineAct);
		if (d.act && acts[d.act]) return acts[d.act](b);
		if (d.group) return void groupMenu(b, d.group);
		if (D.click(b)) return;
		if (d.tf) setTf(d.tf); else if (d.panel) panel(ws.right === d.panel ? null : (d.panel as PanelId)); else if (d.tab) { if (ws.tab === d.tab && ws.bottom) sheet(false); else { ws.tab = d.tab as Ws['tab']; sheet(true); } } else if (d.show) setPair(d.show); else if (d.off) dropPair(d.off);
		else if (d.order) O.edit(+d.order); else if (d.drop) { E.drop(+d.drop); toast('Ордер снят'); store(); refresh(); } else if (d.part) { const p = g!.book.find((x) => x.id === +d.part!); if (p) O.partials(p); } else if (d.shut) { const p = g!.book.find((x) => x.id === +d.shut!); if (p) { O.shut(p); if (over()) setTimeout(finish, 900); } } else if (d.trade) showTrade(+d.trade);
	});
	addEventListener('keydown', key);
	addEventListener('resize', () => { topbar(); placeBar(); if (g) refresh(); });
	addEventListener('pagehide', () => store(true));
	document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); store(true); } opened = Date.now(); });
	setInterval(() => { if (g && phase === 'play' && !document.hidden) { g.spent = (g.spent ?? 0) + Math.min(20, (Date.now() - opened) / 1000); store(); } opened = Date.now(); }, 15000);
	// Проверкам нужен доступ к ходу партии
	(root as any).game = { get E() { return E; }, get g() { return g; }, ws, P, O, D, go, step, F };
	applyLook(); intro();
}
