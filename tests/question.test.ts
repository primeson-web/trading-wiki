import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Feed, type PairMeta } from '../src/lib/replay.ts';
import { answers, build, clock, dayOf, KINDS, lotsFor, pack, pickOf, score, slot, streak, unitOf, unpack, worst, type Answer, type Raw } from '../src/lib/question.ts';

const file = (f: string) => readFileSync(new URL(`../src/data/${f}`, import.meta.url));
const data = Object.fromEntries(KINDS.map((k) => [k, JSON.parse(file(`daily/${k}.json`).toString()) as Raw[]]));
const each = (f: (r: Raw, k: (typeof KINDS)[number], id: string) => void) => { for (const k of KINDS) data[k].forEach((r, i) => f(r, k, `${k} ${i}`)); };
const store = (v: unknown) => ({ getItem: () => (typeof v === 'string' ? v : JSON.stringify(v)) });

test('у каждой темы год вопросов, у каждого вопроса один верный ответ и разные варианты', () => {
	each((r, k, id) => {
		const q = build(k, r);
		assert.equal(q.options.filter((o) => o.ok).length, 1, id);
		assert.equal(new Set(q.options.map((o) => o.t)).size, q.options.length, id);
		for (const s of [q.text, q.ask, q.after, q.place, ...q.options.flatMap((o) => [o.t, o.why])]) assert.doesNotMatch(s, /NaN|undefined|Infinity|null|—/, `${id}: ${s}`);
		assert.ok(q.n < q.bars.length, id);
	});
	for (const k of KINDS) assert.equal(data[k].length, 52);
});
test('верный ответ стоит на разных местах', () => {
	for (const k of KINDS) { const at = [0, 1, 2].map((i) => data[k].filter((r) => r.o.indexOf(0) === i).length); assert.ok(Math.min(...at) >= 6, `${k} ${at}`); }
});
test('свечи совпадают с минутным архивом', () => {
	const meta = JSON.parse(file('m1.json').toString()) as PairMeta[], feeds = new Map<string, Feed>();
	each((r, k, id) => {
		if (!feeds.has(r.p)) { const b = gunzipSync(file(`m1/${r.p}.bin`)); feeds.set(r.p, new Feed(meta.find((m) => m.pair === r.p)!, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, () => [])); }
		const f = feeds.get(r.p)!, u = unitOf(r.p).size;
		for (const b of build(k, r).bars) {
			let h = -Infinity, l = Infinity, c = 0; const a = f.find(b.t / 5);
			for (let i = a; i < f.n && Math.round(f.time(i) * 5) < b.t + r.tf; i++) { const x = f.bar(i); h = Math.max(h, x.h); l = Math.min(l, x.l); c = x.c; }
			assert.deepEqual([b.o, b.h, b.l, b.c], [f.bar(a).o, h, l, c].map((v) => Math.round(v / u)), id);
		}
	});
});
test('упаковка обратима, время по Нью-Йорку', () => {
	const bars = [{ t: 100, o: 5, h: 9, l: 4, c: 6 }, { t: 130, o: 7, h: 8, l: 1, c: 2 }];
	assert.deepEqual(unpack(pack(bars, 15), 100, 15, 5), bars);
	assert.equal(clock(15 * 60 + 30), '8:30');
});
test('план: нарушено ровно то правило, которое названо', () => {
	for (const r of data.plan) {
		const { bars, n } = build('plan', r), S = Math.abs(r.e - r.s), avg = bars.slice(0, n).reduce((a, b) => a + b.h - b.l, 0) / n, x = r.x as { bad: string; at?: number };
		const bad = [Math.abs(r.g! - r.e) / S < 2 && 'rr', S < Math.round(avg) && 'stop', x.at !== undefined && x.at - bars[n - 1].t - r.tf < 60 && 'news'].filter(Boolean);
		assert.deepEqual(bad, x.bad === 'ok' ? [] : [x.bad]);
	}
});
test('объём укладывается в риск, лимит и гэп посчитаны верно, открытая сделка не выбита', () => {
	for (const r of data.size) { const x = r.x as { bal: number; risk: number }, d = Math.abs(r.e - r.s), l = lotsFor(x.bal, x.risk, d), m = (x.bal * x.risk) / 100; assert.ok(l * d * 10 <= m + 1e-6 && (l + 0.01) * d * 10 > m - 1e-6); }
	for (const r of data.prop) { const q = build('prop', r), x = r.x as { bal: number; lots: number; i: number }, low = Math.abs(r.e - worst(q.bars.slice(x.i + 1, q.n), r.d)) * x.lots * 10; assert.equal(q.options.find((o) => o.ok)!.t.startsWith('Нарушен'), low >= x.bal * 0.05); }
	for (const r of data.gap) { const q = build('gap', r), b = q.bars[r.x!.i as number]; assert.ok(r.d * (b.o - r.s) < 0 && b.t - q.bars[(r.x!.i as number) - 1].t > 2000); }
	for (const r of data.reward) if (r.g === undefined) assert.ok(r.d * (worst(build('reward', r).bars.slice(20, r.n), r.d) - r.s) > 0);
});
test('календарь: день недели задаёт тему, год без повторов', () => {
	assert.deepEqual(slot('2026-12-28'), { kind: 'size', week: 0 });
	assert.equal(slot('2027-01-03').kind, 'gap'); assert.deepEqual(slot('2027-01-04'), { kind: 'size', week: 1 });
	const seen = new Set(Array.from({ length: 364 }, (_, i) => { const s = slot(dayOf(i)); return pickOf(data[s.kind], s.week); }));
	assert.equal(seen.size, 364);
	assert.ok(pickOf(data.gap, slot('2026-12-27').week));
});
test('ответы: мусор отбрасывается, серию рвёт пропуск, поздний ответ в счёт не идёт', () => {
	for (const v of ['{', null, [], 5, { x: [0, 1, 1], '2027-01-01': [9, 1, 1], '2027-01-02': 1 }]) assert.deepEqual(answers(store(v)), {});
	const all: Record<string, Answer> = { '2027-01-01': [0, 1, 1], '2027-01-02': [1, 0, 1], '2027-01-03': [0, 1, 1], '2026-12-31': [0, 1, 0] };
	assert.deepEqual(answers(store(all)), all);
	assert.equal(streak(all, '2027-01-03'), 3); assert.equal(streak(all, '2027-01-04'), 3); assert.equal(streak(all, '2027-01-05'), 0);
	assert.deepEqual(score(all), { days: 3, right: 2 });
});
