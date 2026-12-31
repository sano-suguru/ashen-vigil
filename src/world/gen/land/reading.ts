import { footprint } from '../../../game/footprint';
import { CAM_BASE, CELL as CELL_ } from '../../../game/constants';
import { SOLID, type Spot, type Zone } from '../../zone';

const CELL = CELL_;

// 足元が丸い物と踏み越えられる物は、幹や土台でなく枝張りや庇まで見る。
const SHADE: Record<string, [number, number]> = {
  tree: [29, 84], wayshrine: [20, 84], brazier: [29, 55], gibbet: [32, 110],
  saint: [32, 90], noticeboard: [17, 35], snag: [16, 9], stump: [7, 11], wetrock: [7, 4], driftwood: [9, 3],
  rubble: [15, 13], reeds: [8, 17], bush: [10, 14], boulder: [10, 6],
  farm: [52, 12], wallstub: [17, 15], holylamp: [9, 30], arms: [7, 7], scrap: [7, 7], crate: [7, 7], pot: [5, 9], chest: [9, 11], relic: [12, 8], testimony: [24, 45],
  belonging: [22, 36], offering: [12, 30],
};

function ledge(z: Zone, x: number, y: number) {
  if (!z.cliffs.levels.length) return 0;
  // 画面では地面の奥行きが半分になる。手前の台が持ち上がると縁が奥の物を隠す。
  const h = z.cliffs.lift(x, y);
  let high = 0;
  for (let i = 0; i < 8; i++) {
    const a = CAM_BASE + i * Math.PI / 4, dx = Math.sin(a), dy = Math.cos(a);
    for (let d = 32; d <= 96; d += 8) {
      const rise = z.cliffs.lift(x + dx * d, y + dy * d) - h - d * 0.5 + 11;
      high = Math.max(high, i ? rise : 2 * rise);
    }
  }
  return high;
}

/** 背の高い家具と崖が決まってから、櫃の足元を塞ぐ。先に塞ぐと、櫃を寄せた跡に見えない壁が残る。
 * 露出させる岩や水底は、その場が仕掛けそのもの。印に従って現れるまで通路を塞がない。 */
export function layOutChests(z: Zone): void {
  for (const s of z.spots) {
    if (s.kind !== 'chest' || s.id === 'inrock' || s.when === 'bottom') continue;
    settle(z, s, s.id === 'dark-chest' ? 80 : 152);
    if (!s.when) z.disc(s.x, s.y, 7, SOLID);
  }
}

export function layOutNotes(z: Zone): void {
  for (const s of z.spots) {
    // 道に立つ人は、家並みや崖が決まった後で柵の外や庇の下を避ける。
    if (s.kind === 'npc' && s.data && ['tollboy', 'vera', 'waif', 'nils'].includes(s.data)) settle(z, s, 112);
    if (s.kind === 'snuff') {
      // 献げ物の木は天蓋が高く、広場の縁からも火を隠す。灯台と火を一緒に動かす。
      const light = z.lights.find(l => l.x === s.x && l.y === s.y && l.r === 340);
      if (light) {
        settle(z, s, 76);
        light.x = s.x; light.y = s.y;
      }
    }
    if (s.kind === 'keep' || s.kind === 'relic') settle(z, s, 72);
    if (s.kind === 'note') settle(z, s, 152);
  }
}

/** 通路や家具を抽選し直すと、手記一枚の置き方で敵や宝まで変わる。
 * その一品だけを同じ側に寄せ、左右から手を伸ばせる幅と、手前の崖に隠れない場所を探す。 */
