import test from 'node:test';
import assert from 'node:assert/strict';
import { dip, GOOD_AFTER_STOP, hundred, LIMITS, many, reach, series, tune, TRADES, type System } from '../src/lib/habits.ts';

const sys: System = { winrate: 0.43, rr: 1.5, risk: 0.01, cost: 0.05 };

test('винрейт плана совпадает с заданным', () => {
	for (const [winrate, rr] of [[0.43, 1.5], [0.3, 1], [0.65, 1], [0.65, 4], [0.3, 4]]) {
		const { pull, good } = tune(winrate, rr);
		const p = good * reach(0.5 + pull, 4, rr * 4) + (1 - good) * reach(0.5 - pull, 4, rr * 4);
		assert.ok(Math.abs(p - winrate) < 1e-9, `${winrate} ${rr}`);
		let wins = 0;
		for (let s = 0; s < 300; s++) wins += series({ ...sys, winrate, rr }, {}, s).steps.filter((x) => x.plan > 0).length;
		assert.ok(Math.abs(wins / 300 / TRADES - winrate) < 0.012, `${winrate} ${rr}: ${wins / 300 / TRADES}`);
	}
});

test('две из трёх выбитых стопом идей неверные, поэтому сдвиг стопа в среднем убыточен', () => {
	for (const [winrate, rr] of [[0.43, 1.5], [0.5, 1.25], [0.36, 2]]) {
		const { pull, good } = tune(winrate, rr);
		const right = (good * (1 - reach(0.5 + pull, 4, rr * 4))) / (1 - winrate);
		assert.ok(Math.abs(right - GOOD_AFTER_STOP) < 0.02, String(right));
		let d = 0;
		for (let i = 0; i < 400; i++) for (const x of series({ ...sys, winrate, rr }, { stop: 2 }, i).steps) d += x.got - x.plan;
		assert.ok(d < 0, `${winrate} ${rr} ${d}`);
	}
});

test('без привычек двойники неразличимы', () => {
	const s = series(sys, {}, 7);
	assert.deepEqual(s.plan, s.got);
	assert.equal(many(sys, {}, {}, LIMITS, 50).luck, 0);
});

test('рынок у двойников один: сдвиг стопа меняет только убыточные сделки, ранний выход только прибыльные и спасённые', () => {
	for (let i = 0; i < 40; i++) {
		for (const x of series(sys, { stop: 2 }, i).steps) {
			assert.equal(x.moved, x.plan < 0);
			assert.ok(x.plan > 0 ? x.got === x.plan : x.got === -2 || x.got === 1.5);
		}
		for (const x of series(sys, { early: 0.5 }, i).steps) assert.ok(x.plan > 0 ? x.got === 0.5 : x.got === -1 || x.got === 0.5);
	}
});

test('объём растёт после убытков и не больше трёх раз', () => {
	let k = 0;
	for (const x of series(sys, { lot: 2 }, 3).steps) {
		assert.equal(x.size, 2 ** Math.min(k, 3));
		k = x.got > 0 ? 0 : k + 1;
	}
});

test('отыгрыш: только после убытка и до первой прибыли', () => {
	for (const x of series(sys, { revenge: 2 }, 5).steps) {
		if (x.got > 0) assert.equal(x.extra.length, 0);
		else assert.ok(x.extra.length === 2 ? x.extra[0].r < 0 : x.extra.length === 1 && x.extra[0].r > 0);
	}
});

test('после стопа-монетки сдвиг стопа в среднем ничего не стоит', () => {
	let d = 0, n = 0;
	for (let i = 0; i < 1500; i++) for (const x of series({ ...sys, coin: true }, { stop: 2 }, i).steps) if (x.moved) { d += x.got - x.plan; n++; }
	assert.ok(Math.abs(d / n) < 0.03, String(d / n));
});

test('счёт не уходит ниже нуля', () => {
	const s = series({ ...sys, risk: 0.05 }, { stop: 3, lot: 3, revenge: 3 }, 1);
	assert.ok(s.got.every((x) => x >= 0));
	assert.equal(dip([1, 2, 1, 3]), 0.5);
});

test('срываться реже: в никогда двойник торгует по плану, в половине мест срывов вдвое меньше и это те же места', () => {
	const h = { stop: 2, lot: 2, early: 0.5, revenge: 2 };
	assert.deepEqual(series(sys, h, 4, { slip: 0 }).got, series(sys, h, 4).plan);
	let half = 0, full = 0;
	for (let i = 0; i < 100; i++) {
		const a = series(sys, { stop: 2 }, i).steps, b = series(sys, { stop: 2 }, i, { slip: 0.5 }).steps;
		b.forEach((x, t) => { if (x.moved) { half++; assert.ok(a[t].moved && a[t].got === x.got); } });
		full += a.filter((x) => x.moved).length;
	}
	assert.ok(Math.abs(half / full - 0.5) < 0.03);
});

test('правило: после двух убытков день закрыт, утром обычный лот', () => {
	for (let i = 0; i < 30; i++) {
		const st = series(sys, { lot: 2, revenge: 3 }, i, { guard: true, perDay: 3 }).steps;
		for (let d = 0; d < 99; d += 3) {
			const day = st.slice(d, d + 3);
			const lost = day.reduce((n, x) => n + (x.skipped ? 0 : +(x.got < 0) + x.extra.filter((e) => e.r < 0).length), 0);
			assert.ok(lost <= 2 && day[0].size === 1 && !day[0].skipped);
			assert.ok(!day.some((x) => x.skipped) || lost === 2);
		}
	}
});

test('челлендж: первое событие решает, дневной лимит считается от утра', () => {
	const lose = { winrate: 0, rr: 1.5, risk: 0.01, cost: 0 };
	// Тянем только вниз: минус 1% за сделку
	const run = (l: object, perDay = 3) => series(lose, {}, 1, { perDay }, { ...LIMITS, ...l }).planEnd;
	const flat = series(lose, {}, 1).steps.every((x) => x.plan === -1);
	assert.ok(flat);
	{
		assert.deepEqual(run({}), { fate: 'total', at: 10 });
		assert.equal(run({ daily: 0.02 }).fate, 'daily');
	}
	const m = many(sys, { lot: 2 }, {}, LIMITS, 200);
	for (const f of [m.planFates, m.gotFates]) assert.equal(Object.values(f).reduce((a, b) => a + b), 200);
	assert.ok(m.gotFates.daily + m.gotFates.total > m.planFates.daily + m.planFates.total);
	assert.deepEqual(hundred([1, 1, 1]), [34, 33, 33]);
});
