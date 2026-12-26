#!/usr/bin/env python3
"""Тики → минутные свечи для игры: src/data/m1/<ПАРА>.bin + src/data/m1.json.

Источник: Fatouros G., Tripodi K. «High frequency (tick data) of historical FOREX prices»,
Zenodo, 2022, DOI 10.5281/zenodo.7411078 (версия 1.0.0), лицензия CC BY 4.0 (автора указываем в игре).

    python3 tools/ticks.py архив1.zip архив2.zip ...

Метки архива идут на 6 часов впереди Нью-Йорка круглый год (--ny-offset). Проверено по всплескам на Nonfarm,
CPI и решениях ФРС, в том числе в неделю, когда Европа уже перевела часы, а США ещё нет (--probe).
Время в файлах игры: «терминальное», Нью-Йорк + 7 часов, поэтому день закрывается в 17:00 Нью-Йорка.
"""
import argparse, datetime as dt, gzip, json, multiprocessing, pathlib, re, sys, zipfile

PAIRS = {"EURUSD": (1e5, 10), "GBPUSD": (1e5, 14), "USDJPY": (1e3, 12), "AUDUSD": (1e5, 13), "EURCHF": (1e5, 16), "EURCAD": (1e5, 22)}  # множитель, спред в пунктах (условный)
EPOCH = dt.datetime(1970, 1, 1)

def server_shift(ny_offset):
    """Час источника → минуты терминального времени (Нью-Йорк + 7). Кэш по часу."""
    cache = {}
    def f(d, hh):
        k = (d, hh)
        if k not in cache:
            m, day, y = d.split("/")
            cache[k] = int((dt.datetime(int(y), int(m), int(day), hh) - EPOCH).total_seconds() // 60) + (7 - ny_offset) * 60
        return cache[k]
    return f

def read_pair(job):
    """Все тики одной пары. Строки архива фиксированной ширины: MM/DD/YYYY,HH:MM:SS,цена,цена,цена,цена,..."""
    pair, paths, tz = job
    out, scale, shift, log = {}, PAIRS[pair][0], server_shift(tz), []
    for path in paths:
        z = zipfile.ZipFile(path)
        for name in z.namelist():
            if name.startswith("__MACOSX") or name.endswith("/") or pair not in re.sub(r"[^A-Z]", "", pathlib.PurePath(name).name.upper()):
                continue
            seen, slot, rows = {}, {}, 0
            with z.open(name) as raw:
                for line in raw:
                    k = line[:16]  # до минуты
                    b = slot.get(k)
                    if b is None:
                        if not line[:1].isdigit(): continue
                        t = (shift(line[:10].decode(), int(line[11:13])) + int(line[14:16]))
                        b = slot[k] = seen.setdefault(t, [])
                    x = float(line[20:line.index(b",", 20)])
                    rows += 1
                    if b:
                        if x > b[1]: b[1] = x
                        elif x < b[2]: b[2] = x
                        b[3] = x
                    else: b += (x, x, x, x)
            for t, b in seen.items():
                out.setdefault(t, [round(x * scale) for x in b])  # архивы перекрываются: берём первый
            log.append(f"{pathlib.PurePath(name).name}: {rows} тиков")
    return pair, out, log

def read(paths, tz):
    bars = {}
    with multiprocessing.Pool() as pool:
        for pair, out, log in pool.imap(read_pair, [(p, paths, tz) for p in PAIRS]):
            bars[pair] = out
            print(*log, sep="\n", file=sys.stderr)
    return bars

def varint(buf, n):
    while n > 127:
        buf.append(n & 127 | 128); n >>= 7
    buf.append(n)
zz = lambda n: n << 1 if n >= 0 else (-n << 1) - 1

def save(pair, b, scale, spread, jump=0.05):
    """{минута: [o, h, l, c] целыми} → файл инструмента и его строка в m1.json. Остальные инструменты не трогает."""
    data = pathlib.Path(__file__).parent.parent / "src/data"
    (data / "m1").mkdir(exist_ok=True)
    ts = sorted(b)
    buf, prev_t, prev_c, clean = bytearray(), ts[0] - 1, b[ts[0]][0], 0
    for t in ts:
        o, h, l, c = b[t]
        if max(h, o) > prev_c * (1 + jump) or min(l, o) < prev_c * (1 - jump): clean += 1; continue  # сбойный тик
        for v in (t - prev_t, zz(o - prev_c), h - max(o, c), min(o, c) - l, zz(c - o)): varint(buf, v)
        prev_t, prev_c = t, c
    (data / "m1" / f"{pair}.bin").write_bytes(gzip.compress(bytes(buf), 9, mtime=0))  # браузер распакует сам: DecompressionStream
    path = data / "m1.json"
    meta = json.loads(path.read_text()) if path.exists() else []
    row = dict(pair=pair, scale=int(scale), spread=spread, t0=ts[0], first=b[ts[0]][0], n=len(ts) - clean)
    if any(m["pair"] == pair for m in meta): meta = [row if m["pair"] == pair else m for m in meta]
    else: meta.append(row)
    path.write_text(json.dumps(meta, indent="\t") + "\n")
    print(pair, len(ts), "свечей,", clean, "сбойных,", len(buf) // 1024, "КБ", EPOCH + dt.timedelta(minutes=ts[0]), "…", EPOCH + dt.timedelta(minutes=ts[-1]))

def main():
    a = argparse.ArgumentParser(); a.add_argument("--ny-offset", type=int, default=6); a.add_argument("--probe", action="store_true"); a.add_argument("--only"); a.add_argument("zips", nargs="+")
    a = a.parse_args()
    if a.only: [PAIRS.pop(p) for p in list(PAIRS) if p != a.only]
    bars = read(a.zips, a.ny_offset)
    data = pathlib.Path(__file__).parent.parent / "src/data"
    if a.probe:
        news = [n for n in json.loads((data / "news.json").read_text()) if n["kind"] == "nfp"]
        eu = bars["EURUSD"]
        for off in range(-12, 13):
            r = [eu[k][1] - eu[k][2] for n in news if (k := (n["t"] + off * 12) * 5) in eu]
            print(f"{off:+d} ч: {len(r)} дней, средний размах {sum(r) / max(len(r), 1) / 10:.1f} пипса")
        return
    for pair, b in bars.items():
        ts = sorted(t for t in b if (t // 1440 + 3) % 7 < 5)  # без выходных
        if not ts: continue
        # У EUR/USD в архиве нет 29.01–06.03.2022: обрываем ленту на дыре длиннее пяти дней
        hole = next((i for i in range(1, len(ts)) if ts[i] - ts[i - 1] > 5 * 1440), len(ts))
        ts = ts[:hole]
        save(pair, {t: b[t] for t in ts}, *PAIRS[pair])

if __name__ == "__main__":
    main()
