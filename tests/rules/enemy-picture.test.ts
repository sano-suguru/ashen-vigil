import { expect, test } from 'vitest';
import { clearFigures } from '../../src/art/figures';
import { BOSSES } from '../../src/game/deep-bosses';
import { FOES } from '../../src/game/foes';
import { foeShown } from '../../src/render/look';
import { arena, foe } from '../helpers/game';

// 実際に姿勢を選んで絵を作る。ポーズの有無だけを調べると、屍騎士の防御を
// 主の表から引いてしまっても、どちらの表にも guard があるので見つからない。
test('通常敵が選ぶ全ての技を、構えから硬直が解けるまで描ける', () => {
  const g = arena();
  const missed: string[] = [];
  for (const [kind, def] of Object.entries(FOES)) {
    if (BOSSES[kind]) continue;
    for (const m of def.moves) {
      g.hero.x = g.hero.y = 2048; g.hero.ghost = 8;
      g.foes = []; g.tells = []; g.shots = []; g.patches = []; g.takeFx();
      const f = foe(g,kind,(m.min + m.max)/2);
      f.state = 'act'; f.hp *= 0.49; f.tgt = g.hero;
      const poses = new Set<string>();
      let n = 0;
      for (const dt of m.run(g,f)) {
        if (++n > 900) throw Error(kind+'/'+m.id);
        if (poses.has(f.pose)) continue;
        poses.add(f.pose);
        const before = f.poseT;
        for (const t of [0, f.poseHit, Math.max(dt, f.poseDur)-0.01]) {
          f.poseT = Math.max(0,t);
          try {
            const { tile } = foeShown(g,f,0,1).sp;
            if (!tile.width || !tile.height) throw Error('空の絵');
          } catch (e) {
            missed.push([kind, m.id, f.pose, String(e)].join(' / '));
            break;
          }
        }
        f.poseT = before;
      }
    }
  }
  clearFigures();
  expect(missed).toEqual([]);
});
