import { MENU, newUser, nextAt, step, type Input, type Out, type User } from '../src/core.ts';
import { TASKS } from '../src/program.ts';
import { addDays, isWeekend, local, zoned } from '../src/time.ts';

const $ = (id: string) => document.getElementById(id)!;
const chat = $('chat');
let u: User, now: number, shown = '', silent = false;

function el(cls: string, text?: string) {
  const d = document.createElement('div');
  d.className = cls;
  if (text) d.textContent = text;
  chat.append(d);
  return d;
}
function clock() {
  const l = local(now, u.s.tz);
  $('clock').textContent = `${l.date.slice(8)}.${l.date.slice(5, 7)}, ${l.time}`;
}
function render(out: Out[]) {
  if (silent) return;
  const { date } = local(now, u.s.tz);
  if (out.length && date !== shown) { shown = date; el('day', new Date(date + 'T12:00:00').toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })); }
  let first: HTMLElement | undefined;
  for (const o of out) {
    const m = el('m');
    first ??= m;
    m.innerHTML = o.text; // текст человека уже экранирован в core.ts
    if (!o.inline) continue;
    const k = el('k');
    for (const row of o.inline) {
      const r = document.createElement('div');
      for (const [t, data] of row) {
        const b = document.createElement('button');
        b.textContent = t;
        b.onclick = () => { k.remove(); el('m me', t); run({ t: 'cb', data }); };
        r.append(b);
      }
      k.append(r);
    }
  }
  chat.querySelectorAll('.m a').forEach((a) => { (a as HTMLAnchorElement).target = '_blank'; (a as HTMLAnchorElement).rel = 'noopener'; });
  clock();
  // Длинный ответ показываем с начала, а не с хвоста.
  chat.scrollTop = first ? Math.min(chat.scrollHeight, first.offsetTop - chat.offsetTop - 12) : chat.scrollHeight;
}
function run(i: Input) {
  const r = step(u, i, now);
  u = r.user;
  render(r.out);
  return r.out;
}
function say(text: string) {
  if (text === '/delete') return reset();
  el('m me', text);
  run({ t: 'text', text });
}
function goto(end: number) {
  for (;;) {
    const n = nextAt(u, now);
    if (n === null || n > end) break;
    now = Math.max(now, n);
    run({ t: 'tick' });
  }
  now = end;
  clock();
}
function reset() {
  chat.textContent = '';
  shown = '';
  now = zoned('2027-01-11', '10:00', 'Europe/Kyiv');
  u = newUser(1, now);
  say('/start');
}
function toTime(t: string) {
  const l = local(now, u.s.tz);
  goto(zoned(l.time < t ? l.date : addDays(l.date, 1), t, u.s.tz));
}
/** Прожить 30 дней теми же кнопками, что и человек, и показать итог. */
function month(good: boolean) {
  reset();
  silent = true;
  const cb = (data: string) => run({ t: 'cb', data });
  ['tz:Europe/Kyiv', 'risk:0.5', 'lim:2', 'morning:08:00'].forEach((v) => cb('v:' + v));
  cb('p:start');
  let date = local(now, u.s.tz).date;
  for (let n = 1; n <= TASKS.length; n++) {
    const t = TASKS[n - 1];
    if (n > 11 && !isWeekend(date)) {
      const trades = good ? [2, -1] : n % 3 ? [-1, -1] : [1.5, -1];
      for (const r of trades) { run({ t: 'text', text: r > 0 ? MENU[0][1] : MENU[0][0] }); if (Math.abs(r) !== 1) cb(`r:${u.seq}:${r}`); }
      if (!good && n % 5 === 0) cb(`n:${date}:-1:new`);
    }
    if (n === TASKS.length) { silent = false; chat.textContent = ''; shown = ''; }
    if (t.kind === 'note') { cb('d:1'); run({ t: 'text', text: 'Рынок будет и завтра.' }); }
    else cb(t.quiz ? `q:${n}:${good || n % 2 ? t.quiz.answer : (t.quiz.answer + 1) % 3}` : t.kind === 'preset' ? `ps:${n}:0` : `d:${n}`);
    if (n === TASKS.length) break;
    goto(zoned(date, '21:00', u.s.tz));
    cb(`ev:${date}:${good || n % 2 ? 'y' : 'n'}`);
    date = addDays(date, 1);
    goto(zoned(date, '10:00', u.s.tz));
  }
}

$('menu').append(...MENU.flat().map((t) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => say(t); return b; }));
$('f').onsubmit = (e) => { e.preventDefault(); const i = $('msg') as HTMLInputElement; const v = i.value.trim(); if (v) { i.value = ''; say(v); } };
$('t30').onclick = () => goto(now + 30 * 60_000);
$('tam').onclick = () => toTime(u.s.morning);
$('tpm').onclick = () => toTime('21:00');
$('good').onclick = () => month(true);
$('bad').onclick = () => month(false);
$('reset').onclick = reset;
reset();
