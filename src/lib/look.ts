// Внешний вид графика игры: цвета, толщина свечей, угол камеры. Хранится в браузере игрока.
export interface Look {
	bg: string;
	grid: string;
	showGrid: boolean;
	up: string; down: string;
	wickUp: string; wickDown: string;
	/** Граница тела. */
	edges: boolean;
	edgeUp: string; edgeDown: string;
	/** Ширина тела, доля места свечи. */
	body: number;
	/** Туман будущего и стена «сейчас» в 3D. */
	fx: boolean;
	/** Поворот и наклон сцены в 3D, градусы. null: камера сама чуть покачивается. */
	turn: number | null;
	tilt: number;
}
const theme = (bg: string, grid: string, up: string, down: string, more: Partial<Look> = {}): Look =>
	({ bg, grid, showGrid: true, up, down, wickUp: up, wickDown: down, edges: false, edgeUp: up, edgeDown: down, body: 0.68, fx: true, turn: null, tilt: 5, ...more });
export const THEMES: { id: string; name: string; look: Look }[] = [
	{ id: 'neon', name: 'Неон', look: theme('#05070b', '#131d29', '#19d38f', '#ff4d5e') },
	{ id: 'graphite', name: 'Графит', look: theme('#16181d', '#262a32', '#4bb58f', '#dd5f6c') },
	{ id: 'paper', name: 'Бумага', look: theme('#f5f2ea', '#ddd8ca', '#2a8f62', '#c9463f') },
	{ id: 'ink', name: 'Чернила', look: theme('#ffffff', '#e4e7ec', '#ffffff', '#1b2430', { wickUp: '#1b2430', wickDown: '#1b2430', edges: true, edgeUp: '#1b2430', edgeDown: '#1b2430' }) },
	{ id: 'mono', name: 'Моно', look: theme('#0c0d10', '#1d2026', '#0c0d10', '#c9d1dc', { wickUp: '#c9d1dc', edges: true, edgeUp: '#c9d1dc', edgeDown: '#c9d1dc' }) },
	{ id: 'ocean', name: 'Океан', look: theme('#061522', '#10283b', '#6fd6ff', '#2f62c9') },
	{ id: 'sunset', name: 'Закат', look: theme('#1a1022', '#2e1f3b', '#ffb86b', '#a65cf0') },
	{ id: 'blind', name: 'Синий и оранжевый', look: theme('#0a0e14', '#18222e', '#4aa3ff', '#ff9f40') },
];
export const NEON = THEMES[0].look;
/** Яркость фона: 0 чёрный, 1 белый. */
export function light(hex: string) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b; }
/** Каким текстом писать поверх цвета. */
export const inkOn = (hex: string) => (light(hex) > 0.5 ? '#05070b' : '#ffffff');
const COLOR = ['bg', 'grid', 'up', 'down', 'wickUp', 'wickDown', 'edgeUp', 'edgeDown'] as const;
export type ColorKey = (typeof COLOR)[number];
export const samePaint = (a: Look, b: Look) => COLOR.every((k) => a[k] === b[k]) && a.edges === b.edges;
/** Запись из браузера могла устареть или испортиться. */
export function fixLook(raw: unknown): Look {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Look>, out: Look = { ...NEON };
	for (const k of COLOR) if (typeof r[k] === 'string' && /^#[0-9a-f]{6}$/i.test(r[k])) out[k] = r[k].toLowerCase();
	for (const k of ['showGrid', 'edges', 'fx'] as const) if (typeof r[k] === 'boolean') out[k] = r[k];
	const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
	out.body = num(r.body, 0.3, 0.95, 0.68); out.tilt = num(r.tilt, 0, 45, 5);
	out.turn = typeof r.turn === 'number' ? num(r.turn, -45, 45, 0) : null;
	return out;
}
