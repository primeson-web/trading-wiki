import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { confirm, lastFullCheck, publicFeed, retract, validate } from './prop-rules.mjs';

const make = (confirmedAt = '2026-01-01') => ({
	firms: [{ id: 'demo', name: 'Demo', programs: [{ id: 'two', name: '2-Step', source: 'https://example.com/rules', rules: [
		{ id: 'daily', label: 'Дневной лимит', value: '5%', confirmedAt },
		{ id: 'max', label: 'Общий лимит', value: '10%', confirmedAt },
	] }] }],
	changes: [],
});
const DAILY = ['demo', 'two', 'daily'];

test('изменение хранит старое, новое, источник и даты', () => {
	const d = make();
	const c = confirm(d, DAILY, '3%', '2026-01-08', { effective: '2026-01-10', affects: 'новые счета' });
	assert.deepEqual([c.from, c.to, c.source, c.previousCheck, c.foundAt, c.effective, c.affects],
		['5%', '3%', 'https://example.com/rules', '2026-01-01', '2026-01-08', '2026-01-10', 'новые счета']);
	assert.deepEqual(d.changes, [c]);
	assert.deepEqual(validate(d), []);
});

test('совпадение и лишние пробелы не дают ложного изменения', () => {
	const d = make();
	assert.equal(confirm(d, DAILY, ' 5% ', '2026-01-08'), null);
	assert.equal(d.firms[0].programs[0].rules[0].confirmedAt, '2026-01-08');
});

test('правка черновика не считается изменением правил', () => {
	const d = make(null);
	assert.equal(confirm(d, DAILY, '4%', '2026-01-08'), null);
	assert.equal(d.changes.length, 0);
});

test('несверенное не публикуется', () => {
	const d = make(null);
	assert.deepEqual(publicFeed(d).firms[0].programs, []);
	confirm(d, DAILY, '5%', '2026-01-08');
	const [firm] = publicFeed(d).firms;
	assert.deepEqual(firm.programs[0].rules.map((r) => r.id), ['daily']);
	assert.equal(firm.lastFullCheck, null);
});

test('дата сверки фирмы равна самой старой', () => {
	const d = make();
	confirm(d, DAILY, '5%', '2026-01-08');
	assert.equal(lastFullCheck(d.firms[0]), '2026-01-01');
});

test('два изменения одного правила за день получают разные id', () => {
	const d = make();
	confirm(d, DAILY, '4%', '2026-01-08');
	confirm(d, DAILY, '3%', '2026-01-08');
	assert.equal(new Set(d.changes.map((c) => c.id)).size, 2);
});

test('отзыв оставляет запись и требует причину', () => {
	const d = make();
	const c = confirm(d, DAILY, '3%', '2026-01-08');
	assert.throws(() => retract(d, c.id, '', '2026-01-09'));
	retract(d, c.id, 'опечатка', '2026-01-09');
	assert.equal(d.changes[0].retracted.reason, 'опечатка');
	const [rule] = d.firms[0].programs[0].rules;
	assert.deepEqual([rule.value, rule.confirmedAt], ['5%', '2026-01-01']);
});

test('отзыв старого изменения не трогает более новое значение', () => {
	const d = make();
	const old = confirm(d, DAILY, '4%', '2026-01-08');
	confirm(d, DAILY, '3%', '2026-01-15');
	retract(d, old.id, 'опечатка', '2026-01-16');
	assert.equal(d.firms[0].programs[0].rules[0].value, '3%');
});

test('validate ловит источник не https и плохую дату', () => {
	const d = make('2026-02-31');
	d.firms[0].programs[0].source = 'javascript:alert(1)';
	assert.equal(validate(d).length, 3);
});

test('правило без значения допустимо только до сверки', () => {
	const d = make(null);
	d.firms[0].programs[0].rules[0].value = null;
	assert.deepEqual(validate(d), []);
	assert.equal(confirm(d, DAILY, '5%', '2026-01-08'), null);
	d.firms[0].programs[0].rules[0].value = null;
	assert.equal(validate(d).length, 1);
});

test('данные сайта корректны', () => {
	assert.deepEqual(validate(JSON.parse(readFileSync(new URL('../src/data/prop-watch.json', import.meta.url)))), []);
});

test('CLI: сверка сохраняет изменение, прерванный ввод ничего не меняет', () => {
	const file = join(mkdtempSync(join(tmpdir(), 'prop-')), 'rules.json');
	const run = (input) => spawnSync(process.execPath, [new URL('./prop-watch.mjs', import.meta.url).pathname, 'check', 'demo'],
		{ input, encoding: 'utf8', env: { ...process.env, PROP_RULES_FILE: file } });
	writeFileSync(file, JSON.stringify(make()));
	const before = readFileSync(file, 'utf8');
	assert.equal(run('3%\n').status, 1);
	assert.equal(readFileSync(file, 'utf8'), before);

	const empty = make(null);
	empty.firms[0].programs[0].rules[0].value = null;
	writeFileSync(file, JSON.stringify(empty));
	assert.equal(run('\n\n').status, 0);
	const [skipped, confirmed] = JSON.parse(readFileSync(file, 'utf8')).firms[0].programs[0].rules;
	assert.deepEqual([skipped.value, skipped.confirmedAt], [null, null]);
	assert.ok(confirmed.confirmedAt);
	writeFileSync(file, before);

	const ok = run('3%\nзавтра\n2026-01-10\n\n\n');
	assert.equal(ok.status, 0, ok.stderr);
	const saved = JSON.parse(readFileSync(file, 'utf8'));
	assert.equal(saved.changes.length, 1);
	assert.equal(saved.changes[0].effective, '2026-01-10');
	assert.equal(saved.changes[0].affects, null);
});
