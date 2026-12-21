"""把确定性逻辑包装成 Agent 可调用的工具。

工具的 docstring 就是给大模型看的说明书：写清用途和参数，
模型靠它决定调不调、传什么参。后续每个新工具都按这个模式加。
"""

from langchain_core.tools import tool

from app.tools.colors import lookup_color, nearest_colors


@tool
def lookup_bead_color(code: str) -> str:
    """查询 MARD 拼豆色号的颜色信息。用户问某个色号（如 A1、H7）是什么颜色时使用。

    Args:
        code: 色号，如 "A1"、"H7"。
    """
    color = lookup_color(code)
    if color is None:
        return f"色盘里没有 {code.upper()} 这个色号（MARD 基础 221 色）。"
    r, g, b = color["rgb"]
    return f"{color['code']} 的屏幕参考色为 {color['hex']}（RGB {r}, {g}, {b}）。"


@tool
def find_nearest_bead_color(hex_color: str) -> str:
    """按屏幕颜色找最接近的 MARD 拼豆色号。用户给出 HEX 颜色（如 #FF0000）问用什么豆子时使用。

    Args:
        hex_color: HEX 颜色，如 "#FF0000"。
    """
    try:
        results = nearest_colors(hex_color, top_k=3)
    except ValueError as e:
        return str(e)
    lines = [f"{c['code']} {c['hex']}（色差 {c['distance']}）" for c in results]
    return "最接近的色号：" + "；".join(lines)


ALL_TOOLS = [lookup_bead_color, find_nearest_bead_color]
