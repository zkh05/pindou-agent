"""图片转图纸：像素化 → 限色 → 匹配 MARD 色号 → 用量与采购清单。

确定性图像处理，不依赖大模型。默认 29×29（一块标准拼豆板）、
最多 24 色、透明像素留空（不拼）。
"""

import io
import math
from collections import Counter

from PIL import Image

from app.tools.colors import load_palette, nearest_colors

PACK_SIZE = 1000  # 市售单色补充包常见规格（颗/包），采购清单按此估算


def _center_crop_square(img: Image.Image) -> Image.Image:
    w, h = img.size
    side = min(w, h)
    left, top = (w - side) // 2, (h - side) // 2
    return img.crop((left, top, left + side, top + side))


def image_to_pattern(data: bytes, size: int = 29, max_colors: int = 24,
                     mirror: bool = False, fill_background: bool = False) -> dict:
    """把图片字节转成图纸。返回网格色号、用量统计和采购清单。"""
    if not 5 <= size <= 104:
        raise ValueError("图纸尺寸应在 5–104 之间")
    if not 2 <= max_colors <= 64:
        raise ValueError("颜色数应在 2–64 之间")
    img = Image.open(io.BytesIO(data)).convert("RGBA")
    if mirror:  # 熨烫翻面后图案镜像，带文字/方向的图先镜像再拼
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    if fill_background:  # 空白区域填充白色背景豆
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    img = _center_crop_square(img).resize((size, size), Image.LANCZOS)

    # 先限色（中位切分量化），再把每个量化色映射到最近的 MARD 色号，
    # 避免 221 色全上导致采购清单爆炸。
    alpha = img.getchannel("A")
    quantized = img.convert("RGB").quantize(colors=max_colors, method=Image.MEDIANCUT)
    palette_rgb = quantized.getpalette()
    code_by_index: dict[int, str] = {}
    for idx in set(quantized.getdata()):
        r, g, b = palette_rgb[idx * 3: idx * 3 + 3]
        code_by_index[idx] = nearest_colors(f"#{r:02X}{g:02X}{b:02X}", top_k=1)[0]["code"]

    pixels = list(quantized.getdata())
    alphas = list(alpha.getdata())
    grid: list[list[str | None]] = []
    counts: Counter[str] = Counter()
    for row in range(size):
        line: list[str | None] = []
        for col in range(size):
            i = row * size + col
            if alphas[i] < 128:  # 透明处留空，不拼
                line.append(None)
            else:
                code = code_by_index[pixels[i]]
                line.append(code)
                counts[code] += 1
        grid.append(line)

    palette = load_palette()
    usage = [
        {"code": code, "hex": palette[code]["hex"], "count": n,
         "packs": math.ceil(n / PACK_SIZE)}
        for code, n in counts.most_common()
    ]
    return {
        "size": size,
        "color_count": len(usage),
        "total_beads": sum(counts.values()),
        "grid": grid,
        "usage": usage,
    }
