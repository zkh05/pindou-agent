"""长期记忆：跨会话记住用户偏好，存 SQLite 重启不丢。

与短期记忆的区别：短期是会话历史（内存，2 小时过期）；
长期是用户明确表达的偏好（常用尺寸、喜欢的图案、豆子库存），
聊天时注入系统提示，让 Agent 回答带个人化。用户可查看和删除。
"""

import sqlite3
import time
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[2] / "memory.db"


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS memories ("
        "id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, content TEXT, "
        "created_at REAL)")
    return conn


def add_memory(user_id: str, content: str) -> int:
    with _conn() as conn:
        cur = conn.execute(
            "INSERT INTO memories (user_id, content, created_at) VALUES (?, ?, ?)",
            (user_id, content, time.time()))
        return cur.lastrowid


def list_memories(user_id: str) -> list[dict]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, content, created_at FROM memories WHERE user_id = ? "
            "ORDER BY created_at DESC", (user_id,)).fetchall()
    return [{"id": r[0], "content": r[1], "created_at": r[2]} for r in rows]


def delete_memory(user_id: str, memory_id: int) -> bool:
    with _conn() as conn:
        cur = conn.execute(
            "DELETE FROM memories WHERE user_id = ? AND id = ?",
            (user_id, memory_id))
        return cur.rowcount > 0


def memory_prompt(user_id: str) -> str:
    """拼进系统提示的长期记忆片段。"""
    items = list_memories(user_id)
    if not items:
        return ""
    lines = "；".join(i["content"] for i in items[:10])
    return f"关于这位用户的已知偏好：{lines}。回答时自然地用上，不要逐条复述。"
