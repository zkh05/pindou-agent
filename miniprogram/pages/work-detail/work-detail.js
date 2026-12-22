const app = getApp();
Page({
  data: { id: 0, title: "", draftTitle: "", showRename: false, payload: {}, cells: [], cellW: 2, scale: 1, coords: [] },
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
        this.setData({ title: res.data.title, payload, cells, coords: Array.from({length: payload.size || 52}, (_, i) => i + 1), cellW: 100 / (payload.size || 52) });
      },
    });
  },
  noop() {},
  openRename() { this.setData({ showRename: true, draftTitle: this.data.title }); },
  closeRename() { this.setData({ showRename: false }); },
  onDraft(e) { this.setData({ draftTitle: e.detail.value }); },
  onRename() {
    const title = this.data.draftTitle.trim();
    if (!title) { wx.showToast({ title: "名称不能为空", icon: "none" }); return; }
    wx.request({
      url: app.globalData.apiBase + "/api/works/" + this.data.id,
      method: "PUT", data: { title },
      success: () => { this.setData({ title, showRename: false }); wx.showToast({ title: "已改名" }); },
    });
  },
  zoomIn() { this.setData({ scale: Math.min(6, this.data.scale + 0.5) }); },
  zoomOut() { this.setData({ scale: Math.max(1, this.data.scale - 0.5) }); },
  zoomReset() { this.setData({ scale: 1 }); },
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
