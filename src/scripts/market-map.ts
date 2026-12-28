// Поведение «Карты рынка»: выбор новости, цепочка, фаза экономики, повтор реального дня и режим «Угадай день».
import { ASSETS, CASES, CHAINS, EVENTS, FLAT, FROM, PHASES, PULLS, SOURCES, TO, reactionOf, type Asset, type Dir, type Phase, type Reaction } from '../data/market-map';
import DATA from '../data/market-cases.json';
import { tuner, initialTier, maxDpr, reducedMotion } from './quality';

const root = document.querySelector<HTMLElement>('[data-market-map]')!;
const o = (k: string) => root.querySelector<HTMLElement>(`[data-o=${k}]`)!;
const all = (q: string) => [...root.querySelectorAll<HTMLElement>(q)];
const IDS = Object.keys(ASSETS) as Asset[];
const paths = DATA as Record<string, Record<Asset, number[]>>;
const el = (tag: string, text = '', attrs: Record<string, string> = {}) => {
	const e = document.createElement(tag);
	if (text) e.textContent = text;
	for (const k in attrs) e.setAttribute(k, attrs[k]);
	return e;
};
const link = (url: string, t: string) => el('a', t, { href: url, rel: 'noopener' });
const pct = (v: number) => (v ? (v > 0 ? '+' : '−') : '') + Math.abs(v / 100).toFixed(2).replace('.', ',') + '%';
const press = (q: string, on: (b: HTMLElement) => boolean) => all(q).forEach((b) => b.setAttribute('aria-pressed', String(on(b))));
/** Меньше этого (сотые доли процента) считаем, что цена почти на месте. */
const STILL = 5;
const LAST = TO - FROM;

let ev = EVENTS[0], out = ev.outcomes[0], asset: Asset = 'usd', caseId = '', phase: Phase = 'any', mode: 'map' | 'guess' = 'map';
const key = () => `${ev.id}-${out.id}`;
const reaction = (a: Asset, p: Phase = phase): Reaction | undefined => reactionOf(ev.id, out, a, p);
/** Все случаи из 2019 года, экономика США тогда росла (NBER: спад начался после февраля 2020). */
const inCase = (a: Asset): Dir => reaction(a, 'grow')?.dir ?? 0;
const nameOf = (a: Asset) => (a === 'usd' ? 'Доллар к евро' : a === 'gold' ? 'Золото' : CASES[caseId]?.index ? 'DAX' : 'S&P 500');

/* ---------- Сцена ---------- */
type Scene = { step(dt: number): void; canvas: HTMLCanvasElement; hit(to: object[]): void; move(to: object[]): void; follow(v: number[]): void; flash(): void; select(i: number): void; look(x: number, y: number): void; quality(r: number): void };
let scene: Scene | null = null;
const pose = () => IDS.map((a) => { const r = reaction(a); return { v: r ? r.dir : 0, weak: r?.weak, neutral: r?.dir === 0 }; });
const REST = IDS.map(() => ({ v: 0 }));
const stage = root.querySelector<HTMLElement>('.mm-stage')!;
const save = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
let seen = false, raf = 0, last = 0;
function loop(now: number) {
	raf = 0;
	const real = (now - last) / 1000, dt = Math.min(0.05, Math.max(0, real)); last = now;
	scene?.step(dt); guard(real);
	wake();
}
function wake() { if (scene && seen && !raf && !document.hidden) { if (performance.now() - last > 200) last = performance.now(); raf = requestAnimationFrame(loop); } }
const tier = initialTier();
const guard = tuner((k) => scene?.quality(maxDpr(tier) * k));
if (!reducedMotion() && !save) {
	const io = new IntersectionObserver((es) => {
		seen = es[es.length - 1].isIntersecting;
		if (seen && !scene) import('./market-scene.js').then(({ marketScene }) => {
			if (scene) return;
			// Класс ставим первым: сцене нужен размер блока. Нет WebGL: остаются обычные свечи
			root.classList.add('live');
			try { scene = marketScene(o('gl'), { lite: tier === 'low', dpr: maxDpr(tier) }) as Scene; } catch { root.classList.remove('live'); return; }
			scene.select(IDS.indexOf(asset));
			if (mode === 'guess') scene.move(REST); else if (!playing) scene.hit(pose());
			wake();
		}).catch(() => root.classList.remove('live'));
		wake();
	}, { rootMargin: '200px' });
	io.observe(stage);
	document.addEventListener('visibilitychange', wake);
	stage.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const r = stage.getBoundingClientRect(); scene?.look(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1); });
	stage.addEventListener('pointerleave', () => scene?.look(0, 0));
}

