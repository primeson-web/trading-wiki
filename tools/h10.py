#!/usr/bin/env python3
"""Собирает src/data/h10.bin + src/data/h10.json для игры «Выживи 100 сделок».

Источник: Federal Reserve Board, H.10 Foreign Exchange Rates (дневные курсы),
через пакет https://github.com/datasets/exchange-rates (PDDL, общественное достояние).

    curl -o /tmp/daily.csv https://raw.githubusercontent.com/datasets/exchange-rates/main/data/daily.csv
    python3 tools/h10.py /tmp/daily.csv

Внимание: пересборка с новыми данными меняет графики в старых ссылках-вызовах (?s=...).
"""
import array, csv, datetime as dt, json, pathlib, sys

# страна в CSV: (код, перевернуть ли обратно к котировке XXX/USD, множитель целых, с какой даты)
SERIES = {
    "Euro": ("EURUSD", True, 1e4, "1999-01-04"),
    "United Kingdom": ("GBPUSD", True, 1e4, "1975-01-06"),
    "Australia": ("AUDUSD", True, 1e4, "1984-01-02"),
    "New Zealand": ("NZDUSD", True, 1e4, "1986-01-06"),
    "Japan": ("USDJPY", False, 1e2, "1975-01-06"),
    "Switzerland": ("USDCHF", False, 1e4, "1975-01-06"),
    "Canada": ("USDCAD", False, 1e4, "1975-01-06"),
    "Sweden": ("USDSEK", False, 1e4, "1993-01-04"),
    "Norway": ("USDNOK", False, 1e4, "1993-01-04"),
    "Mexico": ("USDMXN", False, 1e4, "1996-01-01"),
    "South Africa": ("USDZAR", False, 1e4, "1996-01-01"),
}
MISSING = -32768
rows = {k: {} for k in SERIES}
with open(sys.argv[1]) as f:
    for r in csv.DictReader(f):
        if r["Country"] in rows and r["Exchange rate"]:
            rows[r["Country"]][r["Date"]] = float(r["Exchange rate"])

out, meta = array.array("h"), []
for country, (code, inv, scale, start) in SERIES.items():
    d0 = dt.date.fromisoformat(start)
    assert d0.weekday() == 0, code
    last = dt.date.fromisoformat(max(rows[country]))
    weeks = ((last - d0).days + 1 + 2) // 7
    offset, prev, vals = len(out), None, {}
    for i in range(weeks * 5):
        day = d0 + dt.timedelta(days=i // 5 * 7 + i % 5)
        v = rows[country].get(day.isoformat())
        if v is None:
            out.append(MISSING); continue
        q = round((1 / v if inv else v) * scale)
        if prev is None:
            first = prev = q
        assert abs(q - prev) < 32767, (code, day)
        out.append(q - prev); prev = q; vals[day] = q
    meta.append(dict(code=code, start=start, weeks=weeks, offset=offset, first=first, scale=int(scale)))
    # Ищем опечатки источника: скачок, который на следующий день полностью откатился.
    ds = sorted(vals)
    for a, b, c in zip(ds, ds[1:], ds[2:]):
        j, back = vals[b] / vals[a] - 1, vals[c] / vals[a] - 1
        if abs(j) > 0.04 and abs(back) < abs(j) * 0.35:
            print("подозрительно:", code, b, f"{j:+.1%}, затем {back:+.1%}")
    big = max(zip(ds, ds[1:]), key=lambda p: abs(vals[p[1]] / vals[p[0]] - 1))
    print(code, weeks, "недель, крупнейший день", big[1], f"{vals[big[1]] / vals[big[0]] - 1:+.1%}")

if sys.byteorder == "big":
    out.byteswap()
data = pathlib.Path(__file__).parent.parent / "src/data"
(data / "h10.bin").write_bytes(out.tobytes())
(data / "h10.json").write_text(json.dumps(meta, indent="\t") + "\n")
print(len(out) * 2, "байт")
