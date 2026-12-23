import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, moveHandle, restore, shape, shift, simplify, TimeAxis, TOOLS, type Drawing, type View } from '../src/lib/draw.ts';
import { keyOf, type Bar, type Tf } from '../src/lib/replay.ts';

// Две недели по 5 минут без выходных, понедельник 4 января 2021
const MON = Date.UTC(2021, 0, 4) / 300000;
const m5: Bar[] = [];
for (let w = 0; w < 2; w++) for (let i = 0; i < 1440; i++) { const v = 1.2 + Math.sin(m5.length / 90) / 100; m5.push({ t: MON + w * 2016 + i, o: v, h: v + 0.001, l: v - 0.001, c: v }); }
const group = (tf: Tf, n = m5.length) => { const out: Bar[] = []; let k = NaN; for (const b of m5.slice(0, n)) { const q = keyOf(tf, b.t); if (q !== k) { out.push({ ...b }); k = q; } } return out; };
const view = (axis: TimeAxis): View => ({ w: 390, h: 400, axis, at: (s, v) => [(s - axis.bars.length + 60) * 6, 400 - (v - 1.18) * 10000], price: (v) => v.toFixed(5), pips: (d) => `${(d * 10000).toFixed(1)} п.`, when: () => '' });
const make = (kind: Drawing['kind'], p: Drawing['p'], d?: number): Drawing => ({ id: 1, kind, p, d, color: '#ffffff', w: 2, dash: 0 });

test('время и номер свечи обратимы на всех таймфреймах, и в будущем тоже', () => {
	for (const tf of ['M5', 'M15', 'M30', 'H1', 'H4', 'D'] as Tf[]) {
		const a = new TimeAxis(group(tf), tf), L = a.bars.length - 1;
		for (const s of [0, 1, L - 1, L, L + 1, L + 7, L + 40]) assert.equal(a.slot(a.time(s)), s, `${tf} ${s}`);
		for (const s of [1.4, L + 3.3]) assert.ok(Math.abs(a.slot(a.time(s, true), true) - s) < 1e-6, `${tf} ${s}`);
	}
});
test('точка из будущего попадает в ту же свечу, когда время доходит, даже через выходные', () => {
	const early = new TimeAxis(group('H1', 1300), 'H1'), t = early.time(early.bars.length - 1 + 30);
	const late = new TimeAxis(group('H1'), 'H1');
	assert.equal(late.slot(t), early.bars.length - 1 + 30);
});
test('точка с 5 минут стоит в своей свече на старших таймфреймах', () => {
	const t = m5[1000].t;
	for (const tf of ['H1', 'H4', 'D'] as Tf[]) { const a = new TimeAxis(group(tf), tf); assert.equal(keyOf(tf, a.bars[a.slot(t)].t), keyOf(tf, t)); }
});
test('все фигуры строятся, и касание по линии их находит', () => {
	const axis = new TimeAxis(group('H1'), 'H1'), V = view(axis), L = axis.bars.length, P = (s: number, v: number) => ({ t: axis.time(L - s), v });
	for (const t of TOOLS) {
		const o = make(t.id, [P(40, 1.19), P(20, 1.2), P(15, 1.195)].slice(0, t.id === 'channel' || t.id === 'long' || t.id === 'short' ? 2 : t.n || 3), t.id === 'channel' ? 0.004 : t.id === 'long' ? 1.185 : t.id === 'short' ? 1.21 : undefined);
		if (t.id === 'short') o.p[1].v = 1.18;
		const s = shape(o, V), pts = s.prims.flatMap((m) => (m.k === 'text' ? [[m.x, m.y]] : m.pts)).flat();
		assert.ok(pts.every(Number.isFinite), t.id);
		const l = s.prims.find((m) => m.k === 'line');
		if (l?.k === 'line') assert.ok(distance(s, [(l.pts[0][0] + l.pts[1][0]) / 2, (l.pts[0][1] + l.pts[1][1]) / 2], 10) < 1, t.id);
		assert.ok(distance(s, [-9000, 9000], 10) > 100, t.id);
	}
});
test('уровни Фибоначчи: 0 у второй точки, 1 у первой', () => {
	const axis = new TimeAxis(group('H1'), 'H1'), s = shape(make('fib', [{ t: axis.time(200), v: 1.2 }, { t: axis.time(220), v: 1.21 }]), view(axis));
	const say = s.prims.flatMap((m) => (m.k === 'text' ? [m.s] : []));
	assert.deepEqual([say[0], say[3], say[4], say[6]], ['0  1.21000', '0,5  1.20500', '0,618  1.20382', '1  1.20000']);
});
test('у позиции стоп и цель не переходят через вход', () => {
	const axis = new TimeAxis(group('H1'), 'H1'), o = make('long', [{ t: axis.time(200), v: 1.2 }, { t: axis.time(220), v: 1.21 }], 1.195);
	const at = (v: number) => ({ t: o.p[0].t, v });
	assert.ok(moveHandle(o, 2, at(1.22), axis, 0.0005).d! < 1.2);
	assert.ok(moveHandle(o, 1, at(1.1), axis, 0.0005).p[1].v > 1.2);
	const e = moveHandle(o, 0, at(1.5), axis, 0.0005); assert.ok(e.p[0].v < 1.21 && e.p[0].v > 1.195);
	assert.equal(o.p[0].v, 1.2);
});
test('сдвиг только по цене не трогает время', () => {
	const axis = new TimeAxis(group('H4'), 'H4'), o = make('trend', [{ t: m5[1003].t, v: 1.2 }, { t: m5[2001].t, v: 1.21 }]);
	assert.deepEqual(shift(o, 0, 0.01, axis).p.map((x) => x.t), o.p.map((x) => x.t));
	assert.equal(axis.slot(shift(o, 3, 0, axis).p[0].t), axis.slot(o.p[0].t) + 3);
});
test('кисть упрощается, старые и битые записи переживают загрузку', () => {
	assert.deepEqual(simplify([[0, 0], [1, 0.1], [2, 0], [3, 9], [4, 0]], 1), [0, 2, 3, 4]);
	const r = restore([{ a: { t: 5, v: 1 } }, { a: { t: 9, v: 1 }, b: { t: 5, v: 2 } }, { kind: 'rect', p: [{ t: 1, v: 1 }] }, null, { kind: 'зло', p: [] }, { kind: 'long', p: [{ t: 1, v: 1 }, { t: 2, v: 2 }] }, { ...make('text', [{ t: 1, v: 1 }]), color: 'url(x)', w: 99 }]);
	assert.deepEqual(r.map((x) => x.kind), ['hline', 'ray', 'text']);
	assert.equal(r[1].p[0].t, 5); assert.equal(r[2].w, 4); assert.equal(r[2].color, '#dfe7f2');
	assert.deepEqual(restore('мусор'), []);
});
