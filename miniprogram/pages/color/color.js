const app = getApp();
const api = require('../../utils/api');

Page({
  data: { loading: false, results: [], imagePath: '' },

  onPick() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res) => {
        const imagePath = res.tempFiles[0].tempFilePath;
        this.setData({ imagePath, loading: true, results: [] });
        api.upload('/api/colors/recognize', imagePath, {})
          .then((results) => this.setData({
            results: (results || []).map((r) => ({
              ...r,
              shareText: Math.max(1, Math.round((r.share || 0) * 100)),
            })),
            loading: false,
          }))
          .catch((err) => {
            this.setData({ loading: false });
            api.toast(err.message);
          });
      },
    });
  },

  /** 长按色号复制，方便去淘宝/拼豆店搜同样的豆子 */
  onCopy(e) {
    wx.setClipboardData({ data: e.currentTarget.dataset.code });
  },
});
