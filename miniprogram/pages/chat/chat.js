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
    const aid = nextId++;
    this.appendMessage({ id: aid, role: "assistant", text: "", tools: "" }, {});
    const task = wx.request({
      url: app.globalData.apiBase + "/api/chat/stream",
      method: "POST",
      data: { message: text, session_id: app.globalData.sessionId },
      timeout: 60000,
      enableChunked: true,
      success: () => this.setData({ loading: false }),
      fail: () => {
        this.patchMessage(aid, { text: "连不上后端，确认后端已启动（cd backend 后 uvicorn）。" });
        this.setData({ loading: false });
      },
    });
    let buf = "";
    task.onChunkReceived((res) => {
      buf += decodeURIComponent(escape(String.fromCharCode(...new Uint8Array(res.data))));
      const parts = buf.split("\n\n");
      buf = parts.pop();
      for (const part of parts) {
        if (!part.startsWith("data: ")) continue;
        try {
          const ev = JSON.parse(part.slice(6));
          const cur = this.data.messages.find((m) => m.id === aid) || {};
          if (ev.type === "token") this.patchMessage(aid, { text: (cur.text || "") + ev.text });
          else if (ev.type === "tool") this.patchMessage(aid, { tools: ev.name });
          else if (ev.type === "error") this.patchMessage(aid, { text: ev.reply });
        } catch (e) { /* 半包等下一块 */ }
      }
    });
  },
});
