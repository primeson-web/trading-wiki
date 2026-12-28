// Вопрос дня: какой вопрос сегодня, текст, варианты и разбор. Свечи настоящие, их вырезает tools/questions.mjs.
// Чистые функции, без DOM. Проверка: tests/question.test.ts. Направление рынка здесь никогда не спрашивают: ответ всегда виден на графике или считается.
import { byId } from './instruments.ts';

export const KINDS = ['size', 'stop', 'plan', 'news', 'reward', 'prop', 'gap'] as const;
export type Kind = (typeof KINDS)[number];
export interface Bar { t: number; o: number; h: number; l: number; c: number }
/** Одна ситуация. Цены в целых единицах инструмента (пипс, цент), время в минутах терминала (Нью-Йорк + 7 ч). */
export interface Raw { p: string; tf: number; t: number; /** Подряд по свечам: сдвиг времени в свечах, открытие от прошлого закрытия, тень вверх, тень вниз, тело. */ c: number[];
	/** Сколько свечей видно до ответа. */ n: number; d: 1 | -1; e: number; s: number; g?: number; /** Порядок вариантов. */ o: number[]; x?: Record<string, number | string> }
export interface Level { v: number; label: string; role: 'entry' | 'stop' | 'target' | 'pick'; /** Номер варианта, если уровень и есть вариант. */ opt?: number }
export interface Option { t: string; ok: boolean; why: string }
export interface Link { href: string; t: string }
export interface Question { kind: Kind; raw: Raw; bars: Bar[]; n: number; text: string; rules: string[]; ask: string; options: Option[]; levels: Level[]; after: string; place: string; read: Link; tool: Link }

export const THEMES: Record<Kind, { name: string; day: string; read: Link; tool: Link }> = {
	size: { name: 'Объём', day: 'Пн', read: { href: '/wiki/risk/position-size/', t: 'Как рассчитать размер позиции' }, tool: { href: '/tools/position-size/', t: 'Посчитать свою сделку' } },
	stop: { name: 'Стоп', day: 'Вт', read: { href: '/wiki/orders/stop-loss/', t: 'Стоп-лосс' }, tool: { href: '/tools/trainer/', t: 'Ещё ситуации в тренажёре' } },
	plan: { name: 'План', day: 'Ср', read: { href: '/wiki/psychology/trading-plan/', t: 'Торговый план' }, tool: { href: '/tools/mistake-cost/', t: 'Во что обходится нарушенный план' } },
	news: { name: 'Новость', day: 'Чт', read: { href: '/wiki/analysis/economic-calendar/', t: 'Экономический календарь' }, tool: { href: '/tools/market-map/', t: 'Эта новость на карте рынка' } },
	reward: { name: 'Счёт в R', day: 'Пт', read: { href: '/wiki/risk/r-multiple/', t: 'Что такое R' }, tool: { href: '/tools/monte-carlo/', t: 'Проверить систему на серии сделок' } },
	prop: { name: 'Лимит', day: 'Сб', read: { href: '/wiki/prop/challenge-rules/', t: 'Типичные правила челленджей' }, tool: { href: '/tools/challenge-check/', t: 'Готов ли ты к челленджу' } },
	gap: { name: 'Гэп', day: 'Вс', read: { href: '/wiki/orders/slippage-gap/', t: 'Проскальзывание и гэп' }, tool: { href: '/game/', t: 'Пройти выходные в игре' } },
};

