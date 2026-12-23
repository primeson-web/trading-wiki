// Правила игры «Выживи 100 сделок». Чистые функции, без DOM.
import type { Round } from './market';

export const TOTAL = 100;
export const START = 10000;
/** Условные издержки за сделку, доля от объёма позиции. */
export const COST = 0.0002;
export const RISKS = [0.5, 1, 2, 5, 10, 25];
export const STOPS = [{ k: 1, name: 'Узкий' }, { k: 1.75, name: 'Средний' }, { k: 2.5, name: 'Широкий' }];
export const TARGETS = [1, 2, 3];
export const MODES = {
	own: { name: 'Свой счёт', floor: 0.5, rule: 'Конец, если потеряна половина счёта' },
	prop: { name: 'Как в проп-фирме', floor: 0.9, rule: 'Конец, если счёт на 10% ниже старта' },
} as const;
export type Mode = keyof typeof MODES;
export type Dir = 1 | -1;
export interface Setup { dir: Dir; stop: number; rr: number; risk: number }
export interface Trade { i: number; dir: Dir; risk: number; r: number; eq: number }
export interface Outcome { kind: 'stop' | 'target' | 'time'; week: number; day: number; price: number; r: number }

/** Расстояние до стопа, доля от цены. */
export const stopSize = (round: Round, k: number) => round.sigma * k;

/**
 * Сделка закрывается по первому дневному курсу за стопом или целью, по этому же курсу.
 * Поэтому убыток бывает больше 1R, а прибыль больше цели: так игра не подыгрывает ни одной стороне.
 */
export function settle(round: Round, s: Setup): Outcome {
	let last = { week: 0, day: 0, price: 1 };
	const done = (kind: Outcome['kind'], o: typeof last): Outcome => ({ kind, ...o, r: (s.dir * (o.price - 1) - COST) / s.stop });
	for (let week = 0; week < round.future.length; week++) {
		for (let day = 0; day < round.future[week].length; day++) {
			const price = round.future[week][day];
			last = { week, day, price };
			const move = s.dir * (price - 1);
			if (move <= -s.stop) return done('stop', last);
			if (move >= s.stop * s.rr) return done('target', last);
		}
	}
	return done('time', last);
}

/** Счёт не может уйти ниже нуля. */
export const apply = (eq: number, risk: number, r: number) => Math.max(0, eq * (1 + (risk / 100) * r));
export const isDead = (eq: number, mode: Mode) => eq <= START * MODES[mode].floor;

export interface Summary {
	n: number; dead: boolean; final: number; maxDD: number; wins: number; avgR: number; lossStreak: number;
	/** Сделок, где риск подняли сразу после убытка, и их итог в R. */
	tilt: number; tiltR: number;
	/** Итог тех же сделок при риске 1%, и не дошёл ли такой счёт до порога. */
	at1: number; at1Dead: number | null;
}

export function summarize(trades: Trade[], mode: Mode): Summary {
	let peak = START, maxDD = 0, wins = 0, sum = 0, run = 0, lossStreak = 0, tilt = 0, tiltR = 0, at1 = START;
	let at1Dead: number | null = null;
	trades.forEach((t, i) => {
		peak = Math.max(peak, t.eq);
		maxDD = Math.max(maxDD, 1 - t.eq / peak);
		sum += t.r;
		if (t.r > 0) { wins++; run = 0; } else lossStreak = Math.max(lossStreak, ++run);
		const p = trades[i - 1];
		if (p && p.r <= 0 && t.risk > p.risk) { tilt++; tiltR += t.r; }
		if (at1Dead === null) {
			at1 = apply(at1, 1, t.r);
			if (isDead(at1, mode)) at1Dead = i + 1;
		}
	});
	const final = trades.at(-1)?.eq ?? START;
	return { n: trades.length, dead: isDead(final, mode), final, maxDD, wins, avgR: trades.length ? sum / trades.length : 0, lossStreak, tilt, tiltR, at1, at1Dead };
}
