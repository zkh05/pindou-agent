const app = getApp();
Page({
  data: {
    query: "", loading: false, items: [],
    categories: ["全部", "动物", "食物", "植物", "节日", "风景", "人物", "日常"],
    active: "全部", preview: null, previewScale: 1,
  },
  onShow() { if (!this.data.items.length) this.loadRecommend(); },
  onInput(e) { this.setData({ query: e.detail.value }); },
  loadRecommend() {
    this.setData({ loading: true });
    const cat = this.data.active === "全部" ? "" : this.data.active;
    wx.request({
      url: app.globalData.apiBase + "/api/patterns/recommend",
      data: { category: cat || undefined, limit: 24 },
      success: (res) => { this.setData({ items: res.data || [], loading: false }); this.attachPreviews(res.data || []); },
      fail: () => this.setData({ loading: false }),
    });
  },
  onCat(e) {
    this.setData({ active: e.currentTarget.dataset.cat, query: "" });
    this.loadRecommend();
  },
  onSearch() {
    const q = this.data.query.trim();
    if (!q) return this.loadRecommend();
    this.setData({ loading: true });
    wx.request({
      url: app.globalData.apiBase + "/api/patterns/search",
      data: { q, top_k: 12 },
      success: (res) => { this.setData({ items: res.data || [], loading: false }); this.attachPreviews(res.data || []); },
      fail: () => this.setData({ loading: false }),
    });
  },
  onPreview(e) { this.setData({ preview: this.data.items[e.currentTarget.dataset.index], previewScale: 1 }); },
  closePreview() { this.setData({ preview: null }); },
  noop() {},
  zoomIn() { this.setData({ previewScale: Math.min(4, this.data.previewScale + 0.5) }); },
  zoomOut() { this.setData({ previewScale: Math.max(1, this.data.previewScale - 0.5) }); },
  zoomReset() { this.setData({ previewScale: 1 }); },
  goPattern() { wx.navigateTo({ url: "/pages/pattern/pattern" }); },
  onMake(e) {
    const item = this.data.items[e.currentTarget.dataset.index];
    wx.request({
      url: app.globalData.apiBase + "/api/patterns/" + item.id + "/preview",
      data: { category: item.category },
      success: (res) => {
        const codes = res.data.codes || [];
        const counts = {};
        codes.forEach((row) => row.forEach((c) => { if (c) counts[c] = (counts[c] || 0) + 1; }));
        const hexByCode = {};
        codes.forEach((row, r) => row.forEach((c, col) => {
          if (c) hexByCode[c] = res.data.grid[r][col];
        }));
        const usage = Object.entries(counts).map(([code, count]) => ({
          code, count, packs: Math.ceil(count / 1000), hex: hexByCode[code],
        }));
        wx.request({
          url: app.globalData.apiBase + "/api/works", method: "POST",
          data: { kind: "work", title: item.name, payload: {
            size: codes.length, grid: codes, usage,
            total_beads: usage.reduce((s, u) => s + u.count, 0), color_count: usage.length,
          } },
          success: (r) => wx.navigateTo({ url: "/pages/work-detail/work-detail?id=" + r.data.id }),
        });
      },
    });
  },
  onFavorite(e) {
    const item = this.data.items[e.currentTarget.dataset.index];
    wx.request({
      url: app.globalData.apiBase + "/api/works", method: "POST",
      data: { kind: "favorite", title: item.name, payload: item },
      success: () => wx.showToast({ title: "已收藏" }),
    });
  },
  attachPreviews(items) {
    items.forEach((item, idx) => {
      wx.request({
        url: app.globalData.apiBase + "/api/patterns/" + item.id + "/preview",
        data: { category: item.category },
        success: (res) => {
          const cells = [];
          (res.data.grid || []).forEach((row) => row.forEach((c) => cells.push({ id: cells.length, c })));
          this.setData({ [`items[${idx}].cells`]: cells });
        },
      });
    });
  },
});
