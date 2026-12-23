// 3D-предмет и цвет шапки: по странице или по разделу вики. Используют PageTitle.astro и tools/og.mjs.
const LOOK: Record<string, [obj: string, tone: string]> = {
	basics: ['book', 'lime'], markets: ['ingots', 'cobalt'], orders: ['stop', 'pink'], risk: ['shield', 'coral'], analysis: ['magnifier', 'cobalt'],
	economy: ['calendar', 'lime'], why: ['question', 'cobalt'], psychology: ['smile', 'pink'], prop: ['trophy', 'cobalt'],
	start: ['compass', 'lime'], glossary: ['bubble', 'pink'], track: ['flag', 'pink'], about: ['smile', 'cobalt'],
	tools: ['calculator', 'coral'], 'tools/challenge-check': ['trophy', 'lime'], 'tools/trainer': ['dumbbell', 'pink'], 'tools/prop-balance': ['coins', 'cobalt'],
	'tools/position-size': ['calculator', 'coral'], 'tools/monte-carlo': ['die', 'cobalt'], 'tools/drawdown': ['zigzag', 'lime'],
};
export const lookOf = (id: string, section?: string) => LOOK[id] ?? LOOK[section ?? id.match(/^wiki\/([^/]+)/)?.[1] ?? ''];
