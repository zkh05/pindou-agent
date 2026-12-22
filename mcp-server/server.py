"""拼豆 MCP Server：把拼豆工具以 MCP 协议暴露给外部 Agent 客户端。

与后端 Agent 共用同一套确定性逻辑（backend/app），只是换了协议外壳：
后端里是 LangChain 工具，这里是 MCP 工具——这正是 MCP 的价值，
一次实现，任何支持 MCP 的客户端（Claude Code、Cursor、通义灵码等）都能调用。

运行（stdio 传输）：python mcp-server/server.py
注意：stdio 模式下 stdout 是协议通道，日志只能打到 stderr。
"""

import os
import sys
from pathlib import Path

_BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(_BACKEND))
# 切到 backend 目录：.env 与 qdrant_data 是相对路径，MCP 客户端从别的
# 目录启动时，检索工具会找不到向量库并误报未入库。
os.chdir(_BACKEND)

from mcp.server.mcpserver import MCPServer  # noqa: E402

from app.tools.colors import lookup_color, nearest_colors  # noqa: E402

mcp = MCPServer("pindou-agent")


@mcp.tool()
def lookup_bead_color(code: str) -> str:
    """查询 MARD 拼豆色号的颜色信息，如 A1、H7。"""
    color = lookup_color(code)
    if color is None:
        return f"色盘里没有 {code.upper()} 这个色号（MARD 基础 221 色）。"
    r, g, b = color["rgb"]
    return f"{color['code']} 的屏幕参考色为 {color['hex']}（RGB {r}, {g}, {b}）。"


@mcp.tool()
def find_nearest_bead_color(hex_color: str) -> str:
    """按屏幕颜色找最接近的 MARD 拼豆色号，如 #FF0000。"""
    try:
        results = nearest_colors(hex_color, top_k=3)
    except ValueError as e:
        return str(e)
    return "最接近的色号：" + "；".join(
        f"{c['code']} {c['hex']}（色差 {c['distance']}）" for c in results)


@mcp.tool()
def search_pindou_knowledge(query: str) -> str:
    """检索拼豆知识库，回答熨烫、选购、品牌、保存等知识类问题。"""
    from app.rag.store import search

    hits = search(query, top_k=3)
    if not hits:
        return "知识库还没有入库，请先调用后端 /api/knowledge/ingest。"
    return "\n\n".join(f"【{h['source']}】{h['text']}" for h in hits)


@mcp.tool()
def search_bead_patterns(query: str) -> str:
    """在图纸库里语义搜索拼豆图纸，如"适合新手的动物图案"。"""
    from app.rag.patterns import search_patterns

    hits = search_patterns(query, top_k=5)
    if not hits:
        return "图纸库还没有入库，请先调用后端 /api/patterns/ingest。"
    return "\n".join(
        f"{h['name']}（{h['category']}，{h['difficulty']}，{h['size']}×{h['size']}，"
        f"{h['colors']}色）：{h['description']}" for h in hits)


if __name__ == "__main__":
    mcp.run()
