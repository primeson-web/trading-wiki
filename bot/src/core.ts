// Вся логика бота. Без сети и без базы: состояние + событие → новое состояние + сообщения.
// Поэтому один и тот же код работает в Worker, в тестах и в демо.
import { newsFor } from './calendar.ts';
import { TASKS } from './program.ts';
import { addDays, daysBetween, isWeekend, local, validTz, zoned } from './time.ts';

export const SITE = 'https://primeson-web.github.io/trading-wiki';
const PAUSE = 30 * 60_000;
const EVENING = '21:00';
const LATE = 3 * 3_600_000; // опоздавшее утреннее или вечернее сообщение уже не шлём
const QUIET_AFTER = 7 * 86_400_000;

export type Btn = [text: string, data: string];
export type Out = { text: string; inline?: Btn[][]; menu?: true };
export type Input = { t: 'text'; text: string } | { t: 'cb'; data: string } | { t: 'tick' };

type Trade = { id: number; r: number; after?: true; a?: number };
type Day = { d: string; risk: number; lim: number; t: Trade[]; ok?: 'y' | 'n' };
type Settings = { tz: string; risk: number; lim: number; morning: string };
type Program = {
  start: string; done: number; doneOn: string | null;
  right: number; asked: number;
  preset: number | null; attempt: number;
};
export type User = {
  id: number;
  s: Settings;
  next: { from: string; s: Partial<Settings> } | null; // ослабление правил, ждёт завтра
  setup: 'tz' | 'risk' | 'lim' | 'morning' | null;
  await: 'note' | 'tz' | null;
  note: string;
  seq: number;
  log: Day[];
  stop: { d: string; why: 'limit' | 'self' } | null;
  pause: number | null;
  prog: Program | null;
  morningOn: string | null; eveningOn: string | null;
  seen: number;
  off: boolean;
};

export const PRESETS = [
  { name: 'Цель 8%, день 5%, всего 10%', target: 8, day: 5, max: 10 },
  { name: 'Цель 10%, день 3%, всего 6%', target: 10, day: 3, max: 6 },
];
const ZONES: Btn[][] = [
  [['Киев', 'Europe/Kyiv'], ['Берлин, Варшава', 'Europe/Berlin']],
  [['Лондон', 'Europe/London'], ['Стамбул, Москва', 'Europe/Istanbul']],
  [['Тбилиси', 'Asia/Tbilisi'], ['Алматы', 'Asia/Almaty']],
  [['Нью-Йорк', 'America/New_York']],
];
export const MENU = [
  ['➖ Минус', '➕ Плюс', '⚪ Ноль'],
  ['📋 Сегодня', '🎯 Задание', '⚙️ Настройки'],
];

export function newUser(id: number, now: number): User {
  return {
    id, s: { tz: 'Europe/Kyiv', risk: 0.5, lim: 2, morning: '08:00' }, next: null,
    setup: 'tz', await: null, note: '', seq: 0, log: [], stop: null, pause: null, prog: null,
    morningOn: null, eveningOn: null, seen: now, off: false,
  };
}

// ---------- форматирование ----------
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const num = (n: number) => String(Math.round(Math.abs(n) * 100) / 100);
const sign = (n: number) => (Math.abs(n) < 0.005 ? '' : n < 0 ? '−' : '+');
const R = (n: number) => `${sign(n)}${num(n)}R`;
const pct = (n: number) => `${sign(n)}${num(n)}%`;
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const human = (d: string) => `${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`;
function plural(n: number, one: string, few: string, many: string) {
  const a = n % 10, b = n % 100;
  return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
}
const sum = (t: Trade[]) => t.reduce((x, y) => x + y.r, 0);
const EPS = 1e-9;

function streak(t: Trade[]) {
  let n = 0;
  for (let i = t.length - 1; i >= 0; i--) {
    if (t[i].r > 0) break;
    if (t[i].r < 0) n++;
  }
  return n;
}

