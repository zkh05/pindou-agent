"""FastAPI 入口：健康检查、Agent 对话、色号直查。

运行：uvicorn app.main:app --reload --port 8000
"""

from functools import lru_cache

from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel

from app.agent.graph import chat, chat_stream, delete_session
from app.config import settings
from app.tools.colors import lookup_color, nearest_colors
from app.tools.pattern import image_to_pattern

app = FastAPI(title="pindou-agent", description="拼豆智能助手 Agent 后端")


@app.on_event("startup")
def _prewarm() -> None:
    """启动时后台预热 embedding 模型，避免首次检索冷启动几十秒。"""
    import threading

    def load() -> None:
        try:
            from app.rag.embedder import embed_query

            embed_query("预热")
        except Exception as exc:  # noqa: BLE001  # 预热失败不影响启动，首次检索时再加载
            import logging

            logging.getLogger("pindou.agent").warning("embedding 预热失败: %s", exc)

    threading.Thread(target=load, daemon=True).start()


class ChatRequest(BaseModel):
    message: str
    session_id: str | None = None  # 传同一 session_id 即多轮对话（短期记忆）


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "llm_mock": settings.llm_mock or not settings.llm_api_key,
            "llm_model": settings.llm_model}


@app.post("/api/chat")
def api_chat(req: ChatRequest) -> dict:
    return chat(req.message, session_id=req.session_id)


@app.post("/api/chat/stream")
def api_chat_stream(req: ChatRequest):
    """SSE 流式对话：逐 token 推送，前端边收边显示。"""
    import json

    from fastapi.responses import StreamingResponse

    def gen():
        for event in chat_stream(req.message, session_id=req.session_id):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")


@app.get("/api/colors/{code}")
def api_color(code: str) -> dict:
    color = lookup_color(code)
    if color is None:
        raise HTTPException(status_code=404, detail=f"色盘里没有 {code.upper()}")
    return color


@app.get("/api/colors-nearest")
def api_nearest(hex_color: str) -> list[dict]:
    try:
        return nearest_colors(hex_color)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@app.post("/api/pattern")
async def api_pattern(file: UploadFile = File(...), size: int = Form(29),
                      max_colors: int = Form(24), mirror: bool = Form(False),
                      fill_background: bool = Form(False),
                      subject_only: bool = Form(False),
                      sample_mode: str = Form("standard")) -> dict:
    """上传图片生成图纸：网格色号 + 用量 + 采购清单。"""
    data = await file.read()
    try:
        return image_to_pattern(data, size=size, max_colors=max_colors,
                                mirror=mirror, fill_background=fill_background,
                                subject_only=subject_only,
                                sample_mode=sample_mode)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=422, detail="图片无法解析，请换一张试试") from e


@app.get("/api/palette")
def api_palette() -> dict:
    """MARD 色号集：全色 + 各套装子集（供选色板和套装选择器用）。"""
    from app.tools.thumbs import palette_sets

    return {"brand": "MARD", "sets": palette_sets()}


@app.delete("/api/sessions/{session_id}")
def api_delete_session(session_id: str) -> dict:
    """清空某个会话的短期记忆（用户主动删除/开始新对话）。"""
    return {"session_id": session_id, "deleted": delete_session(session_id)}


@app.post("/api/knowledge/ingest")
def api_ingest(strategy: str = "heading") -> dict:
    """把 knowledge/ 文档切块向量化入库（换切块策略后重新入库）。"""
    from pathlib import Path

    from app.rag.store import ingest

    count = ingest(Path(__file__).resolve().parents[2] / "knowledge", strategy)
    return {"strategy": strategy, "chunks": count}


@app.get("/api/knowledge/search")
def api_search(q: str, top_k: int = 3, hybrid: bool = True) -> list[dict]:
    """知识库语义检索（混合检索：向量 + BM25 关键词融合）。"""
    from app.rag.store import search

    return search(q, top_k=top_k, hybrid=hybrid)


@app.post("/api/patterns/ingest")
def api_patterns_ingest() -> dict:
    """图纸库目录向量化入库。"""
    from app.rag.patterns import ingest_patterns

    return {"patterns": ingest_patterns()}


@app.get("/api/patterns/search")
def api_patterns_search(q: str, top_k: int = 5, category: str | None = None,
                        difficulty: str | None = None) -> list[dict]:
    """图纸语义搜索，可按分类/难度过滤。"""
    from app.rag.patterns import search_patterns

    return [_with_art_size(p) for p in search_patterns(q, top_k, category, difficulty)]


@app.get("/api/patterns/recommend")
def api_patterns_recommend(category: str | None = None,
                           difficulty: str | None = None,
                           limit: int = 8) -> list[dict]:
    """推荐页：按分类/难度浏览图纸。"""
    from app.rag.patterns import recommend

    return [_with_art_size(p) for p in recommend(category, difficulty, limit)]


