// Проверка игры: график не подглядывает в будущее, случайный игрок не получает преимущества.
// Запуск: npm run check:game  (Node 22.18+)
import { readFileSync } from 'node:fs';
import { Feed, fedDaily, exitOn, resultR, startOf, keyOf, toDate, TFS } from '../src/lib/replay.ts';

const file = (f) => readFileSync(new URL(`../src/data/${f}`, import.meta.url));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const json = (f) => JSON.parse(file(f).toString());
const fed = ab(file('h10.bin')), fedMeta = json('h10.json'), news = json('news.json');
let bad = 0;
const ok = (c, s) => { if (!c) { bad++; console.error('ОШИБКА:', s); } };

for (const meta of json('m5.json')) {
	const f = new Feed(meta, ab(file(`m5/${meta.pair}.bin`)), (before) => fedDaily(fed, fedMeta, meta.pair, before));
	for (let i = 1; i < f.n; i++) {
		const a = f.bar(i - 1), b = f.bar(i);
		if (!(b.t > a.t && b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c) && b.l > 0)) { ok(false, `${meta.pair}: кривая свеча ${i}`); break; }
	}
	ok(startOf(f, 42, 3) === startOf(f, 42, 3), 'старт не воспроизводится');
	// Без подглядывания: последняя свеча равна пересчёту по уже открытым 5-минуткам, а её закрытие равно текущей цене
	for (let s = 0; s < 60; s++) {
		const now = startOf(f, 7, s) + s * 5;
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
	const d = f.candles('D', 300), j = d.findIndex((c) => c.t >= Math.floor(meta.t0 / 288) * 288);
	const gap = Math.abs(d[j].o / d[j - 1].c - 1); ok(gap < 0.02, `${meta.pair}: стык с ФРС ${(gap * 100).toFixed(1)}%`);
	const rows = [];
	for (const pipsStop of [10, 30]) for (const rr of [1, 2, 3]) {
		let sum = 0, sq = 0, n = 0;
		for (let i = 300; i < f.n - 3000; i += 45) for (const dir of [1, -1]) {
			const e = f.bar(i).c, dist = pipsStop * f.pip, p = { dir, entry: e, stop: e - dir * dist, target: e + dir * dist * rr, dist, risk: 1, open: i };
			let x = null, k = i;
			while (!x && ++k < f.n) x = exitOn(p, f.bar(k));
			if (!x) continue;
			const r = resultR(p, x.price, 0); sum += r; sq += r * r; n++;
		}
		const m = sum / n; rows.push(`${pipsStop}п 1:${rr} ${m.toFixed(3)}±${Math.sqrt((sq / n - m * m) / n).toFixed(3)}`);
		ok(m < 0.05, `${meta.pair}: случайный вход в плюсе ${m.toFixed(3)}R`);
	}
	console.log(meta.pair, meta.n, 'свечей', toDate(meta.t0).toISOString().slice(0, 10), 'стык', `${(gap * 100).toFixed(2)}%`, '| средний R до спреда:', rows.join('  '));
	// Время: в первые 5 минут после Nonfarm размах должен быть больше, чем за полчаса до него
	const near = (o) => { const v = news.filter((n) => n.kind === 'nfp').map((n) => f.find(n.t + o)).filter((i) => i > 0 && i < f.n).map((i) => (f.bar(i).h - f.bar(i).l) / f.pip); return v.reduce((a, b) => a + b, 0) / v.length; };
	console.log('   размах 5 минут вокруг Nonfarm, пипсы:', [-12, -6, 0, 6, 12].map((o) => `${o * 5} мин: ${near(o).toFixed(1)}`).join(', '));
	if (!process.argv.includes('--fixture')) ok(near(0) > 1.5 * near(-6), `${meta.pair}: время новостей не совпадает с рынком`);
}
process.exit(bad ? 1 : 0);
