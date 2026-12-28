// Аналитика, журнал и симуляторы. Считает src/lib/stats.ts, разбор ошибок src/lib/review.ts.
import { MISTAKES } from '../data/links';
import { review, TAGS } from '../lib/review';
import type { Feed, News } from '../lib/replay';
import { csv, moneyIn, monte, rrSim, stats, type Group } from '../lib/stats';
import type { Trade } from '../lib/survive';
import type { App } from './term-app';
import { fill, h, icon, menu, minus, money, nf, plural, save, sgn, span, spark, type Kid } from './term-dom';

const HOW = { stop: 'стоп', target: 'цель', hand: 'рукой', rule: 'лимит', margin: 'маржа' };
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const GREEN = '#22a884', RED = '#e5484d';
export const side = (t: { dir: number }) => (t.dir > 0 ? 'Покупка' : 'Продажа');

/** Полная запись сделки: метки, план, заметка, снимок. */
export function entryForm(app: App, t: Trade, done: () => void) {
	const plan = app.g().plan ?? app.ws.plan, put = () => { app.store(); done(); };
	const tags = h('div', { class: 'tags' }), draw = () => { fill(tags, [...new Set([...app.ws.tags, ...(t.tags ?? [])])].map((x) => h('button', { type: 'button', 'aria-pressed': !!t.tags?.includes(x), on: { click: () => { t.tags = t.tags?.includes(x) ? t.tags.filter((q) => q !== x) : [...(t.tags ?? []), x]; put(); draw(); } } }, x))); };
	draw();
	const shot = h('div', { class: 'shot' }), pic = () => fill(shot, t.shot ? h('img', { src: t.shot, alt: 'Снимок графика' }) : null, h('button', { type: 'button', class: 'mini', on: { click: async () => { try { t.shot = await app.shot(true); put(); pic(); } catch { app.toast('Снимок можно сделать, только пока открыт график'); } } } }, t.shot ? 'Снять заново' : 'Приложить снимок графика'), t.shot ? h('button', { type: 'button', class: 'mini', on: { click: () => { delete t.shot; put(); pic(); } } }, 'Убрать') : null);
	pic();
	return h('div', { class: 'entry' }, tags, plan.length ? h('div', null, plan.map((x) => h('label', { class: 'plan' }, h('input', { type: 'checkbox', checked: !!t.plan?.includes(x), on: { change: (e: Event) => { t.plan = (e.target as HTMLInputElement).checked ? [...(t.plan ?? []), x] : t.plan?.filter((q) => q !== x); put(); } } }), x))) : null,
		h('textarea', { rows: 3, maxLength: 1000, placeholder: 'Что было в голове, что сделал бы иначе', 'aria-label': 'Заметка к сделке', value: t.note ?? '', on: { change: (e: Event) => { t.note = (e.target as HTMLTextAreaElement).value || undefined; put(); } } }), shot);
}
export function tradesCsv(app: App, list: Trade[]) {
	const p = (v?: number | null) => (v == null ? '' : String(v).replace('.', ',')), blind = app.blind();
	return csv([['Номер', 'Инструмент', 'Сторона', 'Вход, время', 'Выход, время', 'Вход', 'Выход', 'Стоп при входе', 'Стоп', 'Цель', 'Риск, %', 'Результат, R', 'Результат, $', 'Своп и комиссия, $', 'Счёт после', 'Чем закрылась', 'Метки', 'Заметка'], ...list.map((t, i) => [i + 1, app.name(t.pair ?? app.g().pair), side(t), blind ? '' : app.when(t.t0, true), blind ? '' : app.when(t.t1, true), p(t.entry), p(t.exit), p(t.stop0), p(t.stop), p(t.target), p(+t.risk.toFixed(2)), p(+t.r.toFixed(2)), p(+(t.money ?? 0).toFixed(2)), p(+(t.fee ?? 0).toFixed(2)), p(+t.eq.toFixed(2)), HOW[t.kind], (t.tags ?? []).join(', '), t.note ?? ''])]);
}

