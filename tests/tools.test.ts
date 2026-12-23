import test from 'node:test';
import assert from 'node:assert/strict';
import { attempt, attempts, estimate, fromWinrate, lossesThatFit, noEdge, mean, parseR, passRange, type Plan, type Rules } from '../src/lib/challenge.ts';
import { fromCsv, parseCents, summary, toCsv, clean, type Entry } from '../src/lib/prop-balance.ts';
import { GENERATORS, makeRound, TASKS, TOPICS } from '../src/data/trainer.ts';
import { mulberry32 } from '../src/lib/sim.ts';

const rules: Rules = { targets: [0.1], daily: 0.05, maxLoss: 0.1, trailing: false, minDays: 0, bestDay: 0 };
const plan: Plan = { results: [1], risk: 0.01, perDay: 1, cost: 0, stopAfter: 0 };
// Воспроизводит заданный список сделок по порядку
const script = (n: number) => { let i = 0; return () => (i++ % n) / n + 1e-6; };

test('цель, минимум дней и этапы', () => {
	assert.deepEqual(attempt(rules, plan, Math.random), { outcome: 'pass', days: 10 });
	assert.deepEqual(attempt({ ...rules, minDays: 15 }, plan, Math.random), { outcome: 'pass', days: 15 });
	assert.deepEqual(attempt({ ...rules, targets: [0.1, 0.05] }, plan, Math.random), { outcome: 'pass', days: 15 });
});

test('лимиты: ровно на границе не нарушение, дальше нарушение', () => {
	const lose = { ...plan, results: [-1] };
	assert.deepEqual(attempt(rules, lose, Math.random), { outcome: 'max', days: 11 });
	assert.equal(attempt({ ...rules, daily: 0.05 }, { ...lose, perDay: 6 }, Math.random).outcome, 'daily');
	assert.equal(attempt({ ...rules, daily: 0.05 }, { ...lose, perDay: 5 }, Math.random).outcome, 'max');
	assert.equal(attempt({ ...rules, daily: 0.05 }, { ...lose, perDay: 6, stopAfter: 2 }, Math.random).outcome, 'max');
});

test('трейлинговый лимит идёт за максимумом конца дня', () => {
	const seq = { ...plan, results: [5, -4, -4, -4] };
	const r = { ...rules, targets: [0.5], daily: 0 };
	// 1,05 → 1,01 → 0,97 → 0,93: трейлинг (граница 0,95) нарушен на 4-й день, статичный (0,90) ещё нет
	assert.deepEqual(attempt({ ...r, trailing: true }, seq, script(4)), { outcome: 'max', days: 4 });
	assert.notEqual(attempt(r, seq, script(4)).days, 4);
});

test('правило лучшего дня откладывает прохождение', () => {
	const seq = { ...plan, results: [10, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] };
	assert.equal(attempt(rules, seq, script(11)).days, 1);
	assert.equal(attempt({ ...rules, bestDay: 0.5 }, seq, script(11)).days, 11);
});

test('шанс без преимущества сходится с формулой разорения игрока', () => {
	// Равные ±1R, цель +10, граница −10 включительно (нарушение на −11): p = 11/21
	const e = estimate({ ...rules, daily: 0 }, { ...plan, results: [1, -1], perDay: 20 }, 20000);
	assert.ok(Math.abs(e.pass - 11 / 21) < 0.015, String(e.pass));
	assert.ok(Math.abs(e.pass + e.daily + e.max + e.timeout - 1) < 1e-9);
});

test('диапазон содержит оценку и сужается с ростом истории', () => {
	const p = { ...plan, results: fromWinrate(0.45, 1.5), perDay: 2, cost: 0.05 };
	const [a, b] = passRange(rules, p, 30), [c, d] = passRange(rules, p, 1000);
	const e = estimate(rules, p).pass;
	assert.ok(a < e && e < b);
	assert.ok(d - c < b - a);
});

test('вспомогательные расчёты', () => {
	assert.ok(Math.abs(mean(noEdge([2, -1, -1, 3]))) < 1e-12);
	assert.deepEqual(attempts(0.5), { average: 2, for90: 4 });
	assert.equal(attempts(0), null);
	assert.equal(attempts(1)!.for90, 1);
	assert.equal(lossesThatFit(0.05, 0.01, 0), 5);
	assert.equal(lossesThatFit(0.05, 0.01, 0.05), 4);
	assert.deepEqual(parseR('1.5 -1; 0,8R\n−1 +2r abc').values, [1.5, -1, 0.8, -1, 2]);
	assert.equal(parseR('1.5 abc').skipped, 1);
	assert.deepEqual(parseR('1.5, -1, 2').values, [1.5, -1, 2]);
	assert.deepEqual(parseR('1,-1,2').values, [1, -1, 2]);
	assert.deepEqual(parseR('-1,5 2').values, [-1.5, 2]);
});

