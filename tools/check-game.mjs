// Проверка честности игры: случайный игрок не должен иметь преимущества ни при каких настройках.
// Запуск: npm run check:game  (Node 22.18+)
import { readFileSync } from 'node:fs';
import { Market, CONTEXT, HORIZON } from '../src/lib/market.ts';
import { settle, stopSize, apply, isDead, STOPS, TARGETS, RISKS, START, TOTAL, COST } from '../src/lib/survive.ts';

const url = (f) => new URL(`../src/data/${f}`, import.meta.url);
const raw = readFileSync(url('h10.bin'));
const m = new Market(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength), JSON.parse(readFileSync(url('h10.json'), 'utf8')));
const rounds = Array.from({ length: 12000 }, (_, i) => m.round(777, i));
let bad = 0;
const fail = (s) => { bad++; console.error('ОШИБКА:', s); };

const again = m.round(777, 5);
if (JSON.stringify(again) !== JSON.stringify(rounds[5])) fail('раунд не воспроизводится по seed');
for (const r of rounds) {
	if (r.context.length !== CONTEXT || r.future.length !== HORIZON) fail('длина графика');
	if (Math.abs(r.context.at(-1).c - 1) > 1e-9) fail('вход не равен последнему закрытию');
	if (r.context.some((c) => !(c.l <= Math.min(c.o, c.c) && c.h >= Math.max(c.o, c.c)))) fail('кривая свеча');
	if (r.futureDates[0][0] <= r.entryDate) fail('будущее раньше входа');
}
const count = {};
for (const r of rounds) count[r.pair] = (count[r.pair] ?? 0) + 1;
console.log(count);

console.log('стоп  цель  средний R (покупка/продажа поровну)  стоп% цель% время%  худший R');
for (const { k } of STOPS) for (const rr of TARGETS) {
	let sum = 0, sq = 0, cost = 0, worst = 0; const kinds = { stop: 0, target: 0, time: 0 };
	for (const r of rounds) {
		const stop = stopSize(r, k);
		cost += COST / stop;
		const pair = [1, -1].map((dir) => { const o = settle(r, { dir, stop, rr, risk: 1 }); kinds[o.kind]++; worst = Math.min(worst, o.r); return o.r; });
		const x = (pair[0] + pair[1]) / 2; sum += x; sq += x * x;
	}
	const n = rounds.length, mean = sum / n, se = Math.sqrt((sq / n - mean ** 2) / n), edge = mean + cost / n;
	console.log(k, rr, mean.toFixed(4), '±', se.toFixed(4), Object.values(kinds).map((v) => ((v / n / 2) * 100).toFixed(0)).join(' '), worst.toFixed(1));
	if (Math.abs(edge) > 0.05) fail(`перекос до издержек ${edge.toFixed(3)}R`);
}
console.log('Случайный игрок, стоп средний, цель 1:2, доля дошедших до 100-й сделки:');
for (const mode of ['own', 'prop']) console.log(mode, RISKS.map((risk) => {
	let alive = 0; const G = 1500;
	for (let g = 0; g < G; g++) {
		let eq = START, dead = false;
		for (let i = 0; i < TOTAL && !dead; i++) {
			const j = (g * 7919 + i * 104729) % rounds.length, r = rounds[j];
			eq = apply(eq, risk, settle(r, { dir: (g * 31 + i * 17) % 7 < 3.5 ? 1 : -1, stop: stopSize(r, 1.75), rr: 2, risk }).r);
			dead = isDead(eq, mode);
		}
		alive += !dead;
	}
	return `${risk}%: ${Math.round((alive / G) * 100)}%`;
}).join('  '));
process.exit(bad ? 1 : 0);
