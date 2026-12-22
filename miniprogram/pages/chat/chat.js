const app = getApp();
let nextId = 1;

Page({
  data: {
    messages: [],
    quick: ["A1 是什么颜色", "没有熨斗能做拼豆吗", "推荐适合新手的图纸", "南昌有没有拼豆店", "#FF6B9D 用什么豆子"],
    input: "",
    loading: false,
    scrollTop: 0,
  },
  onInput(e) { this.setData({ input: e.detail.value }); },
  onQuick(e) {
    this.setData({ input: e.currentTarget.dataset.text });
    this.onSend();
  },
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
