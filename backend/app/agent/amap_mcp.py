"""高德地图官方 MCP Server 的客户端接入。

后端 Agent 作为 MCP Client，通过 Streamable HTTP 连接高德托管的
MCP Server（https://mcp.amap.com/mcp?key=...），调用其 POI 搜索工具。
Key 只从本地 .env 读取，不进代码库、不打日志。
"""

from app.config import settings

AMAP_MCP_URL = "https://mcp.amap.com/mcp"


async def _call_amap_tool(name: str, arguments: dict) -> str:
    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    url = f"{AMAP_MCP_URL}?key={settings.amap_maps_api_key}"
    # SDK 2.x 的 streamable_http_client 返回二元组
    async with streamable_http_client(url) as (read, write), \
            ClientSession(read, write) as session:
        await session.initialize()
        result = await session.call_tool(name, arguments)
    texts = [c.text for c in result.content if getattr(c, "text", None)]
    return "\n".join(texts) if texts else "高德地图没有返回结果。"


async def find_nearby_shops(city: str, keyword: str = "拼豆") -> str:
    """在指定城市搜索拼豆相关店铺（关键词 POI 搜索）。"""
    if not settings.amap_maps_api_key:
        return "还没有配置高德地图 Key（.env 里加 AMAP_MAPS_API_KEY），无法查附近店铺。"
    return await _call_amap_tool(
        "maps_text_search", {"keywords": keyword, "city": city})
