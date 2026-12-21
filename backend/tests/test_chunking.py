from pathlib import Path

from app.rag.chunking import chunk_by_heading, chunk_fixed, chunk_recursive

KNOWLEDGE = Path(__file__).resolve().parents[2] / "knowledge"


def test_heading_chunks_have_titles():
    text = (KNOWLEDGE / "03-熨烫技巧.md").read_text(encoding="utf-8")
    chunks = chunk_by_heading(text, source="03-熨烫技巧.md")
    assert len(chunks) >= 8
    assert all(c.title for c in chunks)
    assert any("温度" in c.title for c in chunks)


def test_fixed_and_recursive_cover_text():
    text = "拼豆很好玩。" * 200
    assert len(chunk_fixed(text, "x", size=300, overlap=50)) > 3
    chunks = chunk_recursive(text, "x", size=300, overlap=50)
    assert chunks and all(len(c.text) <= 400 for c in chunks)


def test_all_knowledge_docs_chunkable():
    total = 0
    for doc in sorted(KNOWLEDGE.glob("*.md")):
        total += len(chunk_by_heading(doc.read_text(encoding="utf-8"), doc.name))
    assert total >= 20
