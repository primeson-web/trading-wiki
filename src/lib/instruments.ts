// Инструменты игры: как называются и какие новости их касаются. Котировки: src/data/m5.json.
export interface Instrument { id: string; name: string; note: string; cur: string[]; main?: boolean;
	/** Второй архив того же инструмента, за другой год. Новая игра берёт любой из двух. */
	also?: string }
const fx = (id: string, note: string, also = false, main = false): Instrument => ({ id, also: also ? `${id}19` : undefined, name: `${id.slice(0, 3)}/${id.slice(3)}`, note, cur: ['USD', id.slice(0, 3), id.slice(3)], main });
export const INSTRUMENTS: Instrument[] = [
	fx('EURUSD', 'Евро к доллару', true, true),
	{ id: 'XAUUSD', name: 'Золото', note: 'XAU/USD', cur: ['USD'], main: true },
	{ id: 'US500', name: 'SPX 500', note: '500 крупных компаний США', cur: ['USD'], main: true },
	{ id: 'NAS100', name: 'NAS 100', note: '100 компаний биржи Nasdaq', cur: ['USD'], main: true },
	{ id: 'GER40', name: 'GER 40', note: 'Крупнейшие компании Германии', cur: ['USD', 'EUR'], main: true },
	{ id: 'EU50', name: 'EU 50', note: '50 компаний еврозоны', cur: ['USD', 'EUR'], main: true },
	fx('GBPUSD', 'Фунт к доллару', true), fx('USDJPY', 'Доллар к иене', true), fx('GBPJPY', 'Фунт к иене'), fx('AUDUSD', 'Австралийский доллар к доллару США', true), fx('USDCAD', 'Доллар к канадскому доллару'), fx('EURJPY', 'Евро к иене'),
	fx('EURCHF', 'Евро к франку', true), fx('EURCAD', 'Евро к канадскому доллару', true),
	{ id: 'XAGUSD', name: 'Серебро', note: 'XAG/USD', cur: ['USD'] },
	{ id: 'US30', name: 'US 30', note: '30 крупных компаний США', cur: ['USD'] },
];
export const byId = (id: string) => INSTRUMENTS.find((x) => x.id === id || x.also === id);
