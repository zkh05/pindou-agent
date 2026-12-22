"""种子图纸像素预览生成：按图纸 id 确定性生成对称像素图。

种子图纸只有文字描述没有网格数据，预览图用程序生成：
以 id 为种子、分类配色、左右镜像对称，保证同一图纸每次生成一致。
真实图纸入库后可替换为真实网格。
"""

import hashlib
import random

PALETTES = {
    "动物": ["#F2A65A", "#8D6E63", "#F8BBD0", "#333333", "#FFFFFF"],
    "食物": ["#E5484D", "#F5C542", "#30A46C", "#F76B15", "#FFFFFF"],
    "植物": ["#30A46C", "#8BC34A", "#E93D82", "#F5C542", "#FFFFFF"],
    "节日": ["#E5484D", "#F5C542", "#3E63DD", "#8E4EC6", "#FFFFFF"],
    "风景": ["#3E63DD", "#30A46C", "#F5C542", "#F2A65A", "#FFFFFF"],
    "人物": ["#F8BBD0", "#8D6E63", "#3E63DD", "#E5484D", "#FFFFFF"],
    "日常": ["#F76B15", "#3E63DD", "#30A46C", "#F5C542", "#FFFFFF"],
}
SIZE = 15


def preview_grid(pattern_id: str, category: str) -> list[list[str | None]]:
    seed = int(hashlib.md5(pattern_id.encode()).hexdigest()[:8], 16)
    rng = random.Random(seed)
    palette = PALETTES.get(category, PALETTES["日常"])
    half = SIZE // 2 + 1
    grid: list[list[str | None]] = []
    for y in range(SIZE):
        row: list[str | None] = [None] * SIZE
        for x in range(half):
            # 中心区域更密，边缘稀疏，形成图案感
            dist = abs(x - SIZE // 2) + abs(y - SIZE // 2)
            density = max(0.15, 0.95 - dist * 0.09)
            if rng.random() < density:
                row[x] = rng.choice(palette)
                row[SIZE - 1 - x] = row[x]
        grid.append(row)
    return grid
