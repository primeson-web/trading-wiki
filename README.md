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
npm run objects   # картинки 3D-предметов (сами предметы: src/scripts/objects.js)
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

## Проп-фирмы и сторож правил

Раздел `/firms/`: каталог и страница на каждую фирму. Данные и история изменений: `src/data/prop-firms.json`, логика `tools/prop-rules.mjs`, рисунки `src/lib/firms.ts`, лента для бота `/prop-rules.json`.

```bash
npm run prop               # когда какую фирму сверяли
npm run prop check ftmo    # открой ссылку, сравни, Enter если совпадает
npm run prop retract <id> "причина"   # отозвать ошибочное изменение
npm run test:prop
```

- Сверяет человек в браузере. Робота сюда не добавлять: условия большинства фирм (FundedNext, E8, Blue Guardian, Goat, AquaFunded, Funded Trader Markets, BrightFunded, Tradeify FX) запрещают автоматический сбор, защиту FundingPips не обходим.
- `confirmedAt: null` это черновик. На сайт и в ленту он не попадает.
- Цены без скидок, правило вида `price-10000`. Страница с ценами в `priceSource`.
- 15 фирм: подтверждённые выплаты за 30 дней по payoutjunction.com на 23.12.2026 среди Forex/CFD, плюс FTMO, которого там нет.
- Письма The Trusted Prop об изменениях это только сигнал: сверяй по странице самой фирмы, чужие тексты не копируй. Полная сверка раз в месяц.
- Логотипы фирм не используем, рейтингов и реферальных ссылок нет.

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
- Карта рынка (`MarketMap`): тексты, стрелки и источники в `src/data/market-map.ts`, реальные случаи вырезает `node tools/market-cases.mjs` в `src/data/market-cases.json`. Стрелку ставим только там, где её показывают исследования. Поведение страницы в `src/scripts/market-map.ts`, 3D-сцена в `src/scripts/market-scene.js`; без WebGL и при выключенной анимации остаётся простая схема.
- Цена ошибки (`MistakeCost`): модель двойников в `src/lib/habits.ts`. Допущение «после стопа две идеи из трёх неверные» задаёт `GOOD_AFTER_STOP`; цифры в тексте страницы `mistake-cost.mdx` посчитаны при нём. Челлендж, частота срывов и правило двух убытков там же (`Way`, `Limits`). 3D-сцена `src/scripts/twins.js`: без WebGL остаётся график, при reduced-motion рисуются отдельные кадры. Привычка, которую посетитель включил сам, шлёт событие `pfx-use`.
- Тесты расчётов: `npm test`.
- «Проверь себя»: вопросы в `tools/quizzes.py` → frontmatter `quiz` → `Quiz.astro`.
- Время чтения, уровень, прогресс чтения: `src/components/PageTitle.astro`.
- Первый экран: путь по японским свечам. Сцена `src/scripts/world.js` (график пути в `MOVES`, туман, лучи), человек `src/scripts/walker.js`, жидкая маска под курсором `src/scripts/fluid.ts`, связь с прокруткой `src/scripts/journey.ts`. Человек останавливается за одну свечу до вершины: победа показана как цель, не как результат.
- Кадр для OG-картинки главной: `tools/og-scene.jpg` (снимок сцены без текста).
- 3D-предметы: набор в `src/scripts/models.ts`, вставка через `src/components/Obj.astro` (сначала картинка, на мощных устройствах живая модель, `src/scripts/views.ts`). Предмет в шапке страницы: `src/lib/page-look.ts`.
- Адаптивное качество 3D: `src/scripts/quality.ts`. `tuner` рисует мельче, если кадры медленные, и возвращает чёткость, если это не помогло (айфон в режиме энергосбережения сам держит 30 кадров). reduced-motion = статичный кадр.
- Запуск 3D без замирания: `src/scripts/warm.js`. Новая сцена до первого кадра ждёт `warm` (шейдеры в фоне), тяжёлые шаги разделяет `breathe`. На телефоне сцены пути и статей без касаний идут в 30 кадров.

