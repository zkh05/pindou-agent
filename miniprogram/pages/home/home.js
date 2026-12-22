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
  goTemplates() { wx.switchTab({ url: "/pages/templates/templates" }); },
});
