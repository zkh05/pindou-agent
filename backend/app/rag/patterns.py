"""图纸库语义检索与推荐：图纸元数据向量化存 Qdrant 独立集合。

与知识库共用 embedding 与 Qdrant 基础设施，但集合分开：
知识库回答问题，图纸库帮用户找想拼的图案。
种子数据为自编目录（patterns/catalog.json），不抓取网络图纸（版权）。
"""

import json
from pathlib import Path

from app.rag.embedder import embed_query, get_embedder
from app.rag.store import _bm25_scores, _get_client

COLLECTION = "pindou_patterns"
CATALOG = Path(__file__).resolve().parents[3] / "patterns" / "catalog.json"


LOCAL_CATALOG = CATALOG.parent / "local_catalog.json"


_CATALOG_CACHE: list[dict] | None = None


def load_catalog() -> list[dict]:
    global _CATALOG_CACHE
    if _CATALOG_CACHE is not None:
        return _CATALOG_CACHE
    items = json.loads(CATALOG.read_text(encoding="utf-8"))
    # 本地自用图纸（不进仓库）：存在则合并展示
    if LOCAL_CATALOG.exists():
        items += json.loads(LOCAL_CATALOG.read_text(encoding="utf-8"))
    _CATALOG_CACHE = items
    return items


def ingest_patterns() -> int:
    from qdrant_client.models import Distance, PointStruct, VectorParams

    catalog = load_catalog()
    embedder = get_embedder()
    texts = [f"{p['name']} {p['category']} {' '.join(p['tags'])} {p['description']}"
             for p in catalog]
    vectors = embedder.embed(texts)
    client = _get_client()
    if client.collection_exists(COLLECTION):
        client.delete_collection(COLLECTION)
    client.create_collection(
        COLLECTION,
        vectors_config=VectorParams(size=embedder.dim, distance=Distance.COSINE))
    client.upsert(COLLECTION, points=[
        PointStruct(id=i, vector=v, payload={**p, "text": t})
        for i, (p, v, t) in enumerate(zip(catalog, vectors, texts))])
    return len(catalog)


def search_patterns(query: str, top_k: int = 5, category: str | None = None,
                    difficulty: str | None = None) -> list[dict]:
    """语义搜索图纸：向量召回 + BM25，RRF 融合，可按分类/难度过滤。"""
    client = _get_client()
    if not client.collection_exists(COLLECTION):
        return []
    vector = embed_query(query)
    hits = client.query_points(COLLECTION, query=vector, limit=50).points
    results = []
    for h in hits:
        p = {k: v for k, v in h.payload.items() if k != "text"}
        if category and p["category"] != category:
            continue
        if difficulty and p["difficulty"] != difficulty:
            continue
        results.append({**p, "score": h.score, "_text": h.payload["text"]})
    if results:
        bm25 = _bm25_scores(query, [r["_text"] for r in results])
        bm25_rank = {i: rank for rank, i in enumerate(
            sorted(range(len(results)), key=lambda i: bm25[i], reverse=True), start=1)}
        for vec_rank, r in enumerate(results, start=1):
            r["score"] = round(1 / (60 + vec_rank) + 1 / (60 + bm25_rank[vec_rank - 1]), 6)
            del r["_text"]
        results.sort(key=lambda r: r["score"], reverse=True)
    return results[:top_k]


def recommend(category: str | None = None, difficulty: str | None = None,
              limit: int = 8) -> list[dict]:
    """推荐页：无搜索词时按分类/难度浏览（新手默认推荐简单款）。"""
    items = load_catalog()
    if category:
        items = [p for p in items if p["category"] == category]
    if difficulty:
        items = [p for p in items if p["difficulty"] == difficulty]
    order = {"简单": 0, "中等": 1, "困难": 2}
    return sorted(items, key=lambda p: order[p["difficulty"]])[:limit]
