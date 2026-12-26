import { MENU, type Out } from './core.ts';

export class TgError extends Error {
  code: number;
  constructor(code: number, message: string) { super(message); this.code = code; }
}

export async function call(token: string, method: string, body: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: unknown };
  if (!json.ok) throw new TgError(res.status, `${method}: ${json.description ?? res.status}`);
  return json.result;
}

export function send(token: string, chat: number, o: Out) {
  return call(token, 'sendMessage', {
    chat_id: chat, text: o.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    reply_markup: o.inline
      ? { inline_keyboard: o.inline.map((r) => r.map(([text, callback_data]) => ({ text, callback_data }))) }
      : { keyboard: MENU.map((r) => r.map((text) => ({ text }))), resize_keyboard: true, is_persistent: true },
  });
}
