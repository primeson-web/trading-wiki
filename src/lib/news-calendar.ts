// Календарь новостей: время, фильтры и файл для календаря телефона. Чистые функции, без DOM. Проверка: tests/news-calendar.test.ts.
// Само расписание и как его обновлять: src/data/news-schedule.ts.
import { CHECKED, SERIES, type Currency, type Impact, type NewsType, type Series } from '../data/news-schedule.ts';

export { CHECKED, SERIES, type Series };
/** Через сколько дней после сверки страница предупреждает, что даты пора проверить. */
export const STALE = 45;

/** day: местный день ведомства. allDay: времени нет, at стоит на начале этого дня по UTC. own: у этой даты своё время, не как обычно. */
export interface News { key: string; kind: string; date: string; at: number; time?: string; allDay?: true; own?: true; press?: number; note: string }

const parts = (at: number, tz?: string) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(at).map((p) => [p.type, +p.value]));
/** На сколько минут пояс опережает UTC в этот момент. Без tz: пояс посетителя. */
export function offset(at: number, tz?: string) {
	const p = parts(at, tz);
	return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at / 60000) * 60000) / 60000);
}
/** Местные дата и время в момент UTC. Перевод часов ночью, все события днём, двух проходов хватает. */
export function zoned(date: string, time: string, tz: string) {
	const naive = Date.parse(`${date}T${time}:00Z`);
	const first = naive - offset(naive, tz) * 60000;
	return naive - offset(first, tz) * 60000;
}

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const byId = new Map(SERIES.map((s) => [s.id, s]));
export const seriesOf = (id: string): Series => byId.get(id)!;
function toNews(s: Series, raw: string): News {
	const [, date, own, text] = raw.match(/^(\d{4}-\d\d-\d\d)(?:@(\d\d:\d\d))?(?: (.+))?$/)!;
	const time = own ?? s.time;
	const note = text ?? (s.lag ? `за ${MONTHS[(+date.slice(5, 7) + 11 - s.lag) % 12]}` : '');
	return { key: `${s.id}-${date}`, kind: s.id, date, at: time ? zoned(date, time, s.tz) : Date.parse(date), note, ...(time ? { time } : { allDay: true as const }), ...(own ? { own: true as const } : {}), ...(s.press ? { press: zoned(date, s.press, s.tz) } : {}) };
}
/** По времени, в одну минуту сначала важные. */
export const NEWS: News[] = SERIES.flatMap((s) => s.dates.map((d) => toNews(s, d))).sort((a, b) => a.at - b.at || seriesOf(b.kind).impact - seriesOf(a.kind).impact);

/* ---------- Фильтры и недели ---------- */
export interface Filter { impact: Impact[]; cur: Currency[]; type: NewsType[] }
/** Пустой список значит «без ограничений». */
export const passes = (n: News, f: Filter) => { const s = seriesOf(n.kind); return (!f.impact.length || f.impact.includes(s.impact)) && (!f.cur.length || f.cur.includes(s.cur)) && (!f.type.length || f.type.includes(s.type)); };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** День новости по часам посетителя. У новостей без времени это день ведомства. */
export function dayOf(n: News, tz?: string) { return n.allDay ? n.date : today(n.at, tz); }
export function today(at: number, tz?: string) { const p = parts(at, tz); return iso(Date.UTC(p.year, p.month - 1, p.day)); }
/** Понедельник недели, в которой лежит день. */
export function monday(day: string) { const t = Date.parse(day), w = (new Date(t).getUTCDay() + 6) % 7; return iso(t - w * 86400000); }
export const shift = (day: string, n: number) => iso(Date.parse(day) + n * 86400000);

/** Сколько новость ещё остаётся главной после выхода. */
export const FRESH = 60 * 60000;
/** Ближайшая новость. null: расписание кончилось. */
export const nextNews = (now: number, list = NEWS): News | null => list.find((n) => !n.allDay && n.at + FRESH > now) ?? null;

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
	if (n.allDay || n.own) return null;
	const clock = (x: News) => { const p = parts(x.at, tz); return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`; };
	const all = NEWS.filter((x) => x.kind === n.kind && !x.own).map(clock), mine = clock(n);
	const count = (t: string) => all.filter((x) => x === t).length;
	const usual = [...new Set(all)].sort((a, b) => count(b) - count(a))[0];
	return mine !== usual && count(mine) <= 2 ? usual : null;
}
export const stale = (now: number) => now - Date.parse(CHECKED) > STALE * 86400000;

/** Эти новости есть на карте рынка. */
export const MAPPED = ['nfp', 'cpi', 'fed', 'ecb'];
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
			return ['BEGIN:VEVENT', `UID:${n.key}@primeson-fx`, `DTSTAMP:${stamp(Date.parse(CHECKED))}`, ...(n.allDay ? [`DTSTART;VALUE=DATE:${n.date.replace(/-/g, '')}`] : [`DTSTART:${stamp(n.at)}`, `DTEND:${stamp((n.press ?? n.at) + 30 * 60000)}`]), `SUMMARY:${text(s.label + (n.note ? ` ${n.note}` : ''))}`,
				`DESCRIPTION:${text(`${s.about}\n${MAPPED.includes(n.kind) ? `Что обычно бывает после: ${page}tools/market-map/?e=${n.kind}-up\n` : ''}${s.rough ? 'Время примерное.\n' : ''}Дата с сайта ведомства: ${s.source.url}\nЭто не сигнал и не совет.`)}`, `URL:${s.source.url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT'];
		}), 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
