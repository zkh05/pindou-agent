const app = getApp();
Page({
  data: { works: 0, favorites: 0, memories: 0 },
  goPattern() { wx.navigateTo({ url: "/pages/works/works" }); },
  goTemplates() { wx.navigateTo({ url: "/pages/works/works?kind=favorite" }); },
  goChat() { wx.switchTab({ url: "/pages/chat/chat" }); },
  onAbout() {
    wx.showModal({
      title: "拼豆助手",
      content: "AI Agent 作品集项目：工具调用、RAG 语义检索、MCP 双向接入。自用/面试演示。",
      showCancel: false,
    });
  },
});
