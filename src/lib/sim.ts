// Монте-Карло серий сделок. Упрощённая модель: сделки независимы, выигрыш ровно +RR,
// проигрыш ровно −1R, минус издержки cost в R на каждую сделку. Риск в % от текущего баланса.

export interface SimParams {
	winrate: number; // 0..1
	rr: number; // средний выигрыш в R
	risk: number; // доля счёта на сделку, 0.01 = 1%
	cost?: number; // спред, комиссия и своп на сделку в R
	trades: number;
	traders: number;
	seed?: number;
	ruin?: number; // порог «разорения» как просадка от старта, 0.5 = −50%
}

export interface SimResult {
	paths: Float32Array[]; // equity, старт = 1
	finals: number[];
	maxDD: number[];
	stats: {
		profitable: number; // доля трейдеров в плюсе
		median: number; // медианный итог, множитель
		p5: number;
		p95: number;
		medianDD: number;
		worstDD: number;
		ruined: number; // доля, у кого просадка от старта достигала порога
		expectancyR: number; // теоретическое ожидание в R
		maxLosingStreakMedian: number;
	};
}

export function mulberry32(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const q = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];

export function simulate(p: SimParams): SimResult {
	const rnd = mulberry32(p.seed ?? 42);
	const cost = p.cost ?? 0;
	const ruinLevel = 1 - (p.ruin ?? 0.5);
	const paths: Float32Array[] = [];
	const finals: number[] = [];
	const maxDD: number[] = [];
	const streaks: number[] = [];
	let ruined = 0;
	for (let i = 0; i < p.traders; i++) {
		const path = new Float32Array(p.trades + 1);
		let eq = 1, peak = 1, dd = 0, streak = 0, maxStreak = 0, wasRuined = false;
		path[0] = 1;
		for (let t = 1; t <= p.trades; t++) {
			const win = rnd() < p.winrate;
			eq *= 1 + p.risk * ((win ? p.rr : -1) - cost);
			if (win) streak = 0; else maxStreak = Math.max(maxStreak, ++streak);
			if (eq > peak) peak = eq;
			dd = Math.max(dd, 1 - eq / peak);
			if (eq <= ruinLevel) wasRuined = true;
			path[t] = eq;
		}
		if (wasRuined) ruined++;
		paths.push(path);
		finals.push(eq);
		maxDD.push(dd);
		streaks.push(maxStreak);
	}
	const sf = [...finals].sort((a, b) => a - b);
	const sd = [...maxDD].sort((a, b) => a - b);
	const ss = [...streaks].sort((a, b) => a - b);
	return {
		paths, finals, maxDD,
		stats: {
			profitable: finals.filter((f) => f > 1).length / p.traders,
			median: q(sf, 0.5), p5: q(sf, 0.05), p95: q(sf, 0.95),
			medianDD: q(sd, 0.5), worstDD: sd[sd.length - 1],
			ruined: ruined / p.traders,
			expectancyR: p.winrate * p.rr - (1 - p.winrate) - cost,
			maxLosingStreakMedian: q(ss, 0.5),
		},
	};
}

// Вероятность хотя бы одной серии из n убытков подряд за trades сделок. Точный расчёт по состояниям серии.
export function streakChance(n: number, winrate: number, trades: number): number {
	if (n <= 0) return 1;
	if (n > trades) return 0;
	let state = new Float64Array(n); // state[k]: сейчас k убытков подряд, серии из n ещё не было
	state[0] = 1;
	let hit = 0;
	for (let t = 0; t < trades; t++) {
		const next = new Float64Array(n);
		for (let k = 0; k < n; k++) {
			next[0] += state[k] * winrate;
			if (k + 1 === n) hit += state[k] * (1 - winrate); else next[k + 1] += state[k] * (1 - winrate);
		}
		state = next;
	}
	return hit;
}

export const pct = (x: number, d = 0) => `${(x * 100).toFixed(d).replace('.', ',')}%`;
export const signedPct = (mult: number) => {
	const v = (mult - 1) * 100;
	return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(0)}%`;
};
