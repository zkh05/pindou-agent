/** 拼豆网格画布：统一负责「画格子 + 坐标尺 + 缩放平移 + 画笔」，
 *  图纸预览、作品详情、画板编辑三处复用同一套渲染，避免各页各写一遍。 */

const RULER = 22; // 坐标尺宽度（css px）
const MIN_CELL = 4; // 最小每格像素
const MAX_CELL = 46; // 最大每格像素

Component({
  properties: {
    size: { type: Number, value: 0 },
    codes: {
      type: Array,
      value: [],
      observer() { this.loadData(); },
    },
    hexes: {
      type: Array,
      value: [],
      observer() { if (!this._strokeActive) this.loadData(); },
    },
    editable: { type: Boolean, value: false },
    tool: { type: String, value: 'move' },
    brush: { type: Object, value: null },
    showCodes: {
      type: Boolean,
      value: true,
      observer() { this.redraw(); },
    },
    showGrid: {
      type: Boolean,
      value: true,
      observer() { this.redraw(); },
    },
  },

  lifetimes: {
    attached() {
      this.history = [];
      this.future = [];
    },
    ready() {
      this.setup();
    },
    detached() {
      this.canvas = null;
    },
  },

  methods: {
    setup() {
      this.createSelectorQuery()
        .select('#gridCanvas')
        .fields({ node: true, size: true, rect: true })
        .exec((res) => {
          const info = res && res[0];
          if (!info || !info.node) return;
          this.canvas = info.node;
          this.ctx = info.node.getContext('2d');
          this.dpr = (wx.getWindowInfo && wx.getWindowInfo().pixelRatio) || 2;
          this.vw = info.width;
          this.vh = info.height;
          info.node.width = Math.round(info.width * this.dpr);
          info.node.height = Math.round(info.height * this.dpr);
          this.loadData(true);
          this.triggerEvent('ready', { size: this.size });
        });
    },

    /** 弹层/切页后画布真实尺寸可能变化，重新量一次再重绘（否则会拉伸变形） */
    refresh() {
      if (!this.ctx) return;
      this.createSelectorQuery()
        .select('#gridCanvas')
        .fields({ node: true, size: true })
        .exec((res) => {
          const info = res && res[0];
          if (!info || !info.width || !info.height) return;
          if (Math.abs(info.width - this.vw) < 1 && Math.abs(info.height - this.vh) < 1) return;
          this.vw = info.width;
          this.vh = info.height;
          this.canvas.width = Math.round(info.width * this.dpr);
          this.canvas.height = Math.round(info.height * this.dpr);
          this.fit();
          this.redraw();
        });
    },

    /** 载入数据；fit=true 时按可视区域铺满并居中 */
    loadData(fit) {
      if (!this.ctx) return;
      const codes = this.properties.codes || [];
      const size = this.properties.size || Math.round(Math.sqrt(codes.length)) || 0;
      if (!size) return;
      this.size = size;
      this.flatCodes = codes.slice();
      this.flatHexes = (this.properties.hexes || []).slice();
      // 数据不满一整张网格时补齐，避免后续计算/保存出现残缺行
      const total = size * size;
      while (this.flatCodes.length < total) this.flatCodes.push('');
      while (this.flatHexes.length < total) this.flatHexes.push('');
      if (this.flatCodes.length > total) this.flatCodes.length = total;
      if (this.flatHexes.length > total) this.flatHexes.length = total;
      if (fit || !this.scale) this.fit();
      else this.clampPan();
      this.redraw();
    },

    fit() {
      // 四周都有坐标尺，所以要留出两倍宽度
      const availW = this.vw - RULER * 2;
      const availH = this.vh - RULER * 2;
      const cell = Math.max(MIN_CELL, Math.min(availW, availH) / this.size);
      this.scale = cell;
      this.clampPan();
    },

    clampPan() {
      const gridW = this.size * this.scale;
      const availW = this.vw - RULER * 2;
      const availH = this.vh - RULER * 2;
      if (gridW <= availW) {
        this.ox = RULER + (availW - gridW) / 2;
      } else {
        this.ox = Math.min(RULER, Math.max(RULER + availW - gridW, this.ox || RULER));
      }
      if (gridW <= availH) {
        this.oy = RULER + (availH - gridW) / 2;
      } else {
        this.oy = Math.min(RULER, Math.max(RULER + availH - gridW, this.oy || RULER));
      }
    },

    redraw() {
      if (!this.ctx || !this.size) return;
      const ctx = this.ctx;
      const { vw, vh } = this;
      const cell = this.scale;
      const originX = this.ox;
      const originY = this.oy;
      const size = this.size;

      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, vw, vh);

      // 只画可视范围内的格子：104×104 也只需画几百个
      const c0 = Math.max(0, Math.floor((RULER - originX) / cell));
      const c1 = Math.min(size - 1, Math.ceil((vw - originX) / cell));
      const r0 = Math.max(0, Math.floor((RULER - originY) / cell));
      const r1 = Math.min(size - 1, Math.ceil((vh - originY) / cell));

      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const hex = this.flatHexes[r * size + c];
          if (!hex) continue;
          ctx.fillStyle = hex;
          ctx.fillRect(originX + c * cell, originY + r * cell, cell + 0.6, cell + 0.6);
        }
      }

      if (this.data.showGrid) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(0,0,0,.08)';
        ctx.beginPath();
        for (let c = c0; c <= c1 + 1; c++) {
          const x = Math.round(originX + c * cell) + 0.5;
          ctx.moveTo(x, originY + r0 * cell);
          ctx.lineTo(x, originY + (r1 + 1) * cell);
        }
        for (let r = r0; r <= r1 + 1; r++) {
          const y = Math.round(originY + r * cell) + 0.5;
          ctx.moveTo(originX + c0 * cell, y);
          ctx.lineTo(originX + (c1 + 1) * cell, y);
        }
        ctx.stroke();

        // 5 格虚线、10 格实线，和图纸导出一致
        const gridRight = Math.min(vw - RULER, originX + size * cell);
        const gridBottom = Math.min(vh - RULER, originY + size * cell);
        const topY = Math.max(RULER, originY);
        const leftX = Math.max(RULER, originX);
        const drawLines = (solid) => {
          ctx.beginPath();
          for (let i = 5; i < size; i += 5) {
            if ((i % 10 === 0) !== solid) continue;
            const x = Math.round(originX + i * cell) + 0.5;
            const y = Math.round(originY + i * cell) + 0.5;
            if (x > RULER && x < vw - RULER) {
              ctx.moveTo(x, topY);
              ctx.lineTo(x, gridBottom);
            }
            if (y > RULER && y < vh - RULER) {
              ctx.moveTo(leftX, y);
              ctx.lineTo(gridRight, y);
            }
          }
          ctx.stroke();
        };
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(0,0,0,.3)';
        ctx.lineWidth = 1;
        drawLines(false);
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(0,0,0,.5)';
        ctx.lineWidth = 1.5;
        drawLines(true);
        ctx.lineWidth = 1;
      }

      // 色号：格子够大才画，否则糊成一团
      if (this.data.showCodes && cell >= 15) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,.62)';
        ctx.font = `${Math.max(8, Math.min(13, Math.round(cell * 0.38)))}px sans-serif`;
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const code = this.flatCodes[r * size + c];
            if (!code) continue;
            ctx.fillText(code, originX + (c + 0.5) * cell, originY + (r + 0.5) * cell);
          }
        }
      }

      this.drawRuler();
    },

    drawRuler() {
      const ctx = this.ctx;
      const { vw, vh } = this;
      const cell = this.scale;
      const size = this.size;
      const step = cell >= 16 ? 1 : 5;

      // 四边黄色坐标尺
      ctx.fillStyle = '#FFD60A';
      ctx.fillRect(0, 0, vw, RULER);
      ctx.fillRect(0, vh - RULER, vw, RULER);
      ctx.fillRect(0, 0, RULER, vh);
      ctx.fillRect(vw - RULER, 0, RULER, vh);

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(0,0,0,.14)';
      ctx.lineWidth = 1;
      ctx.moveTo(0, RULER + 0.5);
      ctx.lineTo(vw, RULER + 0.5);
      ctx.moveTo(0, vh - RULER + 0.5);
      ctx.lineTo(vw, vh - RULER + 0.5);
      ctx.moveTo(RULER + 0.5, 0);
      ctx.lineTo(RULER + 0.5, vh);
      ctx.moveTo(vw - RULER + 0.5, 0);
      ctx.lineTo(vw - RULER + 0.5, vh);
      ctx.stroke();

      ctx.fillStyle = '#3A2B00';
      ctx.font = `${Math.max(8, Math.min(11, cell * 0.5))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cyTop = RULER / 2;
      const cyBottom = vh - RULER / 2;
      const cxLeft = RULER / 2;
      const cxRight = vw - RULER / 2;
      for (let i = 0; i < size; i++) {
        if ((i + 1) % step !== 0 && i !== 0) continue;
        const x = this.ox + (i + 0.5) * cell;
        const y = this.oy + (i + 0.5) * cell;
        if (x > RULER && x < vw - RULER) {
          ctx.fillText(String(i + 1), x, cyTop);
          ctx.fillText(String(i + 1), x, cyBottom);
        }
        if (y > RULER && y < vh - RULER) {
          ctx.fillText(String(i + 1), cxLeft, y);
          ctx.fillText(String(i + 1), cxRight, y);
        }
      }

      // 图纸外框
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(this.ox - 0.5, this.oy - 0.5, size * cell + 1, size * cell + 1);
    },

    pointOf(touch) {
      return { x: touch.x, y: touch.y };
    },

    cellAt(x, y) {
      const col = Math.floor((x - this.ox) / this.scale);
      const row = Math.floor((y - this.oy) / this.scale);
      if (col < 0 || row < 0 || col >= this.size || row >= this.size) return -1;
      return row * this.size + col;
    },

    pushHistory(snapshot) {
      const state = snapshot || { codes: this.flatCodes.slice(), hexes: this.flatHexes.slice() };
      this.history.push(state);
      if (this.history.length > 40) this.history.shift();
      this.future = [];
    },

    undo() {
      const state = this.history.pop();
      if (!state) return false;
      this.future.push({ codes: this.flatCodes.slice(), hexes: this.flatHexes.slice() });
      this.flatCodes = state.codes;
      this.flatHexes = state.hexes;
      this.redraw();
      this.triggerEvent('change', {});
      return true;
    },

    redo() {
      const state = this.future.pop();
      if (!state) return false;
      this.history.push({ codes: this.flatCodes.slice(), hexes: this.flatHexes.slice() });
      this.flatCodes = state.codes;
      this.flatHexes = state.hexes;
      this.redraw();
      this.triggerEvent('change', {});
      return true;
    },

    canUndo() {
      return this.history.length > 0;
    },

    resetView() {
      this.fit();
      this.redraw();
    },

    zoomBy(factor) {
      const cx = this.ox + (this.size * this.scale) / 2;
      const cy = this.oy + (this.size * this.scale) / 2;
      this.zoomAt(cx, cy, this.scale * factor);
    },

    zoomAt(px, py, nextScale) {
      const scale = Math.max(MIN_CELL, Math.min(MAX_CELL, nextScale));
      const ratio = scale / this.scale;
      this.ox = px - (px - this.ox) * ratio;
      this.oy = py - (py - this.oy) * ratio;
      this.scale = scale;
      this.clampPan();
      this.redraw();
    },

    paintCell(index) {
      if (index < 0) return false;
      const brush = this.properties.brush;
      if (this.properties.tool === 'eraser') {
        if (!this.flatCodes[index]) return false;
        this.flatCodes[index] = '';
        this.flatHexes[index] = '';
        return true;
      }
      if (!brush || !brush.code) return false;
      if (this.flatCodes[index] === brush.code) return false;
      this.flatCodes[index] = brush.code;
      this.flatHexes[index] = brush.hex;
      return true;
    },

    floodFill(index) {
      const brush = this.properties.brush;
      if (index < 0 || !brush || !brush.code) return false;
      const size = this.size;
      const target = this.flatCodes[index];
      if (target === brush.code) return false;
      const stack = [index];
      const seen = {};
      while (stack.length) {
        const i = stack.pop();
        if (seen[i]) continue;
        if (this.flatCodes[i] !== target) continue;
        seen[i] = 1;
        this.flatCodes[i] = brush.code;
        this.flatHexes[i] = brush.hex;
        const x = i % size;
        const y = (i / size) | 0;
        if (x > 0) stack.push(i - 1);
        if (x < size - 1) stack.push(i + 1);
        if (y > 0) stack.push(i - size);
        if (y < size - 1) stack.push(i + size);
      }
      return true;
    },

    onTouchStart(e) {
      const touches = e.touches || [];
      if (touches.length >= 2) {
        // 双指缩放开始：结束当前笔画，并屏蔽剩余单指的拖动/涂色
        this.pinch = {
          dist: this.distance(touches[0], touches[1]),
          scale: this.scale,
          ox: this.ox,
          oy: this.oy,
        };
        this.drag = null;
        this._suppressPaint = true;
        const changed = this._strokeChanged;
        this._strokeActive = false;
        this._strokeChanged = false;
        this._strokeBefore = null;
        if (changed) this.triggerEvent('change', {});
        return;
      }
      this._suppressPaint = false;
      const p = this.pointOf(touches[0]);
      const tool = this.properties.tool;

      if (!this.properties.editable || tool === 'move') {
        this.drag = { x: p.x, y: p.y, ox: this.ox, oy: this.oy };
        return;
      }
      const index = this.cellAt(p.x, p.y);
      if (tool === 'picker') {
        if (index < 0) return;
        this.triggerEvent('pick', {
          index,
          code: this.flatCodes[index],
          hex: this.flatHexes[index],
        });
        return;
      }
      // 记录落笔前的快照，只有真的改动了才压入历史，避免撤销出现“空步”
      this._strokeBefore = { codes: this.flatCodes.slice(), hexes: this.flatHexes.slice() };
      this._strokeChanged = false;
      this._strokeActive = true;
      if (tool === 'fill') {
        if (this.floodFill(index)) {
          this.pushHistory(this._strokeBefore);
          this._strokeChanged = true;
          this.redraw();
        }
        this.lastIndex = index;
        return;
      }
      if (this.paintCell(index)) {
        this.pushHistory(this._strokeBefore);
        this._strokeChanged = true;
        this.redraw();
      }
      this.lastIndex = index;
    },

    onTouchMove(e) {
      const touches = e.touches || [];
      if (touches.length >= 2 && this.pinch) {
        const dist = this.distance(touches[0], touches[1]);
        const center = {
          x: (touches[0].x + touches[1].x) / 2,
          y: (touches[0].y + touches[1].y) / 2,
        };
        const nextScale = Math.max(MIN_CELL, Math.min(MAX_CELL, this.pinch.scale * (dist / this.pinch.dist)));
        const ratio = nextScale / this.pinch.scale;
        this.scale = nextScale;
        this.ox = center.x - (center.x - this.pinch.ox) * ratio;
        this.oy = center.y - (center.y - this.pinch.oy) * ratio;
        this.clampPan();
        this.redraw();
        return;
      }
      if (this._suppressPaint) return;
      if (!touches.length) return;
      const p = this.pointOf(touches[0]);
      const tool = this.properties.tool;

      if (this.drag && (!this.properties.editable || tool === 'move')) {
        this.ox = this.drag.ox + (p.x - this.drag.x);
        this.oy = this.drag.oy + (p.y - this.drag.y);
        this.clampPan();
        this.redraw();
        return;
      }
      if (!this.properties.editable || (tool !== 'brush' && tool !== 'eraser')) return;
      const index = this.cellAt(p.x, p.y);
      if (index === this.lastIndex) return;
      this.lastIndex = index;
      if (this.paintCell(index)) {
        if (!this._strokeChanged) {
          this.pushHistory(this._strokeBefore);
          this._strokeChanged = true;
        }
        this.redraw();
      }
    },

    onTouchEnd(e) {
      // 双指缩放后先抬起一根手指时，保持屏蔽，直到所有手指都离开屏幕
      const remaining = e && e.touches ? e.touches.length : 0;
      if (remaining > 0) return;
      const changed = this._strokeChanged;
      this.pinch = null;
      this.drag = null;
      this._suppressPaint = false;
      this._strokeActive = false;
      this._strokeChanged = false;
      this._strokeBefore = null;
      this.lastIndex = -1;
      if (changed) this.triggerEvent('change', {});
    },

    distance(a, b) {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      return Math.sqrt(dx * dx + dy * dy) || 1;
    },

    getFlatCodes() {
      return (this.flatCodes || []).slice();
    },

    getFlatHexes() {
      return (this.flatHexes || []).slice();
    },

    setFlatCodes(codes, hexes) {
      this.flatCodes = codes.slice();
      this.flatHexes = (hexes || []).slice();
      this.redraw();
    },
  },
});
