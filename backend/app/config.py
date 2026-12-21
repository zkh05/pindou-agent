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


settings = Settings()
