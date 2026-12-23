// Счёт, как в терминале: несколько сделок сразу, маржа, своп. Чистые функции, без DOM. Тесты: tests/account.test.ts.
import { DAY, gotOf, leftOf, resultR, toDate, type Position } from './replay.ts';

/** Открытая сделка. unit: сколько долларов в 1R, base: баланс при входе, fee: накопленный своп, load: общий риск всех сделок при входе, %. */
export interface Open extends Position { pair: string; unit: number; base: number; fee: number; load: number }
export interface Quote { price: number; spread: number }
export type Quotes = (pair: string) => Quote;
export const LEVERAGE = 100;
/** Когда средств меньше половины маржи, брокер закрывает сделки сам. */
export const STOP_OUT = 0.5;

export const notional = (p: Open) => (p.unit * leftOf(p) * p.entry) / p.dist;
/** Уже на балансе: закрытые части и свопы. */
export const banked = (p: Open) => p.unit * gotOf(p) + p.fee;
export const floating = (p: Open, q: Quote) => p.unit * leftOf(p) * resultR(p, q.price, q.spread);
export const moneyOf = (p: Open, price: number, spread: number) => banked(p) + floating(p, { price, spread });

export interface Account { balance: number; equity: number; margin: number; free: number; level: number | null }
export function account(closed: number, book: Open[], quote: Quotes): Account {
	const balance = closed + book.reduce((a, p) => a + banked(p), 0), equity = balance + book.reduce((a, p) => a + floating(p, quote(p.pair)), 0);
	const margin = book.reduce((a, p) => a + notional(p), 0) / LEVERAGE;
	return { balance, equity, margin, free: equity - margin, level: margin > 0 ? equity / margin : null };
}
/** Цена, на которой средства всего счёта упадут до floor. Остальные сделки берём по их текущей цене. */
export function limitAt(p: Open, closed: number, book: Open[], quote: Quotes, floor: number): number {
	const rest = account(closed, book, quote).equity - floating(p, quote(p.pair)), room = floor - rest;
	return p.entry + p.dir * ((room / (p.unit * leftOf(p))) * p.dist + quote(p.pair).spread);
}
/** Сколько процентов баланса пропадёт, если сработают все стопы. */
export const riskNow = (book: Open[], balance: number, quote: Quotes) => (book.reduce((a, p) => a + Math.max(0, -floating(p, { price: p.stop, spread: quote(p.pair).spread })), 0) / balance) * 100;

// Ставки центральных банков, % в год: с какой даты действуют. Из их разницы и складывается своп
const RATES: Record<string, [string, number][]> = {
	USD: [['2018-12-20', 2.375], ['2019-08-01', 2.125], ['2019-09-19', 1.875], ['2019-10-31', 1.625], ['2020-03-16', 0.125]],
	EUR: [['2016-03-16', -0.4], ['2019-09-18', -0.5]], GBP: [['2018-08-02', 0.75], ['2020-03-19', 0.1], ['2021-12-16', 0.25], ['2022-02-03', 0.5]],
	JPY: [['2016-02-16', -0.1]], CHF: [['2015-01-15', -0.75]], AUD: [['2016-08-03', 1.5], ['2019-06-05', 1.25], ['2019-07-03', 1], ['2019-10-02', 0.75], ['2020-11-04', 0.1]],
	CAD: [['2018-10-24', 1.75], ['2020-03-27', 0.25], ['2022-03-02', 0.5]],
};
export function rateOf(cur: string, t: number) {
	const d = toDate(t).toISOString().slice(0, 10);
	return RATES[cur].findLast(([from]) => from <= d)?.[1] ?? RATES[cur][0][1];
}
/** Наценка брокера к разнице ставок, % в год. Условная. */
const MARKUP = { fx: 1, cfd: 2.5 };
const METALS = ['XAUUSD', 'XAGUSD'];
const isFx = (id: string) => /^[A-Z]{6}$/.test(id) && !METALS.includes(id);
/** Своп за перенос через конец дня day, в долларах. Плюс: заплатили тебе. У валют и металлов тройной в среду, у индексов в пятницу. */
export function swapOf(p: Open, id: string, day: number) {
	const t = day * DAY, week = (day + 4) % 7, triple = week === (isFx(id) || METALS.includes(id) ? 3 : 5) ? 3 : 1;
	const fx = isFx(id), own = fx ? rateOf(id.slice(0, 3), t) : 0, other = rateOf(fx ? id.slice(3) : id === 'GER40' || id === 'EU50' ? 'EUR' : 'USD', t);
	const year = p.dir * (own - other) - (fx ? MARKUP.fx : MARKUP.cfd);
	return (notional(p) * (year / 100) * triple) / 365;
}
/** Сколько лотов в таком объёме. usd: сколько долларов стоит единица базовой валюты, а у индексов единица валюты цены. */
export function lots(id: string, volume: number, price: number, usd: number) {
	const contract = id === 'XAUUSD' ? 100 * price : id === 'XAGUSD' ? 5000 * price : isFx(id) ? 100000 * usd : price * usd;
	return volume / contract;
}
