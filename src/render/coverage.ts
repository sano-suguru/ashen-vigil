// 切り口は折れ線と四角だけ。輪郭ごとに始点まで閉じ、重なりは nonzero で塗る。
export class MaskPath {
  readonly loops: number[][] = [];

  moveTo(x: number, y: number): void { this.loops.push([x, y]); }
  lineTo(x: number, y: number): void { this.loops[this.loops.length - 1].push(x, y); }
  rect(x: number, y: number, w: number, h: number): void {
    this.loops.push([x, y, x + w, y, x + w, y + h, x, y + h]);
  }
}

interface Edge { x: number; y: number; end: number; slope: number; turn: number; at: number }
type Matrix = Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>;

/** 画像の矩形にかかる切り口の被覆率。画面の色もフラグも読み戻さない。 */
export class Coverage {
  private pixels = new Uint8Array(0);
  private corners = new Uint8Array(0);
  private row = new Float32Array(0);
  private w = 0;
  private h = 0;

  begin(w: number, h: number): void {
    this.w = w;
    this.h = h;
    if (this.pixels.length < w * h) this.pixels = new Uint8Array(w * h);
    if (this.corners.length < w) this.corners = new Uint8Array(w);
    if (this.row.length < w + 2) this.row = new Float32Array(w + 2);
    this.pixels.fill(255, 0, w * h);
  }

  clip(path: MaskPath, m: Matrix, ox: number, oy: number): void {
    const edges: Edge[] = [];
    for (const loop of path.loops) {
      // 以前の切り口に合わせ、斜辺のある輪郭の高さは 1/4 ピクセルに揃える。
      const rect = loop.length === 8 && !m.b && !m.c &&
        loop[0] === loop[6] && loop[2] === loop[4] && loop[1] === loop[3] && loop[5] === loop[7];
      let x = 0, y = 0;
      for (let i = -2; i < loop.length; i += 2) {
        const j = i < 0 ? loop.length - 2 : i;
        const u = loop[j], v = loop[j + 1];
        const nx = m.a * u + m.c * v + m.e - ox, dy = m.b * u + m.d * v + m.f - oy;
        const ny = rect ? dy : Math.round(dy * 4) / 4;
        if (i >= 0 && ny !== y) {
          edges.push({ x, y, end: ny, slope: (nx - x) / (ny - y), turn: ny > y ? 1 : -1, at: 0 });
        }
        x = nx; y = ny;
      }
    }

    // 横は交点までの長さ、縦は一行を16等分して数える。奥の壁と狭間が重なる所も一度だけ塗る。
    const samples = 16, active: Edge[] = [], { w, h, row, pixels, corners } = this;
    for (let y = 0; y < h; y++) {
      corners.fill(0, 0, w);
      row.fill(0, 0, w + 2);
      for (let s = 0; s < samples; s++) {
        const py = y + (s + 0.5) / samples;
        active.length = 0;
        for (const e of edges) {
          if ((py < e.y) === (py < e.end)) continue;
          e.at = e.x + (py - e.y) * e.slope;
          // 斜辺と行の上下端の交点にいちばん近い角を挟む2 ピクセル。浅い斜面は隣のピクセルもかすめる。
          if (e.slope && (s === 0 || s === samples - 1)) {
            const x = Math.round(e.x + (y + (s ? 1 : 0) - e.y) * e.slope);
            if (x >= 0 && x < w) corners[x] = 1;
            if (x > 0 && x <= w) corners[x - 1] = 1;
          }
          active.push(e);
        }
        active.sort((a, b) => a.at - b.at);
        let turn = 0, left = 0;
        for (const e of active) {
          if (!turn) left = Math.max(0, e.at);
          turn += e.turn;
          if (turn) continue;
          const right = Math.min(w, e.at);
          if (left >= right) continue;
          // 区間の両端に増減だけを記し、最後に一度だけ横に足し合わせる。
          const l = Math.floor(left), r = Math.floor(right);
          row[l] += 1 - (left - l);
          row[l + 1] += left - l;
          row[r] -= 1 - (right - r);
          row[r + 1] -= right - r;
        }
      }
      let total = 0;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        total += row[x];
        // 以前の切り抜きと同じく、角だけをかすめる 8/255 以下の端数で地面や人物のフラグを汚さない。
        const area = total * 256 / samples;
        let a = Math.max(0, Math.min(255, Math.round(area)));
        if (corners[x]) {
          if (Math.floor(area) <= 8) a = 0;
          else if (Math.floor(256 - area) <= 8) a = 255;
        }
        pixels[i] = Math.round(pixels[i] * a / 255);
      }
    }
  }

  upload(gl: WebGL2RenderingContext, tex: WebGLTexture): void {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, this.w, this.h, 0, gl.RED, gl.UNSIGNED_BYTE, this.pixels);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
}
