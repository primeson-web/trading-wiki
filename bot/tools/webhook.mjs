// Подключить бота к Worker: npm run webhook -- https://stop-kran-bot.<аккаунт>.workers.dev
const { BOT_TOKEN, WEBHOOK_SECRET } = process.env;
const url = process.argv[2]?.replace(/\/$/, '');
if (!BOT_TOKEN || !WEBHOOK_SECRET || !url?.startsWith('https://')) {
  console.error('Нужны BOT_TOKEN и WEBHOOK_SECRET в .dev.vars и адрес Worker первым аргументом.');
  process.exit(1);
}
const call = async (method, body) => {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json();
  console.log(j.ok ? 'ok ' : 'ОШИБКА', method, j.ok ? '' : j.description);
  if (!j.ok) process.exitCode = 1;
};
await call('setMyCommands', { commands: [
  { command: 'today', description: 'Сегодня: новости, лимит, счёт' },
  { command: 'task', description: 'Задание дня' },
  { command: 'settings', description: 'Настройки' },
  { command: 'privacy', description: 'Что я храню' },
  { command: 'stop', description: 'Не писать мне' },
  { command: 'delete', description: 'Удалить мои данные' },
] });
await call('setMyDescription', { description: 'Помогаю вовремя остановиться. Утром: важные новости и твой лимит убытка. После двух минусов подряд: стоп-кран. И 30 дней подготовки к челленджу. Без сигналов и советов. Торговля Forex и CFD связана с высоким риском потерять деньги.' });
// Одно соединение: Telegram присылает события строго по порядку. Для пилота скорости хватает.
await call('setWebhook', { url: url + '/webhook', secret_token: WEBHOOK_SECRET, max_connections: 1, allowed_updates: ['message', 'callback_query'] });
