# primeson fx: трейдинг-вики

Astro + Starlight. RU в корне, EN позже через i18n Starlight.

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # статика в dist/
npx wrangler deploy   # деплой на Cloudflare (Workers static assets)
```

## Генераторы

```bash
npm run gen   # статьи из tools/articles_*.py + глоссарий из tools/glossary.py
npm run og    # OG-картинки 1200×630 в public/og/ (нужен Chromium: npx playwright install chromium)
```

Статьи сейчас лежат как данные в `tools/articles_a.py` и `tools/articles_b.py`. Можно править MDX напрямую, но тогда не запускай `npm run gen`, иначе правки перезапишутся.

## Как добавить статью

1. Файл `src/content/docs/wiki/<раздел>/<slug>.mdx`, slug латиницей на английском (`stop-loss`).
2. Frontmatter: `title`, `description` (до ~160 символов), `section`, `level`, `related` (id статей вида `wiki/risk/r-multiple`), `faq` (список `q`/`a`), опционально `video`, `sources`.
3. Порядок блоков: определение → зачем знать → пример (`<Example>`) → типичные ошибки (`<Mistake>`) → `<Faq />` → `<Related />` → `<Disclaimer />`.
4. Добавь термин в `tools/glossary.py`, если он новый, и перегенерируй OG (`npm run og`).
5. FAQ и статья автоматически попадают в schema.org (`src/route-data.ts`).

## Правила контента

- Никаких обещаний доходности и сигналов. Цифры в примерах условные.
- Факты, которые меняются (правила проп-фирм, условия брокеров), только со ссылкой на источник и датой.
- Партнёрские ссылки только с явной пометкой и `rel="sponsored"`.

## Сторож правил проп-фирм

Правила и история изменений: `src/data/prop-rules.json`, страница `/tools/prop-watch/`, лента для бота `/prop-rules.json`.

```bash
npm run prop               # когда какую фирму сверяли
npm run prop check ftmo    # открой ссылку, сравни, Enter если совпадает
npm run prop retract <id> "причина"   # отозвать ошибочное изменение
npm run test:prop
```

- Сверяет человек в браузере. Робота сюда не добавлять: условия FundedNext и E8 запрещают автоматический сбор, защиту FundingPips не обходим.
- Значения с `confirmedAt: null` это черновики. На сайт и в ленту они не попадают, пока их не подтвердили через `check`.
- После сверки: коммит и пуш в `main`.

## TODO

- Боевой домен в `astro.config.mjs` (`site`).
- Ссылка на Telegram в `src/consts.ts` (`TELEGRAM_URL`): блок подписки на главной и в статьях включится сам.
- Правила риска и статус трека на `/track/`.
- Фаза проекта на главной: `CURRENT` в `src/pages/index.astro`.
- Дисклеймер и политика конфиденциальности: показать юристу.

## v0.4: интерактив
- Главная: «Лаборатория» (`src/scripts/lab.ts`): 100 трейдеров × 200 сделок в 3D, ползунки винрейт/RR/риск, пресеты. Модель: `src/lib/sim.ts`.
- Инструменты (`src/content/docs/tools/`): размер позиции (`PositionCalc`), Монте-Карло (`SimTool`), просадка (`DrawdownCalc`). Встраиваются в статьи через `EMBED` в `tools/gen_articles.py`.
- «Проверь себя»: вопросы в `tools/quizzes.py` → frontmatter `quiz` → `Quiz.astro`.
- Время чтения, уровень, прогресс чтения: `src/components/PageTitle.astro`.
- Адаптивное качество 3D: `src/scripts/quality.ts` (слабые устройства без bloom, авто-понижение при низком FPS, reduced-motion = статичный кадр).

## Деплой: GitHub Pages
- Каждый пуш в `main` собирает и публикует сайт (`.github/workflows/deploy.yml`) на https://primeson-web.github.io/trading-wiki/
- Ссылки от корня (`/wiki/...`) после сборки получают префикс base автоматически (`tools/fix-base.mjs`).
- Свой домен: в workflow поставить `SITE_URL=https://домен`, `BASE_PATH=/`, добавить `public/CNAME` и указать домен в Settings → Pages.
- Превью-сборка с корня: `BASE_PATH=/ npm run build`.
