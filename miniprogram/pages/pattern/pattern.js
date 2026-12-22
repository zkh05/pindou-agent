const app = getApp();

Page({
  data: { loading: false, result: null, cells: [], size: 52, showCode: true, mirror: false, fillBg: true, subjectOnly: false, coords: [], maxColors: 48, view: "pattern", originalPath: "" },
  onSize(e) { this.setData({ size: Number(e.currentTarget.dataset.size) }); },
  onColors(e) { this.setData({ maxColors: Number(e.currentTarget.dataset.n) }); },
  onToggleCode() { this.setData({ showCode: !this.data.showCode }); },
  onMirror() { this.setData({ mirror: !this.data.mirror }); },
  onFillBg() { this.setData({ fillBg: !this.data.fillBg }); },
  onSubject() { this.setData({ subjectOnly: !this.data.subjectOnly }); },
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
      const size = result.size;
      const cell = 36, ruler = 40, titleH = 60, legendH = 110;
      const W = ruler * 2 + size * cell;
      const H = titleH + ruler * 2 + size * cell + legendH;
      canvas.width = W; canvas.height = H;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#3d2c29"; ctx.font = "bold 34px sans-serif";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText("拼豆图纸 " + size + "x" + size, 24, titleH / 2);
      const ox = ruler, oy = titleH + ruler;
      // 坐标尺
      ctx.fillStyle = "#ffd60a";
      ctx.fillRect(ox, titleH, size * cell, ruler);
      ctx.fillRect(ox, oy + size * cell, size * cell, ruler);
      ctx.fillRect(0, oy, ruler, size * cell);
      ctx.fillRect(ox + size * cell, oy, ruler, size * cell);
      ctx.fillStyle = "#3d2c29"; ctx.font = "20px sans-serif"; ctx.textAlign = "center";
      for (let i = 0; i < size; i++) {
        const cx = ox + i * cell + cell / 2, cy = oy + i * cell + cell / 2;
        ctx.fillText(String(i + 1), cx, titleH + ruler / 2);
        ctx.fillText(String(i + 1), cx, oy + size * cell + ruler / 2);
        ctx.fillText(String(i + 1), ruler / 2, cy);
        ctx.fillText(String(i + 1), ox + size * cell + ruler / 2, cy);
      }
      // 网格 + 色号，5格虚线 10格实线
      cells.forEach((cellData, i) => {
        const col = i % size, row = Math.floor(i / size);
        const x = ox + col * cell, y = oy + row * cell;
        ctx.fillStyle = cellData.hex === "transparent" ? "#ffffff" : cellData.hex;
        ctx.fillRect(x, y, cell, cell);
        ctx.strokeStyle = "rgba(0,0,0,.15)"; ctx.lineWidth = 1;
        ctx.strokeRect(x, y, cell, cell);
        if (cellData.code) {
          ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.font = "17px sans-serif";
          ctx.fillText(cellData.code, x + cell / 2, y + cell / 2);
        }
      });
      ctx.strokeStyle = "rgba(0,0,0,.55)";
      for (let i = 0; i <= size; i += 5) {
        ctx.lineWidth = i % 10 === 0 ? 3 : 1.5;
        ctx.setLineDash(i % 10 === 0 ? [] : [8, 6]);
        ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + size * cell); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + size * cell, oy + i * cell); ctx.stroke();
      }
      ctx.setLineDash([]);
      // 底部色表
      let lx = 24; const ly = oy + size * cell + ruler + 18;
      ctx.textAlign = "center";
      result.usage.forEach((u) => {
        if (lx > W - 110) return;
        ctx.fillStyle = u.hex; ctx.fillRect(lx, ly, 84, 56);
        ctx.strokeStyle = "#ddd"; ctx.strokeRect(lx, ly, 84, 56);
        ctx.fillStyle = "#3d2c29"; ctx.font = "bold 22px sans-serif";
        ctx.fillText(u.code, lx + 42, ly + 30);
        ctx.font = "18px sans-serif"; ctx.fillText(String(u.count), lx + 42, ly + 78);
        lx += 96;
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
      formData: { size: this.data.size, max_colors: this.data.maxColors, mirror: this.data.mirror, fill_background: this.data.fillBg, subject_only: this.data.subjectOnly },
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
