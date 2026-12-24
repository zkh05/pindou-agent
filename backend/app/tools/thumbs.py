"""色号集与图纸缩略图：给小程序列表页提供 PNG 预览，避免前端渲染上千个格子。

缩略图按像素画风格放大：每格 1 像素后再整张放大，边缘锐利（NEAREST），
和拼豆实物观感一致。
"""

import colorsys
import io
from functools import lru_cache

from PIL import Image

from app.tools.colors import load_palette

# 色号集：全色 + 按色相均匀抽样出的套装子集。
# 抽样而非手写清单，保证每个套装颜色分布均匀（红黄绿蓝紫灰都有）。
SET_DEFS = [
    ("all", "MARD 全色", 0),
    ("144", "MARD 144 色套装", 144),
    ("96", "MARD 96 色套装", 96),
    ("48", "MARD 48 色套装", 48),
    ("24", "MARD 24 色入门套装", 24),
]


def _hue_sorted_codes() -> list[str]:
    palette = load_palette()
    def key(code: str) -> tuple[float, float]:
        r, g, b = palette[code]["rgb"]
        h, s, _v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        return (h, -s)
    return sorted(palette.keys(), key=key)


@lru_cache(maxsize=1)
def palette_sets() -> list[dict]:
    """返回色号集列表，前端据此展示色板与选择套装。"""
    palette = load_palette()
    ordered = _hue_sorted_codes()
    sets = []
    for set_id, name, count in SET_DEFS:
        n = len(ordered) if count <= 0 else min(count, len(ordered))
        if n == len(ordered):
            codes = ordered
        else:  # 按色相均匀抽稀，避免抽到的全是同色系
            step = len(ordered) / n
            codes = [ordered[min(int(i * step), len(ordered) - 1)] for i in range(n)]
        sets.append({
            "id": set_id,
            "name": name,
            "count": n,
            "colors": [{"code": c, "hex": palette[c]["hex"]} for c in codes],
        })
    return sets


def hex_of(code: str) -> str | None:
    color = load_palette().get(code or "")
    return color["hex"] if color else None


def render_thumb(grid: list[list[str | None]], target: int = 240,
                 background: tuple[int, int, int, int] = (247, 248, 250, 255)) -> bytes:
    """把色号网格画成 PNG：先 1 格 1 像素，再按整数倍放大到 target 附近。"""
    return render_thumb_with_hex(grid, {}, target, background, fallback=hex_of)


def render_thumb_with_hex(grid: list[list[str | None]], hex_map: dict[str, str],
                          target: int = 240,
                          background: tuple[int, int, int, int] = (247, 248, 250, 255),
                          fallback=None) -> bytes:
    """同 render_thumb，但颜色来自传入映射（作品里存的自定义色号）。"""
    size = len(grid)
    if size == 0:
        raise ValueError("空网格")
    img = Image.new("RGBA", (size, size), background)
    px = img.load()
    for y, row in enumerate(grid):
        for x, code in enumerate(row):
            if not code:
                continue
            hex_color = hex_map.get(code) or (fallback(code) if fallback else None)
            if hex_color:
                px[x, y] = tuple(int(hex_color[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    factor = max(1, target // size)
    img = img.resize((size * factor, size * factor), Image.NEAREST).convert("RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
