from app.agent.graph import chat, delete_session


def test_multi_turn_memory():
    chat("A1 是什么颜色", session_id="s1")
    r = chat("我刚才问的是哪个色号", session_id="s1")
    assert "A1" in r["reply"]
    assert r["history_messages"] > 2


def test_sessions_isolated():
    chat("B2 是什么颜色", session_id="s2")
    r = chat("我刚才问的是哪个色号", session_id="s3")
    assert "B2" not in r["reply"]  # 不同会话不串话


def test_delete_session():
    chat("C3 是什么颜色", session_id="s4")
    assert delete_session("s4") is True
    r = chat("我刚才问的是哪个色号", session_id="s4")
    assert "C3" not in r["reply"]


def test_oneshot_no_memory():
    r = chat("A1 是什么颜色")
    assert r["session_id"] is None and r["status"] == "ok"
