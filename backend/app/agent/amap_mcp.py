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
    """在指定城市搜索拼豆相关店铺（关键词 POI 搜索），只返回前 5 家。"""
    if not settings.amap_maps_api_key:
        return "还没有配置高德地图 Key（.env 里加 AMAP_MAPS_API_KEY），无法查附近店铺。"
    raw = await _call_amap_tool(
        "maps_text_search", {"keywords": keyword, "city": city})
    return _summarize_shops(raw, limit=5)


def _summarize_shops(raw: str, limit: int = 5) -> str:
    """高德返回的 POI 文本很长，截取前 limit 家的名称与地址，
    避免把几十条结果塞给模型（慢、贵、回答又臭又长）。"""
    import json

    shops = []
    pois = []
    try:
        data = json.loads(raw)
        pois = data.get("pois") or data.get("results") or []
        for poi in pois[:limit]:
            name = poi.get("name", "")
            addr = poi.get("address", "")
            if name:
                shops.append(f"{name}（{addr}）" if addr else name)
    except (json.JSONDecodeError, AttributeError):
        pass
    if not shops:  # 非 JSON 文本：按行截取
        lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
        shops = lines[:limit]
    if not shops:
        return "没有搜到拼豆店，换个城市或关键词试试。"
    return f"找到这些拼豆店（前 {len(shops)} 家）：\n" + "\n".join(
        f"{i}. {s}" for i, s in enumerate(shops, 1))


async def search_shops_structured(city: str, keyword: str = "拼豆",
                                  limit: int = 20) -> list[dict]:
    """结构化店铺列表（地图标记用）：名称、地址、经纬度（GCJ-02）。"""
    import json

    if not settings.amap_maps_api_key:
        return []
    raw = await _call_amap_tool(
        "maps_text_search", {"keywords": keyword, "city": city})
    shops = []
    pois = []
    try:
        data = json.loads(raw)
        if isinstance(data, dict) and isinstance(data.get("data"), str):
            data = json.loads(data["data"])
        if isinstance(data, dict):
            pois = data.get("pois") or data.get("results") or data.get("items") or []
        elif isinstance(data, list):
            pois = data
        for poi in pois[:limit]:
            loc = poi.get("location") or poi.get("lnglat") or ""
            if not loc and poi.get("longitude") and poi.get("latitude"):
                loc = f"{poi['longitude']},{poi['latitude']}"
            if "," not in loc:
                continue
            lng, lat = loc.split(",", 1)
            shops.append({"name": poi.get("name", ""),
                          "address": poi.get("address", ""),
                          "longitude": float(lng), "latitude": float(lat)})
    except (json.JSONDecodeError, AttributeError, ValueError):
        pass
    if not shops:  # 解析失败时把原始返回打进日志，方便定位格式
        import logging

        logging.getLogger("pindou.agent").warning(
            "shops parse empty, poi keys: %s", list(pois[0].keys()) if pois else raw[:200])
    return shops
