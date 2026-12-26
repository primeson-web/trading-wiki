// Окно заявки, линии сделок на графике и частичное закрытие.
import type { Open } from '../lib/account';
import { floating, notional } from '../lib/account';
import type { Size, Ticket } from '../lib/engine';
import { kindAt, leftOf, resultR, type Take } from '../lib/replay';
import type { App, Preset } from './term-app';
import type { Line } from './term-chart';
import { closeMenu, dialog, fill, h, ib, icon, lotsText, menu, minus, money, nf, plural, rows, sgn, text, toNum } from './term-dom';

type TypeId = 'market' | 'limit' | 'stop';
interface Draft { id?: number; pair: string; dir: 1 | -1; type: TypeId; at: number; sl: boolean; stop: number; tp: boolean; tps: Take[]; be: { on: boolean; k: 'r' | 'price'; v: number }; tags: string[]; note: string; plan: string[]; own: boolean }
const UNITS: [Size['k'], string][] = [['risk', '% риска'], ['usd', '$ риска'], ['lots', 'лоты']];
const CHIPS: Record<Size['k'], number[]> = { risk: [0.5, 1, 2, 5], usd: [50, 100, 200, 500], lots: [0.1, 0.5, 1, 2] };
export const GREEN = '#22a884', RED = '#e5484d', BLUE = '#4a8dff', AMBER = '#f0a43a';
export const PRESET: Preset = { name: 'Стоп по рынку, цель 1:2', size: { k: 'risk', v: 1 }, sl: { k: 'atr', v: 1.5 }, tps: [{ r: 2, share: 1 }], be: null, tags: [] };

