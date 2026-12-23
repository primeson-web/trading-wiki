import test from 'node:test';
import assert from 'node:assert/strict';
import { fixLook, inkOn, light, NEON, samePaint, THEMES } from '../src/lib/look.ts';
test('темы целые, свечи и сетка видны на фоне', () => {
	for (const { id, look } of THEMES) {
		assert.deepEqual(fixLook(JSON.parse(JSON.stringify(look))), look, id);
		for (const k of ['Up', 'Down'] as const) {
			assert.ok(Math.abs(light(look[`wick${k}`]) - light(look.bg)) > 0.12, `${id}: тень`);
			assert.ok(look[k === 'Up' ? 'up' : 'down'] !== look.bg || look.edges, `${id}: пустое тело без границы`);
		}
		assert.notEqual(look.grid, look.bg);
	}
});
test('битая запись не ломает график', () => {
	assert.deepEqual(fixLook(null), NEON); assert.deepEqual(fixLook('x'), NEON);
	const l = fixLook({ bg: 'url(evil)', up: '#ABCDEF', body: 9, turn: 400, tilt: NaN });
	assert.deepEqual([l.bg, l.up, l.body, l.turn, l.tilt], [NEON.bg, '#abcdef', 0.95, 45, 5]);
	assert.ok(!samePaint(l, NEON)); assert.equal(inkOn('#ffffff'), '#05070b');
});
