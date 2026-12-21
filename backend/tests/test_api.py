from fastapi.testclient import TestClient

from app.main import app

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
