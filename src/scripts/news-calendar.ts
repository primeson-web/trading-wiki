// Поведение «Календаря новостей»: отсчёт, время посетителя, выбор новости и подписка. Даты: src/lib/news-calendar.ts.
import { countdown, FRESH, NEWS, nextNews, nights, offset, plural, seriesOf, stale, usualTime, type Kind, type News } from '../lib/news-calendar';
import { initialTier, maxDpr, reducedMotion, tuner } from './quality';

const root = document.querySelector<HTMLElement>('[data-news-calendar]')!;
const o = (k: string) => root.querySelector<HTMLElement>(`[data-o=${k}]`)!;
const all = (q: string) => [...root.querySelectorAll<HTMLElement>(q)];
const fmt = (opt: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('ru', opt); return (t: number) => f.format(t); };
const clock = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), day = fmt({ day: 'numeric', month: 'long' }), week = fmt({ weekday: 'long' }), short = fmt({ day: 'numeric', month: 'short' }), wd = fmt({ weekday: 'short' });
const utc = (t: number) => { const m = offset(t), a = Math.abs(m); return `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? `:${String(a % 60).padStart(2, '0')}` : ''}`; };
const inDays = (t: number) => { const n = nights(Date.now(), t); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n < 0 ? 'уже вышло' : `через ${n} ${plural(n, 'день', 'дня', 'дней')}`; };

let kind: Kind | 'all' = 'all', now: News | null = null, chosen = false;
const list = () => (kind === 'all' ? NEWS : NEWS.filter((n) => n.kind === kind));

