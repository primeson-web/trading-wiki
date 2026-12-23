// Экран и ход игры «Выживи 100 сделок». Правила: src/lib/survive.ts, данные: src/lib/market.ts.
import binUrl from '../data/h10.bin?url&inline';
import meta from '../data/h10.json';
import { Market, CONTEXT, HORIZON, type Candle, type Round } from '../lib/market';
import { apply, isDead, settle, stopSize, summarize, COST, MODES, RISKS, START, STOPS, TARGETS, TOTAL, type Dir, type Mode, type Trade } from '../lib/survive';
import { createChart, type Level } from './survive-chart';
import { drawCard, signed } from './survive-card';
import { reducedMotion } from './quality';

interface Save { v: 1; seed: number; mode: Mode; index: number; skips: number; trades: Trade[]; risk: number; stop: number; rr: number }
const KEY = 'pfx-survive';
const nf = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
const money = (n: number) => `${nf(Math.round(n))}\u00a0$`;
const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const plural = (n: number, a: string, b: string, c: string) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

function decode(uri: string) {
	const s = atob(uri.slice(uri.indexOf(',') + 1));
	const b = new Uint8Array(s.length);
	for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
	return b.buffer;
}
const log = (c: Candle): Candle => ({ o: Math.log(c.o), h: Math.log(c.h), l: Math.log(c.l), c: Math.log(c.c) });

