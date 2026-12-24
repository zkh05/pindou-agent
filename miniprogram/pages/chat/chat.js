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
  /** scroll-top 只有值变化时才生效，所以每次递增一个足够大的数，保证新消息滚到底部 */
  nextScrollTop() {
    return this.data.scrollTop + 1000000;
  },
  appendMessage(message, extra) {
    this.setData({
      messages: [...this.data.messages, message],
      scrollTop: this.nextScrollTop(),
      ...extra,
    });
  },
  patchMessage(id, patch) {
    this.setData({
      messages: this.data.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      scrollTop: this.nextScrollTop(),
    });
  },
  onSend() {
    const text = this.data.input.trim();
    if (!text || this.data.loading) return;
    this.setData({
      messages: [...this.data.messages, { id: nextId++, role: "user", text }],
      input: "", loading: true, scrollTop: this.nextScrollTop(),
    });
    wx.request({
      url: app.globalData.apiBase + "/api/chat",
      method: "POST",
      data: { message: text, session_id: app.globalData.sessionId },
      timeout: 60000,
      success: (res) => {
        const d = res.data || {};
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const tools = (d.tool_calls || []).map((c) => c.name).join(", ");
          this.appendMessage(
            { id: nextId++, role: "assistant", text: d.reply || "没有收到回复", tools },
            { loading: false },
          );
        } else {
          this.appendMessage(
            { id: nextId++, role: "assistant", text: d.detail || `后端返回错误（${res.statusCode}）` },
            { loading: false },
          );
        }
      },
      fail: () => {
        this.appendMessage(
          { id: nextId++, role: "assistant", text: "连不上后端，确认后端已启动（cd backend 后 uvicorn）。" },
          { loading: false },
        );
      },
    });
  },
});
