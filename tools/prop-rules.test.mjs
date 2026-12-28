import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, confirm, format, oldestCheck, parse, publicFeed, retract, validate } from './prop-rules.mjs';

const make = (confirmedAt = '2026-01-01') => ({
	firms: [{ id: 'demo', name: 'Demo', programs: [{
		id: 'two', name: '2-Step', source: 'https://example.com/rules', priceSource: 'https://example.com/prices', currency: 'EUR',
		rules: [{ id: 'daily', value: 5, confirmedAt }, { id: 'max', value: 10, confirmedAt }],
	}] }],
	changes: [],
});
const DAILY = ['demo', 'two', 'daily'];
const rules = (d) => d.firms[0].programs[0].rules;

test('изменение хранит старое, новое, источник и даты', () => {
	const d = make();
	const c = confirm(d, DAILY, 3, '2026-01-08', { effective: '2026-01-10', affects: 'новые счета' });
	assert.deepEqual([c.from, c.to, c.source, c.previousCheck, c.foundAt, c.effective, c.affects],
		[5, 3, 'https://example.com/rules', '2026-01-01', '2026-01-08', '2026-01-10', 'новые счета']);
	assert.deepEqual(validate(d), []);
});

test('то же значение не даёт ложного изменения, но обновляет дату', () => {
	const d = make();
	assert.equal(confirm(d, DAILY, 5, '2026-01-08'), null);
	assert.equal(rules(d)[0].confirmedAt, '2026-01-08');
	const steps = { ...make(), firms: [{ ...make().firms[0] }] };
	steps.firms[0].programs[0].rules.push({ id: 'target', value: [8, 5], confirmedAt: '2026-01-01' });
	assert.equal(confirm(steps, ['demo', 'two', 'target'], [8, 5], '2026-01-08'), null);
});

test('правка черновика не считается изменением правил', () => {
	const d = make(null);
	assert.equal(confirm(d, DAILY, 4, '2026-01-08'), null);
	assert.equal(d.changes.length, 0);
});

test('неверное значение не записывается', () => {
	const d = make();
	assert.throws(() => confirm(d, DAILY, 500, '2026-01-08'));
	assert.deepEqual(d, make());
});

test('цена: новая без изменения, потом история, источник страница цен', () => {
	const d = make();
	const ref = ['demo', 'two', 'price-10000'];
	assert.equal(confirm(d, ref, 59, '2026-01-08'), null);
	const c = confirm(d, ref, 65, '2026-01-09');
	assert.equal(c.source, 'https://example.com/prices');
	const [change] = publicFeed(d).changes;
	assert.deepEqual([change.fromText, change.toText], ['59\u00a0€', '65\u00a0€']);
});

test('несверенное не публикуется', () => {
	const d = make(null);
	assert.deepEqual([publicFeed(d).firms, publicFeed(d).pending], [[], ['Demo']]);
	confirm(d, DAILY, 5, '2026-01-08');
	const feed = publicFeed(d);
	assert.deepEqual(feed.firms[0].programs[0].rules.map((r) => [r.id, r.text]), [['daily', '5%']]);
	assert.deepEqual(feed.pending, []);
});

test('объявленное заранее изменение помечено датой и старым значением', () => {
	const d = make();
	const c = confirm(d, DAILY, 3, '2026-01-08', { effective: '2026-02-01' });
	const daily = () => publicFeed(d).firms[0].programs[0].rules[0];
	assert.deepEqual(daily().upcoming, { date: '2026-02-01', was: '5%' });
	confirm(d, DAILY, 3, '2026-02-02');
	assert.equal(daily().upcoming, null);
	retract(d, c.id, 'ошибка', '2026-02-03');
	assert.equal(daily().upcoming, null);
});

test('дата фирмы равна самой старой сверке', () => {
	const d = make();
	confirm(d, DAILY, 5, '2026-01-08');
	assert.equal(oldestCheck(d.firms[0]), '2026-01-01');
});

test('два изменения одного правила за день получают разные id', () => {
	const d = make();
	confirm(d, DAILY, 4, '2026-01-08');
	confirm(d, DAILY, 3, '2026-01-08');
	assert.equal(new Set(d.changes.map((c) => c.id)).size, 2);
});

test('отзыв возвращает прошлое значение и требует причину', () => {
	const d = make();
	const c = confirm(d, DAILY, 3, '2026-01-08');
	assert.throws(() => retract(d, c.id, '', '2026-01-09'));
	retract(d, c.id, 'опечатка', '2026-01-09');
	assert.equal(d.changes[0].retracted.reason, 'опечатка');
	assert.deepEqual([rules(d)[0].value, rules(d)[0].confirmedAt], [5, '2026-01-01']);
});

test('отзыв старого изменения не трогает более новое значение', () => {
	const d = make();
	const old = confirm(d, DAILY, 4, '2026-01-08');
	confirm(d, DAILY, 3, '2026-01-15');
	retract(d, old.id, 'опечатка', '2026-01-16');
	assert.equal(rules(d)[0].value, 3);
});

test('parse понимает запятую, этапы и «нет»', () => {
	assert.deepEqual(parse('target', '8% / 5%'), [8, 5]);
	assert.equal(parse('daily', '3,5%'), 3.5);
	assert.equal(parse('daily', 'нет'), 0);
	assert.equal(format('daily', 0), 'нет');
	assert.equal(parse('price-10000', '€155'), 155);
	assert.throws(() => parse('daily', '5% от баланса'));
	assert.throws(() => parse('maxType', 'плавает'));
	assert.ok(check('days', 2.5));
});

test('validate ловит источник не https, плохую дату и сверку без значения', () => {
	const d = make('2026-02-31');
	d.firms[0].programs[0].source = 'javascript:alert(1)';
	assert.equal(validate(d).length, 3);
	const e = make();
	rules(e)[0].value = null;
	assert.equal(validate(e).length, 1);
});

test('данные сайта корректны', () => {
	assert.deepEqual(validate(JSON.parse(readFileSync(new URL('../src/data/prop-firms.json', import.meta.url)))), []);
});

test('CLI: сохраняет изменение и цены, прерванный ввод ничего не меняет', () => {
	const file = join(mkdtempSync(join(tmpdir(), 'prop-')), 'rules.json');
	const run = (input) => spawnSync(process.execPath, [new URL('./prop-watch.mjs', import.meta.url).pathname, 'check', 'demo'],
		{ input, encoding: 'utf8', env: { ...process.env, PROP_RULES_FILE: file } });
	writeFileSync(file, JSON.stringify(make()));
	const before = readFileSync(file, 'utf8');
	assert.equal(run('3%\n').status, 1);
	assert.equal(readFileSync(file, 'utf8'), before);

	// ошибка ввода, 3%, плохая дата, дата, «кого касается», max совпал, неверная цена, цены
	const ok = run('много\n3%\nзавтра\n2026-01-10\n\n\n10000:59\n10000=59 25000=119\n');
	assert.equal(ok.status, 0, ok.stderr);
	const saved = JSON.parse(readFileSync(file, 'utf8'));
	assert.equal(saved.changes.length, 1);
	assert.deepEqual([saved.changes[0].effective, saved.changes[0].affects], ['2026-01-10', null]);
	assert.deepEqual(rules(saved).slice(2).map((r) => [r.id, r.value]), [['price-10000', 59], ['price-25000', 119]]);
});
