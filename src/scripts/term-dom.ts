// Мелочи экрана терминала: элементы, меню, числа, значки. Значки свои, рисованы для этой страницы.
export type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, unknown> & { class?: string; on?: Record<string, (e: any) => void>; data?: Record<string, string | number | undefined>; style?: string };
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(props ?? {})) {
		if (v === undefined || v === null || v === false) continue;
		if (k === 'class') el.className = String(v);
		else if (k === 'on') for (const [n, f] of Object.entries(v as Record<string, EventListener>)) el.addEventListener(n, f);
		else if (k === 'data') { for (const [n, x] of Object.entries(v as Record<string, string>)) if (x !== undefined) el.dataset[n] = String(x); }
		else if (k in el && k !== 'style' && k !== 'list' && !k.startsWith('aria')) (el as any)[k] = v;
		else el.setAttribute(k, v === true ? 'true' : String(v));
	}
	add(el, kids);
	return el;
}
function add(el: HTMLElement, kids: Kid[]) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k instanceof Node ? k : String(k)); } }
export const fill = (el: HTMLElement, ...kids: Kid[]) => { el.replaceChildren(); add(el, kids); return el; };
export const ICONS: Record<string, string> = {
	more: 'M5 12h.01M12 12h.01M19 12h.01', play: 'M7 5l12 7-12 7z', pause: 'M8 5v14M16 5v14', next: 'M5 5l9 7-9 7zM18 5v14', prev: 'M19 5l-9 7 9 7zM6 5v14', back: 'M4 12a8 8 0 1 0 3-6.200M4 4v5h5', go: 'M4 6l7 6-7 6zM12 6l7 6-7 6z', grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
	order: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h4', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6', news: 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7', check: 'M4 6l2 2 3-3M4 13l2 2 3-3M12 7h8M12 14h8M12 20h8',
	candles: 'M7 3v4M7 15v5M5 7h4v8H5zM16 5v3M16 17v3M14 8h4v9h-4z', ind: 'M3 17l5-6 4 4 8-10M3 21h18', layout: 'M4 5h16v14H4zM12 5v14', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', keys: 'M3 7h18v11H3zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10', shot: 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3 3 0 1 0 0 6.500 3 3 0 0 0 0-6.500', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2 2M16.400 16.400l2 2M18.400 5.600l-2 2M7.600 16.400l-2 2', stats: 'M4 20V10M10 20V4M16 20v-8M22 20H2', undo: 'M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', redo: 'm16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
	cursor: 'M12 3v18M3 12h18', magnet: 'M6 4v8a6 6 0 0 0 12 0V4M6 8h4M14 8h4M10 4v8a2 2 0 0 0 4 0V4M6 4h4M14 4h4', again: 'M4 20l1-4L16 5l3 3L8 19zM17 15v5M14.500 17.500h5', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', eye: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4', hide: 'M3 12s3-6 9-6 9 6 9 6-3 6-9 6-9-6-9-6zM4 4l16 16', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', copy: 'M8 8h11v11H8zM5 15V5h10', zoom: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5M10 7.500v5M7.500 10h5', ruler: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', star: 'M12 4l2.500 5.200 5.500.8-4 4 1 5.700-5-2.800-5 2.800 1-5.700-4-4 5.500-.8z', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', down: 'M6 9l6 6 6-6', menu: 'M4 6h16M4 12h16M4 18h16', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', csv: 'M12 4v11M8 11l4 4 4-4M5 20h14', sync: 'M4 11a7 7 0 0 1 12-4l3 3M19 5v5h-5M20 13a7 7 0 0 1-12 4l-3-3M5 19v-5h5', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', search: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l5 5',
};
export function icon(name: string, path = ICONS[name]) {
	const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
	s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', path); s.append(p);
	return s;
}
/** Кнопка со значком. tip видно при наведении, для незрячих это имя кнопки. */
export const ib = (name: string, tip: string, act: string, extra: Props = {}) => { const { data, class: cls, ...rest } = extra; return h('button', { type: 'button', class: `ib ${cls ?? ''}`, title: tip, 'aria-label': tip, data: { act, ...data }, ...rest }, icon(name)); };

