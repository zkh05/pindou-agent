"""色号工具的确定性逻辑：查色号、按颜色找最接近的色号。

这一层不依赖大模型，纯函数、可单测。Agent 负责决定何时调用，
这里负责算对。数据为 MARD 基础 221 色（见 data/mard_221.json 的来源说明）。
"""

import json
import math
from functools import lru_cache
from pathlib import Path

_DATA = Path(__file__).resolve().parent.parent / "data" / "mard_221.json"


@lru_cache(maxsize=1)
def load_palette() -> dict[str, dict]:
    raw = json.loads(_DATA.read_text(encoding="utf-8"))
    return {c["code"]: c for c in raw["colors"]}


def lookup_color(code: str) -> dict | None:
    """按色号查询，如 'A1'。查不到返回 None。"""
    return load_palette().get(code.strip().upper())


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.strip().lstrip("#")
    if len(h) != 6:
        raise ValueError(f"颜色格式应为 #RRGGBB，收到：{hex_color!r}")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def nearest_colors(hex_color: str, top_k: int = 3) -> list[dict]:
    """给定屏幕颜色，返回色差最小的 top_k 个 MARD 色号（欧氏距离）。"""
    target = _hex_to_rgb(hex_color)
    scored = []
    for color in load_palette().values():
        r, g, b = color["rgb"]
        dist = math.sqrt((r - target[0]) ** 2 + (g - target[1]) ** 2 + (b - target[2]) ** 2)
        scored.append({**color, "distance": round(dist, 2)})
    scored.sort(key=lambda c: c["distance"])
    return scored[:top_k]