export function createOrder(app: App) {
	const box = h('div', { class: 'ord' });
	let d: Draft | null = null;
	const E = () => app.E(), pip = (p: string) => E().feed(p).pip, snap = (p: string, v: number) => { const s = E().feed(p).meta.scale; return Math.round(v * s) / s; };
	const minStop = (p: string) => Math.max(E().spread(p) * 1.5, pip(p) * 0.5);
	const size = () => app.g().size, entry = () => (d!.type === 'market' ? E().price(d!.pair) : d!.at);
	const preset = () => app.ws.presets[app.ws.preset] ?? PRESET;

	// ---------- Заявка ----------
	function levels(pair: string, dir: 1 | -1, at: number, p = preset()) {
		const f = E().feed(pair), last = f.candles('M15', E().now(pair)).slice(-15, -1), m15 = last.reduce((a, b) => a + b.h - b.l, 0) / Math.max(1, last.length);
		const raw = p.sl?.k === 'pips' ? p.sl.v * f.pip : (p.sl?.v ?? 1.5) * (pair === app.pair() ? app.range() : m15), dist = Math.max(minStop(pair), E().spread(pair) * (p.sl?.k === 'pips' ? 1.5 : 6), raw);
		return { stop: snap(pair, at - dir * dist), tps: p.tps.map((x) => ({ v: snap(pair, at + dir * dist * x.r), share: x.share })) };
	}
	function start(dir: 1 | -1, type: TypeId = 'market', at?: number) {
		const no = E().over() ? 'Партия закончена' : E().room() <= 0 ? 'Сделки партии закончились. Дождись, чем кончатся открытые' : '';
		if (no) return app.toast(no);
		app.pause();
		const pair = app.pair(), px = E().price(pair), p = preset();
		if (type === 'market' && E().shut(pair)) { type = 'limit'; app.toast(`${app.name(pair)}: биржа закрыта. Можно поставить ордер, он сработает после открытия`); }
		at = snap(pair, type === 'market' ? px : at ?? px + (type === 'limit' ? -dir : dir) * Math.max(app.range(), E().spread(pair) * 2));
		const l = levels(pair, dir, at, p);
		d = { pair, dir, type: type === 'market' ? type : kindAt(dir, at, px), at, sl: !!p.sl, stop: l.stop, tp: p.tps.length > 0, tps: l.tps.length ? l.tps : [{ v: snap(pair, at + 2 * (at - l.stop)), share: 1 }], be: { on: p.be !== null, k: 'r', v: p.be ?? 1 }, tags: [...p.tags], note: '', plan: [], own: false };
		app.g().size = { ...app.g().size, ...(app.ws.presets[app.ws.preset] ? p.size : {}) };
		build(); app.panel('order'); app.refresh();
	}
	function edit(id: number) {
		const o = app.g().orders.find((x) => x.id === id);
		if (!o) return;
		app.pause();
		const tps = [...(o.takes ?? []), ...(o.target === null ? [] : [{ v: o.target, share: 1 - (o.takes ?? []).reduce((a, x) => a + x.share, 0) }])];
		d = { id, pair: o.pair, dir: o.dir, type: o.kind, at: o.at, sl: o.stop !== null, stop: o.stop ?? levels(o.pair, o.dir, o.at).stop, tp: tps.length > 0, tps: tps.length ? tps : levels(o.pair, o.dir, o.at).tps, be: { on: o.be != null, k: 'price', v: o.be ?? 0 }, tags: o.tags ?? [], note: o.note ?? '', plan: o.plan ?? [], own: true };
		app.g().size = { ...o.size };
		build(); app.panel('order'); app.refresh();
	}
	function cancel() { d = null; build(); app.refresh(); }
	/** Заявка для движка. */
	function ticket(): Omit<Ticket, 'id' | 'kind'> {
		const at = entry(), sum = d!.tps.reduce((a, x) => a + x.share, 0), far = [...d!.tps].sort((a, b) => d!.dir * (a.v - b.v)), full = d!.tp && sum > 0.999;
		const be = !d!.be.on ? null : d!.be.k === 'price' ? d!.be.v : at + d!.dir * Math.abs(at - d!.stop) * d!.be.v;
		return { pair: d!.pair, dir: d!.dir, at, stop: d!.sl ? d!.stop : null, target: full ? far.at(-1)!.v : null, takes: d!.tp ? (full ? far.slice(0, -1) : far) : [], be, size: { ...size() }, tags: d!.tags.length ? d!.tags : undefined, note: d!.note || undefined, plan: d!.plan.length ? d!.plan : undefined };
	}
	function problem(): string | null {
		const at = entry(), o = ticket(), gap = minStop(d!.pair);
		if (d!.sl && d!.dir * (at - d!.stop) < gap) return 'Стоп слишком близко ко входу или с другой стороны';
		if (d!.tp && d!.tps.some((x) => d!.dir * (x.v - at) < gap)) return 'Цель слишком близко ко входу или с другой стороны';
		if (d!.tp && d!.tps.reduce((a, x) => a + x.share, 0) > 1.001) return 'Доли целей вместе больше 100%';
		if (d!.type !== 'market' && Math.abs(at - E().price(d!.pair)) < E().spread(d!.pair)) return 'Цена ордера слишком близко к текущей. Войди по рынку';
		if (d!.be.on && d!.dir * (o.be! - at) <= 0) return 'Безубыток включается в прибыли, а эта цена ниже входа';
		return E().refuse(o, d!.type === 'market');
	}
	function submit() {
		if (!d) return;
		const no = problem(), o = ticket(), was = d;
		if (no) return app.toast(no, 'neg');
		if (d.type === 'market') { if (!E().market(o)) return; app.ding('open'); app.toast(`${o.dir > 0 ? 'Куплено' : 'Продано'}: ${app.name(o.pair)} по ${E().price(o.pair).toFixed(app.digits(o.pair))}`); }
		else { const t = E().place({ ...o, id: d.id }); app.toast(`${t.kind === 'limit' ? 'Лимитный' : 'Стоповый'} ордер ${was.id ? 'изменён' : 'стоит'}. Листай дальше`); }
		app.g().rr = Math.abs((was.tps[0]?.v ?? entry()) - o.at) / Math.max(1e-9, Math.abs(o.at - was.stop));
		d = null; build(); if (innerWidth < 900) app.panel(null);
		app.store(); app.refresh();
	}
	/** Сделка одним нажатием: по заготовке, без окна заявки. */
	function quick(dir: 1 | -1) {
		if (!app.ws.one.open) return start(dir);
		start(dir); if (!d) return;
		if (d.type === 'market') submit();
	}
	/** Время идёт: заявка по рынку держится за цену, пока игрок сам не сдвинул уровни. */
	function follow() {
		if (!d) return;
		if (d.pair !== app.pair()) { d = null; build(); return; }
		if (d.type === 'market' && !d.own) { const l = levels(d.pair, d.dir, E().price(d.pair)); d.stop = l.stop; d.tps = d.tps.map((x, i) => (l.tps[i] ? { ...x, v: l.tps[i].v } : x)); }
		else if (d.type !== 'market') d.type = kindAt(d.dir, d.at, E().price(d.pair));
		sync();
	}
	/** Переносит вход вместе со стопом и целями. */
	function moveAt(v: number) { const k = snap(d!.pair, v) - entry(); d!.at = snap(d!.pair, v); d!.stop = snap(d!.pair, d!.stop + k); d!.tps.forEach((x) => (x.v = snap(d!.pair, x.v + k))); if (d!.be.k === 'price') d!.be.v += k; d!.type = kindAt(d!.dir, d!.at, E().price(d!.pair)); d!.own = true; }
	function setType(t: TypeId) {
		if (!d || d.type === t) return;
		const px = E().price(d.pair), gap = Math.max(app.range(), E().spread(d.pair) * 2);
		moveAt(t === 'market' ? px : px + (t === 'limit' ? -d.dir : d.dir) * gap); d.type = t; d.own = t !== 'market'; app.refresh();
	}
	function flip(dir: 1 | -1) { if (!d || d.dir === dir) return; const at = entry(), m = (v: number) => snap(d!.pair, 2 * at - v); d.dir = dir; d.stop = m(d.stop); d.tps.forEach((x) => (x.v = m(x.v))); if (d.be.k === 'price') d.be.v = m(d.be.v); if (d.type !== 'market') d.type = kindAt(dir, d.at, E().price(d.pair)); app.refresh(); }
	function addTp() { if (!d) return; const at = entry(), dist = Math.abs(at - d.stop), far = Math.max(...d.tps.map((x) => Math.abs(x.v - at)), dist); d.tps = [...d.tps.map((x) => ({ ...x })), { v: snap(d.pair, at + d.dir * (far + dist)), share: 0 }]; const n = d.tps.length; d.tps.forEach((x, i) => (x.share = i < n - 1 ? Math.floor(100 / n) / 100 : 1 - (Math.floor(100 / n) * (n - 1)) / 100)); d.own = true; build(); app.refresh(); }

	// ---------- Окно ----------
	const F: Record<string, any> = {};
	const field = (k: string, set: (v: number) => void, label: string, cls = '') => (F[k] = h('input', { type: 'text', inputMode: 'decimal', class: cls, 'aria-label': label, autocomplete: 'off', on: { change: (e: Event) => { const v = toNum((e.target as HTMLInputElement).value); if (Number.isFinite(v)) set(v); app.refresh(); sync(true); }, keydown: (e: KeyboardEvent) => { if (e.key === 'Enter') (e.target as HTMLElement).blur(); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const p = d ? pip(d.pair) : 1, v = toNum((e.target as HTMLInputElement).value), step = k.includes('at') || k === 'stop' || /^tp\d/.test(k) ? p : k === 'size' ? (size().k === 'usd' ? 10 : 0.1) : 1; if (Number.isFinite(v)) { set(+(v + (e.key === 'ArrowUp' ? step : -step)).toFixed(6)); app.refresh(); sync(true); } e.preventDefault(); } } } }));
	const tick = (k: string, label: string, on: (v: boolean) => void) => h('label', { class: 'sw' }, (F[k] = h('input', { type: 'checkbox', on: { change: (e: Event) => { on((e.target as HTMLInputElement).checked); build(); app.refresh(); } } })), h('i'), h('span', null, label));
	const put = (k: string, v: string, force = false) => { const el = F[k] as HTMLInputElement | undefined; if (el && (force || document.activeElement !== el) && el.value !== v) el.value = v; };
	function build() {
		for (const k of Object.keys(F)) delete F[k];
		if (!d) {
			fill(box, h('p', { class: 'mute' }, 'Нажми «Купить» или «Продать», и на графике появятся линии входа, стопа и цели. Их можно тянуть.'),
				h('div', { class: 'duo' }, h('button', { type: 'button', class: 'sell', on: { click: () => start(-1) } }, 'Продать'), h('button', { type: 'button', class: 'buy', on: { click: () => start(1) } }, 'Купить')),
				h('div', { class: 'duo' }, h('button', { type: 'button', class: 'line', on: { click: () => start(1, 'limit') } }, 'Лимитный'), h('button', { type: 'button', class: 'line', on: { click: () => start(1, 'stop') } }, 'Стоповый')), presetRow());
			return;
		}
		const seg = (list: [string, string][], cur: string, set: (v: string) => void) => h('div', { class: 'seg', role: 'group' }, list.map(([k, n]) => h('button', { type: 'button', 'aria-pressed': k === cur, on: { click: () => { set(k); build(); sync(); } } }, n)));
		fill(box,
			h('div', { class: 'sides' }, h('button', { type: 'button', class: 'sell', 'aria-pressed': d.dir < 0, on: { click: () => { flip(-1); build(); sync(); } } }, 'Продать', (F.bid = h('small'))), h('button', { type: 'button', class: 'buy', 'aria-pressed': d.dir > 0, on: { click: () => { flip(1); build(); sync(); } } }, 'Купить', (F.ask = h('small')))),
			d.id ? null : seg([['market', 'По рынку'], ['limit', 'Лимитный'], ['stop', 'Стоповый']], d.type, (v) => setType(v as TypeId)),
			d.type === 'market' ? null : h('div', { class: 'f' }, h('span', null, 'Цена входа'), field('at', (v) => moveAt(v), 'Цена входа')),
			h('div', { class: 'f' }, h('span', null, 'Объём'), h('div', { class: 'join' }, field('size', (v) => { size().v = Math.max(0.01, v); }, 'Объём'), h('select', { 'aria-label': 'В чём считать объём', on: { change: (e: Event) => unit((e.target as HTMLSelectElement).value as Size['k']) } }, UNITS.map(([k, n]) => h('option', { value: k, selected: k === size().k }, n))))),
			h('div', { class: 'chips' }, CHIPS[size().k].map((v) => h('button', { type: 'button', on: { click: () => { size().v = v; app.refresh(); sync(true); } } }, nf(v, v % 1 ? 1 : 0)))),
			h('div', { class: 'f' }, tick('sl', 'Стоп-лосс', (v) => { d!.sl = v; d!.own = true; }), d.sl ? field('stop', (v) => { d!.stop = snap(d!.pair, v); d!.own = true; }, 'Цена стопа') : null, (F.slt = h('small'))),
			h('div', { class: 'f' }, tick('tp', 'Тейк-профит', (v) => { d!.tp = v; d!.own = true; }), h('button', { type: 'button', class: 'mini', hidden: !d.tp || d.tps.length > 4, on: { click: addTp } }, '+ ещё цель')),
			d.tp ? d.tps.map((_, i) => h('div', { class: 'tp' }, h('b', null, `${i + 1}`), field(`tp${i}`, (v) => { d!.tps[i].v = snap(d!.pair, v); d!.own = true; }, `Цель ${i + 1}`), (F[`tr${i}`] = h('small')), h('label', null, field(`ts${i}`, (v) => { d!.tps[i].share = Math.min(1, Math.max(0.01, v / 100)); d!.own = true; }, `Доля цели ${i + 1}, %`, 'pct'), '%'), d!.tps.length > 1 ? h('button', { type: 'button', class: 'ib', title: 'Убрать цель', 'aria-label': 'Убрать цель', on: { click: () => { const [x] = d!.tps.splice(i, 1); d!.tps.at(-1)!.share += x.share; build(); app.refresh(); } } }, icon('close')) : null)) : null,
			h('div', { class: 'f' }, tick('be', 'Автобезубыток', (v) => { d!.be.on = v; }), d.be.on ? h('div', { class: 'join' }, field('bev', (v) => { d!.be.v = v; }, 'Когда ставить стоп в безубыток'), h('select', { 'aria-label': 'Условие', on: { change: (e: Event) => { const k = (e.target as HTMLSelectElement).value as 'r' | 'price', at = entry(), dist = Math.abs(at - d!.stop); d!.be.v = k === 'r' ? +(Math.abs(d!.be.v - at) / dist).toFixed(2) : snap(d!.pair, at + d!.dir * dist * d!.be.v); d!.be.k = k; app.refresh(); sync(true); } } }, h('option', { value: 'r', selected: d.be.k === 'r' }, 'R'), h('option', { value: 'price', selected: d.be.k === 'price' }, 'цена'))) : null),
			h('details', { open: !!(d.tags.length || d.note || d.plan.length) }, h('summary', null, 'Метки, план, заметка'),
				h('div', { class: 'tags' }, app.ws.tags.map((t) => h('button', { type: 'button', 'aria-pressed': d!.tags.includes(t), on: { click: (e: Event) => { d!.tags = d!.tags.includes(t) ? d!.tags.filter((x) => x !== t) : [...d!.tags, t]; (e.target as HTMLElement).setAttribute('aria-pressed', String(d!.tags.includes(t))); } } }, t)), h('input', { type: 'text', placeholder: '+ метка', maxLength: 24, 'aria-label': 'Новая метка', on: { change: (e: Event) => { const v = (e.target as HTMLInputElement).value.trim(); if (v && !app.ws.tags.includes(v)) { app.ws.tags.push(v); app.keep(); } if (v) d!.tags = [...new Set([...d!.tags, v])]; build(); sync(); } } })),
				plan().map((x) => h('label', { class: 'plan' }, h('input', { type: 'checkbox', checked: d!.plan.includes(x), on: { change: (e: Event) => { d!.plan = (e.target as HTMLInputElement).checked ? [...d!.plan, x] : d!.plan.filter((q) => q !== x); } } }), x)),
				h('textarea', { rows: 2, placeholder: 'Почему вхожу', maxLength: 500, 'aria-label': 'Заметка', value: d.note, on: { input: (e: Event) => { d!.note = (e.target as HTMLTextAreaElement).value; } } })),
			(F.sum = h('dl', { class: 'sum' })), (F.err = h('p', { class: 'err', role: 'status' })),
			h('div', { class: 'duo' }, h('button', { type: 'button', class: 'line', on: { click: () => { if (d?.id) { E().drop(d.id); app.toast('Ордер снят'); app.store(); } cancel(); if (innerWidth < 900) app.panel(null); } } }, d.id ? 'Снять ордер' : 'Отмена'), (F.ok = h('button', { type: 'button', class: d.dir > 0 ? 'buy' : 'sell', on: { click: submit } }))),
			presetRow());
		F.sl.checked = d.sl; F.tp.checked = d.tp; F.be.checked = d.be.on;
		sync(true);
	}
	const plan = () => app.g().plan ?? app.ws.plan;
	function unit(k: Size['k']) { const s = E().sizeOf({ pair: d!.pair, at: entry(), stop: d!.sl ? d!.stop : null, size: size() }); app.g().size = { k, v: k === 'risk' ? +s.risk.toFixed(2) : k === 'usd' ? Math.round(s.unit) : Math.max(0.01, +s.lots.toFixed(2)) }; build(); app.refresh(); }
	function presetRow() {
		return h('div', { class: 'preset' }, h('button', { type: 'button', class: 'mini', on: { click: (e: Event) => menu(app.root, e.currentTarget as HTMLElement, () => [
			{ head: 'Заготовки заявок' }, ...[PRESET, ...app.ws.presets].map((p, i) => ({ name: p.name, on: app.ws.preset === i - 1 || (i === 0 && !app.ws.presets[app.ws.preset]), run: () => { app.ws.preset = i - 1; app.keep(); if (d) { const { dir, type, at } = d; start(dir, type, at); } else build(); } })),
			{ line: true }, ...(d ? [{ name: 'Сохранить эту заявку', icon: 'plus', run: savePreset }] : []), ...(app.ws.presets[app.ws.preset] ? [{ name: 'Удалить выбранную', icon: 'trash', run: () => { app.ws.presets.splice(app.ws.preset, 1); app.ws.preset = -1; app.keep(); build(); } }] : []),
		]) } }, `Заготовка: ${preset().name}`));
	}
	function savePreset() {
		const at = entry(), dist = Math.abs(at - d!.stop), p: Preset = { name: '', size: { ...size() }, sl: d!.sl ? { k: 'pips', v: +(dist / pip(d!.pair)).toFixed(1) } : null, tps: d!.tp ? d!.tps.map((x) => ({ r: +(Math.abs(x.v - at) / dist).toFixed(2), share: x.share })) : [], be: d!.be.on ? (d!.be.k === 'r' ? d!.be.v : +(Math.abs(d!.be.v - at) / dist).toFixed(2)) : null, tags: d!.tags };
		const name = h('input', { type: 'text', maxLength: 40, value: `Стоп ${nf(p.sl?.v ?? 0, 1)} п., ${p.tps.map((x) => `${nf(x.r, 1)}R`).join(' и ') || 'без цели'}`, 'aria-label': 'Имя заготовки' });
		const close = dialog(app.root, 'Новая заготовка', [h('p', { class: 'mute' }, 'Запомнит объём, стоп в пунктах, цели в R, безубыток и метки.'), name, h('button', { type: 'button', class: 'buy', on: { click: () => { p.name = name.value.trim() || 'Моя заготовка'; app.ws.presets.push(p); app.ws.preset = app.ws.presets.length - 1; app.keep(); close(); build(); sync(); } } }, 'Сохранить')]);
	}
	function sync(force = false) {
		if (!d) return;
		const f = app.digits(d.pair), at = entry(), px = E().price(d.pair), dist = Math.abs(at - d.stop), s = E().sizeOf({ pair: d.pair, at, stop: d.sl ? d.stop : null, size: size() }), sp = E().spread(d.pair);
		text(F.bid, px.toFixed(f)); text(F.ask, (px + sp).toFixed(f));
		put('at', at.toFixed(f), force); put('size', nf(size().v, size().k === 'usd' ? 0 : 2).replace(/,?0+$/, (m) => (m.startsWith(',') ? '' : m)), force); put('stop', d.stop.toFixed(f), force);
		if (d.be.on) put('bev', d.be.k === 'r' ? String(d.be.v).replace('.', ',') : d.be.v.toFixed(f), force);
		text(F.slt, d.sl ? `${nf(dist / pip(d.pair), 1)} п.` : 'без стопа');
		let win = 0;
		d.tps.forEach((x, i) => { put(`tp${i}`, x.v.toFixed(f), force); put(`ts${i}`, String(Math.round(x.share * 100)), force); const r = (d!.dir * (x.v - at) - sp) / s.dist; win += s.unit * r * x.share; if (F[`tr${i}`]) text(F[`tr${i}`], d!.sl ? `${nf(Math.abs(x.v - at) / dist, 1)}R` : sgn(s.unit * r)); });
		const no = problem(), loss = d.sl ? s.unit * (1 + sp / dist) : 0;
		fill(F.sum, ([['Объём', `${lotsText(s.lots)} ${plural(Math.round(s.lots), 'лот', 'лота', 'лотов')}`], ['Риск', d.sl ? `${sgn(-loss)} (${nf((loss / E().balance()) * 100, 1)}%)` : 'не ограничен'], ['Прибыль', d.tp ? sgn(win) : 'не ограничена'], ['Риск к прибыли', d.sl && d.tp ? `1:${nf(win / loss, 1)}` : 'нет'], ['Маржа', money(s.margin)]] as const).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v))));
		text(F.err, no ?? ''); F.ok.disabled = !!no;
		text(F.ok, d.id ? 'Сохранить ордер' : d.type === 'market' ? (d.dir > 0 ? 'Купить' : 'Продать') : 'Поставить ордер');
	}

	// ---------- Линии ----------
	function lines(pair: string): Line[] {
		const out: Line[] = [], g = app.g(), x = E(), sp = x.spread(pair), hide = app.ws.hidePos;
		if (!hide) for (const p of x.on(pair)) {
			const at = (v: number, share = leftOf(p)) => sgn(p.unit * share * resultR(p, v, sp)), pl = floating(p, x.quote(pair)), side = p.dir > 0 ? 'Покупка' : 'Продажа', used = (p.takes ?? []).reduce((a, q) => a + q.share, 0);
			out.push({ key: `p${p.id}`, v: p.entry, color: p.dir > 0 ? BLUE : AMBER, text: `${side} ${lotsText(x.lots(p))}  ${app.ws.hideBal ? minus(pl / p.unit, 2) + 'R' : sgn(pl)}`, sign: pl, fill: true, btns: [...(used < leftOf(p) - 0.02 && (p.takes?.length ?? 0) < 4 ? [{ act: 'tp', text: '+TP', title: 'Добавить цель' }] : []), ...(p.stop === null ? [{ act: 'sl', text: '+SL', title: 'Поставить стоп' }] : p.stop !== p.entry && p.dir * (x.price(pair) - p.entry) > sp ? [{ act: 'be', text: 'БУ', title: 'Стоп в безубыток' }] : []), { act: 'x', text: '✕', title: 'Закрыть всю сделку или часть' }] });
			if (p.stop !== null) out.push({ key: `s${p.id}`, v: p.stop, color: RED, dash: true, drag: true, text: p.stop === p.entry ? 'SL в ноль' : `SL ${at(p.stop)}`, btns: [{ act: 'nosl', text: '✕', title: 'Убрать стоп' }] });
			(p.takes ?? []).forEach((q, i) => out.push({ key: `k${p.id}.${i}`, v: q.v, color: GREEN, dash: true, drag: true, text: `TP${i + 1} ${nf(q.share * 100)}% ${at(q.v, q.share)}`, btns: [{ act: 'notake', text: '✕', title: 'Убрать цель' }] }));
			if (p.target !== null) out.push({ key: `t${p.id}`, v: p.target, color: GREEN, dash: true, drag: true, text: `TP ${at(p.target, Math.max(0, leftOf(p) - used))}`, btns: [{ act: 'notp', text: '✕', title: 'Убрать цель' }] });
			if (p.be != null) out.push({ key: `b${p.id}`, v: p.be, color: '#8a93a1', dash: true, drag: true, text: 'здесь стоп встанет в безубыток', btns: [{ act: 'nobe', text: '✕', title: 'Убрать' }] });
		}
		if (!hide) for (const o of g.orders) if (o.pair === pair && o.id !== d?.id) out.push({ key: `o${o.id}`, v: o.at, color: o.dir > 0 ? BLUE : AMBER, dash: true, drag: true, text: `${o.dir > 0 ? 'Buy' : 'Sell'} ${o.kind === 'limit' ? 'Limit' : 'Stop'} ${lotsText(x.sizeOf(o).lots)}`, btns: [{ act: 'edit', text: '✎', title: 'Изменить ордер' }, { act: 'drop', text: '✕', title: 'Снять ордер' }] });
		if (d?.pair === pair) {
			const e = entry(), s = x.sizeOf({ pair, at: e, stop: d.sl ? d.stop : null, size: size() }), m = (v: number, share = 1) => sgn((s.unit * share * (d!.dir * (v - e) - sp)) / s.dist);
			out.push({ key: 'de', v: e, color: d.dir > 0 ? BLUE : AMBER, dash: d.type !== 'market', drag: d.type !== 'market', fill: true, text: `${d.dir > 0 ? 'Купить' : 'Продать'}${d.type === 'market' ? '' : d.type === 'limit' ? ', лимит' : ', стоп'} ${lotsText(s.lots)}`, btns: [{ act: 'dok', text: '✓', title: 'Подтвердить' }, { act: 'dno', text: '✕', title: 'Отменить' }] });
			if (d.sl) out.push({ key: 'ds', v: d.stop, color: RED, dash: true, drag: true, text: `SL ${m(d.stop)}` });
			if (d.tp) d.tps.forEach((q, i) => out.push({ key: `d${i}`, v: q.v, color: GREEN, dash: true, drag: true, text: `TP${d!.tps.length > 1 ? i + 1 : ''} ${m(q.v, q.share)}` }));
		}
		return out;
	}
	const find = (key: string) => app.g().book.find((p) => p.id === parseInt(key.slice(1), 10));
	let before: { key: string; back(): void } | null = null;
	/** Линию тянут по графику. */
	function drag(key: string, v: number, done: boolean) {
		if (key[0] === 'd' && d) {
			v = snap(d.pair, v); d.own = true;
			if (key === 'de') moveAt(v); else if (key === 'ds') d.stop = v; else d.tps[+key.slice(1)].v = v;
			app.refresh(); if (done) sync(true);
			return;
		}
		if (key[0] === 'o') {
			const o = app.g().orders.find((q) => q.id === +key.slice(1)); if (!o) return;
			const px = E().price(o.pair), gap = E().spread(o.pair) * 1.2; v = snap(o.pair, Math.abs(v - px) < gap ? px + (v >= px ? gap : -gap) : v);
			if (before?.key !== key) { const c = JSON.stringify(o); before = { key, back: () => Object.assign(o, JSON.parse(c)) }; }
			const k = v - o.at; o.at = v; if (o.stop !== null) o.stop += k; if (o.target !== null) o.target += k; if (o.be != null) o.be += k; o.takes?.forEach((q) => (q.v += k)); o.kind = kindAt(o.dir, v, px);
			return end(done);
		}
		const p = find(key); if (!p) return;
		const px = E().price(p.pair), gap = E().spread(p.pair) * 1.05, i = +(key.split('.')[1] ?? 0);
		if (before?.key !== key) { const c = JSON.stringify([p.stop, p.target, p.takes, p.be]); before = { key, back: () => { [p.stop, p.target, p.takes, p.be] = JSON.parse(c); } }; }
		v = snap(p.pair, v);
		if (key[0] === 's') p.stop = p.dir > 0 ? Math.min(v, px - gap) : Math.max(v, px + gap);
		else { const q = p.dir > 0 ? Math.max(v, px + gap) : Math.min(v, px - gap); if (key[0] === 't') p.target = q; else if (key[0] === 'b') p.be = q; else if (p.takes?.[i]) p.takes[i].v = q; }
		end(done);
	}
	function end(done: boolean) {
		app.refresh(); if (!done || !before) return;
		const b = before; before = null;
		if (app.ws.one.edit) return app.store();
		let ok = false;
		const close = dialog(app.root, 'Перенести уровень?', h('div', { class: 'duo' }, h('button', { type: 'button', class: 'line', on: { click: () => close() } }, 'Вернуть как было'), h('button', { type: 'button', class: 'buy', on: { click: () => { ok = true; close(); } } }, 'Перенести')), { onClose: () => { if (!ok) b.back(); app.store(); app.refresh(); } });
	}
	/** Кнопки на ярлыках линий. */
	function act(key: string, a: string) {
		if (a === 'dok') return submit();
		if (a === 'dno') return cancel();
		if (a === 'edit') return edit(+key.slice(1));
		if (a === 'drop') { E().drop(+key.slice(1)); app.toast('Ордер снят'); app.store(); return app.refresh(); }
		const p = find(key); if (!p) return;
		const px = E().price(p.pair), i = +(key.split('.')[1] ?? 0);
		if (a === 'x') return app.ws.one.close ? shut(p) : partials(p);
		if (a === 'be') p.stop = p.entry;
		if (a === 'sl') p.stop = snap(p.pair, px - p.dir * Math.max(E().spread(p.pair) * 6, app.range() * 1.5));
		if (a === 'nosl') { p.stop = null; app.toast('Стопа больше нет. Убыток ничем не ограничен', 'neg'); }
		if (a === 'notp') p.target = null;
		if (a === 'nobe') p.be = null;
		if (a === 'notake') p.takes = p.takes!.filter((_, k) => k !== i);
		if (a === 'tp') {
			const all = [px, p.entry, ...(p.takes ?? []).map((q) => q.v), ...(p.target === null ? [] : [p.target])], far = p.dir > 0 ? Math.max(...all) : Math.min(...all), used = (p.takes ?? []).reduce((q, w) => q + w.share, 0), left = leftOf(p) - used;
			if (p.target === null && !p.takes?.length) p.target = snap(p.pair, far + p.dir * p.dist);
			else p.takes = [...(p.takes ?? []), { v: snap(p.pair, p.target === null ? far + p.dir * p.dist : (px + p.target) / 2), share: Math.round((left / 2) * 100) / 100 }];
		}
		app.store(); app.refresh();
	}
	function shut(p: Open, share = 1) {
		app.pause();
		if (!E().shutBy(p, share)) return app.toast(`${app.name(p.pair)}: биржа закрыта, сделку пока не закрыть`);
		app.store(); app.refresh();
	}
	/** Закрыть часть: ползунок и быстрые доли. */
	function partials(p: Open) {
		app.pause();
		let v = 100;
		const q = E().quote(p.pair), pl = floating(p, q), lots = E().lots(p), out = h('p', { class: 'big' }), b = h('button', { type: 'button', class: 'sell' }), n = h('input', { type: 'number', min: 1, max: 100, step: 1, 'aria-label': 'Процент' }), r = h('input', { type: 'range', min: 1, max: 100, step: 1, 'aria-label': 'Какую часть закрыть, %' });
		const set = (x: number, from?: HTMLElement) => { if (!Number.isFinite(x)) return; v = Math.min(100, Math.max(1, Math.round(x))); if (from !== n) n.value = String(v); r.value = String(v); r.style.setProperty('--v', `${v}%`); out.textContent = `${lotsText((lots * v) / 100)} из ${lotsText(lots)} лота, ${sgn((pl * v) / 100, 2)}`; b.textContent = v === 100 ? 'Закрыть всё' : `Закрыть ${v}%`; };
		n.addEventListener('input', () => set(+n.value, n)); r.addEventListener('input', () => set(+r.value));
		const close = dialog(app.root, `Закрыть: ${app.name(p.pair)}`, [out, h('div', { class: 'part' }, r, h('label', null, n, '%')), h('div', { class: 'chips' }, [25, 50, 75, 100].map((x) => h('button', { type: 'button', on: { click: () => set(x) } }, `${x}%`))), p.parts?.length ? h('p', { class: 'mute' }, `Уже закрыто ${nf((1 - leftOf(p)) * 100)}% начального объёма.`) : null, h('p', { class: 'mute' }, `Объём сделки сейчас ${money(notional(p))}.`), b]);
		b.addEventListener('click', () => { close(); shut(p, v / 100); });
		set(100);
	}
	return { box, start, edit, cancel, submit, quick, follow, lines, drag, act, partials, shut, build, sync, flip, setType, draft: () => d, close: () => { d = null; closeMenu(); }, preset,
		/** Заявка из нарисованной позиции. */
		from(dir: 1 | -1, at: number, stop: number, target: number, far: boolean) { start(dir, far ? 'limit' : 'market', far ? at : undefined); if (!d) return; if (far) { d.at = at; d.type = kindAt(dir, at, E().price(d.pair)); } d.stop = snap(d.pair, stop); d.sl = d.tp = true; d.tps = [{ v: snap(d.pair, target), share: 1 }]; d.own = true; build(); app.refresh(); } };
}
export { ib, rows };
