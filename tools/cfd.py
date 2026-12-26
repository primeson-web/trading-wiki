#!/usr/bin/env python3
"""Индексы, металлы и валюты за 2019 год → src/data/m1/<ИНСТРУМЕНТ>.bin + строки в src/data/m1.json.

Источник: Spring Techno, «Financial data set used in INFORE project», Zenodo, 2020,
DOI 10.5281/zenodo.3886895, лицензия CC BY 4.0 (автора указываем в игре). Это котировки CFD, а не сами индексы.

    python3 tools/cfd.py [папка]

Архив весит 6 ГБ, но минутные свечи (папка history) лежат в первых 700 МБ без сжатия,
поэтому скрипт докачивает в папку только их и достаёт нужные файлы по заголовкам RAR.
Время источника: Берлин, метка стоит на конце минуты. Проверено по всплескам на Nonfarm и решениях ФРС,
в том числе в недели, когда США и Европа переводят часы в разные дни.
"""
import datetime as dt, io, pathlib, re, struct, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
from ticks import EPOCH, save

URL = "https://zenodo.org/api/records/3886895/files/FinancialData.rar/content"
SIZE, PART = 720_000_000, 60_000_000
# имя в архиве: имя в игре, множитель, спред в единицах множителя (условный)
NAMES = {
    "XAUUSD": ("XAUUSD", 100, 30), "SP500": ("US500", 10, 5), "NASDAQ100": ("NAS100", 10, 15), "DAX": ("GER40", 10, 12), "EuroStoxx50": ("EU50", 10, 15),
    # валюты: второй архив к 2021-2022 годам, в игре имя с хвостом 19
    "EURUSD": ("EURUSD19", 1e5, 10), "GBPUSD": ("GBPUSD19", 1e5, 14), "USDJPY": ("USDJPY19", 1e3, 12), "AUDUSD": ("AUDUSD19", 1e5, 13), "EURCHF": ("EURCHF19", 1e5, 16), "EURCAD": ("EURCAD19", 1e5, 22),
    "GBPJPY": ("GBPJPY", 1e3, 25), "EURJPY": ("EURJPY", 1e3, 16), "USDCAD": ("USDCAD", 1e5, 16), "XAGUSD": ("XAGUSD", 1e3, 25), "DowJones": ("US30", 1, 3),
}
NY, BERLIN = ZoneInfo("America/New_York"), ZoneInfo("Europe/Berlin")

def fetch(path):
    def part(a):
        req = urllib.request.Request(URL, headers={"Range": f"bytes={a}-{min(a + PART, SIZE) - 1}"})
        return urllib.request.urlopen(req, timeout=300).read()
    with ThreadPoolExecutor(6) as pool, open(path, "wb") as f:
        for b in pool.map(part, range(0, SIZE, PART)): f.write(b)

def entries(f):
    """Имя и содержимое минутных файлов. Архив RAR4, файлы внутри не сжаты."""
    f.seek(0, 2); end = f.tell(); pos = 7
    while pos < end - 400:
        f.seek(pos); h = f.read(400)
        _, kind, flags, size = struct.unpack("<HBHH", h[:7])
        packed = 0
        if kind == 0x74:
            packed, n = struct.unpack("<I", h[7:11])[0], struct.unpack("<H", h[26:28])[0]
            o = 40 if flags & 0x100 else 32
            name = h[o:o + n].split(b"\0")[0].decode("latin1")
            m = re.search(r"^history\\\d{6}_(?:Indices|Forex).(\w+?).NoExpiry", name)
            if m and m[1] in NAMES: f.seek(pos + size); yield m[1], f.read(packed)
            if name.startswith("quotes"): return
        elif flags & 0x8000: packed = struct.unpack("<I", h[7:11])[0]
        pos += size + packed

def repair(b):
    """Сбойные котировки: цена улетела больше чем на 0,9% и за 15 минут вернулась ровно туда же. Свечу оставляем, лишнее срезаем."""
    ts, n = sorted(b), 0
    for k in range(1, len(ts) - 15):
        p = b[ts[k - 1]][3]
        if max(b[ts[k]][1] - p, p - b[ts[k]][2]) < p * 0.009: continue
        back = next((j for j in range(k + 1, k + 16) if abs(b[ts[j]][0] - p) < p * 0.0015 and abs(b[ts[j]][3] - p) < p * 0.003), None)
        if back is None: continue
        lo, hi = sorted((p, b[ts[back]][0]))
        for j in range(k, back): b[ts[j]] = [min(hi, max(lo, x)) for x in b[ts[j]]]; n += 1
    first = b[ts[0]]
    if abs(b[ts[1]][0] - first[3]) > first[3] * 0.005: del b[ts[0]]
    return n

def edges(b):
    """Последняя минута перед ночным перерывом: в архиве там бывает ложная котировка на 30–100 пунктов в сторону, а после перерыва цена
    снова прежняя. Срезаем всё, что вышло за коридор между ценой до и ценой после перерыва больше чем на обычный размах."""
    ts, n = sorted(b), 0
    for k in range(30, len(ts) - 1):
        # Полночь в Берлине: 00:59 в терминале, а когда часы в США и Европе переведены по-разному, 01:59
        if ts[k + 1] - ts[k] < 5 and ts[k] % 1440 not in (59, 119): continue
        wide = 3 * sum(b[t][1] - b[t][2] for t in ts[k - 30:k]) / 30 + 2
        lo, hi = sorted((b[ts[k - 1]][3], b[ts[k + 1]][0]))
        x = [min(hi + wide, max(lo - wide, v)) for v in b[ts[k]]]
        if x != b[ts[k]]: b[ts[k]] = [round(v) for v in x]; n += 1
    return n

def main():
    folder = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "."); path = folder / "inforehistory.part"
    if not path.exists() or path.stat().st_size < SIZE: fetch(path)
    bars, hours = {k: {} for k in NAMES}, {}
    def slot(day, hm):
        k = (day, hm[:2])
        if k not in hours:
            m, d, y = map(int, day.split("/"))
            ny = dt.datetime(y, m, d, int(hm[:2]), tzinfo=BERLIN).astimezone(NY).replace(tzinfo=None) + dt.timedelta(hours=7)
            hours[k] = int((ny - EPOCH).total_seconds() // 60)
        return hours[k] + int(hm[3:5]) - 1
    with open(path, "rb") as f:
        for name, raw in entries(f):
            z, scale, out = zipfile.ZipFile(io.BytesIO(raw)), NAMES[name][1], bars[name]
            for line in z.read(z.namelist()[0]).decode("latin1").splitlines():
                p = line.split(",")
                if len(p) < 6: continue
                o, h, l, c = (round(float(x) * scale) for x in p[2:6])
                b = out.get(t := slot(p[0], p[1]))
                if b is None: out[t] = [o, max(o, h, c), min(o, l, c), c]
                else: b[1] = max(b[1], h, o, c); b[2] = min(b[2], l, o, c); b[3] = c
    for name, b in bars.items():
        game, scale, spread = NAMES[name]
        if fixed := repair(b): print(game, "срезано сбойных свечей:", fixed)
        print(game, "ложных котировок перед перерывом:", edges(b))
        save(game, {t: x for t, x in b.items() if (t // 1440 + 3) % 7 < 5}, scale, spread, 0.12)  # 3 января 2019 иена за минуты выросла на несколько процентов, это не сбой

if __name__ == "__main__":
    main()
