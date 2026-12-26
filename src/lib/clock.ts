// Время терминала: сессии, часовые пояса, «перейти к». Единица времени как в replay.ts: 5 минут. Проверка: tests/clock.test.ts.
import { DAY, toDate } from './replay.ts';
/** Терминал живёт по Нью-Йорку плюс 7 часов. */
const NY = 84;
/** Минуты от полуночи Нью-Йорка. */
export interface Times { asia: number; london: number; ny: number; day: number; sbLondon: number; sbAm: number; sbPm: number }
export const TIMES: Times = { asia: 20 * 60, london: 3 * 60, ny: 8 * 60, day: 17 * 60, sbLondon: 3 * 60, sbAm: 10 * 60, sbPm: 14 * 60 };
export const TIME_NAMES: Record<keyof Times, string> = { asia: 'Азия', london: 'Лондон', ny: 'Нью-Йорк', day: 'Новый торговый день', sbLondon: 'Silver Bullet, Лондон', sbAm: 'Silver Bullet, утро Нью-Йорка', sbPm: 'Silver Bullet, день Нью-Йорка' };
/** Когда по терминалу наступит ближайшее из этих времён. Рынок спит с 17:00 пятницы до 17:00 воскресенья по Нью-Йорку. skip: сколько дней пропустить. */
export function nextAt(t: number, at: number[], skip = 0) {
	let best = Infinity;
	for (const m of at) {
		const inDay = ((m + 420) % 1440) / 5;
		let d = Math.floor(t / DAY) * DAY + inDay;
		while (d <= t + 1e-6 || (Math.floor(d / DAY) + 3) % 7 > 4) d += DAY;
		for (let n = 0; n < skip; n++) do d += DAY; while ((Math.floor(d / DAY) + 3) % 7 > 4);
		best = Math.min(best, d);
	}
	return best;
}
/** Летнее время США: со второго воскресенья марта до первого воскресенья ноября, 2 часа ночи. */
function summer(ny: Date) {
	const y = ny.getUTCFullYear(), sun = (m: number, n: number) => { const d = new Date(Date.UTC(y, m, 1)); return Date.UTC(y, m, 1 + ((7 - d.getUTCDay()) % 7) + (n - 1) * 7, 2); };
	return ny.getTime() >= sun(2, 2) && ny.getTime() < sun(10, 1);
}
export const ZONES = [['terminal', 'Терминал (NY+7)'], ['America/New_York', 'Нью-Йорк'], ['UTC', 'UTC'], ['Europe/London', 'Лондон'], ['Europe/Berlin', 'Берлин'], ['Europe/Kyiv', 'Киев'], ['Europe/Moscow', 'Москва'], ['Asia/Dubai', 'Дубай'], ['Asia/Almaty', 'Алматы'], ['Asia/Tokyo', 'Токио']] as const;
/** Настоящий момент времени. */
export function realOf(t: number) { const ny = toDate(t - NY); return new Date(ny.getTime() + (summer(ny) ? 4 : 5) * 3600000); }
/** Настоящий момент обратно во время терминала. */
export function fromReal(d: Date) { for (const h of [4, 5]) { const ny = new Date(d.getTime() - h * 3600000); if (summer(ny) === (h === 4)) return ny.getTime() / 300000 + NY; } return (d.getTime() - 5 * 3600000) / 300000 + NY; }
const fmts = new Map<string, Intl.DateTimeFormat>();
export function format(t: number, zone: string, o: Intl.DateTimeFormatOptions) {
	const k = zone + JSON.stringify(o);
	let f = fmts.get(k);
	if (!f) { try { f = new Intl.DateTimeFormat('ru-RU', { ...o, timeZone: zone === 'terminal' ? 'UTC' : zone }); } catch { f = new Intl.DateTimeFormat('ru-RU', { ...o, timeZone: 'UTC' }); } fmts.set(k, f); }
	return f.format(zone === 'terminal' ? toDate(t) : realOf(t));
}