def _with_art_size(pattern: dict) -> dict:
    """补上像素画实际边长：目录里的 size 是建议成品尺寸，实际网格可能更小。"""
    from app.tools.seed_art import seed_grid

    grid = seed_grid(pattern["id"])
    return {**pattern, "art_size": len(grid) if grid else pattern.get("size", 0)}


@app.get("/api/shops")
async def api_shops(city: str, keyword: str = "拼豆") -> list[dict]:
    """附近拼豆店（结构化，供小程序地图标记）。"""
    from app.agent.amap_mcp import search_shops_structured

    return await search_shops_structured(city, keyword)


@app.get("/api/shops/around")
async def api_shops_around(longitude: float, latitude: float,
                           keyword: str = "拼豆", radius: int = 5000) -> list[dict]:
    """按用户坐标周边搜拼豆店（小程序定位授权后调用）。"""
    from app.agent.amap_mcp import search_shops_around

    return await search_shops_around(longitude, latitude, keyword, radius)


@lru_cache(maxsize=64)
def _pattern_preview(pattern_id: str, category: str) -> tuple[list, list]:
    """图纸预览的 (codes, hex_grid)：种子图纸直接用，缺失种子时用程序生成网格并映射到 MARD 色号。

    两种来源都返回带 codes 的结构，前端预览/缩略图/照着拼都依赖 codes。
    """
    from app.tools.colors import load_palette, nearest_colors
    from app.tools.preview import preview_grid
    from app.tools.seed_art import seed_grid

    palette = load_palette()
    codes = seed_grid(pattern_id)
    if not codes:
        raw = preview_grid(pattern_id, category)
        codes = [[nearest_colors(h, top_k=1)[0]["code"] if h else None for h in row]
                 for row in raw]
    hex_grid = [[palette[code]["hex"] if code else None for code in row]
                for row in codes]
    return codes, hex_grid


@app.get("/api/patterns/{pattern_id}/preview")
def api_pattern_preview(pattern_id: str, category: str = "日常") -> dict:
    """种子图纸像素预览网格（程序生成，确定性）。"""
    codes, hex_grid = _pattern_preview(pattern_id, category)
    return {"id": pattern_id, "grid": hex_grid, "codes": codes}


@app.get("/api/patterns/{pattern_id}/preview.png")
def api_pattern_preview_png(pattern_id: str, category: str = "日常",
                            px: int = 240) -> Response:
    """种子图纸缩略图：列表页直接显示，省掉前端渲染上千个单元格。"""
    from app.tools.thumbs import render_thumb

    codes, _ = _pattern_preview(pattern_id, category)
    png = render_thumb(codes, target=max(64, min(px, 720)))
    return Response(content=png, media_type="image/png",
                    headers={"Cache-Control": "public, max-age=86400"})


class MemoryRequest(BaseModel):
    user_id: str = "default"
    content: str


@app.post("/api/memories")
def api_add_memory(req: MemoryRequest) -> dict:
    from app.agent.memory import add_memory

    return {"id": add_memory(req.user_id, req.content)}


@app.get("/api/memories")
def api_list_memories(user_id: str = "default") -> list[dict]:
    from app.agent.memory import list_memories

    return list_memories(user_id)


@app.delete("/api/memories/{memory_id}")
def api_delete_memory(memory_id: int, user_id: str = "default") -> dict:
    from app.agent.memory import delete_memory

    return {"deleted": delete_memory(user_id, memory_id)}


class WorkRequest(BaseModel):
    user_id: str = "default"
    kind: str = "work"  # work | favorite
    title: str
    payload: dict = {}


@app.post("/api/works")
def api_add_work(req: WorkRequest) -> dict:
    from app.agent.works import add_work

    return {"id": add_work(req.user_id, req.kind, req.title, req.payload)}


@app.get("/api/works")
def api_list_works(user_id: str = "default", kind: str = "work") -> list[dict]:
    from app.agent.works import list_works

    return list_works(user_id, kind)


@app.get("/api/profile/stats")
def api_profile_stats(user_id: str = "default") -> dict:
    from app.agent.memory import list_memories
    from app.agent.works import stats
    from app.rag.patterns import load_catalog

    result = stats(user_id)
    result["memories"] = len(list_memories(user_id))
    result["patterns"] = len(load_catalog())
    return result


@app.post("/api/colors/recognize")
async def api_recognize_color(file: UploadFile = File(...)) -> list[dict]:
    """上传图片识别主色，返回最接近的 MARD 色号（识别色号功能）。"""
    import io
    from collections import Counter

    from PIL import Image

    from app.tools.colors import nearest_colors

    data = await file.read()
    img = Image.open(io.BytesIO(data)).convert("RGB").resize((50, 50))
    quantized = img.quantize(colors=5, method=Image.MEDIANCUT)
    palette_rgb = quantized.getpalette()
    counts = Counter(quantized.getdata())
    results = []
    for idx, n in counts.most_common():
        r, g, b = palette_rgb[idx * 3: idx * 3 + 3]
        hex_color = f"#{r:02X}{g:02X}{b:02X}"
        nearest = nearest_colors(hex_color, top_k=1)[0]
        results.append({"hex": hex_color, "share": round(n / 2500, 3),
                        "code": nearest["code"], "bead_hex": nearest["hex"]})
    return results


