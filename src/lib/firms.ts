// Рисунки и подписи раздела «Проп-фирмы». Чистые функции: одни и те же на сборке и в браузере.
import { format, money, number } from '../../tools/prop-rules.mjs';

export interface Rule { id: string; value: any; confirmedAt: string; label: string; text: string; source: string; upcoming: { date: string; was: string } | null }
export interface Program { id: string; name: string; source: string; currency: string; rules: Rule[] }
export interface Firm { id: string; name: string; oldestCheck: string; programs: Program[] }

export const val = (p: Program, id: string) => p.rules.find((r) => r.id === id)?.value;
export const priceRules = (p: Program) => p.rules.filter((r) => r.id.startsWith('price-')).sort((a, b) => sizeOf(a) - sizeOf(b));
export const sizeOf = (r: Rule) => Number(r.id.slice(6));
export const sizesOf = (programs: Program[]) => [...new Set(programs.flatMap((p) => priceRules(p).map(sizeOf)))].sort((a, b) => a - b);
export const ruDate = (d: string) => d.split('-').reverse().join('.');
export const shortSize = (n: number) => (n % 1000 ? money(n) : `${number(n / 1000)}K`);
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** «Лимит убытка за день: 4% с 05.01.2027, пока 5%». */
export const soon = (p: Program) => p.rules.filter((r) => r.upcoming).map((r) => `${r.label}: ${r.text} с ${ruDate(r.upcoming!.date)}, до этого ${r.upcoming!.was}.`).join(' ');
const minus = (size: number, pct: number) => `−${money((size * pct) / 100)}`;

/** Полоса «сколько можно потерять, сколько нужно заработать». Ноль у всех карточек на одном месте. */
export function corridor(p: Program, size: number, scale: { loss: number; gain: number }) {
	const max = val(p, 'max'), daily = val(p, 'daily'), goal = val(p, 'target')?.[0];
	const all = scale.loss + scale.gain;
	const zero = (scale.loss / all) * 100;
	const w = (pct: number) => ((pct / all) * 100).toFixed(2);
	const part = (cls: string, pct: number, side: 'left' | 'right') => (pct ? `<i class="${cls}" style="${side}:${(side === 'left' ? zero : 100 - zero).toFixed(2)}%;width:${w(pct)}%"></i>` : '');
	const cell = (cls: string, value: string, text: string) => `<div class="${cls}"><b>${value}</b><span>${text}</span></div>`;
	return `<div class="co" aria-hidden="true">${part('max', max, 'right')}${part('day', daily, 'right')}${part('goal', goal, 'left')}<em style="left:${zero.toFixed(2)}%"></em></div>
	<div class="co-l">${cell('max', max === undefined ? 'не сверено' : max ? minus(size, max) : 'нет', 'и счёт закрыт')}${cell('day', daily === undefined ? 'не сверено' : daily ? minus(size, daily) : 'нет', 'лимит за день')}${cell('goal', goal === undefined ? 'не сверено' : `+${money((size * goal) / 100)}`, (val(p, 'target')?.length ?? 1) > 1 ? 'цель, этап 1' : 'цель')}</div>`;
}

// Линия счёта на рисунке условная: проценты от стартового счёта, только чтобы показать, как ведут себя лимиты.
const WALK = [0, -0.12, 0.1, 0.02, 0.26, 0.4, 0.3, 0.52, 0.66, 0.56, 0.48, 0.7, 0.84, 0.76, 0.9];

