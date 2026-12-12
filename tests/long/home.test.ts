// 長く流すテスト：主人公が自分の集落を守り、住民が一人ずつ暮らす（壊れない・負荷の上限）。中身は long-run.ts。
import { longRunTests } from './long-run';

longRunTests('主人公が自分の集落', 12345, 'home', 30);
