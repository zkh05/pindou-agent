const app = getApp();
const api = require('../../utils/api');
const { loadRemoteImage } = require('../../utils/image');

Page({
  data: { apiBase: "", recommend: [], thumbs: {}, navTop: 40 },

  onLoad() {
    const win = (wx.getWindowInfo && wx.getWindowInfo()) || wx.getSystemInfoSync();
    // 自定义导航：让品牌头从状态栏下方开始，避开右上角胶囊
    this.setData({ apiBase: app.globalData.apiBase, navTop: win.statusBarHeight + 8 });
  },

  onShow() {
    if (!this.data.recommend.length) this.loadRecommend();
  },

  loadRecommend() {
    api.get('/api/patterns/recommend', { limit: 8 })
      .then((list) => {
        const recommend = (list || []).slice(0, 8);
        this.setData({ recommend });
        recommend.forEach((item) => {
          const url = `${app.globalData.apiBase}/api/patterns/${item.id}/preview.png?px=200`;
          loadRemoteImage(url)
            .then((path) => this.setData({ [`thumbs.${item.id}`]: path }))
            .catch(() => {});
        });
      })
      .catch(() => {});
  },

  goPattern() { wx.navigateTo({ url: '/pages/pattern/pattern' }); },
  goBoard() { wx.navigateTo({ url: '/pages/board/board?mode=blank' }); },
  goColor() { wx.navigateTo({ url: '/pages/color/color' }); },
  goChat() { wx.navigateTo({ url: '/pages/chat/chat' }); },
  goTemplates() { wx.switchTab({ url: '/pages/templates/templates' }); },
  goMap() { wx.navigateTo({ url: '/pages/map/map' }); },
  onRecTap(e) {
    const item = this.data.recommend[e.currentTarget.dataset.index];
    // tabBar 页面不能带参数跳转，用 globalData 传「要定位的图纸」
    app.globalData.templateFocus = item.id;
    wx.switchTab({ url: '/pages/templates/templates' });
  },
});