/* ---------- Карта ---------- */
function pick(k: string | null) {
	const [e, r, p] = (k ?? '').split('-');
	const found = EVENTS.find((x) => x.id === e), res = found?.outcomes.find((x) => x.id === r);
	if (!found || !res) return false;
	ev = found; out = res; caseId = out.cases[0] ?? '';
	if (p === 'grow' || p === 'slump') phase = p;
	return true;
}
function render() {
	stop(false);
	press('[data-event]', (b) => b.dataset.event === ev.id);
	all('[data-read]').forEach((b) => (b.hidden = b.dataset.read !== ev.id));
	o('outs').replaceChildren(...ev.outcomes.map((x) => el('button', x.label, { type: 'button', 'data-out': x.id, 'aria-pressed': String(x === out) })));
	o('title').textContent = out.title;
	o('text').textContent = out.text;
	o('chain').replaceChildren(...(CHAINS[key()] ?? FLAT).map((t, i) => el('li', t, { style: `--i:${i}` })));
	const th = root.querySelector('.mm-threads')!;
	th.classList.remove('run'); void th.getBoundingClientRect(); th.classList.add('run');
	renderDirs();
	renderCase();
	scene?.hit(pose());
}
function renderDirs() {
	all('[data-asset]').forEach((b) => {
		const r = reaction(b.dataset.asset as Asset);
		if (r) b.dataset.dir = String(r.dir); else delete b.dataset.dir;
		b.toggleAttribute('data-weak', !!r?.weak);
		b.querySelector('[data-o=dir]')!.textContent = !r ? 'сюрприза нет' : r.dir ? `${r.dir > 0 ? 'чаще вверх' : 'чаще вниз'}${r.weak ? ', связь слабее' : ''}` : 'по-разному';
	});
	o('phase').hidden = !PHASES[key()];
	press('[data-phase]', (b) => b.dataset.phase === phase);
	renderWhy();
}
const WIN = (r: Reaction) => r.dir === 0 ? 'Какая сила победит, заранее не ясно.' : `Чаще побеждает то, что тянет ${r.dir > 0 ? 'вверх' : 'вниз'}${r.weak ? ', но с небольшим перевесом' : ''}.`;
function renderWhy() {
	const r = reaction(asset);
	o('why').hidden = !r;
	all('[data-asset]').forEach((b) => { b.setAttribute('aria-pressed', String(!!r && b.dataset.asset === asset)); (b as HTMLButtonElement).disabled = !r; });
	scene?.select(r ? IDS.indexOf(asset) : -1);
	if (!r) return;
	const [up, down] = PULLS[key()][asset];
	o('asset').textContent = asset === 'index' ? `Индексы, например ${ev.index}` : asset === 'usd' && ev.id === 'ecb' ? 'Доллар к евро' : ASSETS[asset].t;
	o('up').textContent = up; o('down').textContent = down;
	all('[data-side]').forEach((x) => x.classList.toggle('win', x.dataset.side === String(r.dir)));
	o('win').textContent = WIN(r);
	o('reason').textContent = r.why;
	o('but').textContent = r.but;
	o('src').replaceChildren(...(r.src.length ? ['Откуда: ', ...r.src.flatMap((s, i) => [i ? '; ' : '', link(SOURCES[s].url, SOURCES[s].t)])] : []));
}

