import test from 'node:test';
import assert from 'node:assert/strict';
import { countdown, ics, NEWS, nextNews, nights, plural, SERIES, usualTime, zoned } from '../src/lib/news-calendar.ts';
import { EVENTS } from '../src/data/market-map.ts';

const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
const by = (k: string) => NEWS.find((n) => n.key === k)!;

test('календарь: каждая новость есть на карте рынка', () => {
	for (const s of SERIES) assert.deepEqual(EVENTS.find((e) => e.id === s.id)?.outcomes.map((o) => o.id), ['up', 'flat', 'down'], s.id);
});

test('календарь: даты без повторов, по порядку, в будни', () => {
	for (const s of SERIES) {
		assert.deepEqual(s.dates, [...new Set(s.dates)].sort());
		assert.equal(s.dates.length, s.press ? 8 : 12, s.id);
		for (const d of s.dates) assert.ok(![0, 6].includes(new Date(d).getUTCDay()), d);
		for (const d of s.outlook ?? []) assert.ok(s.dates.includes(d), d);
	}
});

test('календарь: летнее и зимнее время', () => {
	assert.equal(iso(by('nfp-2027-01-08').at), '2027-01-08T13:30');
	assert.equal(iso(by('cpi-2027-07-14').at), '2027-07-14T12:30');
	assert.equal(iso(by('fed-2027-03-17').at), '2027-03-17T18:00');
	assert.equal(iso(by('ecb-2027-03-18').at), '2027-03-18T13:15');
	assert.equal(iso(by('ecb-2027-10-28').at), '2027-10-28T12:15');
	assert.equal(iso(zoned('2027-11-05', '08:30', 'America/New_York')), '2027-11-05T12:30');
});

test('календарь: отчёт выходит за прошлый месяц', () => {
	assert.equal(by('nfp-2027-01-08').note, 'за декабрь');
	assert.equal(by('cpi-2027-12-10').note, 'за ноябрь');
});

test('календарь: ближайшая новость держится час после выхода, потом следующая', () => {
	const n = by('nfp-2027-01-08');
	assert.equal(nextNews(Date.parse('2026-12-28'))!.key, n.key);
	assert.equal(nextNews(n.at + 59 * 60000)!.key, n.key);
	assert.equal(nextNews(n.at + 60 * 60000)!.key, 'cpi-2027-01-13');
	assert.equal(nextNews(Date.parse('2028-01-01')), null);
});

test('календарь: отсчёт, дни и слова', () => {
	assert.deepEqual(countdown((((2 * 24 + 3) * 60 + 4) * 60 + 5) * 1000), { d: 2, h: 3, m: 4, s: 5 });
	assert.deepEqual(countdown(-5), { d: 0, h: 0, m: 0, s: 0 });
	assert.equal(nights(Date.parse('2027-01-07T22:30Z'), by('nfp-2027-01-08').at, 'Europe/Kyiv'), 0);
	assert.equal(nights(Date.parse('2027-01-07T21:30Z'), by('nfp-2027-01-08').at, 'Europe/Kyiv'), 1);
	assert.deepEqual([1, 2, 5, 11, 21, 112].map((n) => plural(n, 'день', 'дня', 'дней')), ['день', 'дня', 'дней', 'дней', 'день', 'дней']);
});

test('календарь: необычное время из-за перевода часов', () => {
	assert.equal(usualTime(by('fed-2027-03-17'), 'Europe/Kyiv'), '21:00');
	assert.equal(usualTime(by('nfp-2027-11-05'), 'Europe/Kyiv'), '15:30');
	assert.equal(usualTime(by('nfp-2027-01-08'), 'Europe/Kyiv'), null);
	for (const n of NEWS) if (n.kind !== 'ecb') assert.equal(usualTime(n, 'America/New_York'), null);
});

test('календарь: файл для телефона', () => {
	const s = ics(NEWS, 'https://example.com/', 'Новости');
	assert.equal(s.match(/BEGIN:VEVENT/g)!.length, NEWS.length);
	assert.equal(new Set(s.match(/UID:.*/g)).size, NEWS.length);
	assert.ok(s.includes('DTSTART:20270108T133000Z'));
	for (const l of s.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l);
	assert.ok(!/[^\r]\n/.test(s));
});
