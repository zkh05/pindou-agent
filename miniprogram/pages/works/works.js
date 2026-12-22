const app = getApp();
Page({
  data: { works: [] },
  onShow() {
    wx.request({
      url: app.globalData.apiBase + "/api/works",
      data: { kind: "work" },
      success: (res) => {
        const works = (res.data || []).filter((w) => ((w.payload || {}).grid || []).length).map((w) => {
          const hexByCode = {};
          ((w.payload || {}).usage || []).forEach((u) => { hexByCode[u.code] = u.hex; });
          const cells = [];
          ((w.payload || {}).grid || []).forEach((row) =>
            row.forEach((code) => cells.push({ id: cells.length, c: code ? hexByCode[code] : null })));
          w.cells = cells;
          w.cellW = 100 / ((w.payload || {}).size || 29);
          return w;
        });
        this.setData({ works });
      },
    });
  },
  onOpen(e) { wx.navigateTo({ url: "/pages/work-detail/work-detail?id=" + this.data.works[e.currentTarget.dataset.index].id }); },
});