/* ---------- График ---------- */
const svg = root.querySelector<SVGSVGElement>('.mm-chart svg')!, tip = root.querySelector<HTMLElement>('.mm-tip')!, box = o('chart');
const PAD = { l: 48, r: 10, t: 12, b: 24 };
let W = 0, H = 0, at: number | null = null;
/** До какой минуты день уже проигран. null: показываем целиком. */
let head: number | null = null;
const X = (m: number) => PAD.l + ((m - FROM) / LAST) * (W - PAD.l - PAD.r);
function draw() {
	if (!caseId) return;
	const d = paths[caseId], end = head ?? TO;
	W = box.clientWidth; H = box.clientHeight;
	if (!W) return;
	svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
	const v = IDS.flatMap((a) => d[a]);
	const step = [5, 10, 20, 50, 100, 200].find((s) => (Math.max(...v, 0) - Math.min(...v, 0)) / s <= 5) ?? 200;
	const hi = Math.max(1, Math.ceil(Math.max(...v) / step)) * step, lo = Math.min(-1, Math.floor(Math.min(...v) / step)) * step;
	const Y = (x: number) => PAD.t + ((hi - x) / (hi - lo)) * (H - PAD.t - PAD.b);
	let s = '';
	for (let x = lo; x <= hi; x += step) s += `<line class="${x ? 'grid' : 'zero'}" x1="${PAD.l}" x2="${W - PAD.r}" y1="${Y(x)}" y2="${Y(x)}"/><text x="${PAD.l - 6}" y="${Y(x) + 4}" text-anchor="end">${x ? pct(x).replace(/0%$/, '%') : '0%'}</text>`;
	for (const [m, t] of [[-30, '−30 мин'], [0, 'новость'], [30, '30 мин'], [60, '1 час'], [120, '2 часа']] as const) if (W > 480 || m !== FROM) s += `<text x="${X(m)}" y="${H - 5}" text-anchor="${m === FROM ? 'start' : m === TO ? 'end' : 'middle'}">${t}</text>`;
	s += `<line class="event" x1="${X(0)}" x2="${X(0)}" y1="${PAD.t}" y2="${H - PAD.b}"/>`;
	const n = Math.floor(end) - FROM + 1;
	for (const a of IDS) s += `<path style="stroke:var(--${a})" d="M${d[a].slice(0, n).map((x, i) => `${X(FROM + i).toFixed(1)} ${Y(x).toFixed(1)}`).join('L')}"/>`;
	const dot = at !== null ? Math.min(at, Math.floor(end)) : head !== null ? Math.floor(end) : null;
	if (dot !== null) {
		if (at !== null) s += `<line class="cross" x1="${X(dot)}" x2="${X(dot)}" y1="${PAD.t}" y2="${H - PAD.b}"/>`;
		for (const a of IDS) s += `<circle cx="${X(dot)}" cy="${Y(d[a][dot - FROM])}" r="4" style="fill:var(--${a});stroke:#11121a;stroke-width:2"/>`;
	}
	svg.innerHTML = s;
	tip.hidden = at === null;
	if (at !== null && dot !== null) {
		tip.replaceChildren(el('span', when(dot)), ...IDS.map((a) => {
			const r = el('div'); r.append(el('i', '', { style: `--c:var(--${a})` }), el('b', pct(d[a][dot - FROM])), ' ', el('span', nameOf(a))); return r;
		}));
		const left = X(dot) + 12;
		tip.style.left = `${left + tip.offsetWidth > W ? Math.max(0, X(dot) - 12 - tip.offsetWidth) : left}px`;
	}
}
const when = (m: number) => (m === 0 ? 'в минуту новости' : m < 0 ? `за ${-m} мин до новости` : `через ${m} мин`);
const matched = (v: number, dir: Dir) => (!dir || Math.abs(v) < STILL ? 0 : Math.sign(v) === dir ? 1 : -1);
function renderCase() {
	o('real').hidden = !caseId;
	if (!caseId) return;
	const c = CASES[caseId], d = paths[caseId];
	o('cases').replaceChildren(...out.cases.map((id) => el('button', CASES[id].day, { type: 'button', 'data-case': id, 'aria-pressed': String(id === caseId) })));
	o('fact').textContent = c.fact;
	o('story').textContent = c.story;
	o('legend').replaceChildren(...IDS.map((a) => { const s = el('span'); s.append(el('i', '', { style: `--c:var(--${a})` }), nameOf(a)); return s; }));
	o('table').replaceChildren(...IDS.map((a) => {
		const tr = el('tr'); tr.append(el('th', nameOf(a), { scope: 'row' }));
		for (const m of [5, 30, 120]) {
			const v = d[a][m - FROM], td = el('td', pct(v));
			if (out.assets) {
				const ok = matched(v, inCase(a));
				td.append(el('em', ok > 0 ? '✓' : ok < 0 ? '✕' : '', { 'data-ok': String(ok), ...(ok ? { 'aria-label': ok > 0 ? 'как на карте' : 'наоборот' } : {}) }));
			}
			tr.append(td);
		}
		return tr;
	}));
	o('key').textContent = out.assets ? `✓ пошло как на карте, ✕ вышло наоборот. Без значка: на карте нет стрелки или цена почти не сдвинулась (меньше 0,05%).${PHASES[key()] ? ' В 2019 году экономика США росла, поэтому индекс сверяем со стрелкой для роста.' : ''}` : '';
	o('from').replaceChildren(`${c.day}, ${c.clock} по Нью-Йорку. Ноль на графике это последняя цена до новости. О новости: `, link(c.url, c.from), ...(c.also ? [', ', link(c.also.url, c.also.from)] : []), '.');
	box.setAttribute('aria-label', `График за ${c.day}: ${IDS.map((a) => `${nameOf(a)} через 2 часа ${pct(d[a][LAST])}`).join(', ')}. Стрелками можно пройти по минутам.`);
	at = null;
	draw();
}

