// 穢れの元（設計書 §51）：穢れの元は場所が持つ物、穢し方は落ち方。名は死に方の言葉＋物の名。
import { describe, expect, test } from 'vitest';
import { World } from '../../src/world/world';
import { causeOfFall, makeSource } from '../../src/world/source';
import * as Places from '../../src/game/settlement';
import { newGame } from '../helpers/game';
import { burntAt } from '../../src/render/burnt';

const worlds = [12345, 7, 99].map((sd) => new World(sd));

describe('穢れの元', () => {
  test('名は死に方の言葉と物の名で、同じ落ち方が並ぶと言葉を変える', () => {
    expect(makeSource('mill', 'plague', 0).name).toBe('病み死者の水車');
    expect(makeSource('mill', 'plague', 1).name).toBe('膿んだ水車');
    expect(makeSource('chapel', 'abandoned', 0).name).toBe('置き去りの聖堂');
  });

  test('落ち方は最後の死因から読み、死者がいなければ見捨てられた', () => {
    expect(causeOfFall('', 0)).toBe('abandoned');
    expect(causeOfFall('感染に蝕まれた', 4)).toBe('plague');
    expect(causeOfFall('飢え', 4)).toBe('famine');
    expect(causeOfFall('屍者に襲われた', 4)).toBe('horde');
  });

  test('疫病で落ちた廃村は、穢れの元のそばに布に包んだ死者が積まれている', () => {
    let n = 0;
    for (const w of worlds) {
      for (const s of w.sites.filter((o) => o.source?.cause === 'plague')) {
        n++;
        const near = w.sceneItems.filter((it) => it.thing === 'shrouded' && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 100);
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
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'hordeBreach' && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 100);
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
        const near = (thing: string) => w.sceneItems.filter((it) => it.thing === thing && it.scene === 'fireAsh' && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 100);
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
      const w = sd === 12345 || sd === 7 || sd === 99 ? worlds[[12345, 7, 99].indexOf(sd)] : new World(sd);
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

  test('目印の大きさにかかわらず、疫病・群れ・大火のどの穢れの元にも跡がある（小さな目印の空ける丸に跡を弾かれない）', () => {
    const scene = { plague: 'plagueHeap', horde: 'hordeBreach', fire: 'fireAsh' } as const;
    for (const w of worlds)
      for (const s of w.sites) {
        const c = s.source?.cause;
        if (c !== 'plague' && c !== 'horde' && c !== 'fire' || s.source?.core === 'chapel') continue;
        expect(w.sceneItems.some((it) => it.scene === scene[c] && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 120), `${s.name}（${s.source!.core}）`).toBe(true);
      }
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
    expect([site.altarX, site.altarY]).toEqual([ch.doorX, ch.doorY]);
    expect(site.source?.name.endsWith('聖堂')).toBe(true);
  });
});
