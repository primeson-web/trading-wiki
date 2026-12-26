import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker, { type Env } from '../src/worker.ts';

// D1 поверх обычного SQLite и подставной Telegram.
function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql: string) => {
    let args: never[] = [];
    const st = {
      bind(...a: unknown[]) { args = a as never[]; return st; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { return { meta: { changes: Number(db.prepare(sql).run(...args).changes) } }; },
    };
    return st;
  };
  const sent: { method: string; body: any }[] = [];
  const state = { status: 200 };
  globalThis.fetch = (async (url: string, init: { body: string }) => {
    const method = url.split('/').at(-1)!;
    sent.push({ method, body: JSON.parse(init.body) });
    const ok = state.status === 200;
    return new Response(JSON.stringify(ok ? { ok, result: {} } : { ok, description: 'blocked' }), { status: state.status });
  }) as unknown as typeof fetch;
  const env = { DB: { prepare }, BOT_TOKEN: 'T', WEBHOOK_SECRET: 'S', ADMIN_ID: '7' } as unknown as Env;
  let uid = 0;
  const post = (body: object, secret = 'S') => worker.fetch(new Request('https://x/webhook', {
    method: 'POST', headers: { 'x-telegram-bot-api-secret-token': secret }, body: JSON.stringify({ update_id: ++uid, ...body }),
  }), env);
  const chat = { id: 7, type: 'private' };
  return {
    db, sent, state, env, post,
    text: (text: string) => post({ message: { chat, text } }),
    cb: (data: string) => post({ callback_query: { id: '1', from: { id: 7 }, data, message: { message_id: 5, chat } } }),
    texts: () => sent.filter((x) => x.method === 'sendMessage').map((x) => x.body.text as string),
    async ready() {
      await this.text('/start');
      for (const v of ['tz:Europe/Berlin', 'risk:0.5', 'lim:2', 'morning:08:00']) await this.cb('v:' + v);
    },
  };
}

test('без секрета событие не принимается', async () => {
  const s = setup();
  assert.equal((await s.post({ message: { chat: { id: 7, type: 'private' }, text: '/start' } }, 'bad')).status, 403);
  assert.equal(s.sent.length, 0);
});

test('настройка, минусы, статистика, удаление', async () => {
  const s = setup();
  await s.ready();
  await s.text('➖ Минус');
  await s.text('➖ Минус');
  assert.match(s.texts().join('\n'), /Стоп-кран/);
  await s.text('/stats');
  assert.match(s.texts().at(-1)!, /Настроили бота: 1/);
  await s.text('/delete');
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM users').get()!.n, 1);
  await s.cb('del:yes');
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM users').get()!.n, 0);
});

test('повторная доставка не записывает сделку дважды', async () => {
  const s = setup();
  await s.ready();
  const up = { update_id: 100, message: { chat: { id: 7, type: 'private' }, text: '➖ Минус' } };
  await s.post(up);
  await s.post(up);
  const st = JSON.parse(s.db.prepare('SELECT state FROM users').get()!.state as string);
  assert.equal(st.log.at(-1).t.length, 1);
});

test('расписание: пишет один раз, а заблокировавшему больше не пишет', async () => {
  const s = setup();
  await s.ready();
  const age = () => {
    const st = JSON.parse(s.db.prepare('SELECT state FROM users').get()!.state as string);
    st.pause = 1;
    s.db.prepare('UPDATE users SET state = ?, next_at = 1').run(JSON.stringify(st));
    s.sent.length = 0;
  };
  const cron = () => worker.scheduled({} as ScheduledController, s.env);
  age();
  await cron();
  assert.equal(s.texts().filter((t) => /30 минут прошли/.test(t)).length, 1);
  const n = s.sent.length;
  await cron();
  assert.equal(s.sent.length, n);
  age();
  s.state.status = 403;
  await cron();
  assert.equal(s.db.prepare('SELECT next_at FROM users').get()!.next_at, null);
});

test('в группах бот молчит', async () => {
  const s = setup();
  await s.post({ message: { chat: { id: -5, type: 'group' }, text: '/start' } });
  assert.equal(s.sent.length, 0);
});
