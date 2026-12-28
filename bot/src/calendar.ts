// Важные макрособытия 2027 года. Только официальные расписания самих ведомств:
// у готовых календарей (Forex Factory и подобных) данные нельзя раздавать без разрешения.
// Даты сверены 2026-12-23. Ведомства их иногда переносят: раз в месяц сверяй по SOURCES.
import { zoned } from './time.ts';

export const SOURCES = {
  bls: 'https://www.bls.gov/schedule/2027/home.htm',
  bea: 'https://www.bea.gov/news/schedule/next-year',
  fomc: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
  ecb: 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html',
  boe: 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates',
  boj: 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm',
};
export const COVERAGE = { from: '2027-01-01', to: '2027-12-31' };

export type Series = { name: string; cur: string; tz: string; time: string; approx?: true; dates: string[] };
const NY = 'America/New_York';
export const SERIES: Series[] = [
  { name: 'Рынок труда США (Non-Farm Payrolls)', cur: 'USD', tz: NY, time: '08:30', dates: ['01-08', '02-05', '03-05', '04-02', '05-07', '06-04', '07-02', '08-06', '09-03', '10-08', '11-05', '12-03'] },
  { name: 'Инфляция США (CPI)', cur: 'USD', tz: NY, time: '08:30', dates: ['01-13', '02-11', '03-10', '04-13', '05-12', '06-10', '07-14', '08-11', '09-14', '10-14', '11-10', '12-10'] },
  { name: 'Цены производителей США (PPI)', cur: 'USD', tz: NY, time: '08:30', dates: ['01-14', '02-12', '03-12', '04-14', '05-13', '06-11', '07-15', '08-10', '09-10', '10-15', '11-12', '12-15'] },
  { name: 'ВВП США и расходы населения (GDP, PCE)', cur: 'USD', tz: NY, time: '08:30', dates: ['01-28', '02-25', '03-31', '04-29', '05-27', '06-25', '07-29', '08-25', '09-30', '10-28', '11-24', '12-22'] },
  { name: 'Решение ФРС по ставке', cur: 'USD', tz: NY, time: '14:00', dates: ['01-27', '03-17', '04-28', '06-09', '07-28', '09-15', '10-27', '11-17'] },
  { name: 'Решение ЕЦБ по ставке', cur: 'EUR', tz: 'Europe/Berlin', time: '14:15', dates: ['02-04', '03-18', '04-29', '06-10', '07-22', '09-09', '10-28', '12-16'] },
  { name: 'Решение Банка Англии по ставке', cur: 'GBP', tz: 'Europe/London', time: '12:00', dates: ['02-04', '03-18', '04-29', '06-17', '07-29', '09-16', '11-04', '12-16'] },
  // Банк Японии не объявляет точное время заранее, обычно около полудня по Токио.
  { name: 'Решение Банка Японии по ставке', cur: 'JPY', tz: 'Asia/Tokyo', time: '12:00', approx: true, dates: ['01-22', '03-18', '04-28', '06-11', '07-22', '09-22', '10-29', '12-17'] },
];

export type Ev = { at: number; name: string; cur: string; approx?: true };
let all: Ev[] | undefined;
function events(): Ev[] {
  return (all ??= SERIES.flatMap((s) =>
    s.dates.map((d) => ({ at: zoned('2027-' + d, s.time, s.tz), name: s.name, cur: s.cur, approx: s.approx })),
  ).sort((a, b) => a.at - b.at));
}

/** События, которые попадают в местную дату человека. null: на эту дату календаря нет. */
export function newsFor(date: string, tz: string): Ev[] | null {
  if (date < COVERAGE.from || date > COVERAGE.to) return null;
  const from = zoned(date, '00:00', tz);
  const to = zoned(date, '24:00', tz);
  return events().filter((e) => e.at >= from && e.at < to);
}
