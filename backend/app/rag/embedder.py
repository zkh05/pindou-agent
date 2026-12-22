"""Embedding 抽象层：文本 → 向量。

- bge-m3（本地，1024 维）：正式方案，中文语义检索效果好，需下载模型。
- hash（离线假向量）：字符 n-gram 哈希，零依赖跑通入库/检索链路和测试，
  效果只够演示，验证链路正确性后换 bge-m3。
切换 embedding 模型必须重建整个向量库（维度与语义空间都变了）。
"""

import hashlib
import itertools
import math
import re

from app.config import settings


class HashEmbedder:
    dim = 384

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors = []
        for text in texts:
            vec = [0.0] * self.dim
            grams = re.findall(r"[\u4e00-\u9fff]|[a-z0-9]+", text.lower())
            tokens = grams + [a + b for a, b in itertools.pairwise(grams)]
            for tok in tokens:
                h = int(hashlib.md5(tok.encode()).hexdigest(), 16)
                vec[h % self.dim] += 1.0 if h % 2 else -1.0
            norm = math.sqrt(sum(v * v for v in vec)) or 1.0
            vectors.append([v / norm for v in vec])
        return vectors


class BgeM3Embedder:
    dim = 1024

    def __init__(self) -> None:
        from sentence_transformers import SentenceTransformer

        self._model = SentenceTransformer("BAAI/bge-m3")

    def embed(self, texts: list[str]) -> list[list[float]]:
        return self._model.encode(texts, normalize_embeddings=True).tolist()


_embedder = None


def get_embedder():
    global _embedder
    if _embedder is None:
        _embedder = BgeM3Embedder() if settings.embedding_model == "bge-m3" else HashEmbedder()
    return _embedder
