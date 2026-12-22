const app = getApp();
Page({
  data: { id: 0, title: "", payload: {}, cells: [], cellW: 2, scale: 1 },
  onLoad(options) {
    this.setData({ id: Number(options.id) });
    wx.request({
      url: app.globalData.apiBase + "/api/works/" + options.id,
      success: (res) => {
        const payload = res.data.payload || {};
        const hexByCode = {};
        (payload.usage || []).forEach((u) => { hexByCode[u.code] = u.hex; });
        const cells = [];
        (payload.grid || []).forEach((row) => row.forEach((code) => cells.push({
          id: cells.length, code: code || "", hex: code ? hexByCode[code] : "#ffffff",
        })));
        this.setData({ title: res.data.title, payload, cells, cellW: 100 / (payload.size || 52) });
      },
    });
  },
  onTitle(e) { this.setData({ title: e.detail.value }); },
  onRename() {
    wx.request({
      url: app.globalData.apiBase + "/api/works/" + this.data.id,
      method: "PUT", data: { title: this.data.title },
      success: () => wx.showToast({ title: "已改名" }),
    });
  },
  onDelete() {
    wx.showModal({
      title: "删除作品", content: "删掉后不能恢复，确定吗？",
      success: (res) => {
        if (!res.confirm) return;
        wx.request({
          url: app.globalData.apiBase + "/api/works/" + this.data.id,
          method: "DELETE",
          success: () => { wx.showToast({ title: "已删除" }); wx.navigateBack(); },
        });
      },
    });
  },
});
