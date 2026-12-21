"""LangGraph Agent 图：模型节点 ⇄ 工具节点循环，直到模型给出最终回答。

这是整个 Agent 的骨架，后续加工具、加 RAG、加人工确认都在这张图上扩展。
"""

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from app.agent.llm import get_llm
from app.agent.tools import ALL_TOOLS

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


def chat(message: str) -> dict:
    """跑一轮对话，返回最终回答和本轮的工具调用轨迹（评测与调试都靠它）。"""
    global _graph
    if _graph is None:
        _graph = build_graph()
    result = _graph.invoke({"messages": [HumanMessage(content=message)]})
    tool_calls = []
    for msg in result["messages"]:
        if isinstance(msg, AIMessage):
            for call in msg.tool_calls or []:
                tool_calls.append({"name": call["name"], "args": call["args"]})
    return {"reply": str(result["messages"][-1].content), "tool_calls": tool_calls}