export function initSurvive(root: HTMLElement) {
	const $ = <T extends HTMLElement = HTMLElement>(k: string) => root.querySelector(`[data-g=${k}]`) as T;
	const market = new Market(decode(binUrl), meta);
	const chart = createChart($<HTMLCanvasElement>('canvas'));
	const link = new URL(document.querySelector<HTMLLinkElement>('link[rel=canonical]')?.href ?? location.href);
	const invited = /^\d{1,9}$/.test(new URLSearchParams(location.search).get('s') ?? '') ? +new URLSearchParams(location.search).get('s')! : null;

	let g: Save | null = null;
	let round: Round;
	let context: Candle[] = [];
	let phase: 'intro' | 'choose' | 'run' | 'result' | 'end' = 'intro';
	let levels: Level[] = [];
	let finishNow = false;
	let runId = 0;
	let card: Promise<Blob> | null = null;

	const newSeed = () => 1 + Math.floor(Math.random() * 999999998);
	const eq = () => g!.trades.at(-1)?.eq ?? START;
	const store = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* приватный режим: играем без сохранения */ } };
	function load(): Save | null {
		try {
			const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
			return s?.v === 1 && s.mode in MODES && Array.isArray(s.trades) && s.trades.every((t) => Number.isFinite(t.eq) && Number.isFinite(t.r)) && RISKS.includes(s.risk) && !!STOPS[s.stop] && TARGETS.includes(s.rr) ? s : null;
		} catch { return null; }
	}
	function setPhase(p: typeof phase) { phase = p; root.dataset.phase = p; }

	// ---------- Подписи уровней поверх графика ----------
	const tags = $('tags');
	chart.onFrame = () => {
		const els = tags.children;
		const max = tags.clientHeight - 12;
		const ys = levels.map((l) => Math.min(max, Math.max(12, chart.yOf(l.v))));
		const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]);
		for (let i = 1; i < order.length; i++) ys[order[i]] = Math.max(ys[order[i]], ys[order[i - 1]] + 19);
		levels.forEach((_, i) => ((els[i] as HTMLElement).style.transform = `translateY(${ys[i].toFixed(1)}px) translateY(-50%)`));
	};
	function setTags(list: { level: Level; text: string }[]) {
		levels = list.map((x) => x.level);
		tags.replaceChildren(...list.map(({ level, text }) => Object.assign(document.createElement('span'), { className: level.kind, textContent: text })));
	}
	const stop = () => stopSize(round, STOPS[g!.stop].k);
	const pc = (v: number, d = 1) => `${nf(v * 100, d)}%`;
	const show = (candles: Candle[]) => chart.set({ candles, slots: CONTEXT + HORIZON, split: CONTEXT, levels, span: round.sigma * 3 });

	// ---------- Выбор ----------
	function hud() {
		const e = eq(), floor = START * MODES[g!.mode].floor, n = g!.trades.length;
		$('n').textContent = `${Math.min(n + (phase === 'result' || phase === 'end' ? 0 : 1), TOTAL)}`;
		$('eq').textContent = money(e);
		const ch = (e / START - 1) * 100;
		$('ch').textContent = signed(ch);
		$('ch').dataset.sign = ch > 0 ? 'pos' : ch < 0 ? 'neg' : '';
		$('left').textContent = `до конца игры ${money(Math.max(0, e - floor))}`;
		$('life').style.setProperty('--life', `${Math.min(1, Math.max(0, (e - floor) / (START - floor)))}`);
		[...$('cells').children].forEach((el, i) => { const t = g!.trades[i]; (el as HTMLElement).dataset.r = t ? (t.r > 0 ? 'pos' : 'neg') : ''; });
	}
	function controls() {
		root.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((b) => {
			const [k, v] = b.dataset.set!.split(':') as ['risk' | 'stop' | 'rr', string];
			b.setAttribute('aria-pressed', String(g![k] === +v));
			if (k === 'stop') b.querySelector('small')!.textContent = pc(stopSize(round, STOPS[+v].k));
		});
		const s = stop(), size = (eq() * g!.risk) / 100 / s;
		$('vol').textContent = `Объём ${money(size)}, это ${nf(size / eq(), 1)}× счёта. Рискуешь ${money((eq() * g!.risk) / 100)}.`;
		setTags([
			{ level: { v: Math.log(1 + s), kind: 'ghost' }, text: `+${pc(s)}` },
			{ level: { v: 0, kind: 'entry' }, text: 'вход' },
			{ level: { v: Math.log(1 - s), kind: 'ghost' }, text: `−${pc(s)}` },
		]);
		show(context);
	}
	function next() {
		round = market.round(g!.seed, g!.index);
		context = round.context.map(log);
		setPhase('choose');
		const last = g!.trades.at(-1), before = g!.trades.at(-2);
		$('nudge').textContent = last && before && last.r <= 0 && before.r <= 0 && g!.risk > before.risk
			? 'Два минуса подряд, а риск выше, чем был. Это отыгрыш?' : 'Куда пойдёт цена за следующие недели?';
		hud(); controls();
	}

	// ---------- Сделка ----------
	async function open(dir: Dir) {
		if (phase !== 'choose') return;
		const id = ++runId, s = stop(), rr = g!.rr, risk = g!.risk;
		const out = settle(round, { dir, stop: s, rr, risk });
		// Результат записываем сразу: перезагрузка страницы не отменяет убыток.
		const before = eq(), after = apply(before, risk, out.r);
		g!.trades.push({ i: g!.index, dir, risk, r: out.r, eq: after });
		g!.index++;
		store();
		setPhase('run');
		finishNow = reducedMotion();
		$('status').textContent = dir > 0 ? 'Покупка открыта. Нажми на график, чтобы промотать.' : 'Продажа открыта. Нажми на график, чтобы промотать.';
		setTags([
			{ level: { v: 0, kind: 'entry' }, text: 'вход' },
			{ level: { v: Math.log(1 - dir * s), kind: 'stop' }, text: `стоп −${nf(risk, risk < 1 ? 1 : 0)}%` },
			{ level: { v: Math.log(1 + dir * s * rr), kind: 'target' }, text: `цель +${nf(risk * rr, risk * rr % 1 ? 1 : 0)}%` },
		]);

		const candles = context.slice();
		const days = round.future.slice(0, out.week).reduce((a, w) => a + w.length, 0) + out.day + 1;
		const pause = Math.min(60, Math.max(22, 2400 / days));
		let o = 0;
		for (let w = 0; w <= out.week; w++) {
			const k: Candle = { o, h: o, l: o, c: o };
			candles.push(k);
			const end = w === out.week ? out.day : round.future[w].length - 1;
			for (let d = 0; d <= end; d++) {
				const p = Math.log(round.future[w][d]);
				k.c = p; k.h = Math.max(k.h, p); k.l = Math.min(k.l, p);
				if (!finishNow) {
					show(candles);
					$('live').textContent = signed(risk * ((dir * (round.future[w][d] - 1)) / s), 1);
					$('live').dataset.sign = dir * (round.future[w][d] - 1) >= 0 ? 'pos' : 'neg';
					await new Promise((r) => setTimeout(r, pause));
					if (id !== runId) return;
				}
			}
			o = k.c;
		}
		show(candles);
		chart.burst(out.r > 0 ? 'win' : 'loss');
		result(dir, out, before, after);
	}

	function result(dir: Dir, out: ReturnType<typeof settle>, before: number, after: number) {
		setPhase('result');
		hud();
		root.dataset.win = String(out.r > 0);
		const title = out.kind === 'stop' ? 'Стоп' : out.kind === 'target' ? 'Цель взята' : 'Время вышло';
		$('r-title').textContent = title;
		$('r-sum').textContent = `${after >= before ? '+' : '−'}${money(Math.abs(after - before))}`;
		const weeks = out.week + 1;
		$('r-r').textContent = `${out.r >= 0 ? '+' : '−'}${nf(Math.abs(out.r), 2)}R за ${weeks} ${plural(weeks, 'неделю', 'недели', 'недель')}`;
		$('r-pair').textContent = `${round.pair}, ${month.format(round.entryDate)}`;
		$('r-note').textContent = out.r < -1.5
			? `Цена перепрыгнула стоп: ${dir > 0 ? 'курс упал' : 'курс вырос'} сразу дальше него, поэтому убыток больше 1R.`
			: out.kind === 'time' ? `За ${HORIZON} недель цена не дошла ни до стопа, ни до цели.` : '';
		const over = isDead(after, g!.mode) || g!.trades.length >= TOTAL;
		$('next').textContent = over ? 'Посмотреть итог' : 'Следующая сделка';
		$('next').focus({ preventScroll: true });
	}

	// ---------- Итог ----------
	function end() {
		setPhase('end');
		hud();
		const { trades, mode, seed } = g!, s = summarize(trades, mode);
		root.dataset.win = String(!s.dead);
		$('e-title').textContent = s.dead ? `Конец на ${s.n}-й сделке` : '100 сделок пройдено';
		$('e-sum').textContent = `${money(s.final)} (${signed((s.final / START - 1) * 100)})`;
		$('e-dd').textContent = `−${pc(s.maxDD)}`;
		$('e-win').textContent = `${nf((s.wins / s.n) * 100)}%`;
		$('e-r').textContent = `${s.avgR >= 0 ? '+' : '−'}${nf(Math.abs(s.avgR), 2)}R`;
		$('e-streak').textContent = `${s.lossStreak}`;
		const notes: string[] = [];
		if (trades.some((t) => t.risk !== 1)) notes.push(s.at1Dead
			? `Те же сделки с риском 1%: счёт закончился бы на ${s.at1Dead}-й. Тут дело не только в риске.`
			: `${s.n === 1 ? 'Та же сделка' : `Те же ${s.n} ${plural(s.n, 'сделка', 'сделки', 'сделок')}`} с риском 1%: на счёте было бы ${money(s.at1)}, и игра не закончилась бы.`);
		if (s.tilt > 0) notes.push(`После убытка риск повышался ${s.tilt} ${plural(s.tilt, 'раз', 'раза', 'раз')}. Эти сделки вместе дали ${s.tiltR >= 0 ? '+' : '−'}${nf(Math.abs(s.tiltR), 1)}R.`);
		notes.push(s.dead && s.n === 1 ? 'Одной сделки хватило. Ни одна сделка не должна решать судьбу счёта.' : s.dead ? 'Серия убытков бывает у всех. Вопрос в том, какую серию выдержит счёт.' : 'По 100 сделкам ещё нельзя отличить умение от удачи. Но счёт жив, и это главное.');
		$('e-notes').replaceChildren(...notes.map((n) => Object.assign(document.createElement('li'), { textContent: n })));

		let prev = START;
		const candles = trades.map((t) => {
			const a = Math.log(prev / START), b = Math.log(Math.max(t.eq, 1) / START);
			prev = t.eq;
			return { o: a, h: Math.max(a, b), l: Math.min(a, b), c: b };
		});
		setTags([
			{ level: { v: 0, kind: 'entry' }, text: 'старт' },
			{ level: { v: Math.log(MODES[mode].floor), kind: 'stop' }, text: 'конец игры' },
		]);
		chart.set({ candles, slots: Math.max(candles.length, 12), split: 0, levels, span: 0.1, orbit: true });

		link.search = `?s=${seed}`;
		card = drawCard(trades, s, mode, `${link.origin}${link.pathname}`);
		card.then((b) => {
			const img = $<HTMLImageElement>('e-card');
			URL.revokeObjectURL(img.src);
			img.src = URL.createObjectURL(b);
		}).catch(() => { $('e-card').hidden = true; });
	}
	async function share() {
		const s = summarize(g!.trades, g!.mode), btn = $('share');
		const text = `${s.dead ? `Мой счёт продержался ${s.n} из ${TOTAL} сделок.` : `Мой счёт пережил ${TOTAL} сделок.`} Попробуй на тех же графиках:`;
		const file = await card?.then((b) => new File([b], 'vyzhivi-100-sdelok.png', { type: 'image/png' })).catch(() => null);
		try {
			if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${text} ${link.href}` });
			if (navigator.share) return await navigator.share({ text, url: link.href });
			await navigator.clipboard.writeText(`${text} ${link.href}`);
			btn.textContent = 'Ссылка скопирована';
		} catch (e) {
			if ((e as Error).name !== 'AbortError') btn.textContent = 'Не вышло. Скачай картинку';
		}
		setTimeout(() => (btn.textContent = 'Бросить вызов другу'), 2500);
	}
	async function save() {
		const b = await card;
		if (!b) return;
		const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: 'vyzhivi-100-sdelok.png' });
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 5000);
	}

	// ---------- Старт ----------
	function start(mode: Mode, seed: number) {
		g = { v: 1, seed, mode, index: 0, skips: 0, trades: [], risk: 1, stop: 1, rr: 2 };
		store(); next();
	}
	function intro() {
		runId++;
		setPhase('intro');
		const s = load(), alive = s && s.trades.length > 0 && s.trades.length < TOTAL && !isDead(s.trades.at(-1)!.eq, s.mode);
		$('resume').hidden = !alive;
		if (alive) $('resume').textContent = `Продолжить с ${s.trades.length + 1}-й сделки`;
		$('invite').hidden = invited === null;
		round = market.round(invited ?? newSeed(), 0);
		setTags([]);
		chart.set({ candles: round.context.map(log), slots: CONTEXT, split: 0, levels: [], span: 0.02, orbit: true });
	}

	const acts: Record<string, () => void> = {
		buy: () => open(1), sell: () => open(-1),
		skip: () => { if (phase === 'choose') { g!.index++; g!.skips++; store(); next(); } },
		next: () => { if (phase === 'result') (isDead(eq(), g!.mode) || g!.trades.length >= TOTAL ? end : next)(); },
		own: () => start('own', invited ?? newSeed()), prop: () => start('prop', invited ?? newSeed()),
		resume: () => { g = load(); if (g) next(); },
		again: () => start(g!.mode, newSeed()), same: () => start(g!.mode, g!.seed),
		menu: intro, share, save,
	};
	root.addEventListener('click', (e) => {
		const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
		if (b?.dataset.act) acts[b.dataset.act]();
		else if (b?.dataset.set && phase === 'choose') {
			const [k, v] = b.dataset.set.split(':') as ['risk' | 'stop' | 'rr', string];
			g![k] = +v; store(); controls();
		} else if (phase === 'run' && (e.target as HTMLElement).closest('.g-stage')) finishNow = true;
	});
	addEventListener('keydown', (e) => {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		if (phase === 'choose' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); open(e.key === 'ArrowUp' ? 1 : -1); }
		else if (phase === 'run' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); finishNow = true; }
	});
	$('cost').textContent = `${nf(COST * 100, 2)}%`;
	intro();
	root.classList.add('is-ready');
}
