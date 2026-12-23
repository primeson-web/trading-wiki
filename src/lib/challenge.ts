// Модель попытки проп-челленджа. Сделки независимы и берутся из распределения результатов в R.
// Риск фиксирован в % от начального баланса. Плавающий убыток внутри сделки не моделируется,
// поэтому реальные шансы обычно ниже.
import { mulberry32 } from './sim.ts';

export interface Rules {
	targets: number[]; // цель каждого этапа, доля начального баланса
	daily: number; // дневной лимит, доля начального баланса; 0 = нет
	maxLoss: number; // общий лимит, доля начального баланса
	trailing: boolean; // true: граница идёт за максимумом баланса на конец дня
	minDays: number; // минимум торговых дней на этап
	bestDay: number; // лучший день не больше этой доли прибыли; 0 = правила нет
}

export interface Plan {
	results: number[]; // результаты сделок в R до издержек
	risk: number; // доля начального баланса на сделку
	perDay: number; // сделок в день
	cost: number; // издержки на сделку в R
	stopAfter: number; // закончить день после N убытков; 0 = без ограничения
}

export type Outcome = 'pass' | 'daily' | 'max' | 'timeout';

export const MAX_DAYS = 500; // около двух лет торговых дней
const EPS = 1e-9;

export function attempt(rules: Rules, plan: Plan, rnd: () => number): { outcome: Outcome; days: number } {
	let total = 0;
	for (const target of rules.targets) {
		let bal = 1, high = 1, best = 0, days = 0, done = false;
		while (!done) {
			if (total + days >= MAX_DAYS) return { outcome: 'timeout', days: MAX_DAYS };
			days++;
			const start = bal;
			const floor = (rules.trailing ? high : 1) - rules.maxLoss;
			let losses = 0;
			for (let t = 0; t < plan.perDay; t++) {
				const r = plan.results[Math.floor(rnd() * plan.results.length)];
				bal += plan.risk * (r - plan.cost);
				if (rules.daily > 0 && bal < start - rules.daily - EPS) return { outcome: 'daily', days: total + days };
				if (bal < floor - EPS) return { outcome: 'max', days: total + days };
				const profit = bal - 1;
				const top = Math.max(best, bal - start);
				if (profit >= target - EPS && (!rules.bestDay || top <= rules.bestDay * profit + EPS)) {
					done = true;
					break;
				}
				if (r < 0 && ++losses === plan.stopAfter) break;
			}
			best = Math.max(best, bal - start);
			high = Math.max(high, bal);
		}
		// Цель взята раньше минимума дней: остаток дней закрывается без заметного риска.
		total += Math.max(days, rules.minDays);
	}
	return { outcome: 'pass', days: total };
}

export interface Estimate {
	pass: number;
	daily: number;
	max: number;
	timeout: number;
	medianDays: number | null; // среди прошедших
}

export function estimate(rules: Rules, plan: Plan, runs = 4000, seed = 7): Estimate {
	const rnd = mulberry32(seed);
	const n: Record<Outcome, number> = { pass: 0, daily: 0, max: 0, timeout: 0 };
	const days: number[] = [];
	for (let i = 0; i < runs; i++) {
		const a = attempt(rules, plan, rnd);
		n[a.outcome]++;
		if (a.outcome === 'pass') days.push(a.days);
	}
	days.sort((a, b) => a - b);
	return {
		pass: n.pass / runs, daily: n.daily / runs, max: n.max / runs, timeout: n.timeout / runs,
		medianDays: days.length ? days[Math.floor(days.length / 2)] : null,
	};
}

// Насколько шанс зависит от того, что статистика собрана по короткой истории:
// много раз «переигрываем» историю из n сделок и берём 10-й и 90-й процентили шанса.
export function passRange(rules: Rules, plan: Plan, n: number, seed = 11, resamples = 40, runs = 250): [number, number] {
	const rnd = mulberry32(seed);
	const chances: number[] = [];
	for (let k = 0; k < resamples; k++) {
		const results = Array.from({ length: n }, () => plan.results[Math.floor(rnd() * plan.results.length)]);
		chances.push(estimate(rules, { ...plan, results }, runs, seed + k + 1).pass);
	}
	chances.sort((a, b) => a - b);
	const at = (p: number) => chances[Math.round(p * (chances.length - 1))];
	return [at(0.1), at(0.9)];
}

export const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

// Та же система, но без преимущества: средний результат до издержек ровно 0.
export const noEdge = (results: number[]) => {
	const m = mean(results);
	return results.map((r) => r - m);
};

// Распределение из винрейта и RR: 1000 исходов +RR / −1.
export function fromWinrate(winrate: number, rr: number): number[] {
	const wins = Math.round(winrate * 1000);
	return Array.from({ length: 1000 }, (_, i) => (i < wins ? rr : -1));
}

// Попытки до первого прохождения, если каждую новую покупать заново.
export function attempts(pass: number): { average: number; for90: number } | null {
	if (pass <= 0) return null;
	return { average: 1 / pass, for90: pass >= 1 ? 1 : Math.max(1, Math.ceil(Math.log(0.1) / Math.log(1 - pass))) };
}

// Сколько полных убытков подряд помещается в лимит, не нарушая его.
export const lossesThatFit = (limit: number, risk: number, cost: number) => Math.floor(limit / (risk * (1 + cost)) + EPS);

// «1.5 -1 0,8R; −1» → числа. Разделители: пробел, перенос строки, «;». Запятая внутри числа считается десятичной.
export function parseR(text: string): { values: number[]; skipped: number } {
	const values: number[] = [];
	let skipped = 0;
	for (const raw of text.replace(/[−–—]/g, '-').split(/[\s;]+/)) {
		const token = raw.replace(/^,+|,+$/g, '');
		if (!token) continue;
		// «1,-1,2»: здесь запятая точно разделитель
		const parts = /,[+-]|,.*,/.test(token) ? token.split(',') : [token];
		for (const part of parts) {
			const m = part.match(/^([+-]?\d*[.,]?\d+)[rR]?$/);
			const v = m ? parseFloat(m[1].replace(',', '.')) : NaN;
			if (Number.isFinite(v) && Math.abs(v) <= 100) values.push(v);
			else skipped++;
		}
	}
	return { values, skipped };
}
