"""多模型对比：同一套工具评测用例，跑不同模型比准确率与耗时。

用法（backend 目录）：
    python ../evals/compare_models.py
通过环境变量切换模型（OpenAI 兼容接口）：
    LLM_BASE_URL / LLM_MODEL / LLM_API_KEY
结果追加写入 evals/results.md，面试时直接引用。
"""

import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
os.chdir(Path(__file__).resolve().parent.parent / "backend")

from app.agent.graph import chat
from app.config import settings


def main() -> int:
    cases = [json.loads(line) for line in
             (Path(__file__).parent / "tool_cases.jsonl")
             .read_text(encoding="utf-8").splitlines() if line.strip()]
    passed, total_ms = 0, 0
    fails = []
    for case in cases:
        started = time.perf_counter()
        result = chat(case["input"])
        total_ms += (time.perf_counter() - started) * 1000
        calls = result["tool_calls"]
        if case["expected_tool"] is None:
            ok = not calls
        else:
            ok = bool(calls) and calls[0]["name"] == case["expected_tool"] and (
                case["expected_args"] is None or calls[0]["args"] == case["expected_args"])
        passed += ok
        if not ok:
            fails.append(f"- FAIL {case['input']} 期望 {case['expected_tool']} 实际 {calls}")
        print(f"{'PASS' if ok else 'FAIL'}  {case['input']}  -> {calls}")
    avg_ms = round(total_ms / len(cases))
    label = "mock（规则模型）" if settings.llm_mock or not settings.llm_api_key else settings.llm_model
    line = (f"| {label} | {passed}/{len(cases)} "
            f"({passed / len(cases):.0%}) | {avg_ms} ms |")
    print("\n" + line)
    results = Path(__file__).parent / "results.md"
    if not results.exists():
        results.write_text("# 多模型对比结果\n\n| 模型 | 工具评测准确率 | 平均耗时 |\n|---|---|---|\n",
                           encoding="utf-8")
    with results.open("a", encoding="utf-8") as f:
        f.write(line + "\n")
        if fails:
            f.write("\n失败明细（" + label + "）：\n" + "\n".join(fails) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