function settle(z: Zone, s: Spot, far: number): void {
  const start = z.near(s.x, s.y, 5, 40);
  // 候補は元の場所から far まで。広い野の全ての道しるべとの距離を、候補ごとに測り直さない。
  const keep: { x: number; y: number; r: number }[] = [];
  const leave = (p: { x: number; y: number }, r: number) => {
    if (Math.abs(p.x - s.x) <= far + r && Math.abs(p.y - s.y) <= far + r) keep.push({ x: p.x, y: p.y, r });
  };
  for (const p of z.spots) if (p !== s) leave(p, 46);
  for (const p of z.portals) leave(p, 46);
  // 大聖堂では灯が往復する。巡回の端で待っても閂か灯に見つかる場所へ箱を動かさない。
  if (s.id === 'stores' && z.id === 'cathedral') {
    for (const mark of ['tool', 'watch-1', 'watch1']) leave(z.mark(mark), 105);
  }
  if (s.kind === 'chest' && !s.when) for (const p of z.packs) leave(p, 24);
  for (const p of z.pots) leave(p, 26);
  const tall: { x: number; y: number; r: number; top: number }[] = [];
  const shadeOf = (x: number, y: number, kind: string, v: number) => {
    if (Math.abs(x - s.x) > far + 300 || Math.abs(y - s.y) > far + 300) return;
    const size = SHADE[kind], f = size ? null : footprint(kind + ':' + v);
    if (!size && !f) return;
    // 横たえた遺体は膝より下に収まり衝突判定を持たないが、布が床を覆っている。
    const r = f ? f.reach || Math.max(f.w, f.d) * f.s * 0.5 : size[0];
    tall.push({ x, y, r, top: z.cliffs.lift(x, y) + (f ? f.height : size[1]) });
  };
  for (const list of [z.props, z.decor, z.pots]) for (const p of list) {
    if (!p.hidden && !p.flat && p.kind !== 'cliff' && p.kind !== 'tuft') shadeOf(p.x, p.y, p.kind, p.variant);
  }
  // 仕掛けは開閉のどちらの姿でも隠さない。触れられない間だけ現れる蓋も含む。
  for (const p of z.spots) if (p !== s) {
    for (const look of [p.look, p.before, p.after, p.other]) if (look) shadeOf(p.x, p.y, look[0], look[1]);
  }
  const c = Math.cos(CAM_BASE), sn = Math.sin(CAM_BASE);
  // 大きな石板はそれ自体が壁になる。手前の空き地に置いた板が、すでに据えた箱や仕掛けを隠さないかも見る。
  const self = s.look && SHADE[s.look[0]];
  const behind = self ? z.spots.filter(p => p !== s && Math.abs(p.x - s.x) <= far + 200 && Math.abs(p.y - s.y) <= far + 200)
    .map(p => ({ x: p.x, y: p.y, ground: z.cliffs.lift(p.x, p.y) })) : [];

  let least = Infinity, bx = s.x, by = s.y;
  // ぴったりの候補がない狭い部屋では、入った時の視点から一番よく見える所を控える。
  const consider = (x: number, y: number) => {
    const n = Math.ceil(Math.hypot(x - start.x, y - start.y) / 4);
    // 移す距離・足元の狭さ・手前の陰はいずれも減点。ここまでで元の候補に負けていれば残りを測らない。
    const distance = n * 0.1;
    if (distance >= least) return false;
    for (const p of keep) {
      const dx = p.x - x, dy = p.y - y;
      if (Math.abs(dx) < p.r && Math.abs(dy) < p.r && Math.hypot(dx, dy) < p.r) return false;
    }
    for (let i = 1; i < n; i++) if (!z.free(start.x + (x - start.x) * i / n, start.y + (y - start.y) * i / n)) return false;
    let tight = false;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const dd = i * i + j * j;
      if (dd > 10 || z.free(x + i * CELL, y + j * CELL)) continue;
      if (dd <= 5 || distance + 12 >= least) return false;
      tight = true;
    }
    const h = z.cliffs.lift(x, y);
    let shade = 0;
    for (const p of tall) {
      const dx = p.x - x, dy = p.y - y, inFront = sn * dx + c * dy;
      const side = Math.abs(c * dx - sn * dy);
      if (side >= p.r + 22) continue;
      // 床置きの物同士を離す。背の高い物は、その先端が手記の手前の縁に届くかも見る。
      if (Math.abs(inFront) < p.r + 16) shade = Math.max(shade, p.r + 16 - Math.hypot(dx, dy));
      if (inFront > 0) shade = Math.max(shade, Math.min(p.r + 22 - side, p.top - h + 13 - inFront * 0.5));
      if (shade + distance + (tight ? 12 : 0) >= least) return false;
    }
    if (self) for (const p of behind) {
      const dx = x - p.x, dy = y - p.y, inFront = sn * dx + c * dy;
      if (inFront <= 0) continue;
      const side = Math.abs(c * dx - sn * dy);
      shade = Math.max(shade, Math.min(self[0] + 15 - side, h + self[1] + 11 - p.ground - inFront * 0.5));
    }
    let score = shade + distance + (tight ? 12 : 0);
    if (score >= least) return false;
    const rise = ledge(z, x, y);
    score += rise;
    if (score < least) { least = score; bx = x; by = y; }
    return !tight && !shade && !rise;
  };
  z.near(s.x, s.y, 7, far, consider);
  s.x = bx; s.y = by;
}
