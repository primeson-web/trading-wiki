CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,      -- номер чата в Telegram
  state TEXT NOT NULL,         -- JSON, тип User в src/core.ts
  next_at INTEGER,             -- когда писать самим, мс UTC; NULL: не писать
  ver INTEGER NOT NULL,
  upd INTEGER NOT NULL         -- последний обработанный update_id
);
CREATE INDEX IF NOT EXISTS users_next ON users (next_at) WHERE next_at IS NOT NULL;
