// 古い記録（始まる前の歴史）と、遠くから見える目印。設計書 §17。
//   - 場所を訪ねると、その場所にまつわる歴史が手帳の「古い記録」に書き加えられる。
//   - 特別な場所と歴史の場所の目印は高いので、近くまで来れば（足を踏み入れていなくても）ミニマップに載る。
import type { Game } from './game';
import { dist } from '../core/math';

/** 目印が見える遠さ。 */
export const SIGHT_R = 1300;

/** 記録を開く。新しく開いたら true。 */
export function reveal(g: Game, id: string, quiet = false): boolean {
  if (g.loreSeen.includes(id)) return false;
  const rec = g.world.lore.find((r) => r.id === id) ?? g.extraLore.find((r) => r.id === id);
  if (!rec) return false;
  g.loreSeen.push(id);
  if (!quiet) {
    g.toasts.push(`古い記録に「${rec.title}」が書き加えられた。（Tab で手帳）`);
  }
  return true;
}

/** 主人公の居場所から、訪ねた場所と見えた目印を拾う（毎 tick 呼ぶが、間引いて調べる）。 */
export function update(g: Game, dt: number): void {
  g.loreVisitT -= dt;
  if (g.loreVisitT > 0) return;
  g.loreVisitT = 0.5;
  const k = g.body;
  if (k.dead) return;
  for (const s of g.world.sites) {
    const d = dist(k.x, k.y, s.x, s.y);
    if (s.special && d < SIGHT_R && !g.sighted.includes(s.id)) {
      g.sighted.push(s.id);
      if (d > s.r + 200) g.toasts.push(`遠くに${s.name}が見える。`);
    }
    // 穢れの元のそばも訪れたに数える（渡し場は町の円の外の川べりにも建ち、町を通らずに祓えるため）。
    if (d > s.r + 80 && !(s.kind === 'ruin' && dist(k.x, k.y, s.altarX, s.altarY) < 120)) continue;
    if (s.kind === 'ruin' || s.kind === 'graveyard') {
      if (s.town != null) reveal(g, `town:${s.town}`);
    } else if (s.kind === 'knightgrave') reveal(g, 'knightgrave');
    else if (s.kind === 'origin') reveal(g, 'origin');
    else if (s.kind === 'special') reveal(g, `special:${s.id}`);
  }
  const b = g.world.history.battle;
  if (dist(k.x, k.y, b.x, b.y) < b.r) reveal(g, 'battle');
  // 行方知れずの騎士の話は、その騎士が守っていた町の跡で。
  const mk = g.world.history.knights.find((o) => o.fate === 'missing');
  const mt = mk && g.world.history.towns.find((t) => t.id === mk.town);
  if (mt && dist(k.x, k.y, mt.x, mt.y) < 220) reveal(g, 'missing');
  // 最期の野営地（設計書 §19）。
  const camp = g.world.camp;
  if (camp && dist(k.x, k.y, camp.x, camp.y) < 120) {
    reveal(g, 'missing');
    reveal(g, 'missing:camp');
  }
}

/** 星見の塔を浄化したか（地図にすべての場所が載る）。 */
export function starMap(g: Game): boolean {
  return g.world.sites.some((s) => s.purified && s.special === 'stars');
}

/** 疫病の出どころを浄化したか（世界じゅうの襲撃が弱まる）。 */
export function originCleansed(g: Game): boolean {
  return g.world.sites.some((s) => s.purified && s.kind === 'origin');
}

