/** 图纸数据的小工具：色号/颜色/用量互转，列表页与详情页共用。 */

const PACK_SIZE = 1000; // 市售单色补豆包常见规格（颗/包）

/** 后端 /api/pattern 的返回 → 组件需要的扁平数组 */
function fromPatternResult(result) {
  const hexByCode = {};
  (result.usage || []).forEach((u) => { hexByCode[u.code] = u.hex; });
  const codes = [];
  const hexes = [];
  (result.grid || []).forEach((row) => row.forEach((code) => {
    codes.push(code || '');
    hexes.push(code ? (hexByCode[code] || '#ffffff') : '');
  }));
  return { size: result.size, codes, hexes };
}

/** 作品 payload（{size, grid, usage}）→ 扁平数组 */
function fromPayload(payload) {
  const hexByCode = {};
  ((payload && payload.usage) || []).forEach((u) => { hexByCode[u.code] = u.hex; });
  const codes = [];
  const hexes = [];
  ((payload && payload.grid) || []).forEach((row) => row.forEach((code) => {
    codes.push(code || '');
    hexes.push(code ? (hexByCode[code] || '#ffffff') : '');
  }));
  return { size: (payload && payload.size) || Math.sqrt(codes.length) | 0, codes, hexes };
}

/** 扁平色号 → 二维网格（存作品用） */
function toGrid(size, flatCodes) {
  const grid = [];
  for (let r = 0; r < size; r++) grid.push(flatCodes.slice(r * size, (r + 1) * size));
  return grid;
}

/** 二维网格 + 颜色映射 → 用量清单（按颗数倒序） */
function usageOf(grid, hexByCode) {
  const counts = {};
  grid.forEach((row) => row.forEach((code) => { if (code) counts[code] = (counts[code] || 0) + 1; }));
  return Object.keys(counts)
    .map((code) => ({
      code,
      count: counts[code],
      packs: Math.ceil(counts[code] / PACK_SIZE),
      hex: (hexByCode && hexByCode[code]) || '#ffffff',
    }))
    .sort((a, b) => b.count - a.count);
}

/** 用量清单 → 色号:颜色 映射 */
function hexMapOf(usage) {
  const map = {};
  (usage || []).forEach((u) => { if (u && u.code) map[u.code] = u.hex; });
  return map;
}

/** 色块条：取前 n 个颜色的 hex，用于材料清单的彩色条 */
function stripOf(usage, n) {
  return (usage || []).slice(0, n || usage.length).map((u) => u.hex);
}

function relTime(ts) {
  if (!ts) return '';
  const diff = Date.now() / 1000 - ts;
  if (diff < 60) return '刚刚';
  if (diff < 3600) return Math.floor(diff / 60) + ' 分钟前';
  if (diff < 86400) return Math.floor(diff / 3600) + ' 小时前';
  if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' 天前';
  const d = new Date(ts * 1000);
  return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
}

module.exports = {
  PACK_SIZE,
  fromPatternResult,
  fromPayload,
  toGrid,
  usageOf,
  hexMapOf,
  stripOf,
  relTime,
};
