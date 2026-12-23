const app = getApp();
const api = require('../../utils/api');
const { exportPattern } = require('../../utils/exporter');
const { fromPatternResult, toGrid } = require('../../utils/grid');

Page({
  data: {
    apiBase: '',
    step: 'config',
    imagePath: '',
    size: 50,
    sizes: [
      { n: 29, label: '29×29', desc: '一块标准拼豆板，做钥匙扣刚好' },
      { n: 50, label: '50×50', desc: '常用尺寸，头像和插画都合适' },
      { n: 64, label: '64×64', desc: '细节更多，适合做挂画' },
      { n: 80, label: '80×80', desc: '大幅作品，建议用 4 块板拼' },
      { n: 104, label: '104×104', desc: '海报级，需要耐心' },
    ],
    sets: [],
    setIndex: 0,
    setName: 'MARD 全色',
    setCount: 221,
    setStrip: [],
    fillBg: true,
    sampleMode: 'standard',
    loading: false,
    result: null,
    codes: [],
    hexes: [],
    view: 'pattern',
    showCodes: true,
    showSizeSheet: false,
    showSetSheet: false,
    showMaterials: false,
    showExport: false,
    pendingSet: 0,
    exportOpts: {
      quality: 'high',
      showName: true,
      title: '',
      gridColor: 'dark',
      sortBy: 'code',
      flipH: false,
      flipV: false,
    },
    previewPath: '',
    showPreview: false,
  },

  onLoad() {
    this.setData({ apiBase: app.globalData.apiBase });
    api.get('/api/palette')
      .then((res) => {
        const sets = res.sets || [];
        const all = sets[0] || { name: 'MARD 全色', count: 0, colors: [] };
        this.setData({
          sets,
          setName: all.name,
          setCount: all.count,
          setStrip: (all.colors || []).filter((_, i) => i % Math.max(1, Math.floor(all.count / 12)) === 0).slice(0, 12).map((c) => c.hex),
        });
      })
      .catch(() => {});
  },

  /* ---------- 配置 ---------- */

  noop() {},

  onPickImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: (res) => this.setData({ imagePath: res.tempFiles[0].tempFilePath }),
    });
  },

  openSize() { this.setData({ showSizeSheet: true }); },
  closeSize() { this.setData({ showSizeSheet: false }); },
  onSize(e) {
    this.setData({ size: e.currentTarget.dataset.n, showSizeSheet: false });
  },

  openSets() { this.setData({ showSetSheet: true, pendingSet: this.data.setIndex }); },
  closeSets() { this.setData({ showSetSheet: false }); },
  onPendingSet(e) { this.setData({ pendingSet: e.currentTarget.dataset.index }); },
  confirmSet() {
    const idx = this.data.pendingSet;
    const set = this.data.sets[idx];
    if (!set) return;
    this.setData({
      setIndex: idx,
      setName: set.name,
      setCount: set.count,
      setStrip: this.stripOf(set),
      showSetSheet: false,
    });
  },
  /** 色号集色条：均匀抽 12 个颜色，避免全画上去像噪点 */
  stripOf(set) {
    const colors = set.colors || [];
    const step = Math.max(1, Math.floor(colors.length / 12));
    return colors.filter((_, i) => i % step === 0).slice(0, 12).map((c) => c.hex);
  },

  onFillBg(e) { this.setData({ fillBg: e.detail.value }); },
  onMode(e) { this.setData({ sampleMode: e.currentTarget.dataset.mode }); },

  convert() {
    if (!this.data.imagePath || this.data.loading) return;
    this.setData({ loading: true });
    api.upload('/api/pattern', this.data.imagePath, {
      size: String(this.data.size),
      max_colors: String(Math.min(this.data.setCount || 24, 64)),
      fill_background: String(!!this.data.fillBg),
      sample_mode: this.data.sampleMode,
    })
      .then((result) => {
        const { codes, hexes } = fromPatternResult(result);
        // 新图纸重置作品记录：导出时首次保存，后续只同步标题，不再新增重复作品
        this._savedWorkId = null;
        this._savedTitle = '';
        this.setData({
          result,
          codes,
          hexes,
          step: 'result',
          view: 'pattern',
          loading: false,
          'exportOpts.title': `拼豆图纸_${result.size}x${result.size}`,
        });
        wx.pageScrollTo({ scrollTop: 0, duration: 0 });
      })
      .catch((err) => {
        this.setData({ loading: false });
        api.toast(err.message);
      });
  },

  backToConfig() { this.setData({ step: 'config', result: null }); },
  onView(e) {
    const view = e.currentTarget.dataset.view;
    this.setData({ view });
  },
  onToggleCodes() { this.setData({ showCodes: !this.data.showCodes }); },

  openMaterials() { this.setData({ showMaterials: true }); },
  closeMaterials() { this.setData({ showMaterials: false }); },

  /* ---------- 编辑 / 导出 ---------- */

  editInBoard() {
    const { result, codes, hexes } = this.data;
    if (!result) return;
    wx.setStorageSync('pindou-board-draft', {
      size: result.size,
      codes,
      hexes,
      usage: result.usage,
      title: this.data.exportOpts.title,
    });
    wx.navigateTo({ url: '/pages/board/board?mode=edit' });
  },

  /** 导出时把图纸保存为作品：同一张图纸只创建一次，重复导出只同步标题 */
  ensureWorkSaved() {
    const { result, codes, exportOpts } = this.data;
    if (!result) return Promise.resolve(null);
    const title = exportOpts.title || `拼豆图纸_${result.size}x${result.size}`;
    if (this._savedWorkId) {
      if (this._savedTitle === title) return Promise.resolve(this._savedWorkId);
      return api.put(`/api/works/${this._savedWorkId}`, { title }).then(() => {
        this._savedTitle = title;
        return this._savedWorkId;
      });
    }
    const grid = toGrid(result.size, (codes || []).map((c) => c || null));
    return api.post('/api/works', {
      kind: 'work',
      title,
      payload: {
        size: result.size,
        grid,
        usage: result.usage,
        total_beads: result.total_beads,
        color_count: result.color_count,
      },
    }).then((res) => {
      this._savedWorkId = res.id;
      this._savedTitle = title;
      return res.id;
    });
  },

  openExport() {
    this.setData({ showExport: true });
  },
  closeExport() { this.setData({ showExport: false }); },
  onExportOpt(e) {
    const key = e.currentTarget.dataset.key;
    const value = e.detail && e.detail.value !== undefined ? e.detail.value : e.currentTarget.dataset.value;
    this.setData({ [`exportOpts.${key}`]: value });
  },
  onExportTitle(e) { this.setData({ 'exportOpts.title': e.detail.value }); },
  onQuality(e) { this.setData({ 'exportOpts.quality': e.currentTarget.dataset.value }); },
  onSort(e) { this.setData({ 'exportOpts.sortBy': e.currentTarget.dataset.value }); },
  onGridColor(e) { this.setData({ 'exportOpts.gridColor': e.currentTarget.dataset.value }); },

  buildExport() {
    if (!this.data.result || this._exporting) return;
    this._exporting = true;
    wx.showLoading({ title: '生成中', mask: true });
    const query = wx.createSelectorQuery();
    query.select('#exportCanvas').fields({ node: true, size: true }).exec((res) => {
      const canvas = res[0] && res[0].node;
      if (!canvas) {
        this._exporting = false;
        wx.hideLoading();
        api.toast('画布初始化失败');
        return;
      }
      exportPattern(canvas, {
        size: this.data.result.size,
        codes: this.data.codes,
        hexes: this.data.hexes,
        usage: this.data.result.usage,
        title: this.data.exportOpts.title,
        showName: this.data.exportOpts.showName,
        quality: this.data.exportOpts.quality,
        gridColor: this.data.exportOpts.gridColor,
        sortBy: this.data.exportOpts.sortBy,
        flipH: this.data.exportOpts.flipH,
        flipV: this.data.exportOpts.flipV,
      })
        .then((path) => {
          this._exporting = false;
          this.setData({ previewPath: path, showExport: false, showPreview: true });
          wx.hideLoading();
          // 保存失败不影响已生成的导出预览，单独提示
          return this.ensureWorkSaved().catch(() => {
            api.toast('导出已生成，但保存到作品失败');
          });
        })
        .catch((err) => {
          this._exporting = false;
          wx.hideLoading();
          api.toast(err.message);
        });
    });
  },

  closePreview() { this.setData({ showPreview: false }); },
  saveToAlbum() {
    if (!this.data.previewPath) return;
    wx.saveImageToPhotosAlbum({
      filePath: this.data.previewPath,
      success: () => wx.showToast({ title: '已保存到相册' }),
      fail: () => wx.showToast({ title: '保存失败，检查相册权限', icon: 'none' }),
    });
  },
  previewImage() {
    if (!this.data.previewPath) return;
    wx.previewImage({ urls: [this.data.previewPath] });
  },
});
