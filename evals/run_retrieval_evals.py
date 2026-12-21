"""检索评测：三种切块策略的 Recall@1/@3 与 MRR 对比。

运行（backend 目录）：python ../evals/run_retrieval_evals.py
环境变量 EMBEDDING_MODEL=bge-m3 用真模型，默认 hash 离线基线。
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.rag.store import ingest, search  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
cases = [json.loads(line) for line in
         (ROOT / "evals" / "retrieval_cases.jsonl").read_text(encoding="utf-8").splitlines()]

for strategy in ("fixed", "heading", "recursive"):
    chunks = ingest(ROOT / "knowledge", strategy)
    r1 = r3 = 0
    mrr = 0.0
    for case in cases:
        sources = [h["source"] for h in search(case["q"], top_k=3)]
        if sources and sources[0] == case["expect_source"]:
            r1 += 1
        if case["expect_source"] in sources:
            r3 += 1
            mrr += 1 / (sources.index(case["expect_source"]) + 1)
    print(f"{strategy}: chunks={chunks} Recall@1={r1}/{len(cases)} "
          f"Recall@3={r3}/{len(cases)} MRR={mrr / len(cases):.3f}")
