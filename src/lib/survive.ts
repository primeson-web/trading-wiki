// Правила игры «Выживи 30 сделок». Чистые функции, без DOM. Лента рынка: src/lib/replay.ts.
import type { OrderKind, Part, Take } from './replay.ts';
export const TOTAL = 30;
export const START = 10000;
export const RISKS = [0.5, 1, 2, 5, 10, 25];
/** Больше такого плеча объём не открыть. */
export const MAX_LEVERAGE = 100;
/** Сделок в «Графике дня». */
export const DAILY = 10;
/** Правила партии в деньгах. floor: ниже этого счёта конец, day: сколько можно потерять за торговый день (он закрывается в 17:00 Нью-Йорка), total: сколько сделок в партии. */
export interface Rules { start: number; floor: number; target?: number; day?: number; total?: number }
export const MODES: Record<'own' | 'prop' | 'free', Rules & { name: string; rule: string }> = {
	own: { name: 'Выживание', start: START, floor: START * 0.5, total: TOTAL, rule: 'Конец, если потеряна половина счёта' },
	prop: { name: 'Проп-челлендж', start: START, floor: START * 0.9, target: START * 1.1, day: START * 0.05, total: TOTAL, rule: 'Цель +10%. За день можно потерять 5%, всего 10%' },
	free: { name: 'Своя сессия', start: START, floor: 0, rule: 'Без лимитов: баланс, даты и правила задаёшь сам' },
};
export type Mode = keyof typeof MODES;
/** t0 и t1: время входа и выхода, kind: чем закрылась. */
export interface Trade { dir: 1 | -1; risk: number; r: number; eq: number; t0: number; t1: number; kind: 'stop' | 'target' | 'hand' | 'rule' | 'margin';
	/** Для разбора. У партий старой версии цен нет. stop0: стоп при входе, stop: последний. */
	id?: number; entry?: number; stop?: number | null; stop0?: number | null; target?: number | null; dist?: number; exit?: number;
	worst?: number; best?: number; comm?: number;
	/** Журнал: метки, заметка, что из плана соблюдено, снимок графика. */
	tags?: string[]; note?: string; plan?: string[]; shot?: string;
	/** Закрытые раньше части и ордер, который открыл сделку. r считает всю сделку вместе с частями. */
	parts?: Part[]; via?: OrderKind; takes?: Take[];
	/** Инструмент, деньги за сделку, баланс при входе, своп и общий риск всех открытых тогда сделок в процентах. */
	pair?: string; money?: number; base?: number; fee?: number; load?: number }

/** Счёт не может уйти ниже нуля. */
export const apply = (eq: number, risk: number, r: number) => Math.max(0, eq * (1 + (risk / 100) * r));
export const isDead = (eq: number, r: Rules) => eq <= r.floor + 1e-6;
export const isPassed = (eq: number, r: Rules) => !!r.target && eq >= r.target - 1e-6;
/** Ниже какого счёта нельзя опускаться сегодня. dayEq: счёт на начало дня. */
export const dayFloor = (dayEq: number, r: Rules) => (r.day ? dayEq - r.day : -Infinity);
/** Последняя сделка, которая закрылась до входа в эту. Сделок может быть открыто несколько, поэтому соседняя в списке не всегда предыдущая. */
export function before(trades: Trade[], i: number): Trade | undefined {
	for (let k = i - 1; k >= 0; k--) if (trades[k].t1 <= trades[i].t0) return trades[k];
}

export interface Summary {
	n: number; dead: boolean; final: number; maxDD: number; wins: number; avgR: number; lossStreak: number;
	/** Сделок, где риск подняли сразу после убытка, и их итог в R. */
	tilt: number; tiltR: number;
	/** Итог тех же сделок при риске 1%, и не дошёл ли такой счёт до порога. */
	at1: number; at1Dead: number | null;
}

export function summarize(trades: Trade[], rules: Rules, out = false): Summary {
	const { start } = rules;
	let peak = start, maxDD = 0, wins = 0, sum = 0, run = 0, lossStreak = 0, tilt = 0, tiltR = 0, at1 = start;
	let at1Dead: number | null = null, day = NaN, dayEq = start;
	trades.forEach((t, i) => {
		peak = Math.max(peak, t.eq);
		maxDD = Math.max(maxDD, 1 - t.eq / peak);
		sum += t.r;
		if (t.r > 0) { wins++; run = 0; } else lossStreak = Math.max(lossStreak, ++run);
		const p = before(trades, i);
		if (p && p.r <= 0 && t.risk > p.risk * 1.02) { tilt++; tiltR += t.r; }
		if (at1Dead === null) {
			// день счёта с риском 1% начинается там же, где и настоящий
			const d = Math.floor(t.t1 / 288);
			if (d !== day) { day = d; dayEq = at1; }
			at1 = apply(at1, 1, t.r);
			if (isDead(at1, rules) || at1 <= dayFloor(dayEq, rules)) at1Dead = i + 1;
		}
	});
	const final = trades.at(-1)?.eq ?? start;
	return { n: trades.length, dead: out || isDead(final, rules), final, maxDD, wins, avgR: trades.length ? sum / trades.length : 0, lossStreak, tilt, tiltR, at1, at1Dead };
}
