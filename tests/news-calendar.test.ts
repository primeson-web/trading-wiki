import test from 'node:test';
import assert from 'node:assert/strict';
import { dayOf, ics, MAPPED, monday, NEWS, nextNews, nights, offset, passes, plural, SERIES, seriesOf, usualTime, zoned } from '../src/lib/news-calendar.ts';
import { EVENTS } from '../src/data/market-map.ts';

const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const by = (k: string) => NEWS.find((n) => n.key === k)!;

test('календарь: новости с карты рынка есть на карте', () => {
	for (const id of MAPPED) assert.deepEqual(EVENTS.find((e) => e.id === id)?.outcomes.map((o) => o.id), ['up', 'flat', 'down'], id);
});

test('календарь: даты настоящие, без повторов и по порядку, в будни', () => {
	assert.equal(new Set(SERIES.map((s) => s.id)).size, SERIES.length);
	assert.equal(new Set(NEWS.map((n) => n.key)).size, NEWS.length);
	for (const s of SERIES) {
		const own = NEWS.filter((n) => n.kind === s.id).map((n) => n.date);
		assert.equal(own.length, s.dates.length);
		assert.deepEqual(own, s.dates.map((d) => d.slice(0, 10)), s.id);
		for (const d of own) {
			assert.equal(new Date(d).toISOString().slice(0, 10), d);
			// Китай публикует цифры и в выходные
			if (s.cur !== 'CNY') assert.ok(![0, 6].includes(new Date(d).getUTCDay()), `${s.id} ${d}`);
		}
	}
});

test('календарь: в праздник ведомства его цифры не выходят', () => {
	const off = new Map([['USD', 'us-holiday'], ['GBP', 'uk-holiday'], ['JPY', 'jp-holiday']]);
	for (const n of NEWS) {
		const h = off.get(seriesOf(n.kind).cur);
		if (h && n.kind !== h) assert.ok(!NEWS.some((x) => x.kind === h && x.date === n.date), n.key);
	}
});

test('календарь: в октябре ФРС ставку не решает', () => {
	assert.equal(NEWS.filter((n) => n.kind === 'fed').length, 7);
	assert.ok(!NEWS.some((n) => n.kind === 'fed' && n.date.startsWith('2027-10')));
});

test('календарь: фильтры складываются', () => {
	const f = (x: object) => NEWS.filter((n) => passes(n, { impact: [], cur: [], type: [], ...x }));
	assert.equal(f({}).length, NEWS.length);
	assert.deepEqual([...new Set(f({ cur: ['EUR', 'USD'], impact: [3], type: ['bank'] }).map((n) => n.kind))].sort(), ['ecb', 'fed']);
	assert.equal(f({ cur: ['NZD'], type: ['housing'] }).length, 0);
});

test('календарь: день и неделя по часам посетителя', () => {
	const boj = by('jp-boj-2027-01-22'), rba = by('au-minutes-2027-02-23');
	assert.equal(dayOf(boj, 'Europe/Kyiv'), '2027-01-22');
	assert.equal(dayOf(rba, 'America/New_York'), '2027-02-22');
	assert.equal(dayOf(by('us-holiday-2027-01-01'), 'America/Los_Angeles'), '2027-01-01');
	assert.equal(monday('2027-01-03'), '2026-12-28');
	assert.equal(monday('2027-01-04'), '2027-01-04');
	assert.equal(iso(by('us-oil-2027-01-21').at), '2027-01-21T17:00');
});

test('календарь: летнее и зимнее время', () => {
	assert.equal(iso(by('nfp-2027-01-08').at), '2027-01-08T13:30');
	assert.equal(iso(by('cpi-2027-07-14').at), '2027-07-14T12:30');
	assert.equal(iso(by('fed-2027-03-17').at), '2027-03-17T18:00');
	assert.equal(iso(by('ecb-2027-03-18').at), '2027-03-18T13:15');
	assert.equal(iso(by('ecb-2027-10-28').at), '2027-10-28T12:15');
	assert.equal(iso(zoned('2027-11-05', '08:30', 'America/New_York')), '2027-11-05T12:30');
});

test('календарь: пояс не зависит от секунд', () => {
	assert.equal(offset(Date.parse('2027-01-08T13:30:45Z'), 'Europe/Warsaw'), 60);
});

test('календарь: отчёт выходит за прошлый месяц', () => {
	assert.equal(by('nfp-2027-01-08').note, 'за декабрь');
	assert.equal(by('cpi-2027-12-10').note, 'за ноябрь');
});

test('календарь: ближайшая новость держится час после выхода, потом следующая', () => {
	const main = NEWS.filter((x) => ['nfp', 'cpi'].includes(x.kind)), n = by('nfp-2027-01-08');
	assert.equal(nextNews(Date.parse('2026-12-28'), main)!.key, n.key);
	assert.equal(nextNews(n.at + 59 * 60000, main)!.key, n.key);
	assert.equal(nextNews(n.at + 60 * 60000, main)!.key, 'cpi-2027-01-13');
	assert.equal(nextNews(Date.parse('2028-01-01')), null);
});

test('календарь: дни и слова', () => {
	assert.equal(nights(Date.parse('2027-01-07T22:30Z'), by('nfp-2027-01-08').at, 'Europe/Kyiv'), 0);
	assert.equal(nights(Date.parse('2027-01-07T21:30Z'), by('nfp-2027-01-08').at, 'Europe/Kyiv'), 1);
	assert.deepEqual([1, 2, 5, 11, 21, 112].map((n) => plural(n, 'день', 'дня', 'дней')), ['день', 'дня', 'дней', 'дней', 'день', 'дней']);
});

test('календарь: необычное время из-за перевода часов', () => {
	assert.equal(usualTime(by('fed-2027-03-17'), 'Europe/Kyiv'), '21:00');
	assert.equal(usualTime(by('nfp-2027-11-05'), 'Europe/Kyiv'), '15:30');
	assert.equal(usualTime(by('nfp-2027-01-08'), 'Europe/Kyiv'), null);
	for (const n of NEWS) if (seriesOf(n.kind).cur === 'USD') assert.equal(usualTime(n, 'America/New_York'), null);
});

test('календарь: файл для телефона', () => {
	const s = ics(NEWS, 'https://example.com/', 'Новости');
	assert.equal(s.match(/BEGIN:VEVENT/g)!.length, NEWS.length);
	assert.equal(new Set(s.match(/UID:.*/g)).size, NEWS.length);
	assert.ok(s.includes('DTSTART:20270108T133000Z'));
	assert.ok(s.includes('DTSTART;VALUE=DATE:20270118'));
	for (const l of s.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l);
	assert.ok(!/[^\r]\n/.test(s));
});
