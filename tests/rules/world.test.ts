// 区画の作り：どの場所も、入口から出入口・仕掛け・櫃・敵の群れまで歩いて行ける。奥の門は仕掛けを解くまで閉じている。
import { describe, expect, test } from 'vitest';
import { WORLD, LANDS, buildZone } from '../../src/game/places';
import { Flow } from '../../src/game/flow';
import { FREE, SHUT, type Zone } from '../../src/world/zone';
import { FOES } from '../../src/game/foes';
import { BOSSES } from '../../src/game/deep-bosses';
import { MODEL_VARIANTS, type ModelName } from '../../src/art/models';
import { NOTES, PEOPLE, KEEPS } from '../../src/game/story';

const f = new Flow(false, 60000);
const walk = (z: Zone): ((x: number, y: number, r?: number) => boolean) => { const m = z.mark('in'); f.begin(z, m.x, m.y); f.step(z, 1e9); return (x, y, r = 46) => { const p = z.near(x, y, 4, r); return f.dist(p.x, p.y) < 65535; }; };

describe.each(Object.keys(WORLD))('%s', (id) => {
  test.each([1, 2, 3, 4, 5, 6, 7, 8])('シード %i：すべてへ歩いて行ける', (seed) => {
    const z = buildZone(id, seed), bad: string[] = [], boss = [...z.packs].reverse().find((p) => p.boss) ?? z.packs.at(-1);
    if (z.marks.has('bossgate')) { const ok = walk(z); if (ok(boss!.x, boss!.y)) bad.push('奥の門が閉じていない'); z.open('bossgate'); for (let k = 0; k < z.nav.length; k++) if (z.nav[k] === SHUT) z.nav[k] = FREE; z.navStamp++; }
    const ok = walk(z);
    for (const s of z.spots) if (!ok(s.x, s.y, s.r + 14)) bad.push(`${s.kind} ${s.id}`);
    for (const p of z.portals) if (!ok(p.x, p.y)) bad.push(`道 ${p.to}`);
    for (const p of z.packs) if (!ok(p.x, p.y)) bad.push(`群れ ${p.foes}`);
    for (const [k, p] of z.marks) if (!ok(p.x, p.y, 60)) bad.push(`印 ${k}`);
    expect(bad).toEqual([]);
  });
  test('置いた物・敵・人・文は、どれも実在する', () => {
    const z = buildZone(id, 1), bad = new Set<string>();
    for (const p of [...z.props, ...z.decor, ...z.pots]) if (p.kind !== 'cliff' && !(p.variant < (MODEL_VARIANTS[p.kind as ModelName] ?? 0))) bad.add(`${p.kind}:${p.variant}`);
    for (const p of z.packs) for (const k of p.foes) if (!(p.boss ? BOSSES[k] : FOES[k])) bad.add(k);
    for (const s of z.spots) { if (s.kind === 'note' && !NOTES[s.data!]) bad.add(s.data!); if (s.kind === 'npc' && !PEOPLE[s.data!]) bad.add(s.data!); if (s.kind === 'keep' && !KEEPS[s.data!]) bad.add(s.data!); }
    for (const p of z.portals) if (!WORLD[p.to] && !['marsh', 'high'].includes(p.to)) bad.add(`道 ${p.to}`);
    expect([...bad]).toEqual([]);
  });
  test('同じシードなら同じ区画になり、違うシードなら変わる', () => {
    const key = (s: number): string => { const z = buildZone(id, s); return JSON.stringify([z.props.slice(0, 400), z.packs]); };
    expect(key(5)).toBe(key(5)); expect(key(5)).not.toBe(key(6));
  });
});

test('出入口は往復できる', () => {
  const zones = Object.fromEntries(Object.keys(WORLD).map((id) => [id, buildZone(id, 1)]));
  for (const id in zones) for (const p of zones[id].portals) { const to = zones[p.to]; expect(to.marks.has(p.at), `${id}→${p.to} の ${p.at}`).toBe(true); expect(to.portals.some((q) => q.to === id), `${p.to} から ${id} へ戻れない`).toBe(true); }
});
test('土地の主は、その土地の場所にいる', () => { for (const l of LANDS) if (WORLD[l.at]) expect(buildZone(l.at, 1).packs.some((p) => p.boss === l.lord)).toBe(true); });
