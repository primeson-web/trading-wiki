import test from 'node:test';
import assert from 'node:assert/strict';
import { backup, candles, cleanName, keep, restore, reviewed, LEVELS, mrz, passport, saved, steps, type Article } from '../src/lib/passport.ts';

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
	assert.deepEqual(p.by, { read: 15, quiz: 15, again: 0, trainer: 30, game: 24, tools: 0, daily: 0 });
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
test('с третьего уровня одного чтения мало: держат штампы', () => {
	const list = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap((k) => Array.from({ length: 10 }, (_, i) => art(`${k}/x${i}`))), S = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id }));
	const go = (o: Record<string, unknown>) => passport(store({ 'pfx-quiz': Object.fromEntries(list.map((a) => [a.id, [2, 2]])), ...o }), list, S, D);
	const p = go({});
	assert.equal(p.points, 900); assert.equal(p.level.name, 'Практикант'); assert.equal(p.part, 1);
	assert.deepEqual(p.needs.map((n) => n.ok), [true, true, false]);
	assert.equal(go({ 'pfx-trainer': { best: 8 } }).level.name, 'Знаток');
	assert.equal(go({ 'pfx-trainer': { best: 8 }, 'pfx-survive-log': [game(10, 10)] }).level.name, 'Аналитик');
	const top = go({ 'pfx-trainer': { best: 8 }, 'pfx-survive-log': [game(30, 30)] });
	assert.equal(top.level, LEVELS.at(-1)); assert.equal(top.next, null); assert.deepEqual(top.needs, []);
});
const plan = { route: ['wiki/risk/c'], topics: { 'stop-1': { name: 'Стоп', id: 'wiki/risk/d' } } };
const steps0 = (o: Record<string, unknown>, day = D) => steps(store(o), passport(store(o), arts, secs, day), arts, plan, day);
test('план: сначала маршрут, потом слабая тема и практика, без повторов', () => {
	assert.equal(steps0({})[0].href, '/wiki/risk/c/'); assert.equal(steps0({})[0].gain, 15);
	const list = steps0({ 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/risk/c': [1, 2] }, 'pfx-trainer': { best: 4, miss: ['stop-1', 'нет такой'] } });
	assert.deepEqual(list.map((x) => [x.href, x.gain]), [['/wiki/risk/c/#quiz', 5], ['/wiki/risk/d/', 5], ['/wiki/why/b/', 15], ['/tools/trainer/', 30]]);
});
test('план: очков хватает, первым идёт недостающий штамп', () => {
	const o = { 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/risk/c': [2, 2], 'wiki/risk/d': [1, 2] }, 'pfx-survive-log': [game(30, 25), game(30, 25), game(30, 25), game(30, 25)] };
	const p = of(o); assert.equal(p.level.name, 'Ученик'); assert.equal(steps0(o)[0].href, '/wiki/why/b/');
});
test('повторение: засчитывается после двух недель и даёт штамп', () => {
	assert.deepEqual(reviewed(undefined, D), { d: D, n: 0 });
	assert.deepEqual(reviewed({ d: '2026-12-15', n: 1 }, D), { d: D, n: 1 });
	assert.deepEqual(reviewed({ d: '2026-12-14', n: 1 }, D), { d: D, n: 2 });
	const o = { 'pfx-quiz': { 'wiki/risk/c': [2, 2] }, 'pfx-review': { 'wiki/risk/c': { d: '2026-12-01', n: 5 } } };
	assert.ok(steps0(o).some((x) => x.note === 'Пора повторить: прошло 27 дн.')); assert.ok(st(of(o), 'memory').date); assert.equal(of(o).by.again, 15);
	assert.ok(!steps0(o, '2026-12-10').some((x) => /повторить/.test(x.note)));
});
test('инструменты считаются, только если они есть на сайте', () => {
	const s = store({ 'pfx-tools': { 'market-map': ['a', 'b', 'b', 'c', 'd', 'e', 'f'], чужой: ['x'] } });
	assert.equal(passport(s, arts, secs, D).by.tools, 0);
	const p = passport(s, arts, secs, D, ['market-map', 'drawdown']);
	assert.equal(p.by.tools, 25); assert.equal(st(p, 'market-map').date, D); assert.equal(st(p, 'mistake-cost'), undefined);
});
test('график: свеча на день, когда очков прибавилось', () => {
	assert.deepEqual(candles({ '2026-12-03': 40, '2026-12-01': 10, '2026-12-02': 10 }), [{ d: '2026-12-01', from: 0, to: 10 }, { d: '2026-12-03', from: 10, to: 40 }]);
});
test('копия: берётся лучшее из двух, чужой файл отклоняется', () => {
	const g = { ...game(10, 9), pair: 'EURUSD' }, a = { 'pfx-quiz': { 'wiki/why/a': [1, 2] }, 'pfx-survive-log': [g], 'pfx-passport': { name: '', since: '2026-12-20', stamps: {} } };
	const b = { 'pfx-quiz': { 'wiki/why/a': [2, 2], 'wiki/why/b': [2, 2] }, 'pfx-survive-log': [g, { ...g, final: 1 }], 'pfx-trainer': { best: 9, rounds: 2, miss: [] }, 'pfx-passport': { name: 'Аня', since: '2026-12-01', stamps: { why: '2026-12-05' } } };
	const out = restore(store(a), backup(store(b)))!, p = of(out);
	assert.equal(p.counts.games, 2); assert.equal(p.counts.best, 9); assert.equal(st(p, 'why').date, '2026-12-05');
	assert.deepEqual([saved(store(out)).name, saved(store(out)).since], ['Аня', '2026-12-01']);
	for (const x of ['', '[]', '{"data":{}}', 'null']) assert.equal(restore(store(a), x), null);
	assert.equal(of(restore(store({}), '{"passport":1,"data":{"pfx-quiz":[1],"pfx-survive-log":[{"r":"x"}],"pfx-passport":7}}')!).points, 0);
});
test('машиночитаемые строки: ровная ширина, латиница, без мусора', () => {
	const p = of({ 'pfx-trainer': { best: 10 } });
	assert.deepEqual(mrz('Щукин Їжак-Ёж!', p, D), ['P<PFXSHCHUKIN<IZHAK<EZH<<<<<<<', 'L2<0050<A000<S000<261228<<<<<<']);
	for (const n of ['', '😀', 'x'.repeat(24), 'José']) for (const line of mrz(n, p, D)) assert.match(line, /^[A-Z0-9<]{30}$/);
	assert.equal(cleanName('  a\n\u202eb'.padEnd(60, 'z')).length, 24);
	assert.equal(saved(store({ 'pfx-passport': { name: 5, since: 'вчера', stamps: { why: '1', risk: D } } })).stamps.risk, D);
});
test('вопрос дня: считаются ответы в свой день, штамп за семь верных, копия берёт лучшее', () => {
	const day = (i: number) => `2026-12-${10 + i}`, all = (n: number, ok: 0 | 1, live: 0 | 1) => Object.fromEntries(Array.from({ length: n }, (_, i) => [day(i), [0, ok, live]]));
	const go = (d: unknown) => passport(store({ 'pfx-daily': d }), arts, secs, D, ['daily-question']);
	assert.equal(go(all(7, 1, 1)).by.daily, 14); assert.equal(st(go(all(7, 1, 1)), 'daily-question').date, D);
	assert.equal(st(go(all(6, 1, 1)), 'daily-question').date, null);
	assert.equal(go(all(7, 0, 1)).by.daily, 7); assert.equal(go(all(7, 1, 0)).points, 0);
	assert.ok(!of({ 'pfx-daily': all(7, 1, 1) }).stamps.some((s) => s.id === 'daily-question'));
	const out = restore(store({ 'pfx-daily': { [day(1)]: [1, 0, 0] } }), backup(store({ 'pfx-daily': { [day(1)]: [0, 1, 1], [day(2)]: [2, 0, 1] } })))!;
	assert.deepEqual(out['pfx-daily'], { [day(1)]: [0, 1, 1], [day(2)]: [2, 0, 1] });
});
