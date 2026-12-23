// Инструменты игры: как называются и какие новости их касаются. Котировки: src/data/m5.json.
export interface Instrument { id: string; name: string; note: string; cur: string[]; main?: boolean }
const fx = (id: string, note: string, main = false): Instrument => ({ id, name: `${id.slice(0, 3)}/${id.slice(3)}`, note, cur: ['USD', id.slice(0, 3), id.slice(3)], main });
export const INSTRUMENTS: Instrument[] = [
	fx('EURUSD', 'Евро к доллару', true),
	{ id: 'XAUUSD', name: 'Золото', note: 'XAU/USD', cur: ['USD'], main: true },
	{ id: 'US500', name: 'SPX 500', note: '500 крупных компаний США', cur: ['USD'], main: true },
	{ id: 'NAS100', name: 'NAS 100', note: '100 компаний биржи Nasdaq', cur: ['USD'], main: true },
	{ id: 'GER40', name: 'GER 40', note: 'Крупнейшие компании Германии', cur: ['USD', 'EUR'], main: true },
	{ id: 'EU50', name: 'EU 50', note: '50 компаний еврозоны', cur: ['USD', 'EUR'], main: true },
	fx('GBPUSD', 'Фунт к доллару'), fx('USDJPY', 'Доллар к иене'), fx('AUDUSD', 'Австралийский доллар к доллару США'), fx('EURCHF', 'Евро к франку'), fx('EURCAD', 'Евро к канадскому доллару'),
];
export const byId = (id: string) => INSTRUMENTS.find((x) => x.id === id);
