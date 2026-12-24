const app = getApp();
const api = require('../../utils/api');

const VERSION = '0.2.0';

Page({
  data: {
    stats: { works: 0, favorites: 0, patterns: 0 },
    version: VERSION,
    cacheSize: '—',
    menus: [],
  },

  onShow() {
    this.loadStats();
    this.computeCache();
  },

  loadStats() {
    api.get('/api/profile/stats')
      .then((res) => this.setData({ stats: { works: res.works || 0, favorites: res.favorites || 0, patterns: res.patterns || 0 } }))
      .catch(() => {});
  },

  computeCache() {
    try {
      const info = wx.getStorageInfoSync();
      this.setData({ cacheSize: `${(info.currentSize || 0)}KB` });
    } catch (e) {
      this.setData({ cacheSize: '0KB' });
    }
  },

  goWorks() {
    app.globalData.worksKind = 'work';
    wx.switchTab({ url: '/pages/works/works' });
  },
  goFavorites() {
    app.globalData.worksKind = 'favorite';
    wx.switchTab({ url: '/pages/works/works' });
  },
  goTemplates() { wx.switchTab({ url: '/pages/templates/templates' }); },
  goChat() { wx.navigateTo({ url: '/pages/chat/chat' }); },
  goMap() { wx.navigateTo({ url: '/pages/map/map' }); },

  onClearCache() {
    wx.showModal({
      title: '清理缓存',
      content: '只会清掉本地草稿和缓存，作品仍保存在后端。',
      success: (res) => {
        if (!res.confirm) return;
        wx.clearStorageSync();
        this.computeCache();
        wx.showToast({ title: '已清理' });
      },
    });
  },

  onAbout() {
    wx.showModal({
      title: '拼豆助手',
      content: 'AI Agent 作品集项目：工具调用、RAG 语义检索、MCP 双向接入。自用 / 面试演示。',
      showCancel: false,
    });
  },
});
