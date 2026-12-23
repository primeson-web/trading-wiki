// Размер позиции. Счёт в долларах. Размер контракта у золота и индексов зависит от брокера, его можно поменять.
export interface Instrument {
	id: string;
	name: string;
	group: string;
	kind: 'fx' | 'metal' | 'index' | 'custom';
	unit: number; // цена одной единицы расстояния: пипс, доллар, пункт
	contract: number; // единиц актива в 1 лоте
	quote: string; // валюта цены
}
const fx = (id: string, group: string): Instrument => ({
	id, group, name: `${id.slice(0, 3)}/${id.slice(3)}`, kind: 'fx', contract: 100000,
	quote: id.slice(3), unit: id.endsWith('JPY') ? 0.01 : 0.0001,
});
const index = (id: string, name: string, quote: string): Instrument => ({ id, name, group: 'Индексы', kind: 'index', unit: 1, contract: 1, quote });

export const INSTRUMENTS: Instrument[] = [
	...['EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF', 'USDCAD'].map((x) => fx(x, 'Главные пары')),
	...['EURJPY', 'GBPJPY', 'EURGBP', 'EURCHF', 'EURCAD'].map((x) => fx(x, 'Кросс-курсы')),
	{ id: 'XAUUSD', name: 'Золото (XAU/USD)', group: 'Металлы', kind: 'metal', unit: 1, contract: 100, quote: 'USD' },
	index('US500', 'S&P 500', 'USD'), index('NAS100', 'NASDAQ 100', 'USD'), index('GER40', 'DAX 40', 'EUR'), index('EU50', 'EURO STOXX 50', 'EUR'),
	{ id: 'custom', name: 'Другой инструмент', group: 'Своё', kind: 'custom', unit: 1, contract: 1, quote: 'USD' },
];
export const instrument = (id: string) => INSTRUMENTS.find((x) => x.id === id) ?? INSTRUMENTS[0];

/** Как подписан курс, который нужен для перевода в доллары, и примерное значение. null = не нужен. */
export function rateFor(quote: string): { pair: string; typical: number; invert: boolean } | null {
	if (quote === 'USD') return null;
	const direct: Record<string, number> = { EUR: 1.1, GBP: 1.3 }; // валюта к доллару
	const inverse: Record<string, number> = { JPY: 150, CHF: 0.85, CAD: 1.38 }; // доллар к валюте
	return quote in direct ? { pair: `${quote}/USD`, typical: direct[quote], invert: false } : { pair: `USD/${quote}`, typical: inverse[quote], invert: true };
}

/** Сколько долларов стоит единица валюты цены. */
export const toUsd = (quote: string, rate: number) => {
	const r = rateFor(quote);
	return r ? (r.invert ? 1 / rate : rate) : 1;
};

export interface SizeInput {
	balance: number;
	risk: number; // доля счёта
	dist: number; // стоп в единицах расстояния
	unitValue: number; // долларов за единицу расстояния на 1 лот
	commission: number; // за 1 лот туда и обратно
	step: number;
}
export function sizeFor(p: SizeInput) {
	const money = p.balance * p.risk;
	const perLot = p.dist * p.unitValue + p.commission;
	const steps = Math.floor(money / perLot / p.step + 1e-9);
	const lots = steps * p.step;
	return { money, lots, loss: lots * perLot, minLoss: p.step * perLot };
}

/** Направление и расстояния из цен. Ошибка текстом, если стоп или цель не с той стороны. */
export function fromPrices(entry: number, stop: number, target: number | null, unit: number) {
	if (!(entry > 0) || !(stop > 0)) return 'Впиши цену входа и стопа.';
	if (entry === stop) return 'Стоп совпадает с входом.';
	const long = stop < entry;
	if (target !== null && (long ? target <= entry : target >= entry)) return `Стоп ${long ? 'ниже' : 'выше'} входа, значит это ${long ? 'покупка' : 'продажа'}. Цель должна быть ${long ? 'выше' : 'ниже'} входа.`;
	return { long, stop: Math.abs(entry - stop) / unit, target: target === null ? null : Math.abs(target - entry) / unit };
}
