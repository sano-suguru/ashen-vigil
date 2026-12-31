// 体力と気力の器。血の玉と、油の灯。量は水位で、傷を負った分は遅れて引く水面で、護りは玉を巻く光の帯で見せる。
import { noise, Pix, T, tone } from './draw';
import { DOCK } from './pixelart';

const N = DOCK.r * 2 + 4, C = N / 2 - 0.5, R = DOCK.r - 3;
export class Vessel {
  readonly canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private key = '';
  private clock = 0;
  /** 気力の灯につける目印。0で消す。 */
  mark = 0;
  private frame: Pix;
  constructor(private kind: 'blood' | 'lamp') { this.canvas.width = this.canvas.height = N; this.canvas.className = `vessel ${kind}`; this.ctx = this.canvas.getContext('2d')!; this.frame = kind === 'blood' ? cage() : lantern(); }
  /** k は今の量、late は遅れて引く量、ward は護り、low は危ない時の脈打ち。 */
  draw(dt: number, k: number, late: number, ward = 0, low = false, drain = -1, paused = false, clot = 0): void {
    this.clock += dt; const f = Math.floor(this.clock * 7), key = `${f}:${(k * 60) | 0}:${(late * 60) | 0}:${(ward * 30) | 0}:${low}:${drain}:${paused}:${clot}:${this.mark}:${k >= this.mark}`; if (key === this.key) return; this.key = key;
    const p = new Pix(N), blood = this.kind === 'blood', t = blood ? T.blood : T.blue, pulse = low ? 0.5 + Math.sin(f * 0.9) * 0.5 : 0, lv = (q: number): number => C + R - q * R * 2;
    p.fill(0, 0, N, N, (x, y) => {
      const u = (x - C) / R, v = (y - C) / R, d = Math.hypot(u, v); if (d > 1) return -1;
      const wave = Math.sin(x * 0.42 + f * 0.7) * 0.9 + Math.sin(x * 0.23 - f * 0.45) * 0.7, top = lv(k) + (k > 0.01 && k < 0.99 ? wave : 0), lag = lv(late) + wave * 0.6;
      if (y >= top && k > 0) { const swirl = noise((x + Math.floor(Math.sin(y * 0.3 + f * 0.3) * 3)) >> 2, (y - f) >> 2, 4) * 0.24, edge = y < top + 1.4; return edge ? t[0] : tone(t, 0.26 + (y - C) * 0.012 + d * d * 0.34 + (swirl - 0.12) - pulse * 0.2 - (u < -0.2 && v < 0.2 && d < 0.8 ? 0.1 : 0), x, y, 0.5); }
      if (clot>0 && y>=lv(Math.min(1,k+clot))) {
        // 傷を負った直後の残像が引いた後も、一打で取り戻せる分だけ針目を残す。
        const seam=y-lv(Math.min(1,k+clot)), warp=(x+y)%6;
        if (seam<1 && warp<4) return 0xffe7c0;
        return warp===1 ? 0xe2b489 : warp===2 ? 0x6a3020 : 0x852c29;
      }
      if (y >= lag) return blood ? tone([0xe8c890, 0xb8905c, 0x7a5a3c], 0.3 + d * 0.5, x, y) : 0x7a8a90;
      return blood ? tone([0x3a2420, 0x261816, 0x150e0e], 0.2 + d * 0.8 - pulse * 0.4, x, y) : tone([0x24303a, 0x182028, 0x0d1216], 0.2 + d * 0.8, x, y);
    });
    if (!blood && k > 0.03) { const y = lv(k) + 2, h = 5 + k * 7 + (f % 2); if (y - h > 3) p.flame(C, y, h, 6, f * 1.3, [0xffffff, 0xd8ecf4, 0x94bcd0, 0x5a86a0, 0x365468]); }
    for (const [x, y] of [[-13, -13], [-14, -12], [-12, -14], [-15, -10], [-10, -15], [-15, -9]]) p.set(C + x, C + y, 0xf0e8e0); p.set(C + 13, C + 13, t[1]); p.set(C + 14, C + 12, t[1]);
    if (ward > 0) { const n = Math.min(1, ward) * 6.283; p.fill(0, 0, N, N, (x, y) => { const d = Math.hypot(x - C, y - C); if (d < R - 3.4 || d > R + 0.4) return -1; const a = (Math.atan2(x - C, C - y) + 6.283) % 6.283; return a < n ? ((x + y + f) % 5 === 0 ? 0xffffff : d > R - 1 ? T.holy[1] : T.holy[2]) : -1; }); }
    p.over(this.frame);
    if (!blood && this.mark > 0) notch(p, Math.min(1, this.mark), k >= this.mark);
    if (blood && drain >= 0) rubies(p, drain, paused);
    this.ctx.putImageData(p.image(), 0, 0);
  }
}
// 水面を挟む二本の真ちゅうの爪。金色で内へ伸びた時が一回分。
// 波に合わせて揺らさず、量が境を越えた時だけ爪を動かす。
function notch(p: Pix, cost: number, ready: boolean): void {
  const y = Math.round(C + R - 2 * R * cost);
  const w = Math.round(Math.sqrt(Math.max(0, R * R - (y - C) ** 2)));
  const size = ready ? 10 : 6;
  for (const side of [-1, 1]) {
    const x = Math.round(C + side * (Math.max(w, 12) + 2));
    for (let j = -3; j <= 3; j++) {
      const len = size - Math.abs(j) * 2;
      for (let i = 0; i <= len; i++) {
        const edge = !i || i >= len - 1 || Math.abs(j) === 3;
        const gold = j < 0 ? 0xfff8be : j === 0 ? 0xffd16b : 0xc78739;
        p.set(x - i * side, y + j, edge ? 0x140d09 : ready ? gold : j > 0 ? 0x7393ab : 0xc3d6ed);
      }
    }
  }
}

