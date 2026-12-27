"""Собирает кадры в пакеты для сайта: python pack.py <кадры> <куда> <имя> <размер> [суффикс]. Формат: число кадров, размеры, webp подряд."""
import io, struct, sys
from pathlib import Path
from PIL import Image

src, out, name, px, *suf = sys.argv[1:]
parts = []
for f in sorted(Path(src).glob(f'{name}-*.png')):
    b = io.BytesIO(); Image.open(f).resize((int(px),) * 2, Image.LANCZOS).save(b, 'WEBP', quality=80, alpha_quality=70, method=6); parts.append(b.getvalue())
p = Path(out) / f"{name}{'-' + suf[0] if suf else ''}.bin"
p.write_bytes(struct.pack(f'<{len(parts) + 1}I', len(parts), *map(len, parts)) + b''.join(parts))
print(p.name, len(parts), p.stat().st_size // 1024, 'КБ')
