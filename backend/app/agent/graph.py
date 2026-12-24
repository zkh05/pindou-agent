"""LangGraph Agent 图：模型节点 ⇄ 工具节点循环，直到模型给出最终回答。

这是整个 Agent 的骨架，后续加工具、加 RAG、加人工确认都在这张图上扩展。
每次请求有完整生命周期：生成编号 → 执行（带步数上限）→ 成功/失败分类收尾，
响应带回耗时与工具轨迹，日志只记编号/耗时/工具名，不记用户输入与密钥。
"""

import logging
import time
import uuid

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.checkpoint.memory import MemorySaver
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
    "回答简洁，色值注明是屏幕参考色。店铺列表最多列 5 家，名称加地址即可，不要逐条复述工具返回的全部内容。"
    "如果问题超出拼豆范围或信息不足以调用工具，不要编造答案，"
    "简短说明并引导用户补充信息（例如城市、色号、想拼的图案），或列出你能帮忙的事项。"
)


def build_graph():
    llm = get_llm().bind_tools(ALL_TOOLS)

    def agent_node(state: MessagesState) -> dict:
        # 历史裁剪：只带最近 N 条给模型，控制 token 成本与上下文长度。
        history = state["messages"][-settings.session_history_limit:]
        # 裁剪可能切断 tool_calls 与 tool 结果的配对，模型接口会 400；
        # 从头部丢掉孤儿 tool 消息和未配对的 tool_calls 消息。
        while history and getattr(history[0], "type", "") == "tool":
            history = history[1:]
        if history and getattr(history[0], "tool_calls", None):
            history = history[1:]
            while history and getattr(history[0], "type", "") == "tool":
                history = history[1:]
        from app.agent.memory import memory_prompt

        prompt = SYSTEM_PROMPT + memory_prompt("default")
        messages = [SystemMessage(content=prompt), *history]
        return {"messages": [llm.invoke(messages)]}

    graph = StateGraph(MessagesState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", ToolNode(ALL_TOOLS))
    graph.add_edge(START, "agent")
    # 模型发出了工具调用就去执行工具，否则结束。
    graph.add_conditional_edges("agent", tools_condition, {"tools": "tools", END: END})
    graph.add_edge("tools", "agent")
    # checkpointer = 短期记忆存储：按 thread_id（即 session_id）保存多轮状态。
    return graph.compile(checkpointer=MemorySaver())


_graph = None
_sessions: dict[str, float] = {}  # session_id -> 最近活跃时间（TTL 清理用）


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


def _get_graph():
    global _graph
    if _graph is None:
        _graph = build_graph()
    return _graph


def _cleanup_expired(now: float) -> None:
    expired = [s for s, ts in _sessions.items()
               if now - ts > settings.session_ttl_seconds]
    for s in expired:
        delete_session(s)


def delete_session(session_id: str) -> bool:
    """删除会话的短期记忆。返回该会话此前是否存在。"""
    existed = _sessions.pop(session_id, None) is not None
    _get_graph().checkpointer.delete_thread(session_id)
    return existed


def chat(message: str, session_id: str | None = None) -> dict:
    """跑一轮对话。传 session_id 则多轮共享上下文（短期记忆）；
    不传则单轮无记忆。不同 session_id 互不串话。"""
    graph = _get_graph()
    request_id = uuid.uuid4().hex[:12]
    started = time.perf_counter()
    _cleanup_expired(started)
    thread_id = session_id or f"oneshot-{request_id}"
    if session_id:
        _sessions[session_id] = started
    config = {"recursion_limit": settings.agent_recursion_limit,
              "configurable": {"thread_id": thread_id}}
    prior = graph.get_state(config).values.get("messages", []) if session_id else []
    try:
        result = graph.invoke({"messages": [HumanMessage(content=message)]},
                              config=config)
    except Exception as exc:  # 生命周期收尾：分类错误，不把堆栈抛给用户
        duration_ms = round((time.perf_counter() - started) * 1000)
        error_type, reply, retryable = _classify_error(exc)
        logger.exception("request=%s status=error type=%s duration_ms=%s",
                         request_id, error_type, duration_ms)
        return {"reply": reply, "tool_calls": [], "request_id": request_id,
                "duration_ms": duration_ms, "status": "error",
                "error_type": error_type, "retryable": retryable}
    tool_calls = []
    for msg in result["messages"][len(prior):]:  # 只报本轮新发生的工具调用
        if isinstance(msg, AIMessage):
            for call in msg.tool_calls or []:
                tool_calls.append({"name": call["name"], "args": call["args"]})
    duration_ms = round((time.perf_counter() - started) * 1000)
    logger.info("request=%s status=ok duration_ms=%s tools=%s",
                request_id, duration_ms, [c["name"] for c in tool_calls])
    if not session_id:  # 单轮请求不留记忆
        graph.checkpointer.delete_thread(thread_id)
    return {"reply": str(result["messages"][-1].content), "tool_calls": tool_calls,
            "request_id": request_id, "duration_ms": duration_ms, "status": "ok",
            "session_id": session_id, "history_messages": len(result["messages"])}


def chat_stream(message: str, session_id: str | None = None):
    """流式版 chat：逐 token 产出 {type: token/tool/done/error} 事件。"""
    graph = _get_graph()
    thread_id = session_id or f"oneshot-{uuid.uuid4().hex[:12]}"
    if session_id:
        _sessions[session_id] = time.perf_counter()
    config = {"recursion_limit": settings.agent_recursion_limit,
              "configurable": {"thread_id": thread_id}}
    try:
        for chunk, _meta in graph.stream(
                {"messages": [HumanMessage(content=message)]},
                config=config, stream_mode="messages"):
            for call in getattr(chunk, "tool_calls", None) or []:
                if call.get("name"):
                    yield {"type": "tool", "name": call["name"]}
            text = chunk.content if isinstance(chunk.content, str) else ""
            if text and getattr(chunk, "type", "") == "ai":
                yield {"type": "token", "text": text}
        yield {"type": "done"}
    except Exception as exc:
        _type, reply, _retry = _classify_error(exc)
        logger.exception("stream error type=%s", _type)
        yield {"type": "error", "reply": reply}
    finally:
        if not session_id:
            graph.checkpointer.delete_thread(thread_id)