// ---------- Единицы ----------
interface Unit { size: number; dec: number; kind: 'pip' | 'usd' | 'pt' }
export function unitOf(pair: string): Unit {
	const id = pair.replace(/19$/, '');
	if (id === 'XAUUSD') return { size: 0.1, dec: 1, kind: 'usd' };
	if (id === 'XAGUSD') return { size: 0.01, dec: 2, kind: 'usd' };
	if (id === 'US500' || id === 'EU50') return { size: 0.1, dec: 1, kind: 'pt' };
	if (['NAS100', 'GER40', 'US30'].includes(id)) return { size: 1, dec: 0, kind: 'pt' };
	return id.endsWith('JPY') ? { size: 0.01, dec: 2, kind: 'pip' } : { size: 0.0001, dec: 4, kind: 'pip' };
}
const num = (x: number, d = 2) => x.toLocaleString('ru-RU', { maximumFractionDigits: d }).replace('-', '−');
export const plural = (n: number, one: string, few: string, many: string) => { const a = Math.abs(n) % 10, b = Math.abs(n) % 100; return !Number.isInteger(n) ? few : a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };
export const priceOf = (pair: string, v: number) => { const u = unitOf(pair); return (v * u.size).toLocaleString('ru-RU', { minimumFractionDigits: u.dec, maximumFractionDigits: u.dec }); };
export function distOf(pair: string, v: number) {
	const u = unitOf(pair), x = +(v * (u.kind === 'pip' ? 1 : u.size)).toFixed(2);
	return u.kind === 'usd' ? `$${Number.isInteger(x) ? num(x) : x.toFixed(2).replace('.', ',')}` : u.kind === 'pip' ? `${num(x)} ${plural(x, 'пипс', 'пипса', 'пипсов')}` : `${num(x)} ${plural(x, 'пункт', 'пункта', 'пунктов')}`;
}
const usd = (x: number) => `${x < 0 ? '−\u2060' : ''}$${num(Math.abs(x), 0)}`;
const inR = (x: number) => `${x > 0 ? '+' : ''}${num(x, 1)}R`;
/** Единица цены на 1 лот: у пар к доллару пипс это $10, у золота десять центов на 100 унций тоже $10. */
export const PER_LOT = 10;

const pad = (n: number) => String(n).padStart(2, '0');
const nyDate = (t: number) => new Date((t - 420) * 60000);
/** Время по Нью-Йорку. */
export const clock = (t: number) => { const d = nyDate(t); return `${d.getUTCHours()}:${pad(d.getUTCMinutes())}`; };
const dateText = (t: number) => nyDate(t).toLocaleDateString('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', ' года');
const TF: Record<number, string> = { 5: 'пять минут', 15: '15 минут', 30: 'полчаса', 60: 'час' };

// ---------- Свечи ----------
export function pack(bars: Bar[], tf: number): number[] {
	let t = bars[0].t - tf, c = bars[0].o; const out: number[] = [];
	for (const b of bars) { const top = Math.max(b.o, b.c), low = Math.min(b.o, b.c); out.push((b.t - t) / tf, b.o - c, b.h - top, low - b.l, b.c - b.o); t = b.t; c = b.c; }
	return out;
}
/** first: открытие первой свечи. */
export function unpack(c: number[], t0: number, tf: number, first: number): Bar[] {
	const out: Bar[] = []; let t = t0 - tf, p = first;
	for (let i = 0; i < c.length; i += 5) { t += c[i] * tf; const o = p + c[i + 1], x = o + c[i + 4]; out.push({ t, o, h: Math.max(o, x) + c[i + 2], l: Math.min(o, x) - c[i + 3], c: x }); p = x; }
	return out;
}
export const average = (bars: Bar[]) => Math.max(1, Math.round(bars.reduce((a, b) => a + b.h - b.l, 0) / bars.length));
/** Худшая цена для сделки, пока она открыта. */
export const worst = (bars: Bar[], d: 1 | -1) => (d > 0 ? Math.min(...bars.map((b) => b.l)) : Math.max(...bars.map((b) => b.h)));
/** Что задело первым после ответа. */
export function outcome(bars: Bar[], d: 1 | -1, stop: number, target?: number): 'stop' | 'target' | null {
	for (const b of bars) { if (d > 0 ? b.l <= stop : b.h >= stop) return 'stop'; if (target !== undefined && (d > 0 ? b.h >= target : b.l <= target)) return 'target'; }
	return null;
}
export const lotsFor = (balance: number, risk: number, dist: number) => Math.floor((balance * risk) / 100 / (dist * PER_LOT) * 100 + 1e-9) / 100;
export const NEWS: Record<string, string> = { cpi: 'CPI, инфляция в США', nfp: 'Nonfarm, рынок труда США', 'rate-USD': 'решение ФРС по ставке', 'rate-EUR': 'решение ЕЦБ по ставке', 'rate-GBP': 'решение Банка Англии по ставке' };

