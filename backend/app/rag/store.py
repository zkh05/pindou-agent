"""Qdrant 向量库：知识文档切块 → 向量化 → 入库 → 语义检索。

开发期用 Qdrant 本地模式（数据存本地目录，零部署）；
生产/演示用 Docker 部署的 Qdrant 服务，代码只差连接方式。
混合检索：向量语义分 + BM25 关键词分融合，兼顾意思相近与精确词命中。
"""

import math
import re
from collections import Counter
from pathlib import Path

from app.config import settings
from app.rag.chunking import STRATEGIES, Chunk
from app.rag.embedder import get_embedder

COLLECTION = "pindou_knowledge"
_client = None


def _get_client():
    global _client
    if _client is None:
        from qdrant_client import QdrantClient

        if settings.qdrant_url:
            _client = QdrantClient(url=settings.qdrant_url)
        else:
            _client = QdrantClient(path=settings.qdrant_path)
    return _client


def ingest(knowledge_dir: str | Path, strategy: str = "recursive") -> int:
    """把 knowledge/ 下全部文档切块入库，返回 chunk 数。重复入库会重建集合。"""
    from qdrant_client.models import Distance, PointStruct, VectorParams

    embedder = get_embedder()
    chunk_fn = STRATEGIES[strategy]
    chunks: list[Chunk] = []
    for doc in sorted(Path(knowledge_dir).glob("*.md")):
        chunks.extend(chunk_fn(doc.read_text(encoding="utf-8"), doc.name))
    vectors = embedder.embed([c.text for c in chunks])
    client = _get_client()
    if client.collection_exists(COLLECTION):
        client.delete_collection(COLLECTION)
    client.create_collection(
        COLLECTION,
        vectors_config=VectorParams(size=embedder.dim, distance=Distance.COSINE),
    )
    client.upsert(COLLECTION, points=[
        PointStruct(id=i, vector=v, payload={"text": c.text, "source": c.source,
                                              "title": c.title})
        for i, (c, v) in enumerate(zip(chunks, vectors))
    ])
    return len(chunks)


def _tokens(text: str) -> list[str]:
    return re.findall(r"[\u4e00-\u9fff]|[a-z0-9]+", text.lower())


def _bm25_scores(query: str, docs: list[str]) -> list[float]:
    """极简 BM25：关键词精确命中的加分项，与向量分融合做混合检索。"""
    q_tokens = _tokens(query)
    doc_tokens = [_tokens(d) for d in docs]
    avg_len = sum(len(d) for d in doc_tokens) / max(len(doc_tokens), 1)
    df = Counter(t for d in doc_tokens for t in set(d))
    scores = []
    for tokens in doc_tokens:
        tf, score = Counter(tokens), 0.0
        for tok in q_tokens:
            if tok not in tf:
                continue
            idf = math.log(1 + (len(docs) - df[tok] + 0.5) / (df[tok] + 0.5))
            denom = tf[tok] + 1.5 * (0.25 + 0.75 * len(tokens) / avg_len)
            score += idf * tf[tok] * 2.5 / denom
        scores.append(score)
    return scores


def search(query: str, top_k: int = 3, hybrid: bool = True) -> list[dict]:
    """语义检索：向量召回候选，混合模式再融合 BM25 分重排。"""
    client = _get_client()
    if not client.collection_exists(COLLECTION):
        return []
    vector = get_embedder().embed([query])[0]
    hits = client.query_points(COLLECTION, query=vector,
                               limit=max(top_k * 4, 10)).points
    results = [{"text": h.payload["text"], "source": h.payload["source"],
                "title": h.payload.get("title", ""), "score": round(h.score, 4)}
               for h in hits]
    if hybrid and results:
        bm25 = _bm25_scores(query, [r["text"] for r in results])
        peak = max(bm25) or 1.0
        for r, b in zip(results, bm25):
            r["score"] = round(0.7 * r["score"] + 0.3 * (b / peak), 4)
        results.sort(key=lambda r: r["score"], reverse=True)
    return results[:top_k]
