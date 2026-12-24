const app = getApp();
const api = require('../../utils/api');
const { relTime } = require('../../utils/grid');
const { loadRemoteImage } = require('../../utils/image');

Page({
  data: {
    apiBase: '',
    kind: 'work',
    works: [],
    favorites: [],
    loading: false,
    list: [],
    thumbs: {},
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
      const workList = (works || []).map(this.decorate);
      const favList = (favorites || []).map(this.decorate);
      this.setData({ works: workList, favorites: favList, loading: false });
      this.syncList();
      this.loadThumbs(workList.concat(favList));
    });
  },

  /** 缩略图先下载成临时文件再显示，规避真机 <image> 直连 PNG 空白 */
  loadThumbs(list) {
    const done = {};
    list.forEach((w) => {
      if (!w.thumbUrl || done[w.id] || this.data.thumbs[w.id]) return;
      done[w.id] = 1;
      loadRemoteImage(w.thumbUrl)
        .then((path) => this.setData({ [`thumbs.${w.id}`]: path }))
        .catch(() => {});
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
      thumbUrl: `${app.globalData.apiBase}/api/works/${w.id}/preview.png?px=240`,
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
