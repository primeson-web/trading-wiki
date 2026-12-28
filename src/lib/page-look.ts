// 3D-предмет в шапке: по странице или по разделу вики. Используют PageTitle.astro и tools/og.mjs.
const LOOK: Record<string, string> = {
	basics: 'book', markets: 'ingots', orders: 'key', risk: 'vault', analysis: 'lens', economy: 'armillary', why: 'compass', psychology: 'stones', prop: 'king',
	start: 'compass', glossary: 'book', track: 'galton', about: 'coin', tools: 'weights',
	'tools/challenge-check': 'king', 'tools/trainer': 'pawn', 'tools/prop-balance': 'scales', 'tools/position-size': 'weights', 'tools/monte-carlo': 'die', 'tools/drawdown': 'steps', 'tools/market-map': 'armillary',
};
export const lookOf = (id: string, section?: string): string | undefined => LOOK[id] ?? LOOK[section ?? id.match(/^wiki\/([^/]+)/)?.[1] ?? ''];
