"""重排（rerank）：召回之后用交叉编码器逐条精细打分。

召回（向量+BM25）快但粗：向量是问题和文档各算各的再比距离。
重排把问题和文档拼在一起送进模型判断相关性，准但慢，
所以只对召回的前十几条做。这就是经典的"两阶段检索"。
"""

from app.config import settings

_reranker = None


class BgeReranker:
    def __init__(self) -> None:
        from sentence_transformers import CrossEncoder

        self._model = CrossEncoder("BAAI/bge-reranker-base")

    def rerank(self, query: str, docs: list[str]) -> list[float]:
        return [float(s) for s in self._model.predict([(query, d) for d in docs])]


def get_reranker():
    global _reranker
    if settings.rerank_model != "bge":
        return None
    if _reranker is None:
        _reranker = BgeReranker()
    return _reranker
