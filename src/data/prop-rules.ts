// Правила фирм меняются. При обновлении сверяй цифры с источником и меняй `checked`.
// Без рейтингов и реферальных ссылок.
import type { Rules } from '../lib/challenge';

export interface Preset extends Rules {
	id: string;
	name: string;
	source: string;
	checked: string; // ISO-дата проверки
	note?: string;
}

export const PRESETS: Preset[] = [
	{
		id: 'ftmo-2',
		name: 'FTMO, 2 этапа',
		targets: [0.1, 0.05], daily: 0.05, maxLoss: 0.1, trailing: false, minDays: 4, bestDay: 0,
		source: 'https://ftmo.com/en/trading-objectives/',
		checked: '2026-12-23',
		note: 'Для части счетов Swing, купленных с 17.12.2026 в отдельных странах, цифры другие: второй этап 6%, дневной лимит 3%.',
	},
	{
		id: 'ftmo-1',
		name: 'FTMO, 1 этап',
		targets: [0.1], daily: 0.03, maxLoss: 0.1, trailing: true, minDays: 0, bestDay: 0.5,
		source: 'https://ftmo.com/en/trading-objectives/',
		checked: '2026-12-23',
		note: 'Общий лимит поднимается вслед за балансом на конец дня. Лучший день должен давать не больше половины прибыли.',
	},
	{
		id: 'fundednext-stellar-2',
		name: 'FundedNext Stellar, 2 этапа',
		targets: [0.08, 0.05], daily: 0.05, maxLoss: 0.1, trailing: false, minDays: 5, bestDay: 0,
		source: 'https://help.fundednext.com/en/articles/17255124-stellar-2-step-challenge',
		checked: '2026-12-23',
	},
];
