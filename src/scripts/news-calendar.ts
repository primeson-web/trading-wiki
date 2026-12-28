// Поведение «Календаря новостей»: неделя по дням, фильтры, пояснение по нажатию и подписка. Расписание: src/data/news-schedule.ts.
import { CURRENCIES, IMPACTS, TYPES, type Currency } from '../data/news-schedule';
import { dayOf, FRESH, monday, NEWS, nextNews, nights, offset, passes, plural, seriesOf, shift, stale, today, usualTime, type Filter, type News } from '../lib/news-calendar';

const root = document.querySelector<HTMLElement>('[data-news-calendar]')!;
const o = (k: string) => root.querySelector<HTMLElement>(`[data-o=${k}]`)!;
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const fmt = (opt: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('ru', opt); return (t: number) => f.format(t); };
const clock = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// Дни уже посчитаны по часам посетителя, здесь только слова
const word = (opt: Intl.DateTimeFormatOptions) => { const f = fmt({ timeZone: 'UTC', ...opt }); return (d: string) => f(Date.parse(d)); };
const full = word({ day: 'numeric', month: 'long' }), week = word({ weekday: 'long' }), num = word({ day: 'numeric' }), month = (d: string) => full(d).replace(/^\d+\s/, '');
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const days = (n: number) => (n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n === -1 ? 'вчера' : n < 0 ? '' : `через ${n} ${plural(n, 'день', 'дня', 'дней')}`);
const past = (n: News, t: number) => (n.allDay ? n.date < today(t) : n.at + FRESH < t);
const timeOf = (n: News) => (n.allDay ? '' : `${seriesOf(n.kind).rough ? '≈ ' : ''}${clock(n.at)}`);

/* ---------- Фильтры ---------- */
const SAVE = 'pfx-news-filter', empty = (): Filter => ({ impact: [], cur: [], type: [] });
let filter = empty();
try {
	const s = JSON.parse(localStorage.getItem(SAVE) ?? '{}') as Record<string, unknown>;
	const ok = (k: string, all: object) => (Array.isArray(s[k]) ? (s[k] as unknown[]).filter((x) => String(x) in all) : []);
	filter = { impact: ok('impact', IMPACTS), cur: ok('cur', CURRENCIES), type: ok('type', TYPES) } as Filter;
} catch { /* хранилище закрыто или испорчено: показываем всё */ }
const count = () => filter.impact.length + filter.cur.length + filter.type.length;
const list = () => NEWS.filter((n) => passes(n, filter));

let from = '', open = '';
const jump = (t: number) => { const n = nextNews(t, list()); from = monday(n ? dayOf(n) : today(t)); };