/* ---------- Сцена ---------- */
type Scene = { wide: boolean; step(dt: number): void; select(i: number, heat: number, now?: boolean): void; spot(i: number): [number, number, number] | null; look(x: number): void; quality(r: number): void };
let scene: Scene | null = null, seen = false, raf = 0, last = 0;
const stage = root.querySelector<HTMLElement>('.nc-stage')!, tags = o('tags');
/** За месяц до новости камень тлеет, в день выхода горит в полную силу. */
const heat = (n: News) => 1 - Math.min(1, Math.max(0, (n.at - Date.now()) / (30 * 86400000)));
const label = NEWS.map((n) => { const s = document.createElement('span'); s.textContent = short(n.at).replace('.', ''); s.hidden = true; tags.append(s); return s; });
function place() {
	const i = NEWS.indexOf(now!), box: [number, number][] = [];
	label.forEach((s, j) => {
		const p = j > i && j <= i + 7 && (kind === 'all' || NEWS[j].kind === kind) ? scene!.spot(j) : null;
		// Подписи не должны ложиться друг на друга и на текст слева
		s.hidden = !p || box.some(([x, y]) => Math.abs(x - p[0]) < 58 && Math.abs(y - p[1]) < 20) || (scene!.wide && p[0] < stage.clientWidth * 0.55);
		if (p && !s.hidden) { box.push([p[0], p[1]]); s.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -100%)`; s.style.opacity = String(p[2]); }
	});
}
const tier = initialTier(), guard = tuner((k) => scene?.quality(maxDpr(tier) * k));
function loop(t: number) {
	raf = 0;
	const real = (t - last) / 1000; last = t;
	scene?.step(Math.min(0.05, Math.max(0, real))); if (now) place(); guard(real); wake();
}
function wake() { if (scene && seen && !raf && !document.hidden) { if (performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(loop); } }
function live() {
	const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
	if (reducedMotion() || save) return;
	new IntersectionObserver((es) => {
		seen = es[es.length - 1].isIntersecting;
		if (seen && !scene) import('./calendar-scene.js').then(({ calendarScene }) => {
			if (scene || !now) return;
			root.classList.add('live');
			const t0 = NEWS[0].at;
			try { scene = calendarScene(o('gl'), NEWS.map((n) => ({ kind: n.kind, day: (n.at - t0) / 86400000, past: n.at + FRESH < Date.now() })), { lite: tier === 'low', dpr: maxDpr(tier), isWide: () => getComputedStyle(stage).display === 'grid' }) as Scene; } catch { root.classList.remove('live'); return; }
			scene.select(NEWS.indexOf(now), heat(now), true);
			wake();
		}).catch(() => root.classList.remove('live'));
		wake();
	}, { rootMargin: '200px' }).observe(stage);
	document.addEventListener('visibilitychange', wake);
	stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const r = stage.getBoundingClientRect(); scene?.look(((e.clientX - r.left) / r.width) * 2 - 1); } });
}

/* ---------- Главная новость ---------- */
function show(n: News | null) {
	now = n;
	root.toggleAttribute('data-over', !n);
	if (!n) { o('title').textContent = 'Расписание закончилось'; o('about').textContent = 'Даты на следующий год ещё не добавлены.'; return; }
	const s = seriesOf(n.kind), own = clock(n.at);
	o('title').textContent = s.label;
	o('about').textContent = s.about;
	o('note').textContent = n.note; o('note').hidden = !n.note;
	o('day').textContent = `${day(n.at)}, ${week(n.at)}`;
	o('time').textContent = `${own} по твоему времени (${utc(n.at)})`;
	o('there').textContent = `${s.time.replace(/^0/, '')} по ${s.city}${n.press ? `. Пресс-конференция у тебя в ${clock(n.press)}` : ''}`;
	const usual = usualTime(n);
	o('shift').hidden = !usual; o('shift').textContent = usual ? `Обычно у тебя это ${usual}, а в этот раз ${own}: виноват перевод часов.` : '';
	const near = NEWS.filter((x) => x !== n && Math.abs(nights(n.at, x.at)) <= 2);
	o('near').hidden = !near.length;
	o('near').replaceChildren('Рядом: ', ...near.flatMap((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.key = x.key; b.textContent = `${seriesOf(x.kind).short}, ${day(x.at)}`; return [i ? ' ' : '', b]; }));
	all('[data-map]').forEach((b) => (b.hidden = b.dataset.map !== n.kind));
	all('[data-row]').forEach((b) => { if (b.dataset.row === n.key) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
	const l = list(), i = l.indexOf(n);
	(o('prev') as HTMLButtonElement).disabled = i <= 0; (o('next') as HTMLButtonElement).disabled = i < 0 || i >= l.length - 1;
	scene?.select(NEWS.indexOf(n), heat(n));
	tick();
}
function tick() {
	if (!now) return;
	const left = now.at - Date.now(), c = countdown(left), out = left <= 0;
	const first = nextNews(Date.now(), list());
	// Новость прошла, а человек её не выбирал: показываем следующую
	if (!chosen && first !== now) { show(first); rows(); return; }
	o('kick').textContent = out ? (left > -FRESH ? 'Только что вышло' : 'Уже вышло') : now === first ? (kind === 'all' ? 'Ближайшая новость' : 'Ближайшая из выбранных') : inDays(now.at)[0].toUpperCase() + inDays(now.at).slice(1);
	o('count').hidden = out; o('done').hidden = !out;
	if (out) { const a = o('site') as HTMLAnchorElement, s = seriesOf(now.kind).source; a.href = s.url; a.textContent = s.t; return; }
	(['d', 'h', 'm', 's'] as const).forEach((k) => { o(k).textContent = k === 'd' ? String(c.d) : String(c[k]).padStart(2, '0'); });
	o('dw').textContent = plural(c.d, 'день', 'дня', 'дней');
}

/* ---------- Список ---------- */
/** Сколько ближайших новостей видно, пока не открыт весь год. */
const SHOWN = 8;
function rows() {
	const t = Date.now(), soon = list().filter((n) => n.at + FRESH > t), short8 = new Set(soon.slice(0, SHOWN));
	for (const n of NEWS) {
		const r = root.querySelector<HTMLElement>(`[data-row="${n.key}"]`)!;
		r.querySelector('[data-c=day]')!.textContent = `${short(n.at).replace('.', '')}, ${wd(n.at)}`;
		r.querySelector('[data-c=time]')!.textContent = clock(n.at);
		r.querySelector('[data-c=left]')!.textContent = inDays(n.at);
		const past = n.at + FRESH < t;
		r.toggleAttribute('data-past', past);
		r.parentElement!.hidden = (past && !root.hasAttribute('data-old')) || (kind !== 'all' && n.kind !== kind) || (!past && !root.hasAttribute('data-year') && !short8.has(n) && n !== now);
	}
	all('[data-month]').forEach((m) => (m.hidden = ![...m.querySelectorAll<HTMLElement>('li')].some((li) => !li.hidden)));
	o('year').hidden = soon.length <= SHOWN;
	o('old').hidden = NEWS[0].at + FRESH > t;
}

/* ---------- Подписка ---------- */
const base = new URL(`${import.meta.env.BASE_URL.replace(/\/$/, '')}/calendar/`, import.meta.env.SITE).href;
function links() {
	const url = `${base}${kind}.ics`, cal = url.replace(/^https?/, 'webcal');
	(o('apple') as HTMLAnchorElement).href = cal;
	(o('google') as HTMLAnchorElement).href = `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(cal)}`;
	(o('file') as HTMLAnchorElement).href = url;
	o('what').textContent = kind === 'all' ? 'Все новости этой страницы' : `Только «${seriesOf(kind).label}»`;
}

root.addEventListener('click', (e) => {
	const b = (e.target as Element).closest<HTMLElement>('button');
	if (!b) return;
	const { filter, row, key, act } = b.dataset;
	if (filter) {
		kind = filter as Kind | 'all'; chosen = false;
		all('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
		links(); show(nextNews(Date.now(), list())); rows();
	} else if (row || key) {
		const n = NEWS.find((x) => x.key === (row ?? key))!;
		if (kind !== 'all' && n.kind !== kind) { kind = 'all'; all('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.filter === 'all'))); links(); rows(); }
		chosen = true; show(n); rows();
		if (row) { stage.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }); }
		else o('title').focus({ preventScroll: true });
	} else if (act === 'prev' || act === 'next') {
		const l = list(), n = now && l[l.indexOf(now) + (act === 'next' ? 1 : -1)];
		if (n) { chosen = true; show(n); rows(); }
	} else if (act === 'year') {
		const on = root.toggleAttribute('data-year'); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Показать только ближайшие' : 'Показать весь год'; rows();
	} else if (act === 'old') {
		const on = root.toggleAttribute('data-old'); b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Скрыть прошедшие' : 'Показать прошедшие'; rows();
	}
});

root.classList.add('on');
o('stale').hidden = !stale(Date.now());
links(); show(nextNews(Date.now())); rows(); live();
// Раз в секунду, а в полночь меняются и слова «завтра», «через 3 дня»
let today = new Date().getDate();
setInterval(() => { if (document.hidden) return; tick(); if (new Date().getDate() !== today) { today = new Date().getDate(); rows(); } }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); rows(); } });
