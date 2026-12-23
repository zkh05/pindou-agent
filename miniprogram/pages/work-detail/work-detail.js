const app = getApp();
const api = require('../../utils/api');
const { fromPayload } = require('../../utils/grid');
const { exportPattern } = require('../../utils/exporter');

Page({
  data: {
    id: 0,
    kind: 'work',
    title: '',
    draftTitle: '',
    showRename: false,
    payload: {},
    size: 0,
    codes: [],
    hexes: [],
    showCodes: true,
    showGrid: true,
    usage: [],
    strip: [],
    exporting: false,
  },

  onLoad(options) {
    this.setData({ id: Number(options.id), kind: options.kind || 'work' });
    this.load();
  },

  load() {
    api.get(`/api/works/${this.data.id}`)
      .then((work) => {
        const payload = work.payload || {};
        const { size, codes, hexes } = fromPayload(payload);
        this.setData({
          title: work.title,
          payload,
          size,
          codes,
          hexes,
          usage: payload.usage || [],
        });
      })
      .catch((err) => api.toast(err.message));
  },

  toggleCodes() { this.setData({ showCodes: !this.data.showCodes }); },

  openRename() { this.setData({ showRename: true, draftTitle: this.data.title }); },
  closeRename() { this.setData({ showRename: false }); },
  onDraft(e) { this.setData({ draftTitle: e.detail.value }); },
  onRename() {
    const title = (this.data.draftTitle || '').trim();
    if (!title) {
      api.toast('名称不能为空');
      return;
    }
    api.put(`/api/works/${this.data.id}`, { title })
      .then(() => {
        this.setData({ title, showRename: false });
        wx.showToast({ title: '已改名' });
      })
      .catch((err) => api.toast(err.message));
  },

  onDelete() {
    wx.showModal({
      title: '删除作品',
      content: '删掉后不能恢复，确定吗？',
      success: (res) => {
        if (!res.confirm) return;
        api.del(`/api/works/${this.data.id}`)
          .then(() => {
            wx.showToast({ title: '已删除' });
            setTimeout(() => wx.navigateBack(), 400);
          })
          .catch((err) => api.toast(err.message));
      },
    });
  },

  onEdit() {
    wx.setStorageSync('pindou-board-draft', {
      size: this.data.size,
      codes: this.data.codes,
      hexes: this.data.hexes,
      usage: this.data.usage,
      title: this.data.title,
    });
    wx.navigateTo({ url: '/pages/board/board?mode=edit' });
  },

  exportImage() {
    if (this.data.exporting || !this.data.codes.length) return;
    this.setData({ exporting: true });
    wx.showLoading({ title: '生成中', mask: true });
    wx.createSelectorQuery()
      .select('#exportCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const canvas = res[0] && res[0].node;
        if (!canvas) {
          wx.hideLoading();
          this.setData({ exporting: false });
          return;
        }
        exportPattern(canvas, {
          size: this.data.size,
          codes: this.data.codes,
          hexes: this.data.hexes,
          usage: this.data.usage,
          title: this.data.title,
          showName: true,
          quality: 'high',
          gridColor: 'dark',
          sortBy: 'count',
        })
          .then((path) => {
            wx.hideLoading();
            this.setData({ exporting: false });
            wx.saveImageToPhotosAlbum({
              filePath: path,
              success: () => wx.showToast({ title: '已保存到相册' }),
              fail: () => api.toast('保存失败，检查相册权限'),
            });
          })
          .catch((err) => {
            wx.hideLoading();
            this.setData({ exporting: false });
            api.toast(err.message);
          });
      });
  },

  noop() {},
});
