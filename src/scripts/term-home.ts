// Главный экран игры: список сессий, правила проп-челленджа, настройка своей сессии.
import { COSTS, type Costs, type Save } from '../lib/engine';
import { INSTRUMENTS } from '../lib/instruments';
import { MODES, type Rules, type Trade } from '../lib/survive';
import { toDate, type PairMeta } from '../lib/replay';
import type { Ws } from './term-app';
import { dialog, fill, h, icon, minus, money, nf, plural, sgn, toNum } from './term-dom';

export interface Setup { name: string; pairs: string[]; rules: Rules; costs: Costs; from: number | null; to: number | null; plan: string[] }
const day = (t: number) => toDate(t).toISOString().slice(0, 10), ERAS = [['2019', 'за 2019 год'], ['2021', 'с марта 2021 по март 2022']] as const;
type Era = (typeof ERAS)[number][0];

export function setupDialog(root: HTMLElement, meta: PairMeta[], ws: Ws, start: (s: Setup) => void) {
	let era: Era = '2019', pairs = ['EURUSD19'], bal = 50000, random = false, slip = 0;
	const inEra = (m: PairMeta) => (m.t0 > 26500000) === (era === '2021'), list = () => INSTRUMENTS.flatMap((x) => { const m = meta.find((q) => (q.pair === x.id || q.pair === x.also) && inEra(q)); return m ? [{ x, m }] : []; });
	const name = h('input', { type: 'text', maxLength: 60, placeholder: 'Например: пробой Лондона', 'aria-label': 'Имя сессии' }), box = h('div', { class: 'pick' }), balance = h('input', { type: 'text', inputMode: 'numeric', value: '50000', 'aria-label': 'Баланс' }), from = h('input', { type: 'date', 'aria-label': 'Начало' }), to = h('input', { type: 'date', 'aria-label': 'Конец' }), err = h('p', { class: 'err', role: 'alert' });
	const num = (v: string, min: number, max: number, step = 1) => h('input', { type: 'number', min, max, step, value: v }), spread = num('1', 0, 10, 0.1), comm = num('0', 0, 50, 0.5), lev = h('select', null, [10, 30, 50, 100, 200, 500].map((x) => h('option', { value: x, selected: x === 100 }, `1:${x}`))), target = num('', 0, 1000), dayLoss = num('', 0, 100), max = num('', 0, 100);
	const plan = h('textarea', { rows: 3, maxLength: 600, 'aria-label': 'План сделки', value: ws.plan.join('\n') });
	const bounds = () => { const l = pairs.map((k) => meta.find((m) => m.pair === k)!); return { a: day(Math.max(...l.map((m) => m.t0)) / 5 + 288 * 5), z: era === '2019' ? '2019-12-27' : pairs.includes('EURUSD') ? '2022-01-25' : '2022-03-04' }; };
	const draw = () => {
		fill(box, list().map(({ x, m }) => h('button', { type: 'button', title: x.note, 'aria-pressed': pairs.includes(m.pair), on: { click: () => { if (pairs.includes(m.pair)) { if (pairs.length > 1) pairs = pairs.filter((k) => k !== m.pair); } else if (pairs.length < 6) pairs.push(m.pair); draw(); } } }, x.name)));
		const b = bounds(); from.min = to.min = b.a; from.max = to.max = b.z; if (!from.value || from.value < b.a || from.value > b.z) from.value = b.a < '2020' ? '2019-02-01' : '2021-05-03';
		from.disabled = random;
	};
	const pick = <T,>(vals: [T, string][], cur: () => T, set: (v: T) => void) => { const w = h('div', { class: 'seg', role: 'group' }), d = () => fill(w, vals.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': cur() === v, on: { click: () => { set(v); d(); draw(); } } }, n))); d(); return w; };
	const f = (label: string, el: HTMLElement, note = '') => h('label', { class: 'fld' }, h('span', null, label), el, note ? h('small', null, note) : null);
	const go = () => {
		const start0 = toNum(balance.value), v = (el: HTMLInputElement) => (el.value === '' ? 0 : +el.value);
		if (!(start0 >= 100 && start0 <= 1e8)) return (err.textContent = 'Баланс: от 100 до 100 000 000 долларов');
		if (!random && to.value && to.value <= from.value) return (err.textContent = 'Конец должен быть позже начала');
		const b = bounds(), A = Date.parse(b.a) / 86400000, Z = Date.parse(b.z) / 86400000 - 45, t = (random ? Math.floor(A + Math.random() * (Z - A)) : Date.parse(from.value) / 86400000) * 288;
		const rules: Rules = { start: start0, floor: v(max) ? start0 * (1 - v(max) / 100) : 0, ...(v(target) ? { target: start0 * (1 + v(target) / 100) } : {}), ...(v(dayLoss) ? { day: (start0 * v(dayLoss)) / 100 } : {}) };
		close(); start({ name: name.value.trim() || `Сессия ${new Date().toLocaleDateString('ru-RU')}`, pairs, rules, costs: { spread: Math.max(0, +spread.value || 0), comm: Math.max(0, +comm.value || 0), slip, lev: +lev.value }, from: t, to: random || !to.value ? null : Date.parse(to.value) / 300000, plan: plan.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10) });
	};
	const close = dialog(root, 'Своя сессия', h('div', { class: 'setup' },
		f('Название', name), h('div', { class: 'fld' }, h('span', null, 'Баланс, $'), h('div', { class: 'chips' }, [10000, 50000, 100000, 250000].map((x) => h('button', { type: 'button', on: { click: () => { bal = x; balance.value = String(bal); } } }, nf(x)))), balance),
		h('div', { class: 'fld' }, h('span', null, 'Котировки'), pick<Era>(ERAS.map(([k, n]) => [k, n]), () => era, (v) => { era = v; pairs = [v === '2019' ? 'EURUSD19' : 'EURUSD']; })),
		h('div', { class: 'fld' }, h('span', null, 'Инструменты, до шести'), box),
		h('div', { class: 'fld' }, h('span', null, 'Начало'), pick<boolean>([[false, 'Выбрать дату'], [true, 'Случайная']], () => random, (v) => { random = v; }), h('div', { class: 'dates' }, from, h('span', null, 'до'), to), h('small', null, 'Конец можно не ставить. Тогда сессия идёт до конца архива.')),
		h('details', null, h('summary', null, 'Издержки и плечо'), h('div', { class: 'grid2' }, f('Спред, во сколько раз от обычного', spread), f('Комиссия, $ за лот', comm), f('Плечо', lev)), h('div', { class: 'fld' }, h('span', null, 'Проскальзывание'), pick<number>([[0, 'Нет'], [0.2, 'Лёгкое'], [0.5, 'Среднее'], [1.5, 'Сильное']], () => slip, (v) => { slip = v; }), h('small', null, 'На столько пунктов хуже исполняются рыночные заявки и стопы: 0,2, 0,5 или 1,5.'))),
		h('details', null, h('summary', null, 'Лимиты, как у проп-фирмы'), h('div', { class: 'grid2' }, f('Цель, %', target), f('Потеря за день, %', dayLoss), f('Потеря всего, %', max)), h('small', null, 'Пустое поле значит, что лимита нет.')),
		h('details', null, h('summary', null, 'План сделки'), h('p', { class: 'mute' }, 'По пункту на строке. В заявке и журнале появятся галочки, а в аналитике будет видно, помогает ли план.'), plan),
		err, h('button', { type: 'button', class: 'buy wide', on: { click: go } }, 'Начать')), { class: 'big' });
	draw();
}
/** Правила челленджа: у каждой фирмы свои. */
export function propDialog(root: HTMLElement, start: (r: Rules) => void) {
	const n = (v: number, min: number, max: number) => h('input', { type: 'number', min, max, step: 0.5, value: String(v) }), t = n(10, 1, 50), d = n(5, 0, 50), m = n(10, 1, 90), bal = h('select', null, [10000, 25000, 50000, 100000, 200000].map((x) => h('option', { value: x }, money(x))));
	const f = (label: string, el: HTMLElement) => h('label', { class: 'fld' }, h('span', null, label), el), close = dialog(root, 'Проп-челлендж', [h('p', { class: 'mute' }, 'Поставь правила своей фирмы. Лимиты считаются по средствам, вместе с открытыми сделками. Как считает твоя фирма, сверяй у неё самой.'),
		h('div', { class: 'grid2' }, f('Счёт', bal), f('Цель, %', t), f('Потеря за день, %', d), f('Потеря всего, %', m)), h('p', { class: 'mute' }, 'Сделок в челлендже 30. Назад перематывать нельзя.'), h('button', { type: 'button', class: 'buy wide', on: { click: () => { const s = +bal.value, v = (x: HTMLInputElement, or: number) => { const q = +x.value; return Number.isFinite(q) ? Math.min(+x.max, Math.max(+x.min, q)) : or; }; close(); start({ start: s, target: s * (1 + v(t, 10) / 100), floor: s * (1 - v(m, 10) / 100), day: v(d, 5) ? (s * v(d, 5)) / 100 : undefined, total: MODES.prop.total }); } } }, 'Начать челлендж')]);
}
/** Карточки начатых сессий и общая статистика. */
export function sessions(box: HTMLElement, list: Save[], name: (p: string) => string, open: (s: Save) => void, drop: (s: Save) => void) {
	fill(box, list.map((s) => {
		const n = s.trades.length, e = s.trades.at(-1)?.eq ?? s.rules?.start ?? 10000, start = s.rules?.start ?? 10000, w = s.trades.filter((t: Trade) => t.r > 0).length, free = s.mode === 'free';
		return h('li', null, h('button', { type: 'button', class: 'ses', on: { click: () => open(s) } }, h('b', null, s.name ?? (s.daily ? 'График дня' : MODES[s.mode].name)), h('span', null, `${(s.pairs ?? [s.pair]).slice(0, 3).map(name).join(', ')}${(s.pairs?.length ?? 1) > 3 ? ` и ещё ${s.pairs.length - 3}` : ''}`), h('span', null, free && s.t ? toDate(s.t).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : `${n} из ${s.rules?.total ?? 30}`), h('strong', { data: { sign: e > start ? 'pos' : e < start ? 'neg' : '' } }, `${sgn(e - start)} (${minus((e / start - 1) * 100)}%)`), h('small', null, n ? `${n} ${plural(n, 'сделка', 'сделки', 'сделок')}, ${nf((w / n) * 100)}% в плюс` : 'сделок ещё нет')), h('button', { type: 'button', class: 'ib', title: 'Удалить сессию', 'aria-label': `Удалить: ${s.name ?? MODES[s.mode].name}`, on: { click: () => drop(s) } }, icon('trash')));
	}));
}
export const costsOf = (x?: Partial<Costs>): Costs => ({ ...COSTS, ...x });
