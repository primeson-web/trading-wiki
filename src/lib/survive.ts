// Правила игры «Выживи 30 сделок». Чистые функции, без DOM. Лента рынка: src/lib/replay.ts.
import type { Order, Part } from './replay.ts';
export const TOTAL = 30;
export const START = 10000;
export const RISKS = [0.5, 1, 2, 5, 10, 25];
/** Больше такого плеча объём не открыть. */
export const MAX_LEVERAGE = 100;
/** Сделок в «Графике дня». */
export const DAILY = 10;
/** target: цель, day: сколько от стартового счёта можно потерять за день (день закрывается в 17:00 Нью-Йорка). */
export interface ModeRules { name: string; floor: number; rule: string; target?: number; day?: number }
export const MODES: Record<'own' | 'prop', ModeRules> = {
	own: { name: 'Свой счёт', floor: 0.5, rule: 'Конец, если потеряна половина счёта' },
	prop: { name: 'Проп-челлендж', floor: 0.9, target: 1.1, day: 0.05, rule: 'Цель +10%. За день можно потерять 5%, всего 10%' },
};
export type Mode = keyof typeof MODES;
/** t0 и t1: 5-минутки входа и выхода, kind: чем закрылась. */
export interface Trade { dir: 1 | -1; risk: number; r: number; eq: number; t0: number; t1: number; kind: 'stop' | 'target' | 'hand' | 'rule' | 'margin';
	/** Для разбора: цены и номера 5-минуток. У партий старой версии их нет. */
	entry?: number; stop?: number; target?: number | null; dist?: number; exit?: number; i0?: number; i1?: number;
	/** Закрытые раньше части и ордер, который открыл сделку. r считает всю сделку вместе с частями. */
	parts?: Part[]; via?: Order['kind'];
	/** Инструмент, деньги за сделку, баланс при входе, своп и общий риск всех открытых тогда сделок в процентах. */
	pair?: string; money?: number; base?: number; fee?: number; load?: number }

/** Счёт не может уйти ниже нуля. */
export const apply = (eq: number, risk: number, r: number) => Math.max(0, eq * (1 + (risk / 100) * r));
export const isDead = (eq: number, mode: Mode) => eq <= START * MODES[mode].floor + 1e-6;
export const isPassed = (eq: number, mode: Mode) => !!MODES[mode].target && eq >= START * MODES[mode].target! - 1e-6;
/** Ниже какого счёта нельзя опускаться сегодня. dayEq: счёт на начало дня. */
export const dayFloor = (dayEq: number, mode: Mode) => (MODES[mode].day ? dayEq - START * MODES[mode].day! : -Infinity);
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

export function summarize(trades: Trade[], mode: Mode, out = false): Summary {
	let peak = START, maxDD = 0, wins = 0, sum = 0, run = 0, lossStreak = 0, tilt = 0, tiltR = 0, at1 = START;
	let at1Dead: number | null = null, day = NaN, dayEq = START;
	trades.forEach((t, i) => {
		peak = Math.max(peak, t.eq);
		maxDD = Math.max(maxDD, 1 - t.eq / peak);
		sum += t.r;
		if (t.r > 0) { wins++; run = 0; } else lossStreak = Math.max(lossStreak, ++run);
		const p = before(trades, i);
		if (p && p.r <= 0 && t.risk > p.risk) { tilt++; tiltR += t.r; }
		if (at1Dead === null) {
			// день счёта с риском 1% начинается там же, где и настоящий
			const d = Math.floor(t.t1 / 288);
			if (d !== day) { day = d; dayEq = at1; }
			at1 = apply(at1, 1, t.r);
			if (isDead(at1, mode) || at1 <= dayFloor(dayEq, mode)) at1Dead = i + 1;
		}
	});
	const final = trades.at(-1)?.eq ?? START;
	return { n: trades.length, dead: out || isDead(final, mode), final, maxDD, wins, avgR: trades.length ? sum / trades.length : 0, lossStreak, tilt, tiltR, at1, at1Dead };
}
