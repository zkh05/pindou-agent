# 拼豆 MCP Server（阶段三）

把拼豆工具以 MCP 协议暴露，供外部 Agent 客户端调用。
与后端 Agent 共用同一套确定性逻辑，只是换了协议外壳。

## 工具清单

- `lookup_bead_color`：查 MARD 色号
- `find_nearest_bead_color`：按 HEX 找最近色号
- `search_pindou_knowledge`：拼豆知识库检索（需先入库）
- `search_bead_patterns`：图纸库语义搜索（需先入库）

## 运行

```bash
pip install "mcp>=2"
python mcp-server/server.py   # stdio 传输，stdout 是协议通道，日志走 stderr
```

客户端配置示例（Claude Code / Cursor / 通义灵码等）：

```json
{
  "mcpServers": {
    "pindou-agent": {
      "command": "D:/Muse/pindou-agent/backend/.venv/Scripts/python.exe",
      "args": ["D:/Muse/pindou-agent/mcp-server/server.py"]
    }
  }
}
```

## 高德地图 MCP

附近拼豆店查询接入高德官方 MCP Server（魔搭 MCP 广场 Hosted 版或本地版），
需要自备高德开放平台「Web 服务」类型 Key，只放本地环境变量，不进仓库。
