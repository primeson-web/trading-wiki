import test from 'node:test';
import assert from 'node:assert/strict';
import { account, limitOn, lots, moneyOf, notional, rateOf, riskNow, swapOf, type Open } from '../src/lib/account.ts';
import { DAY } from '../src/lib/replay.ts';
import { before, MODES, summarize, type Trade } from '../src/lib/survive.ts';

const pos = (x: Partial<Open> = {}): Open => ({ id: 1, pair: 'EURUSD', dir: 1, entry: 1.1, stop: 1.098, target: null, dist: 0.002, risk: 1, t0: 0, unit: 100, base: 10000, fee: 0, load: 1, ...x });
const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} вместо ${b}`);
const q = (m: Record<string, number>) => (p: string) => ({ price: m[p], spread: 0 });
const day = (d: string) => Date.parse(d) / 86400000;

test('объём и маржа', () => {
	near(notional(pos()), 55000);
	const a = account(10000, [pos()], q({ EURUSD: 1.101 }));
	near(a.margin, 550); near(a.equity, 10050); near(a.free, 9500); near(a.level!, 10050 / 550);
	assert.equal(account(10000, [], q({})).level, null);
});
test('закрытая часть уходит на баланс, остаток плавает', () => {
	const p = pos({ parts: [{ share: 0.37, r: 2, price: 1.104, t: 1 }], fee: -5 }), a = account(10000, [p], q({ EURUSD: 1.102 }));
	near(a.balance, 10069); near(a.equity, 10132); near(moneyOf(p, 1.102, 0), 132);
});
test('лимит считает средства по всем сделкам', () => {
	const a = pos(), b = pos({ pair: 'GBPUSD', dir: -1, entry: 1.3, stop: 1.302 }), quote = q({ EURUSD: 1.1, GBPUSD: 1.301 });
	const { price: at, dir } = limitOn('EURUSD', 10000, [a, b], quote, 9900)!;
	assert.equal(dir, 1);
	near(10000 + moneyOf(a, at, 0) + moneyOf(b, 1.301, 0), 9900);
	near(at, 1.099);
});
test('общий риск: стоп за входом его не добавляет', () => near(riskNow([pos(), pos({ stop: 1.101 })], 10000, q({ EURUSD: 1.102 })), 1));
test('своп: направление, среда и пятница', () => {
	const wed = day('2019-05-15'), thu = wed + 1, fri = wed + 2;
	assert.ok(swapOf(pos(), 'EURUSD', thu) < 0); assert.ok(swapOf(pos({ dir: -1 }), 'EURUSD', thu) > 0);
	near(swapOf(pos(), 'EURUSD', wed), 3 * swapOf(pos(), 'EURUSD', thu));
	near(swapOf(pos({ pair: 'US500' }), 'US500', fri), 3 * swapOf(pos({ pair: 'US500' }), 'US500', wed));
	near(swapOf(pos(), 'EURUSD', thu), (55000 * (-0.4 - 2.375 - 1)) / 100 / 365);
	assert.equal(rateOf('GBP', day('2022-02-10') * DAY), 0.5);
});
test('лоты', () => { near(lots('EURUSD', 110000, 1.1, 1.1), 1); near(lots('USDJPY', 50000, 110, 1), 0.5); near(lots('XAUUSD', 130000, 1300, 1), 1); near(lots('GER40', 13200, 12000, 1.1), 1); });
test('предыдущей считается сделка, закрытая до входа', () => {
	const t = (t0: number, t1: number, r: number, risk = 1): Trade => ({ dir: 1, risk, r, eq: 10000, t0, t1, kind: 'stop' });
	const l = [t(0, 5, -1), t(1, 6, 1), t(3, 9, 1, 2)];
	assert.equal(before(l, 1), undefined); assert.equal(before(l, 2), undefined);
	assert.equal(summarize(l, MODES.own).tilt, 0);
	assert.equal(summarize([t(0, 5, -1), t(7, 9, 1, 2)], MODES.own).tilt, 1);
});
