// Вопросы дня: вырезает ситуации из минутного архива игры → src/data/daily/<тема>.json.
// Запуск: node tools/questions.mjs  (Node 22.18+). Тексты и расчёты: src/lib/question.ts.
// Моменты выбирает случай с постоянным зерном. Условие смотрит только на то, что видно до ответа: чем кончится сделка, на отбор не влияет.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Feed, mulberry } from '../src/lib/replay.ts';
import { average, build, KINDS, lotsFor, pack, PER_LOT, unitOf, worst } from '../src/lib/question.ts';

const COUNT = 52, file = (f) => readFileSync(new URL(`../src/data/${f}`, import.meta.url));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const meta = JSON.parse(file('m1.json').toString()), feeds = {};
const feed = (p) => (feeds[p] ??= new Feed(meta.find((m) => m.pair === p), ab(gunzipSync(file(`m1/${p}.bin`))), () => []));
const news = JSON.parse(file('news.json').toString()).filter((x) => x.planned).map((x) => ({ m: Math.round(x.t * 5), id: x.kind === 'rate' ? `rate-${x.cur[0]}` : x.kind, cur: x.cur[0] }));
const rnd = mulberry(20261228), int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = (a) => a[Math.floor(rnd() * a.length)];
const mix = (n) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const ALL = meta.map((m) => m.pair), USD = ['EURUSD', 'EURUSD19', 'GBPUSD', 'GBPUSD19', 'AUDUSD', 'AUDUSD19', 'XAUUSD', 'XAUUSD'];
/** Свечи по tf минут, начиная с минуты t0. Цены округлены до единицы инструмента. */
function cut(pair, t0, tf, count) {
	const f = feed(pair), u = unitOf(pair).size, out = []; let i = f.find(t0 / 5);
	for (; i < f.n && out.length <= count; i++) {
		const b = f.bar(i), m = Math.round(b.t * 5), t = Math.floor(m / tf) * tf, last = out.at(-1), q = (v) => Math.round(v / u);
		if (last?.t === t) { last.h = Math.max(last.h, q(b.h)); last.l = Math.min(last.l, q(b.l)); last.c = q(b.c); } else out.push({ t, o: q(b.o), h: q(b.h), l: q(b.l), c: q(b.c) });
	}
	return out.length > count ? out.slice(0, count) : null;
}
const whole = (bars, tf) => bars && bars.every((b, i) => !i || b.t - bars[i - 1].t === tf);
const day = (m) => Math.floor(m / 1440), hour = (m) => ((m - 420) % 1440) / 60;
/** Случайный будний момент в часы Лондона и Нью-Йорка: время последней видимой свечи. */
function moment(pair, tf, n, after) {
	const f = feed(pair), a = Math.round(f.time(0) * 5) + 7200, b = Math.round(f.time(f.n - 1) * 5) - 7200;
	const now = Math.floor((a + rnd() * (b - a)) / tf) * tf, h = hour(now);
	if (h < 3 || h > 15) return null;
	const bars = cut(pair, now - (n - 1) * tf, tf, n + after);
	return whole(bars, tf) && bars[n - 1].t === now ? bars : null;
}
/** Отскок от края последних свечей: вход по последней цене, край и средняя свеча. */
function swing(bars, n) {
	const seen = bars.slice(0, n), avg = average(seen), e = seen[n - 1].c, d = pick([1, -1]), edge = worst(seen.slice(-18), d), at = seen.findIndex((b) => (d > 0 ? b.l : b.h) === edge), dist = d * (e - edge);
	return avg >= 5 && at >= n - 14 && at <= n - 4 && dist > avg && dist < avg * 3.2 ? { d, e, edge, avg } : null;
}
const raw = (p, tf, bars, n, o, more) => ({ p, tf, t: bars[0].t, c: pack(bars, tf), n, ...more, o: mix(o), x: { ...more.x, first: bars[0].o } });
const N = 28, AFTER = 12, tfOf = () => pick([15, 30, 60]);
/** Новости того же дня по Нью-Йорку. */
const today = (m) => news.filter((x) => day(x.m - 420) === day(m - 420));
/** В обычный вопрос не должна попасть свеча новости, о которой мы не сказали. */
const quiet = (bars) => !news.some((x) => x.m >= bars[0].t && x.m <= bars.at(-1).t + 60);

