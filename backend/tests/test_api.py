from app.main import app
from fastapi.testclient import TestClient

client = TestClient(app)


def test_health():
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_chat_endpoint():
    resp = client.post("/api/chat", json={"message": "H7 是什么颜色"})
    assert resp.status_code == 200
    assert resp.json()["tool_calls"][0]["name"] == "lookup_bead_color"


def test_color_not_found():
    assert client.get("/api/colors/Z99").status_code == 404


def test_palette_sets():
    resp = client.get("/api/palette")
    assert resp.status_code == 200
    sets = resp.json()["sets"]
    assert sets[0]["count"] == 221
    assert all(len(s["colors"]) == s["count"] for s in sets)


def test_pattern_preview_fallback_has_codes():
    from app.tools.colors import load_palette

    resp = client.get("/api/patterns/not-a-seed/preview")
    assert resp.status_code == 200
    data = resp.json()
    assert data["codes"] and len(data["codes"]) == len(data["grid"])
    assert any(code for row in data["codes"] for code in row)
    palette = load_palette()
    for r, row in enumerate(data["codes"]):
        for c, code in enumerate(row):
            if code:
                assert data["grid"][r][c] == palette[code]["hex"]


def test_pattern_preview_png_non_empty():
    resp = client.get("/api/patterns/not-a-seed/preview.png")
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "image/png"
    assert len(resp.content) > 200


def test_profile_stats_pattern_count_matches_catalog():
    from app.rag.patterns import load_catalog

    resp = client.get("/api/profile/stats")
    assert resp.status_code == 200
    assert resp.json()["patterns"] == len(load_catalog())
