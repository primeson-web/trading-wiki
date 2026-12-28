"""Генерирует MDX-статьи вики, страницы разделов и «Начни здесь» из tools/articles_*.py.

Запуск: python3 tools/gen_articles.py
Статьи можно дальше править прямо в src/content/docs/wiki/, но тогда не запускай генератор повторно
(или переноси правки сюда).
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from articles_a import A  # noqa: E402
from articles_b import B  # noqa: E402
from articles_c import C  # noqa: E402
from articles_d import D  # noqa: E402
from quizzes import Q  # noqa: E402

# Интерактивные инструменты, встроенные в статьи (вставляются перед FAQ)
EMBED = {
    'position-size': ('PositionCalc', '## Посчитай сам'),
    'risk-per-trade': ('PositionCalc', '## Посчитай сам'),
    'r-multiple': ('SimTool', '## Как это выглядит на 500 трейдерах'),
    'risk-reward-winrate': ('SimTool', '## Проверь свою связку RR и винрейта'),
    'drawdown': ('DrawdownCalc', '## Посчитай свою просадку'),
    'losing-streak': ('SimTool', '## Посмотри, какая серия ждёт тебя'),
}

# Живые сцены для статей: ставятся в текст руками
SCENES = ['Scene']

DOCS = os.path.join(ROOT, 'src', 'content', 'docs')
ARTS = A + B + C + D

SECTIONS = {
    'basics': ('Основы рынка', 'Как устроен рынок Forex и CFD: пары, пипсы, лоты, расходы, плечо и маржа, торговые сессии. И как не попасть к мошенникам.'),
    'markets': ('Рынки', 'Чем торгуют: основные валюты, золото, нефть, акции, индексы S&P 500 и Nasdaq-100, опционы. Простыми словами.'),
    'orders': ('Ордера', 'Как входить и выходить из сделки: типы ордеров, стоп-лосс и тейк-профит, проскальзывание, безубыток.'),
    'risk': ('Риск-менеджмент', 'То, что держит счёт живым: риск на сделку, размер позиции, R, соотношение риск/прибыль, просадка, серии убытков и корреляция.'),
    'analysis': ('Анализ', 'Свечи, тренд и структура, уровни, пробои, таймфреймы, индикаторы и экономический календарь.'),
    'economy': ('Новости и экономика', 'Что значат громкие новости: инфляция CPI и PPI, безработица, ставки, ФРС и ЕЦБ.'),
    'why': ('Почему так', 'Короткие ответы на странные вопросы: почему цена падает на хорошей новости, сбивает стопы и почему в среду сделка стоит дороже.'),
    'psychology': ('Психология', 'Тильт, FOMO, торговый план, журнал сделок и переход с демо на реальный счёт.'),
    'prop': ('Проп-трейдинг', 'Как устроены проп-фирмы и их оценки, сколько это стоит и что бывает после. Без рейтингов и реферальных ссылок.'),
}

# Маршрут «Начни здесь»: порядок чтения для новичка.
START = ['wiki/basics/forex', 'wiki/basics/cfd', 'wiki/basics/pip', 'wiki/basics/lot', 'wiki/basics/leverage-margin',
         'wiki/orders/stop-loss', 'wiki/risk/risk-per-trade', 'wiki/risk/r-multiple', 'wiki/psychology/trading-journal',
         'wiki/prop/prop-firm-challenge']

LEVEL = {'beginner': 'новичок', 'intermediate': 'средний', 'advanced': 'продвинутый'}


def q(s):
    return json.dumps(s, ensure_ascii=False)


def blocks(body):
    """Из обычной разметки собирает блоки сайта. Возвращает текст и список нужных компонентов.

    ```text            -> <Formula>: формула дробью
    - **Термин**: ...  -> <Terms>: термины колонками (если так начинается каждый пункт списка)
    <Example>          -> если внутри один короткий **результат**, он встаёт крупной цифрой
    Вручную: <Example result="10%" label="просадка">, <Scene kind="pit" /> (3D, виды в src/lib/scenes.ts).
    """
    used = [c for c in SCENES if f'<{c}' in body]

    def formula(m):
        if 'Formula' not in used:
            used.append('Formula')
        return '<Formula text={' + q(m[1].strip()) + '} />'

    def terms(m):
        rows = [re.match(r'- \*\*(.+?)\*\*: (.+)', x) for x in m[0].strip().split('\n')]
        if len(rows) < 2 or not all(rows):
            return m[0]
        if 'Terms' not in used:
            used.append('Terms')
        items = '\n\n'.join(f'- **{x[1]}**\n\n  {x[2][0].upper()}{x[2][1:]}' for x in rows)
        return f'<Terms>\n\n{items}\n\n</Terms>\n'

    def example(m):
        bold = re.findall(r'\*\*(.+?)\*\*', m[1])
        if len(bold) != 1 or len(bold[0]) > 18:
            return m[0]
        return f'<Example result={q(bold[0])}>{m[1]}</Example>'

    body = re.sub(r'```text\n(.*?)```', formula, body, flags=re.S)
    body = re.sub(r'(?:^- .+\n?)+', terms, body, flags=re.M)
    body = re.sub(r'<Example>(.*?)</Example>', example, body, flags=re.S)
    return body, used


def aid(a):
    return f"wiki/{a['sec']}/{a['slug']}"


by_id = {aid(a): a for a in ARTS}
for a in ARTS:
    for r in a['related']:
        assert r in by_id, f'{aid(a)}: unknown related {r}'
for s in START:
    assert s in by_id, s

for a in ARTS:
    d = os.path.join(DOCS, 'wiki', a['sec'])
    os.makedirs(d, exist_ok=True)
    fm = [
        '---',
        f"title: {q(a['title'])}",
        f"description: {q(a['desc'])}",
        f"section: {a['sec']}",
        f"level: {a['level']}",
        f"related: {q(a['related'])}",
        'faq:',
    ]
    for qq, aa in a['faq']:
        fm += [f'  - q: {q(qq)}', f'    a: {q(aa)}']
    if a.get('sources'):
        fm.append('sources:')
        for t, u in a['sources']:
            fm += [f'  - title: {q(t)}', f'    url: {q(u)}']
    quiz = Q.get(a['slug'], [])
    if quiz:
        fm.append('quiz:')
        for qq, opts, ans, why in quiz:
            assert 0 <= ans < len(opts), (a['slug'], qq)
            fm += [f'  - q: {q(qq)}', f'    options: {q(opts)}', f'    answer: {ans}', f'    why: {q(why)}']
    fm += ['sidebar:', f"  order: {a['order']}", '---', '']
    imports = (
        "import Example from '../../../../components/Example.astro';\n"
        "import Mistake from '../../../../components/Mistake.astro';\n"
        "import Faq from '../../../../components/Faq.astro';\n"
        "import Related from '../../../../components/Related.astro';\n"
        "import Disclaimer from '../../../../components/Disclaimer.astro';\n"
        "import Quiz from '../../../../components/Quiz.astro';\n"
    )
    src = ''
    if a.get('sources'):
        imports += "import Sources from '../../../../components/Sources.astro';\n"
        src = '\n\n<Sources />'
    emb = ''
    if a['slug'] in EMBED:
        comp, head = EMBED[a['slug']]
        imports += f"import {comp} from '../../../../components/{comp}.astro';\n"
        emb = f'\n\n{head}\n\n<{comp} />'
    body, used = blocks(a['body'].strip())
    imports += ''.join(f"import {c} from '../../../../components/{c}.astro';\n" for c in used)
    text = '\n'.join(fm) + imports + '\n' + body + emb + '\n\n<Quiz />\n\n<Faq />\n\n<Related />' + src + '\n\n<Disclaimer />\n'
    # Числа вида 11 000 не разрываются на две строки
    text = re.sub(r'(?<=\d) (?=\d{3}(?!\d))', '\u00a0', text)
    with open(os.path.join(d, a['slug'] + '.mdx'), 'w', encoding='utf-8') as f:
        f.write(text)

# Страницы разделов
for sec, (title, lead) in SECTIONS.items():
    items = sorted([a for a in ARTS if a['sec'] == sec], key=lambda a: a['order'])
    lines = [f"- [{a['title']}](/{aid(a)}/): {a['desc']}" for a in items]
    with open(os.path.join(DOCS, 'wiki', sec, 'index.md'), 'w', encoding='utf-8') as f:
        f.write(f'''---
title: {q(title)}
description: {q(lead)}
sidebar:
  label: Обзор раздела
  order: 0
---

{lead}

''' + '\n'.join(lines) + '\n')

# «Начни здесь»
lines = [f"{i + 1}. [{by_id[s]['title']}](/{s}/)" for i, s in enumerate(START)]
with open(os.path.join(DOCS, 'start.md'), 'w', encoding='utf-8') as f:
    f.write('''---
title: Начни здесь
description: Маршрут для новичка, 10 статей по порядку, от того, что такое Forex, до проп-челленджей.
---

Если ты только начинаешь, читай по порядку. На каждую статью нужно около 2 минут: определение, пример в цифрах, типичные ошибки.

''' + '\n'.join(lines) + '''

Проверь себя без риска: [тренажёр для новичка](/tools/trainer/), десять ситуаций с разбором.

Прочитанное складывается в [паспорт трейдера](/passport/): уровень и штампы за разделы.

Дальше: все термины коротко в [глоссарии](/glossary/), остальные темы в разделах вики слева.
''')

# Данные для главной
with open(os.path.join(ROOT, 'src', 'data', 'start.json'), 'w', encoding='utf-8') as f:
    json.dump([{'t': by_id[s]['title'], 'href': f'/{s}/', 's': SECTIONS[by_id[s]['sec']][0]} for s in START], f, ensure_ascii=False, indent=1)

print(f'{len(ARTS)} articles')
