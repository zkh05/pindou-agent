const app = getApp();
Page({
  data: { recommend: [] },
  onShow() {
    wx.request({
      url: app.globalData.apiBase + "/api/patterns/recommend",
      success: (res) => {
        const items = (res.data || []).slice(0, 8);
        this.setData({ recommend: items });
        items.forEach((item, idx) => {
          wx.request({
            url: app.globalData.apiBase + "/api/patterns/" + item.id + "/preview",
            data: { category: item.category },
            success: (r) => {
              const cells = [];
              (r.data.grid || []).forEach((row) => row.forEach((c) => cells.push({ id: cells.length, c })));
              this.setData({ [`recommend[${idx}].cells`]: cells });
            },
          });
        });
      },
    });
  },
  goPattern() { wx.navigateTo({ url: "/pages/pattern/pattern" }); },
  goChat() { wx.switchTab({ url: "/pages/chat/chat" }); },
  goBoard() { wx.navigateTo({ url: "/pages/board/board" }); },
  goColor() { wx.navigateTo({ url: "/pages/color/color" }); },
  goTemplates() { wx.switchTab({ url: "/pages/templates/templates" }); },
});
