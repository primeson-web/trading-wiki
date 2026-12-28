import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { newsFor, SERIES } from '../src/calendar.ts';
import { account, MENU, newUser, nextAt, step, verdict, type Out, type User } from '../src/core.ts';
import { TASKS } from '../src/program.ts';
import { addDays, isWeekend, local, zoned } from '../src/time.ts';

const TZ = 'Europe/Berlin';
class Sim {
  u: User; now: number; out: Out[] = [];
  constructor(date = '2027-01-04', time = '07:00') { this.now = zoned(date, time, TZ); this.u = newUser(1, this.now); }
  private run(i: Parameters<typeof step>[1]) { const r = step(this.u, i, this.now); this.u = r.user; this.out = r.out; return this; }
  text(s: string) { return this.run({ t: 'text', text: s }); }
  cb(s: string) { return this.run({ t: 'cb', data: s }); }
  minus() { return this.text(MENU[0][0]); }
  plus() { return this.text(MENU[0][1]); }
  /** Идём по расписанию, как это делает cron. */
  to(date: string, time: string) {
    const end = zoned(date, time, TZ), sent: Out[] = [];
    for (let i = 0; ; i++) {
      assert.ok(i < 500, 'расписание зациклилось');
      const n = nextAt(this.u, this.now);
      if (n === null || n > end) break;
      this.now = Math.max(this.now, n);
      this.run({ t: 'tick' });
      sent.push(...this.out);
    }
    this.now = end; this.out = sent;
    return this;
  }
  get said() { return this.out.map((o) => o.text).join('\n---\n'); }
  btn(re: RegExp) { const b = this.out.flatMap((o) => o.inline ?? []).flat().find(([t]) => re.test(t)); assert.ok(b, `нет кнопки ${re} в: ${this.said}`); return this.cb(b[1]); }
  setup() { return this.text('/start').cb('v:tz:' + TZ).cb('v:risk:0.5').cb('v:lim:3').cb('v:morning:08:00'); }
}

test('время: летнее время и полночь', () => {
  assert.equal(new Date(zoned('2027-01-08', '08:30', 'America/New_York')).toISOString(), '2027-01-08T13:30:00.000Z');
  assert.equal(new Date(zoned('2027-07-02', '08:30', 'America/New_York')).toISOString(), '2027-07-02T12:30:00.000Z');
  assert.equal(local(zoned('2027-03-28', '08:00', TZ), TZ).time, '08:00');
  assert.equal(zoned('2027-01-01', '24:00', TZ), zoned('2027-01-02', '00:00', TZ));
});

test('календарь: все даты будние, события в местном времени', () => {
  for (const s of SERIES) for (const d of s.dates) assert.ok(!isWeekend('2027-' + d), s.name + d);
  const [nfp] = newsFor('2027-01-08', TZ)!;
  assert.equal(local(nfp.at, TZ).time, '14:30');
  // Между переводом часов в США и Европе разница меньше на час.
  assert.equal(local(newsFor('2027-03-17', TZ)![0].at, TZ).time, '19:00');
  assert.equal(newsFor('2028-01-05', TZ), null);
  assert.deepEqual(newsFor('2027-01-05', TZ), []);
});

test('программа: 30 заданий, ответы и ссылки на существующие страницы', () => {
  assert.equal(TASKS.length, 30);
  for (const t of TASKS) {
    if (t.quiz) assert.ok(t.quiz.options[t.quiz.answer]);
    if (t.link) {
      const f = new URL('../../src/content/docs' + t.link.replace(/\/$/, ''), import.meta.url).pathname;
      assert.ok(existsSync(f + '.mdx') || existsSync(f + '.md'), t.link);
    }
  }
});

test('данные кнопок влезают в 64 байта', () => {
  const s = new Sim().setup().cb('p:start').minus().minus();
  for (const o of s.out) for (const [, d] of (o.inline ?? []).flat()) assert.ok(Buffer.byteLength(d) <= 64);
});

test('два минуса подряд: предложение остановиться, плюс прерывает серию', () => {
  const s = new Sim().setup().minus();
  assert.doesNotMatch(s.said, /✋/);
  s.plus().minus();
  assert.doesNotMatch(s.said, /✋/);
  s.minus();
  assert.match(s.said, /2 минуса подряд/);
});

test('пауза заканчивается сообщением через 30 минут', () => {
  const s = new Sim().setup().minus().minus().btn(/Пауза/);
  assert.equal(nextAt(s.u, s.now), zoned('2027-01-04', '07:30', TZ));
  s.to('2027-01-04', '07:30');
  assert.match(s.said, /30 минут прошли/);
});

