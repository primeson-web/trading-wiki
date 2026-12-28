// Реальные случаи для «Карты рынка»: вырезает минутные котировки вокруг новости → src/data/market-cases.json.
// Запуск: node tools/market-cases.mjs  (Node 22.18+). Случаи описаны в src/data/market-map.ts, цены из src/data/m1.
// Точка m: цена через m минут после новости относительно последней цены до неё, в сотых долях процента.
// Доллар считаем к евро: это перевёрнутый EUR/USD.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Feed, MIN } from '../src/lib/replay.ts';
import { CASES, FROM, STEP, TO } from '../src/data/market-map.ts';

const file = (f) => readFileSync(new URL(`../src/data/${f}`, import.meta.url));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const meta = JSON.parse(file('m1.json').toString());
const feeds = {};
const feed = (pair) => (feeds[pair] ??= new Feed(meta.find((m) => m.pair === pair), ab(gunzipSync(file(`m1/${pair}.bin`))), () => []));

const out = {};
for (const [id, c] of Object.entries(CASES)) {
	const t = Date.parse(`${c.at}Z`) / 300000;
	const path = (pair, flip) => {
		const f = feed(pair), price = (m) => {
			const i = f.at(t + (m - 1) * MIN);
			// Дыра в котировках больше пяти минут: такой случай показывать нельзя
			if (t + (m - 1) * MIN - f.time(i) > 1) throw new Error(`${id} ${pair}: нет цены на минуте ${m}`);
			return f.close(i);
		};
		const base = price(0), r = [];
		for (let m = FROM; m <= TO; m += STEP) r.push(Math.round((flip ? base / price(m) : price(m) / base) * 1e4 - 1e4));
		return r;
	};
	out[id] = { usd: path('EURUSD19', true), gold: path('XAUUSD'), index: path(c.index ?? 'US500') };
}
writeFileSync(new URL('../src/data/market-cases.json', import.meta.url), JSON.stringify(out) + '\n');
for (const [id, c] of Object.entries(out)) console.log(id, Object.entries(c).map(([k, v]) => `${k} ${[5, 30, 120].map((m) => v[(m - FROM) / STEP] / 100).join('/')}`).join('  '));