export type TabId = 'main' | 'trades' | 'review' | 'rr' | 'monte';
const TABS: [TabId, string][] = [['main', 'Обзор'], ['trades', 'Сделки'], ['review', 'Ошибки'], ['rr', 'Симулятор целей'], ['monte', 'Монте-Карло']];
export function analytics(app: App, box: HTMLElement, news: News[], feedOf: (t: Trade) => Feed, show: (i: number) => void, first: TabId = 'main') {
	let tab = first;
	const g = app.g(), T = g.trades, body = h('div', { class: 'an-body' }), S = stats(T, g.rules);
	const card = (k: string, v: string, sign = 0, note = '') => h('div', { class: 'card' }, h('span', null, k), h('b', { data: { sign: sign > 0 ? 'pos' : sign < 0 ? 'neg' : '' } }, v), note ? h('small', null, note) : null);
	const block = (title: string, ...kids: Kid[]) => h('section', { class: 'blk' }, h('h4', null, title), kids);
	const bars = (list: Group[], name = (k: string) => k) => { const m = Math.max(1, ...list.map((x) => Math.abs(x.money))); return h('div', { class: 'bars' }, list.map((x) => h('div', null, h('span', null, name(x.k)), h('i', { class: x.money < 0 ? 'neg' : 'pos', style: `--w:${(Math.abs(x.money) / m) * 100}%` }), h('b', { data: { sign: x.money < 0 ? 'neg' : 'pos' } }, sgn(x.money)), h('small', null, `${x.wins} из ${x.n} в плюс`)))); };
	const few = () => (T.length < 30 ? h('p', { class: 'mute' }, `Пока ${T.length} ${plural(T.length, 'сделка', 'сделки', 'сделок')}. Это мало для выводов: меньше 30 легко объясняются везением, для стратегии нужно хотя бы 100.`) : null);
	const pages: Record<TabId, () => Kid> = {
		main: () => [few(),
			h('div', { class: 'cards' }, card('Результат', sgn(S.money), S.money, `${minus((S.money / g.rules.start) * 100)}%`), card('Сделок', String(S.n), 0, `${S.wins} в плюс`), card('Доля прибыльных', S.n ? `${nf((S.wins / S.n) * 100)}%` : 'нет'), card('Прибыль к убытку', S.factor === null ? 'без убытков' : nf(S.factor, 2), S.factor === null ? 0 : S.factor - 1), card('В среднем за сделку', sgn(S.expect), S.expect, `${minus(S.n ? S.r / S.n : 0, 2)}R`), card('Глубже всего просел', `−${nf(S.maxDD * 100, 1)}%`, -S.maxDD), card('Средний плюс', sgn(S.avgWin), S.avgWin), card('Средний минус', sgn(S.avgLoss), S.avgLoss), card('Подряд', `${S.winRun} / ${S.lossRun}`, 0, 'плюсов и минусов'), card('Держал в среднем', S.n ? span(S.hold) : 'нет')),
			block('Счёт после каждой сделки', spark(S.curve, { base: g.rules.start, fill: true, color: S.money >= 0 ? GREEN : RED, label: 'Счёт после каждой сделки', lines: [...(g.rules.target ? [{ v: g.rules.target, color: GREEN, name: 'цель' }] : []), ...(g.rules.floor > g.rules.start * 0.6 ? [{ v: g.rules.floor, color: RED, name: 'лимит' }] : [])] }), h('p', { class: 'mute' }, `От ${money(Math.min(...S.curve))} до ${money(Math.max(...S.curve))}. Пунктир: начальный баланс${g.rules.target ? ', цель и лимит' : ''}.`)),
			h('div', { class: 'two' }, block('Доля прибыльных по ходу дела', S.n ? spark(S.rate.map((x) => x * 100), { h: 130, label: 'Доля прибыльных сделок' }) : null, h('p', { class: 'mute' }, S.n ? `Сейчас ${nf((S.rate.at(-1) ?? 0) * 100)}%.` : 'Сделок ещё нет.')), block('Просадка от вершины', spark(S.dd.map((x) => -x * 100), { h: 130, color: RED, base: 0, fill: true, label: 'Просадка счёта' }), h('p', { class: 'mute' }, `Самая глубокая ${nf(S.maxDD * 100, 1)}%.`))),
			block('Сколько прибыльные сделки сначала терпели', S.mae ? h('div', { class: 'cards' }, card('Больше всего', `${nf(S.mae.max, 2)}R`), card('Меньше всего', `${nf(S.mae.min, 2)}R`), card('В среднем', `${nf(S.mae.avg, 2)}R`)) : null, h('p', { class: 'mute' }, S.mae ? `По ${S.mae.n} прибыльным сделкам со стопом. Если в среднем они почти не уходят в минус, стоп, возможно, шире, чем нужно.` : 'Нужна хотя бы одна прибыльная сделка со стопом.')),
			h('div', { class: 'two' }, block('По инструментам', bars(S.pairs, app.name)), block('Покупки и продажи', bars(S.sides)), block('По дням недели', bars(S.days)), block('По часам терминала', bars(S.hours, (k) => `${k}:00`)), S.tags.length ? block('По меткам', bars(S.tags)) : null)],
		trades: () => {
			const list = h('ol', { class: 'jr' }); let only = '';
			const draw = () => fill(list, T.map((t, i) => ({ t, i })).reverse().filter(({ t }) => !only || (only === '+' ? t.r > 0 : only === '-' ? t.r <= 0 : t.tags?.includes(only))).map(({ t, i }) => {
				const d = h('details', { on: { toggle: () => { if (d.open && d.children.length === 1) d.append(entryForm(app, t, () => {})); } } }, h('summary', null, h('i', null, String(i + 1)), h('span', null, `${app.name(t.pair ?? g.pair)}, ${side(t).toLowerCase()}`, h('small', null, `${app.when(t.t0, true)}, ${span(t.t1 - t.t0)}, ${HOW[t.kind]}${t.via ? `, ${t.via === 'limit' ? 'лимитный' : 'стоповый'} ордер` : ''}${t.parts?.length ? `, частей ${t.parts.length + 1}` : ''}${t.tags?.length ? `, ${t.tags.join(', ')}` : ''}`)), h('b', { data: { sign: t.r > 0 ? 'pos' : 'neg' } }, sgn(moneyIn(t, T[i - 1]?.eq ?? g.rules.start)), h('small', null, `${minus(t.r, 2)}R`)), t.entry !== undefined ? h('button', { type: 'button', class: 'ib', title: 'Показать на графике', 'aria-label': 'Показать на графике', on: { click: (e: Event) => { e.preventDefault(); show(i); } } }, icon('target')) : null));
				return h('li', null, d);
			}));
			draw();
			const tags = [...new Set(T.flatMap((t) => t.tags ?? []))];
			return [h('div', { class: 'row' }, h('button', { type: 'button', class: 'mini', on: { click: (e: Event) => menu(app.root, e.currentTarget as HTMLElement, () => [['', 'Все'], ['+', 'Прибыльные'], ['-', 'Убыточные'], ...tags.map((x) => [x, x])].map(([k, n]) => ({ name: n, on: only === k, run: () => { only = k; draw(); } }))) } }, 'Какие показать'), h('button', { type: 'button', class: 'mini', disabled: !T.length, on: { click: () => save('sdelki.csv', tradesCsv(app, T)) } }, 'Скачать таблицу CSV')), T.length ? list : h('p', { class: 'mute' }, 'Закрытых сделок пока нет.')];
		},
		review: () => {
			if (!T.length) return h('p', { class: 'mute' }, 'Разбор появится после первой закрытой сделки.');
			const rv = review(T, feedOf, news, g.rules.start, g.t), n = rv.rows.length, hd = rv.hand, d = hd.wait - hd.got, pt = rv.parts, pd = pt.got - pt.whole, side2 = (x: { n: number; r: number }) => (x.n ? `${minus(x.r)}R за ${x.n}` : 'не было');
			return [h('p', { class: 'rev-top' }, h('b', { data: { g: 'r-clean' } }, `${rv.clean} из ${n}`), ` ${rv.clean === n ? 'Ни одной ошибки из тех, что мы проверяем. Так и держи.' : 'сделок без ошибок. Вот что нашлось в остальных:'}`),
				h('ul', { class: 'rev-list' }, rv.mistakes.map((m) => h('li', null, h('div', null, h('b', null, TAGS[m.tag].title), h('strong', { data: { sign: m.money < 0 ? 'neg' : 'pos' } }, sgn(m.money))), h('span', null, `${m.n} ${plural(m.n, 'раз', 'раза', 'раз')}. ${m.money >= 0 ? 'В этот раз повезло, но привычка опасная.' : TAGS[m.tag].why}`), h('a', { href: BASE + MISTAKES[m.tag].to, target: '_blank' }, MISTAKES[m.tag].t)))),
				hd.n ? h('p', null, `Рукой ты закрыл ${hd.n} ${plural(hd.n, 'сделку', 'сделки', 'сделок')} и получил ${minus(hd.got)}R. Если бы ждал стоп или цель, вышло бы ${minus(hd.wait)}R. ${Math.abs(d) < 0.3 ? 'Разницы почти нет.' : d > 0 ? 'Ждать было выгоднее.' : 'Закрывать было выгоднее.'}`) : null,
				pt.n ? h('p', null, `Частями ты закрывал ${pt.n} ${plural(pt.n, 'сделку', 'сделки', 'сделок')} и получил ${minus(pt.got)}R. Весь объём до того же выхода дал бы ${minus(pt.whole)}R. ${Math.abs(pd) < 0.3 ? 'Разницы почти нет.' : pd > 0 ? 'Частичное закрытие помогло.' : 'Частичное закрытие съело часть прибыли.'}`) : null,
				h('div', { class: 'cards' }, card('Покупки', side2(rv.long)), card('Продажи', side2(rv.short)), card('Ушло на спред', money(rv.costs.spread)), card('Свопы', sgn(rv.costs.swap, 2)), rv.costs.comm ? card('Комиссия', sgn(rv.costs.comm, 2)) : null),
				(app.g().plan ?? app.ws.plan).length ? block('План', h('ul', { class: 'plan-stat' }, (app.g().plan ?? app.ws.plan).map((x) => { const a = T.filter((t) => t.plan?.includes(x)), b = T.filter((t) => !t.plan?.includes(x)), r = (l: Trade[]) => (l.length ? `${minus(l.reduce((q, t) => q + t.r, 0) / l.length, 2)}R` : 'нет'); return h('li', null, h('b', null, x), h('span', null, `Соблюдал ${a.length} из ${T.length}. В среднем с ним ${r(a)}, без него ${r(b)}`)); }))) : null];
		},
		rr: () => {
			const usable = T.filter((t) => t.stop0 != null && t.entry !== undefined), out = h('div');
			if (usable.length < 3) return h('p', { class: 'mute' }, 'Нужно хотя бы 3 сделки, у которых при входе стоял стоп. Симулятор проверит, что было бы с теми же входами, если бы цель всегда стояла на одном и том же расстоянии.');
			const inp = h('input', { type: 'range', min: 0.5, max: 10, step: 0.5, value: '2', 'aria-label': 'Цель в R' }), lab = h('b');
			const run = () => { const rr = +inp.value, x = rrSim(T, feedOf, rr, g.t); lab.textContent = `${nf(rr, 1)}R`; inp.style.setProperty('--v', `${((rr - 0.5) / 9.5) * 100}%`); fill(out, h('div', { class: 'cards' }, card('Итог', `${minus(x.r, 1)}R`, x.r, `на деле ${minus(usable.reduce((a, t) => a + t.r, 0), 1)}R`), card('Доля прибыльных', x.n ? `${nf((x.wins / x.n) * 100)}%` : 'нет'), card('Нужно, чтобы выйти в ноль', `${nf(100 / (1 + rr))}%`), x.open ? card('Ещё не закончились', String(x.open)) : null), spark(x.curve, { base: 0, fill: true, color: x.r >= 0 ? GREEN : RED, label: 'Итог в R' })); };
			inp.addEventListener('input', run); run();
			return [h('p', { class: 'mute' }, 'Те же входы и те же стопы, но цель у всех сделок одна. Рынок смотрим только до текущего момента партии. Подогнанная под прошлое цель в будущем работать не обязана.'), h('label', { class: 'rng' }, 'Цель', inp, lab), out];
		},
		monte: () => {
			const v = { sims: 1000, trades: 100, start: g.rules.start, win: 2, loss: 1, rate: 40 }, my = S.n >= 10 && S.wins && S.wins < S.n, out = h('div');
			if (my) { const w = T.filter((t) => t.r > 0), l = T.filter((t) => t.r <= 0), avg = (a: Trade[]) => a.reduce((q, t) => q + Math.abs(t.r) * t.risk, 0) / a.length; v.win = +avg(w).toFixed(2); v.loss = +avg(l).toFixed(2); v.rate = Math.round((S.wins / S.n) * 100); }
			const f = (k: keyof typeof v, name: string, min: number, max: number, step: number) => h('label', null, h('span', null, name), h('input', { type: 'number', min, max, step, value: String(v[k]), on: { change: (e: Event) => { const x = +(e.target as HTMLInputElement).value; if (Number.isFinite(x)) { v[k] = Math.min(max, Math.max(min, x)); (e.target as HTMLInputElement).value = String(v[k]); run(); } } } }));
			const run = () => { const m = monte({ ...v, rate: v.rate / 100 }, 7); fill(out, h('div', { class: 'cards' }, card('В среднем', money(m.avg), m.avg - v.start), card('Обычная история', money(m.mid), m.mid - v.start, 'половина выше, половина ниже'), card('Лучшая', money(m.max), 1), card('Худшая', money(m.min), m.min - v.start), card('Закончили в плюсе', `${nf(m.plus * 100)}%`), card('Убытков подряд', `${nf(m.run, 1)}`, 0, `самое большее ${m.runMax}`), card('Просадка', `−${nf(m.dd * 100)}%`, -1, `самая глубокая −${nf(m.ddMax * 100)}%`)), spark([], { many: m.paths, base: v.start, label: 'Сорок случайных историй счёта' }), h('p', { class: 'mute' }, `На графике 40 историй из ${v.sims}. Девять из десяти закончились между ${money(m.low)} и ${money(m.high)}.`)); };
			run();
			return [h('p', { class: 'mute' }, `${my ? 'Подставлены твои цифры из этой партии.' : 'Для примера стоят условные цифры: своих сделок пока мало.'} Симулятор перемешивает удачу и показывает, как по-разному могла бы сложиться одна и та же стратегия. Это не прогноз.`), h('div', { class: 'form' }, f('rate', 'Доля прибыльных, %', 1, 99, 1), f('win', 'Средний плюс, % счёта', 0.01, 50, 0.1), f('loss', 'Средний минус, % счёта', 0.01, 50, 0.1), f('trades', 'Сделок', 5, 1000, 5), f('sims', 'Историй', 50, 5000, 50), f('start', 'Баланс, $', 100, 10000000, 100)), out];
		},
	};
	const nav = h('div', { class: 'tabs', role: 'tablist' });
	const go = (k: TabId) => { tab = k; fill(nav, TABS.map(([id, n]) => h('button', { type: 'button', role: 'tab', 'aria-selected': id === tab, on: { click: () => go(id) } }, n))); fill(body, pages[tab]()); };
	fill(box, nav, body); go(tab);
	return go;
}
