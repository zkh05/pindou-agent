const app = getApp();
const api = require('../../utils/api');
const { relTime } = require('../../utils/grid');

Page({
  data: {
    apiBase: '',
    kind: 'work',
    works: [],
    favorites: [],
    loading: false,
    list: [],
  },

  onLoad() {
    this.setData({ apiBase: app.globalData.apiBase });
  },

  onShow() {
    if (app.globalData.worksKind) {
      this.setData({ kind: app.globalData.worksKind });
      app.globalData.worksKind = '';
    }
    this.loadAll();
  },

  loadAll() {
    const token = (this._loadToken || 0) + 1;
    this._loadToken = token;
    this.setData({ loading: true });
    Promise.all([
      api.get('/api/works', { kind: 'work' }).catch(() => []),
      api.get('/api/works', { kind: 'favorite' }).catch(() => []),
    ]).then(([works, favorites]) => {
      if (this._loadToken !== token) return;
      this.setData({
        works: (works || []).map(this.decorate),
        favorites: (favorites || []).map(this.decorate),
        loading: false,
      });
      this.syncList();
    });
  },

  decorate(w) {
    const payload = w.payload || {};
    return {
      id: w.id,
      title: w.title,
      size: payload.size || (payload.art_size || 29),
      beads: payload.total_beads || 0,
      colors: payload.color_count || 0,
      time: relTime(w.created_at),
      thumb: `${app.globalData.apiBase}/api/works/${w.id}/preview.png?px=240`,
    };
  },

  syncList() {
    this.setData({ list: this.data.kind === 'work' ? this.data.works : this.data.favorites });
  },

  onKind(e) {
    this.setData({ kind: e.currentTarget.dataset.kind });
    this.syncList();
  },

  newBlank() { wx.navigateTo({ url: '/pages/board/board?mode=blank' }); },
  fromPhoto() { wx.navigateTo({ url: '/pages/pattern/pattern' }); },
  openWork(e) {
    const item = this.data.list[e.currentTarget.dataset.index];
    wx.navigateTo({ url: `/pages/work-detail/work-detail?id=${item.id}&kind=${this.data.kind}` });
  },
});
