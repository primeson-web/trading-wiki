# 3D-предметы

Предметы сайта смоделированы кодом и отрендерены в Blender Cycles. Сайту Blender не нужен: он берёт готовые картинки из `public/obj/` и кадры из `src/data/frames/`.

```
uv venv v --python 3.13 && uv pip install --python v/bin/python bpy pillow numpy
v/bin/python shot.py book,hourglass,vault out 960 20 0 0.026 … 1 -floor   # кадры действия, 40 штук
v/bin/python shot.py king out 560 24 0 … 1 -floor                          # поворот, 20 кадров
v/bin/python shot.py king out 720 32 .5                                    # картинка для заголовков
v/bin/python pack.py out ../../src/data/frames book 960 l                  # пакет для сайта
v/bin/python rock_texture.py ../../src/data/rock.webp                      # камень для сцен со свечами
```

- `kit.py`: материалы, свет, заготовки форм, пол, дымка, свечение.
- `book.py`, `hourglass.py`, `vault.py`: предметы с действием, `k` от 0 до 1.
- `things.py`: остальные предметы. `pages.py`: разворот книги с текстом.
