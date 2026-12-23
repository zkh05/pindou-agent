"""大模型接入层。

真实模式：OpenAI 兼容接口，GLM / DeepSeek / 通义只差 base_url 和 model 名，
换厂商不改业务代码。mock 模式：规则型假模型，不用 Key 也能跑通
「理解意图 → 调用工具 → 汇总回答」的完整链路，方便本地开发和评测。
"""

import re
import uuid

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from app.config import settings

_CODE_RE = re.compile(r"\b([A-HM]\d{1,2})\b", re.IGNORECASE)
_HEX_RE = re.compile(r"#[0-9A-Fa-f]{6}\b")


class MockChatModel(BaseChatModel):
    """离线演示用的规则模型：识别色号/HEX 并发出工具调用，其余直接回答。"""

    @property
    def _llm_type(self) -> str:
        return "mock"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kwargs) -> ChatResult:
        last = messages[-1]
        # 工具已返回结果：汇总成最终回答。
        if isinstance(last, ToolMessage):
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content=str(last.content)))])
        text = str(last.content)
        # 多轮演示：问"刚才"时从历史里找上次提到的色号（验证短期记忆）。
        if "刚才" in text or "上次" in text:
            for msg in reversed(messages[:-1]):
                m = _CODE_RE.search(str(msg.content))
                if m:
                    reply = f"你刚才问的是 {m.group(1).upper()}（mock 模式从会话历史中回忆）。"
                    return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])
        if any(k in text for k in ("多少钱", "成本", "预算")):
            nums = [int(n) for n in re.findall(r"\d+", text)]
            call = {"name": "estimate_pattern_cost",
                    "args": {"total_beads": nums[0] if nums else 1000,
                             "color_count": nums[1] if len(nums) > 1 else 10},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        # 知识/图纸/店铺意图（mock 规则，真实模型靠工具 docstring 判断）
        if any(k in text for k in ("熨", "烫", "保存", "品牌", "选购", "新手入门", "胶带")):
            call = {"name": "search_pindou_knowledge", "args": {"query": text},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        if any(k in text for k in ("图纸", "图案", "推荐")):
            call = {"name": "search_bead_patterns", "args": {"query": text},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        city_match = re.search(r"([\u4e00-\u9fff]{2,4}?)(?:有|哪里|附近).*?(?:拼豆店|手工店)", text)
        if city_match or "拼豆店" in text:
            city = city_match.group(1) if city_match else ""
            call = {"name": "find_nearby_pindou_shops", "args": {"city": city},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        hex_match = _HEX_RE.search(text)
        code_match = _CODE_RE.search(text)
        if hex_match:
            call = {"name": "find_nearest_bead_color", "args": {"hex_color": hex_match.group(0)},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        if code_match:
            call = {"name": "lookup_bead_color", "args": {"code": code_match.group(1).upper()},
                    "id": uuid.uuid4().hex, "type": "tool_call"}
            return ChatResult(generations=[ChatGeneration(message=AIMessage(content="", tool_calls=[call]))])
        reply = "我是拼豆助手（mock 模式）。你可以问我色号，比如「A1 是什么颜色」，或给我一个 HEX 颜色找最接近的豆子。"
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=reply))])


def get_llm() -> BaseChatModel:
    if settings.llm_mock or not settings.llm_api_key:
        return MockChatModel()
    from langchain_openai import ChatOpenAI

    return ChatOpenAI(
        model=settings.llm_model,
        api_key=settings.llm_api_key,
        base_url=settings.llm_base_url,
        temperature=0.2,
        max_retries=4,  # 免费档易限流（429），SDK 内部退避重试后再抛错
    )
