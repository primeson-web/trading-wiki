import test from 'node:test';
import assert from 'node:assert/strict';
import { dip, GOOD_AFTER_STOP, many, reach, series, tune, TRADES, type System } from '../src/lib/habits.ts';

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
	assert.equal(many(sys, {}, 50).luck, 0);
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
