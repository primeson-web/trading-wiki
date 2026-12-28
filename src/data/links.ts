// Связи сайта: какая статья ведёт к какому инструменту. Один список работает в обе стороны:
// в статье это блок «Попробуй сам» (Practice.astro), под инструментом «Почитать по теме» (ToolLinks.astro),
// на странице раздела «Попробуй на деле» (SectionList.astro). Проверка: tests/links.test.ts.

/** to: адрес, можно с настройками инструмента в ссылке. t: что сделать. d: что увидишь. */
export interface Step { to: string; t: string; d: string }
export type Habit = 'stop' | 'lot' | 'early' | 'revenge';

export const HABITS: Habit[] = ['stop', 'lot', 'early', 'revenge'];
/** «Цена ошибки» с нужными привычками. Остальные выключены, чтобы не мешали настройки с прошлого раза. */
export const costUrl = (on: Habit[], guard = false) => `/tools/mistake-cost/?${HABITS.map((h) => `${h}On=${on.includes(h) ? 1 : 0}`).join('&')}&guardOn=${guard ? 1 : 0}`;
export const mapUrl = (key: string) => `/tools/market-map/?e=${key}`;

const cost = (on: Habit[], t: string, d: string, guard = false): Step => ({ to: costUrl(on, guard), t, d });
const map = (key: string, t: string, d: string): Step => ({ to: mapUrl(key), t, d });
const game = (t: string, d: string): Step => ({ to: '/game/', t, d });
const tool = (path: string, t: string, d: string): Step => ({ to: `/tools/${path}`, t, d });
const trainer = (d: string) => tool('trainer/', 'Ответь на вопросы тренажёра', d);