// ---------- Числа ----------
export const nf = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d }).replace('-', '−');
export const money = (n: number, d = 0) => `${nf(n, d)}\u00a0$`;
export const minus = (n: number, d = 1) => `${n >= 0 ? '+' : '−'}${nf(Math.abs(n), d)}`;
export const sgn = (n: number, d = 0) => `${minus(n, d)}\u00a0$`;
export const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);
export const lotsText = (n: number) => nf(n, n < 0.1 ? 3 : n < 10 ? 2 : 1);
export const span = (t: number) => { const m = Math.round(t * 5); return m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}` : `${nf(m / 1440, 1)} дн.`; };
/** Число из поля: и запятая, и точка. */
export const toNum = (s: string) => parseFloat(s.replace(/\s/g, '').replace(',', '.').replace('−', '-'));
/** Меняет текст, только если он другой: иначе при воспроизведении страница дёргалась бы. */
export const text = (el: Element, s: string, sign?: number) => { if (el.textContent !== s) el.textContent = s; if (sign !== undefined) { const v = sign > 0 ? 'pos' : sign < 0 ? 'neg' : ''; if ((el as HTMLElement).dataset.sign !== v) (el as HTMLElement).dataset.sign = v; } };
/** Обновляет список, не пересоздавая строки: иначе при включённом времени по кнопкам было бы не попасть. */
export function rows<T>(box: HTMLElement, list: T[], key: (x: T) => string, make: (x: T) => HTMLElement, fillIn: (el: HTMLElement, x: T) => void) {
	const have = [...box.children] as HTMLElement[];
	if (have.length !== list.length || have.some((el, i) => el.dataset.k !== key(list[i]))) box.replaceChildren(...list.map((x) => { const el = make(x); el.dataset.k = key(x); return el; }));
	list.forEach((x, i) => fillIn(box.children[i] as HTMLElement, x));
}

// ---------- Всплывающее меню ----------
export interface Item { name?: string; hint?: string; icon?: string; path?: string; on?: boolean; off?: boolean; head?: string; line?: boolean; star?: { on: boolean; run(): void }; run?(): void; color?: string; keep?: boolean }
let shut: (() => void) | null = null;
export const closeMenu = () => shut?.();
/** Меню рядом с кнопкой или в точке. У телефона встаёт снизу. */
export function menu(root: HTMLElement, at: HTMLElement | { x: number; y: number }, items: Item[] | (() => Item[]), cls = '') {
	const same = at instanceof HTMLElement && at.getAttribute('aria-expanded') === 'true';
	shut?.();
	if (same) return;
	const box = h('div', { class: `menu ${cls}`, role: 'menu' });
	const draw = () => fill(box, (typeof items === 'function' ? items() : items).map((x) => x.line ? h('hr') : x.head ? h('b', { class: 'm-head' }, x.head) : h('div', { class: 'm-row' },
		h('button', { type: 'button', role: 'menuitem', class: x.on ? 'on' : '', disabled: x.off, on: { click: () => { if (!x.keep) shut?.(); x.run?.(); if (x.keep) draw(); } } }, x.icon || x.path ? icon(x.icon ?? '', x.path ?? ICONS[x.icon!]) : x.color ? h('i', { class: 'm-dot', style: `background:${x.color}` }) : null, h('span', null, x.name), x.hint ? h('kbd', null, x.hint) : null),
		x.star ? h('button', { type: 'button', class: `m-star ${x.star.on ? 'on' : ''}`, title: 'В избранное', 'aria-label': `В избранное: ${x.name}`, 'aria-pressed': x.star.on, on: { click: () => { x.star!.run(); draw(); } } }, icon('star')) : null)));
	draw();
	root.append(box);
	const place = () => {
		if (innerWidth < 700) { box.classList.add('low'); return; }
		const w = box.offsetWidth, H = box.offsetHeight, r = at instanceof HTMLElement ? at.getBoundingClientRect() : null;
		let x = r ? r.left : (at as { x: number }).x, y = r ? r.bottom + 6 : (at as { y: number }).y;
		if (r && r.left < 60) { x = r.right + 6; y = r.top; }
		if (y + H > innerHeight - 8) y = r && r.top - H - 6 > 8 && r.left >= 60 ? r.top - H - 6 : Math.max(8, innerHeight - H - 8);
		box.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`; box.style.top = `${y}px`;
	};
	place();
	const away = (e: Event) => { if (!box.contains(e.target as Node) && !(at instanceof HTMLElement && at.contains(e.target as Node))) shut?.(); }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); shut?.(); if (at instanceof HTMLElement) at.focus(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const l = [...box.querySelectorAll<HTMLButtonElement>('[role=menuitem]:not(:disabled)')], i = l.indexOf(document.activeElement as HTMLButtonElement); l[(i + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus(); e.preventDefault(); e.stopPropagation(); } };
	addEventListener('pointerdown', away, true); addEventListener('keydown', esc, true);
	if (at instanceof HTMLElement) at.setAttribute('aria-expanded', 'true');
	shut = () => { shut = null; box.remove(); removeEventListener('pointerdown', away, true); removeEventListener('keydown', esc, true); if (at instanceof HTMLElement) at.setAttribute('aria-expanded', 'false'); };
	return box;
}
/** Окно поверх экрана. Возвращает функцию, которая его закрывает. */
export function dialog(root: HTMLElement, title: string, body: Kid, opt: { class?: string; onClose?(): void } = {}) {
	shut?.();
	const d = h('dialog', { class: `dlg ${opt.class ?? ''}`, 'aria-label': title });
	const close = () => d.close();
	d.append(h('div', { class: 'dlg-in' }, h('header', null, h('h3', null, title), h('button', { type: 'button', class: 'ib', 'aria-label': 'Закрыть', title: 'Закрыть', on: { click: close } }, icon('close'))), h('div', { class: 'dlg-body' }, body)));
	d.addEventListener('close', () => { d.remove(); opt.onClose?.(); });
	d.addEventListener('pointerdown', (e) => { if (e.target === d) close(); });
	root.append(d); d.showModal();
	return close;
}
export function save(name: string, data: Blob | string) {
	const b = typeof data === 'string' ? new Blob([data], { type: 'text/csv;charset=utf-8' }) : data, a = h('a', { href: URL.createObjectURL(b), download: name });
	a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
/** Линия на маленьком графике. */
export function spark(vals: number[], o: { w?: number; h?: number; color?: string; base?: number; fill?: boolean; lines?: { v: number; color: string; name: string }[]; many?: number[][]; label?: string } = {}) {
	const { w = 640, h: H = 200, color = '#4a8dff', base } = o, all = [...(o.many?.flat() ?? []), ...vals, ...(base === undefined ? [] : [base]), ...(o.lines ?? []).map((x) => x.v)].filter(Number.isFinite);
	const lo = Math.min(...all), hi = Math.max(...all), m = (hi - lo) * 0.06 || 1, y = (v: number) => 8 + (1 - (v - lo + m) / (hi - lo + 2 * m)) * (H - 16), path = (a: number[]) => a.map((v, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, a.length - 1)) * w).toFixed(1)} ${y(v).toFixed(1)}`).join('');
	const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), mk = (t: string, a: Record<string, string | number>) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v)); s.append(e); return e; };
	s.setAttribute('viewBox', `0 0 ${w} ${H}`); s.setAttribute('class', 'spark'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', o.label ?? 'График'); s.setAttribute('preserveAspectRatio', 'none');
	for (const l of [...(base === undefined ? [] : [{ v: base, color: '#7b8694', name: '' }]), ...(o.lines ?? [])]) mk('path', { d: `M0 ${y(l.v)}H${w}`, stroke: l.color, 'stroke-dasharray': '4 5', fill: 'none', 'vector-effect': 'non-scaling-stroke' });
	for (const p of o.many ?? []) mk('path', { d: path(p), stroke: color, fill: 'none', opacity: 0.18, 'vector-effect': 'non-scaling-stroke' });
	if (vals.length) { if (o.fill) mk('path', { d: `${path(vals)}L${w} ${y(base ?? lo)}L0 ${y(base ?? lo)}Z`, fill: color, opacity: 0.12 }); mk('path', { d: path(vals), stroke: color, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }); }
	return s;
}
