// 穢れの元：穢れの元は場所が持つ物、穢し方は落ち方。名は死に方の言葉＋物の名。
import { describe, expect, test } from 'vitest';
import { footprint, footBox, SCENE_SOLIDS } from '../../src/game/footprint';
import '../../src/art/models'; // scatter は models から import される形で import する（単独で import すると、循環 import の順で値がまだない）
import { RELIC } from '../../src/art/scatter';
import { World, shedOutline, shedArea, SOLID_SCENE, POOL_HALF as POOL_HALF__, poolSpread, somePoolCell, ROPE_END, STARVED_HALF, SHROUD_HALF as SHROUD_HALF__, G_ROAD as G_ROAD__, G_WATER as G_WATER__, G_FORD as G_FORD__, G_BRIDGE as G_BRIDGE__, G_VILLAGE, N_BUILDING, N_WALL, N_BLOCK, GRANARY_DOOR, refamine, layStarved, type SceneMemo } from '../../src/world/world';
import type { PlacedScene, SceneItem, SceneThing } from '../../src/world/scenes';
import { friendlyPassable } from '../../src/world/nav';
import { causeOfFall, makeSource, markSource } from '../../src/world/source';
import * as Miasma from '../../src/game/miasma';
import { findTarget, interact } from '../../src/interact';
import { teleport, run, toDay } from '../helpers/game';
import { lordOf, hasLord } from '../../src/game/expedition';
import * as Places from '../../src/game/settlement';
import { newGame } from '../helpers/game';
import { worldsWithCause, seedWith } from '../helpers/worlds';
import { CELL as CELL__ } from '../../src/game/constants';
import { onTownStreet as onTownStreet_ } from '../../src/world/town';
// ループの中で読むので、ローカル変数にコピーする（AGENTS.md）。
const onTownStreet = onTownStreet_;
const POOL_HALF = POOL_HALF__, SHROUD_HALF = SHROUD_HALF__, G_ROAD = G_ROAD__, G_WATER = G_WATER__, G_FORD = G_FORD__, G_BRIDGE = G_BRIDGE__, CELL = CELL__;
import { burntAt } from '../../src/render/burnt';
import { corpse, starved } from '../../src/art/stack/resident';
import { Part } from '../../src/art/stack/kit';

