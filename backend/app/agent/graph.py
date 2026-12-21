"""LangGraph Agent 图：模型节点 ⇄ 工具节点循环，直到模型给出最终回答。

这是整个 Agent 的骨架，后续加工具、加 RAG、加人工确认都在这张图上扩展。
每次请求有完整生命周期：生成编号 → 执行（带步数上限）→ 成功/失败分类收尾，
响应带回耗时与工具轨迹，日志只记编号/耗时/工具名，不记用户输入与密钥。
"""

import logging
import time
import uuid

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.errors import GraphRecursionError
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from app.agent.llm import get_llm
from app.agent.tools import ALL_TOOLS
from app.config import settings

logger = logging.getLogger("pindou.agent")

SYSTEM_PROMPT = (
    "你是拼豆智能助手，帮用户查色号、生成图纸、找拼豆店。"
    "涉及具体色号和颜色数据时必须调用工具，不要凭记忆编造。"
    "回答简洁，色值注明是屏幕参考色。"
)


def build_graph():
    llm = get_llm().bind_tools(ALL_TOOLS)

    def agent_node(state: MessagesState) -> dict:
        messages = [SystemMessage(content=SYSTEM_PROMPT), *state["messages"]]
        return {"messages": [llm.invoke(messages)]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", ToolNode(ALL_TOOLS))
    graph.add_edge(START, "agent")
    # 模型发出了工具调用就去执行工具，否则结束。
    graph.add_conditional_edges("agent", tools_condition, {"tools": "tools", END: END})
    graph.add_edge("tools", "agent")
    return graph.compile()


_graph = None


def _classify_error(exc: Exception) -> tuple[str, str, bool]:
    """把异常分类为 (error_type, 给用户的提示, 是否可重试)。"""
    if isinstance(exc, GraphRecursionError):
        return "step_limit", "这次思考步数超限了，换个更具体的问法试试。", False
    text = f"{type(exc).__name__} {exc}".lower()
    if "429" in text or "rate" in text and "limit" in text:
        return "rate_limited", "模型服务限流了，等一会儿再试。", True
    if "timeout" in text or "timed out" in text:
        return "timeout", "模型响应超时，请重试。", True
    return "internal", "服务内部错误，请稍后重试。", True


def chat(message: str) -> dict:
    """跑一轮对话，返回回答、工具轨迹与请求生命周期信息。"""
    global _graph
    if _graph is None:
        _graph = build_graph()
    request_id = uuid.uuid4().hex[:12]
    started = time.perf_counter()
    try:
        result = _graph.invoke(
            {"messages": [HumanMessage(content=message)]},
            config={"recursion_limit": settings.agent_recursion_limit},
        )
    except Exception as exc:  # 生命周期收尾：分类错误，不把堆栈抛给用户
        duration_ms = round((time.perf_counter() - started) * 1000)
        error_type, reply, retryable = _classify_error(exc)
        logger.warning("request=%s status=error type=%s duration_ms=%s",
                       request_id, error_type, duration_ms)
        return {"reply": reply, "tool_calls": [], "request_id": request_id,
                "duration_ms": duration_ms, "status": "error",
                "error_type": error_type, "retryable": retryable}
    tool_calls = []
    for msg in result["messages"]:
        if isinstance(msg, AIMessage):
            for call in msg.tool_calls or []:
                tool_calls.append({"name": call["name"], "args": call["args"]})
    duration_ms = round((time.perf_counter() - started) * 1000)
    logger.info("request=%s status=ok duration_ms=%s tools=%s",
                request_id, duration_ms, [c["name"] for c in tool_calls])
    return {"reply": str(result["messages"][-1].content), "tool_calls": tool_calls,
            "request_id": request_id, "duration_ms": duration_ms, "status": "ok"}
