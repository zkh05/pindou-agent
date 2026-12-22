const app = getApp();

Page({
  data: { loading: false, result: null, cells: [], gridPx: 290, cellPx: 10 },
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
      formData: { size: 29, max_colors: 24 },
      success: (res) => {
        const result = JSON.parse(res.data);
        const hexByCode = {};
        result.usage.forEach((u) => { hexByCode[u.code] = u.hex; });
        const cells = [];
        result.grid.forEach((row) => row.forEach((code) => cells.push(code ? hexByCode[code] : "transparent")));
        const gridPx = 290;
        this.setData({ result, cells, gridPx, cellPx: gridPx / result.size, loading: false });
      },
      fail: () => {
        this.setData({ loading: false });
        wx.showToast({ title: "连不上后端", icon: "none" });
      },
    });
  },
});
