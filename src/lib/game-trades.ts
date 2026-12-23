// Результаты сделок из игры «Выживи 30 сделок» (src/scripts/survive.ts, ключ и версия оттуда же). Только чтение.
export function gameResults(): number[] {
	try {
		const s = JSON.parse(localStorage.getItem('pfx-survive') ?? 'null');
		if (s?.v !== 2 || !Array.isArray(s.trades)) return [];
		return s.trades.map((t: { r?: unknown }) => t?.r).filter((r: unknown): r is number => typeof r === 'number' && Number.isFinite(r) && Math.abs(r) <= 100);
	} catch {
		return [];
	}
}