// ---------- Вопросы ----------
type Draft = Pick<Question, 'text' | 'ask' | 'after'> & { rules?: string[]; levels: Level[]; /** Первый вариант верный, порядок потом меняет raw.o. */ options: Omit<Option, 'ok'>[] };
const buy = (d: number) => (d > 0 ? 'Покупка' : 'Продажа');
const tail = 'Одна сделка ничего не доказывает: смотри на решение, а не на итог.';
const fate = (x: 'stop' | 'target' | null) => (x === 'stop' ? 'Дальше цена дошла до стопа. ' : x === 'target' ? 'Дальше цена дошла до цели. ' : 'На этом отрезке цена не дошла ни до стопа, ни до цели. ');

const DRAFTS: Record<Kind, (r: Raw, bars: Bar[], name: string) => Draft> = {
	size(r, bars) {
		const x = r.x as { bal: number; risk: number }, dist = Math.abs(r.e - r.s), lots = lotsFor(x.bal, x.risk, dist), money = (x.bal * x.risk) / 100, gold = r.p.startsWith('XAU'), D = distOf(r.p, dist);
		return {
			text: `${buy(r.d)}, вход и стоп уже выбраны по графику. Счёт ${usd(x.bal)}, риск на сделку ${num(x.risk)}%. ${gold ? 'В одном лоте 100 унций, движение на $1 это $100.' : 'Один пипс на 1 лот стоит $10.'}`,
			ask: 'Какой объём взять?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }, { v: r.s, label: 'стоп', role: 'stop' }],
			options: [
				{ t: `${num(lots)} лота`, why: `До стопа ${D}, на 1 лот это ${usd(dist * PER_LOT)}. Рисковать можно ${usd(money)}. Делим и округляем вниз: ${num(lots)} лота.` },
				{ t: `${num(lots * 2)} лота`, why: `Это двойной риск. До стопа ${D}, и по нему уйдёт ${usd(lots * 2 * dist * PER_LOT)} вместо ${usd(money)}.` },
				{ t: '1 лот, стоп же ограничит убыток', why: `Стоп ограничит, но суммой ${usd(dist * PER_LOT)}. Это ${num((dist * PER_LOT) / x.bal * 100, 1)}% счёта, а не ${num(x.risk)}%.` },
			],
			after: `${{ stop: `Дальше цена дошла до стопа. С верным объёмом это ${usd(-lots * dist * PER_LOT)}, как и решили заранее.`, none: `На этом отрезке стоп цел. Объём посчитан до входа, поэтому худший случай был известен сразу.` }[outcome(bars.slice(r.n), r.d, r.s) ? 'stop' : 'none']}`,
		};
	},
	stop(r, bars) {
		const x = r.x as { near: number; third: number; far: number }, low = r.d > 0 ? 'минимум' : 'максимум', side = r.d > 0 ? 'под минимумом' : 'над максимумом', avg = average(bars.slice(0, r.n)), later = bars.slice(r.n);
		const at = [r.s, x.near, x.third], hit = at.map((v) => outcome(later, r.d, v) === 'stop');
		return {
			text: `Цена отошла от ${low}а, и ты решил ${r.d > 0 ? 'купить' : 'продать'} по последней цене. Идея простая: ${low} устоит. Средняя свеча здесь ${distOf(r.p, avg)}.`,
			ask: 'Какой стоп соответствует этой идее?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }, ...at.map((v, i) => ({ v, label: '', role: 'pick' as const, opt: i }))],
			options: [
				{ t: `${side[0].toUpperCase()}${side.slice(1)}, с запасом`, why: `Если цена пришла сюда, ${low} не устоял и идеи больше нет. Запас в полсвечи нужен для уколов и спреда.` },
				{ t: 'Рядом со входом', why: `До него ${distOf(r.p, Math.abs(r.e - x.near))}, а обычная свеча проходит ${distOf(r.p, avg)}. Такой стоп снимет шум, пока идея ещё жива.` },
				x.far ? { t: `Намного дальше ${low}а`, why: `Идея сломается гораздо раньше. Убыток до этого места будет лишним, а объём придётся взять меньше.` }
					: { t: `Ровно на ${low}е`, why: `Место почти верное, но без запаса. Цена часто чуть заходит за ${low} и возвращается.` },
			],
			after: hit[0] ? `Дальше цена дошла и до верного стопа. Так бывает: он не спасает от убытка, а делает его заранее известным.` : hit[1] ? 'Стоп рядом со входом цена сняла, а верный остался цел. Но в другой день может выйти наоборот, поэтому место выбирают по идее.' : 'На этом отрезке ни один из стопов не понадобился. Место стопа выбирают до того, как это станет известно.',
		};
	},
	plan(r, bars, name) {
		const x = r.x as { bad: string; ev?: string; at?: number }, S = Math.abs(r.e - r.s), T = Math.abs(r.g! - r.e), avg = average(bars.slice(0, r.n)), now = bars[r.n - 1].t + r.tf, rr = T / S;
		const all = [
			{ id: 'ok', t: 'Ничего, сделка по плану', why: x.bad === 'ok' ? `До цели ${num(rr, 1)}R, стоп ${distOf(r.p, S)} при средней свече ${distOf(r.p, avg)}${x.ev ? `, до новости больше часа` : ', новостей из правила сегодня нет'}. Все три правила соблюдены.` : 'Одно правило всё-таки нарушено.' },
			{ id: 'rr', t: 'Цель слишком близко', why: x.bad === 'rr' ? `До стопа ${distOf(r.p, S)}, до цели ${distOf(r.p, T)}. Это ${num(rr, 1)}R, а план просит не меньше 2R.` : `До стопа ${distOf(r.p, S)}, до цели ${distOf(r.p, T)}. Это ${num(rr, 1)}R, цель правилу подходит.` },
			{ id: 'stop', t: 'Стоп слишком короткий', why: x.bad === 'stop' ? `До стопа ${distOf(r.p, S)}, а средняя свеча проходит ${distOf(r.p, avg)}. Такой стоп снимет обычный шум.` : `До стопа ${distOf(r.p, S)}, средняя свеча ${distOf(r.p, avg)}. Стоп правилу подходит.` },
			{ id: 'news', t: 'Скоро важная новость', why: x.bad === 'news' ? `Сейчас ${clock(now)}, новость в ${clock(x.at!)}. Осталось ${x.at! - now} минут, а план просит не меньше часа.` : x.ev ? `Сейчас ${clock(now)}, новость в ${clock(x.at!)}. Больше часа в запасе, правило соблюдено.` : 'В календаре на сегодня нет новостей из правила.' },
		];
		const options = [all.find((o) => o.id === x.bad)!, ...all.filter((o) => o.id !== x.bad)].map(({ t, why }) => ({ t, why }));
		return {
			text: `${buy(r.d)}, ${name}. Средняя свеча на графике ${distOf(r.p, avg)}. Сейчас ${clock(now)} по Нью-Йорку. ${x.ev ? `В календаре на сегодня: ${clock(x.at!)}, ${NEWS[x.ev]}.` : 'CPI, Nonfarm и решений по ставке сегодня нет.'}`,
			rules: ['Цель не ближе 2R', 'Стоп не меньше средней свечи', 'До CPI, Nonfarm и решений по ставке больше часа'],
			ask: 'Что здесь нарушает план?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }, { v: r.s, label: 'стоп', role: 'stop' }, { v: r.g!, label: 'цель', role: 'target' }],
			options,
			after: fate(outcome(bars.slice(r.n), r.d, r.s, r.g)) + (x.bad === 'ok' ? tail : 'Сделка вне плана остаётся ошибкой при любом итоге.'),
		};
	},
	news(r, bars) {
		const x = r.x as { ev: string; i: number; next?: number; wrong: number }, b = bars[x.i], range = b.h - b.l, S = r.s, k = range / S, calm = average(bars.slice(0, x.i)), body = Math.abs(b.c - b.o), T = (v: number) => (v < 0.95 ? 'Меньше одного' : `Около ${num(v, 1)}`);
		return {
			text: `Скоро снова выйдет ${NEWS[x.ev]}. На графике прошлый раз: новость вышла в ${clock(b.t)} по Нью-Йорку. Твой обычный стоп ${distOf(r.p, S)}.`,
			ask: 'Сколько таких стопов прошла свеча новости?',
			levels: [],
			options: [
				{ t: T(k), why: `От минимума до максимума ${distOf(r.p, range)} за пять минут. Делим на ${distOf(r.p, S)}. Обычная свеча до новости проходила ${distOf(r.p, calm)}.` },
				{ t: T(body / S), why: `Так выходит, если мерить от открытия до закрытия. Стоп задевает и тень, поэтому смотрят на минимум и максимум: ${distOf(r.p, range)}.` },
				{ t: T(x.wrong), why: `Посмотри на цены свечи новости: минимум ${priceOf(r.p, b.l)}, максимум ${priceOf(r.p, b.h)}. Между ними ${distOf(r.p, range)}.` },
			],
			after: `${x.next ? `В следующий раз та же новость дала за пять минут ${distOf(r.p, x.next)}. ` : ''}Прошлый раз не говорит, каким будет новый. Он показывает, хватит ли твоего стопа на такой ход.`,
		};
	},
	reward(r, bars, name) {
		const S = Math.abs(r.e - r.s);
		if (r.g !== undefined) {
			const T = Math.abs(r.g - r.e), k = T / S, be = Math.round(100 / (1 + k));
			return {
				text: `${buy(r.d)}, ${name}. Вход, стоп и цель стоят на графике. Издержки пока не считаем.`,
				ask: 'Сколько R в цели и сколько сделок из ста должны дойти до неё, чтобы выйти в ноль?',
				levels: [{ v: r.e, label: 'вход', role: 'entry' }, { v: r.s, label: 'стоп', role: 'stop' }, { v: r.g, label: 'цель', role: 'target' }],
				options: [
					{ t: `${num(k, 1)}R, около ${be}`, why: `До цели ${distOf(r.p, T)}, до стопа ${distOf(r.p, S)}: это ${num(k, 1)}R. В ноль выводит 1 / (1 + ${num(k, 1)}), то есть ${be} из 100. Со спредом нужно чуть больше.` },
					{ t: `${num(k, 1)}R, около ${100 - be}`, why: `R верный, а доля перевёрнута. Чем дальше цель, тем меньше прибыльных сделок нужно: здесь ${be} из 100.` },
					{ t: `${num(1 / k, 1)}R, около ${100 - be}`, why: `Здесь стоп поделён на цель. Нужно наоборот: ${distOf(r.p, T)} делим на ${distOf(r.p, S)}, это ${num(k, 1)}R.` },
				],
				after: fate(outcome(bars.slice(r.n), r.d, r.s, r.g)) + tail,
			};
		}
		const now = bars[r.n - 1].c, v = (r.d * (now - r.e)) / S;
		return {
			text: `${buy(r.d)}, ${name}. Сделка открыта, вход и стоп отмечены на графике. Стоп не двигали.`,
			ask: 'Где сделка сейчас, если считать в R?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }, { v: r.s, label: 'стоп', role: 'stop' }, { v: now, label: 'сейчас', role: 'pick' }],
			options: [
				{ t: inR(v), why: `От входа до стопа ${distOf(r.p, S)}, это 1R. Цена ушла от входа на ${distOf(r.p, Math.abs(now - r.e))} ${v > 0 ? 'в твою сторону' : 'против тебя'}.` },
				{ t: inR(-v), why: `Размер верный, а знак нет. Это ${r.d > 0 ? 'покупка: она в плюсе, когда цена выше входа' : 'продажа: она в плюсе, когда цена ниже входа'}.` },
				{ t: inR(v + 1), why: `Так выходит, если мерить от стопа. R считают от входа: ${distOf(r.p, Math.abs(now - r.e))} делим на ${distOf(r.p, S)}.` },
			],
			after: `${outcome(bars.slice(r.n), r.d, r.s) ? 'Дальше цена дошла до стопа, сделка закрылась на −1R.' : `Через ${bars.length - r.n} ${plural(bars.length - r.n, 'свечу', 'свечи', 'свечей')} сделка была на ${inR((r.d * (bars.at(-1)!.c - r.e)) / S)}.`} В R удобно сравнивать сделки с разным объёмом.`,
		};
	},
	prop(r, bars, name) {
		const x = r.x as { lots: number; i: number; bal: number }, limit = x.bal * 0.05, w = worst(bars.slice(x.i + 1, r.n), r.d), low = Math.abs(r.e - w) * x.lots * PER_LOT, now = r.d * (bars[r.n - 1].c - r.e) * x.lots * PER_LOT, broken = low >= limit;
		const calc = `Худшая цена ${priceOf(r.p, w)}, это ${distOf(r.p, Math.abs(r.e - w))} от входа. На ${num(x.lots)} лота выходит ${usd(-low)}`;
		const no = { t: `Нарушен: был момент хуже ${usd(-limit)}`, why: broken ? `${calc}, больше лимита ${usd(limit)}. Неважно, что потом цена вернулась.` : `Проверь самую дальнюю тень после входа: ${priceOf(r.p, w)}. До лимита оттуда ещё есть запас.` };
		const yes = { t: `Цел: даже в худшей точке меньше ${usd(limit)}`, why: broken ? 'Смотри на тени свечей, а не только на закрытия: одна из них ушла дальше лимита.' : `${calc}. До лимита ${usd(limit)} не дошло. Спред и комиссию здесь не считаем, в жизни они съедят часть запаса.` };
		return {
			text: `Проп-счёт ${usd(x.bal)}, дневной лимит 5% по средствам, это ${usd(limit)} от баланса на начало дня. ${buy(r.d)}, ${name}, ${num(x.lots)} лота. Вход отмечен, других сделок сегодня нет, и сделка ещё открыта.`,
			ask: 'Что с дневным лимитом?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }],
			options: [broken ? no : yes, broken ? yes : no, { t: `Цел: сейчас сделка ${now < 0 ? usd(now) : `+${usd(now)}`}`, why: 'Текущей цены мало. Лимит по средствам считает и то, что было в моменте.' }],
			after: `${broken ? 'Попытка уже закончена, что бы цена ни сделала дальше.' : 'Лимит цел, но новый начнётся только завтра.'} Правила у фирм разные: часть считает по балансу. Проверяй до покупки.`,
		};
	},
	gap(r, bars, name) {
		const x = r.x as { i: number }, S = Math.abs(r.e - r.s), open = bars[x.i].o, k = Math.abs(open - r.e) / S;
		return {
			text: `${buy(r.d)}, ${name}. Сделка осталась на выходные, стоп стоял. После выходных рынок открылся сразу за ним. Издержки не считаем.`,
			ask: 'Какой убыток получился?',
			levels: [{ v: r.e, label: 'вход', role: 'entry' }, { v: r.s, label: 'стоп', role: 'stop' }],
			options: [
				{ t: inR(-k), why: `Между пятницей и открытием сделок не было. Стоп исполнился по первой цене, ${priceOf(r.p, open)}. От входа до неё ${distOf(r.p, Math.abs(open - r.e))}, а 1R это ${distOf(r.p, S)}.` },
				{ t: '−1R, для этого и нужен стоп', why: `Цены ${priceOf(r.p, r.s)} на открытии уже не было. Обычный стоп исполняется по первой доступной, здесь это ${priceOf(r.p, open)}.` },
				{ t: 'Никакого, стоп не сработал', why: 'Стоп срабатывает, как только рынок открылся за ним. Меняется только цена исполнения.' },
			],
			after: 'Такое бывает не каждые выходные. Но размер гэпа заранее неизвестен, поэтому перед пятницей решают, стоит ли держать сделку.',
		};
	},
};