/** Первый шаг главный: по нему инструмент выбирает, какие статьи показать у себя. */
export const PRACTICE: Record<string, Step[]> = {
	'wiki/basics/forex': [game('Открой живой график', 'Настоящие котировки и придуманные деньги. Купи, продай и посмотри, что вышло.')],
	'wiki/basics/cfd': [game('Поторгуй CFD без денег', 'В игре есть спред, своп и маржа, как у брокера. Только счёт учебный.')],
	'wiki/basics/currency-pair': [game('Купи и продай пару на графике', 'В своей сессии выбери евро к доллару и проверь, на чём ты зарабатываешь, когда пара растёт.')],
	'wiki/basics/pip': [tool('position-size/?inst=EURUSD', 'Узнай цену пипса', 'Калькулятор покажет, сколько долларов стоит один пипс на твоём объёме.')],
	'wiki/basics/lot': [tool('position-size/?inst=EURUSD', 'Посчитай свой лот', 'Введи счёт, риск и стоп. Калькулятор подберёт объём.')],
	'wiki/basics/spread-commission-swap': [game('Посмотри, сколько съедают расходы', 'После партии разбор покажет, сколько ушло на спред и свопы.')],
	'wiki/basics/sessions': [game('Сравни Азию и Лондон на графике', 'Листай один день свеча за свечой и смотри, когда рынок просыпается.')],
	'wiki/basics/leverage-margin': [tool('position-size/?inst=EURUSD', 'Посчитай залог под сделку', 'Поменяй плечо и увидишь: залог другой, а риск по стопу тот же.')],
	'wiki/basics/margin-call-stop-out': [tool('drawdown/', 'Проверь, сколько минусов выдержит счёт', 'Введи риск и лимит. Калькулятор посчитает убытки подряд.')],
	'wiki/basics/choose-broker': [game('Потренируйся до первого депозита', 'Рынок настоящий, деньги нет. Брокер для этого не нужен.')],
	'wiki/basics/scams': [tool('monte-carlo/', 'Проверь обещание лёгких денег', 'Введи любую систему и посмотри, как скачет счёт даже у хорошей. Ровной линии не бывает.')],

	'wiki/markets/major-currencies': [map('fed-up', 'Посмотри, что двигает доллар', 'Карта покажет, куда доллар чаще шёл после жёсткой ФРС и почему.')],
	'wiki/markets/gold': [map('risk-up', 'Посмотри, когда золото растёт', 'Выбери испуг, инфляцию или решение ФРС. Карта покажет, как золото отвечало раньше.'), tool('position-size/?inst=XAUUSD', 'Посчитай объём на золоте', 'Лот у золота другой, чем у валют. Калькулятор это учитывает.')],
	'wiki/markets/oil': [map('cpi-up', 'Посмотри, к чему ведёт инфляция', 'Дорогая нефть видна в ценах. Карта покажет, что рынки чаще делали после высокой инфляции.')],
	'wiki/markets/stock-market': [map('risk-up', 'Посмотри, как рынок пугается', 'Что в такой день чаще делали акции, золото и доллар.')],
	'wiki/markets/stock': [map('fed-down', 'Посмотри, за что акции любят низкую ставку', 'Выбери мягкую ФРС и прочитай цепочку причин.')],
	'wiki/markets/buy-stock': [game('Потренируй ордера без денег', 'Рыночный и лимитный ордер работают здесь так же. Вместо акций индексы.')],
	'wiki/markets/sp-500': [map('nfp-up', 'Посмотри, как индекс отвечает на новости', 'Один и тот же сильный отчёт о работе то поднимал S&P 500, то ронял.')],
	'wiki/markets/nasdaq-100': [map('cpi-up', 'Посмотри, что инфляция делает с индексами', 'Выбери CPI выше прогноза и прочитай, почему акции чаще падали.'), tool('position-size/?inst=NAS100', 'Посчитай объём на Nasdaq', 'Какой объём взять под твой стоп в пунктах.')],
	'wiki/markets/options': [tool('monte-carlo/?w=25&rr=3', 'Посмотри на редкие, но большие выигрыши', 'У покупателя опциона часто так: много мелких минусов и редкий крупный плюс. Цифры в примере условные.')],

	'wiki/orders/order-types': [game('Поставь все три ордера сам', 'Рыночный, лимитный и стоп-ордер на настоящем графике.')],
	'wiki/orders/stop-loss': [cost(['stop'], 'Узнай цену сдвинутого стопа', 'Два двойника на одном рынке: один держит стоп, другой двигает. Разница за 100 сделок.'), trainer('Где поставить стоп? Ситуации на графике с разбором каждого ответа.')],
	'wiki/orders/take-profit': [cost(['early'], 'Узнай цену ранней фиксации', 'Один двойник ждёт цель, другой забирает раньше. Посмотри, где их счета расходятся.')],
	'wiki/orders/breakeven-trailing': [game('Перенеси стоп в безубыток сам', 'В игре можно двигать стоп и закрывать сделку частями. После партии видно, помогло ли это.'), cost(['early'], 'Сравни с ранней фиксацией', 'Страх отдать прибыль тоже чего-то стоит. Здесь видно, сколько.')],
	'wiki/orders/slippage-gap': [game('Поторгуй с проскальзыванием', 'В своей сессии его можно включить: от лёгкого до сильного.')],

	'wiki/risk/risk-per-trade': [cost(['lot'], 'Узнай цену поднятого лота', 'Что будет со счётом, если после убытка брать больше. Два двойника, один рынок.')],
	'wiki/risk/position-size': [trainer('Какой объём взять и что делать, если стоп стал дальше. Каждый ответ с разбором.')],
	'wiki/risk/r-multiple': [game('Набери свою статистику в R', 'Каждая сделка в игре считается в R. Через 30 сделок будет что разбирать.')],
	'wiki/risk/risk-reward-winrate': [cost(['early'], 'Посмотри, как портится соотношение', 'Забираешь прибыль раньше цели, и винрейт растёт. А счёт?')],
	'wiki/risk/drawdown': [tool('monte-carlo/', 'Посмотри просадку 500 трейдеров', 'Одна система, разная удача. Видно, какая просадка обычная, а какая редкая.')],
	'wiki/risk/losing-streak': [cost(['lot'], 'Подними лот посреди серии', 'Не на счёте, а в симуляторе. Посмотри, чем это кончается в неудачной серии.')],
	'wiki/risk/correlation': [game('Открой несколько пар сразу', 'В своей сессии до шести инструментов. Посмотри, как похожие сделки ходят вместе.')],

	'wiki/analysis/candlestick': [game('Прочитай живой график', 'Листай настоящий рынок свеча за свечой. Следующую не видно, как в жизни.')],
	'wiki/analysis/trend-structure': [game('Найди тренд на живом графике', 'Отметь максимумы и минимумы сам. Что дальше, график не подскажет.')],
	'wiki/analysis/support-resistance': [game('Нарисуй уровни сам', 'В терминале есть линии и зоны. Проверь, заметит ли их цена.')],
	'wiki/analysis/breakout': [game('Поймай пробой на истории', 'Листай рынок свеча за свечой и считай, сколько пробоев оказались ложными.')],
	'wiki/analysis/timeframes': [game('Открой несколько таймфреймов рядом', 'Один рынок на нескольких графиках сразу: старший и младший.')],
	'wiki/analysis/indicators': [game('Включи индикатор и проверь', 'Поставь его на настоящий график и посмотри, насколько он опаздывает.')],
	'wiki/analysis/economic-calendar': [tool('news-calendar/', 'Посмотри, когда выйдет новость', 'Отсчёт до инфляции, рынка труда, ФРС и ЕЦБ. Время по твоим часам.'), map('cpi-up', 'Посмотри, что бывает после новости', 'Выбери событие из календаря. Карта покажет, куда рынки чаще шли и когда выходило наоборот.'), trainer('Входить ли перед новостью и что делать с открытой сделкой.')],

	'wiki/economy/cpi': [map('cpi-up', 'Посмотри, куда шли рынки после CPI', 'Доллар, золото и индексы, когда инфляция выше прогноза. С примерами настоящих дней.')],
	'wiki/economy/ppi': [map('cpi-up', 'Посмотри, что делает высокая инфляция', 'PPI часто читают как подсказку к CPI. На карте видно, как рынки отвечали на сам CPI.')],
	'wiki/economy/unemployment': [map('nfp-up', 'Посмотри, куда шли рынки после NFP', 'Сильный отчёт о работе: доллар, золото, индексы. И почему у индексов нет одной стрелки.')],
	'wiki/economy/fed-ecb': [map('fed-up', 'Посмотри, что бывает после ФРС', 'Жёстче или мягче, чем ждали. Куда чаще шли доллар, золото и акции.'), map('ecb-up', 'То же самое для ЕЦБ', 'Как на решение Европы отвечали евро и европейские индексы.')],

	'wiki/why/good-news-drop': [map('nfp-up', 'Посмотри такой день по минутам', 'Июль 2019 года: работы больше, чем ждали, а индекс упал. На карте его можно проиграть.')],
	'wiki/why/stop-hunt': [cost(['stop'], 'Проверь, спасает ли сдвинутый стоп', 'Иногда спасает. Симулятор покажет, сколько стоят остальные разы.')],
	'wiki/why/currency-basket': [map('fed-up', 'Посмотри, что двигает доллар', 'Ставка, инфляция, работа и страх: куда доллар чаще шёл после каждой новости.')],
	'wiki/why/wednesday-swap': [game('Подержи сделку через среду', 'В игре свопы начисляются, как у брокера. Итог виден в разборе партии.')],
	'wiki/why/most-traders-lose': [cost(['stop', 'lot', 'early', 'revenge'], 'Посмотри на все ошибки разом', 'Двойник двигает стоп, поднимает лот, спешит и отыгрывается. Симулятор скажет, что исправить первым.'), game('Проверь себя за 30 сделок', 'Разбор после партии честно назовёт твои ошибки и сколько они стоили.')],

	'wiki/psychology/tilt-fomo': [cost(['lot', 'revenge'], 'Узнай цену отыгрыша', 'Двойник после убытка входит снова и берёт больше. Посмотри, во что это обходится.')],
	'wiki/psychology/trading-journal': [game('Начни журнал с учебных сделок', 'Игра сама запишет вход, выход и результат в R. Метки и заметки добавишь ты.'), tool('challenge-check/', 'Проверь свой журнал', 'Вставь результаты в R и узнай, как часто такая статистика проходит челлендж.')],
	'wiki/psychology/trading-plan': [cost(['revenge'], 'Проверь правило «два убытка, и хватит»', 'Симулятор откроется с ним. Выключи его и сравни.', true), game('Поторгуй по своему плану', 'Впиши план в своей сессии. Аналитика покажет, помогает ли он.')],
	'wiki/psychology/demo-to-real': [cost(['stop', 'early'], 'Посмотри, что меняет страх', 'Система та же, но двойник двигает стоп и рано забирает прибыль. Так часто и выходит на реальном счёте.')],

	'wiki/prop/prop-firm-challenge': [tool('challenge-check/', 'Узнай свой шанс пройти', 'Твоя статистика против правил фирмы. Посчитай до того, как платить.'), game('Пройди учебный челлендж', 'Цель, дневной и общий лимит на настоящем рынке. Бесплатно.')],
	'wiki/prop/challenge-rules': [game('Пройди учебный челлендж', 'Поставь лимиты своей фирмы и проверь, сможешь ли их не нарушить.'), tool('challenge-check/', 'Посмотри, какой лимит опаснее', 'Калькулятор проиграет тысячи попыток на правилах фирмы.')],
	'wiki/prop/challenge-cost': [tool('prop-balance/', 'Посчитай свой проп-баланс', 'Все челленджи минус все выплаты. Одна честная цифра.'), tool('challenge-check/', 'Узнай, сколько уйдёт на попытки', 'Шанс пройти и обычные расходы при твоей статистике.')],
	'wiki/prop/after-challenge': [tool('prop-balance/', 'Веди счёт выплат', 'Запиши, сколько заплатил и сколько получил. Данные останутся у тебя в браузере.')],
};

