import test from 'node:test';
import assert from 'node:assert/strict';
import { exitOnFill, fillOn, firstFill, gotOf, kindAt, leftOf, takeOn, totalR, type Order, type Position } from '../src/lib/replay.ts';
import { limitPrice, apply } from '../src/lib/survive.ts';

const bar = (o: number, h: number, l: number, c: number) => ({ o, h, l, c });
const pos = (x: Partial<Position> = {}): Position => ({ dir: 1, entry: 100, stop: 98, target: 104, dist: 2, risk: 1, open: 0, ...x });
const order = (x: Partial<Order>): Order => ({ id: 1, dir: 1, kind: 'limit', at: 100, stop: 98, target: 104, risk: 1, ...x });

test('вид ордера зависит от того, с какой стороны цена', () => {
	assert.equal(kindAt(1, 99, 100), 'limit'); assert.equal(kindAt(1, 101, 100), 'stop');
	assert.equal(kindAt(-1, 101, 100), 'limit'); assert.equal(kindAt(-1, 99, 100), 'stop');
});
test('ордер срабатывает только когда цена дошла', () => {
	assert.equal(fillOn(order({}), bar(101, 102, 100.1, 101)), null);
	assert.deepEqual(fillOn(order({}), bar(101, 102, 99.5, 101)), { price: 100, gap: false });
	assert.deepEqual(fillOn(order({ dir: -1, kind: 'stop' }), bar(101, 102, 99.5, 101)), { price: 100, gap: false });
	assert.deepEqual(fillOn(order({ dir: -1, kind: 'limit' }), bar(99, 100, 98, 99)), { price: 100, gap: false });
});
test('разрыв: исполнение по открытию, хуже для стопового и лучше для лимитного', () => {
	assert.deepEqual(fillOn(order({ kind: 'stop' }), bar(100.7, 101, 100, 101)), { price: 100.7, gap: true });
	assert.deepEqual(fillOn(order({}), bar(99.4, 101, 99, 101)), { price: 99.4, gap: true });
});
test('из двух ордеров первым срабатывает ближний к открытию', () => {
	const a = order({ id: 1, at: 99 }), b = order({ id: 2, at: 103, kind: 'stop' });
	assert.equal(firstFill([a, b], bar(100, 104, 98, 101))!.o.id, 1);
	assert.equal(firstFill([a, b], bar(102, 104, 98, 101))!.o.id, 2);
	assert.equal(firstFill([a, b], bar(100, 101, 99.5, 101)), null);
});
test('свеча входа: лимитному цель засчитывается только по закрытию', () => {
	assert.equal(exitOnFill(pos(), 'limit', bar(104.5, 105, 99, 101)), null);
	assert.equal(exitOnFill(pos(), 'limit', bar(101, 105, 99, 104.5))!.kind, 'target');
	assert.equal(exitOnFill(pos(), 'limit', bar(101, 105, 97, 104.5))!.kind, 'stop');
});
test('свеча входа: пробой из-за стопа не считается стопом, если свеча закрылась выше', () => {
	assert.equal(exitOnFill(pos(), 'stop', bar(97.5, 101, 97, 100.5)), null);
	assert.equal(exitOnFill(pos(), 'stop', bar(97.5, 101, 97, 97.8))!.kind, 'stop');
	assert.equal(exitOnFill(pos(), 'stop', bar(99, 101, 97.9, 100.5))!.kind, 'stop');
	assert.equal(exitOnFill(pos(), 'stop', bar(99, 104.2, 98.5, 103))!.kind, 'target');
});
test('частичное закрытие складывается в один результат', () => {
	const p = pos({ parts: [{ share: 0.5, r: 1, price: 102, i: 1, t: 1 }, { share: 0.25, r: 2, price: 104, i: 2, t: 2 }] });
	assert.equal(leftOf(p), 0.25); assert.equal(gotOf(p), 1);
	assert.equal(totalR(p, 98, 0), 0.75);
	assert.equal(totalR(pos(), 98, 0), -1);
});
test('закрытие части на уровне и на разрыве', () => {
	const p = pos({ take: { v: 102, share: 0.5 } });
	assert.equal(takeOn(p, bar(101, 101.9, 100, 101)), null);
	assert.equal(takeOn(p, bar(101, 102.5, 100, 101)), 102);
	assert.equal(takeOn(p, bar(103, 103.5, 102.5, 103)), 103);
	assert.equal(takeOn(pos(), bar(103, 103.5, 102.5, 103)), null);
});
test('лимит проп-фирмы учитывает уже закрытую часть', () => {
	const p = pos({ risk: 5, parts: [{ share: 0.5, r: 1.5, price: 103, i: 1, t: 1 }] });
	assert.ok(Math.abs(apply(10000, 5, totalR(p, limitPrice(p, 10000, 9500, 0.1), 0.1)) - 9500) < 1e-6);
});
