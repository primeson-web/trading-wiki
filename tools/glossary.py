"""Глоссарий: термин, короткое определение, ссылка на статью (или None). Генерирует src/content/docs/glossary.mdx."""
import os, html
G = [
 ('Ask', 'Цена, по которой можно купить. Выше Bid на размер спреда.', 'wiki/basics/spread-commission-swap'),
 ('Bid', 'Цена, по которой можно продать.', 'wiki/basics/spread-commission-swap'),
 ('CFD', 'Контракт на разницу цены с брокером. Актив ты не покупаешь.', 'wiki/basics/cfd'),
 ('Expectancy (ожидание)', 'Средний результат одной сделки в R на большой выборке.', 'wiki/risk/r-multiple'),
 ('FOMO', 'Страх упустить движение, вход без сетапа «вдогонку».', 'wiki/psychology/tilt-fomo'),
 ('Forex', 'Внебиржевой рынок обмена валют, работает круглосуточно пять дней в неделю.', 'wiki/basics/forex'),
 ('HH, HL, LH, LL', 'Повышающийся максимум и минимум, понижающийся максимум и минимум. Описывают структуру тренда.', 'wiki/analysis/trend-structure'),
 ('NFP', 'Non-Farm Payrolls, ежемесячный отчёт по рынку труда США. Одно из самых волатильных событий.', 'wiki/analysis/economic-calendar'),
 ('R', 'Сумма риска в сделке. Результат +2R значит прибыль в два риска.', 'wiki/risk/r-multiple'),
 ('RR (риск/прибыль)', 'Во сколько раз потенциальная прибыль больше риска.', 'wiki/risk/risk-reward-winrate'),
 ('Безубыток', 'Перенос стопа на цену входа, чтобы сделка не закрылась в минус (без учёта расходов).', 'wiki/orders/stop-loss'),
 ('Валютная пара', 'Котировка одной валюты в другой: базовая / котируемая.', 'wiki/basics/currency-pair'),
 ('Винрейт', 'Доля прибыльных сделок.', 'wiki/risk/risk-reward-winrate'),
 ('Гэп', 'Разрыв цены между закрытием и следующим открытием, часто после выходных.', 'wiki/orders/stop-loss'),
 ('Дневной лимит убытка', 'Максимальный убыток за день по своим правилам или правилам проп-фирмы.', 'wiki/prop/challenge-rules'),
 ('Журнал сделок', 'Запись каждой сделки с одинаковыми полями для статистики и разбора ошибок.', 'wiki/psychology/trading-journal'),
 ('Комиссия', 'Плата брокеру за объём сделки.', 'wiki/basics/spread-commission-swap'),
 ('Кредитное плечо', 'Возможность открыть позицию больше собственных средств.', 'wiki/basics/leverage-margin'),
 ('Кросс', 'Валютная пара без доллара США, например EUR/GBP.', 'wiki/basics/currency-pair'),
 ('Лимитный ордер', 'Ордер купить ниже или продать выше текущей цены.', 'wiki/orders/order-types'),
 ('Лот', 'Единица объёма. 1 стандартный лот = 100 000 единиц базовой валюты.', 'wiki/basics/lot'),
 ('Мажоры', 'Самые ликвидные пары с долларом США.', 'wiki/basics/currency-pair'),
 ('Маржа', 'Залог, который брокер блокирует под открытую позицию.', 'wiki/basics/leverage-margin'),
 ('Маржин-колл', 'Предупреждение о нехватке средств относительно маржи.', 'wiki/basics/margin-call-stop-out'),
 ('Месть рынку', 'Попытка быстро отыграть убыток, обычно увеличенным объёмом.', 'wiki/psychology/tilt-fomo'),
 ('Пипс', 'Стандартный шаг цены: 0.0001 у большинства пар, 0.01 у пар с иеной.', 'wiki/basics/pip'),
 ('Поддержка', 'Зона, где падение цены раньше останавливалось.', 'wiki/analysis/support-resistance'),
 ('Проп-фирма', 'Компания, которая даёт торговать своим или симулированным капиталом за долю прибыли, обычно после платной оценки.', 'wiki/prop/prop-firm-challenge'),
 ('Проскальзывание', 'Исполнение ордера по цене хуже указанной на быстром рынке.', 'wiki/orders/order-types'),
 ('Просадка', 'Снижение счёта от предыдущего максимума.', 'wiki/risk/drawdown'),
 ('Пункт', 'В терминалах обычно минимальный шаг котировки, десятая часть пипса.', 'wiki/basics/pip'),
 ('Рыночный ордер', 'Ордер исполнить сейчас по текущей цене.', 'wiki/orders/order-types'),
 ('Сессия', 'Период активности крупного финансового центра: Азия, Европа, Америка.', 'wiki/basics/sessions'),
 ('Сопротивление', 'Зона, где рост цены раньше останавливался.', 'wiki/analysis/support-resistance'),
 ('Спред', 'Разница между ценой покупки и продажи.', 'wiki/basics/spread-commission-swap'),
 ('Стоп-аут', 'Принудительное закрытие позиций брокером при нехватке маржи.', 'wiki/basics/margin-call-stop-out'),
 ('Стоп-лосс', 'Ордер, который ограничивает убыток на заранее выбранном уровне.', 'wiki/orders/stop-loss'),
 ('Стоп-ордер', 'Ордер купить выше или продать ниже текущей цены, для входа на пробой.', 'wiki/orders/order-types'),
 ('Своп', 'Плата или начисление за перенос позиции через ночь.', 'wiki/basics/spread-commission-swap'),
 ('Таймфрейм', 'Период одной свечи на графике: M15, H1, D1 и т. д.', 'wiki/analysis/timeframes'),
 ('Тейк-профит', 'Ордер, который фиксирует прибыль на заданном уровне.', 'wiki/orders/take-profit'),
 ('Тильт', 'Состояние, когда решения принимаются на эмоциях, а не по системе.', 'wiki/psychology/tilt-fomo'),
 ('Трейлинговая просадка', 'Лимит просадки, который двигается вверх вслед за максимумом счёта.', 'wiki/prop/challenge-rules'),
 ('Тренд', 'Направленное движение цены, определяется по последовательности максимумов и минимумов.', 'wiki/analysis/trend-structure'),
 ('Флэт', 'Боковое движение цены в диапазоне.', 'wiki/analysis/trend-structure'),
 ('Челлендж', 'Платная оценка в проп-фирме с целью по прибыли и лимитами.', 'wiki/prop/prop-firm-challenge'),
 ('Экономический календарь', 'Расписание публикаций макроданных и решений центробанков.', 'wiki/analysis/economic-calendar'),
]
def key(t):
    c = t[0].upper()
    return (0 if 'A' <= c <= 'Z' else 1, t.upper())
G.sort(key=lambda g: key(g[0]))
letters = []
for t, _, _ in G:
    c = t[0].upper()
    if c not in letters: letters.append(c)
out = ['---', 'title: Глоссарий', 'description: Все термины трейдинга с этого сайта коротко, от A до Я, со ссылками на подробные статьи.', 'tableOfContents: false', '---', '',
       'Короткие определения. Подробности, примеры и типичные ошибки в статье по ссылке.', '',
       '<nav class="pfx-letters" aria-label="Буквы">' + ''.join(f'<a href="#l-{i}">{c}</a>' for i, c in enumerate(letters)) + '</nav>', '',
       '<dl class="pfx-glossary">']
cur = None
for t, d, link in G:
    c = t[0].upper()
    if c != cur:
        cur = c
        out.append(f'<dt class="pfx-letter" id="l-{letters.index(c)}">{c}</dt>')
    dd = html.escape(d) + (f' <a href="/{link}/">Подробнее</a>' if link else '')
    out.append(f'<dt>{html.escape(t)}</dt><dd>{dd}</dd>')
out.append('</dl>')
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
open(os.path.join(root, 'src/content/docs/glossary.mdx'), 'w', encoding='utf-8').write('\n'.join(out) + '\n')
print(len(G), 'terms')