/* ---------- Повтор дня ---------- */
let playing = 0, onEnd: (() => void) | null = null;
const SIDE = 'Свеча показывает только сторону. Насколько сильно сдвинется цена, карта не знает.';
const REAL = 'Сейчас высота свечей настоящая: так двигались цены, все в одном масштабе.';
const clock = o('clock'), clockText = clock.querySelector('span')!, back = clock.querySelector<HTMLElement>('button')!;
/** Высоты свечей на минуте m. Масштаб общий для трёх рынков и всего дня. */
function follow(m: number) {
	const d = paths[caseId], top = Math.max(40, ...IDS.flatMap((a) => d[a].slice(-FROM).map(Math.abs)));
	const i = Math.floor(m) - FROM, k = m - Math.floor(m), v = IDS.map((a) => d[a][i] + ((d[a][i + 1] ?? d[a][i]) - d[a][i]) * k);
	scene?.follow(v.map((x) => x / top));
	clockText.textContent = when(Math.floor(m));
	if (mode === 'map') all('[data-asset]').forEach((b, j) => { b.querySelector('[data-o=dir]')!.textContent = pct(Math.round(v[j])); });
	else all('[data-guess]').forEach((b, j) => { b.querySelector('[data-o=got]')!.textContent = pct(Math.round(v[j])); });
}
/** Два с половиной часа за семь секунд. */
function play(done: () => void) {
	stop(false);
	const id = ++plays, SPEED = LAST / 7000;
	playing = id; onEnd = done; clock.hidden = false; back.hidden = mode === 'guess'; o('scale').textContent = root.classList.contains('live') ? REAL : ''; at = null;
	(root.querySelector('[data-act=play]') as HTMLButtonElement).disabled = true;
	let t0 = 0, hit = false;
	const tick = (now: number) => {
		if (playing !== id) return;
		t0 ||= now;
		const m = Math.min(TO, FROM + (now - t0) * SPEED);
		if (m >= 0 && !hit) { hit = true; scene?.flash(); }
		head = m; follow(m); draw();
		if (m < TO) requestAnimationFrame(tick); else finish();
	};
	if (reducedMotion()) finish(); else requestAnimationFrame(tick);
}
let plays = 0;
function finish() {
	playing = 0; head = null; follow(TO); draw();
	(root.querySelector('[data-act=play]') as HTMLButtonElement).disabled = false;
	onEnd?.(); onEnd = null;
}
/** Убрать повтор. again: вернуть свечи карты на место. */
function stop(again: boolean) {
	playing = 0; head = null; onEnd = null; clock.hidden = true; o('scale').textContent = SIDE;
	(root.querySelector('[data-act=play]') as HTMLButtonElement).disabled = false;
	if (again) { renderDirs(); scene?.move(pose()); draw(); }
}