/* ---------- Список ---------- */
function mark(k: number) { const m = el('i', `nc-mark m${k}`); m.setAttribute('role', 'img'); m.setAttribute('aria-label', IMPACTS[k as keyof typeof IMPACTS]); m.append(el('i'), el('i'), el('i')); return m; }
function details(n: News) {
	const s = seriesOf(n.kind), box = el('div', 'nc-more');
	box.id = `nc-${n.key}`;
	box.append(el('p', '', s.about));
	const when: string[] = [];
	if (n.time) when.push(`${n.time.replace(/^0/, '')} по ${s.city}.`);
	else if (s.impact) when.push('Известен только день, точного времени в графике нет.');
	if (n.press) when.push(`Пресс-конференция у тебя в ${clock(n.press)}.`);
	if (s.rough) when.push('Время обычное: в графике ведомства его нет, поэтому может сдвинуться.');
	if (s.rule) when.push(`Дата посчитана по правилу «${s.rule}», в праздники её могут перенести.`);
	const usual = usualTime(n);
	if (usual) when.push(`Обычно у тебя это ${usual}, а в этот раз ${clock(n.at)}: виноват перевод часов.`);
	if (when.length) box.append(el('p', 'nc-dim', when.join(' ')));
	const map = root.querySelector<HTMLTemplateElement>(`template[data-map=${n.kind}]`);
	if (map) box.append(map.content.cloneNode(true));
	const src = el('p', 'nc-dim', past(n, Date.now()) && s.impact ? 'Вышедшие цифры и график: ' : 'Источник: '), a = el('a', '', s.source.t) as HTMLAnchorElement;
	a.href = s.source.url; a.rel = 'noopener'; src.append(a); box.append(src);
	return box;
}
function row(n: News, t: number, next: News | null) {
	const s = seriesOf(n.kind), li = el('li'), b = el('button') as HTMLButtonElement, name = el('span', 'n', s.label);
	b.type = 'button'; b.dataset.row = n.key;
	b.setAttribute('aria-expanded', String(open === n.key));
	if (n.note) name.append(' ', el('small', '', n.note));
	b.append(el('span', 't', timeOf(n) || 'весь день'), el('span', 'c', s.cur), mark(s.impact), name);
	li.toggleAttribute('data-past', past(n, t));
	li.toggleAttribute('data-next', n === next);
	li.append(b);
	if (open === n.key) { b.setAttribute('aria-controls', `nc-${n.key}`); li.append(details(n)); }
	return li;
}
function draw() {
	const t = Date.now(), all = list(), next = nextNews(t, all), to = shift(from, 6), now = today(t);
	const shown = all.filter((n) => { const d = dayOf(n); return d >= from && d <= to; });
	const box = o('list'); box.replaceChildren();
	for (let d = from; d <= to; d = shift(d, 1)) {
		const its = shown.filter((n) => dayOf(n) === d).sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay));
		if (!its.length) continue;
		const sec = el('section'), h = el('h3'), ul = el('ul');
		const far = Math.round((Date.parse(d) - Date.parse(now)) / 86400000);
		h.append(el('b', '', num(d)), ' ', el('i', '', month(d)), ' ', el('small', '', week(d)));
		if (Math.abs(far) <= 1) h.append(' ', el('span', '', days(far)));
		ul.append(...its.map((n) => row(n, t, next)));
		sec.append(h, ul); box.append(sec);
	}
	o('done').textContent = shown.length ? `Показать ${shown.length} ${plural(shown.length, 'новость', 'новости', 'новостей')} недели` : 'Закрыть фильтры';
	if (!shown.length) {
		const p = el('p', 'nc-empty', NEWS.some((n) => dayOf(n) >= from) ? (`На этой неделе ${count() ? 'по твоим фильтрам ' : ''}новостей нет.`) : 'Расписание на 2028 год ещё не добавлено.');
		box.append(p);
	}
	const same = from.slice(0, 7) === to.slice(0, 7);
	o('week').textContent = `${same ? num(from) : full(from)} – ${full(to)}`;
	root.querySelector<HTMLButtonElement>('[data-act=prev]')!.disabled = from <= monday(NEWS[0].date);
	root.querySelector<HTMLButtonElement>('[data-act=next]')!.disabled = from >= monday(NEWS[NEWS.length - 1].date);
	o('now').hidden = !next || from === monday(dayOf(next));
	head(t, all);
}
/** Строка сверху: ближайшая важная из выбранных, а если важных нет, просто ближайшая. */
function head(t: number, all = list()) {
	const n = nextNews(t, all.filter((x) => seriesOf(x.kind).impact === 3)) ?? nextNews(t, all), p = o('next');
	p.hidden = !n; if (!n) return;
	const left = n.at - t, m = Math.max(0, Math.ceil(left / 60000)), far = nights(t, n.at);
	const soon = left <= 0 ? 'только что вышла' : m < 60 ? `через ${m} мин` : m < 24 * 60 ? `через ${Math.floor(m / 60)} ч ${m % 60} мин` : days(far);
	const b = el('button', '', seriesOf(n.kind).label) as HTMLButtonElement; b.type = 'button'; b.dataset.go = n.key;
	p.replaceChildren(el('small', '', seriesOf(n.kind).impact === 3 ? 'Ближайшая важная' : 'Ближайшая'), b, el('span', '', `${full(today(n.at))}, ${timeOf(n)}`), el('b', '', soon));
}

