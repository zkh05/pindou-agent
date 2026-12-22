"""高德地图官方 MCP Server 的客户端接入。

后端 Agent 作为 MCP Client，通过 Streamable HTTP 连接高德托管的
MCP Server（https://mcp.amap.com/mcp?key=...），调用其 POI 搜索工具。
Key 只从本地 .env 读取，不进代码库、不打日志。
"""

from app.config import settings

AMAP_MCP_URL = "https://mcp.amap.com/mcp"

import time as _time

_cache: dict[str, tuple[float, list[dict]]] = {}
_CACHE_TTL = 600  # 店铺数据变化慢，缓存 10 分钟


def _cached(key: str) -> list[dict] | None:
    hit = _cache.get(key)
    if hit and _time.time() - hit[0] < _CACHE_TTL:
        return hit[1]
    return None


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
                                  limit: int = 6) -> list[dict]:
    """结构化店铺列表（地图标记用）。

    高德关键词搜索只返回 id/name/address/typecode/photo，没有坐标；
    坐标要再调 maps_search_detail 按 id 查。同一 MCP 会话内批量查，
    避免反复建连。
    """
    import json

    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    if not settings.amap_maps_api_key:
        return []
    cache_key = f"city:{city}:{keyword}"
    if (hit := _cached(cache_key)) is not None:
        return hit
    url = f"{AMAP_MCP_URL}?key={settings.amap_maps_api_key}"
    shops = []
    async with streamable_http_client(url) as (read, write), \
            ClientSession(read, write) as session:
        await session.initialize()
        result = await session.call_tool(
            "maps_text_search", {"keywords": keyword, "city": city})
        raw = "\n".join(c.text for c in result.content if getattr(c, "text", None))
        try:
            pois = json.loads(raw).get("pois") or []
        except json.JSONDecodeError:
            pois = []
        import asyncio

        async def fetch_detail(poi):
            if not poi.get("id"):
                return poi, ""
            detail = await session.call_tool("maps_search_detail", {"id": poi["id"]})
            return poi, "\n".join(
                c.text for c in detail.content if getattr(c, "text", None))

        for poi, detail_raw in await asyncio.gather(
                *[fetch_detail(p) for p in pois[:limit]]):
            lng = lat = None
            try:
                d = json.loads(detail_raw)
                loc = d.get("location") or (d.get("poi") or {}).get("location") or ""
                if "," in loc:
                    lng_s, lat_s = loc.split(",", 1)
                    lng, lat = float(lng_s), float(lat_s)
            except (json.JSONDecodeError, AttributeError, ValueError):
                pass
            if lng is None:  # 详情格式未知时记录一次，方便定位
                import logging

                logging.getLogger("pindou.agent").warning(
                    "shop detail no location, raw head: %s", detail_raw[:300])
                continue
            shops.append({"name": poi.get("name", ""),
                          "address": poi.get("address", ""),
                          "longitude": lng, "latitude": lat})
    _cache[cache_key] = (_time.time(), shops)
    return shops


async def search_shops_around(longitude: float, latitude: float,
                              keyword: str = "拼豆", radius: int = 5000,
                              limit: int = 6) -> list[dict]:
    """按用户坐标周边搜索拼豆店（maps_around_search），补坐标同上。"""
    import json

    from mcp import ClientSession
    from mcp.client.streamable_http import streamable_http_client

    if not settings.amap_maps_api_key:
        return []
    cache_key = f"around:{round(longitude, 2)}:{round(latitude, 2)}:{keyword}:{radius}"
    if (hit := _cached(cache_key)) is not None:
        return hit
    url = f"{AMAP_MCP_URL}?key={settings.amap_maps_api_key}"
    shops = []
    async with streamable_http_client(url) as (read, write), \
            ClientSession(read, write) as session:
        await session.initialize()
        result = await session.call_tool("maps_around_search", {
            "location": f"{longitude},{latitude}",
            "keywords": keyword, "radius": str(radius)})
        raw = "\n".join(c.text for c in result.content if getattr(c, "text", None))
        try:
            pois = json.loads(raw).get("pois") or []
        except json.JSONDecodeError:
            pois = []
        for poi in pois[:limit]:
            loc = poi.get("location") or ""
            lng = lat = None
            if "," in loc:
                try:
                    lng_s, lat_s = loc.split(",", 1)
                    lng, lat = float(lng_s), float(lat_s)
                except ValueError:
                    pass
            if lng is None and poi.get("id"):
                detail = await session.call_tool(
                    "maps_search_detail", {"id": poi["id"]})
                detail_raw = "\n".join(
                    c.text for c in detail.content if getattr(c, "text", None))
                try:
                    d = json.loads(detail_raw)
                    loc = d.get("location") or (d.get("poi") or {}).get("location") or ""
                    if "," in loc:
                        lng_s, lat_s = loc.split(",", 1)
                        lng, lat = float(lng_s), float(lat_s)
                except (json.JSONDecodeError, AttributeError, ValueError):
                    pass
            if lng is None:
                continue
            shops.append({"name": poi.get("name", ""),
                          "address": poi.get("address", ""),
                          "longitude": lng, "latitude": lat})
    _cache[cache_key] = (_time.time(), shops)
    return shops
