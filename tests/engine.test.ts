import test from 'node:test';
import assert from 'node:assert/strict';
import { COSTS, Engine, openSave, rulesFor, type Event, type Save, type Ticket } from '../src/lib/engine.ts';
import { Feed, type Bar } from '../src/lib/replay.ts';
import type { Rules } from '../src/lib/survive.ts';

// Среда 15 мая 2019, 12:00
const T0 = Date.UTC(2019, 4, 15, 12) / 300000;
/** Пишет минуты в том же виде, что и tools/cfd.py. */
function feed(pair: string, rows: [number, number, number, number, number][], scale = 100000, spread = 10) {
	const out: number[] = [], v = (n: number) => { do { out.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n); }, z = (n: number) => v(n < 0 ? -n * 2 - 1 : n * 2), q = (x: number) => Math.round(x * scale);
	const t0 = Math.round(T0 * 5) + rows[0][0]; let t = t0 - 1, prev = q(rows[0][1]);
	for (const [m, o, h, l, c] of rows) { const a = Math.round(T0 * 5) + m; v(a - t); t = a; z(q(o) - prev); v(q(h) - Math.max(q(o), q(c))); v(Math.min(q(o), q(c)) - q(l)); z(q(c) - q(o)); prev = q(c); }
	return new Feed({ pair, scale, spread, t0, first: q(rows[0][1]), n: rows.length }, new Uint8Array(out).buffer, (): Bar[] => []);
}
const flat = (n: number, p = 1.1): [number, number, number, number, number][] => Array.from({ length: n }, (_, i) => [i, p, p, p, p]);
function setup(rows: [number, number, number, number, number][], rules: Partial<Rules> = {}, costs = {}) {
	const f = feed('EURUSD19', rows), ev: Event[] = [];
	const g: Save = { v: 2, ver: 8, seed: 1, pair: 'EURUSD19', mode: 'free', segment: 0, rules: { start: 10000, floor: 0, ...rules }, costs: { ...COSTS, spread: 0, ...costs }, t: f.time(0), starts: [f.time(0)], spans: [], pairs: ['EURUSD19'], trades: [], book: [], orders: [], draws: {}, size: { k: 'risk', v: 1 }, rr: 2 };
	const e = new Engine(g, new Map([['EURUSD19', f]]), (x) => ev.push(x));
	return { e, g, ev, f, end: f.time(f.n - 1) };
}
const buy = (x: Partial<Ticket> = {}) => ({ pair: 'EURUSD19', dir: 1 as const, stop: 1.098, target: 1.104, size: { k: 'risk' as const, v: 1 }, ...x });
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} вместо ${b}`);

test('запись минут читается обратно', () => { const f = feed('EURUSD19', [[0, 1.1, 1.102, 1.099, 1.101], [7, 1.1005, 1.1006, 1.09, 1.095]]); near(f.bar(1).l, 1.09); near(f.bar(0).h, 1.102); near((f.time(1) - f.time(0)) * 5, 7); });
test('сделка по рынку: стоп −1R, цель +2R', () => {
	const a = setup([...flat(3), [3, 1.1, 1.1, 1.097, 1.0975]]); a.e.market(buy()); a.e.run(a.end); near(a.g.trades[0].r, -1); near(a.e.closed(), 9900); assert.equal(a.g.trades[0].kind, 'stop');
	const b = setup([...flat(3), [3, 1.1, 1.105, 1.1, 1.1045]]); b.e.market(buy()); b.e.run(b.end); near(b.g.trades[0].r, 2); near(b.e.closed(), 10200);
});
test('если минута задела и стоп, и цель, считается стоп', () => { const a = setup([...flat(3), [3, 1.1, 1.105, 1.097, 1.1]]); a.e.market(buy()); a.e.run(a.end); assert.equal(a.g.trades[0].kind, 'stop'); });
test('спред и комиссия уменьшают результат', () => {
	const a = setup([...flat(3), [3, 1.1, 1.105, 1.1, 1.1045]], {}, { spread: 1, comm: 7 }), p = a.e.market(buy())!, lot = a.e.lots(p);
	a.e.run(a.end); near(a.g.trades[0].money!, 100 * (0.004 - 0.0001) / 0.002 - 7 * lot, 1e-4);
});
test('объём: риск, доллары и лоты дают одно и то же', () => {
	const { e } = setup(flat(3)), at = { pair: 'EURUSD19', at: 1.1, stop: 1.098 }, a = e.sizeOf({ ...at, size: { k: 'risk', v: 1 } });
	near(a.lots, 0.5, 1e-9); near(e.sizeOf({ ...at, size: { k: 'usd', v: 100 } }).lots, a.lots); near(e.sizeOf({ ...at, size: { k: 'lots', v: a.lots } }).unit, 100, 1e-6);
});
test('несколько целей: части складываются, безубыток закрывает остаток в ноль', () => {
	const a = setup([...flat(3), [3, 1.1, 1.1021, 1.1, 1.102], [4, 1.102, 1.102, 1.0995, 1.0995]]);
	a.e.market(buy({ target: 1.106, takes: [{ v: 1.102, share: 0.5 }], be: 1.1015 })); a.e.run(a.end); a.e.run(a.end);
	near(a.g.trades[0].r, 0.5); assert.ok(a.ev.some((x) => x.k === 'be')); assert.equal(a.g.trades[0].parts!.length, 1);
});
test('несколько сделок на одном инструменте живут отдельно', () => {
	const a = setup([...flat(3), [3, 1.1, 1.1, 1.0975, 1.098]]); a.e.market(buy()); a.e.market(buy({ dir: -1, stop: 1.103, target: 1.09 })); a.e.run(a.end);
	assert.equal(a.g.trades.length, 1); assert.equal(a.g.book.length, 1); assert.equal(a.g.book[0].dir, -1); assert.ok(a.e.account().equity > a.e.balance());
});
test('отложенный ордер срабатывает и не снимает другие', () => {
	const a = setup([...flat(3), [3, 1.1, 1.1, 1.0985, 1.099]]); a.e.place(buy({ at: 1.099, stop: 1.097 }) as never); a.e.place(buy({ at: 1.102, stop: 1.1 }) as never);
	assert.deepEqual(a.g.orders.map((o) => o.kind), ['limit', 'stop']); a.e.run(a.end); assert.equal(a.g.book.length, 1); near(a.g.book[0].entry, 1.099); assert.equal(a.g.orders.length, 1);
});
test('лимит счёта закрывает сделку ровно на нём', () => {
	const a = setup([...flat(3), [3, 1.1, 1.1, 1.08, 1.08]], { floor: 9500 }); a.e.market(buy({ stop: 1.05, size: { k: 'risk', v: 50 } })); a.e.run(a.end);
	near(a.e.closed(), 9500, 1e-4); assert.equal(a.g.out, 'max'); assert.ok(a.e.over());
});
test('без стопа убыток ограничивает только маржа', () => { const a = setup([...flat(3), [3, 1.1, 1.1, 0.9, 0.9]]); a.e.market(buy({ stop: null, size: { k: 'lots', v: 5 } })); a.e.run(a.end); assert.equal(a.g.trades[0].kind, 'margin'); assert.ok(a.e.closed() > 0); });
test('назад: закрытая сделка снова открыта, цели на месте, поздние пропали', () => {
	const a = setup([...flat(5), [5, 1.1, 1.1021, 1.1, 1.102], [6, 1.102, 1.102, 1.097, 1.0975], [7, 1.0975, 1.0975, 1.0975, 1.0975]]), at = a.f.time(4);
	a.e.run(a.f.time(2)); a.e.market(buy({ takes: [{ v: 1.102, share: 0.5 }] })); const eq = () => a.e.account().equity;
	a.e.run(at); const was = eq(); a.e.run(a.end); a.e.run(a.end); assert.equal(a.g.trades.length, 1); const r = a.g.trades[0].r;
	a.e.rewind(at); assert.equal(a.g.trades.length, 0); assert.equal(a.g.book.length, 1); near(eq(), was); assert.deepEqual(a.g.book[0].takes, [{ v: 1.102, share: 0.5 }]);
	a.e.run(a.end); a.e.run(a.end); near(a.g.trades[0].r, r);
	a.e.rewind(a.f.time(0)); assert.equal(a.g.book.length + a.g.trades.length, 0);
});
test('перемотка без сделок равна поминутной', () => {
	const a = setup(flat(400)), b = setup(flat(400)); a.e.run(a.end); while (b.g.t < b.end - 1e-6) b.e.tick(); near(a.g.t, b.g.t); near(a.g.passed!, b.g.passed!, 1e-3);
});
test('в выходные часы идут, хотя котировок нет', () => {
	for (const held of [false, true]) {
		const a = setup([...flat(3), ...flat(3).map(([m, ...x]) => [m + 2900, ...x] as [number, number, number, number, number])]); if (held) a.e.market(buy());
		a.e.run(a.g.starts[0] + 288); near(a.g.t, a.g.starts[0] + 288); assert.ok(a.e.shut('EURUSD19')); a.e.run(a.end); near(a.g.t, a.end);
	}
});
test('сессия не идёт дальше своего конца', () => { const a = setup(flat(100)); a.g.to = a.f.time(50); a.e.run(a.end); near(a.g.t, a.f.time(50)); assert.equal(a.e.next(), Infinity); });
test('старая партия открывается: деньги, сделки и ордера на месте', () => {
	const f = feed('EURUSD', flat(3000)), t = Math.floor(f.time(1000));
	const old = { v: 2, seed: 5, pair: 'EURUSD', mode: 'own', segment: 0, t, starts: [Math.floor(f.time(0))], spans: [], pairs: ['EURUSD'], trades: [{ dir: 1, risk: 1, r: -1, eq: 9900, t0: t - 20, t1: t - 10, i0: 1, i1: 3, kind: 'stop', entry: 1.1, stop: 1.09, target: 1.2, dist: 0.01, exit: 1.09, pair: 'EURUSD' }], book: [{ pair: 'EURUSD', dir: 1, entry: 1.1, stop: 1.09, target: 1.12, dist: 0.01, risk: 1, open: 190, unit: 99, base: 9900, fee: 0, load: 1, take: { v: 1.11, share: 0.5 } }], orders: [{ id: 1, pair: 'EURUSD', dir: 1, kind: 'limit', at: 1.08, stop: 1.07, target: 1.1, risk: 2 }], draws: {} };
	const g = openSave(old, new Map([['EURUSD', f]]))!, e = new Engine(g, new Map([['EURUSD', f]]), () => {});
	near(e.closed(), 9900); assert.equal(e.used(), 2); assert.equal(g.book[0].takes!.length, 1); assert.deepEqual(g.orders[0].size, { k: 'risk', v: 2 }); near(g.t, t + 0.8); assert.ok(Math.abs(g.book[0].t0 - f.time(954)) < 1.1);
	assert.equal(openSave({ v: 1 }, new Map()), null);
});
test('правила режимов', () => { assert.equal(rulesFor('own', '2026-01-01').total, 10); assert.equal(rulesFor('prop').target, 11000); assert.equal(rulesFor('prop').day, 500); });
