const app = getApp();
const api = require('../../utils/api');
const { exportPattern } = require('../../utils/exporter');
const { toGrid, usageOf } = require('../../utils/grid');

const TOOLS = [
  { id: 'move', label: '移动' },
  { id: 'brush', label: '画笔' },
  { id: 'eraser', label: '擦除' },
  { id: 'fill', label: '填充' },
  { id: 'picker', label: '取色' },
];

// 画板顶部常用色：黑、白、灰、红、橙、黄、绿、蓝、紫、粉、棕、肤色等 16 色
const QUICK_CODES = ['H7', 'H2', 'H3', 'F2', 'G6', 'A5', 'B2', 'B5',
  'C4', 'C6', 'C8', 'D6', 'E12', 'E5', 'G14', 'A1'];

Page({
  data: {
    mode: 'blank',
    size: 50,
    codes: [],
    hexes: [],
    tools: TOOLS,
    tool: 'brush',
    showCodes: true,
    showGrid: true,
    brush: { code: 'H7', hex: '#222222' },
    palette: [],
    paletteAll: [],
    showPalette: false,
    showExport: false,
    exportOpts: {
      quality: 'high',
      showName: true,
      title: '画板作品',
      gridColor: 'dark',
      sortBy: 'count',
      flipH: false,
      flipV: false,
    },
    previewPath: '',
    showPreview: false,
    saving: false,
    dirty: false,
  },

  onLoad(options) {
    const mode = options.mode || 'blank';
    const palette = app.globalData.palette;
    if (palette) this.applyPalette(palette);
    else api.get('/api/palette').then((res) => {
      app.globalData.palette = res;
      this.applyPalette(res);
    }).catch(() => {});

    if (mode === 'edit') {
      const draft = wx.getStorageSync('pindou-board-draft');
      if (draft && draft.codes && draft.codes.length) {
        const draftSize = draft.size || Math.round(Math.sqrt(draft.codes.length)) || 50;
        this.setData({
          mode,
          size: draftSize,
          codes: draft.codes,
          hexes: draft.hexes || [],
          'exportOpts.title': draft.title || `拼豆图纸_${draftSize}x${draftSize}`,
        });
        return;
      }
    }
    const size = 50;
    this.setData({
      mode,
      size,
      codes: new Array(size * size).fill(''),
      hexes: new Array(size * size).fill(''),
      'exportOpts.title': `画板作品_${size}x${size}`,
    });
  },

  applyPalette(res) {
    const sets = (res && res.sets) || [];
    const all = sets[0] || { colors: [] };
    const colors = all.colors || [];
    const byCode = {};
    colors.forEach((c) => { byCode[c.code] = c; });
    let quick = QUICK_CODES.map((code) => byCode[code]).filter(Boolean);
    if (quick.length < 12) quick = colors.slice(0, 16);
    this.setData({ paletteAll: colors, palette: quick });
    // 默认选黑色画笔，和参考里的画板一致
    const first = byCode.H7 || quick[0];
    if (first) this.setData({ brush: { code: first.code, hex: first.hex } });
  },

  /* ---------- 画布 ---------- */
  onGridChange() { this.setData({ dirty: true }); },
  onPickColor(e) {
    const { code, hex } = e.detail;
    if (!code) return;
    this.setData({ brush: { code, hex }, tool: 'brush' });
  },
  onTool(e) {
    this.setData({ tool: e.currentTarget.dataset.tool });
  },
  onBrush(e) {
    const item = this.data.palette[e.currentTarget.dataset.index];
    this.setData({ brush: item, tool: 'brush' });
  },
  openPalette() { this.setData({ showPalette: true }); },
  closePalette() { this.setData({ showPalette: false }); },
  onPalettePick(e) {
    const item = this.data.paletteAll[e.currentTarget.dataset.index];
    this.setData({ brush: item, tool: 'brush', showPalette: false });
  },

  toggleGrid() { this.setData({ showGrid: !this.data.showGrid }); },
  toggleCodes() { this.setData({ showCodes: !this.data.showCodes }); },
  resetView() {
    const grid = this.selectComponent('#grid');
    if (grid) grid.resetView();
  },
  undo() {
    const grid = this.selectComponent('#grid');
    if (grid && grid.undo()) this.setData({ dirty: true });
  },
  redo() {
    const grid = this.selectComponent('#grid');
    if (grid && grid.redo()) this.setData({ dirty: true });
  },

  /* ---------- 保存 / 导出 ---------- */
  currentData() {
    const grid = this.selectComponent('#grid');
    const codes = grid ? grid.getFlatCodes() : this.data.codes.map((c) => c || '');
    const hexes = grid ? grid.getFlatHexes() : this.data.hexes;
    const size = this.data.size;
    const grid2d = toGrid(size, codes.map((c) => c || null));
    const usage = usageOf(grid2d, this.hexMapOf(hexes, codes));
    return { codes, hexes, grid: grid2d, usage };
  },

  /** 组件里的颜色按格子存，这里按色号取一份代表色给用量清单 */
  hexMapOf(hexes, codes) {
    const map = {};
    (codes || []).forEach((code, i) => {
      if (code && !map[code]) map[code] = hexes[i];
    });
    return map;
  },

  onSave() {
    if (this.data.saving) return;
    const { grid, usage } = this.currentData();
    if (!usage.length) {
      api.toast('画布还是空的，先画点东西吧');
      return;
    }
    this.setData({ saving: true });
    api.post('/api/works', {
      kind: 'work',
      title: this.data.exportOpts.title || '画板作品',
      payload: {
        size: this.data.size,
        grid,
        usage,
        total_beads: usage.reduce((s, u) => s + u.count, 0),
        color_count: usage.length,
      },
    })
      .then(() => {
        this.setData({ saving: false, dirty: false });
        wx.showToast({ title: '已保存到作品' });
      })
      .catch((err) => {
        this.setData({ saving: false });
        api.toast(err.message);
      });
  },

  openExport() { this.setData({ showExport: true }); },
  closeExport() { this.setData({ showExport: false }); },
  onExportOpt(e) {
    const key = e.currentTarget.dataset.key;
    this.setData({ [`exportOpts.${key}`]: e.detail.value });
  },
  onExportTitle(e) { this.setData({ 'exportOpts.title': e.detail.value }); },
  onQuality(e) { this.setData({ 'exportOpts.quality': e.currentTarget.dataset.value }); },
  onSort(e) { this.setData({ 'exportOpts.sortBy': e.currentTarget.dataset.value }); },
  onGridColor(e) { this.setData({ 'exportOpts.gridColor': e.currentTarget.dataset.value }); },

  buildExport() {
    const { codes, hexes, usage } = this.currentData();
    if (!usage.length) {
      api.toast('画布还是空的');
      return;
    }
    if (this._exporting) return;
    this._exporting = true;
    wx.showLoading({ title: '生成中', mask: true });
    wx.createSelectorQuery()
      .select('#exportCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        const canvas = res[0] && res[0].node;
        if (!canvas) {
          this._exporting = false;
          wx.hideLoading();
          api.toast('画布初始化失败');
          return;
        }
        exportPattern(canvas, {
          size: this.data.size,
          codes,
          hexes,
          usage,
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
            wx.hideLoading();
            this.setData({ previewPath: path, showExport: false, showPreview: true });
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
  noop() {},
});
