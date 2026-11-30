// 長く流す確かめ：騎士が縛られた集落を守り、住民が一人ずつ暮らす（壊れない・重さの上限）。中身は long-run.ts。
import { longRunTests } from './long-run';

longRunTests('騎士が縛られた集落', 12345, 'home', 30);
