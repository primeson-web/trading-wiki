# primeson fx: трейдинг-вики

Astro + Starlight. RU в корне, EN позже через i18n Starlight.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # статика в dist/
npx wrangler deploy   # деплой на Cloudflare (Workers static assets)
```

## Как добавить статью

1. Файл `src/content/docs/wiki/<раздел>/<slug>.mdx`, slug латиницей на английском (`stop-loss`).
2. Frontmatter: `title`, `description` (до ~160 символов), `section`, `level`, `related` (id статей вида `wiki/risk/r-multiple`), опционально `video`, `sources`.
3. Порядок блоков: определение → зачем знать → пример (`<Example>`) → типичные ошибки (`<Mistake>`) → FAQ → `<Related />` → `<Disclaimer />`.
4. Образцы: `wiki/orders/stop-loss.mdx`, `wiki/risk/risk-per-trade.mdx`.

## Правила контента

- Никаких обещаний доходности и сигналов. Цифры в примерах условные.
- Факты, которые меняются (правила проп-фирм, условия брокеров), только со ссылкой на источник и датой.
- Партнёрские ссылки только с явной пометкой и `rel="sponsored"`.

## TODO

- Боевой домен в `astro.config.mjs` (`site`).
- Ссылка на Telegram в `src/consts.ts`.
- Дисклеймер и политика конфиденциальности: показать юристу.
