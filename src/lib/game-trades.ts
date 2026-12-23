// Результаты сделок из игры «Выживи 30 сделок» (src/scripts/survive.ts, ключи и формат оттуда же). Только чтение.
// pfx-survive: текущая партия, pfx-survive-log: законченные. Законченная партия может лежать в обоих местах.
const valid = (list: unknown): number[] =>
	Array.isArray(list) ? list.filter((r): r is number => typeof r === 'number' && Number.isFinite(r) && Math.abs(r) <= 100) : [];
const round = (r: number) => Math.round(r * 100) / 100;

export function gameResults(store: Pick<Storage, 'getItem'> = localStorage): number[] {
	const read = (key: string) => {
		try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; }
	};
	const log = read('pfx-survive-log'), save = read('pfx-survive');
	const games: number[][] = Array.isArray(log) ? log.map((x) => valid(x?.r).map(round)) : [];
	const current = save?.v === 2 && Array.isArray(save.trades) ? valid(save.trades.map((t: { r?: unknown }) => t?.r)).map(round) : [];
	if (!games.some((g) => g.join() === current.join())) games.push(current);
	return games.flat();
}