let planN = 0, rewardN = 0, propN = 0, stopN = 0;
const MAKE = {
	size() {
		const p = pick(USD), tf = tfOf(), bars = moment(p, tf, N, AFTER), s = bars && quiet(bars) && swing(bars, N); if (!s) return;
		const stop = s.edge - s.d * Math.max(2, Math.round(s.avg / 2)), dist = Math.abs(s.e - stop), bal = pick([5000, 10000, 20000, 25000, 50000]), risk = pick([0.5, 1, 1, 2]), lots = lotsFor(bal, risk, dist);
		if (lots < 0.05 || (lots * 2 > 0.7 && lots < 1.5) || (dist * PER_LOT) / bal < (risk / 100) * 1.5) return;
		return raw(p, tf, bars, N, 3, { d: s.d, e: s.e, s: stop, x: { bal, risk } });
	},
	stop() {
		const p = pick(ALL), tf = tfOf(), bars = moment(p, tf, N, AFTER), s = bars && quiet(bars) && swing(bars, N); if (!s || s.avg < 6) return;
		const stop = s.edge - s.d * Math.round(s.avg * 0.5), far = stopN % 2, near = s.e - s.d * Math.round(s.avg * 0.4);
		if (Math.abs(near - s.edge) < s.avg * 0.45) return;
		stopN++;
		return raw(p, tf, bars, N, 3, { d: s.d, e: s.e, s: stop, x: { near, far, third: far ? stop - s.d * Math.round(s.avg * 2.4) : s.edge } });
	},
	plan() {
		const bad = ['ok', 'rr', 'stop', 'news'][planN % 4], p = pick(ALL), tf = 15; let bars, ev;
		if (bad === 'news' || (planN >> 2) % 2) {
			// Время до новости: меньше часа или с запасом в тот же день
			const x = pick(news), now = x.m - (bad === 'news' ? pick([15, 30, 45]) : pick([90, 120, 150, 180, 240])); ev = x;
			const at = now - 15; bars = cut(p, at - (N - 1) * tf, tf, N + AFTER); if (!whole(bars, tf) || bars[N - 1].t !== at || hour(at) < 2) return;
			if (today(now).length !== 1) return;
		} else { bars = moment(p, tf, N, AFTER); if (!bars || today(bars[N - 1].t).length || !quiet(bars)) return; }
		if (ev && news.some((x) => x.m >= bars[0].t && x.m < bars[N - 1].t + tf)) return;
		const seen = bars.slice(0, N), avg = average(seen), e = seen[N - 1].c, d = pick([1, -1]); if (avg < 7) return;
		const S = Math.round(avg * (bad === 'stop' ? 0.45 + rnd() * 0.2 : 1.3 + rnd() * 0.7)), T = Math.round(S * (bad === 'rr' ? 1 + rnd() * 0.6 : 2.2 + rnd() * 0.9));
		planN++;
		return raw(p, tf, bars, N, 4, { d, e, s: e - d * S, g: e + d * T, x: { bad, ...(ev && { ev: ev.id, at: ev.m }) } });
	},
	news() {
		const x = pick(news), p = pick(x.cur === 'USD' ? ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'EURUSD19', 'GBPUSD19', 'USDJPY19', 'US500'] : x.cur === 'EUR' ? ['EURUSD', 'EURUSD19', 'EURJPY'] : ['GBPUSD', 'GBPUSD19', 'GBPJPY']);
		const i = 20, bars = cut(p, x.m - i * 5, 5, i + 1 + AFTER); if (!whole(bars, 5) || bars[i].t !== x.m || used.has(p + x.m)) return;
		const b = bars[i], range = b.h - b.l, body = Math.abs(b.c - b.o), calm = average(bars.slice(0, i)), s = pick(unitOf(p).kind === 'pip' ? [8, 10, 12, 15] : p === 'XAUUSD' ? [15, 20, 30] : [30, 40, 50]);
		const k = range / s, wrong = +(k > 1.6 ? k * pick([0.35, 1.9]) : k * 2.4).toFixed(1), three = [k, body / s, wrong].map((v) => Math.max(0.94, +v.toFixed(1)));
		if (range < 4 || calm < 2 || [[0, 1], [0, 2], [1, 2]].some(([a, c]) => Math.max(three[a], three[c]) < Math.min(three[a], three[c]) * 1.3)) return;
		const nx = news.find((y) => y.id === x.id && y.m > x.m), then = nx && cut(p, nx.m, 5, 1)?.[0];
		used.add(p + x.m);
		return raw(p, 5, bars, i + 1, 3, { d: 1, e: b.o, s, x: { ev: x.id, i, wrong, ...(then?.t === nx?.m && then && { next: then.h - then.l }) } });
	},
	reward() {
		const p = pick(ALL), tf = tfOf(), bars = moment(p, tf, N, AFTER); if (!bars || !quiet(bars)) return;
		if (rewardN % 2) {
			const s = swing(bars, N); if (!s) return;
			const stop = s.edge - s.d * Math.max(2, Math.round(s.avg / 2)), g = s.e + s.d * Math.round(Math.abs(s.e - stop) * (1.4 + rnd() * 2)); rewardN++;
			return raw(p, tf, bars, N, 3, { d: s.d, e: s.e, s: stop, g });
		}
		const i = N - 1 - int(4, 12), s = swing(bars.slice(0, i + 1), i + 1); if (!s) return;
		const stop = s.edge - s.d * Math.max(2, Math.round(s.avg / 2)), v = (s.d * (bars[N - 1].c - s.e)) / Math.abs(s.e - stop), w = worst(bars.slice(i + 1, N), s.d);
		// Стоп ещё цел, и ответ не путается с соседними
		if (s.d * (w - stop) <= 0 || Math.abs(v) < 0.3 || Math.abs(2 * v + 1) < 0.3) return;
		rewardN++;
		return raw(p, tf, bars, N, 3, { d: s.d, e: s.e, s: stop });
	},
	prop() {
		const p = pick(USD), bars = moment(p, 15, N, AFTER); if (!bars || !quiet(bars)) return;
		const i = N - 1 - int(8, 16), d = pick([1, -1]), e = bars[i].c, open = bars.slice(i + 1, N), w = worst(open, d), W = d * (e - w), now = d * (bars[N - 1].c - e), bal = pick([10000, 25000, 50000, 100000]), limit = bal * 0.05, broken = propN % 2;
		if (day(bars[i].t) !== day(bars[N - 1].t) || W < average(bars.slice(0, N)) * 1.2 || now < -W * 0.7) return;
		// Нарушен по тени, а по закрытиям ещё цел: так видно, на что смотреть
		const lots = +((limit / (W * PER_LOT)) * (broken ? 1.06 + rnd() * 0.3 : 0.6 + rnd() * 0.3)).toFixed(1), low = W * lots * PER_LOT;
		// Плечо не больше 1:25, иначе сделка выглядит неправдоподобно
		if (lots * (p === 'XAUUSD' ? 100 * e * 0.1 : 1e5) > bal * 25 || lots < 0.3 || low / limit > 0.93 && low / limit < 1.04 || broken !== +(low >= limit) || Math.abs(now * lots * PER_LOT) < bal * 0.001) return;
		propN++;
		return raw(p, 15, bars, N, 3, { d, e, s: e, x: { lots, i, bal } });
	},
	gap() {
		const p = pick(ALL), f = feed(p), tf = 30, n = 24, a = Math.round(f.time(0) * 5), week = Math.floor((a + 4320) / 10080) + int(1, 50), sun = week * 10080 - 4320;
		let i = f.find(sun / 5); if (i <= 0 || i >= f.n - 600) return;
		// Первая минута после выходных
		while (i > 1 && f.time(i) - f.time(i - 1) < 288) { if (Math.round(f.time(i) * 5) > sun + 2880) return; i++; }
		if (i <= 1 || used.has(p + i)) return;
		const m = Math.floor(Math.round(f.time(i) * 5) / tf) * tf, before = Math.floor(Math.round(f.time(i - 1) * 5) / tf) * tf, fri = cut(p, before - (n - 2) * tf, tf, n - 1), mon = cut(p, m, tf, 9); if (!fri || !mon || !whole(fri, tf) || !whole(mon, tf) || fri.at(-1).t !== before) return;
		const close = fri.at(-1).c, open = mon[0].o, avg = average(fri), size = Math.abs(open - close), d = open < close ? 1 : -1;
		if (avg < 4 || size < avg * 1.2) return;
		const stop = close - d * Math.round(size * (0.25 + rnd() * 0.3)), k = n - 1 - int(3, 12), e = fri[k].c, S = d * (e - stop), r = (d * (e - open)) / S;
		// Стоп пережил пятницу, а первые минуты после выходных подтверждают цену открытия
		if (S < avg * 0.8 || r < 1.25 || r > 6 || d * (worst(fri.slice(k + 1), d) - stop) <= 0) return;
		for (let j = 0; j < 10; j++) if (d * (f.close(i + j) / unitOf(p).size - stop) >= 0) return;
		used.add(p + i);
		return raw(p, tf, [...fri, ...mon], n, 3, { d, e, s: stop, x: { i: n - 1 } });
	},
};
const used = new Set();
for (const kind of KINDS) {
	const list = [], days = new Set(); let tries = 0;
	while (list.length < COUNT) {
		if (++tries > 400000) throw new Error(`${kind}: нашлось только ${list.length}`);
		const q = MAKE[kind](); if (!q) continue;
		const key = `${q.p.replace('19', '')} ${day(q.t)}`; if (days.has(key)) { if (kind === 'plan') planN--; continue; } days.add(key);
		list.push(q);
	}
	const order = mix(COUNT).map((i) => list[i]);
	writeFileSync(new URL(`../src/data/daily/${kind}.json`, import.meta.url), JSON.stringify(order) + '\n');
	console.log(kind, tries, 'попыток,', (JSON.stringify(order).length / 1024).toFixed(0), 'КБ');
	if (process.argv.includes('--show')) for (const r of order.slice(0, 3)) { const b = build(kind, r); console.log(b.text, b.rules.join('; '), '|', b.ask); b.options.forEach((o) => console.log('  ', o.ok ? '+' : '-', o.t, '::', o.why)); console.log('  >', b.after, b.place, '\n'); }
}