/** Большой рисунок страницы фирмы. Фигуры в SVG, подписи обычным текстом, чтобы не сжимались на телефоне. */
export function picture(p: Program, size: number, stage: number) {
	const goals: number[] = val(p, 'target') ?? [];
	const goal = goals[stage] ?? goals[0] ?? 0;
	const max: number = val(p, 'max') ?? 0;
	const daily: number = val(p, 'daily') ?? 0;
	const type: string = val(p, 'maxType') ?? 'static';
	const peak = goal || Math.max(max, 5);
	const top = peak * 1.18, low = -(max || daily || 5) * 1.22;
	const y = (v: number) => ((top - v) / (top - low)) * 100;
	const n = WALK.length - 1;
	const x = (i: number) => (i / n) * 100;
	const line = WALK.map((k) => k * peak);
	const path = line.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');

	let best = 0;
	const floors = line.map((v, i) => {
		// Линия из 14 отрезков, день на рисунке это два отрезка.
		if (type === 'trail-live' || (type === 'trail-eod' && i % 2 === 0)) best = Math.max(best, v);
		return type === 'static' ? -max : best - max;
	});
	let floor = `M0 ${y(floors[0]).toFixed(1)}`;
	for (let i = 1; i <= n; i++) floor += type === 'trail-eod' ? `H${x(i).toFixed(1)}V${y(floors[i]).toFixed(1)}` : `L${x(i).toFixed(1)} ${y(floors[i]).toFixed(1)}`;

	const at = (v: number) => money(size * (1 + v / 100));
	const mark = (cls: string, v: number, text: string) => `<div class="${cls}" style="top:${y(v).toFixed(1)}%"><b>${at(v)}</b><span>${text}</span></div>`;
	const label = [`Счёт ${money(size)}.`, goal && `Цель ${at(goal)}.`, daily && `В первый день нельзя опуститься до ${at(-daily)}.`, max && `Счёт закрыт на ${at(-max)}.`].filter(Boolean).join(' ');
	return `<div class="pic" role="img" aria-label="${esc(label)}">
		<svg viewBox="0 0 100 100" preserveAspectRatio="none">
			${goal ? `<rect class="z-goal" width="100" height="${y(goal).toFixed(1)}"/><path class="l-goal" d="M0 ${y(goal).toFixed(1)}H100"/>` : ''}
			${max ? `<path class="z-max" d="${floor}V100H0Z"/><path class="l-max" d="${floor}"/>` : ''}
			<path class="l-zero" d="M0 ${y(0).toFixed(1)}H100"/>
			${daily ? `<path class="l-day" d="M0 ${y(-daily).toFixed(1)}H${x(3).toFixed(1)}"/>` : ''}
			<path class="l-eq" pathLength="1" d="${path}"/>
		</svg>
		<div class="marks">${goal ? mark('goal', goal, goals.length > 1 ? `цель, этап ${stage + 1}` : 'цель') : ''}${mark('zero', 0, 'старт')}${daily ? mark('day', -daily, 'дневной лимит') : ''}${max ? mark('max', -max, 'счёт закрыт') : ''}</div>
	</div>`;
}

/** Что лимиты значат для сделок с риском 1%. */
export function plain(p: Program, size: number) {
	const max = val(p, 'max'), daily = val(p, 'daily');
	const loss = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'убыточную сделку' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'убыточные сделки' : 'убыточных сделок'}`;
	const parts = [daily && `дневной лимит закончится за ${loss(Math.ceil(daily))}`, max && `весь счёт за ${loss(Math.ceil(max))} подряд`].filter(Boolean);
	const trail = { 'trail-eod': 'Красная черта поднимается вслед за прибылью каждый вечер.', 'trail-live': 'Красная черта поднимается вслед за прибылью сразу.' }[val(p, 'maxType') as string];
	return [parts.length && `При риске ${money(size / 100)} на сделку (1%) ${parts.join(', ')}.`, trail].filter(Boolean).join(' ');
}

export function prices(p: Program, size: number) {
	const rows = priceRules(p);
	const top = Math.max(...rows.map((r) => r.value));
	return rows.map((r) => {
		const s = sizeOf(r);
		return `<li${s === size ? ' class="on"' : ''}><span>${money(s)}</span><i><u style="width:${((r.value / top) * 100).toFixed(1)}%"></u></i><b>${format(r.id, r.value, p.currency)}</b></li>`;
	}).join('');
}
