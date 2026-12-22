const app = getApp();

Page({
  data: { loading: false, result: null, cells: [], size: 50, showCode: true },
  onSize(e) { this.setData({ size: Number(e.currentTarget.dataset.size) }); },
  onToggleCode() { this.setData({ showCode: !this.data.showCode }); },
  saveWork() {
    if (!this.data.result) return;
    wx.request({
      url: app.globalData.apiBase + "/api/works",
      method: "POST",
      data: { kind: "work", title: "图纸 " + this.data.result.size + "x" + this.data.result.size,
              payload: this.data.result },
      success: () => wx.showToast({ title: "已保存" }),
    });
  },
  onPick() {
    wx.chooseMedia({
      count: 1, mediaType: ["image"],
      success: (res) => this.upload(res.tempFiles[0].tempFilePath),
    });
  },
  upload(filePath) {
    this.setData({ loading: true, result: null });
    wx.uploadFile({
      url: app.globalData.apiBase + "/api/pattern",
      filePath, name: "file",
      formData: { size: this.data.size, max_colors: 56 },
      success: (res) => {
        const result = JSON.parse(res.data);
        const hexByCode = {};
        result.usage.forEach((u) => { hexByCode[u.code] = u.hex; });
        const cells = [];
        result.grid.forEach((row) => row.forEach((code) => cells.push({
          id: cells.length, code: code || "", hex: code ? hexByCode[code] : "transparent",
        })));
        this.setData({ result, cells, cellW: 100 / result.size, loading: false });
      },
      fail: () => {
        this.setData({ loading: false });
        wx.showToast({ title: "连不上后端", icon: "none" });
      },
    });
  },
});