const E = (date: string, firm: string, kind: any, cents: number): Entry => ({ id: date + kind, date, firm, kind, cents });
const list = [E('2026-03-01', 'Б, "икс"', 'payout', 21000), E('2026-01-01', 'А', 'challenge', 9999), E('2026-01-01', 'а', 'reset', 1), E('2026-04-01', '=1+1', 'refund', 500)];

test('баланс: суммы, попытки, фирмы без учёта регистра', () => {
	const s = summary(list);
	assert.equal(s.spent, 10000); assert.equal(s.received, 21500); assert.equal(s.net, 11500);
	assert.equal(s.tries, 2); assert.equal(s.payouts, 1); assert.equal(s.worst, -10000);
	assert.equal(s.firms.length, 3); assert.equal(s.curve.length, 3);
	assert.equal(summary([]).perDollar, null);
});

test('CSV: туда и обратно, «;», мусор', () => {
	const strip = (a: Entry[]) => a.map(({ id, ...x }) => x).sort((p, q) => (p.date + p.kind < q.date + q.kind ? -1 : 1));
	const csv = toCsv(list);
	assert.ok(csv.includes("'=1+1"));
	assert.deepEqual(strip(fromCsv('\uFEFF' + csv)!.entries), strip(list));
	assert.equal(fromCsv('date;firm;type;amount\r\n2026-01-01;А;payout;10,50')!.entries[0].cents, 1050);
	assert.equal(fromCsv('date,firm,type,amount\n2026-02-31,А,payout,10\n2026-01-01,А,toString,10')!.skipped, 2);
	assert.equal(fromCsv('foo,bar\n1,2'), null);
	assert.equal(parseCents('1 250,5'), 125050);
	for (const bad of ['', '0', '-5', '1e5', '1.234', 'abc']) assert.equal(parseCents(bad), null);
	assert.equal(clean({ date: '2026-01-01', kind: '__proto__', cents: 1 }), null);
});

test('тренажёр: у каждой ситуации один верный ответ, стоп на верной стороне', () => {
	const rnd = mulberry32(3);
	const all = [...TASKS, ...Array.from({ length: 300 }, (_, i) => GENERATORS[i % GENERATORS.length](rnd))];
	for (const t of all) {
		assert.equal(t.options.filter((o) => o.ok).length, 1, t.id);
		assert.equal(new Set(t.options.map((o) => o.t)).size, 3, t.id);
		assert.ok(t.options.every((o) => o.why && !/NaN|undefined/.test(o.t + o.why)), t.id);
		assert.ok(TOPICS[t.topic]);
		if (!t.chart) continue;
		const { entry, side, levels, candles, after } = t.chart;
		assert.equal(candles.at(-1)![3], entry, t.id);
		levels.forEach((l, i) => {
			assert.ok(side === 'long' ? l.price < entry : l.price > entry, t.id);
			assert.ok(t.options[i].t.startsWith(`${l.label}:`), t.id);
		});
		for (const [o, h, l, c] of [...candles, ...after]) assert.ok(h >= Math.max(o, c) && l <= Math.min(o, c), t.id);
	}
	assert.equal(new Set(TASKS.map((t) => t.id)).size, TASKS.length);
});

test('тренажёр: объяснение «что было дальше» совпадает с графиком', () => {
	const hit = (id: string) => {
		const c = TASKS.find((t) => t.id === id)!.chart!;
		return c.levels.filter((l) => c.after.some((k) => (c.side === 'long' ? k[2] <= l.price : k[1] >= l.price))).map((l) => l.label).join('');
	};
	assert.equal(hit('stop-long'), 'AC');
	assert.equal(hit('stop-short'), 'B');
	assert.equal(hit('stop-right-loss'), 'AC');
	assert.equal(hit('stop-range'), 'AB');
});

