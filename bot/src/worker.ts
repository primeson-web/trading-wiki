import { newUser, nextAt, step, type Input, type Out, type User } from './core.ts';
import { call, send, TgError } from './telegram.ts';

export interface Env {
  DB: D1Database;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  ADMIN_ID?: string;
}
type Update = {
  update_id: number;
  message?: { chat: { id: number; type: string }; from?: { id: number }; text?: string };
  callback_query?: { id: string; from: { id: number }; data?: string; message?: { message_id: number; chat: { id: number; type: string } } };
};

// На бесплатном тарифе 50 подзапросов за запуск. На человека уходит до 5: чтение, запись и до 3 сообщений.
const BATCH = 9;

/** Применить событие к состоянию. Версия защищает от гонки между кнопкой и расписанием. */
async function apply(env: Env, id: number, input: Input, now: number, updateId = 0): Promise<Out[]> {
  for (let i = 0; i < 4; i++) {
    const row = await env.DB.prepare('SELECT state, ver, upd FROM users WHERE id = ?').bind(id).first<{ state: string; ver: number; upd: number }>();
    if (updateId && row && updateId <= row.upd) return []; // Telegram повторил доставку
    if (!row && input.t === 'tick') return [];
    const { user, out } = step(row ? (JSON.parse(row.state) as User) : newUser(id, now), input, now);
    const state = JSON.stringify(user), next = nextAt(user, now);
    const res = row
      ? await env.DB.prepare('UPDATE users SET state = ?, next_at = ?, ver = ver + 1, upd = MAX(upd, ?) WHERE id = ? AND ver = ?').bind(state, next, updateId, id, row.ver).run()
      : await env.DB.prepare('INSERT OR IGNORE INTO users (id, state, next_at, ver, upd) VALUES (?, ?, ?, 1, ?)').bind(id, state, next, updateId).run();
    if (res.meta.changes) return out;
  }
  throw new Error('state conflict');
}

async function deliver(env: Env, id: number, out: Out[]) {
  for (const o of out) {
    try {
      await send(env.BOT_TOKEN, id, o);
    } catch (e) {
      if (e instanceof TgError && e.code === 403) { // человек заблокировал бота
        await env.DB.prepare('UPDATE users SET next_at = NULL WHERE id = ?').bind(id).run();
        return;
      }
      console.error('send failed', e instanceof Error ? e.message : e);
    }
  }
}

async function stats(env: Env) {
  const r = await env.DB.prepare(`SELECT COUNT(*) n,
    SUM(json_extract(state,'$.setup') IS NULL) ready,
    SUM(json_extract(state,'$.off') = 0 AND json_extract(state,'$.seen') > ?) live,
    SUM(json_extract(state,'$.prog') IS NOT NULL) prog,
    SUM(COALESCE(json_extract(state,'$.prog.done'),0) >= 7) d7,
    SUM(COALESCE(json_extract(state,'$.prog.done'),0) >= 14) d14,
    SUM(COALESCE(json_extract(state,'$.prog.done'),0) >= 30) d30 FROM users`).bind(Date.now() - 3 * 86_400_000).first<Record<string, number>>();
  return `Всего: ${r?.n ?? 0}\nНастроили бота: ${r?.ready ?? 0}\nБыли активны за 3 дня: ${r?.live ?? 0}\nНачали 30 дней: ${r?.prog ?? 0}\nСделали 7 дней: ${r?.d7 ?? 0}\nСделали 14 дней: ${r?.d14 ?? 0}\nДошли до конца: ${r?.d30 ?? 0}`;
}

async function onUpdate(env: Env, up: Update) {
  const q = up.callback_query, m = up.message;
  const chat = q?.message?.chat ?? m?.chat;
  if (!chat || chat.type !== 'private') return;
  const id = chat.id;
  const text = m?.text?.trim() ?? '';

  if (q) {
    // Убрать «часики» и нажатые кнопки. Если не вышло, это не мешает ответу.
    await Promise.allSettled([
      call(env.BOT_TOKEN, 'answerCallbackQuery', { callback_query_id: q.id }),
      call(env.BOT_TOKEN, 'editMessageReplyMarkup', { chat_id: id, message_id: q.message!.message_id }),
    ]);
    if (q.data === 'del:yes') {
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id).run();
      await call(env.BOT_TOKEN, 'sendMessage', { chat_id: id, text: 'Удалил всё. Чтобы начать заново, нажми /start.', reply_markup: { remove_keyboard: true } });
      return;
    }
    if (q.data === 'del:no') return deliver(env, id, [{ text: 'Хорошо, ничего не удалял.', menu: true }]);
    return deliver(env, id, await apply(env, id, { t: 'cb', data: q.data ?? '' }, Date.now(), up.update_id));
  }
  if (text === '/delete') return deliver(env, id, [{ text: 'Удалить все твои данные? Вернуть их будет нельзя.', inline: [[['Удалить', 'del:yes'], ['Оставить', 'del:no']]] }]);
  if (text === '/stats' && env.ADMIN_ID && String(id) === env.ADMIN_ID) return deliver(env, id, [{ text: await stats(env), menu: true }]);
  return deliver(env, id, await apply(env, id, { t: 'text', text }, Date.now(), up.update_id));
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method !== 'POST' || new URL(req.url).pathname !== '/webhook') return new Response('ok');
    if (!env.WEBHOOK_SECRET || req.headers.get('x-telegram-bot-api-secret-token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
    await onUpdate(env, (await req.json()) as Update); // ошибка базы даст 500, и Telegram повторит
    return new Response('ok');
  },
  async scheduled(_e: ScheduledController, env: Env): Promise<void> {
    const now = Date.now();
    const { results } = await env.DB.prepare('SELECT id FROM users WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now, BATCH).all<{ id: number }>();
    for (const { id } of results) {
      try {
        await deliver(env, id, await apply(env, id, { t: 'tick' }, now));
      } catch (e) {
        console.error('tick failed', e instanceof Error ? e.message : e);
      }
    }
  },
};
