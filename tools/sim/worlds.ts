// 第4段階：いくつものシードで世界を作り、性格・土地の割合・集落・場所・歴史を文字で並べる（並べる試しの文字版）。
// 使い方：npm run sim:worlds -- [シード...]（省略時は 1〜6）
import { Game } from '../../src/game/game';
import { BIOME_NAMES } from '../../src/world/terrain';
import { TRAITS } from '../../src/world/traits';
import { KIND_NAMES } from '../../src/world/names';
import { TOWN_KIND_NAMES, COLLAPSE_NAMES, whenText } from '../../src/world/history';

const seeds = process.argv.slice(2).map(Number);
if (!seeds.length) seeds.push(1, 2, 3, 4, 5, 6);
for (const seed of seeds) {
  const t0 = Date.now();
  const g = new Game(seed);
  const w = g.world;
  const ms = Date.now() - t0;
  console.log(`\n■ シード ${seed}（${ms}ms）　${w.traits.map((t) => TRAITS[t].name).join('・')}`);
  console.log(`  土地：${w.terrain.shares().map((v, i) => `${BIOME_NAMES[i]} ${Math.round(v * 100)}%`).join('　')}　川 ${w.rivers.length}本`);
  for (const s of g.settlements) console.log(`  集落：${s.name}（${KIND_NAMES[s.kind]}・${BIOME_NAMES[s.biome]}）${s.id === g.homeSid ? '◆' : ''}`);
  const h = w.history;
  console.log(`  歴史：${h.yearsAgo}年前、${h.originName}から。崩れ方：${COLLAPSE_NAMES[h.collapse]}（${h.span}年）。戦い：${h.battle.name}　騎士：${h.knights.map((k) => `${k.title}${k.name}（${k.fate}）`).join('、')}`);
  for (const t of h.towns.slice().sort((a, b) => a.order - b.order)) console.log(`    ${t.order}. ${t.name}（${TOWN_KIND_NAMES[t.kind]}・${BIOME_NAMES[t.biome]}）${whenText(h, t)} ${t.cause}${t.home ? ' ←プレイヤーの集落' : ''}`);
  const near = w.sites.filter((s) => Math.hypot(s.x - w.vx, s.y - w.vy) < 1000).length;
  console.log(`  場所 ${w.sites.length}（近く ${near}）：${w.sites.map((s) => `${s.name}[${s.kind === 'special' ? '特' : s.kind === 'ruin' ? '廃' : s.kind === 'graveyard' ? '墓' : '史'}・${BIOME_NAMES[s.biome ?? 0]}]`).join('、')}`);
  const iron = g.piles.reduce((a, b) => a + b, 0);
  const cliffs = w.props.filter((p) => p.kind === 'cliff').length, herbs = w.props.filter((p) => p.kind === 'herb').length;
  console.log(`  鉄 ${iron}（残骸 ${w.piles.filter((p) => p.kind === 'scrap').length}・武具 ${w.piles.filter((p) => p.kind === 'arms').length}）　崖 ${cliffs}　薬草 ${herbs}　物 ${w.props.length}`);
}
