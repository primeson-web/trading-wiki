// Проверка игры: график не подглядывает в будущее, случайный игрок не получает преимущества.
// Запуск: npm run check:game  (Node 22.18+). Только часть: npm run check:game -- EURUSD XAUUSD
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { limitOn, moneyOf } from '../src/lib/account.ts';
import { review } from '../src/lib/review.ts';
import { Feed, fedDaily, exitOn, exitOnFill, fillOn, resultR, startOf, keyOf, toDate, TFS } from '../src/lib/replay.ts';

const file = (f) => readFileSync(new URL(`../src/data/${f}`, import.meta.url));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const json = (f) => JSON.parse(file(f).toString());
const fed = ab(file('h10.bin')), fedMeta = json('h10.json'), news = json('news.json');
let bad = 0;
const pooled = { limit: [], stop: [] };
const ok = (c, s) => { if (!c) { bad++; console.error('ОШИБКА:', s); } };

const only = process.argv.slice(2).filter((x) => /^[A-Z]/.test(x));
for (const meta of json('m1.json').filter((m) => !only.length || only.includes(m.pair))) {
	const f = new Feed(meta, ab(gunzipSync(file(`m1/${meta.pair}.bin`))), (before) => fedDaily(fed, fedMeta, meta.pair.replace(/19$/, ''), before));
	for (let i = 1; i < f.n; i++) {
		const a = f.bar(i - 1), b = f.bar(i);
		if (!(b.t > a.t && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && b.l > 0)) { ok(false, `${meta.pair}: кривая свеча ${i}`); break; }
	}
	ok(startOf(f, 42, 3) === startOf(f, 42, 3), 'старт не воспроизводится');
	// Без подглядывания: последняя свеча равна пересчёту по уже открытым минутам, а её закрытие равно текущей цене
	for (let s = 0; s < 60; s++) {
		const now = startOf(f, 7, s) + s * 7;
		for (const { id } of TFS) {
			const cs = f.candles(id, now), last = cs.at(-1), key = keyOf(id, f.bar(now).t);
			let h = -Infinity, l = Infinity;
			for (let i = now; i >= 0 && keyOf(id, f.bar(i).t) === key; i--) { h = Math.max(h, f.bar(i).h); l = Math.min(l, f.bar(i).l); }
			ok(last.c === f.bar(now).c, `${meta.pair} ${id}: закрытие не равно текущей цене`);
			ok(last.h === h && last.l === l, `${meta.pair} ${id}: свеча видит лишнее`);
			ok(cs.every((c, i) => !i || c.t > cs[i - 1].t), `${meta.pair} ${id}: порядок свечей`);
			const end = f.stepEnd(id, now); ok(end > now && (end + 1 >= f.n || keyOf(id, f.bar(end + 1).t) !== keyOf(id, f.bar(end).t)), `${id}: шаг не закрыл свечу`);
		}
	}
	// Стык с ФРС: последний курс до архива и первая цена архива должны быть рядом
	let gap = 0;
	if (f.deep) {
	const d = f.candles('D', 1500), j = d.findIndex((c) => c.t >= Math.floor(meta.t0 / 1440) * 288);
	gap = Math.abs(d[j].o / d[j - 1].c - 1); ok(gap < 0.02, `${meta.pair}: стык с ФРС ${(gap * 100).toFixed(1)}%`);
	}
	const rows = [];
	for (const pipsStop of [10, 30]) for (const rr of [1, 2, 3]) {
		let sum = 0, n = 0;
		const weeks = new Map();
		for (let i = 1500; i < f.n - 15000; i += 225) for (const dir of [1, -1]) {
			const e = f.bar(i).c, dist = pipsStop * f.pip, p = { dir, entry: e, stop: e - dir * dist, target: e + dir * dist * rr, dist, risk: 1, t0: 0 };
			let x = null, k = i;
			while (!x && ++k < f.n) x = exitOn(p, f.bar(k));
			if (!x) continue;
			const r = resultR(p, x.price, 0); sum += r; n++;
			const w = Math.floor(f.bar(i).t / 288 / 28), q = weeks.get(w) ?? [0, 0]; q[0] += r; q[1]++; weeks.set(w, q);
		}
		// Соседние сделки живут на одном и том же движении, поэтому ошибку считаем по месяцам, а не по сделкам
		const m = sum / n, se = Math.sqrt([...weeks.values()].reduce((a, [x, k]) => a + (x - m * k) ** 2, 0)) / n;
		rows.push(`${pipsStop}п 1:${rr} ${m.toFixed(3)}±${se.toFixed(3)}`);
		// 22 инструмента по 6 вариантов: единичное отклонение в 3 ошибки ожидаемо
		ok(m < Math.max(0.05, 3.5 * se), `${meta.pair}: случайный вход в плюсе ${m.toFixed(3)}R`);
	}
	// Отложенные ордера: случайный лимитный или стоповый вход тоже не даёт преимущества
	for (const kind of ['limit', 'stop']) {
		let sum = 0, n = 0;
		const weeks = new Map();
		for (let i = 1500; i < f.n - 15000; i += 225) for (const dir of [1, -1]) {
			const dist = 20 * f.pip, at = f.bar(i).c + dir * (kind === 'stop' ? 1 : -1) * 10 * f.pip;
			let k = i, x = null, e = null;
			while (!e && ++k < Math.min(f.n, i + 2880)) e = fillOn({ dir, kind, at }, f.bar(k));
			if (!e) continue;
			const p = { dir, entry: e.price, stop: at - dir * dist, target: at + dir * dist * 2, dist, risk: 1, t0: 0 };
			x = e.gap ? exitOn(p, f.bar(k)) : exitOnFill(p, kind, f.bar(k));
			while (!x && ++k < f.n) x = exitOn(p, f.bar(k));
			if (!x) continue;
			const r = resultR(p, x.price, 0); sum += r; n++;
			const w = Math.floor(f.bar(i).t / 288 / 28), q = weeks.get(w) ?? [0, 0]; q[0] += r; q[1]++; weeks.set(w, q);
		}
		const m = sum / n, se = Math.sqrt([...weeks.values()].reduce((a, [x, k]) => a + (x - m * k) ** 2, 0)) / n;
		rows.push(`${kind} ${m.toFixed(3)}±${se.toFixed(3)}`);
		// Инструментов много, и один случайно выделится. Поэтому порог для каждого мягче, зато ниже проверяем все вместе
		ok(m < Math.max(0.05, 4 * se), `${meta.pair}: случайный ${kind} в плюсе ${m.toFixed(3)}R`);
		pooled[kind].push(m);
	}
	console.log(meta.pair, meta.n, 'минут', toDate(meta.t0 / 5).toISOString().slice(0, 10), 'стык', `${(gap * 100).toFixed(2)}%`, '| средний R до спреда:', rows.join('  '));
	// Время: в первые 5 минут после Nonfarm размах должен быть больше, чем за полчаса до него
	const near = (o) => { const v = news.filter((n) => n.kind === 'nfp').map((n) => { const a = f.find(n.t + o), z = f.find(n.t + o + 1); if (a <= 0 || z >= f.n || z <= a) return null; let h = -Infinity, l = Infinity; for (let i = a; i < z; i++) { h = Math.max(h, f.bar(i).h); l = Math.min(l, f.bar(i).l); } return (h - l) / f.pip; }).filter((x) => x !== null); return v.reduce((a, b) => a + b, 0) / v.length; };
	console.log('   размах 5 минут вокруг Nonfarm, пипсы:', [-12, -6, 0, 6, 12].map((o) => `${o * 5} мин: ${near(o).toFixed(1)}`).join(', '));
	if (!process.argv.includes('--fixture')) ok(near(0) > 1.5 * near(-6), `${meta.pair}: время новостей не совпадает с рынком`);
}
if (!only.length) for (const [kind, ms] of Object.entries(pooled)) {
	const m = ms.reduce((a, b) => a + b, 0) / ms.length, se = Math.sqrt(ms.reduce((a, x) => a + (x - m) ** 2, 0) / (ms.length - 1) / ms.length);
	console.log(`Ордера ${kind}, все инструменты вместе: ${m.toFixed(3)}±${se.toFixed(3)}R до спреда`);
	ok(Math.abs(m) < 0.02, `${kind}: исполнение сдвинуто на ${m.toFixed(3)}R`);
}
// Лимит проп-фирмы: закрытие на его цене оставляет ровно разрешённый счёт. С закрытой частью и второй открытой сделкой тоже
for (const dir of [1, -1]) for (const parts of [undefined, [{ share: 0.37, r: 1.2, price: 0, t: 0 }]]) {
	const p = { pair: 'A', dir, entry: 1.1, dist: 0.002, risk: 7, unit: 714, base: 10200, fee: -3, load: 7, stop: 1.1 - dir * 0.002, target: null, t0: 0, parts };
	const other = { pair: 'B', dir: -dir, entry: 2, dist: 0.01, risk: 1, unit: 102, base: 10200, fee: 1, load: 8, stop: 2 + dir * 0.01, target: null, t0: 0 };
	const quote = (x) => (x === 'A' ? { price: 1.1, spread: 0.0001 } : { price: 2.003, spread: 0.0002 });
	const at = limitOn('A', 10200, [p, other], quote, 9700).price, left = 10200 + moneyOf(p, at, 0.0001) + moneyOf(other, 2.003, 0.0002);
	ok(Math.abs(left - 9700) < 1e-6, `лимит: осталось ${left}`);
}
// Разбор на придуманной партии: отыгрыш, крупный риск и ранний выход считаются в деньгах
{
	const bars = [100, 100, 100, 101, 103, 103], f = { n: 6, spread: 0, at: (t) => Math.min(5, Math.floor(t)), find: (t) => Math.ceil(t), time: (i) => i, bar: (i) => ({ t: i, o: bars[i], h: bars[i], l: bars[i], c: bars[i] }) };
	const t = (o) => ({ dir: 1, kind: 'stop', entry: 100, stop: 99, stop0: 99, target: 102, dist: 1, ...o });
	const v = review([t({ risk: 1, r: -1, eq: 9900, t0: 0, t1: 1 }), t({ risk: 5, r: 1, eq: 10395, t0: 2, t1: 3, kind: 'hand' })], () => f, [], 10000);
	const m = Object.fromEntries(v.mistakes.map((x) => [x.tag, Math.round(x.money)]));
	ok(m.tilt === 396 && m.fast === 495 && m.big === 396 && m.early === -990 && v.clean === 1, `разбор: ${JSON.stringify(m)}, без ошибок ${v.clean}`);
}
process.exit(bad ? 1 : 0);
