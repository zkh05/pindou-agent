"""FastAPI 入口：健康检查、Agent 对话、色号直查。

运行：uvicorn app.main:app --reload --port 8000
"""

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.agent.graph import chat
from app.config import settings
from app.tools.colors import lookup_color, nearest_colors

app = FastAPI(title="pindou-agent", description="拼豆智能助手 Agent 后端")


class ChatRequest(BaseModel):
    message: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "llm_mock": settings.llm_mock or not settings.llm_api_key,
            "llm_model": settings.llm_model}


@app.post("/api/chat")
def api_chat(req: ChatRequest) -> dict:
    return chat(req.message)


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
