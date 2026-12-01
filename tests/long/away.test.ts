// 長く流す確かめ：主人公が世界の隅にいて、すべての集落を数字で進める（壊れない・重さの上限）。中身は long-run.ts。
import { longRunTests, worldGenTest } from './long-run';

longRunTests('主人公が世界の隅', 1, 'away', 30);
worldGenTest([1, 2, 3]);