const worlds = [12345, 7, 99].map((sd) => new World(sd));
/** 飢えで落ちた廃村のある世界（まれで、12345・7・99 にはない）。 */
let famineMemo: World[] | null = null, forsakenMemo: World[] | null = null;
/** 見捨てられて落ちた廃村のある世界。 */
const forsakenWorlds = () => (forsakenMemo ??= worldsWithCause('abandoned', 2));
const famineWorlds = () => (famineMemo ??= worldsWithCause('famine', 2));
type Seg = [number, number, number, number];
/** 飢えた骸の体の軸（描く向きに沿って、頭から足まで）。 */
const bodyAxis = (it: { x: number; y: number; rot: number }): Seg => [it.x - Math.cos(it.rot) * 11, it.y - Math.sin(it.rot) * 11, it.x + Math.cos(it.rot) * 11, it.y + Math.sin(it.rot) * 11];
function segPoint(px: number, py: number, s: Seg): number {
  const dx = s[2] - s[0], dy = s[3] - s[1], t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (py - s[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - s[0] - dx * t, py - s[1] - dy * t);
}
function segSeg(a: Seg, b: Seg): number {
  let g = Infinity;
  for (let i = 0; i <= 24; i++) { const t = i / 24; g = Math.min(g, segPoint(a[0] + (a[2] - a[0]) * t, a[1] + (a[3] - a[1]) * t, b), segPoint(b[0] + (b[2] - b[0]) * t, b[1] + (b[3] - b[1]) * t, a)); }
  return g;
}
const axisGap = segSeg;

describe('穢れの元', () => {
  test('特別な場所・歴史の場所は、真ん中の目印が穢れの元で、祭壇は置かない', () => {
    const g = newGame();
    const w = g.world;
    const marks = w.sites.filter((s) => markSource(s));
    expect(marks.length).toBeGreaterThan(0);
    for (const s of marks) {
      const lm = w.props.find((p) => p.kind === 'landmark' && Math.hypot(p.x - s.x, p.y - s.y) < 1);
      expect(lm, s.name).toBeTruthy();
      // 崩れた大橋は目印が川の上なので、鎮める所だけ岸辺に置く。
      if (s.special !== 'bridge') expect([s.sourceX, s.sourceY]).toEqual([s.x, s.y]);
      expect(Miasma.hasSource(s)).toBe(true);
      expect(Miasma.quell(s).now).toBe('鎮める'); // 打ち砕かず、ひざまずいて祈る
      expect(Miasma.sourceName(s)).not.toBe('祭壇');
      // 前の立てる所から、穢れの元として調べられる。
      const f = w.sourceFront(s);
      expect(friendlyPassable(w.nav[w.cellOf(f.x, f.y)]), s.name).toBe(true);
      teleport(g, f.x, f.y);
      const t = findTarget(g);
      expect(t?.kind, s.name).toBe('altar');
    }
    // 主は、目印の前に立つと起きる（大きな目印の真ん中からは測らない）。墓所の主は、あふれた骨の一体だけ（主は名のある場所にだけいる）。
    toDay(g);
    for (const s of marks.filter((o) => o.kind === 'graveyard' && !hasLord(g, o))) {
      g.undead = g.undead.filter((u) => u.leash !== s.id);
      const f = w.sourceFront(s);
      teleport(g, f.x, f.y);
      run(g, 0.5);
      expect(lordOf(g, s.id), s.name).toBeFalsy();
    }
    const lorded = marks.filter((o) => hasLord(g, o));
    expect(lorded.length).toBeGreaterThan(0);
    for (const s of lorded) {
      const f = w.sourceFront(s);
      g.undead = g.undead.filter((u) => u.leash !== s.id);
      teleport(g, f.x, f.y);
      run(g, 0.5);
      expect(lordOf(g, s.id), s.name).toBeTruthy();
      g.undead = g.undead.filter((u) => u.leash !== s.id);
    }
    // 目印のどの側から近づいても、主は起きる（前の立てる所の反対側の、北の縁からでも）。
    for (const s of lorded) {
      // 墓所は集落の近くに多く、ここまでの間に近くの騎士が主を討って鎮めていることがある。
      if (s.special === 'bridge' || !Miasma.sourceUp(g, s)) continue;
      g.undead = g.undead.filter((u) => u.leash !== s.id);
      g.siteState[s.id].lordDownDay = -1;
      let at: { x: number; y: number } | null = null;
      for (let d = 10; d < 200 && !at; d += 4) if (friendlyPassable(w.nav[w.cellOf(s.x, s.y - d)])) at = { x: s.x, y: s.y - d };
      if (!at) continue;
      teleport(g, at.x, at.y);
      run(g, 0.5);
      expect(lordOf(g, s.id), `${s.name}（北の縁）`).toBeTruthy();
      expect(findTarget(g)?.kind, `${s.name}（北の縁から調べる）`).toBe('altar');
      g.undead = g.undead.filter((u) => u.leash !== s.id);
    }
    // 縁はモデルの形で見る：外接する円の内でも、モデルから離れた所（細長い目印の短い辺の側など）を通り過ぎても起きない。
    for (const s of marks) {
      const i = w.markIndex(s), R = w.markReach(s);
      // 首切り役人は、目印から離れた刑場の首切り台に寄っても起きる（headsman.test.ts で確かめる）。
      if (i < 0 || s.special === 'gallows') continue;
      g.undead = g.undead.filter((u) => u.leash !== s.id);
      g.siteState[s.id].lordDownDay = -1;
      const f = w.sourceFront(s);
      let at: { x: number; y: number } | null = null;
      for (let a = 0; a < 6.3 && !at; a += 0.2) {
        const x = s.x + Math.cos(a) * (R + 20), y = s.y + Math.sin(a) * (R + 20);
        if (friendlyPassable(w.nav[w.cellOf(x, y)]) && !w.nearProp(i, x, y, 40) && Math.hypot(x - f.x, y - f.y) > 90) at = { x, y };
      }
      if (!at) continue;
      teleport(g, at.x, at.y);
      run(g, 0.3);
      expect(lordOf(g, s.id), `${s.name}（模型から離れた所）`).toBeFalsy();
    }
    // 墓所も、真ん中の納骨堂・霊廟が穢れの元で、祭壇は置かない。
    const graves = w.sites.filter((o) => o.kind === 'graveyard');
    expect(graves.length).toBeGreaterThan(0);
    for (const s of graves) {
      expect(marks).toContain(s);
      // 墓と木は、納骨堂・霊廟の形（戸口の前にあふれた骨まで）にめり込まない。
      const lm = w.props.find((p) => p.kind === 'landmark' && p.x === s.x && p.y === s.y)!;
      const reach = footprint(`landmark:${lm.variant}`)!.reach;
      const inside = w.props.filter((p) => (p.kind === 'gravestone' || p.kind === 'tree') && Math.hypot(p.x - s.x, p.y - s.y) < reach);
      expect(inside, s.name).toEqual([]);
    }
    // 遊んでいる間の場所でない限り、祭壇はどこにもない。
    expect(w.sites.filter((o) => !Miasma.hasSource(o))).toEqual([]);
  });

  test('墓所の納骨堂・霊廟を調べると、そこに眠る町の記録を読み、古い記録に書き加えられる', () => {
    const g = newGame();
    const s = g.world.sites.find((o) => o.kind === 'graveyard' && o.town != null)!;
    const rec = g.world.lore.find((r) => r.id === `town:${s.town}`)!;
    expect(rec).toBeDefined();
    let body: string[] = [];
    const ui = { dialog: (_t: string, b: string[]) => { body = b; }, toast: () => {} } as unknown as Parameters<typeof interact>[1];
    interact(g, ui, { kind: 'altar', s }, { rest: () => {}, shelter: () => {} });
    expect(body).toContain(rec.text);
    expect(g.loreSeen).toContain(`town:${s.town}`);
  });

  test('名は死に方の言葉と物の名で、同じ落ち方が並ぶと言葉を変える', () => {
    expect(makeSource('mill', 'plague', 0).name).toBe('病み死者の水車');
    expect(makeSource('mill', 'plague', 1).name).toBe('膿んだ水車');
    expect(makeSource('chapel', 'abandoned', 0).name).toBe('置き去りの聖堂');
  });

  test('落ち方は最後の死因から読み、死者がいなければ見捨てられた', () => {
    expect(causeOfFall('', 0)).toBe('abandoned');
    expect(causeOfFall('感染に蝕まれた', 4)).toBe('plague');
    expect(causeOfFall('飢え', 4)).toBe('famine');
    expect(causeOfFall('老衰', 4)).toBe('abandoned');
    expect(causeOfFall('川を渡れず、闇の中へ去った', 4)).toBe('abandoned');
    expect(causeOfFall('屍者に襲われた', 4)).toBe('horde');
  });

  test('疫病で落ちた廃村は、穢れの元のそばに布に包んだ死者が積まれている', () => {
    let n = 0;
    for (const w of worlds) {
      for (const s of w.sites.filter((o) => o.source?.cause === 'plague')) {
        n++;
        const near = w.sceneItems.filter((it) => it.thing === 'shrouded' && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 100);
        expect(near.length, s.name).toBeGreaterThanOrEqual(3);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('死者の群れで落ちた廃村は、穢れの元の前に骨が折り重なり、その外に破られた囲いがある', () => {
    let n = 0;
    for (const w of worlds) {
      for (const s of w.sites.filter((o) => o.source?.cause === 'horde')) {
        n++;
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'hordeBreach' && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 100);
        expect(near('boneheap').length, s.name).toBe(1);
        expect(near('breach').length, s.name).toBe(1);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('大火で落ちた廃村は、穢れの元の前に燻る灰が広がり、焼けた骸が二人ずつ寄り添い、焼け落ちた梁が倒れている', () => {
    let n = 0;
    for (const w of worlds) {
      for (const s of w.sites.filter((o) => o.source?.cause === 'fire')) {
        n++;
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'fireAsh' && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 100);
        expect(near('ashbed').length, s.name).toBe(1);
        expect(near('charbeam').length, s.name).toBe(1);
        const ch = near('charred');
        // 寄り添う相手が体の横にいる骸がある。
        expect(ch.some((a) => ch.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 6)), s.name).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('寄り添わせた焼けた骸は、ほかの骸と重ならない', () => {
    let n = 0;
    for (const sd of [1, 2, 3, 7, 11, 99, 123, 12345, 4242, 777]) {
      const w = new World(sd);
      const ch = w.sceneItems.filter((it) => it.scene === 'fireAsh' && it.thing === 'charred');
      n += ch.length;
      for (const a of ch) for (const b of ch) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), w.sites[a.site].name).toBeGreaterThan(3.9);
    }
    expect(n).toBeGreaterThan(0);
  });

  test('大火で落ちた廃村だけが、家の跡と目印まで煤ける町に数えられる（ほかの落ち方の町は煤けない）', () => {
    for (const w of worlds) {
      for (const s of w.sites) {
        const fire = s.source?.cause === 'fire';
        expect(burntAt(w, s.x, s.y) === s, s.name).toBe(fire);
        // 目印は場所の中に立つので、煤ける町なら目印も煤ける所にある。
        const mark = w.props.find((p) => p.kind === 'townmark' && Math.hypot(p.x - s.x, p.y - s.y) < s.r);
        if (mark) expect(burntAt(w, mark.x, mark.y) === s, s.name).toBe(fire);
      }
    }
  });

  test('飢えで落ちた廃村は、穢れの元の前に空の蔵が戸口をこちらへ向けて建ち、その間に痩せた骸が横たわる', () => {
    let n = 0, built = 0;
    for (const w of famineWorlds()) {
      for (const s of w.sites.filter((o) => o.source?.cause === 'famine')) {
        n++;
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'famineStore' && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 100);
        const bodies = near('starved');
        expect(bodies.length, s.name).toBeGreaterThanOrEqual(2);
        // 蔵は脇にも前にも建たなければ建てない（骸と鴉だけでも残す。scenes.ts の famineStore）。建つのは一つまで。
        const granaries = near('granary');
        expect(granaries.length, s.name).toBeLessThanOrEqual(1);
        const [granary] = granaries;
        if (!granary) continue;
        built++;
        // 戸口（モデルの +y）は穢れの元の方を向く。
        const door = { x: -Math.sin(granary.rot), y: Math.cos(granary.rot) }, to = { x: s.sourceX - granary.x, y: s.sourceY - granary.y };
        expect((door.x * to.x + door.y * to.y) / Math.hypot(to.x, to.y), s.name).toBeGreaterThan(0.99);
        // 蔵より穢れの元の近くに倒れている骸がある（蔵と穢れの元の間で力尽きた）。
        const dg = Math.hypot(granary.x - s.sourceX, granary.y - s.sourceY);
        expect(bodies.some((b) => Math.hypot(b.x - s.sourceX, b.y - s.sourceY) < dg), s.name).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(0);
    expect(built, '蔵の建った廃村がある').toBeGreaterThan(0);
  });

  test('飢えた骸は体（頭から足まで）が重ならず、蔵の床の下に物はなく、鴉は骸の体のすぐ外で体の方を向く', () => {
    let crows = 0;
    for (const w of famineWorlds()) {
      const items = w.sceneItems.filter((it) => it.scene === 'famineStore');
      const bodies = items.filter((it) => it.thing === 'starved');
      // 体どうしは、描くスプライトの縁の揺れの分のゆとりを足して離れる。向きは描く 16 の向きのどれか。
      for (const a of bodies) for (const b of bodies) if (a !== b && a.site === b.site) expect(axisGap(bodyAxis(a), bodyAxis(b)), w.sites[a.site].name).toBeGreaterThanOrEqual(13.9);
      for (const a of bodies) expect(Math.abs(Math.round(a.rot / (Math.PI / 8)) * (Math.PI / 8) - a.rot)).toBeLessThan(1e-9);
      // 空けた麻袋は骸の上にない。
      for (const k of items.filter((it) => it.thing === 'emptysack')) expect(bodies.every((b) => b.site !== k.site || segPoint(k.x, k.y, bodyAxis(b)) >= 12), w.sites[k.site].name).toBe(true);
      // 後で置いたほかの場面の物も、蔵にかからない。
      for (const g of items.filter((it) => it.thing === 'granary'))
        for (const o of w.sceneItems) if (o.scene !== 'famineStore') expect(Math.hypot(o.x - g.x, o.y - g.y), `${w.sites[g.site].name} の ${o.thing}`).toBeGreaterThan(30);
      for (const g of items.filter((it) => it.thing === 'granary'))
        for (const it of items) if (it !== g && it.site === g.site) expect(Math.hypot(it.x - g.x, it.y - g.y), `${w.sites[g.site].name} の ${it.thing}`).toBeGreaterThan(16);
      for (const c of items.filter((it) => it.thing === 'crow')) {
        crows++;
        // 体の外（軸から体の半分の幅より遠い）で、体の軸の上の一点の方を向く。
        expect(bodies.every((b) => segPoint(c.x, c.y, bodyAxis(b)) > 6), w.sites[c.site].name).toBe(true);
        const facing = bodies.some((b) => {
          if (segPoint(c.x, c.y, bodyAxis(b)) > 12) return false;
          const fx = c.x + Math.cos(c.rot) * 12, fy = c.y + Math.sin(c.rot) * 12; // 向いた先へ伸ばした線が軸を通る
          return segSeg([c.x, c.y, fx, fy], bodyAxis(b)) < 1;
        });
        expect(facing, w.sites[c.site].name).toBe(true);
      }
    }
    expect(crows).toBeGreaterThan(0);
  });

  test('見捨てられた廃村は、穢れの元の脇に鐘の台が綱を外へ垂らして立ち、綱の先に鳴らし続けた者が倒れ、まわりに戸を閉ざした家が残る（骸の向きはスクリーンショットで確かめる）', () => {
    let bells = 0, huts = 0;
    for (const w of forsakenWorlds())
      for (const s of w.sites.filter((o) => o.source?.cause === 'abandoned')) {
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'forsakenBell' && it.site === s.id);
        expect(near('bellframe').length, s.name).toBeLessThanOrEqual(1);
        for (const b of near('bellframe')) {
          bells++;
          // 綱の垂れる側（モデルの +y）は穢れの元と逆を向き、鳴らし続けた者はその先に倒れている。
          const out = { x: -Math.sin(b.rot), y: Math.cos(b.rot) }, to = { x: s.sourceX - b.x, y: s.sourceY - b.y };
          expect((out.x * to.x + out.y * to.y) / Math.hypot(to.x, to.y), s.name).toBeLessThan(-0.99);
          // 頭は綱の端（台の前）にあり、体はそこから外へ横たわる（足もとがふさがれば、描く向きの二刻みまで振る）。
          for (const r of near('forsaken')) {
            const dir = { x: Math.cos(r.rot), y: Math.sin(r.rot) }, head = { x: r.x - dir.x * STARVED_HALF, y: r.y - dir.y * STARVED_HALF };
            expect(Math.hypot(head.x - (b.x + out.x * ROPE_END), head.y - (b.y + out.y * ROPE_END)), s.name).toBeLessThan(1e-6);
            expect(dir.x * out.x + dir.y * out.y, s.name).toBeGreaterThan(Math.cos(Math.PI / 8 * 2.5));
            expect(Math.abs(Math.round(r.rot / (Math.PI / 8)) * (Math.PI / 8) - r.rot)).toBeLessThan(1e-9);
          }
        }
        for (const h of near('barredhut')) {
          huts++;
          // 閉ざした戸（モデルの +y）は穢れの元の方を向く（寝床の骸と合わせて描く 16 の向きに揃えるので、ずれは刻みの半ばまで）。
          const door = { x: -Math.sin(h.rot), y: Math.cos(h.rot) }, to = { x: s.sourceX - h.x, y: s.sourceY - h.y };
          expect((door.x * to.x + door.y * to.y) / Math.hypot(to.x, to.y), s.name).toBeGreaterThan(Math.cos(Math.PI / 16) - 1e-9);
          expect(Math.abs(Math.round(h.rot / (Math.PI / 8)) * (Math.PI / 8) - h.rot)).toBeLessThan(1e-9);
        }
        expect(near('barredhut').length, s.name).toBeLessThanOrEqual(3);
      }
    expect(bells).toBeGreaterThan(0);
    expect(huts).toBeGreaterThan(0);
  });

  test('建物の場面の物（蔵・鐘の台・閉ざした家）は壁と柱の下を塞ぎ、そばに足もとより高い地面がない（手前の高い地面に下が隠れない）', () => {
    let n = 0;
    for (const w of [...famineWorlds(), ...forsakenWorlds()])
      for (const it of w.sceneItems) {
        const solid = SOLID_SCENE[it.thing];
        if (!solid) continue;
        n++;
        // モデルから作った足あとを囲む四角の内は、壁の上も中も、どこを 2 単位おきに踏んでも塞がっている（壁が薄くても飛ばさない）。
        const [u0, u1, v0, v1] = footBox(footprint(solid.foot)!);
        for (let u = u0; u <= u1; u += 2)
          for (let v = v0; v <= v1; v += 2)
            expect(w.baseNav[w.cellOf(it.x + u * Math.cos(it.rot) - v * Math.sin(it.rot), it.y + u * Math.sin(it.rot) + v * Math.cos(it.rot))], `${w.sites[it.site].name} の ${it.thing} (${u}, ${v})`).toBe(N_BLOCK);
        const base = w.cliffs.lift(it.x, it.y), R = solid.r + 30;
        for (let dy = -R; dy <= R; dy += 4) for (let dx = -R; dx <= R; dx += 4) if (dx * dx + dy * dy <= R * R) expect(w.cliffs.lift(it.x + dx, it.y + dy)).toBeLessThanOrEqual(base + 1);
      }
    expect(n).toBeGreaterThan(0);
  });

  test('建物の場面の物の塞ぐ形は、その物のモデルから作った足あと（モデルの番号と食い違わない）', () => {
    for (const [thing, solid] of Object.entries(SOLID_SCENE)) {
      expect(solid!.foot, thing).toBe(`relic:${RELIC[thing as keyof typeof RELIC]}`);
      // 足あとの表に入れる一覧（SCENE_SOLIDS）にもある（ないと表が作られず、何も塞がない）。
      expect((SCENE_SOLIDS as readonly number[]).includes(RELIC[thing as keyof typeof RELIC]), thing).toBe(true);
      expect(footprint(solid!.foot), thing).not.toBeNull();
    }
  });

  test('空の蔵は、建てた時には縁のどこも集落や建物にかからない（かかると描く時に隠される）', () => {
    for (const w of famineWorlds())
      for (const it of w.sceneItems.filter((o) => o.thing === 'granary'))
        for (const [x, y] of shedOutline(it.x, it.y, it.rot, SOLID_SCENE.granary!.r)) {
          const gi = w.cellOf(x, y);
          expect(w.ground[gi] === G_VILLAGE || w.nav[gi] === N_BUILDING || w.nav[gi] === N_WALL, w.sites[it.site].name).toBe(false);
        }
  });

  test('空の蔵の壁の内は歩けず（すり抜けない）、手前に倒れた戸と穢れの元の前は歩ける', () => {
    let n = 0;
    for (const w of famineWorlds())
      for (const it of w.sceneItems.filter((o) => o.thing === 'granary')) {
        n++;
        const at = (v: number) => w.cellOf(it.x - Math.sin(it.rot) * v, it.y + Math.cos(it.rot) * v); // モデルの +y（戸口の側）へ v
        // 蔵の真ん中と奥は塞ぐ（壁と屋根の下。塞ぐマスの形そのものは、モデルの足あとと突き合わせるテストで見る）。
        for (const v of [-5, 0]) expect(w.baseNav[at(v)], `${w.sites[it.site].name} (${v})`).toBe(N_BLOCK);
        expect(w.baseNav[at(GRANARY_DOOR)], w.sites[it.site].name).not.toBe(N_BLOCK); // 倒れた戸の先（戸の上は軒と同じマスにかかることがある）
        const f = w.sourceFront(w.sites[it.site]);
        expect(friendlyPassable(w.nav[w.cellOf(f.x, f.y)]), w.sites[it.site].name).toBe(true);
      }
    expect(n).toBeGreaterThan(0);
  });

  test('集落の地面が空の蔵にかかると、蔵は片付いて、壁の内も歩けるようになる', () => {
    const w = new World(famineWorlds()[0].seed); // 地面を塗り替えるので、使い回す世界とは別に作る
    const it = w.sceneItems.find((o) => o.thing === 'granary')!;
    const inside = w.cellOf(it.x + Math.sin(it.rot) * 5, it.y - Math.cos(it.rot) * 5);
    expect(w.baseNav[inside]).toBe(N_BLOCK);
    w.openSettlement(it.x, it.y, 40);
    expect(w.shedCovered(it)).toBe(true);
    expect(w.baseNav[inside]).not.toBe(N_BLOCK);
    w.rebuildBaseNav(); // 読み込み直しても塞ぎ直さない
    expect(w.baseNav[inside]).not.toBe(N_BLOCK);
    // その集落が落ちて土が荒れ地に変わっても、蔵は戻らない（読み込み直す時も、建てた後で落ちた跡に塗り直す）。
    w.burnSettlement(it.x, it.y);
    w.rebuildBaseNav();
    expect(w.shedCovered(it)).toBe(true);
    expect(w.baseNav[inside]).not.toBe(N_BLOCK);
  });

  test('集落の輪を広げて塗り足した土が空の蔵にかかっても、蔵は片付いて歩けるようになる（片付けの前に塗った所だけでなく）', () => {
    const w = new World(famineWorlds()[0].seed);
    const it = w.sceneItems.find((o) => o.thing === 'granary')!;
    // 蔵の真ん中で見る（塗り足すだけでは、まわりの木や岩は払わない。壁の際は、そばの木の幹がかかって塞がることがある）。
    const inside = w.cellOf(it.x, it.y);
    expect(w.baseNav[inside]).toBe(N_BLOCK);
    w.paintVillage(it.x, it.y, 40);
    expect(w.shedCovered(it)).toBe(true);
    expect(w.baseNav[inside]).not.toBe(N_BLOCK);
  });

  test('空の蔵の中に、木や岩などの当たる物は立っていない', () => {
    let n = 0;
    for (const w of famineWorlds())
      for (const it of w.sceneItems.filter((o) => o.thing === 'granary')) {
        n++;
        for (const p of w.props) {
          if (p.hidden || p.r <= 0 || Math.hypot(p.x - it.x, p.y - it.y) > 30) continue;
          const dx = p.x - it.x, dy = p.y - it.y;
          const u = dx * Math.cos(it.rot) + dy * Math.sin(it.rot), v = -dx * Math.sin(it.rot) + dy * Math.cos(it.rot);
          expect(Math.abs(u) < 14 && Math.abs(v) < 14, `${w.sites[it.site].name} の ${p.kind}`).toBe(false);
        }
      }
    expect(n).toBeGreaterThan(0);
  });

  test('鐘の台が集落の土に覆われて片付くと、綱を握った骸も一緒に片付く', () => {
    // 鐘の台と綱を握る骸のそろった町のある世界を探す（地面を塗り替えるので、使い回す世界とは別に作る）。
    const hasPair = (w: World) => w.sceneItems.some((o) => o.thing === 'bellframe' && w.sceneItems.some((r) => r.thing === 'forsaken' && r.site === o.site));
    const w = new World(seedWith(hasPair));
    const bell = w.sceneItems.find((o) => o.thing === 'bellframe' && w.sceneItems.some((r) => r.thing === 'forsaken' && r.site === o.site))!;
    const ringer = w.sceneItems.find((r) => r.thing === 'forsaken' && r.site === bell.site)!;
    // 台だけにかかる小さな村の土（骸の所には届かない）。
    w.paintVillage(bell.x, bell.y, 6);
    expect(w.shedCovered(bell)).toBe(true);
    expect(bell.cleared).toBe(true);
    expect(ringer.cleared).toBe(true);
  });

  test('飢えた骸は胴だけを痩せさせ、女のスカートの裾は亡骸の形のまま（スカートは胴と同じ部位でも、裾まで削らない）', () => {
    for (const sex of ['m', 'f'] as const) {
      const l = { sex, age: 'adult' as const, job: 'none' as const, hair: 0, skin: 0, cloth: 0 };
      const c = corpse(l), m = starved(l);
      let neck = -1;
      for (let at = 0; at < c.mat.length; at++) if (c.mat[at] && c.part[at] === Part.Head) neck = Math.max(neck, Math.floor(at / c.w) % c.d);
      const row = (x: typeof c, j: number) => { let n = 0; for (let k = 0; k < x.h; k++) for (let i = 0; i < x.w; i++) if (x.mat[x.idx(i, j, k)]) n++; return n; };
      const torsoEnd = neck + (sex === 'f' ? 7 : 8); // 削るのは首から胴の長さ（女 7.3・男 8.2）の段まで
      let torso = 0;
      for (let j = neck + 1; j <= torsoEnd; j++) torso += row(c, j) - row(m, j);
      expect(torso, sex).toBeGreaterThan(0);
      for (let j = torsoEnd + 1; j < c.d; j++) expect(row(m, j), `${sex} ${j}`).toBe(row(c, j));
    }
  });

  test('目印の大きさにかかわらず、疫病・群れ・大火・飢えのどの穢れの元にも跡がある（小さな目印の空ける丸に跡を弾かれない）', () => {
    const scene = { plague: 'plagueHeap', horde: 'hordeBreach', fire: 'fireAsh', famine: 'famineStore' } as const;
    for (const w of [...worlds, ...famineWorlds()])
      for (const s of w.sites) {
        const c = s.source?.cause;
        if (c !== 'plague' && c !== 'horde' && c !== 'fire' && c !== 'famine' || s.source?.core === 'chapel') continue;
        expect(w.sceneItems.some((it) => it.scene === scene[c] && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 120), `${s.name}（${s.source!.core}）`).toBe(true);
      }
  });

  test('溜まりの広がりの点と隠すかを見るマスは、丸に少しでもかかるマスをすべて含み、丸の外へ出ない（置く所を選ぶ時と、集落に覆われて隠す時に見る）', () => {
    for (const [x, y] of [[100, 100], [103.7, 98.2], [96.01, 111.99], [250.5, 77.3]]) {
      const pts = poolSpread(x, y), cells = new Set(pts.map(([px, py]) => `${Math.floor(px / CELL)},${Math.floor(py / CELL)}`));
      for (const [px, py] of pts) expect(Math.hypot(px - x, py - y)).toBeLessThanOrEqual(POOL_HALF + 1e-9);
      // 描く側が隠すかを見るマスは、丸にかかるマスちょうどで、一つのマスを二度見ない。
      const seen: string[] = [];
      somePoolCell(x, y, (px, py) => { seen.push(`${Math.floor(px / CELL)},${Math.floor(py / CELL)}`); return false; });
      expect(new Set(seen).size).toBe(seen.length);
      for (let gy = Math.floor((y - POOL_HALF) / CELL); gy <= Math.floor((y + POOL_HALF) / CELL); gy++)
        for (let gx = Math.floor((x - POOL_HALF) / CELL); gx <= Math.floor((x + POOL_HALF) / CELL); gx++) {
          const nx = Math.min(Math.max(x, gx * CELL), (gx + 1) * CELL), ny = Math.min(Math.max(y, gy * CELL), (gy + 1) * CELL);
          const over = Math.hypot(nx - x, ny - y) < POOL_HALF;
          if (over) expect(cells.has(`${gx},${gy}`), `(${x}, ${y}) のマス ${gx},${gy}`).toBe(true);
          expect(seen.includes(`${gx},${gy}`), `(${x}, ${y}) の隠すかを見るマス ${gx},${gy}`).toBe(over);
        }
    }
  });

  test('跡の建物（蔵・鐘の台・閉ざした家）は、町の跡の通りと広場には建たない（歩けなくなり、通りを塞ぐ）', () => {
    let n = 0;
    const solidOf = SOLID_SCENE, outline = shedOutline, area = shedArea; // ループの中で使うのでローカル変数にコピーする（AGENTS.md）
    for (const w of [...worlds, ...famineWorlds(), ...forsakenWorlds()]) {
      for (const it of w.sceneItems) {
        const solid = solidOf[it.thing];
        if (!solid) continue;
        n++;
        const pts = [...outline(it.x, it.y, it.rot, solid.r), ...area(it.x, it.y, it.rot, solid.r)];
        for (const [x, y] of pts) expect(w.groundAt(x, y), `${w.sites[it.site].name} ${it.thing}`).not.toBe(G_ROAD);
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('黒い水の溜まりは、布の亡骸の下に広がらない（溜まりは平たく描くので、かかると亡骸の下の方が塗られる）', () => {
    let n = 0;
    for (const w of [...worlds, ...worldsWithCause('plague', 3)]) {
      for (const p of w.sceneItems.filter((it) => it.thing === 'blackwater')) {
        n++;
        for (const b of w.sceneItems.filter((it) => it.thing === 'shrouded' && it.site === p.site)) {
          // 溜まりの半ばの長さの丸（どの向きに回しても楕円はこの内）に、亡骸の体（真ん中から体の角まで）がかからない。
          expect(Math.hypot(b.x - p.x, b.y - p.y), w.sites[p.site].name).toBeGreaterThanOrEqual(POOL_HALF + SHROUD_HALF - 1e-9);
        }
        // 二つの溜まりは重ならず、溜まりの広がりは道（町の跡の通りと広場のほか）や水や渡り場にかからない。
        for (const q of w.sceneItems) if (q !== p && q.thing === 'blackwater') expect(Math.hypot(q.x - p.x, q.y - p.y), w.sites[p.site].name).toBeGreaterThanOrEqual(POOL_HALF * 2);
        // 丸に少しでもかかるマスをすべて見る（縁をかすめるだけのマスも）。
        for (let gy = Math.floor((p.y - POOL_HALF) / CELL); gy <= Math.floor((p.y + POOL_HALF) / CELL); gy++)
          for (let gx = Math.floor((p.x - POOL_HALF) / CELL); gx <= Math.floor((p.x + POOL_HALF) / CELL); gx++) {
            const nx = Math.min(Math.max(p.x, gx * CELL), (gx + 1) * CELL), ny = Math.min(Math.max(p.y, gy * CELL), (gy + 1) * CELL);
            if (Math.hypot(nx - p.x, ny - p.y) >= POOL_HALF) continue;
            const x = (gx + 0.5) * CELL, y = (gy + 0.5) * CELL, g = w.groundAt(x, y), site = w.sites[p.site];
            const town = w.towns.find((t) => t.siteId === p.site), street = g === G_ROAD && !!town && onTownStreet(town, x, y) && Math.hypot(x - site.x, y - site.y) < site.r;
            expect((g === G_ROAD && !street) || g === G_WATER || g === G_FORD || g === G_BRIDGE, `${site.name} (${gx}, ${gy})`).toBe(false);
          }
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  test('疫病の亡骸は、並べずに上へ積んである', () => {
    const shrouds = worlds.flatMap((w) => w.sceneItems.filter((it) => it.thing === 'shrouded' && it.scene === 'plagueHeap'));
    expect(shrouds.some((it) => (it.z ?? 0) > 0)).toBe(true);
    // 積んだ亡骸は、下にほかの亡骸がある。
    for (const it of shrouds.filter((o) => o.z)) expect(shrouds.some((o) => o !== it && (o.z ?? 0) < it.z! && Math.hypot(o.x - it.x, o.y - it.y) < 9)).toBe(true);
  });

  test('遊んでいる間に落ちた集落の跡は、聖堂の跡を穢れの元にし、落ち方を最後の死因から決める', () => {
    const g = newGame();
    const s = g.settlements.find((o) => o !== g.home && !o.fallen && g.bOf(o).some((b) => b.type === 'chapel'))!;
    const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
    Places.fall(g, s);
    const site = g.world.sites[g.world.sites.length - 1];
    expect(site.source?.core).toBe('chapel');
    expect(site.source?.cause).toBe(causeOfFall(s.fallRecord!.lastCause, s.fallRecord!.deaths));
    expect([site.sourceX, site.sourceY]).toEqual([ch.doorX, ch.doorY]);
    expect(site.source?.name.endsWith('聖堂')).toBe(true);
  });

  describe('飢えの町の跡の置き直し', () => {
    // 穢れの元は原点。out と placed の頭には、前に置いたほかの場所の物を一つずつ置き、置き直しが触れないことも見る。
    const item = (thing: SceneThing, x: number, y: number): SceneItem => ({ thing, x, y, rot: 0, scene: 'famineStore', site: 0 });
    const lie = (it: SceneItem, rot: number): SceneMemo['lain'][number] => ({ x: it.x, y: it.y, rot, axis: [0, 0, 0, 0] });
    const here: PlacedScene = { id: 'famineStore', x: 0, y: 0, clear: 40, site: 0 };
    /** 初めの置き方：蔵（穢れの元から 30）より遠くにしか骸がいない（形が崩れている）。 */
    function firstTry() {
      const other = item('crow', 900, 900), granary = item('granary', 30, 0), a = item('starved', 50, 0), b = item('starved', 0, 60), sack = item('emptysack', 40, 20);
      const otherPlaced: PlacedScene = { id: 'cart', x: 900, y: 900, clear: 20, site: 1 };
      const scene: SceneMemo = { solids: [{ x: 30, y: 0, clear: 20, thing: 'granary' }], lain: [lie(a, 1.1), lie(b, 2.2)], sacks: [{ x: 40, y: 20 }], shrouds: [], pools: [] };
      return { out: [other, granary, a, b, sack], placed: [otherPlaced, here], scene, other, otherPlaced, a, b, sack };
    }
    /**
     * 置き直しの一度。蔵を建てれば骸はその奥に、蔵なしで置ければ骸だけを置く。置ける時は placeScenes と同じく場面のメモを空けてから置き、
     * 置けない時は空けない（placeScenes は、設計図がほかの場面との間合いで外れると begin を呼ばず、前の回のメモが残る）。
     */
    function retry(t: ReturnType<typeof firstTry>, bare: boolean, bareWorks: boolean): void {
      if (bare && !bareWorks) return; // 蔵なしでは場面が置けない
      for (const k of ['solids', 'lain', 'sacks', 'shrouds', 'pools'] as const) t.scene[k].length = 0;
      const body = item('starved', bare ? 10 : 80, 0);
      if (!bare) { t.out.push(item('granary', 30, 0)); t.scene.solids.push({ x: 30, y: 0, clear: 20, thing: 'granary' }); }
      t.out.push(body);
      t.scene.lain.push(lie(body, bare ? 0.4 : 3.3));
      t.placed.push(here);
    }

    test('どの置き直しも形にならなければ、初めの置き方から蔵を除いて戻し、骸はメモの向きで横たわる', () => {
      const t = firstTry(), tries: boolean[] = [];
      refamine(t.out, 1, t.placed, 1, t.scene, 0, 0, (bare) => { tries.push(bare); retry(t, bare, false); });
      expect(tries, '二度は蔵ありで、三度目は蔵なしで').toEqual([false, false, true]);
      expect(t.out).toEqual([t.other, t.a, t.b, t.sack]);
      expect(t.placed).toEqual([t.otherPlaced, here]);
      // 蔵なしの回は置けず、メモには蔵ありの二度目の回の物が残っていたが、戻すと初めの置き方の物だけになる。
      expect(t.scene.solids.some((o) => o.thing === 'granary'), '覚え書きにも蔵は残らない').toBe(false);
      expect(t.scene.lain.map((o) => o.rot)).toEqual([1.1, 2.2]);
      expect(t.scene.sacks).toEqual([{ x: 40, y: 20 }]);
      // 戻した骸の向きは、置き直しのメモではなく、初めの置き方のメモから読める。
      layStarved(t.out.slice(1).filter((it) => it.thing === 'starved'), t.scene);
      expect([t.a.rot, t.b.rot]).toEqual([1.1, 2.2]);
    });

    test('蔵ありの置き直しが二度とも形にならなければ、三度目は蔵なしで置き、その置き方を残す', () => {
      const t = firstTry(), tries: boolean[] = [];
      refamine(t.out, 1, t.placed, 1, t.scene, 0, 0, (bare) => { tries.push(bare); retry(t, bare, true); });
      expect(tries).toEqual([false, false, true]);
      const items = t.out.slice(1);
      expect(t.out[0]).toBe(t.other);
      expect(items.map((it) => it.thing)).toEqual(['starved']);
      expect(t.scene.solids).toEqual([]);
      layStarved(items, t.scene);
      expect(items[0].rot).toBe(0.4);
    });

    test('初めから形の揃った町は、置き直さない', () => {
      const t = firstTry();
      t.out.push(item('starved', 10, 0));
      const before = structuredClone({ out: t.out, placed: t.placed, scene: t.scene });
      refamine(t.out, 1, t.placed, 1, t.scene, 0, 0, () => { throw new Error('置き直した'); });
      expect({ out: t.out, placed: t.placed, scene: t.scene }).toEqual(before);
    });
  });
});
