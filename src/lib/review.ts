// Разбор партии: что стоило денег. Чистые функции, без DOM. Проверка: tools/check-game.mjs.
import { exitOn, totalR, type Feed, type News, type Position } from './replay.ts';
import { byId } from './instruments.ts';
import { before as prior, START, type Trade } from './survive.ts';

export type Tag = 'tilt' | 'fast' | 'news' | 'early' | 'tight' | 'big' | 'heap';
export const TAGS: Record<Tag, { short: string; title: string; why: string }> = {
	tilt: { short: 'отыгрыш', title: 'Поднял риск сразу после убытка', why: 'Столько принесла прибавка к риску. Сам вход мы не судим.' },
	fast: { short: 'быстро после минуса', title: 'Вошёл меньше чем через полчаса после убытка', why: 'Итог этих сделок целиком.' },
	news: { short: 'перед новостью', title: 'Вошёл меньше чем за полчаса до важной новости', why: 'Новость была в календаре. Итог этих сделок целиком.' },
	early: { short: 'рано закрыл', title: 'Закрыл прибыль рукой, а цена потом дошла до цели', why: 'Столько ты не добрал.' },
	tight: { short: 'тесный стоп', title: 'Поставил стоп ближе пяти спредов', why: 'Столько ушло на спред в этих сделках.' },
	heap: { short: 'всё сразу', title: 'Открыл сделку, когда общий риск был 5% или больше', why: 'Сделки складываются: одна новость может ударить по всем. Итог этих сделок целиком.' },
	big: { short: 'большой риск', title: 'Рискнул 5% или больше', why: 'Столько добавил риск сверх 1%.' },
};
export interface Row { i: number; t: Trade; money: number; tags: Tag[] }
export interface Mistake { tag: Tag; n: number; money: number }
export interface Review {
	rows: Row[]; mistakes: Mistake[]; clean: number;
	/** Прибыль, делённая на убыток. null, если убытков не было. */
	factor: number | null;
	avgWin: number; avgLoss: number; long: { n: number; r: number }; short: { n: number; r: number };
	/** Ручные закрытия: сколько R вышло и сколько было бы, если ждать стоп или цель. */
	hand: { n: number; got: number; wait: number };
	/** Сделки, закрытые частями: сколько R вышло и сколько было бы, если весь объём держать до того же выхода. */
	parts: { n: number; got: number; whole: number };
	/** Расходы в долларах: спред и свопы. */
	costs: { spread: number; swap: number };
}

/** Чем кончилась бы сделка, если не закрывать её рукой. null, если архив закончился раньше. */
export function ifWaited(t: Trade, feed: Feed): { r: number; kind: 'stop' | 'target' } | null {
	if (t.kind !== 'hand' || t.i1 === undefined) return null;
	const p: Position = { dir: t.dir, entry: t.entry!, stop: t.stop!, target: t.target ?? null, dist: t.dist!, risk: t.risk, open: t.i0!, parts: t.parts };
	for (let i = t.i1 + 1; i < feed.n; i++) {
		const x = exitOn(p, feed.bar(i));
		if (x) return { r: totalR(p, x.price, feed.spread), kind: x.kind };
	}
	return null;
}

export function review(trades: Trade[], feedOf: (t: Trade) => Feed, news: News[]): Review {
	const sums = new Map<Tag, Mistake>();
	const parts = { n: 0, got: 0, whole: 0 }, hand = { n: 0, got: 0, wait: 0 }, long = { n: 0, r: 0 }, short = { n: 0, r: 0 };
	const costs = { spread: 0, swap: 0 };
	let before = START, plus = 0, minus = 0, winR = 0, lossR = 0, wins = 0;
	const rows = trades.map((t, i): Row => {
		const feed = feedOf(t), prev = prior(trades, i), unit = (t.base ?? before) / 100, money = t.money ?? t.eq - before, tags: Tag[] = [];
		const add = (tag: Tag, m: number) => { tags.push(tag); const s = sums.get(tag) ?? { tag, n: 0, money: 0 }; s.n++; s.money += m; sums.set(tag, s); };
		if (prev && prev.r <= 0) {
			if (t.risk > prev.risk) add('tilt', unit * (t.risk - prev.risk) * t.r);
			if (t.t0 - prev.t1 < 6 && t.t0 >= prev.t1) add('fast', money);
		}
		if (t.risk < 5 && (t.load ?? 0) >= 5) add('heap', money);
		if (t.risk >= 5) add('big', unit * (t.risk - 1) * t.r);
		if (news.some((n) => n.planned && (!t.pair || n.cur.some((c) => byId(t.pair!)!.cur.includes(c))) && n.t > t.t0 && n.t - t.t0 <= 6)) add('news', money);
		if (t.dist && t.dist < feed.spread * 4.99) add('tight', -unit * t.risk * (feed.spread / t.dist));
		if (t.dist) costs.spread += (unit * t.risk * feed.spread) / t.dist;
		costs.swap += t.fee ?? 0;
		const w = ifWaited(t, feed);
		if (w) {
			hand.n++; hand.got += t.r; hand.wait += w.r;
			if (t.r > 0 && w.kind === 'target' && w.r > t.r) add('early', -unit * t.risk * (w.r - t.r));
		}
		if (t.parts?.length) { parts.n++; parts.got += t.r; parts.whole += (t.dir * (t.exit! - t.entry!) - feed.spread) / t.dist!; }
		const side = t.dir > 0 ? long : short;
		side.n++; side.r += t.r;
		if (t.r > 0) { plus += money; winR += t.r; wins++; } else { minus -= money; lossR += t.r; }
		before = t.eq;
		return { i, t, money, tags };
	});
	return {
		rows, mistakes: [...sums.values()].sort((a, b) => a.money - b.money), clean: rows.filter((r) => !r.tags.length).length,
		factor: minus > 0 ? plus / minus : null, avgWin: wins ? winR / wins : 0, avgLoss: trades.length > wins ? lossR / (trades.length - wins) : 0, long, short, hand, parts, costs,
	};
}
