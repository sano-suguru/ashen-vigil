// 夜の頼まれ事。土地の目印や連れとの関係だけをここに置く。
// 本人の技は同じ種類の敵と共通の手順で選び、予兆・中断・同時に攻める人数の上限を守る。
import type { Shape } from '../combat';
import type { Foe, Hit, Shot } from '../types';
import type { Move } from '../foes';
import type { Game } from '../game';
import type { Hunt } from '../hunts';
import { dist, type Point } from '../passages/company';

export type Token = 'rushlight' | 'pannier' | 'beam' | 'pan' | 'weight' | 'wreath' | 'veil' | 'sinker' | 'nametag' | 'collar' | 'scent'
  | 'tally' | 'anvil' | 'slag' | 'pinion' | 'kettle' | 'drip'
  | 'docket' | 'receipt' | 'door' | 'sill' | 'bonesack' | 'meal' | 'bonegrit' | 'eye' | 'image';
export interface StageProp extends Point {
  kind: Token;
  lift: number;
  dir: number;
  frame: number;
  opacity: number;
  tie?: Point;
  height?: number;
  reflection?: {gear:Game['gear'];pose:string;progress:number};
}

export interface ErrandRule extends Move {
  /** 戦闘中にだけ現れる物と、依頼人が目にした物を区別する。 */
  observe?(g: Game, dt: number): void;
  imitate?(g:Game,attack:Shape|Shot,hit:Hit):void;
  /** 映る場所から打っているうちは、体勢を削れない。 */
  holds?(g:Game):boolean;
  struck?(g: Game, hit: Hit): void;
  interrupt?(): void;
  returnTo?(g: Game): Point;
}

export class Errand {
  private noticed = false;
  readonly props: StageProp[] = [];
  rule?: ErrandRule;
  constructor(readonly task: Hunt, readonly home: Point, public leader: Foe, readonly escorts: Foe[]) {}

  show(kind: Token, at: Point, lift = 0, dir = 0): StageProp {
    const prop: StageProp = { x: at.x, y: at.y, kind, lift, dir, frame: 0, opacity: 1 };
    this.props.push(prop);
    return prop;
  }

  hide(...props: StageProp[]): void {
    for (const prop of props) {
      const i = this.props.indexOf(prop);
      if (i >= 0) this.props.splice(i, 1);
    }
  }

  tick(g: Game, dt: number): void {
    if (!this.rule || g.hero.dead || this.leader.hp <= 0) return;
    const d = dist(g.hero, this.leader);
    if (d > 620 && this.leader.state === 'sleep') return;
    if (!this.noticed && d < 292 && (d < 128 || g.zone.sees(g.hero.x,g.hero.y,this.leader.x,this.leader.y))) {
      this.noticed = true;
      g.flags[`met:hunt/${this.task.id}`] = 1;
      g.note(this.task.clue, 'place');
    }
    this.rule.observe?.(g,dt);
  }
}
