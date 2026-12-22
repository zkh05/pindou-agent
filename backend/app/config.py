"""应用配置：全部来自环境变量 / .env，密钥不进代码库。"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # mock 模式用规则型假模型跑通链路；拿到真实 Key 后设为 false。
    llm_mock: bool = True
    llm_api_key: str = ""
    llm_base_url: str = "https://open.bigmodel.cn/api/paas/v4/"
    llm_model: str = "glm-4.7-flash"
    # Agent 循环步数上限：防止模型反复调用工具烧额度。
    agent_recursion_limit: int = 10
    # 短期记忆：每轮最多带最近多少条消息给模型（防上下文无限膨胀）。
    session_history_limit: int = 20
    # 会话闲置多久后过期清理（秒），默认 2 小时。
    session_ttl_seconds: int = 7200
    # RAG：embedding 模型（hash=离线演示，bge-m3=本地正式模型）
    embedding_model: str = "hash"
    # Qdrant：留空用本地模式存目录；填 URL 则连 Docker 部署的服务
    qdrant_url: str = ""
    qdrant_path: str = "qdrant_data"
    # 重排模型：none=不重排，bge=本地 bge-reranker-base 交叉编码器
    rerank_model: str = "none"
    # 高德地图 MCP：Web 服务类型 Key，只放本地 .env
    amap_maps_api_key: str = ""


settings = Settings()