// ---------- учебный счёт ----------
export type Account = {
  bal: number; trades: number; days: number; after: number;
  kept: number; blown: null | 'day' | 'max'; blownOn: string | null; hit: boolean;
};
export function account(u: User): Account | null {
  const p = u.prog;
  if (!p?.attempt || p.preset === null) return null;
  const rules = PRESETS[p.preset];
  const a: Account = { bal: 0, trades: 0, days: 0, after: 0, kept: 0, blown: null, blownOn: null, hit: false };
  for (const day of u.log) {
    const t = day.t.filter((x) => x.a === p.attempt);
    if (!t.length) continue;
    a.days++;
    if (day.ok === 'y') a.kept++;
    let dayPct = 0;
    for (const x of t) {
      a.trades++;
      if (x.after) a.after++;
      a.bal += x.r * day.risk;
      dayPct += x.r * day.risk;
      if (a.bal >= rules.target - EPS) a.hit = true;
      if (!a.blown) {
        if (a.bal <= -rules.max + EPS) a.blown = 'max';
        else if (dayPct <= -rules.day + EPS) a.blown = 'day';
        if (a.blown) a.blownOn = day.d;
      }
    }
  }
  return a;
}

export type Check = { ok: boolean; text: string };
export function verdict(u: User): { ready: boolean; checks: Check[]; bal: number } | null {
  const a = account(u), p = u.prog;
  if (!a || !p) return null;
  const last = p.doneOn ?? p.start;
  const span = daysBetween(p.start, last) + 1;
  const checks: Check[] = [
    { ok: a.trades >= 15 && a.days >= 8, text: `Сделок: ${a.trades}, торговых дней: ${a.days}. Нужно от 15 сделок за 8 дней` },
    { ok: !a.blown && p.attempt === 1, text: a.blown ? 'Учебный счёт сгорел' : p.attempt > 1 ? `Счёт пришлось открывать заново, попытка ${p.attempt}` : 'Лимиты челленджа не нарушены' },
    { ok: a.after === 0, text: a.after ? `Новых сделок после стопа: ${a.after}` : 'Ни одной новой сделки после стопа' },
    { ok: a.days > 0 && a.kept / a.days >= 0.8, text: `Дней, где ты подтвердил свои правила: ${a.kept} из ${a.days}. Нужно от 80%` },
    { ok: p.asked > 0 && p.right / p.asked >= 0.75, text: `Верных ответов с первого раза: ${p.right} из ${p.asked}. Нужно от 75%` },
    { ok: span <= 45, text: `Путь занял ${plural(span, 'день', 'дня', 'дней')}. Хорошо, если не больше 45` },
    { ok: a.bal > EPS, text: `Результат учебного счёта: ${pct(a.bal) || '0%'}. Нужен плюс` },
  ];
  return { ready: checks.every((c) => c.ok), checks, bal: a.bal };
}

