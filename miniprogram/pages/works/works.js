const app = getApp();
Page({
  data: { works: [] },
  onShow() {
    wx.request({
      url: app.globalData.apiBase + "/api/works",
      data: { kind: "work" },
      success: (res) => {
        const works = (res.data || []).map((w) => {
          const cells = [];
          ((w.payload || {}).grid || []).forEach((row) =>
            row.forEach((c) => cells.push({ id: cells.length, c })));
          w.cells = cells;
          w.cellW = 100 / ((w.payload || {}).size || 29);
          return w;
        });
        this.setData({ works });
      },
    });
  },
  onOpen() {},
});
