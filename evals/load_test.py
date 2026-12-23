"""简单压力测试：并发请求后端接口，统计耗时与成功率。
用法: python evals/load_test.py [并发数] [每人请求数]
"""
import sys, time, statistics
from concurrent.futures import ThreadPoolExecutor
import urllib.request, json

BASE = "http://127.0.0.1:8000"
PATHS = ["/health", "/api/patterns/recommend?limit=60", "/api/palette"]

def one(i):
    path = PATHS[i % len(PATHS)]
    t0 = time.time()
    try:
        with urllib.request.urlopen(BASE + path, timeout=30) as r:
            r.read()
            return (time.time() - t0) * 1000, r.status
    except Exception as e:
        return (time.time() - t0) * 1000, str(e)

if __name__ == "__main__":
    workers = int(sys.argv[1]) if len(sys.argv) > 1 else 20
    total = int(sys.argv[2]) if len(sys.argv) > 2 else 200
    t0 = time.time()
    with ThreadPoolExecutor(workers) as ex:
        results = list(ex.map(one, range(total)))
    elapsed = time.time() - t0
    times = sorted(r[0] for r in results)
    ok = sum(1 for r in results if r[1] == 200)
    print(f"总请求 {total}  并发 {workers}  成功 {ok}/{total}")
    print(f"总耗时 {elapsed:.1f}s  QPS {total/elapsed:.1f}")
    print(f"平均 {statistics.mean(times):.0f}ms  P50 {times[len(times)//2]:.0f}ms  P95 {times[int(len(times)*0.95)]:.0f}ms  最大 {times[-1]:.0f}ms")
