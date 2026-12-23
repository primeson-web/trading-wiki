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
npm run objects # картинки 3D-предметов в public/obj/ из src/scripts/models.ts (нужен Chromium)
npm run og    # OG-картинки 1200×630 в public/og/ (нужен Chromium: npx playwright install chromium)
```

Статьи сейчас лежат как данные в `tools/articles_a.py`, `tools/articles_b.py` и `tools/articles_c.py` (рынки, экономика, «почему так»). Можно править MDX напрямую, но тогда не запускай `npm run gen`, иначе правки перезапишутся.

## Как добавить статью

1. Файл `src/content/docs/wiki/<раздел>/<slug>.mdx`, slug латиницей на английском (`stop-loss`).
2. Frontmatter: `title`, `description` (до ~160 символов), `section`, `level`, `related` (id статей вида `wiki/risk/r-multiple`), `faq` (список `q`/`a`), опционально `video`, `sources`.
3. Порядок блоков: определение → зачем знать → пример (`<Example>`) → типичные ошибки (`<Mistake>`) → `<Faq />` → `<Related />` → `<Sources />` (если есть `sources`) → `<Disclaimer />`.
4. Добавь термин в `tools/glossary.py`, если он новый, и перегенерируй OG (`npm run og`).
5. FAQ и статья автоматически попадают в schema.org (`src/route-data.ts`).

## Правила контента

- Никаких обещаний доходности и сигналов. Цифры в примерах условные.
- Факты, которые меняются (правила проп-фирм, условия брокеров), только со ссылкой на источник и датой.
- Партнёрские ссылки только с явной пометкой и `rel="sponsored"`.

## TODO

- Боевой домен в `astro.config.mjs` (`site`).
- Ссылка на Telegram в `src/consts.ts` (`TELEGRAM_URL`): блок подписки на главной и в статьях включится сам.
- Правила риска и статус трека на `/track/`.
- Фаза проекта на главной: `CURRENT` в `src/pages/index.astro`.
- Дисклеймер и политика конфиденциальности: показать юристу.

## v0.4: интерактив
- Главная: «Лаборатория» (`src/scripts/lab.ts`): 100 трейдеров × 200 сделок в 3D, ползунки винрейт/RR/риск, пресеты. Модель: `src/lib/sim.ts`.
- Инструменты (`src/content/docs/tools/`): размер позиции (`PositionCalc`), Монте-Карло (`SimTool`), просадка (`DrawdownCalc`). Встраиваются в статьи через `EMBED` в `tools/gen_articles.py`.
- Проверка готовности (`ChallengeCheck`): модель в `src/lib/challenge.ts`, правила фирм в `src/data/prop-rules.ts`. Правила меняются: при обновлении сверяй с источником и меняй `checked`, через 60 дней сайт сам предупреждает, что проверка старая.
- Честный проп-баланс (`PropBalance`): расчёты в `src/lib/prop-balance.ts`, записи только в localStorage посетителя.
- Тренажёр (`Trainer`): ситуации в `src/data/trainer.ts`.
- Тесты расчётов: `npm test`.
- «Проверь себя»: вопросы в `tools/quizzes.py` → frontmatter `quiz` → `Quiz.astro`.
- Время чтения, уровень, прогресс чтения: `src/components/PageTitle.astro`.
- Первый экран: часы в два слоя (`src/scripts/watch.ts`), жидкая маска под курсором (`src/scripts/fluid.ts`), сборка в `src/scripts/hero.ts`.
- 3D-предметы: набор в `src/scripts/models.ts`, вставка через `src/components/Obj.astro` (сначала картинка, на мощных устройствах живая модель, `src/scripts/views.ts`). Предмет в шапке страницы: `src/lib/page-look.ts`.
- Адаптивное качество 3D: `src/scripts/quality.ts` (слабые устройства без живых предметов в карточках, авто-понижение при низком FPS, reduced-motion = статичный кадр).

## Игра «Выживи 30 сделок»
- Страница `src/pages/game/index.astro`, правила `src/lib/survive.ts`, лента рынка, ордера и части сделки `src/lib/replay.ts`, сцена `src/scripts/survive-chart.ts`, карточка `src/scripts/survive-card.ts`.
- Дневные курсы до начала архива: ФРС H.10 (общественное достояние, источник указываем). Пересборка: `tools/h10.py`.
- 5-минутные свечи `src/data/m5/`: собраны из тиков [10.5281/zenodo.7411078](https://doi.org/10.5281/zenodo.7411078) (Fatouros, Tripodi, CC BY 4.0, источник указан в игре). Архивы скачать отдельно и запустить `python3 tools/ticks.py <архивы.zip>`.
- За 2019 год там же: индексы, металлы и валюты, минутные CFD-котировки из [10.5281/zenodo.3886895](https://doi.org/10.5281/zenodo.3886895) (Spring Techno, CC BY 4.0). `python3 tools/cfd.py <папка>` сам скачает нужную часть архива (720 МБ). Список инструментов: `src/lib/instruments.ts`. У шести пар два архива: `EURUSD` (2021 и 2022) и `EURUSD19`. Новая партия берёт любой, ссылка-вызов хранит точное имя.
- Новости `src/data/news.json`: `tools/news.py`.
- Пересборка любых данных меняет рынок в старых ссылках-вызовах `?s=`.
- Разбор ошибок `src/lib/review.ts`, индикаторы `src/lib/indicators.ts`, линии поверх графика `src/scripts/survive-over.ts`.
- Рисование: геометрия и правка точек `src/lib/draw.ts` (тесты `tests/draw.test.ts`), палец, мышь и панель `src/scripts/survive-draw.ts`. Точка хранит время и цену, поэтому рисунок стоит на месте на любом таймфрейме. Рисунки лежат в `draws` внутри партии, у каждого инструмента свои, стиль и магнит в `pfx-survive-draw`.
- Отложенные ордера (`orders` внутри партии): вид определяет сторона цены, сработал один, остальные на том же инструменте снимаются. Спорные случаи внутри 5-минутки решаются против игрока (`exitOnFill`), тесты `tests/orders.test.ts`. Части сделки лежат в `parts`, `trades[].r` считает всю сделку.
- Два графика: окна `A` и `B` (`Pane`) в `survive.ts`, таймфрейм второго в `pfx-survive-two`. Второй 3D-график включается только на широком экране. Инструмент у каждого окна свой: `on` внутри партии.
- Несколько инструментов: часы партии `t` (время, а не номер свечи) общие, открытые сделки лежат в `book`, по одной на инструмент. Баланс, средства, маржа, лимиты и свопы: `src/lib/account.ts`, тесты `tests/account.test.ts`. Ставки для свопов и наценка брокера заданы там же. Инструменты из разных архивов (2019 и 2021–2022) вместе не торгуются. Старые партии с `now` и `pos` переводит `enter` в `survive.ts`.
- Вид графика (темы, цвета, угол 3D): `src/lib/look.ts`, хранится в `pfx-survive-look`.
- В браузере игрока: `pfx-survive` (партия, v: 2), `pfx-survive-day` (график дня), `pfx-survive-log` (итоги прошлых партий), `pfx-survive-ind` (индикаторы). `trades[].r` из `pfx-survive` читает проверка готовности.
- График дня: рынок задаёт дата (`dailyOf` в `survive.ts`). Смена порядка `main` в `instruments.ts` меняет график дня.
- `npm run check:game` проверяет, что игра не подглядывает в будущее, случайный вход не даёт преимущества, а новости стоят в свою минуту.

## Деплой: GitHub Pages
- Каждый пуш в `main` собирает и публикует сайт (`.github/workflows/deploy.yml`) на https://primeson-web.github.io/trading-wiki/
- Ссылки от корня (`/wiki/...`) после сборки получают префикс base автоматически (`tools/fix-base.mjs`).
- Свой домен: в workflow поставить `SITE_URL=https://домен`, `BASE_PATH=/`, добавить `public/CNAME` и указать домен в Settings → Pages.
- Превью-сборка с корня: `BASE_PATH=/ npm run build`.

## Прогресс и настройки посетителя
- Поля инструментов (`src/lib/fields.ts`) помнят последние значения в localStorage и открываются с настройками из ссылки: `/tools/monte-carlo/?w=45&rr=1.5`.
- Результаты викторин (`src/lib/progress.ts`) отмечаются на «Начни здесь» и на главной.
- Проверка готовности берёт сделки из игры (`src/lib/game-trades.ts`, читает `pfx-survive` версии 2 и журнал партий `pfx-survive-log`). Прямая ссылка: `/tools/challenge-check/?from=game`.
- Инструменты калькулятора позиции: `src/lib/position.ts`.
