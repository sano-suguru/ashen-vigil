// 町の跡のレイアウト（設計書 §15「置き場所の決まり」の 1）：通り・広場・聖堂の跡・通りに沿った家・家の跡の瓦礫・その種類らしい所の目印。
import { describe, expect, test } from 'vitest';
import { World, G_ROAD, RUIN_CHAPEL, TOWN_KINDS, LANDING_CLEAR } from '../../src/world/world';
import { segDistance } from '../../src/world/place';
import { buildModel, MODEL_VARIANTS } from '../../src/art/models';
import { PIER_TOPS, PIER_DECK_Z, PIER_BOXES } from '../../src/art/pier';
import { model as stackModel } from '../../src/render/stack';
import { HOUSE_R, doorRot, planTown, type TownEnv } from '../../src/world/town';
import { TOWN_NEAR_RIVER } from '../../src/world/history';

// 町ごとに何百回も見るループで使う（import した値はローカル変数にコピーする）。
const NEAR = TOWN_NEAR_RIVER;
/** 渡し場の桟橋のまわりの開けた所の広さ。 */
const LANDING = LANDING_CLEAR;
import { Rng } from '../../src/core/rng';
import { worldsWith } from '../helpers/worlds';
import { CELL, GRID_W } from '../../src/game/constants';
import { eachFootCell, footprint } from '../../src/game/footprint';

const worlds = [12345, 7, 99].map((sd) => new World(sd));
const towns = worlds.flatMap((w) => w.towns.map((t) => ({ w, t, s: w.sites[t.siteId] })));
const streetDist = (t: (typeof towns)[number]['t'], x: number, y: number) => Math.min(...t.streets.map((st) => segDistance(x, y, st)));

