"""mock 模式下验证 Agent 工具调用链路：选对工具、传对参数、汇总回答。"""

from app.agent.graph import chat


def test_chat_lookup_color_calls_tool():
    result = chat("A1 是什么颜色？")
    assert result["tool_calls"] == [{"name": "lookup_bead_color", "args": {"code": "A1"}}]
    assert "A1" in result["reply"]


def test_chat_hex_calls_nearest_tool():
    result = chat("#FF0000 用什么豆子？")
    assert result["tool_calls"][0]["name"] == "find_nearest_bead_color"
    assert "最接近" in result["reply"]


def test_chat_small_talk_no_tool():
    result = chat("你好")
    assert result["tool_calls"] == []


def test_chat_returns_lifecycle_fields():
    result = chat("A1 是什么颜色？")
    assert result["status"] == "ok"
    assert result["request_id"]
    assert isinstance(result["duration_ms"], int)