// 血の玉の下の留め金。真ん中の血と、護りを示す内側の輪には重ねない。
function rubies(p: Pix, amount: number, paused: boolean): void {
  for (let i = 0; i < 4; i++) {
    const x = 13 + 9 * i, y = i === 0 || i === 3 ? 46 : 50;
    const full = amount - 4 * i;
    for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) {
      const d = Math.abs(j) + Math.abs(k);
      if (d > 4) continue;
      const metal = paused ? 0x65534b : j + k < 0 ? 0xdbac6b : 0x996331;
      const on = full > 0 && (full >= 4 || k >= 2 - full);
      const red = j === 0 && k === -1 ? 0xffebbe : k < 0 ? 0xff7254 : k < 2 ? 0xd92a20 : 0x87171a;
      p.set(x + j, y + k, d === 4 ? 0x0d0908 : d === 3 ? metal : on ? red : 0x251617);
    }
  }
}

/** 血の玉を抱く鉄の籠。 */
function cage(): Pix {
  const p = new Pix(N); p.fill(0, 0, N, N, (x, y) => { const d = Math.hypot(x - C, y - C); if (d > R + 4.2 || d < R - 0.2) return -1; return d > R + 3.4 || d < R + 0.6 ? 0x0a090a : tone(T.iron, 0.42 + ((x - C + y - C) / (R * 2)) * 0.42 + (noise(x >> 1, y >> 1, 3) - 0.5) * 0.24, x, y, 0.3); });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.39; p.ball(C + Math.cos(a) * (R + 2), C + Math.sin(a) * (R + 2), 1.7, T.bronze); }
  for (const s of [-1, 1]) p.slash(C, C - R * 1.6, R * 1.7, 90 + s * 6, 90 + s * 34, 1.2, T.iron, 1); return p;
}
/** 油の灯の枠。上に傘と吊り輪、横に柱を持つので、血の玉と形でも見分けられる。 */
function lantern(): Pix {
  const p = new Pix(N); p.fill(0, 0, N, N, (x, y) => { const d = Math.hypot(x - C, y - C), X = Math.abs(x - C), post = X > R - 1 && X < R + 3.4 && y > 9 && y < N - 9; if (post) return X > R + 2.4 || X < R ? 0x0a090a : tone(T.bronze, 0.4 + (x > C ? 0.2 : 0), x, y); if (d > R + 3.4 || d < R - 0.2) return -1; return d > R + 2.6 || d < R + 0.6 ? 0x0a090a : tone(T.bronze, 0.42 + ((x - C + y - C) / (R * 2)) * 0.42, x, y, 0.3); });
  p.poly([[C - 13, 8], [C - 7, 1], [C + 7, 1], [C + 13, 8]], T.bronze, 0.42); p.poly([[C - 13, N - 8], [C + 13, N - 8], [C + 9, N - 2], [C - 9, N - 2]], T.bronze, 0.5); for (const x of [-R - 1, R + 1]) for (const y of [12, N - 13]) p.ball(C + x, y, 1.8, T.gold); return p;
}