@app.get("/api/works/{work_id}")
def api_get_work(work_id: int, user_id: str = "default") -> dict:
    from fastapi import HTTPException

    from app.agent.works import get_work

    work = get_work(user_id, work_id)
    if not work:
        raise HTTPException(status_code=404, detail="作品不存在")
    payload = work.get("payload") or {}
    if not payload.get("grid") and payload.get("id"):
        from app.tools.colors import load_palette
        from app.tools.seed_art import seed_grid
        grid = seed_grid(payload["id"])
        if grid:
            palette = load_palette()
            counts = {}
            for row in grid:
                for code in row:
                    if code:
                        counts[code] = counts.get(code, 0) + 1
            payload = {**payload, "grid": grid, "size": len(grid),
                       "usage": [{"code": c, "hex": palette[c]["hex"], "count": n,
                                  "packs": 1} for c, n in counts.items()],
                       "total_beads": sum(counts.values()),
                       "color_count": len(counts)}
            work = {**work, "payload": payload}
    return work


@app.get("/api/patterns/{pattern_id}/chart.png")
def api_pattern_chart_png(pattern_id: str, category: str = "日常") -> Response:
    """带坐标尺与色号的图纸图：预览弹层用图片渲染，避免画布原生层滑动错位。"""
    from io import BytesIO

    from PIL import Image, ImageDraw

    from app.tools.colors import load_palette

    codes, _ = _pattern_preview(pattern_id, category)
    palette = load_palette()
    n = len(codes)
    cell, ruler = 36, 36
    size = ruler * 2 + n * cell
    img = Image.new("RGB", (size, size), "#F7C948")
    d = ImageDraw.Draw(img)
    for i in range(n):
        d.text((ruler + i * cell + cell // 2 - 4, 12), str(i + 1), fill="#333333")
        d.text((ruler + i * cell + cell // 2 - 4, size - 24), str(i + 1), fill="#333333")
        d.text((12, ruler + i * cell + cell // 2 - 6), str(i + 1), fill="#333333")
        d.text((size - 24, ruler + i * cell + cell // 2 - 6), str(i + 1), fill="#333333")
    for y, row in enumerate(codes):
        for x, code in enumerate(row):
            x0, y0 = ruler + x * cell, ruler + y * cell
            fill = palette[code]["hex"] if code else "#FFFFFF"
            d.rectangle([x0, y0, x0 + cell - 1, y0 + cell - 1], fill=fill,
                        outline="#DDDDDD")
            if code:
                rgb = tuple(int(fill[i:i + 2], 16) for i in (1, 3, 5))
                lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]
                d.text((x0 + 4, y0 + 12), code,
                       fill="#FFFFFF" if lum < 140 else "#333333")
    buf = BytesIO()
    img.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png",
                    headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/works/{work_id}/preview.png")
def api_work_preview_png(work_id: int, user_id: str = "default",
                         px: int = 240) -> Response:
    """作品缩略图：按作品里存下的色号/颜色渲染，列表页直接用图。"""
    from app.agent.works import get_work
    from app.tools.thumbs import hex_of, render_thumb_with_hex

    work = get_work(user_id, work_id)
    if not work:
        raise HTTPException(status_code=404, detail="作品不存在")
    payload = work.get("payload") or {}
    grid = payload.get("grid") or []
    hex_map = {u["code"]: u["hex"] for u in payload.get("usage") or [] if u.get("code")}
    if not grid and payload.get("id"):
        from app.tools.seed_art import seed_grid
        grid = seed_grid(payload["id"]) or []
    sizes = {len(row) for row in grid}
    if not grid or len(sizes) != 1:
        raise HTTPException(status_code=422, detail="作品网格不完整")
    png = render_thumb_with_hex(grid, hex_map, target=max(64, min(px, 720)), fallback=hex_of)
    return Response(content=png, media_type="image/png",
                    headers={"Cache-Control": "public, max-age=60"})


class RenameRequest(BaseModel):
    user_id: str = "default"
    title: str


@app.put("/api/works/{work_id}")
def api_rename_work(work_id: int, req: RenameRequest) -> dict:
    from app.agent.works import rename_work

    return {"updated": rename_work(req.user_id, work_id, req.title)}


@app.delete("/api/works/{work_id}")
def api_delete_work(work_id: int, user_id: str = "default") -> dict:
    from app.agent.works import delete_work

    return {"deleted": delete_work(user_id, work_id)}