/* ---------- Угадай день ---------- */
const ROUNDS = 6;
/** Случаи без сюрприза и дни-двойники в игру не берём. */
const POOL = EVENTS.flatMap((e) => e.outcomes.filter((x) => x.assets).flatMap((x) => x.cases.map((id) => ({ e, x, id }))));
type Tally = { hit: number; of: number };
let deck: typeof POOL = [], round = 0, said: Partial<Record<Asset, Dir>> = {}, you: Tally, map: Tally, state: 'ask' | 'run' | 'done' = 'ask';
const run = root.querySelector<HTMLButtonElement>('[data-act=run]')!;
function newGame() {
	const bag = [...POOL];
	for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
	deck = bag.slice(0, ROUNDS); round = 0; you = { hit: 0, of: 0 }; map = { hit: 0, of: 0 };
	ask();
}
function ask() {
	stop(false);
	const { e, x, id } = deck[round];
	ev = e; out = x; caseId = id; said = {}; state = 'ask';
	o('count').textContent = `День ${round + 1} из ${ROUNDS}`;
	o('title').textContent = x.title;
	o('text').textContent = `${CASES[id].fact} Куда ушли рынки через два часа?`;
	o('scale').textContent = '';
	o('real').hidden = true; o('verdict').textContent = '';
	run.textContent = 'Запустить день'; run.disabled = true;
	all('[data-guess]').forEach((g) => { const a = g.dataset.guess as Asset; g.querySelector('[data-o=name]')!.textContent = nameOf(a); g.querySelector('[data-o=got]')!.textContent = ''; });
	marks();
	scene?.select(-1); scene?.move(REST);
}
function marks() {
	all('[data-guess]').forEach((g) => g.querySelectorAll<HTMLButtonElement>('[data-say]').forEach((b) => { b.setAttribute('aria-pressed', String(said[g.dataset.guess as Asset] === +b.dataset.say!)); b.disabled = state !== 'ask'; }));
}
function reveal() {
	state = 'done';
	const d = paths[caseId]; let mine = 0, his = 0, n = 0, arrows = 0;
	all('[data-guess]').forEach((g) => {
		const a = g.dataset.guess as Asset, v = d[a][LAST], ok = matched(v, said[a]!), m = matched(v, inCase(a));
		if (ok) { n++; mine += +(ok > 0); }
		if (m) { arrows++; his += +(m > 0); }
		g.querySelector('[data-o=got]')!.textContent = `${pct(v)}, ${ok > 0 ? 'верно' : ok < 0 ? 'мимо' : 'почти на месте'}`;
	});
	you.hit += mine; you.of += n; map.hit += his; map.of += arrows;
	const end = round + 1 === ROUNDS;
	o('verdict').textContent = (n ? `Ты: ${mine} из ${n}. ` : 'В этот день почти ничего не сдвинулось. ') + (arrows ? `Стрелки карты: ${his} из ${arrows}. ` : 'У карты тут не было стрелок. ')
		+ (end ? `Итог за ${ROUNDS} дней: ты ${you.hit} из ${you.of}, карта ${map.hit} из ${map.of}. Дней мало, поэтому это не оценка. Но видно главное: даже верная логика не говорит, куда цена пойдёт сегодня.` : CASES[caseId].story);
	run.textContent = end ? 'Сыграть ещё' : 'Следующий день'; run.disabled = false;
	renderCase();
	if (!end) o('story').textContent = '';
}
function setMode(m: 'map' | 'guess') {
	mode = m; root.dataset.mode = m;
	press('[data-mode-to]', (b) => b.dataset.modeTo === m);
	if (m === 'guess') { phase = 'any'; newGame(); } else render();
}

