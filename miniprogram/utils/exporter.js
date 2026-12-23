/** 图纸导出：在离屏 canvas 上按参考样式画「带坐标尺 + 色号 + 色号表」的图纸图。 */

const QUALITY = { high: 36, mid: 26, low: 18 };
const YELLOW = '#FFD60A';
const INK = '#17181A';
const MAX_CANVAS = 4096; // 部分机型 canvas 单边超过 4096 会导出失败
const LEGEND_BOX_W = 104;
const LEGEND_BOX_H = 64;
const LEGEND_GAP = 12;
const LEGEND_ROW_H = 90;

function labelStep(cell) {
  // 格子太小就每 5 格标一次数字，避免数字挤成一团
  return cell >= 12 ? 1 : 5;
}

function isDarkColor(hex) {
  const rgb = (hex || '#ffffff').replace('#', '');
  const r = parseInt(rgb.slice(0, 2), 16) || 0;
  const g = parseInt(rgb.slice(2, 4), 16) || 0;
  const b = parseInt(rgb.slice(4, 6), 16) || 0;
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}

function legendPerRow(contentW) {
  return Math.max(1, Math.floor((contentW + LEGEND_GAP) / (LEGEND_BOX_W + LEGEND_GAP)));
}

function drawRuler(ctx, x, y, length, cell, size, horizontal, axis) {
  ctx.fillStyle = YELLOW;
  if (horizontal) ctx.fillRect(x, y, length, axis);
  else ctx.fillRect(x, y, axis, length);
  ctx.fillStyle = '#3A2B00';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.max(9, Math.min(15, Math.round(cell * 0.5)))}px sans-serif`;
  const step = labelStep(cell);
  for (let i = 0; i < size; i++) {
    if ((i + 1) % step !== 0 && i !== 0) continue;
    const label = String(i + 1);
    if (horizontal) ctx.fillText(label, x + i * cell + cell / 2, y + axis / 2);
    else ctx.fillText(label, x + axis / 2, y + i * cell + cell / 2);
  }
}

function drawLegend(ctx, x, y, width, usage, sortBy) {
  const sorted = usage.slice().sort((a, b) => (sortBy === 'count' ? b.count - a.count : a.code.localeCompare(b.code)));
  const perRow = legendPerRow(width);
  sorted.forEach((u, i) => {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    const bx = x + col * (LEGEND_BOX_W + LEGEND_GAP);
    const by = y + row * LEGEND_ROW_H;
    ctx.fillStyle = u.hex || '#fff';
    ctx.fillRect(bx, by, LEGEND_BOX_W, LEGEND_BOX_H);
    ctx.strokeStyle = 'rgba(0,0,0,.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, LEGEND_BOX_W - 1, LEGEND_BOX_H - 1);
    // 色号文字自动反色，深色块上看得清
    ctx.fillStyle = isDarkColor(u.hex) ? 'rgba(255,255,255,.92)' : 'rgba(0,0,0,.7)';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(u.code, bx + LEGEND_BOX_W / 2, by + LEGEND_BOX_H / 2 - 6);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.font = '14px sans-serif';
    ctx.fillText(String(u.count), bx + LEGEND_BOX_W / 2, by + LEGEND_BOX_H + 13);
  });
}

/**
 * @param canvas 页面里 <canvas type="2d"> 的 node
 * @param opts { size, hexes, codes, usage, title, showName, quality, gridColor, sortBy, flipH, flipV }
 * @returns Promise<string> 临时图片路径
 */
function exportPattern(canvas, opts) {
  const size = opts.size;
  const pad = 36;
  const titleH = opts.showName === false ? 0 : 72;
  const usage = opts.usage || [];
  const footerH = 44;
  const baseCell = QUALITY[opts.quality] || QUALITY.high;

  // 大尺寸 / 多颜色时逐步降低格子像素，保证画布不超过平台上限，而不是丢掉色号表
  let cell = baseCell;
  let ruler;
  let gridW;
  let contentW;
  let W;
  let H;
  for (;;) {
    ruler = Math.max(30, Math.round(cell * 1.05));
    gridW = size * cell;
    contentW = gridW + ruler * 2;
    W = contentW + pad * 2;
    const legendRows = Math.ceil(usage.length / legendPerRow(contentW));
    const legendH = legendRows * LEGEND_ROW_H + 48;
    H = pad + titleH + ruler + gridW + ruler + legendH + footerH;
    if ((W <= MAX_CANVAS && H <= MAX_CANVAS) || cell <= 12) break;
    cell -= 2;
  }

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const ox = pad + ruler;
  const oy = pad + titleH + ruler;

  if (titleH) {
    ctx.fillStyle = INK;
    ctx.font = 'bold 32px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.title || '拼豆图纸', pad, pad + titleH / 2 - 6);
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${size} × ${size} · ${usage.length} 色`, W - pad, pad + titleH / 2 - 6);
    ctx.textAlign = 'left';
  }

  // 四边坐标尺
  drawRuler(ctx, ox, oy - ruler, gridW, cell, size, true, ruler);
  drawRuler(ctx, ox, oy + gridW, gridW, cell, size, true, ruler);
  drawRuler(ctx, ox - ruler, oy, gridW, cell, size, false, ruler);
  drawRuler(ctx, ox + gridW, oy, gridW, cell, size, false, ruler);

  // 色块
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const srcR = opts.flipV ? size - 1 - r : r;
      const srcC = opts.flipH ? size - 1 - c : c;
      const i = srcR * size + srcC;
      const hex = opts.hexes[i];
      const x = ox + c * cell;
      const y = oy + r * cell;
      ctx.fillStyle = hex || '#ffffff';
      ctx.fillRect(x, y, cell, cell);
      // 单格浅线
      ctx.strokeStyle = 'rgba(0,0,0,.10)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }

  // 5 格虚线 / 10 格实线
  const dark = opts.gridColor !== 'light';
  for (let i = 0; i <= size; i++) {
    const x = ox + i * cell;
    const y = oy + i * cell;
    const major = i === 0 || i === size || i % 10 === 0;
    const mid = i % 5 === 0;
    if (!major && !mid) continue;
    ctx.beginPath();
    ctx.setLineDash(major ? [] : [cell * 0.32, cell * 0.24]);
    ctx.strokeStyle = major ? (dark ? 'rgba(0,0,0,.62)' : 'rgba(0,0,0,.32)')
      : (dark ? 'rgba(0,0,0,.38)' : 'rgba(0,0,0,.2)');
    ctx.lineWidth = major ? 2 : 1;
    ctx.moveTo(x, oy);
    ctx.lineTo(x, oy + gridW);
    ctx.moveTo(ox, y);
    ctx.lineTo(ox + gridW, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 色号文字（深色格子用浅色字，避免黑底黑字看不见）
  if (cell >= 20) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(cell * 0.36)}px sans-serif`;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const srcR = opts.flipV ? size - 1 - r : r;
        const srcC = opts.flipH ? size - 1 - c : c;
        const i = srcR * size + srcC;
        const code = opts.codes[i];
        if (!code) continue;
        ctx.fillStyle = isDarkColor(opts.hexes[i]) ? 'rgba(255,255,255,.78)' : 'rgba(0,0,0,.66)';
        ctx.fillText(code, ox + c * cell + cell / 2, oy + r * cell + cell / 2);
      }
    }
  }

  // 底部色号表（完整绘制，不再按固定高度截断）
  const legendY = oy + gridW + ruler + 28;
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`材料清单 · 共 ${usage.length} 色`, pad, legendY - 22);
  drawLegend(ctx, pad, legendY + 14, contentW, usage, opts.sortBy);

  // 页脚
  ctx.fillStyle = 'rgba(0,0,0,.38)';
  ctx.font = '18px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(opts.brand || '拼豆助手 · MARD 色号', pad, H - 16);
  ctx.textAlign = 'right';
  ctx.fillText(new Date().toLocaleDateString('zh-CN'), W - pad, H - 16);

  return new Promise((resolve, reject) => {
    wx.canvasToTempFilePath({
      canvas,
      x: 0,
      y: 0,
      width: W,
      height: H,
      destWidth: W,
      destHeight: H,
      success: (res) => resolve(res.tempFilePath),
      fail: () => reject(new Error('导出图片失败')),
    });
  });
}

module.exports = { exportPattern, QUALITY };
