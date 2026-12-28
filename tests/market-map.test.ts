import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CASES, CHAINS, EVENTS, FROM, PHASES, PULLS, SOURCES, STEP, TO } from '../src/data/market-map.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/market-cases.json', import.meta.url), 'utf8'));
const outcomes = EVENTS.flatMap((e) => e.outcomes);
const reactions = [...outcomes.flatMap((o) => Object.values(o.assets ?? {})), ...Object.values(PHASES).flatMap((p) => Object.values(p))];
const keys = EVENTS.flatMap((e) => e.outcomes.filter((o) => o.assets).map((o) => `${e.id}-${o.id}`)).sort();

test('карта рынка: источники и случаи на месте, лишних нет', () => {
	const used = new Set(reactions.flatMap((r) => r.src));
	assert.deepEqual([...used].sort(), Object.keys(SOURCES).sort());
	assert.deepEqual(outcomes.flatMap((o) => o.cases).sort(), Object.keys(CASES).sort());
	assert.deepEqual(Object.keys(data).sort(), Object.keys(CASES).sort());
	for (const e of EVENTS) for (const id of ['up', 'down']) assert.ok(e.outcomes.find((o) => o.id === id)?.assets, `${e.id}-${id}`);
});

test('карта рынка: противоположные исходы смотрят в разные стороны', () => {
	for (const e of EVENTS) {
		const [a, b] = ['up', 'down'].map((id) => e.outcomes.find((o) => o.id === id)!.assets!);
		for (const k of ['usd', 'gold', 'index'] as const) assert.equal(a[k].dir + b[k].dir, 0, `${e.id} ${k}`);
	}
});

test('карта рынка: ряд полный и в минуту новости равен нулю', () => {
	for (const [id, c] of Object.entries<Record<string, number[]>>(data)) for (const [k, v] of Object.entries(c)) {
		assert.equal(v.length, (TO - FROM) / STEP + 1, `${id} ${k}`);
		assert.equal(v[-FROM / STEP], 0, `${id} ${k}`);
	}
});

test('карта рынка: каждая оговорка заполнена', () => {
	for (const r of reactions) assert.ok(r.why.length > 20 && r.but.length > 20);
});

test('карта рынка: у каждой новости есть цепочка и силы, фазы зеркальны', () => {
	assert.deepEqual(Object.keys(CHAINS).sort(), keys);
	assert.deepEqual(Object.keys(PULLS).sort(), keys);
	for (const c of Object.values(CHAINS)) assert.equal(c.length, 3);
	for (const e of ['cpi', 'nfp']) for (const p of ['grow', 'slump'] as const) assert.equal(PHASES[`${e}-up`][p].dir + PHASES[`${e}-down`][p].dir, 0);
});
