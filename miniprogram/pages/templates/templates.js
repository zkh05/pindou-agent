const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    apiBase: '',
    query: '',
    loading: false,
    items: [],
    shown: [],
    categories: ['全部', '动物', '食物', '植物', '节日', '国旗', '表情', '图标', '车辆', '人物'],
    active: '全部',
    maxSize: 104,
    preview: null,
    previewCodes: [],
    previewHexes: [],
    previewView: 'effect',
    previewLoading: false,
  },

  onLoad() {
    this.setData({ apiBase: app.globalData.apiBase });
  },

  onShow() {
    if (!this.data.items.length) {
      this.load();
      return;
    }
    const focus = app.globalData.templateFocus;
    if (focus) {
      app.globalData.templateFocus = '';
      const idx = this.data.items.findIndex((it) => it.id === focus);
      if (idx >= 0) this.openPreview({ currentTarget: { dataset: { index: idx } } });
    }
  },

  load() {
    const token = (this._loadToken || 0) + 1;
    this._loadToken = token;
    this.setData({ loading: true });
    const cat = this.data.active === '全部' ? undefined : this.data.active;
    api.get('/api/patterns/recommend', { category: cat, limit: 60 })
      .then((list) => {
        if (this._loadToken !== token) return;
        this.setData({ items: list || [], loading: false });
        this.applyFilter();
        const focus = app.globalData.templateFocus;
        if (focus) {
          app.globalData.templateFocus = '';
          const idx = (list || []).findIndex((it) => it.id === focus);
          if (idx >= 0) this.openPreview({ currentTarget: { dataset: { index: idx } } });
        }
      })
      .catch(() => {
        if (this._loadToken === token) this.setData({ loading: false });
      });
  },

  applyFilter() {
    const { items, maxSize } = this.data;
    const shown = items.filter((it) => (it.art_size || it.size) <= maxSize);
    this.setData({ shown });
  },

  onInput(e) { this.setData({ query: e.detail.value }); },
  onSearch() {
    const q = this.data.query.trim();
    if (!q) {
      this.load();
      return;
    }
    const token = (this._loadToken || 0) + 1;
    this._loadToken = token;
    this.setData({ loading: true });
    api.get('/api/patterns/search', { q, top_k: 24 })
      .then((list) => {
        if (this._loadToken !== token) return;
        this.setData({ items: list || [], loading: false, active: '全部' });
        this.applyFilter();
      })
      .catch(() => {
        if (this._loadToken === token) this.setData({ loading: false });
      });
  },
  onCat(e) {
    this.setData({ active: e.currentTarget.dataset.cat, query: '' });
    this.load();
  },
  onSlider(e) {
    this.setData({ maxSize: e.detail.value || 104 });
    this.applyFilter();
  },

  openPreview(e) {
    const item = this.data.shown[e.currentTarget.dataset.index];
    if (!item) return;
    const token = (this._previewToken || 0) + 1;
    this._previewToken = token;
    // 先清空上一张图纸的网格，防止加载期间点到「照着拼」串用旧数据
    this.setData({
      preview: item,
      previewLoading: true,
      previewView: 'effect',
      previewCodes: [],
      previewHexes: [],
    });
    api.get(`/api/patterns/${item.id}/preview`, { category: item.category })
      .then((res) => {
        if (this._previewToken !== token) return;
        const hexByCode = {};
        (res.grid || []).forEach((row, r) => row.forEach((hex, c) => {
          const code = (res.codes || [])[r] && res.codes[r][c];
          if (code) hexByCode[code] = hex;
        }));
        const codes = [];
        const hexes = [];
        (res.codes || []).forEach((row) => row.forEach((code) => {
          codes.push(code || '');
          hexes.push(code ? (hexByCode[code] || '#ffffff') : '');
        }));
        this.setData({ previewCodes: codes, previewHexes: hexes, previewLoading: false });
        // 弹层布局在这一帧才完成，下一帧让画布重新量尺寸
        setTimeout(() => {
          if (this._previewToken !== token) return;
          const grid = this.selectComponent('#previewGrid');
          if (grid) grid.refresh();
        }, 80);
      })
      .catch(() => {
        if (this._previewToken === token) this.setData({ previewLoading: false });
      });
  },
  closePreview() {
    this._previewToken = (this._previewToken || 0) + 1;
    this.setData({ preview: null, previewCodes: [], previewHexes: [], previewLoading: false });
  },
  onPreviewView(e) { this.setData({ previewView: e.currentTarget.dataset.view }); },

  /** 照着拼：把种子图纸存成自己的作品，进入作品详情继续编辑 */
  onMake() {
    const item = this.data.preview;
    const codes = this.data.previewCodes;
    if (!item) return;
    if (this.data.previewLoading) {
      api.toast('图纸加载中，请稍候');
      return;
    }
    if (!codes.length) {
      api.toast('图纸数据为空，请重新打开');
      return;
    }
    const side = Math.round(Math.sqrt(codes.length));
    const size = side * side === codes.length ? side : (item.art_size || side || 1);
    const grid = [];
    for (let r = 0; r < size; r++) {
      grid.push(codes.slice(r * size, (r + 1) * size).map((c) => c || null));
    }
    const hexMap = {};
    codes.forEach((code, i) => { if (code && !hexMap[code]) hexMap[code] = this.data.previewHexes[i]; });
    const usage = [];
    const counts = {};
    codes.forEach((code) => { if (code) counts[code] = (counts[code] || 0) + 1; });
    Object.keys(counts).forEach((code) => usage.push({
      code, count: counts[code], packs: Math.ceil(counts[code] / 1000), hex: hexMap[code],
    }));
    wx.showLoading({ title: '生成中' });
    api.post('/api/works', {
      kind: 'work',
      title: item.name,
      payload: {
        size,
        grid,
        usage,
        total_beads: usage.reduce((s, u) => s + u.count, 0),
        color_count: usage.length,
      },
    })
      .then((res) => {
        wx.hideLoading();
        this.closePreview();
        wx.navigateTo({ url: `/pages/work-detail/work-detail?id=${res.id}` });
      })
      .catch((err) => {
        wx.hideLoading();
        api.toast(err.message);
      });
  },

  onFavorite() {
    const item = this.data.preview;
    if (!item) return;
    api.post('/api/works', { kind: 'favorite', title: item.name, payload: item })
      .then(() => wx.showToast({ title: '已收藏' }))
      .catch(() => api.toast('收藏失败'));
  },

  noop() {},
});
