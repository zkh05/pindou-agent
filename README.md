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

## 本地运行（后端）

```bash
cd backend
python -m venv .venv
.venv/bin/pip install -e . pytest httpx
.venv/bin/pip install -e ".[embedding]"  # 可选：本地 bge-m3 / reranker（约 2GB 模型）
.venv/bin/python -m pytest -q          # 单元测试
.venv/bin/python ../evals/run_evals.py # 工具调用评测
.venv/bin/uvicorn app.main:app --reload --port 8000
```

默认 mock 模式不用 API Key 即可跑通工具调用链路；接入真实模型时复制
`backend/.env.example` 为 `backend/.env`，填入 Key 并把 `LLM_MOCK` 改为 `false`。
启用本地 bge-m3 时在 `.env` 加 `EMBEDDING_MODEL=bge-m3`，国内下载模型先设
`HF_ENDPOINT=https://hf-mirror.com`；换 embedding 模型后必须重新 ingest 重建向量库。

## 状态

✅ 阶段一（工具调用）、阶段二（RAG 与语义检索）、阶段三（MCP 双向接入）已完成，阶段四评测与演示进行中。

已实现：

- **Agent 对话**：FastAPI + LangGraph，OpenAI 兼容抽象层（正式演示用 deepseek-flash，
  开发期可用智谱 GLM 免费档），6 个工具：色号查询、最近色匹配、知识库检索、
  图纸语义搜索、附近拼豆店查询（高德 MCP）、成本估算；另有图片转图纸接口
  （29×29 / 52×52 / 104×104、色号集档位、MARD 221 匹配、镜像 / 背景 / 只拼主体、
  用量与采购清单）。
- **短期记忆**：可选 `session_id` 多轮上下文（LangGraph checkpointer），
  历史裁剪、闲置过期、会话删除与隔离。
- **请求生命周期**：`request_id`、耗时、工具轨迹、循环步数上限、错误分类
  （限流 / 超时 / 步数超限 / 内部错误）与 429 退避重试。
- **RAG 知识库**：7 篇自写拼豆知识文档，三种切块策略可切换（默认 heading），
  本地 bge-m3（1024 维）向量化，Qdrant 存储，向量 + BM25 混合检索、RRF(k=60) 融合，
  可选 bge-reranker 重排（默认关闭，见下方评测结论）。
- **图纸库**：355 张图纸，全部来自 Kenney 的 CC0 素材包像素化（国旗 228、车辆 50、
  表情 29、图标 20、动物 10、人物 8、食物 4、植物 3、节日 3），无抓取、无 IP 图纸；
  支持语义搜索 + 分类/难度过滤 + 推荐，预览效果图与带色号图纸由后端渲染为图片。
- **小程序**：首页 / 作品 / 图纸 / 我的四 tab，AI 助手与附近拼豆店为普通页面；
  含照片转图纸、画板编辑、识别色号、作品与收藏管理。
- **工程化**：ruff + pre-commit 提交前检查，GitHub Actions 按路径分层触发
  （只改小程序/README 不跑后端 CI），Docker Compose 起后端（Qdrant 本地模式）。

## 架构

```mermaid
flowchart TD
    U[微信小程序<br/>首页/作品/图纸/我的<br/>AI助手/地图为普通页] --> API[FastAPI 后端]
    API --> Agent[LangGraph Agent<br/>ReAct 工具调用循环]
    Agent --> LLM[大模型<br/>DeepSeek / GLM<br/>OpenAI 兼容抽象层]
    Agent --> T1[色号工具<br/>MARD 221]
    Agent --> T2[知识检索<br/>bge-m3 + BM25<br/>RRF 混合检索]
    Agent --> T3[图纸语义搜索<br/>Qdrant 向量库]
    Agent --> T4[成本估算]
    Agent --> MCP1[MCP Client<br/>高德地图官方 MCP]
    API --> MEM[记忆<br/>短期会话 + 长期偏好 SQLite]
    API --> PAT[图片转图纸<br/>限色 + 色号映射<br/>主体提取/镜像]
    EXT[外部 Agent 客户端] --> MCP2[自研 MCP Server<br/>stdio 4 工具]
    MCP2 --> T1
    MCP2 --> T2
    MCP2 --> T3
```

## 评测结果（24 条口语化检索问题，文档级召回）

| 配置 | Recall@1 | Recall@3 | MRR |
| --- | --- | --- | --- |
| hash 假向量 + heading 切块（基线） | 67% | 96% | 0.806 |
| bge-m3 + recursive 切块 | 83%（20/24） | 100% | 0.903 |
| bge-m3 + fixed 切块 | 88%（21/24） | 100% | 0.938 |
| **bge-m3 + heading 切块（默认）** | **92%（22/24）** | **100%** | **0.958** |
| bge-m3 + heading + 重排 | 88%（21/24） | 96%（23/24） | 0.917 |

结论（数据驱动，而非堆名词）：

1. Embedding 模型是检索质量的决定因素：换 bge-m3 后 Recall@1 从 67% 升到 92%，
   「没有熨斗能做拼豆吗」这类语义改写题被救回。
2. heading 切块最适合本项目这种标题结构清晰的文档；递归切块的优势在无结构长文档。
3. 重排在当前小语料（7 篇 / 46 chunk）上反而略降：混合检索已达 92% Recall@1，
   重排没有提升空间且引入自身误差。故默认关闭（`RERANK_MODEL=none`），
   代码与开关保留，语料变大后用同一评测集复测再决定。

局限：评测集仅 24 条、7 篇文档，问题与标题用词接近，Recall@3 偏高；
后续扩充评测集并加入更难的语义改写题。

工具调用评测（多模型对比时为 24 条用例；现已扩至 50 条，mock 模式 50/50，
真实模型复测待补）：

| 模型 | 准确率 | 平均耗时 |
|---|---|---|
| glm-4.7-flash（免费档） | 14/24（58%） | 10619 ms |
| deepseek-flash | 23/24（96%） | 2762 ms |
| qwen-plus | 39/50（78%） | 3997 ms |

结论：免费小模型工具选择准确率与速度均明显不足，正式演示切 deepseek-flash；
抽象层为 OpenAI 兼容接口，改 `.env` 三行即可切换（`evals/compare_models.py` 复现）。

压力测试（`evals/load_test.py`，20 并发 / 200 请求，健康检查+图纸推荐+色号集）：

| 版本 | QPS | 平均 | P95 |
|---|---|---|---|
| 优化前 | 7.8 | 2437 ms | 7145 ms |
| 优化后 | 566.3 | 25 ms | 94 ms |

瓶颈是推荐接口每张图重复读取 1MB 的 `patterns/grids.json`；
给 grids 与 catalog 加进程内缓存后 QPS 提升约 72 倍。

## 演示

![演示](docs/images/demo.gif)

## 图纸导出示例

![大象图纸](docs/images/chart-elephant.jpg)

![64x64 图纸](docs/images/chart-64.jpg)