## Игра «Выживи 30 сделок» и терминал
- Страница `src/pages/game/index.astro`, стили `src/styles/terminal.css`, сборка экрана `src/scripts/survive.ts`.
- Ход торговли `src/lib/engine.ts` (без DOM, тесты `tests/engine.test.ts`): часы сессии, ордера, несколько целей, безубыток, лимиты, маржа, свопы, перемотка назад. Экран узнаёт о событиях через `Event`.
- Лента рынка и таймфреймы `src/lib/replay.ts`. Время `t` считается в пятиминутках, минута равна 0,2. Время терминала: Нью-Йорк плюс 7 часов. Свечи любого таймфрейма собираются только из прошедших минут.
- График свой, на canvas: `src/scripts/term-chart.ts`. Чужих библиотек графиков нет. Заявка и линии: `term-order.ts`, аналитика и журнал: `term-dash.ts` и `src/lib/stats.ts`, главный экран: `term-home.ts`, элементы и значки: `term-dom.ts`.
- Режимы (`src/lib/survive.ts`): `own` выживание, `prop` челлендж со своими лимитами, `free` своя сессия. Назад мотает только `free`, в остальных даты спрятаны до конца.
- Минутные свечи `src/data/m1/*.bin` (gzip) и `src/data/m1.json`. Валюты 2021 и 2022 года из тиков [10.5281/zenodo.7411078](https://doi.org/10.5281/zenodo.7411078) (Fatouros, Tripodi, CC BY 4.0): архивы скачать отдельно и запустить `python3 tools/ticks.py <архивы.zip>`. За 2019 год индексы, металлы и валюты из [10.5281/zenodo.3886895](https://doi.org/10.5281/zenodo.3886895) (Spring Techno, CC BY 4.0): `python3 tools/cfd.py <папка>` сам скачает нужную часть (720 МБ) и срежет ложные котировки. Источники указаны в игре. Объёма в архивах нет.
- Список инструментов: `src/lib/instruments.ts`. У шести пар два архива: `EURUSD` (2021 и 2022) и `EURUSD19`. Архивы вместе не торгуются. Ссылка-вызов хранит точное имя.
- Дневные курсы до начала архива: ФРС H.10 (`tools/h10.py`). Новости `src/data/news.json`: `tools/news.py`. Пересборка данных меняет рынок в старых ссылках-вызовах `?s=`.
- Индикаторы, формулы и виды графика: `src/lib/indicators.ts`. Время сессий и пояса: `src/lib/clock.ts`. Разбор ошибок: `src/lib/review.ts`. Счёт, маржа, свопы: `src/lib/account.ts`. Вид графика: `src/lib/look.ts`.
- Рисование: геометрия `src/lib/draw.ts`, палец и мышь `src/scripts/survive-draw.ts`. Точка хранит время и цену, поэтому рисунок стоит на месте на любом таймфрейме.
- В браузере игрока: `pfx-survive` (партия, v: 2, ver: 8), `pfx-survive-day` (график дня), `pfx-survive-free` (свои сессии, до 12), `pfx-survive-log` (итоги), `pfx-survive-ws` (раскладка и настройки), `-look`, `-draw`, `-sound`. Старые партии переводит `openSave`. `trades[].r` из `pfx-survive` читает проверка готовности.
- График дня: рынок задаёт дата (`dailyOf` в `survive.ts`). Смена порядка `main` в `instruments.ts` меняет график дня.
- `npm run check:game` проверяет, что график не подглядывает в будущее, случайный вход не даёт преимущества, а новости стоят в свою минуту. Идёт пару минут, можно по частям: `npm run check:game -- EURUSD XAUUSD`.

## Связи между разделами
- Все переходы «статья → инструмент или игра» лежат в `src/data/links.ts`. Из этого списка строятся блоки «Попробуй сам» в статье (`Practice.astro`), «Попробуй на деле» в разделе (`SectionList.astro`), «Что дальше» и «Почитать по теме» под инструментом (`ToolLinks.astro`).
- Новая статья: добавь строку в `PRACTICE`, иначе упадёт `npm test`. Новый инструмент: добавь `NEXT`, а статьи под ним появятся сами из `PRACTICE`. Порядок статей можно задать в `FIRST`.
- Ошибка из разбора партии ведёт туда, где она разобрана: `MISTAKES`.
- `npm run check:links` после сборки ищет битые ссылки и якоря.

## Вид статей
- Страницы с полем `section` получают свою шапку, меню «Все темы» и содержание свечами: `src/components/Header.astro`, `MarkdownContent.astro`, стили `src/styles/article.css`. Боковое меню Starlight для них выключено в `src/route-data.ts`.
- Блоки собирает `tools/gen_articles.py` из обычной разметки: ```` ```text ```` становится формулой с дробью (`src/lib/formula.ts`), список, где каждый пункт начинается с `**Термин**:`, становится колонками терминов, единственный короткий `**результат**` внутри `<Example>` выносится крупно.
- Вручную: `<Example result="10%" label="просадка от пика">`, `<Scene kind="pit" />` (3D-сцена: не больше одной на статью; виды это ключи `SCENES`; расчёты и тексты в `src/lib/scenes.ts`, рисование в `src/scripts/stage.js`).
- Страницы разделов (`/wiki/risk/`) рисует `src/components/SectionList.astro`: порядок, уровень, время и пройденные викторины.
- Предмет в шапке статьи задаёт `src/lib/page-look.ts`. Фон плит: `python tools/slab.py`.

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

## Вопрос дня
- Страница `/tools/daily-question/`: `src/components/DailyQuestion.astro`, 3D-график `src/scripts/day-scene.js`. Тексты, расчёты и календарь: `src/lib/question.ts` (тесты `tests/question.test.ts`).
- Ситуации вырезает из архива игры `node tools/questions.mjs --show` в `src/data/daily/*.json`: 7 тем по дням недели, по 52 вопроса, год без повторов. Отбор не смотрит на то, чем кончилась сделка. Пересборка меняет вопросы на все дни, в том числе уже отвеченные.
- Направление рынка не спрашиваем: ответ всегда виден на графике или считается.
- В браузере: `pfx-daily`, дата → [вариант, верно, в свой день]. В паспорт идут только ответы в свой день.

## Паспорт трейдера
- Страница `/passport/`: `src/components/Passport.astro`. Очки, уровни и штампы: `src/lib/passport.ts` (тесты `tests/passport.test.ts`), рисунки и карточка 1080×1920: `src/scripts/passport-art.ts`.
- Список статей и разделов собирается при сборке (`src/lib/catalog.ts`): новая статья или раздел попадает сама. Значок и цвет штампа нового раздела: `GLYPH` и `LOOK` в `passport-art.ts`, без них будет звезда.
- Уровень: очки плюс штампы (`LEVELS`). Полученный штамп остаётся навсегда, поэтому новые статьи ничего не отбирают. Прибыль в игре очков не даёт.
- Новый инструмент со штампом: добавить в `TOOLS` (`passport.ts`) и на странице инструмента отправлять `dispatchEvent(new CustomEvent('pfx-use', { detail: { tool: 'id страницы', step: 'что сделал' } }))`. Штамп виден, только если страница `/tools/<id>/` есть на сайте.
- В браузере: `pfx-passport` (имя, дата, штампы, очки по дням), `pfx-read` (дочитанные статьи), `pfx-review` (повторы викторин), `pfx-tools` (шаги в инструментах). Остальное читается из `pfx-quiz`, `pfx-trainer`, `pfx-survive-log`: при смене их формата правь и `passport.ts`.
- Копия прогресса в файл и обратно: `src/components/PassportCopy.astro`, соединение двух копий `restore()`.
- Строка под статьёй и инструментом, сообщение о штампе: `src/components/PassportStrip.astro`, слушает событие `pfx-progress` из `src/lib/progress.ts`.
