const app = getApp();
const SIZE = 29;
const PALETTE = [
  { code: "H7", hex: "#222222" }, { code: "H2", hex: "#FFFFFF" },
  { code: "F2", hex: "#E5484D" }, { code: "A1", hex: "#F9F0CD" },
  { code: "B2", hex: "#F5C542" }, { code: "C2", hex: "#30A46C" },
  { code: "D2", hex: "#3E63DD" }, { code: "E2", hex: "#8E4EC6" },
  { code: "F5", hex: "#E93D82" }, { code: "G2", hex: "#F76B15" },
  { code: "H4", hex: "#8D6E63" }, { code: "D5", hex: "#7CC4FF" },
];
Page({
  data: { palette: PALETTE, current: "H7", cells: [] },
  onLoad() { this.onClear(); },
  onClear() {
    const cells = Array.from({ length: SIZE * SIZE }, (_, i) => ({ id: i, code: "", hex: "#ffffff" }));
    this.setData({ cells });
  },
  onColor(e) { this.setData({ current: e.currentTarget.dataset.code }); },
  onCell(e) { this.paint(e.currentTarget.dataset.index); },
  paint(index) {
    const color = PALETTE.find((c) => c.code === this.data.current);
    this.setData({ [`cells[${index}]`]: { id: index, code: this.data.current, hex: color ? color.hex : "#ffffff" } });
  },
  onSave() {
    const grid = [];
    const counts = {};
    for (let r = 0; r < SIZE; r++) {
      const row = [];
      for (let c = 0; c < SIZE; c++) {
        const code = this.data.cells[r * SIZE + c].code || null;
        row.push(code);
        if (code) counts[code] = (counts[code] || 0) + 1;
      }
      grid.push(row);
    }
    const usage = Object.entries(counts).map(([code, count]) => ({
      code, count, packs: Math.ceil(count / 1000),
      hex: (PALETTE.find((p) => p.code === code) || {}).hex || "#ffffff",
    }));
    wx.request({
      url: app.globalData.apiBase + "/api/works", method: "POST",
      data: { kind: "work", title: "画板作品", payload: {
        size: SIZE, grid, usage,
        total_beads: usage.reduce((s, u) => s + u.count, 0), color_count: usage.length,
      } },
      success: () => wx.showToast({ title: "已保存" }),
    });
  },
});
