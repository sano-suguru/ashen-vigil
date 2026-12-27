// 奥の階の主。上の主とは違う読み合いを一つずつ持つ。
import { BLADE_FAN } from './constants';
import type { Game } from './game';
import type { Foe } from './types';
import type { FoeDef } from './foes';
import { FOES, blow, bolt, charge, pose, face, dmgOf, reachOf } from './foes';
import { BOSSES, call, crash, def, drops, felled, leapTo, loads, M, P, rings, spokes, sweepBeam, topple, type BossDef } from './bosses';
import { addLastForms } from './last-forms';
import { arc, circle, line, ring, foeStrike, inShape, stagger, type Shape } from './combat';
import { FIELDHOLD } from '../world/land/fieldhold';
import { HIGHHOLD as HOLD } from '../world/land/highhold';
import { holds, fell, kindle } from './holds';
import { strew, onSafe } from './forms/steps';

// 渡し綱を最後まで引いた直後は、竿や乗客の手が出る前に舟を出せる。
const moored = (_g: Game, f: Foe): boolean => !(f.cds.board > 0) || f.cds.ferry > 0;

/** 部屋じゅうの技の中心。大群を率いて来た時は部屋がないので、主人公のいる所にする。 */
const heart = (g: Game, f: Foe): { x: number; y: number } => (f.horde ? { x: g.hero.x, y: g.hero.y } : { x: f.homeX, y: f.homeY });

/** 坑木を折ると、少し遅れて、その上の天井が落ちる。落ちる所にいれば、掘る者も埋まる。 */
function cave(g: Game, f: Foe, s: Shape): void {
  for (const p of felled(g, s)) {
    const c = circle(p.x, p.y, 66); g.tell(f, c, 0.95, true, false, 'shadow').cast = 'rock';
    g.after(0.95, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f) * 1.1, 'blunt', { push: 130 }); g.fx({ k: 'rock', x: c.x, y: c.y, r: 66, type: 'blunt' }); if (inShape(c, f.x, f.y, 4)) stagger(g, f, 2.6); });
  }
}
/** 自分の火で寝台を焼くと、ドロテは手を止めて駆け寄る。衝立は、ただ燃えて落ちる。 */
function woke(g: Game, f: Foe, s: Shape): boolean {
  const bed = f.state === 'dead' ? undefined : felled(g, s).find((p) => p.v === HOLD.BED_DOWN); if (!bed) return false;
  g.fx({ k: 'vanish', x: f.x, y: f.y }); const p = g.zone.near(bed.x, bed.y, 8); f.x = p.x; f.y = p.y; stagger(g, f, 2.8); return true;
}