/* ---------- События ---------- */
const address = () => { const u = new URL(location.href); u.searchParams.set('e', key() + (PHASES[key()] && phase !== 'any' ? `-${phase}` : '')); u.hash = ''; return u.href; };
const keep = () => { try { history.replaceState(null, '', address()); } catch { /* в закрытом окне адрес менять нельзя */ } };
/** Паспорт трейдера (если он есть на сайте) считает новости, которые посетитель открыл сам. */
const used = () => dispatchEvent(new CustomEvent('pfx-use', { detail: { tool: 'market-map', step: ev.id } }));
const focus = (q: string) => root.querySelector<HTMLElement>(q)?.focus({ preventScroll: true });
root.addEventListener('click', (e) => {
	const b = (e.target as Element).closest<HTMLElement>('button');
	if (!b) return;
	const { event, out: res, asset: a, case: c, phase: p, say, act, modeTo } = b.dataset;
	if (modeTo) { if (modeTo !== mode) setMode(modeTo as 'map' | 'guess'); }
	else if (event) { if (!pick(`${event}-${out.id}`)) pick(`${event}-up`); render(); keep(); used(); }
	else if (res) { pick(`${ev.id}-${res}`); render(); keep(); used(); focus(`[data-out=${res}]`); }
	else if (a) { if (!clock.hidden) stop(true); asset = a as Asset; renderWhy(); }
	else if (p) { phase = p as Phase; asset = 'index'; stop(true); keep(); }
	else if (c) { if (!clock.hidden) stop(true); caseId = c; renderCase(); focus(`[data-case=${c}]`); }
	else if (say) { said[b.closest<HTMLElement>('[data-guess]')!.dataset.guess as Asset] = +say as Dir; marks(); run.disabled = IDS.some((x) => !said[x]); }
	else if (act === 'play') { play(() => {}); stage.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' }); }
	else if (act === 'stop') { stop(true); focus('[data-act=play]'); }
	else if (act === 'run') {
		if (state === 'ask') { state = 'run'; marks(); run.disabled = true; play(reveal); }
		else if (round + 1 < ROUNDS) { round++; ask(); } else newGame();
	}
});
document.querySelectorAll<HTMLElement>('[data-go]').forEach((a) => a.addEventListener('click', (e) => {
	if (!pick(a.dataset.go!)) return;
	e.preventDefault(); if (mode === 'map') render(); else setMode('map'); keep(); used();
	root.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth' });
}));
const share = root.querySelector<HTMLButtonElement>('[data-act=share]')!, label = share.textContent!;
share.addEventListener('click', async () => {
	let ok = true;
	try { await navigator.clipboard.writeText(address()); } catch { ok = false; }
	share.textContent = ok ? 'Ссылка скопирована' : 'Не удалось скопировать';
	setTimeout(() => (share.textContent = label), 2000);
});

const clamp = (m: number) => Math.min(TO, Math.max(FROM, Math.round(m)));
const point = (e: PointerEvent) => { at = clamp(FROM + ((e.clientX - box.getBoundingClientRect().left - PAD.l) / (W - PAD.l - PAD.r)) * LAST); draw(); };
box.addEventListener('pointermove', point);
box.addEventListener('pointerdown', point);
box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { at = null; draw(); } });
box.addEventListener('blur', () => { at = null; draw(); });
box.addEventListener('keydown', (e) => {
	const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
	if (!d) return;
	e.preventDefault(); at = at === null ? 0 : clamp(at + d * (e.shiftKey ? 10 : 1)); draw();
});
new ResizeObserver(draw).observe(box);

if (!pick(new URLSearchParams(location.search).get('e'))) pick('cpi-up');
render();
