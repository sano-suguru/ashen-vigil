import { expect, test } from 'vitest';
import { FOES } from '../../src/game/foes';
import { Game } from '../../src/game/game';
import { GIANTS } from '../../src/game/giants';
import { buildZone } from '../../src/game/places';
import { REPOP_DAYS, crossing, reinforcements } from '../../src/game/residents';
import { regionOf } from '../../src/game/rewards';
import { passing, returned } from '../../src/game/roam';
import { loadGame, saveGame } from '../../src/game/save';
import { FREE, SOLID, Zone, type Pack } from '../../src/world/zone';

const sorted = (kinds: readonly string[]) => [...kinds].sort().join();

test('厩舎には馬が残る。援軍と精鋭の印は読込で変わらず、再び狩ると異なる相手が加わる', () => {
  const g = new Game({ seed: 42 });
  g.day = 29; g.depth = 1; g.enter('fort');
  const z = g.zone, i = z.packs.findIndex(p => p.foes.length === 1 && p.foes[0] === 'horse');
  expect(i).toBeGreaterThanOrEqual(0);
  const stable = (game: Game) => game.foes.filter(f => f.pack === i + 1).map(f => [f.kind, f.rank, ...f.traits]);
  const a = stable(g);
  expect(a[0][0]).toBe('horse');
  expect(a).toHaveLength(2);
  expect(stable(loadGame(saveGame(g))!)).toEqual(a);

  const wave = (day: number) => {
    g.cleared.fort = { [i]: day }; g.day = day + REPOP_DAYS;
    return returned(g, i, z.packs[i]);
  };
  const b = wave(12), c = wave(12 + REPOP_DAYS);
  expect(b[0]).toBe('horse');
  expect(c[0]).toBe('horse');
  expect(sorted(c)).not.toBe(sorted(b));
  expect(wave(12)).toEqual(b);
});

test('森と星見の塔には場違いな一団を置かない。足跡の一団以外は元からいた者の半数以上が戻る', () => {
  const g = new Game({ seed: 42 }), before = g.rng.state;
  for (const id of ['fort', 'snarewood', 'tower', 'cathedral', 'treedeep', 'towermid', 'marsh']) {
    const z = g.zone = buildZone(id, g.seed);
    g.depth = 0; g.sighting = null;
    z.packs.forEach((p, i) => expect(returned(g, i, p)).toBe(p.foes));
    for (let d = 1; d <= 8; d++) {
      g.depth = d; g.day = 28 + d;
      g.sighting = passing(g, {}, REPOP_DAYS);
      let giants = 0;
      z.packs.forEach((p, i) => {
        const a = returned(g, i, p);
        if (p.guard || p.boss || p.name || p.wake || p.foes.some(k => GIANTS[k])) {
          expect(a).toBe(p.foes);
          return;
        }
        if (id === 'snarewood') expect(a.some(k => ['leech', 'stilt', 'bloated'].includes(k))).toBe(false);
        if (id === 'tower' || id === 'towermid') expect(a).not.toContain('coal');
        if (g.sighting?.index === i) return;
        if (GIANTS[a[0]]) {
          expect(a).toHaveLength(1);
          expect(z.portals.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= 330 + p.r)).toBe(true);
          giants++;
          return;
        }
        const left = [...a];
        let locals = 0;
        for (const k of p.foes) {
          const index = left.indexOf(k);
          if (index < 0) continue;
          left.splice(index, 1); locals++;
        }
        expect(a[0]).toBe(p.foes[0]);
        expect(a.length).toBeLessThanOrEqual(p.foes.length + 1);
        expect(locals).toBeGreaterThanOrEqual(Math.ceil(p.foes.length / 2));
        expect(a.every(k => !!FOES[k])).toBe(true);
      });
      expect(giants).toBeLessThanOrEqual(1);
    }
  }
  expect(g.rng.state).toBe(before);
});

test('二頭で狩る人狼を一頭だけにせず、一巡するまでは並び順を変えただけの援軍を送らない', () => {
  const z = new Zone({ id: 'marsh', name: '沼', seed: 19, level: 8 });
  const p = { x: 1024, y: 1024, r: 44, foes: ['werewolf', 'werewolf'] };
  const seen = new Set<string>();
  for (let d = 1; d <= 3; d++) {
    const a = reinforcements(z, p, 0, regionOf(z.id), 0, d);
    expect(a.slice(0, 2)).toEqual(p.foes);
    expect(a).toHaveLength(3);
    seen.add(sorted(a));
  }
  expect(seen.size).toBe(3);
});

test('巨体が通る街道は前哨の番が増えても動かない。足元だけ平らな袋小路や入口前は通れない', () => {
  const z = new Zone({ id: 'high', name: '高地', seed: 11, level: 17 });
  const pack = (x: number): Pack => ({ x, y: 2048, r: 44, foes: ['beetle', 'climber', 'beetle'] });
  z.packs.push(pack(512), pack(1152), pack(1920), pack(2752));
  z.portals.push({ id: 'door', x: 312, y: 2048, r: 32, to: 'home', at: 'in', label: '門', look: 'gate' });
  z.nav.fill(FREE);
  for (let x = -160; x <= 160; x += 4) for (let y = -160; y <= 160; y += 4) {
    if (Math.hypot(x, y) > 78) z.nav[z.cellOf(1152 + x, 2048 + y)] = SOLID;
  }
  const road = (depth: number) => z.packs.flatMap((_, i) => crossing(z, i, depth, 0) ? [i] : []);
  const came = new Set<number>();
  for (let depth = 1; depth <= 32; depth++) {
    const a = road(depth);
    expect(a.length).toBeLessThanOrEqual(1);
    z.packs.push({ ...pack(3656), guard: 'post:high' });
    expect(road(depth)).toEqual(a);
    z.packs.pop();
    if (a.length) came.add(a[0]);
  }
  expect([...came].sort()).toEqual([2, 3]);
});
