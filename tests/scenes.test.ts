import test from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, lotsFor, order } from '../src/lib/scenes.ts';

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
