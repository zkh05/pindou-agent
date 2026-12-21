# pindou-agent

拼豆智能助手 Agent：用自然语言生成拼豆图纸、检索拼豆知识与图纸、查找附近的拼豆店。

本项目是作者从零转向 AI 应用开发的作品集项目，完整记录一个 Agent 系统从需求澄清、架构决策到评测上线的全过程。

## 能力规划

- **工具调用**：图片转图纸、色号查询、用量统计与采购清单、成本估算
- **RAG 向量检索**：拼豆知识问答、图纸语义检索，混合检索 + 重排，Qdrant 向量数据库，本地 bge-m3 embedding
- **MCP**：自研 MCP Server 暴露拼豆工具；接入高德地图官方 MCP Server 查附近拼豆店
- **评测**：工具调用准确率、检索 Recall@K、多模型对比

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | 微信原生小程序 |
| 后端 | Python + FastAPI + LangGraph |
| 向量数据库 | Qdrant（Docker） |
| 大模型 | 国内可直连、支持工具调用的 API，OpenAI 兼容抽象层 |
| Embedding | 本地 bge-m3（1024 维） |

## 文档

- [术语表](GLOSSARY.md)
- [路线图](docs/roadmap.md)
- [架构决策记录](docs/adr/0001-agent-first-architecture.md)
- [AI 协作约定](AGENTS.md)

## 状态

🚧 开发中。当前阶段：需求澄清与架构设计完成，正在搭建后端骨架。
