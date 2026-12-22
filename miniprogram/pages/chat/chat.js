const app = getApp();
let nextId = 1;

Page({
  data: {
    messages: [{ id: 0, role: "assistant", text: "你好，我是拼豆助手。可以问我色号、拼豆技巧、图纸推荐，或者附近哪里有拼豆店。" }],
    input: "",
    loading: false,
    scrollTop: 0,
  },
  onInput(e) { this.setData({ input: e.detail.value }); },
  onSend() {
    const text = this.data.input.trim();
    if (!text || this.data.loading) return;
    this.setData({
      messages: [...this.data.messages, { id: nextId++, role: "user", text }],
      input: "", loading: true, scrollTop: 999999,
    });
    wx.request({
      url: app.globalData.apiBase + "/api/chat",
      method: "POST",
      data: { message: text, session_id: app.globalData.sessionId },
      timeout: 60000,
      success: (res) => {
        const d = res.data || {};
        const tools = (d.tool_calls || []).map((c) => c.name).join(", ");
        this.setData({
          messages: [...this.data.messages,
            { id: nextId++, role: "assistant", text: d.reply || "没有收到回复", tools }],
          loading: false, scrollTop: 999999,
        });
      },
      fail: () => {
        this.setData({
          messages: [...this.data.messages,
            { id: nextId++, role: "assistant", text: "连不上后端，确认后端已启动（cd backend 后 uvicorn）。" }],
          loading: false, scrollTop: 999999,
        });
      },
    });
  },
});