/* ---------- Подписка ---------- */
const base = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/calendar/`, import.meta.env.SITE).href;
function links() {
	const one: Currency | null = filter.cur.length === 1 ? filter.cur[0] : null;
	const url = `${base}${one ? one.toLowerCase() : 'all'}.ics`, cal = url.replace(/^https?/, 'webcal');
	(o('apple') as HTMLAnchorElement).href = cal;
	(o('google') as HTMLAnchorElement).href = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(cal)}`;
	(o('file') as HTMLAnchorElement).href = url;
	o('what').textContent = `${one ? `Подпишись на все новости ${one}.` : 'Подпишись на важные новости всех валют. Нужна одна валюта, выбери её в фильтре.'} Если дату перенесут и мы её поправим, она обновится сама.`;
}
function controls() {
	root.querySelectorAll<HTMLElement>('[data-group]').forEach((b) => b.setAttribute('aria-pressed', String((filter[b.dataset.group as keyof Filter] as unknown[]).map(String).includes(b.dataset.value!))));
	const n = count();
	o('open').textContent = n ? `Фильтры: ${n}` : 'Фильтры';
	o('open').toggleAttribute('data-on', n > 0);
	o('reset').hidden = !n;
	links();
}

root.addEventListener('click', (e) => {
	const b = (e.target as Element).closest<HTMLElement>('button');
	if (!b) return;
	const { group, value, row: key, go, act } = b.dataset;
	if (group) {
		const v = group === 'impact' ? +value! : value!, l = filter[group as keyof Filter] as unknown[];
		(filter as unknown as Record<string, unknown[]>)[group] = l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
	} else if (act === 'reset') filter = empty();
	if (group || act === 'reset') {
		try { localStorage.setItem(SAVE, JSON.stringify(filter)); } catch { /* не сохранится, но работает */ }
		if (act === 'reset') o('open').focus();
		controls(); draw();
	} else if (key) {
		open = open === key ? '' : key; draw();
		root.querySelector<HTMLElement>(`[data-row="${key}"]`)?.focus({ preventScroll: true });
	} else if (go) {
		const n = NEWS.find((x) => x.key === go)!;
		from = monday(dayOf(n)); open = go; draw();
		const r = root.querySelector<HTMLElement>(`[data-row="${go}"]`)!;
		r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'center' });
	} else if (act === 'prev' || act === 'next') { from = shift(from, act === 'next' ? 7 : -7); open = ''; draw(); }
	else if (act === 'now') { jump(Date.now()); draw(); }
	else if (act === 'filters' || act === 'done') {
		const on = o('filters').hidden; o('filters').hidden = !on; o('open').setAttribute('aria-expanded', String(on));
		if (act === 'done') { o('open').focus({ preventScroll: true }); root.scrollIntoView({ block: 'start' }); }
	}
});

root.classList.add('on');
o('stale').hidden = !stale(Date.now());
const min = offset(Date.now()), abs = Math.abs(min);
o('zone').textContent = `Время твоё, UTC${min < 0 ? '−' : '+'}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : ''}. Знак ≈ значит примерно. Нажми на новость, чтобы узнать, что это.`;
jump(Date.now()); controls(); draw();
// Раз в минуту меняется отсчёт. Список перерисовываем, только когда сменилась ближайшая новость или день
const state = () => `${today(Date.now())} ${nextNews(Date.now(), list())?.key}`;
let was = state();
function tick() { if (document.hidden) return; if (state() !== was) { was = state(); if (!root.querySelector('.nc-list :focus')) { draw(); return; } } head(Date.now()); }
setInterval(tick, 30000);
document.addEventListener('visibilitychange', tick);
