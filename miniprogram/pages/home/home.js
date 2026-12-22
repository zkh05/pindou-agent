const app = getApp();
Page({
  data: { recommend: [] },
  onShow() {
    wx.request({
      url: app.globalData.apiBase + "/api/patterns/recommend",
      success: (res) => this.setData({ recommend: (res.data || []).slice(0, 8) }),
    });
  },
  goPattern() { wx.navigateTo({ url: "/pages/pattern/pattern" }); },
  goChat() { wx.switchTab({ url: "/pages/chat/chat" }); },
  goBoard() { wx.navigateTo({ url: "/pages/board/board" }); },
  goColor() { wx.navigateTo({ url: "/pages/color/color" }); },
  goTemplates() { wx.switchTab({ url: "/pages/templates/templates" }); },
});
