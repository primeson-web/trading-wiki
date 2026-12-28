import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFormula } from '../src/lib/formula.ts';

test('деление становится дробью, скобки снимаются', () => {
	assert.deepEqual(parseFormula('Нужно = Просадка / (1 − Просадка)'), { name: 'Нужно', parts: [{ top: 'Просадка', bottom: '1 − Просадка' }] });
});
test('скобки внутри названия остаются', () => {
	assert.deepEqual(parseFormula('Размер (лоты) = Риск / (Стоп × Пипс (1 лот))'), { name: 'Размер (лоты)', parts: [{ top: 'Риск', bottom: 'Стоп × Пипс (1 лот)' }] });
	assert.deepEqual(parseFormula('X = (a + b) × (c + d) / e').parts, [{ top: '(a + b) × (c + d)', bottom: 'e' }]);
});
test('множитель после дроби стоит рядом с ней', () => {
	assert.deepEqual(parseFormula('Уровень = Средства (Equity) / Маржа × 100%').parts, [{ top: 'Средства (Equity)', bottom: 'Маржа' }, '× 100%']);
});
test('без деления строка не меняется', () => {
	assert.deepEqual(parseFormula('Сумма = Баланс × Риск%'), { name: 'Сумма', parts: ['Баланс × Риск%'] });
	assert.deepEqual(parseFormula('EUR/USD: 100 000 × 0.0001 = 10 USD за пипс'), { name: 'EUR/USD: 100 000 × 0.0001', parts: ['10 USD за пипс'] });
});
