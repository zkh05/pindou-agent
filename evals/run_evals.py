"""工具调用评测：跑 tool_cases.jsonl，统计选工具与参数的准确率。

用法（在 backend 目录、装好依赖后）：
    python ../evals/run_evals.py
mock 模式测的是链路正确性；接入真实模型后同一套用例测模型表现，
换模型时直接对比数字。目标规模约 50 条，随工具增加持续补充。
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.agent.graph import chat


def main() -> int:
    cases = [json.loads(line) for line in
             (Path(__file__).parent / "tool_cases.jsonl").read_text(encoding="utf-8").splitlines() if line.strip()]
    passed = 0
    for case in cases:
        result = chat(case["input"])
        calls = result["tool_calls"]
        if case["expected_tool"] is None:
            ok = not calls
        else:
            ok = bool(calls) and calls[0]["name"] == case["expected_tool"] and (
                case["expected_args"] is None or calls[0]["args"] == case["expected_args"])
        passed += ok
        print(f"{'PASS' if ok else 'FAIL'}  {case['input']}  -> {calls}")
    print(f"\n{passed}/{len(cases)} 通过，准确率 {passed / len(cases):.0%}")
    return 0 if passed == len(cases) else 1


if __name__ == "__main__":
    raise SystemExit(main())
