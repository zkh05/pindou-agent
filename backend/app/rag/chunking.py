"""文档切块：RAG 的第一道工序，也是检索质量的地基。

三种策略可对比评测：
- fixed：固定字数硬切（基线，简单但会切断句子）
- heading：按 Markdown 标题切，保留语义完整（知识文档推荐）
- recursive：先按段落、再按句子递归切，带重叠窗口（通用文档推荐）

每个 chunk 带 metadata（来源文档、标题路径），回答时可溯源。
"""

from dataclasses import dataclass, field


@dataclass
class Chunk:
    text: str
    source: str
    title: str = ""
    metadata: dict = field(default_factory=dict)


def chunk_fixed(text: str, source: str, size: int = 300, overlap: int = 50) -> list[Chunk]:
    chunks, start = [], 0
    while start < len(text):
        piece = text[start:start + size].strip()
        if piece:
            chunks.append(Chunk(text=piece, source=source))
        start += size - overlap
    return chunks


def chunk_by_heading(text: str, source: str) -> list[Chunk]:
    """按 ## 标题切分；标题拼进正文，让向量包含主题信息。"""
    chunks, title, buf = [], "", []
    doc_title = ""
    for line in text.splitlines():
        if line.startswith("# "):
            doc_title = line[2:].strip()
        elif line.startswith("## "):
            if buf:
                chunks.append(Chunk(text="\n".join(buf).strip(), source=source, title=title))
            title, buf = line[3:].strip(), [f"{doc_title} - {line[3:].strip()}"]
        elif line.strip():
            buf.append(line.strip())
    if buf:
        chunks.append(Chunk(text="\n".join(buf).strip(), source=source, title=title))
    return [c for c in chunks if len(c.text) > 20]


def chunk_recursive(text: str, source: str, size: int = 500, overlap: int = 80) -> list[Chunk]:
    """段落优先、句子兜底的递归切分，相邻块重叠防断句。

    size 以字符计：中文约 1 字≈1~1.5 token，500 字≈500 token 量级，
    是检索精度与上下文完整性的常见平衡点，具体值靠评测调。
    """
    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    pieces: list[str] = []
    for para in paragraphs:
        if len(para) <= size:
            pieces.append(para)
        else:
            sentences, cur = [], ""
            for ch in para:
                cur += ch
                if ch in "。！？；" and len(cur) >= size // 2:
                    sentences.append(cur)
                    cur = ""
            if cur:
                sentences.append(cur)
            pieces.extend(sentences)
    chunks, cur = [], ""
    for piece in pieces:
        if len(cur) + len(piece) <= size:
            cur = f"{cur}\n{piece}" if cur else piece
        else:
            chunks.append(Chunk(text=cur, source=source))
            cur = cur[-overlap:] + "\n" + piece if overlap else piece
    if cur.strip():
        chunks.append(Chunk(text=cur.strip(), source=source))
    return chunks


STRATEGIES = {"fixed": chunk_fixed, "heading": chunk_by_heading,
              "recursive": chunk_recursive}
