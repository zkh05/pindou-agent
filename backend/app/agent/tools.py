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



@tool
def search_pindou_knowledge(query: str) -> str:
    """检索拼豆知识库。用户问拼豆技巧、熨烫、选购、品牌、保存等知识类问题时使用，
    基于检索到的资料回答，不要凭记忆编造。

    Args:
        query: 用户的问题，如"熨斗开多少度"。
    """
    from app.rag.store import search

    hits = search(query, top_k=3)
    if not hits:
        return "知识库还没有入库，请先调用 /api/knowledge/ingest。"
    return "\n\n".join(f"【{h['source']}】{h['text']}" for h in hits)



@tool
def search_bead_patterns(query: str) -> str:
    """在图纸库里语义搜索拼豆图纸。用户想找图案、求推荐（如"适合新手的动物图案"
    "送女朋友的礼物"）时使用。

    Args:
        query: 用户的需求描述。
    """
    from app.rag.patterns import search_patterns

    hits = search_patterns(query, top_k=5)
    if not hits:
        return "图纸库还没有入库，请先调用 /api/patterns/ingest。"
    return "\n".join(
        f"{h['name']}（{h['category']}，{h['difficulty']}，{h['size']}×{h['size']}，"
        f"{h['colors']}色）：{h['description']}" for h in hits)


@tool
def find_nearby_pindou_shops(city: str) -> str:
    """查询某城市的拼豆店/手工店。用户问"附近/XX市有没有拼豆店"时使用，
    通过高德地图 MCP 搜索真实 POI，不要编造店铺。

    Args:
        city: 城市名，如"北京"、"成都"。用户没说城市时先询问。
    """
    import asyncio

    from app.agent.amap_mcp import find_nearby_shops

    # Agent 图是同步 invoke，MCP 客户端是异步的，在工具内桥接。
    return asyncio.run(find_nearby_shops(city))


ALL_TOOLS = [lookup_bead_color, find_nearest_bead_color,
             search_pindou_knowledge, search_bead_patterns,
             find_nearby_pindou_shops]
