// Сцены в статьях: что можно двигать, что получается и какие высоты рисовать (рисует src/scripts/stage.js).
// Одни и те же расчёты работают при сборке страницы и в браузере.
export type Tone = 'down' | 'up' | 'amber';
export type Values = Record<string, number>;
export interface Input { name: string; label: string; min: number; max: number; step: number; value: number; show: (x: number) => string }
export interface Result {
	/** Две главные цифры: подпись, значение, цвет */
	big: [string, string, Tone][];
	/** Подписи внутри сцены: ключ → крупно и мелко */
	labels: Record<string, [string, string]>;
	text: string;
	/** Числа для сцены */
	stage: Record<string, number | number[]>;
}
export interface Scene {
	title: string;
	inputs: Input[];
	presets: { a: string; b: string; set: Values }[];
	calc: (v: Values, seed: number) => Result;
	/** Можно ли перемешать порядок сделок */
	shuffle?: string;
	/** Калькулятор ниже в статье, куда переносятся цифры: селектор и поля */
	tool?: { at: string; fields: (v: Values) => Record<string, number | string> };
}

const NB = '\u00a0';
const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export const money = (x: number) => '$' + Math.round(x).toString().replace(/\B(?=(\d{3})+$)/g, NB);
const signR = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(round(x)) + 'R';

export const TRADES = 20;
/** Порядок исходов: ровно wins прибыльных из TRADES, seed меняет только очередь */
export function order(wins: number, seed: number): boolean[] {
	let s = 7919 * (seed + 1);
	const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
	const a = Array.from({ length: TRADES }, (_, i) => i < wins);
	for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
	return a;
}

const lot = (x: number) => (x === 1 ? '1 лот' : `${x} лота`);

const BALANCE = 10000, PIP = 10, FIXED = 0.4;