test('лимит: стоп сразу, показ своих слов, новая сделка считается нарушением', () => {
  const s = new Sim().setup().cb('set:note').text('Хватит <b>');
  s.minus().minus().minus();
  assert.match(s.said, /Стоп-кран/);
  assert.match(s.said, /Хватит &lt;b&gt;/);
  s.minus();
  assert.match(s.said, /на стопе/);
  assert.equal(s.u.log[0].t.length, 3);
  s.btn(/новую/);
  assert.equal(s.u.log[0].t[3].after, true);
  s.to('2027-01-05', '08:00');
  assert.match(s.said, /Доброе утро/);
  assert.equal(s.u.stop, null);
});

test('исправление записи: стоп появляется и снимается', () => {
  const s = new Sim().setup().minus().minus().btn(/−2R/);
  assert.equal(s.u.stop?.why, 'limit');
  s.cb('r:2:-0.5');
  assert.equal(s.u.stop, null);
  s.cb('r:2:x');
  assert.equal(s.u.log[0].t.length, 1);
});

test('ослабить правила посреди дня нельзя, ужесточить можно', () => {
  const s = new Sim().setup().cb('v:lim:2').minus().cb('v:lim:3');
  assert.match(s.said, /завтра/);
  assert.equal(s.u.s.lim, 2);
  s.cb('v:lim:1');
  assert.equal(s.u.stop?.why, 'limit');
  assert.equal(s.u.next, null);
  s.cb('v:tz:America/New_York');
  assert.equal(s.u.s.tz, TZ);
  s.to('2027-01-05', '08:00');
  assert.equal(s.u.s.tz, 'America/New_York');
});

test('старые кнопки не срабатывают на следующий день', () => {
  const s = new Sim().setup().minus().minus();
  const old = s.out.at(-1)!.inline![0][0][1];
  s.to('2027-01-05', '12:00').cb(old);
  assert.equal(s.u.stop, null);
  s.cb('r:1:-2');
  assert.match(s.said, /уже не поправить/);
});

test('неделя тишины: бот замолкает и возвращается по /start', () => {
  const s = new Sim().setup().to('2027-01-20', '12:00');
  assert.match(s.said, /Неделю тебя не слышно/);
  assert.equal(nextAt(s.u, s.now), null);
  s.text('/start');
  assert.ok(nextAt(s.u, s.now)! > s.now);
});

test('одно задание в день, повторное нажатие не засчитывается', () => {
  const s = new Sim().setup().cb('p:start').cb('d:1').text('Стоп');
  assert.equal(s.u.prog!.done, 1);
  s.cb('q:2:0');
  assert.equal(s.u.prog!.done, 1);
  s.to('2027-01-05', '09:00').cb('q:2:0').cb('q:2:1');
  assert.equal(s.u.prog!.done, 2);
  assert.equal(s.u.prog!.asked, 1);
});

function month(trade: (s: Sim, i: number) => void) {
  const s = new Sim().setup().cb('p:start');
  let date = '2027-01-04';
  for (let n = 1; n <= 30; n++) {
    const t = TASKS[n - 1];
    if (n >= 12 && !isWeekend(date)) trade(s, n);
    if (t.kind === 'note') s.cb('d:1').text('Стоп');
    else s.cb(t.quiz ? `q:${n}:${t.quiz.answer}` : t.kind === 'preset' ? `ps:${n}:0` : `d:${n}`);
    assert.equal(s.u.prog!.done, n);
    if (n === 30) break;
    s.to(date, '21:00');
    if (/Итог дня/.test(s.said)) s.btn(/Да, все/);
    date = addDays(date, 1);
    s.to(date, '09:00');
    assert.match(s.said, new RegExp(`День ${n + 1} из 30`));
  }
  return s;
}

test('весь путь: дисциплинированный месяц даёт «готов»', () => {
  const s = month((s) => s.plus().minus().plus());
  assert.match(s.said, /По дисциплине ты готов/, s.said);
  assert.ok(verdict(s.u)!.ready);
  s.btn(/Новый круг/);
  assert.equal(s.u.prog!.done, 0);
  assert.equal(account(s.u), null);
});

test('весь путь: без сделок или с убытком будет «рано»', () => {
  assert.match(month(() => {}).said, /Пока рано/);
  assert.match(month((s) => s.minus().plus().minus()).said, /Пока рано/);
});

test('учебный счёт сгорает по дневному лимиту и открывается заново', () => {
  const s = new Sim().setup();
  s.u.prog = { start: '2027-01-04', done: 11, doneOn: '2027-01-04', right: 0, asked: 0, preset: 1, attempt: 1 };
  s.u.s.risk = 1; s.u.log = [];
  s.minus().minus().minus(); // −3% при лимите дня 3%
  assert.match(s.said, /Учебный счёт сгорел/);
  assert.equal(account(s.u)!.blown, 'day');
  s.btn(/заново/);
  assert.equal(account(s.u)!.trades, 0);
  assert.ok(!verdict(s.u)!.checks[1].ok);
});
