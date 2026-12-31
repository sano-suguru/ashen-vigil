// 農地と古戦場の主の間：地形へ誘い込む者への見返り（src/world/gen/arena/field.ts の物と、src/game/bosses.ts・deep-bosses.ts の技）。
import { expect, test } from 'vitest';
import { BOSS_ART } from '../../src/art/stack/boss';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import '../../src/game/deep-bosses';
import { circle } from '../../src/game/combat';
import type { Foe } from '../../src/game/types';
import { FIELDHOLD as F } from '../../src/world/land/fieldhold';
import { act } from '../helpers/game';

/** 主の間へ入り、指定の物を一つだけ残す。主と主人公は、その物を挟んで向かい合う（gap は物から主まで、past は物から主人公まで）。 */
function face(place: string, id: string, variant: number | null, gap: number, past: number) {
  const g = new Game({ seed: 1 }); g.enter(place); g.level = 40; g.refresh(); const f = g.spawnPack(g.zone.packs.findIndex((p) => p.boss === id)).find((q) => q.boss)!; g.foes = [f];
  const p = variant === null ? null : g.zone.posts.find((q) => q.kind === 'fieldhold' && q.variant === variant)!, x = p?.x ?? f.x, y = p?.y ?? f.y; g.zone.posts.splice(0, Infinity, ...(p ? [p] : []));
  let a = 0; for (let k = 0; k < 24; k++) { a = k * 0.2618; const c = Math.cos(a), n = Math.sin(a); if (g.zone.fits(x + c * past, y + n * past, 8) && g.zone.fits(x - c * gap, y - n * gap, 8) && g.zone.fits(x - c * (gap - 30), y - n * (gap - 30), 8)) break; }
  f.x = x - Math.cos(a) * gap; f.y = y - Math.sin(a) * gap; g.hero.x = x + Math.cos(a) * past; g.hero.y = y + Math.sin(a) * past;
  return { g, f, p: p!, a };
}
/** 技を一つ、終わるかよろめくまで進める。受けた数と、よろめいたかを返す。 */
function run(g: Game, f: Foe, move: string, secs = 9): { hits: number; fell: boolean } {
  f.state = 'act'; f.script = FOES[f.kind].moves.find((m) => m.id === move)!.run(g, f); f.wait = 0; const script = f.script; let hits = 0;
  for (let i = 0; i < secs * 60; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); if (g.hero.hp < g.stats.hp - 1) hits++; if ((f.state as string) === 'stagger') return { hits, fell: true }; if (f.script !== script) break; }
  return { hits, fell: false };
}

