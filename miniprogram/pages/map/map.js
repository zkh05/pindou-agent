const app = getApp();
Page({
  data: {
    city: "南昌",
    longitude: 115.8582, latitude: 28.6829, // 南昌市中心（GCJ-02）
    shops: [], markers: [], loading: false, active: -1,
  },
  onShow() { if (!this.data.shops.length) this.locate(); },
  locate() {
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        this.setData({ longitude: res.longitude, latitude: res.latitude });
        this.loadAround(res.longitude, res.latitude);
      },
      fail: () => this.loadShops(), // 拒绝授权：退回按城市搜
    });
  },
  loadAround(longitude, latitude) {
    this.setData({ loading: true });
    wx.request({
      url: app.globalData.apiBase + "/api/shops/around",
      data: { longitude, latitude, radius: 5000 },
      timeout: 30000,
      success: (res) => this.renderShops(res.data || []),
      fail: () => this.setData({ loading: false }),
    });
  },
  renderShops(shops) {
    const markers = shops.map((s, i) => ({
      id: i, longitude: s.longitude, latitude: s.latitude,
      title: s.name, width: 28, height: 36,
      callout: { content: s.name, display: "BYCLICK", padding: 8, borderRadius: 8 },
    }));
    if (this.data.tapPoint) {
      markers.push({
        id: 999, longitude: this.data.tapPoint.longitude, latitude: this.data.tapPoint.latitude,
        width: 36, height: 36,
        callout: { content: "你点的位置", display: "ALWAYS", padding: 8, borderRadius: 8, bgColor: "#e93d82", color: "#ffffff" },
      });
    }
    this.setData({ shops, markers, loading: false });
  },
  loadShops() {
    this.setData({ loading: true });
    wx.request({
      url: app.globalData.apiBase + "/api/shops",
      data: { city: this.data.city },
      timeout: 30000,
      success: (res) => this.renderShops(res.data || []),
      fail: () => this.setData({ loading: false }),
    });
  },
  onShopTap(e) {
    const i = e.currentTarget.dataset.index;
    const s = this.data.shops[i];
    this.setData({ active: i, longitude: s.longitude, latitude: s.latitude });
  },
  onMarkerTap(e) { this.setData({ active: e.detail.markerId }); },
  onMapTap(e) {
    // 点地图任意位置：放一个醒目标记，以该点为中心周边搜拼豆店
    const { longitude, latitude } = e.detail;
    this.setData({ longitude, latitude, active: -1, tapPoint: { longitude, latitude } });
    this.loadAround(longitude, latitude);
  },
});