Object.assign(FOES, {
  // 鎖で引き寄せる。離れても安全ではなく、引かれる前に横へ出る。
  turnkey: def({ name: '鍵を呑んだ牢番', hp: 1900, dmg: 21, speed: 60, r: 14, poise: 340, weak: { blunt: 0.2, pierce: 0.1 }, near: 46, sound: 'metal', moves: [
    M('keys', 0, 84, 2, (g, f) => blow(g, f, { wind: 0.6, rec: 0.45, reach: 88, w: 2.8, type: 'blunt', lunge: 130, push: 180 })),
    M('chains', 60, 420, 4.5, function* (g, f) {
      for (let k = 0; k <= f.phase; k++) {
        // 鎖は、手前の柱や檻に巻き付いて止まる。真ん中の一本が巻き付くと、引いた勢いで柱が主の上へ倒れる。
        const d = face(g, f), ls = [-0.5, 0, 0.5].map((o) => line(f.x, f.y, d + o, g.postOn(f.x, f.y, d + o, 340)?.d ?? 340, 11)), caught = g.postOn(f.x, f.y, d, 340);
        pose(f, 'chain', 1.1, 0.75); for (const l of ls) g.tell(f, l, 0.75); yield 0.75;
        for (const l of ls) { const h = g.hero, hit = inShape(l, h.x, h.y, h.r) && h.ghost <= 0; g.fx({ k: 'chain', x: f.x, y: f.y, a: l.dir, r: l.r }); if (foeStrike(g, f, l, dmgOf(f) * 0.55, 'blunt') && hit) g.yank(f.x + Math.cos(l.dir) * 48, f.y + Math.sin(l.dir) * 48); }
        yield 0.3; if (caught && g.smash(circle(caught.p.x, caught.p.y, 6))) { stagger(g, f, 2.2); return; }
      }
      if (reachOf(g, f) < 100) yield* blow(g, f, { wind: 0.62, rec: 0.9, shape: 'circle', reach: 92, dmg: 1.5, heavy: true, pose: 'slam' }); else yield 0.7;
    }),
    M('lock', 0, 900, 11, function* (g, f) { const { x, y } = g.hero, s = ring(x, y, 128, 74); pose(f, 'guard', 1.7, 0.9); g.tell(f, s, 0.95); yield 0.95; foeStrike(g, f, s, dmgOf(f) * 1.1, 'blunt', { root: 0.7 }); g.fx({ k: 'ring', x, y, r: 128, type: 'blunt' }); yield* leapTo(g, f, { r: 66, air: 0.4, rec: 0.9, pose: 'slam' }); }, { when: P(1), w: 1.3 }),
    M('inmates', 0, 900, 15, (g, f) => call(g, f, ['hanged', 'hanged', 'zombie', 'zombie'], { r: 170 }), { w: 0.6 }),
  ] }),
  // 歌の節に合わせて、部屋を半分ずつ満たす。鳴っていない側へ渡り続ける。
  undersong: def({ name: '水の下の聖歌隊', hp: 1950, dmg: 23, speed: 58, r: 13, poise: 300, weak: { holy: 0.25, taint: -0.3 }, near: 120, ai: 'fly', sound: 'ghost', nobody: true, moves: [
    // 投げた石が譜面台を倒すと、頁が散って三人とも歌を見失う。
    M('reach', 0, 90, 2.5, function* (g, f) { yield* blow(g, f, { wind: 0.62, rec: 0.06, shape: 'circle', ahead: 40, reach: 54, type: 'taint', push: 150, pose: 'slam', fx: 'upwell' }); if (fell(g, 'lectern', circle(f.x + Math.cos(f.heading) * 40 * f.scale, f.y + Math.sin(f.heading) * 40 * f.scale, 54 * f.scale)).length) { stagger(g, f, 2.2); return; } yield 0.44; }),
    // 立っている譜面台の数だけ、節が続く。
    M('verse', 0, 900, 7, function* (g, f) {
      const { x, y } = heart(g, f), a = g.rng.range(0, 6.28), pages = holds(g, 'lectern').length, n = f.horde ? 4 + f.phase * 2 : Math.min(4 + f.phase * 2, 2 + pages);
      pose(f, 'horn', n * 0.85, 0.8);
      for (let i = 0; i < n; i++) { const d = a + (i % 2) * Math.PI + Math.floor(i / 2) * 0.8, l = line(x + Math.cos(d) * 10, y + Math.sin(d) * 10, d, 330, 165); g.tell(f, l, 0.8); g.fx({ k: 'peal', x, y }); yield 0.8; foeStrike(g, f, l, dmgOf(f) * 0.95, 'taint', { slow: 0.8 }); strew(g, f, 'upwell', 44, 84, 'taint', { x, y })(l); }
      yield 0.9;
    }, { w: 1.3 }),
    M('canon', 0, 500, 5, function* (g, f) { rings(g, f, { n: 5, step: 60, every: 0.38, wide: 34, type: 'taint', fx: 'wash' }); pose(f, 'horn', 2.1, 0.4); yield 2.2; }),
    M('breath', 60, 600, 4, (g, f) => bolt(g, f, { wind: 0.65, rec: 0.5, speed: 190, look: 'soul', type: 'taint', n: f.phase ? 5 : 3, spread: 0.32, r: 7 })),
    M('voices', 0, 900, 16, (g, f) => call(g, f, ['wraith', 'wraith', 'hanged'], { r: 180 }), { w: 0.6 }),
  ] }),
  // 竿で岸から岸へ滑る。通った跡が腐るので、足場が減っていく。
  ferryman: def({ name: '渡し守', hp: 2050, dmg: 23, speed: 70, r: 14, poise: 330, weak: { fire: 0.2, blunt: 0.2, pierce: -0.12 }, near: 70, sound: 'bone', moves: [
    M('pole', 0, 130, 2, (g, f) => blow(g, f, { wind: 0.58, rec: 0.5, shape: 'line', reach: 138, w: 15, type: 'pierce', lunge: 60, push: 160 }), { when:moored }),
    M('sweep', 0, 110, 3.2, (g, f) => blow(g, f, { wind: 0.72, rec: 0.55, reach: 112, w: 3.6, push: 260, pose: 'sweep' }), { when:moored }),
    // 滑る舟を繋ぎ杭へ誘うと、綱が舳先に絡んで長く止まる。伏せた古い舟に当たれば、古い方が砕ける。
    M('ferry', 0, 700, 6, function* (g, f) {
      const leave = f.cds.board > 0;
      delete f.cds.board;
      const n = leave ? 1 : f.phase ? 3 : 2;
      for (let i = 0; i < n; i++) {
        yield* charge(g, f, { wind: leave ? 0.94 : i ? 0.42 : 0.7, dist: 360, speed: 470, rec: 0.02, dmg: 1.05, w: 22, trail: 'rot' }); const bow = circle(f.x + Math.cos(f.heading) * 14, f.y + Math.sin(f.heading) * 14, f.r + 12);
        if (fell(g, 'mooring', bow).length) { stagger(g, f, 2.8); return; } if (fell(g, 'hulk', bow).length) { stagger(g, f, 1.6); return; } yield i === n - 1 ? 1.18 : 0.08;
      }
    }, { when: (g,f) => f.cds.board > 0 || Math.hypot(g.hero.x-f.x,g.hero.y-f.y) >= 60 }),
    // 行きに二枚、帰りに二枚。銅貨の間に張った綱は同じ水路を戻り、盾で受ける向きも入れ替わる。
    M('coins', 0, 900, 9, function* (g, f) {
      const heading = face(g,f), width = f.phase ? 91 : 76, speed = 291;
      const {x,y} = f, range = Math.min(436, Math.max(203, Math.hypot(g.hero.x-x,g.hero.y-y)+92));
      const ticks = Math.ceil(range/speed*60);
      for (const back of [false,true]) {
        const a = heading + (back ? Math.PI : 0), u = Math.cos(a), v = Math.sin(a);
        const wind = back ? 0.68 : 1.02;
        const sx = x-(back ? u*range : 0), sy = y-(back ? v*range : 0);
        pose(f, back ? 'guard' : 'heave', wind + ticks/60, wind);
        const wake = g.tell(f, line(sx,sy,a,range,width),wind,false,false,'water');
        wake.tow = back ? 'back' : 'out';
        wake.stay = ticks/60;
        g.fx({ k: 'fare', x:sx, y:sy });
        yield wind;
        g.fx({ k: 'haul', x:sx, y:sy });
        // 綱に掛かるのは一往復で片道一度ずつ。回避して通り抜けた時も同じ綱は追ってこない。
        let spent = false;
        for (let i=0; i<=ticks; i++) {
          const d = range*i/ticks;
          wake.x = sx+u*d; wake.y = sy+v*d; wake.r = range-d;
          if (!spent) {
            const across = line(wake.x+v*width,wake.y-u*width,a+Math.PI/2,width*2,9);
            const crossed = inShape(across,g.hero.x,g.hero.y,g.hero.r-1);
            spent = foeStrike(g,f,across,dmgOf(f)*0.94,'blunt',{incoming:a+Math.PI,push:335}) || crossed;
            if (spent) wake.tow = 'slack';
          }
          if (i < ticks) yield 1/60;
        }
        g.tells = g.tells.filter(t => t !== wake);
      }
      // 渡し賃が戻ってすぐは、舳先に張り付いても舟を出す。杭へ誘うのはこの時。
      // 綱を受け取った後のよろめきから立ち直るまで覚えておく。途中で止められた時は空のまま。
      f.cds.board = 4.8;
      yield 0.96;
    }),
    M('fares', 0, 900, 17, (g, f) => call(g, f, ['zombie', 'zombie', 'bloated'], { r: 150 }), { w: 0.6, when:moored }),
  ] }),
  // 殻に入ると正面からは傷が通らない。卵から孵る子を先に片づけると、殻を開く。
  broodmother: def({ name: '根を食う母', hp: 2000, dmg: 23, speed: 74, r: 17, poise: 420, weak: { fire: 0.25, blunt: 0.25, cut: -0.12 }, near: 48, sound: 'flesh', moves: [
    M('bite', 0, 78, 1.9, (g, f) => blow(g, f, { wind: 0.55, rec: 0.45, reach: 80, w: 1.9, type: 'pierce', lunge: 170, rot: 0.1 })),
    // 走る道や突き出る所に自分の卵があれば潰してしまい、嘆いて仰向けになる。
    M('rush', 80, 520, 4.5, function* (g, f) { yield* charge(g, f, { wind: 0.7, dist: 420, speed: 440, rec: 0.03, dmg: 1.3, w: 26, heavy: true }); if (fell(g, 'clutch', circle(f.x + Math.cos(f.heading) * 16, f.y + Math.sin(f.heading) * 16, f.r + 14)).length) { stagger(g, f, 2.8); return; } yield 0.87; }),
    M('dig', 60, 700, 7, function* (g, f) { f.hidden = true; f.immune = 1.4; g.fx({ k: 'burrow', x: f.x, y: f.y }); yield 0.7; const t = g.hero, p = g.zone.near(t.x + t.wx * 0.3, t.y + t.wy * 0.3, 10), s = circle(p.x, p.y, 72); g.tell(f, s, 0.75); yield 0.75; f.x = p.x; f.y = p.y; f.hidden = false; f.immune = 0; pose(f, 'rear', 0.9, 0.05); foeStrike(g, f, s, dmgOf(f) * 1.4, 'pierce', { push: 240, heavy: true }); g.fx({ k: 'slam', x: p.x, y: p.y, r: 72 }); if (fell(g, 'clutch', s).length) { stagger(g, f, 2.8); return; } if (f.phase) rings(g, f, { n: 2, step: 60, every: 0.34, wide: 32, from: 62 }); yield 1; }),
    // 孵るのは、まだ潰れていない卵の数だけ。床の卵がなくなれば、腹の卵を二つ産む。
    M('shell', 0, 900, 16, function* (g, f) {
      const eggs = holds(g, 'clutch').slice(0, f.phase ? 4 : 3);
      if (eggs.length) { pose(f, 'guard', 1); g.fx({ k: 'horn', x: f.x, y: f.y }); for (const p of eggs) g.tell(f, circle(p.x, p.y, 34), 0.7, false, false, 'root'); yield 0.7; for (const p of eggs) { fell(g, 'clutch', circle(p.x, p.y, 1)); const q = g.zone.near(p.x, p.y, 7); g.rise('beetle', q.x, q.y, f.level, f, true); } yield 0.4; }
      else yield* call(g, f, f.horde || f.phase ? ['beetle', 'beetle', 'beetle'] : ['beetle', 'beetle'], { r: 110, cap: 8 });
       f.guard = 0.9; pose(f, 'guard', 5); for (let t = 0; t < 5 && g.foes.some((q) => q.kind === 'beetle' && q.state !== 'dead'); t += 0.2) yield 0.2; f.guard = 0; pose(f, 'stagger', 1.6); yield 1.6;
    }),
  ] }),
  // 掘る拍子で打つ。三つ目は必ず溜めが長く、慌てて避けると当たる。
  foreman: def({ name: '掘りやめぬ頭', hp: 2250, dmg: 20, speed: 50, r: 16, poise: 440, weak: { blunt: 0.2, holy: 0.1, pierce: -0.12 }, near: 52, sound: 'armor', moves: [
    M('rhythm', 0, 100, 2.4, function* (g, f) { for (const w of [0.5, 0.36, 0.95]) yield* blow(g, f, { wind: w, rec: w > 0.9 ? 0.1 : 0.06, shape: 'circle', ahead: 42, reach: 50, dmg: w > 0.9 ? 1.5 : 0.85, heavy: w > 0.9, lunge: 120, pose: w > 0.9 ? 'slam' : 'chop' }); cave(g, f, circle(f.x + Math.cos(f.heading) * 42, f.y + Math.sin(f.heading) * 42, 50)); yield 0.8; }),
    M('seam', 0, 460, 5, (g, f) => spokes(g, f, { n: f.phase ? 5 : 3, len: 330, w: 17, wind: 0.8, rec: 0.7, times: 2 + f.phase, type: 'blunt', pose: 'slam', fx: 'crackline' })),
    M('cavein', 0, 900, 8, function* (g, f) { yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', reach: 70, heavy: true, pose: 'slam' }); g.fx({ k: 'quake', x: f.x, y: f.y }); cave(g, f, circle(f.x, f.y, 90)); drops(g, f, { n: f.phase ? 18 : 11, r: 34, wind: 1, every: 0.12, spread: 210, dmg: 1.1, lead: 0.3 }); yield 2; }),
    M('leap', 120, 460, 6, (g, f) => leapTo(g, f, { r: 74, air: 0.6, rec: 1, rings: 1 + f.phase * 2, pose: 'slam', stuck: 2.4 })),
    M('shift', 0, 900, 17, (g, f) => call(g, f, ['zombie', 'zombie', 'skeleton', 'armor'], { pose: 'horn', r: 190 }), { w: 0.6 }),
  ] }),
  // 光が部屋を回る。内側ほど速く抜けられるので、寄るほど楽になる。
  fallenstar: def({ name: '落ちて来た光', hp: 2200, dmg: 26, speed: 62, r: 13, poise: 320, weak: { taint: 0.25, holy: -0.4, fire: -0.2 }, near: 110, ai: 'fly', sound: 'ghost', nobody: true, moves: [
    M('burn', 0, 96, 2.4, (g, f) => blow(g, f, { wind: 0.6, rec: 0.5, shape: 'circle', reach: 88, type: 'holy', push: 220, pose: 'slam', fx: 'starnova' })),
    M('ray', 0, 900, 6.5, function* (g, f) { yield* sweepBeam(g, f, { len: 380, w: 12, turn: 3.6, dur: 1.9, pose: 'heave', fx: 'coldray' }); if (f.phase) yield* sweepBeam(g, f, { len: 380, w: 12, turn: -4.4, dur: 1.7, pose: 'heave', fx: 'coldray' }); }), // 冷えた殻は光を通さない。陰に入れば当たらない
    M('shards', 40, 700, 5, function* (g, f) { pose(f, 'heave', 1.5, 0.7); drops(g, f, { n: f.phase ? 16 : 10, r: 27, wind: 0.8, every: 0.11, spread: 150, type: 'holy', fx: 'star', lead: 0.45 }); yield 1.6; }),
    M('again', 90, 700, 7, (g, f) => leapTo(g, f, { r: 84, air: 0.75, rec: 1, type: 'holy', rings: 2 + f.phase, dmg: 1.5, pose: 'rise', stuck: 2.4 })), // 自分の殻に落ちると、冷えた石に光を吸われる
    M('spin', 0, 900, 9, (g, f) => spokes(g, f, { n: 4, len: 340, w: 13, wind: 0.62, rec: 0.7, times: 4, turn: 0.4, type: 'holy', fx: 'starline', pose: 'slam' }), { when: P(1) }),
  ] }),
  // 子を庇うように抱え込む。火の中を歩き、消えては別の寝台の脇に出る。
  nurse: def({ name: '子守りのドロテ', hp: 2100, dmg: 25, speed: 78, r: 12, poise: 300, weak: { holy: 0.2, fire: -0.6 }, near: 90, ai: 'fly', sound: 'ghost', nobody: true, moves: [
    M('hush', 0, 92, 2, function* (g, f) { yield* blow(g, f, { wind: 0.5, rec: 0.05, reach: 94, w: 2.4, type: 'fire', lunge: 150, burn: 0.2, pose: 'sweep' }); if (woke(g, f, arc(f.x, f.y, f.heading, 94, 2.4))) yield 99; yield 0.4; }),
    M('cradle', 0, 170, 6, function* (g, f) { const s = ring(f.x, f.y, 175, 62); pose(f, 'guard', 1.7, 1); g.tell(f, s, 1); yield 1; foeStrike(g, f, s, dmgOf(f) * 1.1, 'fire', { push: -240 }); g.fx({ k: 'pyre', x: f.x, y: f.y, r: 175, type: 'fire' }); yield* blow(g, f, { wind: 0.6, rec: 0.9, shape: 'circle', reach: 66, type: 'fire', dmg: 1.4, heavy: true }); }),
    M('beds', 50, 900, 6, function* (g, f) { for (let k = 0; k < 2 + f.phase; k++) { g.fx({ k: 'vanish', x: f.x, y: f.y }); const a = g.rng.range(0, 6.28), h = g.hero, p = g.zone.near(h.x + Math.cos(a) * 96, h.y + Math.sin(a) * 96, 8); f.x = p.x; f.y = p.y; yield* blow(g, f, { wind: 0.58, rec: 0.12, shape: 'line', reach: 170, w: 20, type: 'fire', dmg: 1, burn: 0.2, omen: 'ember' }); if (woke(g, f, line(f.x, f.y, f.heading, 170, 20))) yield 99; g.foePatch('fire', f.x, f.y, 34, 5, dmgOf(f) * 0.25); } yield 1.1; }),
    M('candles', 0, 900, 9, function* (g, f) { pose(f, 'heave', 1.4, 0.7); drops(g, f, { n: f.phase ? 14 : 9, r: 32, wind: 0.95, every: 0.16, spread: 200, type: 'fire', fx: 'blast', leave: 'fire', land: (s) => woke(g, f, s) }); yield 1.7; }),
  ] }),
  // 最後の番人の前の年の番人。突きと構えだけで攻め、二つ目の形で影が一拍遅れて同じ技を繰り返す。
  // 名の石は、走る影も削る筋も止める。主は石へ自分の名を彫りに戻り、彫り切れば癒える。彫る間に打てば、石が割れて下敷きになる。
  nameless: def({ name: '名を消された番人', hp: 2500, dmg: 23, speed: 90, r: 11, poise: 330, weak: { holy: 0.1 }, near: 54, sound: 'armor', moves: [
    M('pair', 0, 80, 1.7, function* (g, f) { yield* blow(g, f, { wind: 0.4, rec: 0.08, reach: 70, w: 2.4, type: 'cut', lunge: 170, dmg: 0.8, pose: 'sweep' }); yield* blow(g, f, { wind: 0.34, rec: 0.6, shape: 'line', reach: 130, w: 14, type: 'pierce', lunge: 200, dmg: 1.1 }); }),
    M('erase', 50, 420, 4, function* (g, f) {
      const n = f.phase ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const { x, y } = f, d = face(g, f);
        if (f.phase) { const l = line(x, y, d, g.postOn(x, y, d, 300, 0)?.d ?? 300, 17); g.after(0.55, () => { if (f.state !== 'dead') g.tell(f, l, 0.65, true); }); g.after(1.2, () => { if (f.state === 'dead') return; foeStrike(g, f, l, dmgOf(f) * 0.8, 'taint'); g.fx({ k: 'thrust', x, y, a: d, r: l.r, type: 'taint' }); }); }
        yield* charge(g, f, { wind: i ? 0.36 : 0.5, dist: 300, speed: 700, rec: i === n - 1 ? 0.9 : 0.12, dmg: 1.05, w: 16, type: 'cut', pose: 'crouch' });
      }
    }),
    M('page', 0, 900, 8, (g, f) => spokes(g, f, { n: 4, len: 360, w: 20, wind: 0.75, rec: 0.7, times: 2 + f.phase, type: 'taint', fx: 'gouge', pose: 'slam', cover: true })),
    M('fall', 110, 480, 6, (g, f) => leapTo(g, f, { r: 70, air: 0.45, rec: 0.8, type: 'cut', rings: 1 + f.phase * 2, pose: 'heave' })),
    M('carve', 0, 900, 14, function* (g, f) {
      // 名前の残った石を彫る。打つほか、足元の文字を回避で擦り消しても止められる。
      const far = (q: { x: number; y: number }) => Math.hypot(q.x - f.x, q.y - f.y);
      const p = g.zone.posts.filter(q => !q.erased).sort((a, b) => far(a) - far(b))[0];
      if (!p) return;
      const a = Math.atan2(f.y - p.y, f.x - p.x);
      yield* leapTo(g, f, { r: 26, air: 0.35, rec: 0.1, at: g.zone.near(p.x + Math.cos(a) * 52, p.y + Math.sin(a) * 52, 9), pose: 'heave' });
      if (p.low) { yield 0.6; return; }
      const hp = f.hp, h = g.hero, stone = f.carving = { x: p.x, y: p.y, count: 0 };
      if (!g.flags['cryptdeep/chisel']) {
        g.flags['cryptdeep/chisel'] = 1;
        g.note('四画目で名を奪われる。番人を打つか、石の根元へ回避。', 'warn');
      }
      for (let i = 0; i < 4; i++) {
        f.heading = Math.atan2(p.y - f.y, p.x - f.x);
        pose(f, 'slam', 0.79, 0.52);
        for (let t = 0; t < 47; t++) {
          if (p.low || f.hp < hp - f.max * 0.019 || (h.act?.kind === 'dodge' && Math.hypot(h.x - p.x, h.y - p.y) < 68)) {
            if (!p.low) g.smash(circle(p.x, p.y, 4));
            stagger(g, f, 3); return;
          }
          if (t === 31) {
            stone.count = i + 1;
            g.fx({ k: 'clang', x: p.x, y: p.y });
            g.fx({ k: 'gouge', x: p.x, y: p.y, a: f.heading, r: 31 });
          }
          yield 1 / 60;
        }
      }
      delete f.carving;
      p.erased = true;
      f.hp = Math.min(f.max, f.hp + f.max * 0.032);
      g.fx({ k: 'heal', x: f.x, y: f.y });
      yield 0.54;
    }, { when: (g, f) => f.hp < f.max * 0.85 && g.zone.posts.some(p => !p.erased && Math.hypot(p.x - f.x, p.y - f.y) < 420), w: 1.4 }),
    M('blank', 0, 900, 12, function* (g, f) { const { x, y } = heart(g, f); pose(f, 'guard', 2.6); for (let i = 0; i < 4; i++) { const s = i % 2 ? circle(x, y, 150) : ring(x, y, 330, 150); g.tell(f, s, 0.95); yield 0.95; foeStrike(g, f, s, dmgOf(f) * 1.1, 'taint', { push: 90 }); g.fx({ k: 'ring', x, y, r: i % 2 ? 150 : 330, type: 'taint' }); } yield 0.9; }, { when: P(1) }),
  ] }),
  // 吊り縄の列が部屋を横切る。切れ目を見つけて潜る。
  ropewife: def({ name: '縄綯いのヒルデ', hp: 1750, dmg: 20, speed: 62, r: 12, poise: 290, weak: { fire: 0.25, cut: 0.1 }, near: 60, sound: 'flesh', moves: [
    // 縄は、手前の物に当たって止まる。綯い柱に巻き付けば、軽い体の方が引かれて柱へぶつかる。荷の櫓に当たれば、荷の縄が切れる。
    M('lash', 0, 140, 2, function* (g, f) {
      const d = face(g, f), hit = g.postOn(f.x, f.y, d, 150, 12); yield* blow(g, f, { wind: 0.58, rec: 0.1, shape: 'line', reach: (hit?.d ?? 150) / f.scale, w: 14, type: 'blunt', push: 140, fx: 'rope' });
      if (hit && hit.p.variant === FIELDHOLD.WINDER && hit.p.breaks !== undefined) { const n = 9, k = Math.max(0, hit.d - 26) / n; for (let i = 0; i < n; i++) { f.x += Math.cos(d) * k; f.y += Math.sin(d) * k; yield 1 / 60; } g.smash(circle(hit.p.x, hit.p.y, 6)); stagger(g, f, 2); return; }
      if (hit) loads(g, f, circle(hit.p.x, hit.p.y, 6)); yield 0.35;
    }),
    M('knot', 0, 96, 3.4, function* (g, f) { yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', reach: 90, type: 'blunt', push: 220, pose: 'sweep' }); loads(g, f, circle(f.x, f.y, 90 * f.scale)); yield 0.45; }),
    // 首に掛かる輪。歩く先を狙うので、まっすぐ歩き続けると捕まる。捕まると、次の一つまで動けない。
    M('nooses', 0, 700, 6, function* (g, f) { pose(f, 'grab', 1.8, 0.7); for (let i = 0; i < 4 + f.phase * 3; i++) { const h = g.hero, held = h.statuses.root > 0; while (h.statuses.root > 0) yield 0.1; /* 掛かっている間は次を投げず、解けた直後は足元を狙う。抜ける隙がなくなる */ const lead = held ? 0 : 0.35, c = circle(h.x + h.wx * lead, h.y + h.wy * lead, 34); g.tell(f, c, 0.7, true); g.after(0.7, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f) * 0.7, 'blunt', { root: 0.5 }); g.fx({ k: 'rope', x: f.x, y: f.y, a: Math.atan2(c.y - f.y, c.x - f.x), r: Math.hypot(c.x - f.x, c.y - f.y) }); }); yield 0.42; } yield 0.9; }),
    M('row', 0, 900, 9, function* (g, f) {
      const { x, y } = heart(g, f), a = g.rng.range(0, 6.28), nx = Math.cos(a), ny = Math.sin(a);
      pose(f, 'guard', 3.4, 0.8); g.fx({ k: 'horn', x: f.x, y: f.y });
      for (let i = -3; i <= 3; i++) {
        const gap = g.rng.range(-110, 110), cx = x + nx * i * 78, cy = y + ny * i * 78, ls = [line(cx - ny * (gap + 44), cy + nx * (gap + 44), a + Math.PI / 2, 420, 24), line(cx - ny * (gap - 44), cy + nx * (gap - 44), a - Math.PI / 2, 420, 24)];
        for (const l of ls) g.tell(f, l, 0.9, true);
        g.after(0.9, () => { if (f.state === 'dead') return; for (const l of ls) { foeStrike(g, f, l, dmgOf(f) * 0.9, 'blunt', { push: 120 }); g.fx({ k: 'rope', x: l.x, y: l.y, a: l.dir, r: 420 }); loads(g, f, l); } });
        yield f.phase ? 0.36 : 0.46;
      }
      yield 1.5;
    }, { w: 1.3 }),
    M('hung', 0, 900, 15, (g, f) => call(g, f, ['hanged', 'hanged', 'hanged', ...(f.phase ? ['hanged'] : [])], { r: 160 }), { w: 0.6 }),
  ] }),
  // 投げた剣は地に残り、しばらくして手元へ帰る。剣と主の間に立たない。
  swordchild: def({ name: '剣拾いの子', hp: 1700, dmg: 18, speed: 104, r: 9, poise: 240, weak: { blunt: 0.12, holy: 0.2 }, near: 44, sound: 'metal', moves: [
    M('stabs', 0, 76, 1.6, function* (g, f) { const n = 2 + f.phase; for (let i = 0; i < n; i++) yield* blow(g, f, { wind: i ? 0.3 : 0.45, rec: i === n - 1 ? 0.7 : 0.06, shape: 'line', reach: 92, w: 12, type: 'pierce', lunge: 190, dmg: 0.8 }); }),
    M('recall', 0, 900, 7, function* (g, f) {
      const n = 4 + f.phase * 3, at: { x: number; y: number }[] = [], a0 = g.rng.range(0, 6.28);
      pose(f, 'chop', 0.9, 0.5);
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, d = g.rng.range(70, 190), p = g.zone.near(g.hero.x + Math.cos(a) * d, g.hero.y + Math.sin(a) * d, 5), c = circle(p.x, p.y, 26); at.push(p); g.tell(f, c, 0.7, true, false, 'shadow').cast = 'sword'; g.after(0.7, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f) * 0.7, 'pierce'); g.fx({ k: 'sword', x: c.x, y: c.y, r: 26, type: 'cut' }); }); }
      yield 1.1;
      pose(f, 'guard', 1.3, 0.9);
      // 間に土の柱や売り台があれば、剣はそこへ刺さって帰らない。二本帰らなければ、子は抜きに行けずに立ち尽くす。
      const ls = at.map((p) => { const d = Math.atan2(f.y - p.y, f.x - p.x), far = Math.hypot(f.x - p.x, f.y - p.y), hit = g.postOn(p.x, p.y, d, far, 4); return { l: line(p.x, p.y, d, hit?.d ?? far, 12), hit }; }), stuck = ls.filter((q) => q.hit);
      for (const { l } of ls) g.tell(f, l, 0.9, false, false, 'shadow').cast = 'lain';
      yield 0.9;
      // 筋は主の所で重なる。密着していても、受けるのは一本だけにする。
      let cut = false;
      for (const { l } of ls) { const on = inShape(l, g.hero.x, g.hero.y, 10); if (!on || !cut) foeStrike(g, f, l, dmgOf(f), 'cut'); cut ||= on; g.fx({ k: 'swords', x: l.x, y: l.y, a: l.dir, r: l.r, type: 'cut' }); }
      if (stuck.length > 1) { for (const { hit } of stuck.slice(0, 2)) g.smash(circle(hit!.p.x, hit!.p.y, 4)); stagger(g, f, 2.4); return; }
      yield 0.9;
    }, { w: 1.4, when: (g,f) => f.hp < f.max * 0.93 || Math.hypot(g.hero.x-f.x,g.hero.y-f.y) >= 60 }),
    M('dart', 80, 460, 3.5, function* (g, f) { const n = 2 + f.phase; for (let i = 0; i < n; i++) { yield* charge(g, f, { wind: i ? 0.34 : 0.5, dist: 260, speed: 760, rec: 0.05, dmg: 0.95, w: 13, type: 'cut' }); if (crash(g, f, 1.7)) return; yield i === n - 1 ? 0.75 : 0.05; } }),
    // 背負っていない一本の所をくぐる。切れ目を追うなら、子に近いほど短い距離で済む。
    M('orbit', 0, 205, 8, function* (g, f) {
      const turn = f.phase === 1 ? -1 : 1, start = face(g, f), r = 154;
      for (let i = 0; i < (f.phase ? 4 : 3); i++) {
        const gap = start + turn * (1.29 + i * 1.38), dir = gap - Math.PI, wind = i ? 0.66 : 1.02;
        const { x, y } = f, fan = arc(x, y, dir, r, BLADE_FAN);
        pose(f, 'sweep', wind + 0.18, wind);
        g.tell(f, fan, wind, false, false, 'shadow').cast = 'lain';
        const opening = arc(x + Math.cos(gap)*18, y + Math.sin(gap)*18, gap, r-22, 2*Math.PI - BLADE_FAN - 0.14);
        g.tell(f, opening, wind, false, true);
        // 一歩ずつ足を踏み替える。振り始めた扇では向き直らない。
        const old = f.heading, angle = gap + 0.46 - old;
        for (const k of [0.2, 0.57, 0.88, 1]) {
          f.heading = old + k * Math.atan2(Math.sin(angle), Math.cos(angle));
          yield wind / 4;
        }
        if (!onSafe(g, opening)) foeStrike(g, f, fan, dmgOf(f), 'cut', { push: 86 });
        g.fx({ k: 'bladefan', x, y, r, a:dir, type:'cut' });
        yield 0.18;
      }
      yield 0.82;
    }),
  ] }),
  // 動かないに等しい。床の石を互い違いに落とすので、落ちた所へ移る。
  pierman: def({ name: '橋脚の人柱', hp: 2150, dmg: 23, speed: 34, r: 17, poise: 470, weak: { blunt: 0.25, pierce: -0.12, fire: -0.2 }, near: 62, sound: 'armor', moves: [
    // のし掛かりは、下にある物を砕く。支保工を砕けば、載っていた石が自分の上へ落ちて来る。切石を砕かれると、水から逃げる所が減る。
    M('press', 0, 110, 2.2, function* (g, f) {
      yield* blow(g, f, { wind: 0.8, rec: 0.05, shape: 'circle', ahead: 44, reach: 66, type: 'blunt', dmg: 1.3, push: 240, heavy: true, pose: 'slam' });
      const s = circle(f.x + Math.cos(f.heading) * 44 * f.scale, f.y + Math.sin(f.heading) * 44 * f.scale, 60 * f.scale), prop = g.zone.posts.find((p) => p.kind === 'fieldhold' && p.variant === FIELDHOLD.SHORING && inShape(s, p.x, p.y, p.r)); g.smash(s);
      if (prop) { g.fx({ k: 'rock', x: f.x, y: f.y, r: 50, type: 'blunt' }); stagger(g, f, 2.8); return; } yield 0.55;
    }),
    M('courses', 0, 900, 7, function* (g, f) {
      const { x, y } = heart(g, f), a = g.rng.range(0, 1.57), c = Math.cos(a), s = Math.sin(a), k0 = g.rng.int(0, 1);
      for (let k = 0; k < 2 + f.phase; k++) {
        const cs = []; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (((i + j + k + k0) & 1) === 0 && i * i + j * j < 15) cs.push(circle(x + (i * c - j * s) * 84, y + (i * s + j * c) * 84, 50));
        pose(f, 'heave', 1.25, 1); for (const q of cs) g.tell(f, q, 1, false, false, 'shadow'); yield 1;
        for (const q of cs) { foeStrike(g, f, q, dmgOf(f), 'blunt', { push: 60 }); g.fx({ k: 'rock', x: q.x, y: q.y, r: 50, type: 'blunt' }); } g.fx({ k: 'quake', x, y });
        yield 0.25;
      }
      yield 1;
    }, { w: 1.4 }),
    M('hands', 80, 700, 5, (g, f) => spokes(g, f, { n: 3 + f.phase * 2, len: 360, w: 18, wind: 0.85, rec: 0.7, times: 2, type: 'blunt', show: (l) => { for (let d = 56; d < 340; d += 62) g.fx({ k: 'wallhands', x: l.x + Math.cos(l.dir) * d, y: l.y + Math.sin(l.dir) * d, r: 22, a: l.dir }); } })), // 石の間から、積まれた者の手が並んで出る
    M('river', 0, 900, 11, function* (g, f) { const { x, y } = heart(g, f); pose(f, 'guard', 2.4); /* 積んだ切石のそばは高く、水が届かない */ for (const s of [ring(x, y, 340, 210), ring(x, y, 225, 105), circle(x, y, 120)]) { const dry = g.zone.posts.filter((p) => p.kind === 'fieldhold' && p.variant === FIELDHOLD.ASHLARS && inShape(s, p.x, p.y, 48)).map((p) => circle(p.x, p.y, 48)); g.tell(f, s, 0.85, false, false, 'water'); for (const q of dry) g.tell(f, q, 0.85, false, true); yield 0.85; foeStrike(g, f, s, dmgOf(f) * 0.95, 'taint', { slow: 0.8, spare: dry.some((q) => inShape(q, g.hero.x, g.hero.y, 0)) }); g.fx({ k: s.shape === 'ring' ? (s.w > 150 ? 'floodfar' : 'flood') : 'upwell', x, y, r: s.r, type: 'taint' }); } yield 1; }),
    M('masons', 0, 900, 17, (g, f) => call(g, f, ['armor', 'zombie', 'zombie', 'zombie'], { r: 180, pose: 'rise' }), { w: 0.6 }),
  ] }),
  // 灯の輪の外が燃える。三つの灯のどれかへ走り込む。
  wickman: def({ name: '灯芯になった者', hp: 2050, dmg: 24, speed: 72, r: 12, poise: 300, weak: { fire: -0.6, taint: 0.2, blunt: 0.1 }, near: 84, sound: 'ghost', moves: [
    // 芯の鞭も、走った跡も、油の大壺に火を移す。
    M('flare', 0, 100, 2.1, function* (g, f) { yield* blow(g, f, { wind: 0.56, rec: 0.05, reach: 102, w: 2.4, type: 'fire', lunge: 140, burn: 0.2 }); kindle(g, f, arc(f.x, f.y, f.heading, 102 * f.scale, 2.4)); yield 0.4; }),
    // 水桶へ突っ込ませれば、頭の火が消えて長く動けない。
    M('drip', 60, 600, 4.5, function* (g, f) {
      const n = 2 + f.phase;
      for (let i = 0; i < n; i++) {
        yield* charge(g, f, { wind: i ? 0.4 : 0.62, dist: 280, speed: 520, rec: 0.02, w: 18, type: 'fire', trail: 'fire' }); const at = circle(f.x + Math.cos(f.heading) * 14, f.y + Math.sin(f.heading) * 14, f.r + 12); kindle(g, f, at);
        if (fell(g, 'vat', at).length) { g.fx({ k: 'water', x: f.x, y: f.y, r: 60 }); stagger(g, f, 3.2); return; } yield i === n - 1 ? 0.98 : 0.08;
      }
    }),
    // 暗がりの中で明るいのは、立っている葦の灯の足元だけ。打ち終わりに一つ消えるが、二つは残る。
    M('eclipse', 0, 900, 12, function* (g, f) {
      const { x, y } = heart(g, f), a0 = g.rng.range(0, 6.28), n = f.phase ? 2 : 3, lit = f.horde ? [] : holds(g, 'rushlight'), safe = lit.length ? lit.map((p) => circle(p.x, p.y, 54)) : Array.from({ length: n }, (_, i) => { const a = a0 + (i * 6.283) / n, d = g.rng.range(80, 190); return circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 50); });
      pose(f, 'guard', 2.6, 2); g.tell(f, circle(x, y, 380), 2); for (const s of safe) g.tell(f, s, 2, false, true);
      yield 2; if (!safe.some((s) => onSafe(g, s))) foeStrike(g, f, circle(x, y, 380), dmgOf(f) * 1.5, 'fire', { burn: 0.3 });
      strew(g, f, 'blast', 38, 74, 'fire', { x, y })(circle(x, y, 380), safe); if (lit.length > 2) { const p = g.rng.pick(lit); fell(g, 'rushlight', circle(p.x, p.y, 1)); } yield 1.1;
    }, { w: 1.3 }),
    M('wax', 0, 700, 6, function* (g, f) { pose(f, 'heave', 1.5, 0.7); drops(g, f, { n: 9 + f.phase * 5, r: 30, wind: 0.85, every: 0.13, spread: 170, type: 'fire', fx: 'blast', leave: 'fire' }); yield 1.6; }),
    M('turn', 0, 900, 9, function* (g, f) { let n = 0; for (const w of sweepBeam(g, f, { len: 370, w: 12, turn: g.rng.chance(0.5) ? 3.4 : -3.4, dur: 1.9, type: 'fire', pose: 'heave', fx: 'fireray' })) { if (n++) { const on = g.postOn(f.x, f.y, f.heading, 370, 4); if (on) kindle(g, f, circle(on.p.x, on.p.y, 1)); } yield w; } }, { when: P(1) }),
  ] }),
  // 二つ打って一つ休む鼓動。休む拍に近づく。
  heartward: def({ name: '胸の骨の番', hp: 2300, dmg: 25, speed: 52, r: 16, poise: 400, weak: { blunt: 0.2, pierce: -0.12, holy: 0.15 }, near: 56, sound: 'bone', moves: [
    M('rib', 0, 96, 2, function* (g, f) { yield* blow(g, f, { wind: 0.6, rec: 0.1, reach: 102, w: 3, type: 'cut', lunge: 110, push: 180, pose: 'sweep' }); if (g.smash(arc(f.x, f.y, f.heading, 102, 3))) yield* topple(g, f, 2.2); yield 0.4; }), // 太鼓を割ると、拍が途切れて立ち尽くす
    M('beat', 0, 900, 7, function* (g, f) {
      // 二打の境目を越えて内側へ踏み込める。外を叩く予兆は、撥が跳ね返る間から出しておく。
      const n = 2 + Math.min(f.phase, 1);
      for (let k = 0; k < n; k++) {
        const { x, y } = f, core = circle(x, y, 110), edge = ring(x, y, 215, 108);
        pose(f, 'downbeat', 0.87, 0.75);
        g.tell(f, core, 0.75);
        yield 0.75;
        foeStrike(g, f, core, dmgOf(f) * 1.05, 'blunt', { push: 150 });
        g.fx({ k: 'downbeat', x, y });
        g.fx({ k: 'ribrise', x, y, r: core.r, type: 'blunt' });
        g.tell(f, edge, 0.6);
        yield 0.12;
        pose(f, 'upbeat', 1.23, 0.48);
        yield 0.48;
        foeStrike(g, f, edge, dmgOf(f) * 1.05, 'blunt', { push: 150 });
        g.fx({ k: 'upbeat', x, y });
        g.fx({ k: 'ribring', x, y, r: edge.r, type: 'blunt' });
        // 休符には残った太鼓だけが応える。鳴り始めた後に番をひるませても止まらない。
        for (const p of g.zone.posts) {
          if (p.variant !== HOLD.DRUM || Math.hypot(p.x - x, p.y - y) >= 420) continue;
          const s = circle(p.x, p.y, 58);
          g.tell(f, s, 0.7, true);
          g.after(0.7, () => {
            if (f.state === 'dead' || p.variant !== HOLD.DRUM) return;
            foeStrike(g, f, s, dmgOf(f) * 0.8, 'blunt', { push: 130 });
            g.fx({ k: 'ribrise', x: s.x, y: s.y, r: 58, type: 'blunt', text: 'drum' });
          });
        }
        yield 0.75;
      }
      yield 0.6;
    }, { w: 1.4 }),
    // 左右のあばらが、手前から順に閉じる。
    M('cage', 0, 520, 8, function* (g, f) {
      const d = face(g, f), nx = Math.cos(d), ny = Math.sin(d); pose(f, 'grab', 2.4, 0.8);
      for (let i = 1; i <= 5 + f.phase * 2; i++) { const cx = f.x + nx * i * 58, cy = f.y + ny * i * 58, side = i % 2 ? 1 : -1, l = line(cx + ny * 34 * side, cy - nx * 34 * side, d + (Math.PI / 2) * side, 250, 20); g.tell(f, l, 0.8, true); g.after(0.8, () => { if (f.state === 'dead') return; foeStrike(g, f, l, dmgOf(f), 'pierce', { root: 0.3 }); g.fx({ k: 'ribline', x: l.x, y: l.y, a: l.dir, r: 250, type: 'pierce' }); }); yield 0.2; }
      yield 1.5;
    }),
    M('leap', 130, 520, 6, (g, f) => leapTo(g, f, { r: 80, air: 0.6, rec: 1, rings: 1 + f.phase, pose: 'slam', stuck: 2.2 })),
    M('marrow', 0, 900, 16, (g, f) => call(g, f, ['skeleton', 'skeleton', 'skeleton', 'archer', 'archer'], { r: 190 }), { w: 0.6 }),
  ] }),
} satisfies Record<string, FoeDef>);