// ---------- шаг ----------
export function step(prev: User, input: Input, now: number): { user: User; out: Out[] } {
  const u: User = structuredClone(prev);
  const out: Out[] = [];
  const say = (text: string, inline?: Btn[][]) => out.push(inline ? { text, inline } : { text, menu: true });

  let today = local(now, u.s.tz).date;
  if (u.next && today >= u.next.from) {
    Object.assign(u.s, u.next.s);
    u.next = null;
    today = local(now, u.s.tz).date;
  }
  if (u.stop && u.stop.d < today) u.stop = null;

  const day = (): Day => {
    let d = u.log.find((x) => x.d === today);
    if (!d) {
      d = { d: today, risk: u.s.risk, lim: u.s.lim, t: [] };
      u.log.push(d);
      if (u.log.length > 200) u.log.shift();
    }
    return d;
  };
  const stopped = () => !!u.stop || (u.pause !== null && now < u.pause);
  const taskOpen = () => !!u.prog && u.prog.done < TASKS.length && u.prog.doneOn !== today;

  // ----- тексты -----
  const newsText = () => {
    const news = newsFor(today, u.s.tz);
    if (news === null) return 'Календарь новостей на эту дату не загружен. Посмотри его у своего брокера.';
    if (isWeekend(today)) return 'Выходной, рынок Forex закрыт.';
    if (!news.length) return 'Крупных событий по США, ЕЦБ, Банку Англии и Банку Японии сегодня нет. Остальное проверь в календаре брокера.';
    return 'Сегодня важное:\n' +
      news.map((e) => `• ${e.approx ? 'около ' : ''}<b>${local(e.at, u.s.tz).time}</b> ${e.cur}: ${e.name}`).join('\n') +
      '\nВ эти минуты спред шире, а стоп может исполниться хуже. Реши заранее, что делаешь. Ведомства иногда переносят публикации, поэтому сверь время у брокера.';
  };
  const limitText = (d: Day) => `Твой лимит на день: <b>−${num(d.lim)}R</b>. При риске ${num(d.risk)}% на сделку это −${num(d.lim * d.risk)}% счёта.`;
  const accountText = () => {
    const a = account(u);
    if (!a) return '';
    const r = PRESETS[u.prog!.preset!];
    if (a.blown) return `Учебный счёт сгорел ${human(a.blownOn!)}: ${a.blown === 'day' ? 'дневной' : 'общий'} лимит.`;
    return `Учебный счёт: <b>${pct(a.bal) || '0%'}</b>. Цель +${r.target}%, лимит дня −${r.day}%, всего −${r.max}%.${a.hit ? ' Цель уже достигнута, теперь главное сохранить дисциплину до конца.' : ''}`;
  };
  const stateText = (d: Day) => {
    if (u.stop) return u.stop.why === 'limit' ? '🛑 Лимит выбран. На сегодня всё.' : '🛑 Ты остановился до завтра.';
    if (u.pause !== null && now < u.pause) return `⏸ Пауза до ${local(u.pause, u.s.tz).time}.`;
    if (!d.t.length) return 'Сделок сегодня пока нет.';
    const left = d.lim + sum(d.t);
    return `Сделок: ${d.t.length}, итог дня: <b>${R(sum(d.t))}</b>. До лимита осталось ${num(Math.max(0, left))}R.`;
  };

  const sendTask = () => {
    const p = u.prog;
    if (!p) return say('«30 дней до челленджа»: каждый день одно задание на 10 минут, с 11-го дня учебный счёт с правилами проп-фирмы, в конце честный ответ, готов ты или рано.', [[['Начать сегодня', 'p:start']]]);
    if (p.done >= TASKS.length) return sendVerdict();
    if (!taskOpen()) return say(`День ${p.done} сделан. Следующее задание придёт завтра утром.`);
    const n = p.done + 1, t = TASKS[p.done];
    const rows: Btn[][] = t.quiz
      ? t.quiz.options.map((o, i): Btn[] => [[o, `q:${n}:${i}`]])
      : t.kind === 'preset' ? PRESETS.map((x, i): Btn[] => [[x.name, `ps:${n}:${i}`]])
      : [[[t.kind === 'note' ? 'Написать' : t.kind === 'verdict' ? 'Показать итог' : 'Сделал', `d:${n}`]]];
    say(`<b>День ${n} из ${TASKS.length}. ${t.title}</b>\n\n${t.text}` +
      (t.link ? `\n\n<a href="${SITE}${t.link}">Открыть на сайте</a>` : '') +
      (t.quiz ? `\n\n<b>Проверь себя.</b> ${t.quiz.q}` : ''), rows);
  };
  const finishTask = (n: number) => {
    u.prog!.done = n;
    u.prog!.doneOn = today;
  };
  const sendVerdict = () => {
    const v = verdict(u);
    if (!v) return say('Для итога нужен учебный счёт, а его нет.');
    say(`<b>${v.ready ? 'По дисциплине ты готов' : 'Пока рано'}</b>\n\n` +
      v.checks.map((c) => `${c.ok ? '✅' : '❌'} ${c.text}.`).join('\n') + '\n\n' +
      (v.ready
        ? 'Ты месяц держал правила. Это не обещание, что челлендж будет пройден: месяца мало, чтобы доказать прибыльность системы. Если решишь идти, бери взнос, который не жалко потерять.'
        : 'Это не приговор. Крестики показывают, над чем работать. Челлендж никуда не денется, а взнос останется у тебя.') +
      '\n\nЭто учебная оценка, не инвестиционная рекомендация.',
      [[['Новый круг: 30 дней заново', 'p:again']]]);
  };
  const sendToday = (hello: boolean) => {
    const d = day();
    const weekend = isWeekend(today);
    say([
      hello ? `Доброе утро! ${human(today)}.` : `<b>${human(today)}</b>`,
      newsText(),
      weekend ? '' : limitText(d),
      hello && !d.t.length ? '' : stateText(d),
      accountText(),
    ].filter(Boolean).join('\n\n'));
  };
  const sendSettings = () => {
    say(`<b>Настройки</b>\nРиск на сделку: ${num(u.s.risk)}%\nЛимит дня: −${num(u.s.lim)}R\nУтреннее сообщение: ${u.s.morning}\nЧасовой пояс: ${u.s.tz}, сейчас ${local(now, u.s.tz).time}` +
      (u.note ? `\nТвои слова на плохой день: «${esc(u.note)}»` : '') +
      (u.next ? '\n\nЧасть изменений вступит в силу завтра.' : '') +
      '\n\n/stop выключить сообщения, /delete удалить все данные, /privacy что я храню.',
      [[['Риск', 'set:risk'], ['Лимит дня', 'set:lim']], [['Время утра', 'set:morning'], ['Часовой пояс', 'set:tz']], [['Слова на плохой день', 'set:note']]]);
  };
  const ask = (what: 'tz' | 'risk' | 'lim' | 'morning') => {
    if (what === 'tz') {
      u.await = 'tz';
      say('Где ты живёшь? Это нужно, чтобы новости приходили по твоему времени. Если города нет, напиши пояс так: Europe/Warsaw.', ZONES.map((r) => r.map(([t, z]): Btn => [t, 'v:tz:' + z])));
    }
    if (what === 'risk') say('Сколько процентов счёта ты рискуешь в одной сделке? Это и есть твой 1R.', [[['0.25%', 'v:risk:0.25'], ['0.5%', 'v:risk:0.5']], [['1%', 'v:risk:1'], ['2%', 'v:risk:2']]]);
    if (what === 'lim') say('После какого убытка за день ты останавливаешься? Например, −2R это две полные сделки в минус.', [[['−1R', 'v:lim:1'], ['−2R', 'v:lim:2'], ['−3R', 'v:lim:3']]]);
    if (what === 'morning') say('Когда присылать утреннее сообщение?', [[['06:00', 'v:morning:06:00'], ['07:00', 'v:morning:07:00'], ['08:00', 'v:morning:08:00']], [['09:00', 'v:morning:09:00'], ['10:00', 'v:morning:10:00']]]);
  };

  // ----- стоп-кран -----
  const myWords = () => (u.note ? `\n\nТвои слова: «${esc(u.note)}»` : '');
  const checkBlown = (before: Account | null) => {
    const a = account(u);
    if (a?.blown && !before?.blown) {
      say(`Учебный счёт сгорел: ${a.blown === 'day' ? 'дневной' : 'общий'} лимит. В настоящем челлендже попытка закончилась бы здесь. Хорошо, что это учёба. Задания идут дальше, счёт можно открыть заново.`, [[['Открыть счёт заново', `acc:${u.prog!.attempt}`]]]);
    }
  };
  /** Пересчитать стоп-кран после новой или исправленной сделки. */
  const guard = (freshLoss: boolean) => {
    const d = day(), net = sum(d.t);
    if (net <= -d.lim + EPS) {
      if (u.stop?.why !== 'limit') {
        u.stop = { d: today, why: 'limit' };
        u.pause = null;
        say(`🛑 <b>Стоп-кран.</b> Итог дня ${R(net)}, лимит −${num(d.lim)}R выбран.${myWords()}\n\nЗакрой терминал. Открытые сделки веди по плану, новых сегодня нет. Завтра лимит снова полный.`);
      }
      return;
    }
    if (u.stop?.why === 'limit') {
      u.stop = null;
      say('После исправления лимит не выбран, стоп снят.');
    }
    if (freshLoss && streak(d.t) >= 2 && !stopped()) {
      const n = streak(d.t);
      say(`✋ ${plural(n, 'минус', 'минуса', 'минусов')} подряд.${myWords()}\n\nСейчас легко начать отыгрываться. Остановимся?`,
        [[['Стоп до завтра', `st:${today}:stop`]], [['Пауза 30 минут', `st:${today}:pause`]], [['Продолжаю по плану', `st:${today}:go`]]]);
    }
  };
  const addTrade = (r: number, after: boolean) => {
    const before = account(u), d = day();
    const t: Trade = { id: ++u.seq, r };
    if (after) t.after = true;
    if (u.prog?.attempt && !before?.blown) t.a = u.prog.attempt;
    d.t.push(t);
    const fix = (v: number): Btn => [R(v), `r:${t.id}:${v}`];
    say(`Записал ${r ? R(r) : '0R'}. Итог дня: <b>${R(sum(d.t))}</b>, лимит −${num(d.lim)}R.` +
      (after ? '\nЭто новая сделка после стопа. Отметил как нарушение, она войдёт в итог. Остановиться ещё не поздно.' : '') +
      (r ? '\nЕсли было не ровно 1R, поправь:' : ''),
      [...(r < 0 ? [[fix(-0.5), fix(-1.5), fix(-2)]] : r > 0 ? [[fix(0.5), fix(1.5), fix(2), fix(3)]] : []), [['Отменить запись', `r:${t.id}:x`]]]);
    guard(r < 0);
    checkBlown(before);
  };
  const onTrade = (r: number) => {
    if (!stopped()) return addTrade(r, false);
    say('Ты сейчас на стопе. Что это за сделка?', [[['Закрылась старая', `n:${today}:${r}:old`]], [['Открыл новую', `n:${today}:${r}:new`]]]);
  };

  // ----- настройки -----
  const setValue = (key: keyof Settings, raw: string) => {
    let value: string | number = raw;
    if (key === 'tz') {
      if (!validTz(raw)) return say('Не знаю такого пояса. Напиши в виде Europe/Warsaw или выбери кнопку.', ZONES.map((r) => r.map(([t, z]): Btn => [t, 'v:tz:' + z])));
      u.await = null;
    } else if (key === 'morning') {
      if (!/^(0[6-9]|10):00$/.test(raw)) return;
    } else {
      value = Number(raw);
      if (!(key === 'risk' ? [0.25, 0.5, 1, 2] : [1, 2, 3]).includes(value)) return;
    }
    if (u.setup) {
      if (u.setup !== key) return;
      Object.assign(u.s, { [key]: value });
      const order = ['tz', 'risk', 'lim', 'morning'] as const;
      const nextKey = order[order.indexOf(u.setup) + 1];
      if (nextKey) { u.setup = nextKey; return ask(nextKey); }
      u.setup = null;
      today = local(now, u.s.tz).date;
      u.morningOn = today; // первое утро будет завтра
      if (now >= zoned(today, EVENING, u.s.tz)) u.eveningOn = today;
      say('Готово. Закрыл сделку, нажми кнопку внизу: минус, плюс или ноль. Два минуса подряд, и я предложу остановиться. Лимит выбран, и день закончен.\n\nТерминал я не вижу и заблокировать не могу. Я работаю, только если ты отмечаешь честно.');
      sendToday(false);
      return sendTask();
    }
    const d = u.log.find((x) => x.d === today);
    const busy = !!d?.t.length || !!u.stop || u.pause !== null;
    // Ослабить правила посреди торгового дня нельзя, ужесточить можно сразу.
    const looser = (key === 'risk' || key === 'lim') ? (value as number) > u.s[key] : key === 'tz';
    if (busy && looser) {
      u.next = { from: addDays(today, 1), s: { ...u.next?.s, [key]: value } };
      return say('Принял, но изменение включится завтра. Посреди торгового дня правила не ослабляем.');
    }
    if (u.next) {
      delete u.next.s[key];
      if (!Object.keys(u.next.s).length) u.next = null;
    }
    Object.assign(u.s, { [key]: value });
    if (key === 'tz') {
      today = local(now, u.s.tz).date;
      if (u.morningOn && u.morningOn > today) u.morningOn = today;
    }
    if (d && key === 'risk' && !d.t.length) d.risk = value as number;
    if (d && key === 'lim') { d.lim = value as number; say('Сохранил.'); return guard(false); }
    if (key === 'risk' && d?.t.length) return say('Сохранил. Сегодняшние сделки считаю по прежнему риску, новый риск начнётся завтра.');
    say('Сохранил.');
  };

  // ----- тик -----
  if (input.t === 'tick') {
    if (u.off || u.setup) return { user: u, out };
    if (u.pause !== null && now >= u.pause) {
      u.pause = null;
      if (!u.stop) say('30 минут прошли. Перед следующей сделкой ответь себе:\n1. Сетап записан?\n2. Объём обычный, не больше?\n3. Я не пытаюсь вернуть минус?\n\nЕсли хоть раз «нет», лучше закончить.', [[['Три раза да', `st:${today}:ok`]], [['Стоп до завтра', `st:${today}:stop`]]]);
    }
    const mAt = zoned(today, u.s.morning, u.s.tz);
    if (now >= mAt && (u.morningOn ?? '') < today) {
      u.morningOn = today;
      if (now - u.seen > QUIET_AFTER) {
        u.off = true;
        u.pause = null;
        say('Неделю тебя не слышно, поэтому перестаю писать. Захочешь вернуться, нажми /start: всё сохранено, продолжим с того же места.');
        return { user: u, out };
      }
      if (now < mAt + LATE) {
        sendToday(true);
        if (taskOpen()) sendTask();
      }
    }
    const eAt = zoned(today, EVENING, u.s.tz);
    if (now >= eAt && (u.eveningOn ?? '') < today) {
      u.eveningOn = today;
      const d = u.log.find((x) => x.d === today);
      if (now < eAt + LATE) {
        if (d?.t.length) {
          say(`Итог дня: <b>${R(sum(d.t))}</b>, сделок ${d.t.length}. Ты держал свои правила: сетап, объём, стоп?` + (taskOpen() ? '\n\nИ задание дня ещё ждёт, оно на 10 минут.' : ''),
            [[['Да, все', `ev:${today}:y`], ['Нет, сорвался', `ev:${today}:n`]]]);
        } else if (taskOpen()) say('Задание дня ещё ждёт. Это 10 минут, кнопка «🎯 Задание».');
      }
    }
    return { user: u, out };
  }

  // ----- человек что-то сделал -----
  u.seen = now;
  if (input.t === 'text') {
    const text = input.text.trim();
    const cmd = text.startsWith('/') ? text.split(/[\s@]/)[0] : '';
    if (cmd === '/start') {
      u.await = null;
      if (u.setup) {
        u.setup = 'tz';
        say('Привет! Я «Стоп-кран». Утром пишу, какие сегодня важные новости и какой у тебя лимит убытка. После двух минусов подряд предлагаю остановиться. А за 30 дней могу подготовить тебя к челленджу.\n\nСигналов и советов по сделкам не даю. Торговля Forex и CFD связана с высоким риском потерять деньги.\n\nНастроим за минуту.');
        ask('tz');
      } else {
        if (u.off) { u.off = false; if (now >= zoned(today, u.s.morning, u.s.tz)) u.morningOn = today; }
        say('Я на месте.');
        sendToday(false);
      }
      return { user: u, out };
    }
    if (cmd === '/privacy') {
      say('Я храню: номер твоего Telegram-аккаунта, часовой пояс, риск и лимит в процентах и R, отмеченные результаты сделок, ответы на задания и фразу, которую ты написал себе. Имя, телефон, суммы на счёте и названия инструментов не храню.\n\nДанные нужны только для работы бота, никому их не передаю. Автор видит общую статистику: сколько людей и до какого дня дошли. Удалить всё сразу и навсегда: /delete.');
      return { user: u, out };
    }
    if (cmd === '/stop') {
      u.off = true; u.pause = null;
      say('Больше не пишу первым. Кнопки работают, а вернуть сообщения можно командой /start.');
      return { user: u, out };
    }
    if (u.await === 'note' && !cmd && !MENU.flat().includes(text)) {
      if (!text || text.length > 300) { say('Нужна короткая фраза, до 300 знаков.'); return { user: u, out }; }
      u.note = text;
      u.await = null;
      say('Запомнил. Покажу, когда сработает стоп-кран.');
      if (taskOpen() && TASKS[u.prog!.done].kind === 'note') {
        finishTask(u.prog!.done + 1);
        say(`День ${u.prog!.done} сделан. Следующее задание придёт завтра утром.`);
      }
      return { user: u, out };
    }
    if (u.await === 'tz' && !cmd && !MENU.flat().includes(text)) { setValue('tz', text); return { user: u, out }; }
    if (u.setup) { ask(u.setup); return { user: u, out }; }
    u.await = null;
    if (text === MENU[0][0]) onTrade(-1);
    else if (text === MENU[0][1]) onTrade(1);
    else if (text === MENU[0][2]) onTrade(0);
    else if (text === MENU[1][0] || cmd === '/today') sendToday(false);
    else if (text === MENU[1][1] || cmd === '/task') sendTask();
    else if (text === MENU[1][2] || cmd === '/settings') sendSettings();
    else say('Я понимаю только кнопки. Закрыл сделку: «Минус», «Плюс» или «Ноль». Остальное: /today, /task, /settings, /privacy, /stop, /delete.');
    return { user: u, out };
  }

  // ----- кнопка под сообщением -----
  const [k, a = '', b = '', c = ''] = input.data.split(':');
  if (k === 'v') {
    setValue(a as keyof Settings, input.data.slice(`v:${a}:`.length));
  } else if (u.setup) {
    ask(u.setup);
  } else if (k === 'set') {
    if (a === 'note') { u.await = 'note'; say('Напиши одну-две фразы себе на момент, когда хочется отыграться.'); }
    else ask(a as 'tz' | 'risk' | 'lim' | 'morning');
  } else if (k === 'r') {
    const d = day(), i = d.t.findIndex((t) => t.id === +a);
    if (i < 0) { say('Эту запись уже не поправить: она отменена или день закончился.'); return { user: u, out }; }
    const before = account(u);
    if (b === 'x') d.t.splice(i, 1);
    else if (Number.isFinite(+b) && Math.abs(+b) <= 3) d.t[i].r = +b;
    say(`${b === 'x' ? 'Отменил' : 'Поправил'}. Итог дня: <b>${R(sum(d.t))}</b>.`);
    guard(false);
    checkBlown(before);
  } else if (k === 'n') {
    if (a !== today) say('Это кнопка за прошлый день. Отметь сделку заново.');
    else if ([-1, 0, 1].includes(+b)) addTrade(+b, c === 'new');
  } else if (k === 'st') {
    if (a !== today) say('Это кнопка за прошлый день, сегодня новый лимит.');
    else if (u.stop) say('День уже закрыт. До завтра.');
    else if (b === 'stop') {
      u.stop = { d: today, why: 'self' };
      u.pause = null;
      say('Хорошее решение. На сегодня всё, утром напишу. Закрой терминал, чтобы не смотреть на цену.');
    } else if (b === 'pause') {
      u.pause = now + PAUSE;
      say(`Пауза до ${local(u.pause, u.s.tz).time}. Отойди от графика, я напишу.`);
    } else if (b === 'go') say(`Хорошо. Объём прежний, только по записанному сетапу. ${stateText(day())}`);
    else if (b === 'ok') say('Тогда по плану и обычным объёмом.');
  } else if (k === 'ev') {
    const d = u.log.find((x) => x.d === a);
    if (d) {
      d.ok = b === 'y' ? 'y' : 'n';
      say(b === 'y' ? 'Записал. Такие дни и есть результат.' : 'Спасибо за честность. Запиши в журнал, что случилось прямо перед срывом. Завтра новый день.');
    }
  } else if (k === 'p') {
    if (a === 'start' && !u.prog || a === 'again' && u.prog && u.prog.done >= TASKS.length) {
      if (u.prog) for (const d of u.log) for (const t of d.t) delete t.a; // новый круг считаем с нуля
      u.prog = { start: today, done: 0, doneOn: null, right: 0, asked: 0, preset: null, attempt: 0 };
    }
    sendTask();
  } else if (k === 'acc') {
    if (account(u)?.blown && +a === u.prog!.attempt) {
      u.prog!.attempt++;
      say(`Счёт открыт заново, попытка ${u.prog!.attempt}. ${accountText()}`);
    } else say(accountText() || 'Учебный счёт ещё не открыт.');
  } else if (k === 'd' || k === 'q' || k === 'ps') {
    const p = u.prog, n = +a;
    if (!p || !taskOpen() || n !== p.done + 1) { sendTask(); return { user: u, out }; }
    const t = TASKS[n - 1];
    if (k === 'q' && t.quiz && t.quiz.options[+b] !== undefined) {
      const ok = +b === t.quiz.answer;
      p.asked++;
      if (ok) p.right++;
      finishTask(n);
      say(`${ok ? '✅ Верно.' : `❌ Верный ответ: ${t.quiz.options[t.quiz.answer]}.`} ${t.quiz.why}\n\nДень ${n} сделан. Завтра утром следующий.`);
    } else if (k === 'ps' && t.kind === 'preset' && PRESETS[+b]) {
      p.preset = +b;
      p.attempt = 1;
      finishTask(n);
      say(`Счёт открыт. ${accountText()}\n\nДневной лимит считаю по закрытым сделкам от начального баланса. Открытые минусы не вижу, а фирмы часто считают и их.`);
    } else if (k === 'd' && t.kind === 'note') {
      u.await = 'note';
      say('Напиши одну-две фразы и отправь.');
    } else if (k === 'd' && t.kind === 'verdict') {
      finishTask(n);
      sendVerdict();
    } else if (k === 'd' && !t.quiz && !t.kind) {
      finishTask(n);
      say(`Засчитал. День ${n} сделан, завтра утром следующий.`);
    }
  }
  return { user: u, out };
}

/** Когда разбудить бота для этого человека, UTC. null: сам не пишет. */
export function nextAt(u: User, now: number): number | null {
  if (u.off || u.setup) return null;
  const today = local(now, u.s.tz).date, tomorrow = addDays(today, 1);
  const at = (last: string | null, time: string) => zoned((last ?? '') >= today ? tomorrow : today, time, u.s.tz);
  return Math.min(at(u.morningOn, u.s.morning), at(u.eveningOn, EVENING), u.pause ?? Infinity);
}
