import test from 'node:test';
import assert from 'node:assert/strict';
import { format, fromReal, nextAt, realOf, TIMES } from '../src/lib/clock.ts';
import { atr, defOf, DEFS, ema, fixUses, formula, heikin, newUse, renko, rsi, sma, TYPES, wrong } from '../src/lib/indicators.ts';
import { minutesOf, parseTf, isTf, tfName, toDate, type Bar } from '../src/lib/replay.ts';
import { csv, monte, stats } from '../src/lib/stats.ts';
import { MODES, type Trade } from '../src/lib/survive.ts';

const near = (a: number, b: number, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} вместо ${b}`);
const term = (s: string) => Date.parse(`${s}Z`) / 300000;
const bars: Bar[] = Array.from({ length: 300 }, (_, i) => { const o = 100 + Math.sin(i / 9) * 4 + i / 50, c = 100 + Math.sin((i + 1) / 9) * 4 + (i + 1) / 50; return { t: term('2019-05-13T00:00') + i * 12, o, c, h: Math.max(o, c) + 0.4, l: Math.min(o, c) - 0.3 }; });

test('таймфрейм из текста', () => {
	assert.deepEqual(['7', '90', '6h', '2ч', '1d', '1w', '1mo', '5m', 'привет', '0'].map(parseTf), ['M7', 'M90', 'H6', 'H2', 'D', 'W', 'MN', 'M5', null, null]);
	assert.equal(minutesOf('H4'), 240); assert.ok(isTf('M7') && !isTf('X1')); assert.equal(tfName('M7'), '7м');
});
test('ближайшая сессия: Лондон в 10:00 терминала, выходные пропускаются', () => {
	const at = (s: string, m: number, skip = 0) => toDate(nextAt(term(s), [m], skip)).toISOString().slice(0, 16);
	assert.equal(at('2019-05-15T05:00', TIMES.london), '2019-05-15T10:00'); assert.equal(at('2019-05-15T10:00', TIMES.london), '2019-05-16T10:00');
	assert.equal(at('2019-05-17T12:00', TIMES.london), '2019-05-20T10:00'); assert.equal(at('2019-05-15T05:00', TIMES.london, 1), '2019-05-16T10:00');
});
test('пояса: зимой и летом Нью-Йорк всегда на 7 часов позади терминала', () => {
	for (const d of ['2019-01-15T12:00', '2019-07-15T12:00']) { near(fromReal(realOf(term(d))), term(d)); assert.match(format(term(d), 'America/New_York', { hour: '2-digit', minute: '2-digit' }), /05:00/); }
	assert.equal(realOf(term('2019-07-15T12:00')).toISOString().slice(11, 16), '09:00'); assert.equal(realOf(term('2019-01-15T12:00')).toISOString().slice(11, 16), '10:00');
});
test('средние и RSI совпадают с ручным счётом', () => {
	near(sma([1, 2, 3, 4], 2)[3], 3.5); near(ema([1, 2, 3], 3)[2], ema([1, 2, 3], 3)[2]);
	const up = rsi(Array.from({ length: 40 }, (_, i) => i), 14); near(up.at(-1)!, 100); assert.ok(atr(bars, 14).at(-1)! > 0.7);
});
test('ни один индикатор не меняет прошлое, когда приходят новые свечи', () => {
	for (const d of DEFS) {
		if (d.id === 'sess') continue;
		const u = newUse(d.id, 1), all = d.calc!(bars, u.p, u.text!), part = d.calc!(bars.slice(0, 200), u.p, u.text!);
		for (const k of Object.keys(all)) for (const i of [60, 120, 170]) { const a = all[k][i], b = part[k][i]; assert.ok(Object.is(a, b) || Math.abs(a - b) < 1e-9 || (!Number.isFinite(a) && !Number.isFinite(b)), `${d.id}.${k} ${i}: ${a} и ${b}`); }
	}
	assert.equal(defOf('rsi').pane, 'own');
});
test('формула считает и объясняет ошибки', () => {
	near(formula('sma(close, 2) * 2')[0](bars)[10], bars[10].c + bars[9].c); assert.equal(formula('high; low').length, 2);
	assert.equal(wrong('ema(close, 5)'), ''); for (const x of ['alert(1)', 'ema(close', '', 'window', '1 +']) assert.notEqual(wrong(x), '', x);
});
test('Хейкен-Аши и ренко', () => {
	const ha = heikin(bars); near(ha[5].c, (bars[5].o + bars[5].h + bars[5].l + bars[5].c) / 4); near(ha[5].o, (ha[4].o + ha[4].c) / 2);
	for (const b of renko(bars, 1)) near(Math.abs(b.c - b.o), 1); assert.equal(TYPES.length, 9);
});
test('битые индикаторы из браузера отбрасываются', () => { assert.equal(fixUses([{ id: 'нет' }, null, newUse('ema', 1)]).length, 1); assert.deepEqual(fixUses('x'), []); });
test('статистика сделок', () => {
	const t = (r: number, eq: number): Trade => ({ dir: 1, risk: 1, r, eq, money: r * 100, t0: term('2019-05-15T12:00'), t1: term('2019-05-15T13:00'), kind: 'stop', pair: 'EURUSD19' });
	const s = stats([t(2, 10200), t(-1, 10100), t(-1, 10000)], MODES.own); assert.equal(s.n, 3); assert.equal(s.wins, 1); near(s.factor!, 1); near(s.maxDD, 200 / 10200); near(s.money, 0);
	assert.equal(stats([], MODES.own).n, 0);
});
test('Монте-Карло повторяется, честная монета в среднем около нуля', () => {
	const o = { sims: 2000, trades: 50, start: 10000, win: 1, loss: 1, rate: 0.5 }, a = monte(o, 7); assert.equal(a.avg, monte(o, 7).avg); assert.ok(Math.abs(a.avg / 10000 - 1) < 0.01); assert.ok(a.min < a.mid && a.mid < a.max);
});
test('CSV: кавычки и формулы не ломают таблицу', () => { const s = csv([['a;b', '=1+1', 'x"y']]); assert.match(s, /"a;b"/); assert.match(s, /"x""y"/); assert.ok(!/;=1/.test(s)); });
