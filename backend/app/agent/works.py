"""作品与收藏：用户生成的图纸和收藏的模板，存 SQLite。"""

import json
import sqlite3
import time
from pathlib import Path

DB_PATH = Path(__file__).resolve().parents[2] / "memory.db"


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS works ("
        "id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, kind TEXT, "
        "title TEXT, payload TEXT, created_at REAL)")
    return conn


def add_work(user_id: str, kind: str, title: str, payload: dict) -> int:
    with _conn() as conn:
        cur = conn.execute(
            "INSERT INTO works (user_id, kind, title, payload, created_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (user_id, kind, title, json.dumps(payload, ensure_ascii=False),
             time.time()))
        return cur.lastrowid


def list_works(user_id: str, kind: str) -> list[dict]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT id, title, payload, created_at FROM works "
            "WHERE user_id = ? AND kind = ? ORDER BY created_at DESC",
            (user_id, kind)).fetchall()
    return [{"id": r[0], "title": r[1], "payload": json.loads(r[2]),
             "created_at": r[3]} for r in rows]


def stats(user_id: str) -> dict:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT kind, COUNT(*) FROM works WHERE user_id = ? GROUP BY kind",
            (user_id,)).fetchall()
    counts = dict(rows)
    return {"works": counts.get("work", 0), "favorites": counts.get("favorite", 0)}


def get_work(user_id: str, work_id: int) -> dict | None:
    with _conn() as conn:
        row = conn.execute(
            "SELECT id, title, payload, created_at FROM works "
            "WHERE user_id = ? AND id = ?", (user_id, work_id)).fetchone()
    if not row:
        return None
    return {"id": row[0], "title": row[1], "payload": json.loads(row[2]),
            "created_at": row[3]}


def rename_work(user_id: str, work_id: int, title: str) -> bool:
    with _conn() as conn:
        cur = conn.execute(
            "UPDATE works SET title = ? WHERE user_id = ? AND id = ?",
            (title, user_id, work_id))
        return cur.rowcount > 0


def delete_work(user_id: str, work_id: int) -> bool:
    with _conn() as conn:
        cur = conn.execute(
            "DELETE FROM works WHERE user_id = ? AND id = ?", (user_id, work_id))
        return cur.rowcount > 0