/** Куда идти после инструмента: следующий инструмент. */
export const NEXT: Record<string, Step[]> = {
	'position-size': [cost(['lot'], 'Цена ошибки', 'Объём посчитан. А что будет, если после убытка взять больше?')],
	'monte-carlo': [tool('challenge-check/', 'Готов ли ты к челленджу', 'Та же статистика, но уже с лимитами проп-фирмы.')],
	drawdown: [tool('monte-carlo/', 'Симулятор серий сделок', 'Посмотри, какая просадка ждёт твою систему за 200 сделок.')],
	'mistake-cost': [game('Игра «Выживи 30 сделок»', 'Проверь, есть ли у тебя эти привычки. Разбор назовёт каждую.')],
	'market-map': [tool('trainer/', 'Тренажёр для новичка', 'Входить ли перед новостью? Проверь себя на ситуациях.')],
	'challenge-check': [game('Игра «Выживи 30 сделок»', 'Нет своей статистики? Сделки из игры можно проверить здесь же.')],
	'prop-balance': [tool('challenge-check/', 'Готов ли ты к челленджу', 'Прежде чем платить за следующий, узнай свой шанс.')],
	'news-calendar': [tool('market-map/', 'Карта рынка', 'Дата известна. Посмотри, куда рынки чаще шли после такой новости.')],
	'daily-question': [tool('trainer/', 'Тренажёр для новичка', 'Одного вопроса мало? Здесь десять ситуаций подряд, ошибки повторяются.')],
	trainer: [tool('daily-question/', 'Вопрос дня', 'Каждый день одна новая ситуация с настоящего графика.'), game('Игра «Выживи 30 сделок»', 'Теперь то же самое на настоящем рынке, свеча за свечой.')],
};

