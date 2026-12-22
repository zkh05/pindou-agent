const app = getApp();

Page({
  data: { loading: false, result: null, cells: [], size: 52, showCode: true, mirror: false, fillBg: true, coords: [], maxColors: 48, view: "pattern", originalPath: "" },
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
  exportImage() {
    const { result, cells } = this.data;
    if (!result) return;
    const query = wx.createSelectorQuery();
    query.select("#exportCanvas").fields({ node: true, size: true }).exec((res) => {
      const canvas = res[0].node;
      const ctx = canvas.getContext("2d");
      const px = 1040 / result.size;
      canvas.width = 1040; canvas.height = 1040;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, 1040, 1040);
      cells.forEach((cell, i) => {
        const x = (i % result.size) * px, y = Math.floor(i / result.size) * px;
        ctx.fillStyle = cell.hex === "transparent" ? "#ffffff" : cell.hex;
        ctx.fillRect(x, y, px, px);
        ctx.strokeStyle = "rgba(0,0,0,.08)"; ctx.strokeRect(x, y, px, px);
        if (cell.code) {
          ctx.fillStyle = "rgba(0,0,0,.55)";
          ctx.font = Math.max(8, px * 0.42) + "px sans-serif";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(cell.code, x + px / 2, y + px / 2);
        }
      });
      wx.canvasToTempFilePath({
        canvas,
        success: (r) => wx.saveImageToPhotosAlbum({
          filePath: r.tempFilePath,
          success: () => wx.showToast({ title: "已保存到相册" }),
          fail: () => wx.showToast({ title: "保存失败，检查相册权限", icon: "none" }),
        }),
      });
    });
  },
  onView(e) { this.setData({ view: e.currentTarget.dataset.view }); },
  onPick() {
    wx.chooseMedia({
      count: 1, mediaType: ["image"],
      success: (res) => { this.setData({ originalPath: res.tempFiles[0].tempFilePath }); this.upload(res.tempFiles[0].tempFilePath); },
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
