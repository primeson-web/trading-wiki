import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, keep, LEVELS, mrz, passport, saved, steps, type Article } from '../src/lib/passport.ts';

const D = '2026-12-28';
const store = (o: Record<string, unknown>) => ({ getItem: (k: string) => (k in o ? (typeof o[k] === 'string' ? (o[k] as string) : JSON.stringify(o[k])) : null) });
const art = (id: string, quiz = 2): Article => ({ id: `wiki/${id}`, title: id, section: id.split('/')[0], quiz });
const arts = [art('why/a'), art('why/b'), art('risk/c'), art('risk/d'), art('risk/e', 0)];
const secs = [{ id: 'why', name: 'Почему так' }, { id: 'risk', name: 'Риск' }];
const of = (o: Record<string, unknown>, list = arts) => passport(store(o), list, secs, D);
const st = (p: ReturnType<typeof of>, id: string) => p.stamps.find((s) => s.id === id)!;
const game = (n: number, clean: number, final = 9000, more = {}) => ({ d: '2026-12-20', mode: 'own', final, clean, r: Array(n).fill(-0.1), ...more });

test('пустой и испорченный браузер: первый уровень, ноль очков', () => {
	for (const o of [{}, { 'pfx-quiz': '{', 'pfx-read': '[]', 'pfx-trainer': '5', 'pfx-survive-log': '{"a":1}', 'pfx-passport': 'null' }, { 'pfx-survive-log': [null, 1, { r: 3 }], 'pfx-quiz': { 'wiki/why/a': [1, 0], 'wiki/why/b': 'x' }, 'pfx-trainer': { best: 'много' } }]) {
		const p = of(o);
		assert.equal(p.points, 0); assert.equal(p.level.n, 1); assert.ok(p.stamps.every((s) => !s.date));
	}
});
test('очки складываются, пройденная викторина засчитывает чтение один раз', () => {
	const p = of({ 'pfx-read': { 'wiki/why/a': D, 'wiki/risk/e': D, start: D }, 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/why/b': [1, 2] }, 'pfx-trainer': { best: 6, rounds: 2 }, 'pfx-survive-log': [game(30, 20), game(10, 4)] });
	assert.deepEqual(p.by, { read: 15, quiz: 15, trainer: 30, game: 24 });
	assert.equal(p.level.name, 'Ученик');
	assert.ok(Math.abs(p.part - 44 / 110) < 1e-9);
});
test('прибыль в игре очков не даёт, а очки за игру ограничены', () => {
	assert.equal(of({ 'pfx-survive-log': [game(30, 0, 90000)] }).points, 0);
	assert.equal(of({ 'pfx-survive-log': Array(40).fill(game(30, 30)) }).by.game, 300);
	assert.equal(of({ 'pfx-survive-log': [game(3, 999)] }).by.game, 3);
});
test('штамп раздела: все викторины без ошибок, без викторины хватает чтения', () => {
	const q = { 'wiki/why/a': [2, 2], 'wiki/why/b': [2, 2], 'wiki/risk/c': [2, 2], 'wiki/risk/d': [1, 2] };
	const p = of({ 'pfx-quiz': q, 'pfx-read': { 'wiki/risk/e': D } });
	assert.equal(st(p, 'why').date, D);
	assert.equal(st(p, 'risk').date, null); assert.equal(st(p, 'risk').have, 2);
});
test('новая статья не отбирает ни штамп, ни уровень', () => {
	const o = { 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/why/b': [2, 2] } }, was = of(o), s = keep(saved(store(o)), was, D);
	const now = of({ ...o, 'pfx-passport': s }, [...arts, art('why/new')]);
	assert.equal(st(now, 'why').date, D); assert.equal(st(now, 'why').fresh, 1);
	assert.equal(now.level.n, was.level.n);
	assert.equal(st(of(o, [...arts, art('why/new')]), 'why').date, null);
});
test('штампы игры: выжить нужно всю партию, а чистая партия не зависит от прибыли', () => {
	assert.equal(st(of({ 'pfx-survive-log': [game(30, 1)] }), 'survive').date, '2026-12-20');
	for (const g of [game(29, 1), game(30, 1, 5000), game(30, 1, 9000, { mode: 'prop' }), game(10, 10, 9000, { daily: true })]) assert.equal(st(of({ 'pfx-survive-log': [g] }), 'survive').date, null);
	assert.equal(st(of({ 'pfx-survive-log': [game(10, 9, 6000)] }), 'neat').date, '2026-12-20');
	assert.equal(st(of({ 'pfx-survive-log': [game(9, 9)] }), 'neat').date, null);
	assert.equal(st(of({ 'pfx-survive-log': [game(30, 26)] }), 'neat').date, null);
});
test('последний уровень достижим и дальше порога нет', () => {
	const many = Array.from({ length: 60 }, (_, i) => art(`risk/x${i}`)), p = of({ 'pfx-quiz': Object.fromEntries(many.map((a) => [a.id, [2, 2]])) }, many);
	assert.equal(p.points, 900); assert.equal(p.level, LEVELS.at(-1)); assert.equal(p.next, null); assert.equal(p.part, 1);
});
test('следующие шаги: сначала маршрут, потом ближайший штамп и практика', () => {
	const o = { 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/risk/c': [1, 2] } }, s = store(o), list = steps(s, of(o), arts, ['wiki/risk/c']);
	assert.deepEqual(list.map((x) => x.href), ['/wiki/risk/c/#quiz', '/wiki/why/b/', '/tools/trainer/']);
	assert.equal(steps(store({}), of({}), arts, ['wiki/risk/c'])[0].href, '/wiki/risk/c/');
});
test('машиночитаемые строки: ровная ширина, латиница, без мусора', () => {
	const p = of({ 'pfx-trainer': { best: 10 } });
	assert.deepEqual(mrz('Щукин Їжак-Ёж!', p, D), ['P<PFXSHCHUKIN<IZHAK<EZH<<<<<<<', 'L2<0050<A000<S000<261228<<<<<<']);
	for (const n of ['', '😀', 'x'.repeat(24), 'José']) for (const line of mrz(n, p, D)) assert.match(line, /^[A-Z0-9<]{30}$/);
	assert.equal(cleanName('  a\n\u202eb'.padEnd(60, 'z')).length, 24);
	assert.equal(saved(store({ 'pfx-passport': { name: 5, since: 'вчера', stamps: { why: '1', risk: D } } })).stamps.risk, D);
});