export const SCENES: Record<string, Scene> = {
	// Просадка: яма и подъём
	pit: {
		title: 'Просадка и восстановление',
		inputs: [{ name: 'd', label: 'Просадка', min: 5, max: 80, step: 1, value: 30, show: (x) => `${x}%` }],
		presets: [10, 20, 30, 50].map((d) => ({ a: `−${d}%`, b: `+${round((d / (100 - d)) * 100)}%`, set: { d } })),
		calc: ({ d }) => ({
			big: [['Упал на', `${d}%`, 'down'], ['Чтобы вернуться, нужно', `+${round((d / (100 - d)) * 100)}%`, 'up']],
			labels: { loss: ['−' + money(BALANCE * d / 100), 'потерял'], left: [money(BALANCE * (1 - d / 100)), 'осталось'], need: ['+' + money(BALANCE * d / 100), 'надо вернуть'] },
			text: 'Высота ямы и подъёма одна и та же. Но процент подъёма считают от того, что осталось под ногами, а осталось меньше.',
			stage: { d: d / 100 },
		}),
		tool: { at: '[data-ddcalc]', fields: ({ d }) => ({ dd: d }) },
	},

	// Размер позиции: площадь камня это риск
	size: {
		title: 'Стоп и объём',
		inputs: [
			{ name: 'stop', label: 'Стоп', min: 10, max: 80, step: 1, value: 25, show: (x) => `${x} пипсов` },
			{ name: 'risk', label: 'Риск на сделку', min: 0.5, max: 2, step: 0.25, value: 1, show: (x) => `${x}%` },
		],
		presets: [10, 25, 50, 80].map((stop) => ({ a: `стоп ${stop}`, b: lot(lotsFor(stop, 1)), set: { stop, risk: 1 } })),
		calc: ({ stop, risk }) => {
			const lots = lotsFor(stop, risk), loss = lots * stop * PIP, fixed = FIXED * stop * PIP;
			return {
				big: [['Объём', lot(lots), 'amber'], ['Если сработает стоп', '−' + money(loss), 'down']],
				labels: { stop: [`${stop} пипсов`, 'стоп'], lots: [lot(lots), 'объём'], fixed: ['−' + money(fixed), `при ${FIXED} лота всегда`] },
				text: `Высота камня это стоп, ширина это объём, площадь это деньги под риском. Стоп длиннее, камень уже, а площадь та же. Пустой контур показывает, что было бы с постоянными ${FIXED} лота. Счёт ${money(BALANCE)}, EUR/USD.`,
				stage: { stop, lots, fixed: FIXED },
			};
		},
		tool: { at: '[data-poscalc]', fields: ({ stop, risk }) => ({ inst: 'EURUSD', bal: BALANCE, stop, risk }) },
	},

	// Винрейт и RR: двадцать сделок одним графиком
	series: {
		title: 'Двадцать сделок подряд',
		inputs: [
			{ name: 'w', label: 'Винрейт', min: 20, max: 80, step: 5, value: 40, show: (x) => `${x}%` },
			{ name: 'rr', label: 'Риск/прибыль', min: 0.4, max: 4, step: 0.1, value: 2, show: (x) => `1:${round(x)}` },
		],
		presets: ([[30, 3], [40, 2], [50, 1], [70, 0.4]] as const).map(([w, rr]) => ({ a: `${w}%`, b: `1:${rr}`, set: { w, rr } })),
		shuffle: 'Перемешать сделки',
		calc: ({ w, rr }, seed) => {
			const wins = Math.round((TRADES * w) / 100), path = [0];
			for (const ok of order(wins, seed)) path.push(round(path[path.length - 1] + (ok ? rr : -1), 4));
			const end = round(path[TRADES]), need = 100 / (1 + rr);
			let peak = 0, dip = 0;
			for (const p of path) { peak = Math.max(peak, p); dip = Math.max(dip, peak - p); }
			const verdict = end > 0 ? 'Связка в плюсе' : end < 0 ? 'Связка теряет деньги' : 'Связка выходит в ноль';
			return {
				big: [['Итог 20 сделок', signR(end), end > 0 ? 'up' : end < 0 ? 'down' : 'amber'], ['Безубыточный винрейт', `${round(need)}%`, 'amber']],
				labels: { start: ['0R', 'старт'], end: [signR(end), 'итог'] },
				text: `${verdict}: ${wins} по +${round(rr)}R и ${TRADES - wins} по −1R. По пути счёт проседал на ${round(dip)}R. Перемешай сделки: итог останется, а дорога к нему изменится. Расходы не учтены.`,
				stage: { path },
			};
		},
		tool: { at: '[data-simtool]', fields: ({ w, rr }) => ({ w, rr }) },
	},

	// Маржа: средства против залога
	margin: {
		title: 'Средства и залог',
		inputs: [
			{ name: 'loss', label: 'Сделка в минусе на', min: 0, max: 950, step: 10, value: 300, show: (x) => money(x) },
			{ name: 'm', label: 'Залог под сделку', min: 100, max: 800, step: 50, value: 500, show: (x) => money(x) },
		],
		presets: [0, 300, 500, 750].map((loss) => ({ a: loss ? '−' + money(loss) : 'вход', b: `${Math.round(((1000 - loss) / 500) * 100)}%`, set: { loss, m: 500 } })),
		calc: ({ loss, m }) => {
			const max = 1000 - m / 2, out = loss >= max, real = Math.min(loss, max), eq = 1000 - real, level = Math.round((eq / m) * 100);
			const state: [string, Tone] = out ? ['Стоп-аут', 'down'] : level <= 100 ? ['Маржин-колл', 'amber'] : ['Открыта', 'up'];
			return {
				big: [['Уровень маржи', `${level}%`, state[1]], ['Сделка', state[0], state[1]]],
				labels: { loss: ['−' + money(real), 'минус'], eq: [money(eq), 'средства'], m: [money(m), 'залог'], out: [money(m / 2), 'стоп-аут'] },
				text: out
					? `Средства упали до половины залога, и брокер закрыл сделку сам. На счёте осталось ${money(eq)} из ${money(1000)}. Стоп-лосс закрыл бы её раньше и там, где решил ты.`
					: `Сделку закроют, когда средства опустятся до половины залога, это ${money(m / 2)}. До этого ещё ${money(max - real)}. Пороги 100% и 50% взяты для примера, у брокеров они разные.`,
				stage: { eq: eq / 1000, m: m / 1000, out: out ? 1 : 0 },
			};
		},
	},
};

/** Объём в лотах, округление вниз до 0.01, как в калькуляторе */
export function lotsFor(stop: number, risk: number) {
	return Math.floor(((BALANCE * risk) / 100 / (stop * PIP)) * 100 + 1e-9) / 100;
}
