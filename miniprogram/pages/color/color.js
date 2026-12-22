const app = getApp();
Page({
  data: { loading: false, results: [] },
  onPick() {
    wx.chooseMedia({
      count: 1, mediaType: ["image"],
      success: (res) => {
        this.setData({ loading: true });
        wx.uploadFile({
          url: app.globalData.apiBase + "/api/colors/recognize",
          filePath: res.tempFiles[0].tempFilePath, name: "file",
          success: (r) => this.setData({ results: JSON.parse(r.data), loading: false }),
          fail: () => { this.setData({ loading: false }); wx.showToast({ title: "连不上后端", icon: "none" }); },
        });
      },
    });
  },
});
