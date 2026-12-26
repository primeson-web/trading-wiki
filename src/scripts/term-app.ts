// Что окна терминала знают друг о друге: партия, рабочее место, общие действия.
import type { Engine, Save, Size } from '../lib/engine';
import type { ChartType, Use } from '../lib/indicators';
import type { Times } from '../lib/clock';
import type { Tf } from '../lib/replay';

export interface PaneCfg { pair: string; tf: Tf; type: ChartType; inds: Use[]; mode: 'lin' | 'log' | 'pct'; invert: boolean }
/** Заготовка заявки. sl и tp в долях: стоп в обычных размахах свечи или в пунктах, цели в R. */
export interface Preset { name: string; size: Size; sl: { k: 'atr' | 'pips'; v: number } | null; tps: { r: number; share: number }[]; be: number | null; tags: string[] }
export const LAYOUTS = [['1', 'Один', 1], ['2v', 'Два рядом', 2], ['2h', 'Два друг над другом', 2], ['3', 'Большой и два', 3], ['3v', 'Три рядом', 3], ['4', 'Четыре', 4], ['6', 'Шесть', 6], ['8', 'Восемь', 8]] as const;
export type LayoutId = (typeof LAYOUTS)[number][0];
export const countOf = (id: LayoutId) => LAYOUTS.find((x) => x[0] === id)![2];
export type PanelId = 'order' | 'watch' | 'objects' | 'journal' | 'news' | 'plan';
/** Рабочее место: всё, что не относится к самой партии. Хранится отдельно и общее для всех партий. */
export interface Ws {
	v: 1; layout: LayoutId; panes: PaneCfg[]; favTf: Tf[]; favTools: string[]; favGo: string[];
	sync: { symbol: boolean; tf: boolean; cross: boolean; time: boolean };
	step: Tf | 'sync'; speed: number; right: PanelId | null; bottom: boolean; bottomH: number; tab: 'pos' | 'ord' | 'hist' | 'acc';
	one: { open: boolean; edit: boolean; close: boolean }; hideBal: boolean; hidePos: boolean; hideInd: boolean; hideDraw: boolean;
	zone: string; times: Times; skip: number; light: boolean; presets: Preset[]; preset: number; saved: { name: string; layout: LayoutId; panes: PaneCfg[] }[];
	plan: string[]; tags: string[]; stop: { trade: boolean; news: boolean }; bar: { x: number; y: number } | null; news: { big: boolean; mine: boolean; chart: boolean };
}
export interface App {
	root: HTMLElement;
	E(): Engine; g(): Save; ws: Ws;
	/** Сохранить рабочее место. */
	keep(): void; store(): void; refresh(): void; toast(text: string, kind?: string): void;
	pair(): string; name(pair: string): string; digits(pair: string): number;
	/** Обычный размах свечи в активном окне. */
	range(): number;
	/** Даты спрятаны: партия на незнакомом отрезке. */
	blind(): boolean;
	when(t: number, long?: boolean): string;
	panel(id: PanelId | null): void; goTo(pair: string, t: number): void; pause(): void; shot(small?: boolean): Promise<string>;
	ding(k: 'open' | 'win' | 'loss'): void;
}
