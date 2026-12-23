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
                     mirror: bool = False, fill_background: bool = False,
                     subject_only: bool = False,
                     sample_mode: str = "standard") -> dict:
    """把图片字节转成图纸。返回网格色号、用量统计和采购清单。"""
    if not 5 <= size <= 104:
        raise ValueError("图纸尺寸应在 5–104 之间")
    if not 2 <= max_colors <= 64:
        raise ValueError("颜色数应在 2–64 之间")
    img = Image.open(io.BytesIO(data)).convert("RGBA")
    if mirror:  # 熨烫翻面后图案镜像，带文字/方向的图先镜像再拼
        img = img.transpose(Image.FLIP_LEFT_RIGHT)
    if subject_only:
        img = _extract_subject(img)
    if fill_background:  # 空白区域填充白色背景豆
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, img)
    resample = Image.NEAREST if sample_mode == "pixel" else Image.LANCZOS
    img = _center_crop_square(img).resize((size, size), resample)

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


def _extract_subject(img: Image.Image) -> Image.Image:
    """主体提取（轻量版）：从四边洪水填充与边缘颜色相近的背景区，
    背景变透明，主体边缘描一圈黑边。适合纯色/简单背景图；
    复杂背景需 rembg 等分割模型，后续升级。
    """
    from collections import deque

    small = img.resize((200, 200), Image.LANCZOS)
    px = small.load()
    w, h = small.size
    corners = [px[0, 0], px[w - 1, 0], px[0, h - 1], px[w - 1, h - 1]]
    bg = tuple(sum(c[i] for c in corners) // 4 for i in range(3))

    def is_bg(x: int, y: int) -> bool:
        r, g, b, a = px[x, y]
        return a < 128 or sum((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2
                               for _ in [0]) < 60 ** 2

    visited = [[False] * w for _ in range(h)]
    queue = deque()
    for x in range(w):
        queue += [(x, 0), (x, h - 1)]
    for y in range(h):
        queue += [(0, y), (w - 1, y)]
    while queue:
        x, y = queue.popleft()
        if not (0 <= x < w and 0 <= y < h) or visited[y][x] or not is_bg(x, y):
            continue
        visited[y][x] = True
        queue += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    out = small.copy()
    opx = out.load()
    for y in range(h):
        for x in range(w):
            if visited[y][x]:
                opx[x, y] = (255, 255, 255, 0)
    # 主体边缘描黑：背景像素若邻接主体则涂黑
    for y in range(h):
        for x in range(w):
            if visited[y][x] and any(
                    0 <= x + dx < w and 0 <= y + dy < h and not visited[y + dy][x + dx]
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                opx[x, y] = (0, 0, 0, 255)
    return out.resize(img.size, Image.NEAREST)
