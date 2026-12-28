// 3D-предмет в шапке: по странице или по разделу вики. Используют PageTitle.astro и tools/og.mjs.
const LOOK: Record<string, string> = {
	basics: 'book', markets: 'ingots', orders: 'key', risk: 'vault', analysis: 'lens', economy: 'armillary', why: 'compass', psychology: 'stones', prop: 'king',
	start: 'compass', glossary: 'book', track: 'galton', about: 'coin', tools: 'weights', firms: 'vault',
	// Свой предмет у статьи, остальные берут предмет раздела
	'wiki/basics/currency-pair': 'scales', 'wiki/basics/pip': 'lens', 'wiki/basics/lot': 'weights', 'wiki/basics/sessions': 'armillary', 'wiki/basics/spread-commission-swap': 'coin', 'wiki/basics/leverage-margin': 'scales', 'wiki/basics/margin-call-stop-out': 'vault', 'wiki/basics/choose-broker': 'lens', 'wiki/basics/scams': 'die',
	'wiki/markets/major-currencies': 'coin', 'wiki/markets/stock-market': 'candles', 'wiki/markets/stock': 'coin', 'wiki/markets/buy-stock': 'key', 'wiki/markets/sp-500': 'weights', 'wiki/markets/nasdaq-100': 'candles', 'wiki/markets/options': 'die',
	'wiki/orders/stop-loss': 'vault', 'wiki/orders/take-profit': 'coin', 'wiki/orders/slippage-gap': 'steps', 'wiki/orders/breakeven-trailing': 'scales',
	'wiki/risk/position-size': 'weights', 'wiki/risk/r-multiple': 'coin', 'wiki/risk/risk-reward-winrate': 'scales', 'wiki/risk/drawdown': 'steps', 'wiki/risk/losing-streak': 'die', 'wiki/risk/correlation': 'stones',
	'wiki/analysis/trend-structure': 'candles', 'wiki/analysis/candlestick': 'candles', 'wiki/analysis/breakout': 'key', 'wiki/analysis/support-resistance': 'steps', 'wiki/analysis/economic-calendar': 'compass',
	'wiki/economy/fed-ecb': 'king', 'wiki/economy/ppi': 'weights', 'wiki/economy/unemployment': 'pawn', 'wiki/why/currency-basket': 'coin', 'wiki/why/good-news-drop': 'steps', 'wiki/why/stop-hunt': 'pawn', 'wiki/why/most-traders-lose': 'galton',
	'wiki/psychology/trading-journal': 'book', 'wiki/psychology/trading-plan': 'compass', 'wiki/psychology/demo-to-real': 'steps', 'wiki/prop/challenge-rules': 'pawn', 'wiki/prop/challenge-cost': 'coin',
	'tools/challenge-check': 'king', 'tools/trainer': 'pawn', 'tools/prop-balance': 'scales', 'tools/position-size': 'weights', 'tools/monte-carlo': 'die', 'tools/drawdown': 'steps', 'tools/market-map': 'armillary', 'tools/news-calendar': 'compass', 'tools/mistake-cost': 'stones', 'tools/daily-question': 'candles',
};
export const lookOf = (id: string, section?: string): string | undefined => LOOK[id] ?? LOOK[section ?? id.match(/^wiki\/([^/]+)/)?.[1] ?? ''];

/** Страница раздела вики, например wiki/risk */
export const sectionOf = (id: string): string | undefined => id.match(/^wiki\/([^/]+)$/)?.[1];
/** Статьи и страницы разделов: у них свой вид вместо стандартного */
export const ownLook = (entry: { id: string; data: { section?: string } }) => !!(entry.data.section || sectionOf(entry.id));
export const LEVEL: Record<string, string> = { beginner: 'Новичок', intermediate: 'Средний', advanced: 'Продвинутый' };
/** Время чтения: тело без разметки, ~170 слов в минуту */
export const minutesOf = (body = '') => Math.max(2, Math.round(body.replace(/^import .*$/gm, '').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length / 170));