describe('町の跡のレイアウト', () => {
  test('どの町の跡にもレイアウトがあり、聖堂の跡は奥の広場に、穢れの元は町の種類の目印（§51）', () => {
    expect(towns.length).toBeGreaterThanOrEqual(6);
    for (const { w, t, s } of towns) {
      expect(Math.hypot(t.chapel.x - t.square.x, t.chapel.y - t.square.y)).toBeLessThan(t.square.r + 40);
      expect([s.sourceX, s.sourceY]).toEqual([t.mark.x, t.mark.y]);
      const tw = w.history.towns.find((o) => o.id === s.town)!;
      expect(s.source?.core).toBe(tw.kind);
      expect(s.source?.cause).toBe(tw.cause);
    }
  });

  test('家は通りに沿って立ち、戸口は通りへ向く。通りと広場の上には立たない', () => {
    for (const { w, t, s } of towns) {
      const houses = w.props.filter((p) => p.kind === 'ruin' && p.variant !== RUIN_CHAPEL && Math.hypot(p.x - s.x, p.y - s.y) < s.r);
      expect(houses.length).toBeGreaterThanOrEqual(3);
      for (const h of houses) {
        const d = streetDist(t, h.x, h.y);
        expect(d).toBeGreaterThan(HOUSE_R);
        expect(d).toBeLessThan(140);
        expect(Math.hypot(h.x - t.square.x, h.y - t.square.y)).toBeGreaterThan(t.square.r + HOUSE_R);
        // 戸口の向きの一歩先は、家の中心より通りか広場に近い。
        const phi = (h.rot ?? 0) + Math.PI / 2;
        const reach = (x: number, y: number) => Math.min(streetDist(t, x, y), Math.hypot(x - t.square.x, y - t.square.y) - t.square.r);
        expect(reach(h.x + Math.cos(phi) * 20, h.y + Math.sin(phi) * 20)).toBeLessThan(reach(h.x, h.y));
      }
      expect(t.lots.filter((l) => l.house).every((l) => houses.some((h) => h.x === l.x && h.y === l.y && h.rot === doorRot(l.door)))).toBe(true);
    }
  });

  test('通りと広場は踏み固められた道の地面', () => {
    for (const { w, t } of towns) {
      const st = t.streets[1];
      const mx = (st.ax + st.bx) / 2, my = (st.ay + st.by) / 2;
      expect(w.ground[Math.floor(mx / CELL) + Math.floor(my / CELL) * GRID_W]).toBe(G_ROAD);
      expect(w.ground[Math.floor(t.square.x / CELL) + Math.floor(t.square.y / CELL) * GRID_W]).toBe(G_ROAD);
    }
  });

  test('瓦礫は家の跡・家の脇・通りの縁に寄り、祭壇の主が起きる距離より外', () => {
    for (const { w, t, s } of towns) {
      const piles = w.piles.filter((p) => p.siteId === s.id);
      expect(piles.length).toBeGreaterThan(0);
      for (const p of piles) {
        expect(Math.hypot(p.x - s.sourceX, p.y - s.sourceY)).toBeGreaterThanOrEqual(100);
        const nearLot = Math.min(...t.lots.map((l) => Math.hypot(l.x - p.x, l.y - p.y)));
        expect(nearLot < 100 || streetDist(t, p.x, p.y) < 50).toBe(true);
      }
    }
  });

  test('町の目印はその種類らしい所に立つ（修道院は聖堂の跡、市は通りの交わる広場、宿屋は入口の脇）', () => {
    for (const { w, t, s } of towns) {
      // レイアウトの目印の所で探す（川べりの桟橋と取り違えない）。
      const m = w.props.find((p) => p.kind === 'townmark' && p.x === t.mark.x && p.y === t.mark.y)!;
      expect(TOWN_KINDS[m.variant]).toBe(t.kind);
      if (t.kind === 'abbey') {
        expect(Math.hypot(m.x - t.chapel.x, m.y - t.chapel.y)).toBeLessThan(1);
        expect(w.props.some((p) => p.kind === 'ruin' && p.variant === RUIN_CHAPEL && Math.hypot(p.x - s.x, p.y - s.y) < s.r)).toBe(false);
      } else expect(w.props.some((p) => p.kind === 'ruin' && p.variant === RUIN_CHAPEL && Math.hypot(p.x - t.chapel.x, p.y - t.chapel.y) < 1)).toBe(true);
      if (t.kind === 'market') expect(t.market && Math.hypot(m.x - t.market.x, m.y - t.market.y) < 1).toBe(true);
      if (t.kind === 'inn') expect(Math.hypot(m.x - t.streets[0].ax, m.y - t.streets[0].ay)).toBeLessThan(s.r * 0.6);
      if (t.kind === 'mill') {
        // 町のそばに川があれば、川べり。
        let river = false;
        for (let a = 0; a < 6.28 && !river; a += 0.26) for (let d = 0; d < s.r * 1.2; d += 16) { if (w.waterEdge(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d) < 0) river = true; }
        // 置き場は町の円の内（半径の 0.85 まで）なので、川が円の 1.2 倍の所にあれば、水まで 80 を少し越えることがある。
        if (river) expect(w.waterEdge(m.x, m.y)).toBeLessThan(90);
      }
    }
  });

  test('町の目印は通りを塞がない（市と修道院を除く）。水車と渡し場は川の手前の岸に立つ', () => {
    for (const { w, t, s } of towns) {
      const m = w.props.find((p) => p.kind === 'townmark' && p.x === t.mark.x && p.y === t.mark.y)!;
      if (t.kind !== 'market' && t.kind !== 'abbey') for (const st of t.streets) expect(segDistance(m.x, m.y, st)).toBeGreaterThanOrEqual(26 + 8);
      if (t.kind === 'mill' || t.kind === 'ferry') {
        // 町の中心から目印までの間に、水はない（向こう岸ではない）。
        for (let k = 0; k <= 20; k++) { const x = s.x + (m.x - s.x) * (k / 20), y = s.y + (m.y - s.y) * (k / 20); expect(w.waterEdge(x, y)).toBeGreaterThanOrEqual(0); }
      }
    }
  });

  test('水車小屋は、川があれば水車のある面（モデルの南）を川へ向ける', () => {
    // 川があるとは、町の中心から TOWN_NEAR_RIVER の内で、中心から見て川に当たること（town.ts の millSpot が水を探す遠さと同じ）。
    // 川が町の円の中でも、少し外でも、水車は川へ向く。農地の水車の町は川がなくても選ばれ、その時は町の外れの低い所に立つ。
    const hasRiver = (w: World, s: (typeof towns)[number]['s']) => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        for (let d = s.r * 0.3; d <= NEAR; d += 16) if (w.waterEdge(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d) < 0) return true;
      }
      return false;
    };
    // 川のある水車村のある世界を、決めた世界のほかにも探す（どの世界にあるかは川の形で変わる）。
    const mills = [...towns];
    for (let sd = 1; sd <= 40 && mills.filter(({ w, t, s }) => t.kind === 'mill' && hasRiver(w, s)).length < 3; sd++) {
      const w = new World(sd);
      for (const t of w.towns) mills.push({ w, t, s: w.sites[t.siteId] });
    }
    let n = 0;
    for (const { w, t, s } of mills) {
      if (t.kind !== 'mill' || !hasRiver(w, s)) continue;
      const m = w.props.find((p) => p.kind === 'townmark' && p.x === t.mark.x && p.y === t.mark.y)!;
      const r = m.rot ?? 0, dx = -Math.sin(r), dy = Math.cos(r);
      const wheel = w.waterEdge(m.x + dx * 60, m.y + dy * 60), door = w.waterEdge(m.x - dx * 60, m.y - dy * 60);
      n++;
      expect(wheel).toBeLessThan(door);
    }
    expect(n).toBeGreaterThan(0);
  });

  test('川が町の円の少し外にあれば、水車小屋は川の側の外れに建ち、水車を川へ向ける', () => {
    // 町の東、中心から 300 の所から先が川（町の円の外、TOWN_NEAR_RIVER の内）。
    const cx = 1000, cy = 1000, R = 170;
    const env: TownEnv = { water: (x) => cx + 300 - x, height: () => 0 };
    // 入口が西（π）の時は、聖堂の跡が東の奥（川の側）に建つ。
    for (const entry of [Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const { mark, chapel } = planTown(new Rng(7), 0, 'mill', cx, cy, R, entry, env);
      expect(Math.hypot(mark.x - chapel.x, mark.y - chapel.y), '聖堂の跡の上には建たない').toBeGreaterThanOrEqual(70);
      expect(mark.x - cx, '川の側（東）の外れ').toBeGreaterThan(R * 0.5);
      // 水車（モデルの南、+y）が川（東、+x）へ向く。
      const dx = -Math.sin(mark.rot);
      expect(dx).toBeGreaterThan(0.9);
      expect(env.water(mark.x, mark.y), '水の上には建たない').toBeGreaterThan(26);
    }
  });

  test('聖堂の跡が川の側に建っても、水車小屋はその脇へずれて川の側に建ち、水車を川へ向ける', () => {
    // 町の東、町の円のすぐ外から TOWN_NEAR_RIVER の内に川。入口はおよそ西なので、聖堂の跡は東の奥（川の側）に建つ。
    const cx = 1000, cy = 1000;
    let n = 0;
    for (const R of [150, 170, 200])
      for (const off of [1.5, 1.8, 2.1])
        for (let seed = 1; seed <= 40; seed++) {
          const env: TownEnv = { water: (x) => cx + R * off - x, height: () => 0 };
          const entry = Math.PI + ((seed % 5) - 2) * 0.15;
          const { mark, chapel } = planTown(new Rng(seed), 0, 'mill', cx, cy, R, entry, env);
          n++;
          const tag = `R ${R}・川 ${R * off}・くじ ${seed}`;
          expect(mark.x - cx, `${tag}：川の側に建つ`).toBeGreaterThan(0);
          expect(-Math.sin(mark.rot), `${tag}：水車が川（東）を向く`).toBeGreaterThan(0.7);
          expect(Math.hypot(mark.x - chapel.x, mark.y - chapel.y), `${tag}：聖堂の跡の上には建たない`).toBeGreaterThanOrEqual(70);
          expect(env.water(mark.x, mark.y), `${tag}：水の上には建たない`).toBeGreaterThan(26);
        }
    expect(n).toBe(360);
  });

  test('水車は、川の岸へまっすぐ向き、聖堂の跡の上には建たない（斜めの岸でも）', () => {
    // 岸がまっすぐな川を、向きを変えて町の円の中（0.9R）・すぐ外（1.1R）・外（1.8R）に置く。岸の法線は th の向き。
    const cx = 1000, cy = 1000, R = 170;
    for (const k of [0.9, 1.1, 1.8])
      for (let i = 0; i < 24; i++) {
        const th = (i / 24) * Math.PI * 2 + 0.07, nx = Math.cos(th), ny = Math.sin(th);
        const env: TownEnv = { water: (x, y) => R * k - ((x - cx) * nx + (y - cy) * ny), height: () => 0 };
        // 入口は川の反対なので、聖堂の跡は川の側の奥に建つ。
        const { mark, chapel, streets } = planTown(new Rng(i + 1), 0, 'mill', cx, cy, R, th + Math.PI, env);
        expect(Math.hypot(mark.x - chapel.x, mark.y - chapel.y), `川 ${k}R・向き ${th.toFixed(2)}：聖堂の跡の上には建たない`).toBeGreaterThanOrEqual(70);
        const wx = -Math.sin(mark.rot), wy = Math.cos(mark.rot);
        expect(wx * nx + wy * ny, `川 ${k}R・向き ${th.toFixed(2)}`).toBeGreaterThan(Math.cos(0.12));
        for (const st of streets) expect(segDistance(chapel.x, chapel.y, st), `川 ${k}R・向き ${th.toFixed(2)}：通りは聖堂の跡に掛からない`).toBeGreaterThanOrEqual(HOUSE_R + 8);
      }
  });

  // 重いループで使う import した値はローカル変数にコピーする（AGENTS.md）。
  const eachFoot = eachFootCell, footOf = footprint, CELL_ = CELL, GRID_W_ = GRID_W, segDist = segDistance, ROAD = G_ROAD;
  const HR = HOUSE_R, plan = planTown, FERRY_MARK = `townmark:${TOWN_KINDS.indexOf('ferry')}`;
  /** 町のモデル（目印・桟橋）が塞ぐマス。 */
  const footCells = (key: string, x: number, y: number, rot: number) => {
    const out = new Set<number>();
    eachFoot(footOf(key)!, x, y, rot, (c) => { out.add(c); });
    return out;
  };
  const cellAt = (x: number, y: number) => Math.floor(x / CELL_) + Math.floor(y / CELL_) * GRID_W_;
  /** 桟橋の先（モデルの南）の向き。 */
  const pierDir = (rot: number) => ({ x: -Math.sin(rot), y: Math.cos(rot) });

  test('渡し場の町：穢れの元の目印は町の中の川の側に建ち、桟橋は川が町の円の外にあっても川の手前の岸に置かれ、町から道が下りる', () => {
    // 岸がまっすぐな川を、向きを変えて町の円の中（0.9R）・すぐ外（1.3R）・外（1.8R）・TOWN_NEAR_RIVER の近く（2.5R）に置く。
    // 入口は川の反対なので、聖堂の跡は川の側の奥に建つ（岸の手前に置く時に、聖堂の跡と重なりうる）。
    const cx = 1000, cy = 1000;
    let n = 0;
    for (const R of [150, 170])
      for (const k of [0.9, 1.3, 1.8, 2.5])
        for (let i = 0; i < 24; i++) {
          const th = (i / 24) * Math.PI * 2 + 0.07, nx = Math.cos(th), ny = Math.sin(th);
          if (R * k > NEAR - 20) continue;
          const env: TownEnv = { water: (x, y) => R * k - ((x - cx) * nx + (y - cy) * ny), height: () => 0 };
          const { mark, chapel, streets, landing, lane, anchors, pileSpots, lots, square } = plan(new Rng(i + 1), 0, 'ferry', cx, cy, R, th + Math.PI + ((i % 5) - 2) * 0.15, env);
          const tag = `R ${R}・川 ${k}R・向き ${th.toFixed(2)}`;
          n++;
          // 穢れの元の目印は町の中（番人や祓いは町の円の内で起きる）。
          expect(Math.hypot(mark.x - cx, mark.y - cy), `${tag}：目印は町の中`).toBeLessThanOrEqual(R);
          expect(env.water(mark.x, mark.y), `${tag}：目印は水の上に建たない`).toBeGreaterThanOrEqual(26);
          expect(Math.hypot(mark.x - chapel.x, mark.y - chapel.y), `${tag}：目印は聖堂の跡の上に建たない`).toBeGreaterThanOrEqual(70);
          // 引き上げた渡し舟は、舟を繋いだ杭（モデルの北）を川へ向ける。
          expect(Math.sin(mark.rot) * nx - Math.cos(mark.rot) * ny, `${tag}：舟の杭が川へ向く`).toBeGreaterThan(0.7);
          // 桟橋は川べり。
          expect(landing, `${tag}：桟橋がある`).not.toBeNull();
          const L = landing!;
          // 桟橋の真ん中は水際、陸の端は岸の上、板の先は水の上。
          const dd = pierDir(L.rot);
          expect(Math.abs(env.water(L.x, L.y)), `${tag}：桟橋の真ん中は水際`).toBeLessThan(12);
          expect(env.water(L.x - dd.x * 25, L.y - dd.y * 25), `${tag}：陸の端は岸の上`).toBeGreaterThan(10);
          for (let u = 6; u <= 45; u += 6) expect(env.water(L.x + dd.x * u, L.y + dd.y * u), `${tag}：板の先まで水の上`).toBeLessThan(0);
          expect(Math.hypot(L.x - chapel.x, L.y - chapel.y), `${tag}：桟橋は聖堂の跡から離れる`).toBeGreaterThanOrEqual(70);
          expect(Math.hypot(L.x - mark.x, L.y - mark.y), `${tag}：桟橋は目印から離れる`).toBeGreaterThanOrEqual(80);
          const d = pierDir(L.rot);
          expect(d.x * nx + d.y * ny, `${tag}：桟橋が水へ張り出す`).toBeGreaterThan(Math.cos(0.15));
          for (const st of streets) expect(segDist(chapel.x, chapel.y, st), `${tag}：通りと道は聖堂の跡に掛からない`).toBeGreaterThanOrEqual(HR + 8);
          // 通りか、桟橋へ下りる道が、桟橋の陸の端の前まで来る。
          expect(Math.min(...streets.map((st) => segDist(L.x, L.y, st))), `${tag}：通りか道が桟橋の前まで`).toBeLessThan(70);
          // 道は水・桟橋・目印の塞ぐ所に掛からない。
          const foot = new Set([...footCells('landing:0', L.x, L.y, L.rot), ...footCells(FERRY_MARK, mark.x, mark.y, mark.rot)]);
          for (const ln of lane) expect(segDist(square.x, square.y, ln), `${tag}：道は広場を横切らない`).toBeGreaterThanOrEqual(square.r);
          for (const ln of lane) expect(segDist(mark.x, mark.y, ln), `${tag}：道は目印の前（場面の建つ所）を空ける`).toBeGreaterThanOrEqual(66);
          for (const ln of lane)
            for (let t = 0; t <= 1; t += 0.02) {
              const x = ln.ax + (ln.bx - ln.ax) * t, y = ln.ay + (ln.by - ln.ay) * t;
              expect(env.water(x, y), `${tag}：道は水に掛からない`).toBeGreaterThan(0);
              expect(foot.has(cellAt(x, y)), `${tag}：道は杭や舟に突き当たらない`).toBe(false);
            }
          // 桟橋（陸の端 25 から水の上の先 45 まで）の上に家を建てない。
          const pier = { ax: L.x - d.x * 25, ay: L.y - d.y * 25, bx: L.x + d.x * 45, by: L.y + d.y * 45 };
          for (const l of lots) expect(segDist(l.x, l.y, pier), `${tag}：桟橋の上に家を建てない`).toBeGreaterThanOrEqual(HR);
          expect(segDist(square.x, square.y, pier), `${tag}：桟橋は広場に掛からない`).toBeGreaterThanOrEqual(square.r + 10);
          expect(segDist(chapel.x, chapel.y, pier), `${tag}：桟橋は聖堂の跡に掛からない`).toBeGreaterThanOrEqual(HR + 14);
          expect(segDist(mark.x, mark.y, pier), `${tag}：桟橋は目印の舟に掛からない`).toBeGreaterThanOrEqual(26 + 14);
          // 桟橋へ下りる道は桟橋の陸の端まで来るので除く。
          for (const st of streets.filter((o) => !lane.includes(o))) for (let t = 0; t <= 1; t += 0.1) expect(segDist(pier.ax + (pier.bx - pier.ax) * t, pier.ay + (pier.by - pier.ay) * t, st), `${tag}：桟橋は通りに掛からない`).toBeGreaterThanOrEqual(8 + 14);
          // 町の外の道の脇や縁に、町の物（場面のアンカー・瓦礫）を置かない。
          for (const a of anchors) if (a.kind === 'road') expect(Math.hypot(a.x - cx, a.y - cy), `${tag}：通りの脇のアンカーは町の中`).toBeLessThan(R * 1.1);
          for (const p of pileSpots) for (const ln of lane) if (Math.hypot(p.x - cx, p.y - cy) > R * 1.2) expect(segDist(p.x, p.y, ln), `${tag}：町の外の道の縁に瓦礫を置かない`).toBeGreaterThan(30);
        }
    expect(n).toBeGreaterThan(150);
  });

  test('渡し場の町：川が町の円の中か、すぐ外にあっても、目印・桟橋・通りは聖堂の跡に掛からない（入口の向きがずれても）', () => {
    const cx = 1000, cy = 1000;
    for (const R of [150, 170])
      for (const k of [0.6, 0.8, 1.0, 1.1])
        for (let i = 0; i < 48; i++)
          for (const de of [-0.6, -0.3, 0, 0.3, 0.6]) {
            const th = (i / 48) * Math.PI * 2 + 0.07, nx = Math.cos(th), ny = Math.sin(th);
            const env: TownEnv = { water: (x, y) => R * k - ((x - cx) * nx + (y - cy) * ny), height: () => 0 };
            const { mark, chapel, streets, landing } = plan(new Rng(i + 1), 0, 'ferry', cx, cy, R, th + Math.PI + de, env);
            const tag = `R ${R}・川 ${k}R・向き ${th.toFixed(2)}・入口のずれ ${de}`;
            expect(Math.hypot(mark.x - chapel.x, mark.y - chapel.y), tag).toBeGreaterThanOrEqual(70);
            if (landing) expect(Math.hypot(landing.x - chapel.x, landing.y - chapel.y), tag).toBeGreaterThanOrEqual(70);
            for (const st of streets) expect(segDist(chapel.x, chapel.y, st), `${tag}：通りと道は聖堂の跡に掛からない`).toBeGreaterThanOrEqual(HR + 8);
          }
  });

  test('桟橋が川の側から外れた池の岸に置かれても、陸ではなく水へ張り出す', () => {
    // 町の東 420 から川、北東（川の向きから 70° ほど）120 の所に池。
    const cx = 1000, cy = 1000, R = 170, pa = (70 * Math.PI) / 180, px = cx + Math.cos(pa) * 150, py = cy + Math.sin(pa) * 150;
    const water = (x: number, y: number) => Math.min(cx + 420 - x, Math.hypot(x - px, y - py) - 30);
    for (const entry of [Math.PI, Math.PI * 0.8, -Math.PI * 0.8]) {
      const { landing } = plan(new Rng(5), 0, 'ferry', cx, cy, R, entry, { water, height: () => 0 });
      const L = landing!, d = pierDir(L.rot);
      expect(water(L.x + d.x * 30, L.y + d.y * 30), '桟橋の先は水').toBeLessThan(0);
      expect(water(L.x - d.x * 25, L.y - d.y * 25), '陸の端は岸').toBeGreaterThan(0);
    }
  });

  test('桟橋は、町の円の外ではほかの場所や世界の道のある所（env.free）を避けて岸に置く。どこにも置けなければ置かない', () => {
    // 町の東 1.8R から川。川の向き（東）の正面の岸の辺りに、世界の道が川を渡っている。
    const cx = 1000, cy = 1000, R = 170;
    const water = (x: number) => cx + R * 1.8 - x;
    // 世界の道は y が中心の ±70 の帯。ほかの場所は（R×1.4, -110）のまわり 50（桟橋への道もこれは避ける）。
    const other = (x: number, y: number) => Math.hypot(x - (cx + R * 1.4), y - (cy - 110)) < 50;
    const free = (x: number, y: number, roads = true) => Math.hypot(x - cx, y - cy) <= R || (!other(x, y) && (!roads || Math.abs(y - cy) > 70));
    for (const entry of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const { landing, lane } = plan(new Rng(9), 0, 'ferry', cx, cy, R, entry, { water: (x) => water(x), height: () => 0, free });
      const dd = pierDir(landing!.rot);
      expect(free(landing!.x, landing!.y) && free(landing!.x - dd.x * 25, landing!.y - dd.y * 25), '道のある所に置かない').toBe(true);
      for (const ln of lane) for (let t = 0; t <= 1; t += 0.02) expect(other(ln.ax + (ln.bx - ln.ax) * t, ln.ay + (ln.by - ln.ay) * t), '桟橋への道はほかの場所を通らない').toBe(false);
      expect(Math.abs(water(landing!.x)), '水際').toBeLessThan(12);
    }
    const none = plan(new Rng(9), 0, 'ferry', cx, cy, R, Math.PI, { water: (x) => water(x), height: () => 0, free: (x, y) => Math.hypot(x - cx, y - cy) <= R });
    expect(none.landing).toBeNull();
    expect(none.lane).toEqual([]);
    expect(Math.hypot(none.mark.x - cx, none.mark.y - cy), '目印は町の中に建つ').toBeLessThanOrEqual(R);
  });

  test('桟橋は、陸の部分が水を跨がず、水の上の先も世界の道（浅瀬）やほかの場所に掛からない', () => {
    // 町の東 1.8R から川。岸の手前、水際から 10〜22 の所に細い入り江（陸の部分が跨ぎうる）。
    // 浅瀬の道は川の中、水際から 30 より先で y が中心の ±40 の所（桟橋の先が掛かりうる）。
    const cx = 1000, cy = 1000, R = 170, bank = cx + R * 1.8;
    const inlet = (x: number, y: number) => x > bank - 22 && x < bank - 10 && Math.abs(y - cy) < 60;
    const water = (x: number, y: number) => (inlet(x, y) ? -1 : bank - x);
    const ford = (x: number, y: number) => x > bank + 30 && Math.abs(y - cy) < 40;
    const free = (x: number, y: number, roads = true) => !roads || !ford(x, y);
    for (const entry of [Math.PI, Math.PI * 0.8, -Math.PI * 0.8]) {
      const { landing } = plan(new Rng(4), 0, 'ferry', cx, cy, R, entry, { water, height: () => 0, free });
      const L = landing!, d = pierDir(L.rot);
      for (let u = -25; u <= 45; u += 2) {
        const x = L.x + d.x * u, y = L.y + d.y * u;
        expect(inlet(x, y), '陸の部分が入り江を跨がない').toBe(false);
        expect(ford(x, y), '先が浅瀬の道に掛からない').toBe(false);
      }
    }
  });

  test('桟橋は川の向こう岸に置かず、細い流れを渡りきらない', () => {
    // 町の東 1.2R に幅 24 の細い流れ、その先 2R から広い川。桟橋は向こう岸にも、細い流れを渡る橋のようにも置かない
    // （細い流れの岸に置くなら陸の側へずらし、板の先は流れの中で止まる）。
    const cx = 1000, cy = 1000, R = 170;
    const water = (x: number) => { const u = x - cx; return Math.min(Math.max(R * 1.2 - u, u - R * 1.2 - 24), R * 2 - u); };
    for (const entry of [Math.PI, Math.PI / 2, -Math.PI / 2]) {
      const { landing, mark } = plan(new Rng(3), 0, 'ferry', cx, cy, R, entry, { water: (x) => water(x), height: () => 0 });
      expect(mark.x - cx, '目印は手前').toBeLessThan(R * 1.2);
      if (!landing) continue;
      const d = pierDir(landing.rot);
      expect(landing.x + Math.sin(landing.rot) * 25 - cx, '陸の端は手前の岸').toBeLessThan(R * 1.2);
      expect(water(landing.x + d.x * 45), '板の先は流れの中').toBeLessThan(0);
      expect(water(landing.x + d.x * 36), '板は水の上へ出る').toBeLessThan(0);
    }
  });

  test('桟橋は、板とその下の型と、板の上に出る杭ごと（舟を繋いだ杭は根元から、綱と一緒に）の型に分けて描き、分けた型を合わせると全体になる', () => {
    const whole = buildModel('landing', 0), n = MODEL_VARIANTS.landing, W = whole.w, D = whole.d, H = whole.h;
    expect(n).toBe(2 + PIER_TOPS.length);
    expect(PIER_BOXES.length).toBe(n);
    const owner = new Int32Array(whole.vox.length).fill(-1);
    for (let v = 1; v < n; v++) {
      const m = buildModel('landing', v), [x0, x1, y0, y1] = PIER_BOXES[v];
      // 型の四角だけの小さなモデル（全体の大きさで焼かない）。
      expect([m.w, m.d, m.h]).toEqual([x1 - x0, y1 - y0, H]);
      if (v > 1) expect((x1 - x0) * (y1 - y0), `杭の型 ${v} は小さい`).toBeLessThanOrEqual(3);
      let cells = 0;
      for (let z = 0; z < H; z++)
        for (let y = 0; y < m.d; y++)
          for (let x = 0; x < m.w; x++) {
            const c = m.vox[m.idx(x, y, z)];
            if (!c) continue;
            cells++;
            const k = (x + x0) + (y + y0) * W + z * W * D;
            expect(c, `型 ${v} のボクセルの色`).toBe(whole.vox[k]);
            expect(owner[k], `型 ${v} と型 ${owner[k]} が同じボクセルを持つ`).toBe(-1);
            owner[k] = v;
            if (v === 1) expect(z, '板の型の、舟を繋いだ杭の列でない所').toBeLessThanOrEqual(PIER_DECK_Z);
          }
      expect(cells, `型 ${v} は空でない`).toBeGreaterThan(0);
    }
    for (let k = 0; k < whole.vox.length; k++) if (whole.vox[k]) expect(owner[k], `全体のボクセル ${k} がどの型にもない`).toBeGreaterThan(0);
    // 舟を繋いだ杭（陸の端の脇）は根元から一本ごと：板の型に、その杭の板より下が入らない。
    for (const [x, y] of PIER_TOPS.slice(0, 2)) for (let z = 0; z <= PIER_DECK_Z; z++) if (whole.vox[x + y * W + z * W * D]) expect(owner[x + y * W + z * W * D]).toBeGreaterThan(1);
  });

  test('冬の桟橋の分けた型は、雪を積もらせた全体から切る（杭を板の高さで切った所に雪が載らない）', () => {
    const whole = stackModel('landing', 0, 3);
    for (let v = 1; v < MODEL_VARIANTS.landing; v++) {
      const m = stackModel('landing', v, 3), [x0, , y0] = PIER_BOXES[v];
      for (let z = 0; z < m.h; z++)
        for (let y = 0; y < m.d; y++)
          for (let x = 0; x < m.w; x++) {
            const c = m.vox[m.idx(x, y, z)];
            if (c) expect(c).toBe(whole.vox[whole.idx(x + x0, y + y0, z)]);
          }
    }
  });

  test('世界の渡し場の町：目印は町の中、桟橋は川べりで、まわりは開け、桟橋へ下りる道は踏み固められて木が生えない', () => {
    // 桟橋のある渡し場の町のある世界を探す（どの世界にあるかは川の形で変わる）。
    let n = 0;
    for (const w of worldsWith((o) => o.towns.some((t) => t.kind === 'ferry' && t.landing), 2)) {
      const sd = w.seed;
      for (const t of w.towns) {
        if (t.kind !== 'ferry') continue;
        const s = w.sites[t.siteId];
        expect(Math.hypot(t.mark.x - s.x, t.mark.y - s.y), `シード ${sd}：目印は町の中`).toBeLessThanOrEqual(s.r);
        // 川があれば、目印（引き上げた渡し舟）は町の中の川の側に建つ（桟橋がなくても）。
        let ra: number | null = null, rd = Infinity;
        for (let a = 0; a < 6.28; a += 0.1) for (let d = s.r * 0.3; d < NEAR; d += 8) if (w.waterEdge(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d) < 0) { if (d < rd) { rd = d; ra = a; } break; }
        if (ra != null) expect(Math.cos(Math.atan2(t.mark.y - s.y, t.mark.x - s.x) - ra), `シード ${sd}：目印は川の側`).toBeGreaterThan(0);
        if (!t.landing) continue;
        n++;
        const L = t.landing;
        // 目印（引き上げた渡し舟）は町の中の川の側（桟橋の側）に建つ。
        expect((t.mark.x - s.x) * (L.x - s.x) + (t.mark.y - s.y) * (L.y - s.y), `シード ${sd}：目印は川の側`).toBeGreaterThan(0);
        expect(w.props.some((p) => p.kind === 'landing' && p.x === L.x && p.y === L.y), `シード ${sd}：桟橋が置かれる`).toBe(true);
        expect(w.waterEdge(L.x, L.y), `シード ${sd}：川べり`).toBeLessThan(60);
        expect(w.props.some((p) => (p.kind === 'tree' || p.kind === 'rock' || p.kind === 'cliff' || p.kind === 'bush' || p.kind === 'herb') && Math.hypot(p.x - L.x, p.y - L.y) < LANDING), `シード ${sd}：桟橋のまわりは開けている`).toBe(false);
        // 瓦礫・壺や木箱は桟橋の板の上に置かない。
        expect(w.piles.some((p) => Math.hypot(p.x - L.x, p.y - L.y) < 46), `シード ${sd}：桟橋に瓦礫がない`).toBe(false);
        expect(w.caches.some((c) => Math.hypot(c.x - L.x, c.y - L.y) < 46), `シード ${sd}：桟橋に壺や木箱がない`).toBe(false);
        // 町の円の外なら、世界の道（橋のたもと・浅瀬）から離れている。
        if (Math.hypot(L.x - s.x, L.y - s.y) > s.r)
          for (const r of w['roads']) for (let i = 0; i < r.length - 1; i++) expect(segDist(L.x, L.y, { ax: r[i].x, ay: r[i].y, bx: r[i + 1].x, by: r[i + 1].y }), `シード ${sd}：世界の道から離れる`).toBeGreaterThanOrEqual(50);
        for (const ln of t.lane) {
          const len = Math.hypot(ln.bx - ln.ax, ln.by - ln.ay);
          for (let d = 0; d <= len; d += 8) {
            const x = ln.ax + ((ln.bx - ln.ax) * d) / len, y = ln.ay + ((ln.by - ln.ay) * d) / len;
            expect(w.groundAt(x, y), `シード ${sd}：道の地面`).toBe(ROAD);
          }
          expect(w.props.some((p) => (p.kind === 'tree' || p.kind === 'rock') && segDist(p.x, p.y, ln) < 8), `シード ${sd}：道に木や岩がない`).toBe(false);
        }
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('町の跡の壺・木箱は通りの上に置かない', () => {
    for (const { w, t, s } of towns) {
      for (const c of w.caches) {
        if (Math.hypot(c.x - s.x, c.y - s.y) > s.r * 1.2) continue;
        expect(w.groundAt(c.x, c.y)).not.toBe(G_ROAD);
        for (const st of t.streets) expect(segDistance(c.x, c.y, st)).toBeGreaterThanOrEqual(8);
      }
    }
  });

  test('レイアウトのアンカー（戸口・広場・祭壇）がある', () => {
    for (const { w, s } of towns) {
      const a = w.anchors.filter((o) => o.site === s.id);
      for (const k of ['door', 'square', 'source', 'chapel'] as const) expect(a.some((o) => o.kind === k)).toBe(true);
    }
  });
});

describe('町の跡の名もない骨（§20）', () => {
  test('戸口の前・広場・祭壇のまわりに寄る（何が起きたかが読めるように）', async () => {
    const { newGame } = await import('../helpers/game');
    const g = newGame();
    let n = 0;
    for (const t of g.world.towns) {
      const a = g.world.anchors.filter((o) => o.site === t.siteId && (o.kind === 'door' || o.kind === 'square' || o.kind === 'source'));
      // 古戦場の骨は、いちばん近い場所（町の跡のこともある）の物になるので除く。
      const b = g.world.history.battle;
      for (const r of g.remains.filter((o) => o.site === t.siteId && o.rid === -1 && !o.starved && Math.hypot(o.x - b.x, o.y - b.y) > b.r * 0.7)) {
        expect(a.some((o) => Math.hypot(o.x - r.x, o.y - r.y) < 40)).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(10);
  });
});

describe('落ちた集落の跡の瓦礫', () => {
  test('崩れた家の脇に寄る（場所の円より外の家でも）', async () => {
    const { newGame, run } = await import('../helpers/game');
    const Places = await import('../../src/game/settlement');
    const { isWall, isGate, bodyRect } = await import('../../src/game/buildings');
    const g = newGame();
    run(g, 0.1);
    const s = g.home;
    const before = g.world.piles.length;
    Places.fall(g, s);
    const houses = g.bOf(s).filter((b) => b.broken && !isWall(b.type) && !isGate(b.type));
    const added = g.world.piles.slice(before);
    expect(added.length).toBeGreaterThan(0);
    const beside = added.filter((p) => houses.some((b) => { const r = bodyRect(b); return Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1)) < 40; }));
    expect(beside.length / added.length).toBeGreaterThan(0.6);
  });
});
