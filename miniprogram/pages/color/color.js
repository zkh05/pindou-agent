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
        const token = (this._recogToken || 0) + 1;
        this._recogToken = token;
        this.setData({ imagePath, loading: true, results: [] });
        api.upload('/api/colors/recognize', imagePath, {})
          .then((results) => {
            if (this._recogToken !== token) return;
            this.setData({
              // id 用下标：多个主色可能命中同一个 MARD 色号，code 不能当唯一 key
              results: (results || []).map((r, index) => ({
                ...r,
                id: index,
                shareText: Math.max(1, Math.round((r.share || 0) * 100)),
              })),
              loading: false,
            });
          })
          .catch((err) => {
            if (this._recogToken !== token) return;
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
