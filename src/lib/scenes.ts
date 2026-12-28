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
	/** С каких чисел сцена начинает, пока до неё не долистали */
	rest?: Partial<Result['stage']>;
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

const pips = (x: number) => { const n = Math.abs(x) % 100, k = n % 10; return `${x} ${n > 10 && n < 15 ? 'пипсов' : k === 1 ? 'пипс' : k > 1 && k < 5 ? 'пипса' : 'пипсов'}`; };
const sign = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x);
const moved = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + pips(Math.abs(x));
const price = (base: number, p: number) => (base + p / 10000).toFixed(4);
const pct = (x: number) => (x > 0.995 ? 'почти 100%' : x < 0.01 ? 'меньше 1%' : `${Math.round(x * 100)}%`);
const random = (seed: number) => { let s = 48271 * (seed + 3); return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** Шанс встретить хотя бы одну серию из k убытков подряд за n независимых сделок */
export function streakChance(win: number, k: number, n = 100) {
	const run = Array(k).fill(0); run[0] = 1; let hit = 0;
	for (let i = 0; i < n; i++) {
		const all = run.reduce((a, b) => a + b, 0); hit += run[k - 1] * (1 - win);
		for (let j = k - 1; j > 0; j--) run[j] = run[j - 1] * (1 - win);
		run[0] = all * win;
	}
	return hit;
}
/** Условный рынок для трейлинга, в пипсах от входа. Нулевой ведёт себя как в таблице статьи, остальные случайные */
const TRAIL = [0, 6, -4, 8, 15, 9, 20, 14, 26, 35, 28, 40, 50, 41, 46, 33, 24, 30, 15, 5, -8];
export function market(seed: number) {
	if (!seed) return TRAIL;
	const r = random(seed), drift = [2.4, -1.2, 1.2][seed % 3], out = [0];
	for (let i = 0; i < TRADES; i++) out.push(Math.max(-70, Math.min(70, Math.round(out[i] + drift + (r() - 0.5) * 24))));
	return out;
}
/** Стоп идёт за ценой на расстоянии d. line: где стоял стоп на каждой свече, out: на какой свече закрылась сделка */
export function trail(path: number[], d: number, follow = true) {
	const line: number[] = []; let stop = -d, out = 0;
	for (let i = 0; i < TRADES; i++) {
		line.push(stop);
		if (!out && path[i + 1] <= stop) out = i + 1;
		if (!out && follow) stop = Math.max(stop, path[i + 1] - d);
	}
	return { line, hit: out > 0, out: out || TRADES, end: out ? line[out - 1] : path[TRADES] };
}
/** Цена качается, а потом идёт по идее. В каждом третьем случае идея неверная */
const SWING = [0, 0.2, -0.3, 0.3, -0.2, -0.7, -0.3, -1, -0.5, 0.2, -0.3, 0.4, 0, 0.5, 0.1, 0.5, 0, 0.4, 0.1, 0.4, 0.2];
export function swing(noise: number, seed: number) {
	const r = random(seed), wrong = seed % 3 === 2;
	return SWING.map((w, i) => Math.round((seed && i ? (r() - 0.55) * 1.8 : w) * noise + (wrong ? -2.6 * i : Math.max(0, i - 7) * 4)));
}
/** Закрытия: 15 свечей истории, спокойный подъём, прыжок на 60 пипсов (пример из статьи), дальше цена стоит наверху */
const JUMP = [-44, -38, -46, -40, -36, -45, -39, -42, -37, -43, -38, -44, -40, -46, -42, -45, -39, -43, -41, -38, -44, -40, -30, -20, -10, 0, 60, 58, 63, 59, 62, 57, 61, 60];
export const mean = (n: number, at: number) => JUMP.slice(at - n + 1, at + 1).reduce((a, b) => a + b, 0) / n;

const BALANCE = 10000, PIP = 10, FIXED = 0.4;

export const SCENES: Record<string, Scene> = {
	// Просадка: яма и подъём
	pit: {
		title: 'Просадка и восстановление',
		rest: { d: 0.02 },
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
		rest: { eq: 1 },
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
				labels: { loss: [(real ? '−' : '') + money(real), 'минус'], eq: [money(eq), 'средства'], m: [money(m), 'залог'], out: [money(m / 2), 'стоп-аут'] },
				text: out
					? `Средства упали до половины залога, и брокер закрыл сделку сам. На счёте осталось ${money(eq)} из ${money(1000)}. Стоп-лосс закрыл бы её раньше и там, где решил ты.`
					: `Сделку закроют, когда средства опустятся до половины залога, это ${money(m / 2)}. До этого ещё ${money(max - real)}. Пороги 100% и 50% взяты для примера, у брокеров они разные.`,
				stage: { eq: eq / 1000, m: m / 1000, out: out ? 1 : 0 },
			};
		},
	},

	// Одна свеча крупно
	candle: {
		title: 'Собери свечу',
		inputs: [
			{ name: 'c', label: 'Закрытие от открытия', min: -30, max: 30, step: 1, value: 20, show: (x) => (x ? `${sign(x)} п.` : 'там же') },
			{ name: 'up', label: 'Тень сверху', min: 0, max: 30, step: 1, value: 5, show: (x) => `${x} п.` },
			{ name: 'dn', label: 'Тень снизу', min: 0, max: 30, step: 1, value: 10, show: (x) => `${x} п.` },
		],
		presets: [{ a: 'из', b: 'примера', set: { c: 20, up: 5, dn: 10 } }, { a: 'идёт', b: 'вниз', set: { c: -28, up: 3, dn: 4 } }, { a: 'борьба', b: 'ничья', set: { c: 2, up: 18, dn: 20 } }, { a: 'снизу', b: 'вернули', set: { c: 6, up: 2, dn: 28 } }],
		calc: ({ c, up, dn }) => {
			const all = Math.abs(c) + up + dn, part = (x: number) => (all ? x / all : 0), side = c > 0 ? 'вверх' : 'вниз';
			const what = !all ? 'Цена не сдвинулась.' : part(Math.abs(c)) >= 0.55 ? `Большое тело: уверенное движение ${side}.` : part(dn) >= 0.6 ? 'Длинная тень снизу: вниз сходили, но не удержались.' : part(up) >= 0.6 ? 'Длинная тень сверху: вверх сходили, но не удержались.' : part(Math.abs(c)) <= 0.25 ? 'Маленькое тело и длинные тени: боролись, но никто не победил.' : `Цена закрылась ${c > 0 ? 'выше' : 'ниже'} открытия, но часть пути отдала.`;
			return {
				big: [['Тело', c ? pips(Math.abs(c)) : 'нет', c > 0 ? 'up' : c < 0 ? 'down' : 'amber'], ['Весь ход', pips(all), 'amber']],
				labels: { open: [price(1.085, 0), 'открытие'], close: [price(1.085, c), 'закрытие'], high: [price(1.085, Math.max(0, c) + up), 'максимум'], low: [price(1.085, Math.min(0, c) - dn), 'минимум'] },
				text: `${what} Это рассказ о прошлом, а не сигнал: где свеча появилась, важнее её формы.`,
				stage: { o: 0, c, h: Math.max(0, c) + up, l: Math.min(0, c) - dn, level: 0 },
			};
		},
		rest: { c: 1, h: 2, l: -2 },
	},

	// Та же свеча у уровня
	breakout: {
		title: 'Пробой или выглянул',
		inputs: [
			{ name: 'h', label: 'Вышла за уровень на', min: 5, max: 40, step: 1, value: 15, show: pips },
			{ name: 'c', label: 'Закрылась от уровня', min: -25, max: 40, step: 1, value: -10, show: (x) => `${sign(x)} п.` },
		],
		presets: [{ a: 'пример', b: 'ложный', set: { h: 15, c: -10 } }, { a: 'только', b: 'выглянула', set: { h: 38, c: -4 } }, { a: 'на самой', b: 'грани', set: { h: 20, c: 2 } }, { a: 'осталась', b: 'за уровнем', set: { h: 30, c: 26 } }],
		calc: ({ h, c }) => {
			const top = Math.max(h, c), over = c > 0, now = c - 5;
			return {
				big: [['Свеча закрылась', over ? 'Над уровнем' : 'Под уровнем', over ? 'up' : 'down'], ['Купил сразу по 1.2725', now ? `${sign(now)} п.` : 'В нуле', now > 0 ? 'up' : now < 0 ? 'down' : 'amber']],
				labels: { high: [price(1.272, top), 'максимум'], close: [price(1.272, c), 'закрытие'], level: ['1.2720', 'уровень'] },
				text: !over ? 'Цена выглянула и зашла обратно. Кто ждал закрытия часа над уровнем, в сделку не вошёл и ничего не потерял.' : c < 8 ? 'Закрылась над уровнем, но еле-еле. Такой пробой легко отменяет следующая свеча.' : `Закрылась за уровнем. Кто ждал закрытия, входит по ${price(1.272, c)}: спокойнее, но на ${pips(now)} дороже. Гарантии и тут нет.`,
				stage: { o: -18, c, h: top, l: Math.min(c, -18) - 4, level: 1 },
			};
		},
		rest: { c: -15, h: -12 },
	},

	// Стоп идёт за ценой
	trail: {
		title: 'Трейлинг-стоп идёт за ценой',
		inputs: [{ name: 'd', label: 'Расстояние до стопа', min: 5, max: 50, step: 1, value: 20, show: pips }],
		presets: [10, 20, 30, 40].map((d) => ({ a: `${d} п.`, b: `${sign(trail(TRAIL, d).end)} п.`, set: { d } })),
		shuffle: 'Другой рынок',
		calc: ({ d }, seed) => {
			const path = market(seed), t = trail(path, d), plain = trail(path, d, false), top = Math.max(...path.slice(0, t.out + 1));
			return {
				big: [[t.hit ? 'Сделка закрыта' : 'Сделка открыта', t.end ? `${sign(t.end)} п.` : 'В ноль', t.end > 0 ? 'up' : t.end < 0 ? 'down' : 'amber'], ['Лучшее, что было', `${sign(top)} п.`, 'amber']],
				labels: { start: ['вход', 'покупка'], end: [`${sign(t.end)} п.`, t.hit ? 'сработал стоп' : 'ещё открыта'], stop: [pips(d), 'стоп за ценой'] },
				text: `${t.hit && t.out <= 5 ? 'Цена просто вдохнула, а стоп уже закрыл сделку. ' : ''}С обычным стопом, который стоит на месте, вышло бы ${plain.end ? moved(plain.end) : 'в ноль'}. Нажми «Другой рынок»: лучшего расстояния для всех случаев нет. Расходы не учтены.`,
				stage: { path, line: t.line, out: t.out },
			};
		},
	},

	// Стоп внутри обычного колебания
	sweep: {
		title: 'Стоп и дыхание рынка',
		inputs: [
			{ name: 'stop', label: 'Стоп', min: 5, max: 45, step: 1, value: 8, show: pips },
			{ name: 'noise', label: 'Обычное колебание', min: 5, max: 25, step: 1, value: 15, show: pips },
		],
		presets: [8, 14, 20, 30].map((stop) => ({ a: `стоп ${stop}`, b: lot(lotsFor(stop, 1)), set: { stop, noise: 15 } })),
		shuffle: 'Другой рынок',
		calc: ({ stop, noise }, seed) => {
			const path = swing(noise, seed), t = trail(path, stop, false), last = path[TRADES];
			return {
				big: [['Сделка', t.hit ? 'Выбило' : 'Дожила', t.hit ? 'down' : 'up'], ['Объём при риске 1%', lot(lotsFor(stop, 1)), 'amber']],
				labels: { start: ['вход', 'покупка'], end: [`${sign(t.end)} п.`, t.hit ? 'стоп' : 'сейчас'], stop: [`−${stop} п.`, 'стоп'] },
				text: t.hit ? (last > 5 ? `Цена задела стоп и ушла вверх, до ${moved(last)}. Это не охота: стоп стоял внутри обычного колебания.` : last < -stop ? 'Здесь идея была неверной, и стоп спас: дальше цена ушла ещё ниже. Такие случаи быстро забываются.' : 'Цена задела стоп и вернулась ко входу. Так бывает, это обычный убыток.') : `Стоп стоит далеко, и ${last > 0 ? 'шум его не достал' : 'сделка ещё жива, хотя пока в минусе'}. Объём меньше, риск в деньгах тот же: до $100 со счёта ${money(BALANCE)}.`,
				stage: { path, line: t.line, out: t.out },
			};
		},
	},

	// Скользящая средняя догоняет цену
	lag: {
		title: 'Средняя опаздывает',
		inputs: [
			{ name: 'n', label: 'Средняя за', min: 3, max: 15, step: 1, value: 5, show: (x) => `${x} свечей`.replace(/^([34]) свечей/, '$1 свечи') },
			{ name: 'go', label: 'Прошло после прыжка', min: 1, max: 8, step: 1, value: 1, show: (x) => (x === 1 ? '1 свеча' : x < 5 ? `${x} свечи` : `${x} свечей`) },
		],
		presets: [[5, 1], [5, 3], [5, 5], [15, 5]].map(([n, go]) => ({ a: `средняя ${n}`, b: go === 1 ? 'сразу' : `через ${go}`, set: { n, go } })),
		calc: ({ n, go }) => {
			const last = 25 + go, from = 13, was = mean(n, 25), now = mean(n, last), dp = JUMP[last], dm = Math.round(now - was);
			return {
				big: [['Цена ушла на', `${sign(dp)} п.`, 'up'], ['Средняя отстаёт на', dp - now > 3 ? pips(Math.round(dp - now)) : 'Догнала', dp - now > 3 ? 'amber' : 'up']],
				labels: { end: [price(1.083, dp), 'цена'], stop: [price(1.083, Math.round(now)), 'средняя'] },
				text: `${go === 1 ? `Цена прыгнула на ${pips(dp)}, а средняя поднялась на ${dm}: в неё входят старые свечи.` : dp - now > 3 ? 'В среднюю всё ещё входят старые свечи, поэтому она ниже цены.' : 'Средняя догнала цену, но движение давно случилось.'} Чем длиннее средняя, тем она спокойнее и тем сильнее опаздывает.`,
				stage: { path: JUMP.slice(from, from + TRADES + 1), line: Array.from({ length: TRADES }, (_, i) => mean(n, from + 1 + i)), out: last - from },
			};
		},
	},

	// Рынок открылся ниже стопа
	gap: {
		title: 'Гэп через стоп',
		inputs: [
			{ name: 'stop', label: 'Стоп', min: 5, max: 60, step: 1, value: 25, show: pips },
			{ name: 'gap', label: 'Открылся ниже на', min: 0, max: 100, step: 1, value: 50, show: pips },
		],
		presets: [[25, 10], [25, 50], [50, 50], [5, 50]].map(([stop, gap]) => ({ a: `стоп ${stop}`, b: `гэп ${gap}`, set: { stop, gap } })),
		calc: ({ stop, gap }) => {
			const lots = lotsFor(stop, 1), hit = gap >= stop, r = round(gap / stop, 1), cash = lots * gap * PIP;
			return {
				big: [['По плану стоп', '−1R', 'amber'], ['Вышло', hit ? `−${r}R` : 'Стоп цел', hit && gap > stop ? 'down' : hit ? 'amber' : 'up']],
				labels: { entry: ['1.0850', 'вход, пятница'], stop: [price(1.085, -stop), 'стоп'], open: [price(1.085, -gap), 'открытие, понедельник'] },
				text: !hit ? `Рынок открылся выше стопа, сделка ещё жива. Сейчас она в минусе на ${money(cash)}.` : gap === stop ? 'Рынок открылся ровно на стопе. Так бывает редко.' : `Между ценами сделок не было, и стоп сработал по первой цене понедельника. Объём ${lot(lots)}: вместо ${money(lots * stop * PIP)} потеряно ${money(cash)}. Чем короче стоп, тем больнее тот же гэп.`,
				stage: { stop, gap },
			};
		},
		rest: { gap: 0 },
	},

	// Лестница убытков
	streak: {
		title: 'Серия убытков',
		inputs: [
			{ name: 'k', label: 'Убытков подряд', min: 3, max: 12, step: 1, value: 8, show: String },
			{ name: 'risk', label: 'Риск на сделку', min: 0.5, max: 10, step: 0.5, value: 1, show: (x) => `${x}%` },
			{ name: 'w', label: 'Винрейт', min: 30, max: 70, step: 5, value: 40, show: (x) => `${x}%` },
		],
		presets: [0.5, 1, 2, 5].map((risk) => ({ a: `риск ${risk}%`, b: `−${round((1 - (1 - risk / 100) ** 8) * 100)}%`, set: { risk, k: 8, w: 40 } })),
		calc: ({ k, risk, w }) => {
			const p = streakChance(w / 100, k), left = (1 - risk / 100) ** k;
			return {
				big: [['Шанс за 100 сделок', pct(p), 'amber'], ['Счёт после серии', `−${round((1 - left) * 100)}%`, 'down']],
				labels: { start: [money(BALANCE), 'до серии'], end: [money(BALANCE * left), 'после'] },
				text: `Шанс серии зависит от винрейта, его риском не уменьшить. А глубина лестницы зависит только от риска. ${risk <= 1 ? 'Здесь ступеньки низкие: неприятно, но счёт цел.' : `Чтобы вернуться, нужно +${round((1 / left - 1) * 100)}%.`} Расчёт для независимых сделок.`,
				stage: { left: 1 - risk / 100, k },
			};
		},
		tool: { at: '[data-simtool]', fields: ({ risk, w }) => ({ risk, w }) },
		rest: { left: 1 },
	},

	// Похожие сделки складываются в одну
	corr: {
		title: 'Одна новость на все сделки',
		inputs: [
			{ name: 'n', label: 'Похожих сделок', min: 1, max: 6, step: 1, value: 3, show: String },
			{ name: 'r', label: 'Риск на каждую', min: 0.1, max: 2, step: 0.01, value: 1, show: (x) => `${x}%` },
		],
		presets: [[1, 1], [3, 1], [3, 0.33], [5, 1]].map(([n, r]) => ({ a: `${n} по`, b: `${r}%`, set: { n, r } })),
		calc: ({ n, r }) => {
			const sum = round(n * r, 2), room = round(5 - sum, 2);
			return {
				big: [['Одна новость забирает', `−${sum}%`, 'down'], ['До лимита 5%', room > 0 ? `${room}%` : 'Пробит', room > 2 ? 'up' : room > 0 ? 'amber' : 'down']],
				labels: { start: ['счёт', 'до новости'], end: [`−${sum}%`, 'после'], limit: ['−5%', 'дневной лимит'] },
				text: n === 1 ? 'Одна сделка, один риск. Добавь похожих и посмотри, куда спустится счёт.' : `${n} похожие сделки закрылись по стопу вместе. ${sum > 1.05 ? `Чтобы вместе они рисковали 1%, ставь по ${round(1 / n, 2)}% на каждую.` : 'Риск разделён, и вместе они как одна обычная сделка.'} Так бывает не всегда, но рассчитывать стоит на худшее. Лимит 5% взят для примера.`.replace(/^([56]) похожие сделки/, '$1 похожих сделок'),
				stage: { n, r },
			};
		},
		rest: { r: 0.02 },
	},

	// Стопка попыток против одной выплаты
	fee: {
		title: 'Стопка попыток',
		inputs: [
			{ name: 'cost', label: 'Одна попытка', min: 50, max: 500, step: 10, value: 100, show: money },
			{ name: 'n', label: 'До выплаты доходит', min: 2, max: 20, step: 1, value: 8, show: (x) => `1 из ${x}` },
			{ name: 'pay', label: 'Твоя выплата', min: 100, max: 3000, step: 20, value: 240, show: money },
		],
		presets: [2, 5, 8, 20].map((n) => ({ a: `1 из ${n}`, b: money(n * 100), set: { n, cost: 100, pay: 240 } })),
		calc: ({ cost, n, pay }) => {
			const all = cost * n, net = pay - all;
			return {
				big: [['Одна выплата стоит', money(all), 'down'], ['Остаётся после первой', net ? (net > 0 ? '+' : '−') + money(Math.abs(net)) : '$0', net > 0 ? 'up' : 'down']],
				labels: { all: [money(all), `попыток: ${n}`], pay: [money(pay), 'выплата'] },
				text: `Каждый камень слева это одна оплаченная попытка. Это среднее: после ${n} попыток без единой выплаты останется примерно ${Math.round((1 - 1 / n) ** n * 100)}% людей. Цифры условные.`,
				stage: { cost, n, pay },
			};
		},
		rest: { n: 1 },
	},

	// Счёт фирмы и то, что в нём можно потерять
	limit: {
		title: 'Настоящий капитал',
		inputs: [
			{ name: 'lim', label: 'Общий лимит просадки', min: 4, max: 12, step: 1, value: 10, show: (x) => `${x}%` },
			{ name: 'risk', label: 'Риск на сделку', min: 0.5, max: 2, step: 0.25, value: 1, show: (x) => `${x}%` },
		],
		presets: [[10, 1], [10, 0.5], [6, 1], [6, 2]].map(([lim, risk]) => ({ a: `лимит ${lim}%`, b: `риск ${risk}%`, set: { lim, risk } })),
		calc: ({ lim, risk }) => {
			const n = Math.floor(lim / risk + 1e-9), cap = 50000 * lim / 100, one = 50000 * risk / 100;
			return {
				big: [['Можно потерять всего', money(cap), 'amber'], ['Запас', `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'убыток' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'убытка' : 'убытков'}`, n < 8 ? 'down' : 'up']],
				labels: { all: [money(50000), 'на счёте'], cap: [money(cap), 'твой запас'], one: [money(one), 'один убыток'] },
				text: `Светлая верхушка слева и есть твой капитал, ниже счёт закроют. Справа она крупно: каждый камень это один убыток. Риск ${risk}% от счёта это ${round((one / cap) * 100)}% от того, что правда можно потерять.`,
				stage: { lim, n },
			};
		},
		rest: { n: 1 },
	},

	// Рынок сравнивает факт с ожиданием
	news: {
		title: 'Ждали и вышло',
		inputs: [
			{ name: 'exp', label: 'Ждали новых рабочих мест', min: 50, max: 350, step: 10, value: 200, show: (x) => `${x} тыс.` },
			{ name: 'fact', label: 'Вышло', min: 50, max: 350, step: 10, value: 180, show: (x) => `${x} тыс.` },
		],
		presets: [[200, 180], [120, 180], [180, 180], [250, 100]].map(([exp, fact]) => ({ a: `ждали ${exp}`, b: `вышло ${fact}`, set: { exp, fact } })),
		calc: ({ exp, fact }) => {
			const d = fact - exp, small = Math.abs(d) < 10;
			return {
				big: [['Сюрприз', d ? `${sign(d)} тыс.` : 'Нет', d > 0 ? 'up' : d < 0 ? 'down' : 'amber'], ['Доллар чаще', small ? 'Без толчка' : d > 0 ? 'Вверх' : 'Вниз', small ? 'amber' : d > 0 ? 'up' : 'down']],
				labels: { exp: [`${exp} тыс.`, 'ждали'], fact: [`${fact} тыс.`, 'вышло'], gap: [d ? `${sign(d)} тыс.` : 'ровно', 'сюрприз'] },
				text: small ? 'Вышло ровно то, что ждали. Новость уже в цене, и рынок смотрит на детали отчёта.' : `Рынок сравнил факт не с нулём, а с ожиданием. ${fact} тысяч новых мест это рост, но ${d > 0 ? 'важно, что ждали меньше' : 'ждали больше'}. Бывает и наоборот: детали отчёта могут перевернуть реакцию. Цифры условные.`,
				stage: { exp, fact },
			};
		},
	},

	// Сто трейдеров
	crowd: {
		title: 'Сто трейдеров',
		inputs: [{ name: 'p', label: 'В минусе из ста', min: 50, max: 97, step: 1, value: 74, show: String }],
		presets: [{ a: 'США, Forex', b: 'около 67', set: { p: 67 } }, { a: 'ЕС, CFD', b: 'от 74', set: { p: 74 } }, { a: 'ЕС, CFD', b: 'до 89', set: { p: 89 } }, { a: 'Бразилия', b: '97', set: { p: 97 } }],
		calc: ({ p }) => {
			const src: Record<number, string> = { 67: 'Данные CFTC: около двух третей клиентов Forex-дилеров в минусе за год.', 74: 'Данные ESMA, 2018: у разных брокеров от 74 до 89% розничных счетов на CFD теряют деньги. Здесь нижняя граница.', 89: 'Данные ESMA, 2018: у разных брокеров от 74 до 89% розничных счетов на CFD теряют деньги. Здесь верхняя граница.', 97: 'Бразилия: из тех, кто торговал фьючерсами внутри дня больше 300 дней, 97% потеряли.' };
			return {
				big: [['Потеряли', `${p} из 100`, 'down'], ['Не потеряли', String(100 - p), 'up']],
				labels: { lost: [String(p), 'в минусе'], rest: [String(100 - p), 'остальные'] },
				text: src[p] ?? 'Каждый камень это один человек. Нажми на кнопки, чтобы увидеть, что насчитали на самом деле.',
				stage: { p },
			};
		},
		rest: { p: 0 },
	},
};

/** Объём в лотах, округление вниз до 0.01, как в калькуляторе */
export function lotsFor(stop: number, risk: number) {
	return Math.floor(((BALANCE * risk) / 100 / (stop * PIP)) * 100 + 1e-9) / 100;
}