/** Ошибка из разбора партии (src/lib/review.ts) и место, где она разобрана. */
export const MISTAKES: Record<'loose' | 'naked' | 'tilt' | 'fast' | 'news' | 'early' | 'tight' | 'heap' | 'big', { to: string; t: string }> = {
	loose: { to: costUrl(['stop']), t: 'Сколько стоит эта привычка' },
	naked: { to: '/wiki/orders/stop-loss/', t: 'Зачем нужен стоп' },
	tilt: { to: costUrl(['lot']), t: 'Сколько стоит эта привычка' },
	fast: { to: costUrl(['revenge']), t: 'Сколько стоит эта привычка' },
	news: { to: '/tools/market-map/', t: 'Что бывает после новостей' },
	early: { to: costUrl(['early']), t: 'Сколько стоит эта привычка' },
	tight: { to: '/wiki/basics/spread-commission-swap/', t: 'Как работает спред' },
	heap: { to: '/wiki/risk/correlation/', t: 'Почему сделки складываются' },
	big: { to: '/wiki/risk/risk-per-trade/', t: 'Какой риск разумный' },
};

/** Адрес без настроек: /tools/market-map/?e=cpi-up → tools/market-map */
export const pageOf = (to: string) => to.split(/[?#]/)[0].replace(/^\/|\/$/g, '');
/** Что показать под инструментом первым. Остальное добирается само из PRACTICE. */
export const FIRST: Record<string, string[]> = {
	'tools/market-map': ['wiki/economy/cpi', 'wiki/economy/unemployment', 'wiki/economy/fed-ecb', 'wiki/analysis/economic-calendar'],
	'tools/news-calendar': ['wiki/analysis/economic-calendar', 'wiki/economy/cpi', 'wiki/economy/unemployment', 'wiki/economy/fed-ecb'],
	'tools/daily-question': ['wiki/risk/position-size', 'wiki/orders/stop-loss', 'wiki/risk/r-multiple', 'wiki/orders/slippage-gap'],
	'tools/mistake-cost': ['wiki/orders/stop-loss', 'wiki/risk/risk-per-trade', 'wiki/psychology/tilt-fomo', 'wiki/orders/take-profit'],
	'tools/monte-carlo': ['wiki/risk/losing-streak', 'wiki/risk/risk-reward-winrate', 'wiki/risk/r-multiple', 'wiki/risk/drawdown'],
	'tools/drawdown': ['wiki/risk/drawdown', 'wiki/risk/losing-streak', 'wiki/basics/margin-call-stop-out'],
	'tools/position-size': ['wiki/risk/position-size', 'wiki/risk/risk-per-trade', 'wiki/basics/lot', 'wiki/basics/pip'],
	'tools/challenge-check': ['wiki/prop/prop-firm-challenge', 'wiki/prop/challenge-rules', 'wiki/prop/challenge-cost', 'wiki/psychology/trading-journal'],
};
/** Статьи к инструменту: сначала FIRST, потом те, где он главный шаг. */
export const readFor = (page: string) => {
	const at = (steps: Step[]) => steps.findIndex((s) => pageOf(s.to) === page);
	return [...new Set([...(FIRST[page] ?? []), ...Object.entries(PRACTICE).filter(([, s]) => at(s) >= 0).sort(([, a], [, b]) => at(a) - at(b)).map(([id]) => id)])];
};
/** Шаги раздела: по одному на инструмент, чаще встречающиеся раньше. */
export const stepsFor = (section: string): Step[] => {
	const by = new Map<string, Step[]>();
	for (const [id, steps] of Object.entries(PRACTICE)) if (id.startsWith(`wiki/${section}/`)) for (const s of steps) by.set(pageOf(s.to), [...(by.get(pageOf(s.to)) ?? []), s]);
	return [...by.values()].sort((a, b) => b.length - a.length).map((x) => x[0]);
};
