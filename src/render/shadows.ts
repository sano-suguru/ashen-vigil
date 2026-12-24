// 日の影。影どうしを一枚にまとめてから一度だけ重ねる（重なっても二重に濃くならない）。
import { figureShadow } from './figshadow';
import { tileBoxes } from './brush';
import { getShadow } from './stack';
import { SUN_TUNE } from './sun';
import type { SunState } from './sky';
import type { Camera } from './camera';
import type { Clouds } from './clouds';
import type { Ground } from './ground';
import type { Post, Target } from './post';
import type { Scene } from './scene';
import type { Tile } from './atlas';
import type { Sprite } from '../art/kinds';
import type { ModelName } from '../art/models';

const TILE = 64;
interface Draws { cvs: Tile[]; rect: number[]; crect: number[]; cliff: string }
const empty = (): Draws => ({ cvs: [], rect: [], crect: [], cliff: '' });
const same = (a: Draws, b: Draws): boolean => a.cliff === b.cliff && a.cvs.length === b.cvs.length && a.cvs.every((c, i) => c === b.cvs[i]) && a.rect.every((v, i) => v === b.rect[i]);
/** 人物の影の濃さ。細いので、日が弱まっても物の影ほど薄くしない。 */
const figShade = (k: number): number => SUN_TUNE.figSh * Math.sqrt(k);
function copy(c: Scene, src: Target, x: number, y: number, w: number, h: number): void {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y)), x1 = Math.min(src.w, Math.ceil(x + w)), y1 = Math.min(src.h, Math.ceil(y + h));
  if (x1 > x0 && y1 > y0) c.image(src.tex, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
}

export class SunShadows {
  private now = empty();
  private last = empty();
  private figs = empty();
  private look = '';
  private boxes: number[] = [];
  private cloudVersion = -1;
  clouded = false;
  constructor(private post: Post, private cam: Camera, private clouds: Clouds) {}

  reset(): void { this.look = ''; this.cloudVersion = -1; this.now = empty(); this.last = empty(); }
  begin(): void { this.now.cvs.length = this.now.rect.length = this.now.crect.length = 0; this.figs.cvs.length = this.figs.rect.length = 0; }

  model(sun: SunState, name: ModelName, variant: number, x: number, y: number, angle: number, ruin: number, cut: number, scale: number): void {
    if (this.cam.buried(x, y) > 1) return;
    const sh = getShadow(name, variant, angle, ruin, cut, scale, sun.idx, sun.unit[0], sun.unit[1]), s = this.cam.toScreen(x, y), k = this.cam.zoom, cv = sh.tile(sun.nearA, sun.farA);
    this.push(this.now, cv, Math.round(s.x - sh.ax * k), Math.round(s.y - sh.ay * k), cv.width * k, cv.height * k);
  }
  figure(sun: SunState, sp: Sprite, x: number, y: number, z: number, scale: number): void {
    if (this.cam.buried(x, y, z) > 1) return;
    const sh = figureShadow(sp, sun.unit[0], sun.unit[1]), s = this.cam.toScreen(x, y, z), k = this.cam.zoom * scale;
    this.push(this.figs, sh.tile, Math.round(s.x - sh.ax * k), Math.round(s.y - sh.ay * k), sh.tile.width * k, sh.tile.height * k);
  }
  private push(d: Draws, cv: Tile, x: number, y: number, w: number, h: number): void {
    const c = this.post.canvas;
    if (x + w <= 0 || y + h <= 0 || x >= c.width || y >= c.height) return;
    d.cvs.push(cv); d.rect.push(x, y, w, h);
  }

  draw(ctx: Scene, sun: SunState, ground: Ground, dpr: number): void {
    this.clouded = false;
    const { post, cam, now, figs } = this, W = post.canvas.width, H = post.canvas.height, cv = post.target('shadows', W, H), view = cam.viewRect(40);
    now.cliff = ground.hasCliffShade(view) ? `${cam.matrix().join(',')}:${ground.viewStamp(view)}` : '';
    const look = `${W}x${H}:${sun.nearA}:${sun.farA}`;
    if (look !== this.look || !same(now, this.last)) {
      const sc = post.shade, r = now.rect;
      sc.begin(cv);
      now.cvs.forEach((c, i) => c.draw(sc, r[i * 4], r[i * 4 + 1], r[i * 4 + 2], r[i * 4 + 3]));
      if (now.cliff) ground.drawCliffShade(sc, cam.matrix(), view, now.crect);
      sc.flush();
      this.boxes = tileBoxes(now.crect.length ? r.concat(now.crect) : r, W, H, TILE * dpr);
      this.look = look; this.now = this.last; this.last = now;
    }
    const n = figs.cvs.length, fr = figs.rect, boxes = n ? tileBoxes(this.last.rect.concat(this.last.crect, fr), W, H, TILE * dpr) : this.boxes;
    if (!boxes.length) return;
    // 雲の影の中では日が遮られるので、物の影も薄れる。
    const mask = this.clouds.sunMask(cam, W, H);
    this.clouded = !!mask;
    let veiled = false;
    if (mask) for (let i = 0; i < boxes.length && !veiled; i += 4) veiled = this.clouds.coversIn(boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3]);
    let src = cv;
    if (veiled || n) {
      const wk = post.target('shadowWork', W, H), wc = post.shade;
      wc.begin(wk);
      // 人物の影は物の影より濃く重ねる。物の影の中にいる分は先に抜き、二重に濃くしない。
      figs.cvs.forEach((c, i) => c.draw(wc, fr[i * 4], fr[i * 4 + 1], fr[i * 4 + 2], fr[i * 4 + 3]));
      if (n) { wc.globalCompositeOperation = 'destination-out'; for (let i = 0; i < n; i++) copy(wc, cv, fr[i * 4], fr[i * 4 + 1], fr[i * 4 + 2], fr[i * 4 + 3]); wc.globalCompositeOperation = 'source-over'; }
      wc.globalAlpha = n ? Math.min(1, (SUN_TUNE.sh * sun.k) / figShade(sun.k)) : 1;
      for (let i = 0; i < boxes.length; i += 4) copy(wc, cv, boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3]);
      wc.globalAlpha = 1;
      if (mask && veiled) {
        const cloud = post.target('cloudShadow', mask.width, mask.height);
        if (mask.version !== this.cloudVersion) {
          const gl = post.gl;
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cloud.tex);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, mask.width, mask.height, gl.RGBA, gl.UNSIGNED_BYTE, mask.data);
          this.cloudVersion = mask.version;
        }
        wc.globalCompositeOperation = 'destination-out'; wc.globalAlpha = mask.fade;
        wc.image(cloud.tex, 0, 0, mask.width, mask.height, mask.x0, mask.y0, mask.width / mask.kx, mask.height / mask.ky, 3);
        wc.globalAlpha = 1; wc.globalCompositeOperation = 'source-over';
      }
      wc.flush();
      src = wk;
    }
    ctx.globalAlpha = n ? figShade(sun.k) : SUN_TUNE.sh * sun.k;
    for (let i = 0; i < boxes.length; i += 4) copy(ctx, src, boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3]);
    ctx.globalAlpha = 1;
  }
}