for (const b of [
  { id: 'turnkey', title: '鍵を呑んだ牢番', line: '開けたら、出ていくだろう。', phases: [0.5] },
  { id: 'undersong', title: '水の下の聖歌隊', line: '息継ぎは、もう要らない。', phases: [0.5] },
  { id: 'ferryman', title: '渡し守', line: '帰りの分は、もらっていない。', phases: [0.5] },
  { id: 'broodmother', title: '根を食う母', line: '縄は、よく肥える。', phases: [0.55] },
  { id: 'foreman', title: '掘りやめぬ頭', line: 'もう一段だけ。', phases: [0.5] },
  { id: 'fallenstar', title: '落ちて来た光', line: '見上げていたのは、どちらだったか。', phases: [0.55] },
  { id: 'nurse', title: '子守りのドロテ', line: '起こさないで。', phases: [0.5] },
  { id: 'ropewife', title: '縄綯いのヒルデ', line: '丈は、もう測ってある。', phases: [0.5] },
  { id: 'swordchild', title: '剣拾いの子', line: 'まだ、一本足りない。', phases: [0.5] },
  { id: 'pierman', title: '橋脚の人柱', line: '重いのは、上の者たちだ。', phases: [0.5] },
  { id: 'wickman', title: '灯芯になった者', line: '消えていない。まだ。', phases: [0.5] },
  { id: 'heartward', title: '胸の骨の番', line: '聞こえるか。わたしには、もう聞こえない。', phases: [0.5] },
  { id: 'nameless', title: '名を消された番人', line: '次の者か。', phases: [0.5] },
] as BossDef[]) BOSSES[b.id] = b;
addLastForms();
export { BOSSES };