test('門扉の守備長は、門柱へ突進すると柱を折ってよろめく', () => {
  const { g, f } = face('fort', 'warden', F.GATEPOST, 120, 60); expect(run(g, f, 'ram').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('騎手が火薬の樽へ駆け込むと、樽が爆ぜて長くよろめく', () => {
  const { g, f } = face('bridge', 'rider', F.KEGS, 140, 120); expect(run(g, f, 'charge').fell).toBe(true); for (let i = 0; i < 60; i++) g.update(act({}, g));
  expect(g.zone.posts).toHaveLength(0); expect(f.state).toBe('stagger');
});
test('牢番の鎖は、柱に巻き付いて主人公まで届かない', () => {
  const { g, f } = face('fortdeep', 'turnkey', F.CHAINPOST, 90, 70), r = run(g, f, 'chains'); expect(r.fell).toBe(true); expect(r.hits).toBe(0); expect(g.zone.posts).toHaveLength(0);
});
test('ヒルデの縄が荷の櫓に当たると、荷が落ちる', () => {
  const { g, f } = face('gallowsdeep', 'ropewife', F.LOAD, 50, 74); run(g, f, 'lash'); for (let i = 0; i < 60; i++) { g.hero.hp = g.stats.hp; g.update(act({}, g)); } expect(g.zone.posts).toHaveLength(0);
});
test('人柱の川の水は、積んだ切石のそばへは届かない', () => {
  const wet = face('bridgedeep', 'pierman', F.ASHLARS, 60, 34); expect(run(wet.g, wet.f, 'river').hits).toBe(0);
  const { g, f, p } = face('bridgedeep', 'pierman', F.ASHLARS, 60, 34); g.smash(circle(p.x, p.y, 4)); expect(run(g, f, 'river').hits).toBeGreaterThan(0);
});
test('人柱が支保工を砕くと、載っていた石を自分がかぶる', () => {
  const { g, f } = face('bridgedeep', 'pierman', F.SHORING, 48, 44); expect(run(g, f, 'press').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('剣拾いの子は、土の柱へ駆け込むと崩してよろめく', () => {
  const { g, f } = face('swordsdeep', 'swordchild', F.EARTHPIER, 110, 60); expect(run(g, f, 'dart').fell).toBe(true); expect(g.zone.posts).toHaveLength(0);
});
test('剣塚の骸の地を走る剣は、大剣の列で止まる', () => {
  const { g, f } = face('swords', 'swordheap', F.BLADEWALL, 110, 90); expect(run(g, f, 'thicket').hits).toBe(0);
});

test('片扉が割れた後は、閂で押す・地を突く・三連撃・跳び込みを姿から読める', () => {
  const {g,f} = face('fort','warden',null,28,30);
  f.phase = 1;
  const art = BOSS_ART['warden:1'].n;
  for (const [id,sequence] of [
    ['bash',['attack']], ['gate',['slam']], ['fury',['sweep','backhand','chop']], ['cross',['leap']],
  ] as const) {
    const script = FOES.warden.moves.find(m=>m.id===id)!.run(g,f), seen:string[] = [];
    for (const _ of script) {
      if (f.pose !== seen.at(-1)) seen.push(f.pose);
      expect(art).toHaveProperty(f.pose);
    }
    expect(seen,id).toEqual(sequence);
  }
});

test('牢番は左手で鎖を引いて格子を下ろし、右手の鍵と音で次に開く房を知らせる', () => {
  const {g,f} = face('fortdeep','turnkey',null,46,80);
  const script = FOES.turnkey.moves.find(m=>m.id==='last')!.run(g,f);
  let n=0;
  for (const dt of script) {
    const fx = g.takeFx();
    if (dt < 0.8) continue;
    if (n===4) {
      expect(f.pose).toBe('stagger');
      expect(dt).toBeGreaterThan(2);
      n++;
      continue;
    }
    const key = n++ % 2 === 1;
    expect(f.pose).toBe(key?'lock':'grab');
    expect(BOSS_ART.turnkey.n).toHaveProperty(f.pose);
    if (!key) {
      expect(fx.some(e=>e.k==='stir' && e.text==='shackle')).toBe(true);
      continue;
    }
    const cell = g.tells.filter(t=>t.safe).at(-1)!;
    expect(f.heading).toBeCloseTo(Math.atan2(cell.y-f.y,cell.x-f.x));
    expect(fx.find(e=>e.k==='stir' && e.text==='coin')).toMatchObject({x:cell.x,y:cell.y});
  }
  expect(n).toBe(5);
});

test('柱と檻が立った地下牢で、格子が落ちた後の一房へ壁抜けや回避なしでも届く', () => {
  const g = new Game({seed:42});
  g.enter('fortdeep');
  const f = g.spawnPack(g.zone.packs.findIndex(p=>p.boss==='turnkey')).find(q=>q.boss)!;
  g.foes = [f];
  const h = g.hero;
  let count=0;
  for (const dist of [60,110,178,216]) for (let i=0;i<24;i++) {
    const angle=i*Math.PI/12;
    h.x=f.x+Math.cos(angle)*dist; h.y=f.y+Math.sin(angle)*dist;
    if (!g.zone.fits(h.x,h.y,h.r)) continue;
    g.tells.length=0;
    h.ghost=2;
    const last = FOES.turnkey.moves.find(m=>m.id==='last')!.run(g,f);
    for (const _ of last) {
      const t=g.tells.find(q=>q.safe);
      if (!t) continue;
      const dx=t.x-h.x, dy=t.y-h.y, d=Math.hypot(dx,dy);
      expect(g.zone.fits(t.x,t.y,14)).toBe(true);
      expect(d-t.r+6).toBeLessThan(108*(t.dur-0.25));
      for (let w=0;w<d-t.r+6;w+=2) {
        const x=h.x+dx*w/d, y=h.y+dy*w/d;
        expect(g.zone.fits(x,y,h.r)).toBe(true);
        expect(Math.hypot(x-f.x,y-f.y)).toBeGreaterThan(f.r+h.r);
      }
      count++;
      break;
    }
  }
  expect(count).toBeGreaterThan(52);
});
