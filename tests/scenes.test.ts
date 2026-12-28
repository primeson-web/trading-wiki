import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, lotsFor, market, order, streakChance, trail } from '../src/lib/scenes.ts';

test('яма: числа из статьи про просадку', () => {
	assert.deepEqual(SCENES.pit.presets.map((p) => p.b), ['+11.1%', '+25%', '+42.9%', '+100%']);
});
test('объём: пример из статьи и риск не выше плана', () => {
	assert.equal(lotsFor(25, 1), 0.4);
	for (let stop = 10; stop <= 80; stop++) for (const risk of [0.5, 0.75, 1, 1.5, 2]) {
		const loss = lotsFor(stop, risk) * stop * 10;
		assert.ok(loss <= risk * 100 + 1e-6 && loss > risk * 100 - stop * 0.1 - 1e-6, `${stop} ${risk} ${loss}`);
	}
});
test('серия: порядок не меняет итог, ноль на безубыточном винрейте', () => {
	const end = (v: Record<string, number>, seed: number) => (SCENES.series.calc(v, seed).stage.path as number[]).at(-1);
	for (let s = 0; s < 20; s++) { assert.equal(order(8, s).filter(Boolean).length, 8); assert.equal(end({ w: 40, rr: 2 }, s), 4); }
	assert.equal(end({ w: 50, rr: 1 }, 3), 0);
	assert.equal(end({ w: 40, rr: 1.5 }, 3), 0);
	assert.notDeepEqual(order(8, 0), order(8, 1));
});
test('маржа: пример из статьи, минус не растёт после стоп-аута', () => {
	const at = (loss: number, m = 500) => SCENES.margin.calc({ loss, m }, 0);
	assert.equal(at(0).big[0][1], '200%');
	assert.equal(at(500).big[1][1], 'Маржин-колл');
	assert.equal(at(740).big[1][1], 'Маржин-колл');
	assert.equal(at(750).big[1][1], 'Стоп-аут');
	assert.equal(at(950).labels.eq[0], '$250');
	assert.equal(at(950).big[0][1], '50%');
});
test('новые сцены: числа из статей', () => {
	const at = (k: string, v: Record<string, number>) => SCENES[k].calc(v, 0);
	assert.deepEqual([20, 10].map((d) => trail(market(0), d).end), [30, -4]);
	assert.deepEqual([30, 40, 50, 60].map((w) => Math.round(streakChance(w / 100, 8) * 100)), [86, 49, 17, 4]);
	assert.deepEqual([40, 50, 60].map((w) => Math.round(streakChance(w / 100, 5) * 100)), [98, 81, 46]);
	assert.equal(at('gap', { stop: 25, gap: 50 }).big[1][1], '−2R');
	assert.match(at('lag', { n: 5, go: 1 }).text, /на 60 пипсов, а средняя поднялась на 20/);
	assert.deepEqual(SCENES.fee.presets.map((p) => p.b), ['$200', '$500', '$800', '$2\u00a0000']);
	assert.equal(at('limit', { lim: 10, risk: 0.5 }).big[1][1], '20 убытков');
	assert.equal(at('candle', { c: 20, up: 5, dn: 10 }).big[1][1], '35 пипсов');
});
test('трейлинг не опускает стоп, сцены считаются на всех краях', () => {
	for (let s = 0; s < 30; s++) for (const d of [5, 20, 50]) { const { line, end } = trail(market(s), d); assert.ok(line.every((x, i) => !i || x >= line[i - 1]) && end >= -d); }
	for (const S of Object.values(SCENES)) {
		const start = Object.fromEntries(S.inputs.map((i) => [i.name, i.value])), keys = Object.keys(S.calc(start, 0).stage).sort();
		for (const i of S.inputs) for (const x of [i.min, i.max]) for (const j of S.inputs) for (const y of [j.min, j.max]) for (const seed of [0, 1, 2]) {
			const r = S.calc({ ...start, [i.name]: x, [j.name]: y }, seed);
			assert.deepEqual(Object.keys(r.stage).sort(), keys);
			assert.ok(Object.values(r.stage).flat().every(Number.isFinite), S.title);
			assert.doesNotMatch(JSON.stringify(r), /NaN|undefined|Infinity|\.\./, S.title);
		}
	}
});
