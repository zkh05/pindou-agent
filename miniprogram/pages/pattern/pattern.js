const app = getApp();

Page({
  data: { loading: false, result: null, cells: [], size: 52, showCode: true, mirror: false, fillBg: true, coords: [], maxColors: 48 },
  onSize(e) { this.setData({ size: Number(e.currentTarget.dataset.size) }); },
  onColors(e) { this.setData({ maxColors: Number(e.currentTarget.dataset.n) }); },
  onToggleCode() { this.setData({ showCode: !this.data.showCode }); },
  onMirror() { this.setData({ mirror: !this.data.mirror }); },
  onFillBg() { this.setData({ fillBg: !this.data.fillBg }); },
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
      formData: { size: this.data.size, max_colors: this.data.maxColors, mirror: this.data.mirror, fill_background: this.data.fillBg },
      success: (res) => {
        const result = JSON.parse(res.data);
        const hexByCode = {};
        result.usage.forEach((u) => { hexByCode[u.code] = u.hex; });
        const cells = [];
        result.grid.forEach((row) => row.forEach((code) => cells.push({
          id: cells.length, code: code || "", hex: code ? hexByCode[code] : "transparent",
        })));
        const coords = Array.from({ length: result.size }, (_, i) => i + 1);
        this.setData({ result, cells, coords, cellW: 100 / result.size, loading: false });
      },
      fail: () => {
        this.setData({ loading: false });
        wx.showToast({ title: "连不上后端", icon: "none" });
      },
    });
  },
});