export function build(kind: Kind, raw: Raw): Question {
	const bars = unpack(raw.c, raw.t, raw.tf, raw.x?.first as number), ins = byId(raw.p)!, th = THEMES[kind], d = DRAFTS[kind](raw, bars, ins.name);
	const options = raw.o.map((i) => ({ ...d.options[i], ok: i === 0 })), names = 'ABCD';
	if (kind === 'stop') options.forEach((o, i) => { o.t = `${names[i]}: ${o.t[0].toLowerCase()}${o.t.slice(1)}`; });
	const levels = d.levels.map((l) => (l.opt === undefined ? l : { ...l, opt: raw.o.indexOf(l.opt), label: names[raw.o.indexOf(l.opt)] }));
	return { kind, raw, bars, n: raw.n, text: d.text, rules: d.rules ?? [], ask: d.ask, options, levels, after: d.after, place: `Это ${ins.name === 'Золото' || ins.name === 'Серебро' ? ins.name.toLowerCase() : ins.name}, ${dateText(bars[raw.n - 1].t)}. Одна свеча это ${TF[raw.tf]}.`, read: th.read, tool: th.tool };
}

// ---------- Календарь вопросов ----------
export const KEY = 'pfx-daily';
/** Понедельник, с которого идёт счёт. */
const START = Date.UTC(2026, 11, 28) / 864e5;
export const dayNo = (day: string) => Date.parse(`${day}T00:00:00Z`) / 864e5 - START;
export const dayOf = (no: number) => new Date((no + START) * 864e5).toISOString().slice(0, 10);
const mod = (a: number, b: number) => ((a % b) + b) % b;
/** Тема дня недели и номер недели: у каждой темы свой список вопросов. */
export const slot = (day: string): { kind: Kind; week: number } => { const n = dayNo(day); return { kind: KINDS[mod(n, 7)], week: Math.floor(n / 7) }; };
export const pickOf = (list: Raw[], week: number) => list[mod(week, list.length)];

