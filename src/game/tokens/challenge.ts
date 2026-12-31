// 上の階の持ち物への応答。大群に呼ばれた主や、別の場所で同じ敵が現れた時には使わない。
import { FOES, type Move } from '../foes';
import { TOKENS } from '../orders';
import { measure, bolt, pledge, wheel } from './field';
import { rest, fare, nest, refill } from './marsh';
import { shaft, cagebird, quiver } from './high';
import { lullaby, signature } from './city';

const moves: Record<string, Move['run']> = {
  measure, bolt, pledge, wheel, rest, fare, nest, refill, shaft, cagebird, quiver, lullaby, signature,
};

export function addChallenges() {
  for (const [zone, { boss, move }] of Object.entries(TOKENS)) {
    (FOES[boss].moves as Move[]).push({
      id: move, min: 0, max: 730, cd: 0, run: moves[move],
      when: (g, f) => !!f.recognized && !f.horde && g.zone.id === zone && f.hp <= f.max * 0.84 && f.delays.get(move) === undefined,
    });
  }
}
