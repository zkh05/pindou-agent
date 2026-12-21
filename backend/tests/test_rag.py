from pathlib import Path

import app.rag.store as store
from app.config import settings

KNOWLEDGE = Path(__file__).resolve().parents[2] / "knowledge"


def test_ingest_and_search(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "qdrant_path", str(tmp_path / "qdrant"))
    monkeypatch.setattr(store, "_client", None)
    count = store.ingest(KNOWLEDGE, strategy="recursive")
    assert count > 10
    hits = store.search("熨斗温度怎么调", top_k=3)
    assert hits and any("熨" in h["text"] for h in hits)
    monkeypatch.setattr(store, "_client", None)
