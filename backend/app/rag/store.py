"""Qdrant 向量库：知识文档切块 → 向量化 → 入库 → 语义检索。

开发期用 Qdrant 本地模式（数据存本地目录，零部署）；
生产/演示用 Docker 部署的 Qdrant 服务，代码只差连接方式。
混合检索：向量排名与 BM25 排名用 RRF（倒数排名融合，k=60）合并，
兼顾意思相近与精确词命中，且不依赖两种分数的量纲对齐。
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


def search(query: str, top_k: int = 3, hybrid: bool = True,
           rerank: bool = True) -> list[dict]:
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
        # RRF 倒数排名融合：score = Σ 1/(k + rank)，k=60 为业界常用平滑常数。
        # 只用排名不用原始分，避免向量余弦分与 BM25 分量纲不同还要调权重。
        bm25 = _bm25_scores(query, [r["text"] for r in results])
        bm25_rank = {i: rank for rank, i in enumerate(
            sorted(range(len(results)), key=lambda i: bm25[i], reverse=True), start=1)}
        for vec_rank, r in enumerate(results, start=1):  # results 已按向量分排序
            r["score"] = round(1 / (60 + vec_rank) + 1 / (60 + bm25_rank[vec_rank - 1]), 6)
        results.sort(key=lambda r: r["score"], reverse=True)
    if rerank and results:
        from app.rag.reranker import get_reranker

        reranker = get_reranker()
        if reranker is not None:
            candidates = results[:10]
            scores = reranker.rerank(query, [c["text"] for c in candidates])
            for c, s in zip(candidates, scores):
                c["score"] = round(s, 4)
            candidates.sort(key=lambda r: r["score"], reverse=True)
            return candidates[:top_k]
    return results[:top_k]