/** Ответ: номер варианта, верно ли, отвечен ли в свой день. */
export type Answer = [choice: number, ok: 0 | 1, live: 0 | 1];
const DATE = /^\d{4}-\d\d-\d\d$/;
export function answers(store: Pick<Storage, 'getItem'>): Record<string, Answer> {
	let d: unknown; try { d = JSON.parse(store.getItem(KEY) ?? 'null'); } catch { return {}; }
	if (!d || typeof d !== 'object' || Array.isArray(d)) return {};
	return Object.fromEntries(Object.entries(d).filter(([k, v]) => DATE.test(k) && Array.isArray(v) && v.length === 3 && Number.isInteger(v[0]) && v[0] >= 0 && v[0] < 4 && v.slice(1).every((x) => x === 0 || x === 1))) as Record<string, Answer>;
}
/** Дней подряд с ответом в свой день. Сегодняшний ещё можно успеть, поэтому он серию не рвёт. */
export function streak(all: Record<string, Answer>, today: string) {
	let n = dayNo(today), s = 0; if (!all[today]?.[2]) n--;
	while (all[dayOf(n)]?.[2]) { s++; n--; }
	return s;
}
/** Для паспорта: сколько вопросов отвечено в свой день и сколько из них верно. */
export function score(all: Record<string, Answer>) { const live = Object.values(all).filter((a) => a[2]); return { days: live.length, right: live.filter((a) => a[1]).length }; }
