"""Разворот книги: настоящий текст, буквица и гравюра графика. Возвращает путь к картинке (левая и правая страница рядом)."""
import textwrap
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1500, 2060
F = '/usr/share/fonts/truetype/freefont/FreeSerif'
font = lambda s, k='': ImageFont.truetype(f'{F}{k}.ttf', s)
INK, RED = (22, 11, 6), (120, 24, 14)
TEXT = ['Риск на сделку решают до входа, а не после. Сначала стоп, потом объём, и только потом кнопка. Если посчитать наоборот, размер позиции выберет не расчёт, а настроение.',
        'Серия убытков не означает, что система сломалась. При винрейте сорок процентов восемь минусов подряд это обычное дело. Важно, сколько счёта остаётся после них.',
        'Просадка растёт быстрее, чем кажется. Потеряв половину, нужно удвоить остаток, чтобы вернуться к началу. Поэтому первая задача не заработать, а остаться в игре.',
        'Записывай каждую сделку: зачем вошёл, где был неправ, что сделал бы иначе. Через сто записей станет видно то, чего не видно в одной.',
        'Не отыгрывайся. Рынок не знает о твоём убытке и ничего тебе не должен. После трёх минусов подряд закрой терминал до завтра.',
        'Чужая прибыль не твой план. Сделка хороша, если сделана по правилам, даже когда закрылась в минус.']


def page(title, n, chart):
    rng = np.random.default_rng(n)
    im = Image.new('RGB', (W, H), (196, 160, 112)); d = ImageDraw.Draw(im)
    for m, w in ((90, 5), (108, 2)): d.rectangle([m, m, W - m, H - m], outline=INK, width=w)
    for x in (99, W - 99):
        for y in (99, H - 99): d.regular_polygon((x, y, 34), 4, 45, fill=RED, outline=INK); d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=(196, 160, 112))
    d.text((W / 2, 235), title, font=font(118, 'Bold'), fill=RED, anchor='mm'); d.line([420, 330, W - 420, 330], fill=INK, width=4); d.regular_polygon((W / 2, 330, 18), 4, 45, fill=RED)
    y, f, lh = 420, font(56), 74
    body = TEXT[:2] if chart else TEXT[2:]
    for i, t in enumerate(body):
        lines = textwrap.wrap(t, 46 if i else 38)
        if i == 0:
            d.rectangle([180, y, 380, y + 205], fill=RED); d.rectangle([190, y + 10, 370, y + 195], outline=(222, 184, 120), width=3); d.text((280, y + 105), t[0], font=font(200, 'Bold'), fill=(232, 196, 130), anchor='mm'); lines[0] = lines[0][1:]
        for j, l in enumerate(lines):
            x = 415 if i == 0 and j < 3 else 180; words = l.split(); room = W - 180 - x; w = sum(d.textlength(q, font=f) for q in words); gap = (room - w) / max(1, len(words) - 1); gap = min(gap, 40)
            for q in words: d.text((x, y), q, font=f, fill=INK); x += d.textlength(q, font=f) + gap
            y += lh
        y += 40
    if chart:
        x0, x1, y0, y1 = 200, W - 200, y + 30, H - 300; d.line([x0, y0, x0, y1, x1, y1], fill=INK, width=5); v = .55
        for i in range(17):
            c = v + (rng.random() - (.62 if i < 9 else .28)) * .22; c = min(.92, max(.06, c)); x = x0 + 40 + i * (x1 - x0 - 50) / 17; Y = lambda q: y1 - q * (y1 - y0)
            hi, lo = max(v, c) + rng.random() * .07, min(v, c) - rng.random() * .07; d.line([x + 18, Y(hi), x + 18, Y(lo)], fill=INK, width=4); r = [x, Y(max(v, c)) - 3, x + 36, Y(min(v, c)) + 3]
            if c < v: d.rectangle(r, fill=RED, outline=INK, width=4)
            else:
                d.rectangle(r, fill=(196, 160, 112), outline=INK, width=4)
                for h in range(int(r[1]) + 6, int(r[3]), 9): d.line([r[0], h, r[2], h], fill=INK, width=2)
            v = c
        d.text((W / 2, H - 235), 'Рис. ' + str(n) + '. Дорога через минус', font=font(50, 'Italic'), fill=INK, anchor='mm')
    d.text((W / 2, H - 150), str(n), font=font(56), fill=INK, anchor='mm')
    return im


def spread(path):
    im = Image.new('RGB', (2 * W, H)); im.paste(page('Просадка', 30, False), (0, 0)); im.paste(page('Риск', 31, True), (W, 0))
    a = np.asarray(im).astype(np.float32); rng = np.random.default_rng(1)
    for s, k in ((6, 26), (25, 30), (300, 7)):  # пятна и волокна бумаги
        q = Image.fromarray((rng.random((max(2, H * s // 2000), 2 * W * s // 2000)) * 255).astype('uint8')).resize((2 * W, H), Image.BICUBIC); a += (np.asarray(q)[..., None] / 255 - .5) * k
    x = np.linspace(0, 1, W); e = np.minimum(np.minimum(x, 1 - x)[None], np.minimum(np.linspace(0, 1, H), np.linspace(1, 0, H))[:, None] * 1.4); e = np.tile(e, (1, 2)); a *= (.58 + .42 * np.clip(e / .10, 0, 1) ** .6)[..., None]
    Image.fromarray(a.clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(.7)).save(path); return path


if __name__ == '__main__': spread('/tmp/pages.png')
