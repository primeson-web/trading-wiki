// Календарь новостей: даты, время и файл для календаря телефона. Чистые функции, без DOM. Проверка: tests/news-calendar.test.ts.
// Только официальные расписания самих ведомств: готовые календари (Forex Factory и подобные) раздавать без разрешения нельзя.
// Ведомства даты иногда переносят: раз в месяц сверяй по source, правь dates и меняй CHECKED. Расписание на 2028 добавить в декабре 2027.
export const CHECKED = '2026-12-28';
/** Через сколько дней после сверки страница предупреждает, что даты пора проверить. */
export const STALE = 45;

export type Kind = 'nfp' | 'cpi' | 'fed' | 'ecb';
/** id совпадает с id события на карте рынка (src/data/market-map.ts). */
export interface Series { id: Kind; label: string; short: string; about: string; tz: string; city: string; time: string; /** Пресс-конференция по местному времени. */ press?: string; source: { t: string; url: string }; dates: string[]; /** Заседания, где ФРС показывает свои прогнозы. */ outlook?: string[] }
const NY = 'America/New_York';
export const SERIES: Series[] = [
	{ id: 'nfp', label: 'Рынок труда США', short: 'Рынок труда', about: 'Сколько рабочих мест появилось за месяц и сколько людей без работы.', tz: NY, city: 'Нью-Йорку', time: '08:30', source: { t: 'Бюро статистики труда США', url: 'https://www.bls.gov/schedule/news_release/empsit.htm' },
		dates: ['2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'] },
	{ id: 'cpi', label: 'Инфляция США', short: 'Инфляция', about: 'Насколько за месяц подорожала жизнь в США.', tz: NY, city: 'Нью-Йорку', time: '08:30', source: { t: 'Бюро статистики труда США', url: 'https://www.bls.gov/schedule/news_release/cpi.htm' },
		dates: ['2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'] },
	{ id: 'fed', label: 'Решение ФРС', short: 'ФРС', about: 'Центробанк США говорит, какой будет ставка. Через полчаса выступает его глава.', tz: NY, city: 'Нью-Йорку', time: '14:00', press: '14:30', source: { t: 'ФРС', url: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
		dates: ['2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'], outlook: ['2027-03-17', '2027-06-09', '2027-09-15', '2027-11-17'] },
	{ id: 'ecb', label: 'Решение ЕЦБ', short: 'ЕЦБ', about: 'Центробанк еврозоны говорит, какой будет ставка. Через полчаса начинается пресс-конференция.', tz: 'Europe/Berlin', city: 'Франкфурту', time: '14:15', press: '14:45', source: { t: 'ЕЦБ', url: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html' },
		dates: ['2027-02-04', '2027-03-18', '2027-04-29', '2027-06-10', '2027-07-22', '2027-09-09', '2027-10-28', '2027-12-16'] },
];

export interface News { key: string; kind: Kind; date: string; at: number; press?: number; note: string }

const parts = (at: number, tz?: string) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map((p) => [p.type, +p.value]));
/** На сколько минут пояс опережает UTC в этот момент. Без tz: пояс посетителя. */
export function offset(at: number, tz?: string) {
	const p = parts(at, tz);
	return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - at) / 60000);
}
/** Местные дата и время в момент UTC. Перевод часов ночью, все события днём, двух проходов хватает. */
export function zoned(date: string, time: string, tz: string) {
	const naive = Date.parse(`${date}T${time}:00Z`);
	const first = naive - offset(naive, tz) * 60000;
	return naive - offset(first, tz) * 60000;
}

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const noteOf = (s: Series, d: string) => (s.press ? (s.outlook?.includes(d) ? 'с новыми прогнозами ФРС' : '') : `за ${MONTHS[(+d.slice(5, 7) + 10) % 12]}`);
export const NEWS: News[] = SERIES.flatMap((s) => s.dates.map((d) => ({ key: `${s.id}-${d}`, kind: s.id, date: d, at: zoned(d, s.time, s.tz), ...(s.press ? { press: zoned(d, s.press, s.tz) } : {}), note: noteOf(s, d) }))).sort((a, b) => a.at - b.at);
export const seriesOf = (k: Kind) => SERIES.find((s) => s.id === k)!;

/** Сколько новость ещё остаётся главной после выхода. */
export const FRESH = 60 * 60000;
/** Ближайшая новость. null: расписание кончилось. */
export const nextNews = (now: number, list = NEWS): News | null => list.find((n) => n.at + FRESH > now) ?? null;

export function countdown(ms: number) {
	const s = Math.max(0, Math.floor(ms / 1000));
	return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
}
/** 1 день, 2 дня, 5 дней */
export function plural(n: number, one: string, few: string, many: string) {
	const a = n % 100, b = n % 10;
	return a > 10 && a < 15 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}
/** Сколько ночей между датами по часам посетителя: 0 сегодня, 1 завтра. */
export function nights(now: number, at: number, tz?: string) {
	const day = (t: number) => { const p = parts(t, tz); return Date.UTC(p.year, p.month - 1, p.day) / 86400000; };
	return day(at) - day(now);
}
/** США, Европа и посетитель переводят часы в разные дни. Если из-за этого новость выйдет не в привычное время, возвращает привычное. */
export function usualTime(n: News, tz?: string): string | null {
	const clock = (x: News) => { const p = parts(x.at, tz); return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`; };
	const all = NEWS.filter((x) => x.kind === n.kind).map(clock), mine = clock(n);
	const count = (t: string) => all.filter((x) => x === t).length;
	const usual = [...new Set(all)].sort((a, b) => count(b) - count(a))[0];
	return mine !== usual && count(mine) <= 2 ? usual : null;
}
export const stale = (now: number) => now - Date.parse(CHECKED) > STALE * 86400000;

/** Файл .ics. На него можно подписаться, и поправленные даты придут в телефон сами. */
export function ics(list: News[], page: string, name: string) {
	const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
	const text = (s: string) => s.replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
	// Строка длиннее 75 байт переносится: так требует формат
	const fold = (line: string) => {
		let out = '', size = 0;
		for (const c of line) { const n = new TextEncoder().encode(c).length; if (size + n > 74) { out += '\r\n '; size = 1; } out += c; size += n; }
		return out;
	};
	return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//primeson fx//news//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${text(name)}`, 'REFRESH-INTERVAL;VALUE=DURATION:P1D', 'X-PUBLISHED-TTL:P1D',
		...list.flatMap((n) => {
			const s = seriesOf(n.kind);
			return ['BEGIN:VEVENT', `UID:${n.key}@primeson-fx`, `DTSTAMP:${stamp(Date.parse(CHECKED))}`, `DTSTART:${stamp(n.at)}`, `DTEND:${stamp((n.press ?? n.at) + 30 * 60000)}`, `SUMMARY:${text(s.label + (n.note ? ` ${n.note}` : ''))}`,
				`DESCRIPTION:${text(`${s.about}\nЧто обычно бывает после: ${page}tools/market-map/?e=${n.kind}-up\nДата с сайта ведомства: ${s.source.url}\nЭто не сигнал и не совет.`)}`, `URL:${s.source.url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT'];
		}), 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