test('раунд: 10 разных ситуаций, по две на тему, первой идёт график', () => {
	for (let s = 0; s < 200; s++) {
		const r = makeRound(mulberry32(s));
		assert.equal(r.length, 10);
		assert.equal(new Set(r.map((t) => t.id)).size, 10);
		assert.ok(r[0].chart);
		for (const topic of Object.keys(TOPICS)) assert.equal(r.filter((t) => t.topic === topic).length, 2);
	}
});

test('размер позиции: пары, золото, индекс, комиссия', async () => {
	const { instrument, sizeFor, toUsd, fromPrices, INSTRUMENTS } = await import('../src/lib/position.ts');
	const value = (id: string, rate = 1) => { const i = instrument(id); return toUsd(i.quote, rate) * i.contract * i.unit; };
	const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ${b}`);
	near(value('EURUSD'), 10); near(value('USDJPY', 150), 1000 / 150); near(value('EURGBP', 1.25), 12.5); near(value('XAUUSD'), 100); near(value('GER40', 1.1), 1.1);
	const base = { balance: 10000, risk: 0.01, commission: 0, step: 0.01 };
	near(sizeFor({ ...base, dist: 25, unitValue: 10 }).lots, 0.4);
	near(sizeFor({ ...base, dist: 25, unitValue: 10, commission: 7 }).lots, 0.38);
	assert.equal(sizeFor({ ...base, balance: 100, dist: 50, unitValue: 10 }).lots, 0);
	const p = fromPrices(1.1, 1.0975, 1.105, 0.0001) as any;
	assert.equal(p.long, true); near(p.stop, 25); near(p.target, 50);
	assert.equal(typeof fromPrices(1.1, 1.09, 1.08, 0.0001), 'string');
	assert.equal((fromPrices(1.1, 1.11, null, 0.0001) as any).long, false);
	assert.equal(new Set(INSTRUMENTS.map((x) => x.id)).size, INSTRUMENTS.length);
});

test('шанс серии: точные случаи и сверка с перебором', async () => {
	const { streakChance, simulate } = await import('../src/lib/sim.ts');
	assert.ok(Math.abs(streakChance(1, 0.5, 3) - 0.875) < 1e-12);
	assert.ok(Math.abs(streakChance(2, 0.5, 3) - 3 / 8) < 1e-12);
	assert.equal(streakChance(5, 0.5, 4), 0);
	const rnd = mulberry32(5);
	let hit = 0;
	for (let i = 0; i < 20000; i++) { let s = 0; for (let t = 0; t < 200; t++) { if (rnd() < 0.4) s = 0; else if (++s === 11) { hit++; break; } } }
	assert.ok(Math.abs(hit / 20000 - streakChance(11, 0.4, 200)) < 0.012);
	const p = { winrate: 0.4, rr: 1.6, risk: 0.01, trades: 100, traders: 50 };
	assert.ok(Math.abs(simulate({ ...p, cost: 0.05 }).stats.expectancyR + 0.01) < 1e-9);
	assert.ok(simulate({ ...p, cost: 0.05 }).stats.median < simulate(p).stats.median);
});

test('раунд сначала берёт прошлые ошибки', () => {
	const miss = new Set(['mind-fomo', 'news-swap', 'prop-funded', 'stop-gap', 'stop-range']);
	for (let s = 0; s < 50; s++) {
		const ids = makeRound(mulberry32(s), miss, miss).map((t) => t.id);
		for (const id of miss) assert.ok(ids.includes(id), id);
	}
});

test('сделки из игры: все партии, без двойного счёта и мусора', async () => {
	const { gameResults } = await import('../src/lib/game-trades.ts');
	const store = (o: Record<string, unknown>) => ({ getItem: (k: string) => (k in o ? (typeof o[k] === 'string' ? (o[k] as string) : JSON.stringify(o[k])) : null) });
	const save = { v: 2, trades: [{ r: 1.804 }, { r: -1 }] };
	assert.deepEqual(gameResults(store({})), []);
	assert.deepEqual(gameResults(store({ 'pfx-survive': save })), [1.8, -1]);
	assert.deepEqual(gameResults(store({ 'pfx-survive': save, 'pfx-survive-log': [{ r: [2, -1] }, { r: [1.8, -1] }] })), [2, -1, 1.8, -1]);
	assert.deepEqual(gameResults(store({ 'pfx-survive': save, 'pfx-survive-log': [{ r: [2, 'x', null] }, null] })), [2, 1.8, -1]);
	assert.deepEqual(gameResults(store({ 'pfx-survive': '{bad', 'pfx-survive-log': { a: 1 } })), []);
});
