import app.rag.patterns as patterns
import app.rag.store as store
from app.config import settings


def test_catalog_and_recommend():
    catalog = patterns.load_catalog()
    assert len(catalog) >= 20
    easy = patterns.recommend(difficulty="简单")
    assert easy and all(p["difficulty"] == "简单" for p in easy)
    animals = patterns.recommend(category="动物")
    assert animals and all(p["category"] == "动物" for p in animals)


def test_search_patterns(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "qdrant_path", str(tmp_path / "qdrant"))
    monkeypatch.setattr(store, "_client", None)
    assert patterns.ingest_patterns() >= 20
    hits = patterns.search_patterns("可爱的小猫", top_k=3)
    assert hits and any("猫" in h["name"] for h in hits)
    monkeypatch.setattr(store, "_client", None)
