import test from 'node:test';
import assert from 'node:assert/strict';
import { tuner } from '../src/scripts/quality.ts';

/** Гоняет кадры: cost(доля) даёт длительность кадра в секундах */
const play = (cost: (k: number) => number, frames = 600) => {
	const seen: number[] = []; let k = 1;
	const tune = tuner((x) => { k = x; seen.push(+x.toFixed(2)); });
	for (let i = 0; i < frames; i++) tune(cost(k));
	return seen;
};

test('плавная страница остаётся чёткой', () => assert.deepEqual(play(() => 1 / 60), []));

test('режим энергосбережения айфона: 30 кадров при любом размере, чёткость возвращается', () => assert.deepEqual(play(() => 1 / 30), [0.7, 1]));

test('медленная видеокарта: картинка мельче, пока это помогает', () => {
	assert.deepEqual(play((k) => Math.max(1 / 60, 0.034 * k * k)), [0.7]);
	assert.deepEqual(play((k) => Math.max(1 / 60, 0.08 * k * k)), [0.7, 0.49]);
});
