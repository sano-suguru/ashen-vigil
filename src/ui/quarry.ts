// 名乗りと攻め方。敵の上に長い文を重ねず、カーソルを置いた相手だけを画面上で読む。
import { crownHeight, badge, BADGE_SIZE } from '../render/badges';
import { DRAUGHTS, escort } from '../game/champions';
import { FOES, TRAITS } from '../game/foes';
import type { Game } from '../game/game';
import { partNote } from './giant-parts';
import { uiScale } from './pixelart';
import { affinity } from '../game/matchup';
import { WOUND_NAMES, type Foe, type Wound } from '../game/types';
import { el } from './dom';

type Point = { x:number; y:number };
type Screen = (x:number,y:number,z?:number) => Point;
const types = Object.keys(WOUND_NAMES) as Wound[];
export function openings(f:Foe) {
  // 生来の弱点に特性を重ねて実際に通りの良い傷を示す。
  const best = Math.max(...types.map(t => affinity(f,t)));
  if (best < 0) return '';
  const options = types.filter(t => Math.abs(affinity(f,t)-best)<0.001);
  if (best === 0 && options.length>2) return '';
  return (best>0 ? '弱点 ' : '有効 ') + options.map(t=>WOUND_NAMES[t]).join('・');
}

function tell(g:Game, f:Foe, id:string): [string,boolean] {
  if (id === 'hard' && f.cds.shatter > 0) return ['鎧が割れている',true];
  if (id === 'warded') return escort(g, f) ? ['仲間から引き離すと解ける',false] : ['護衛が離れている',true];
  if (id === 'drinking') {
    if (f.draughts === 0) return ['もう血を吸えない',true];
    const left = f.draughts ?? DRAUGHTS;
    return f.cds.drinking > 0 ? [`今は吸えない・残り${left}回`,true] : [`傷を与えて回復・残り${left}回`,false];
  }
  if (id === 'calling') {
    if (f.cds.calling > 0) return ['今、よろめかせると止まる',false];
    if (f.cds.called) return ['もう呼べない',true];
    return ['体力半分で呼ぶ。崩せば止まる',false];
  }
  return [TRAITS[id].desc,false];
}

function target(g:Game, at:Screen, mouse:Point, last:number) {
  const h = g.hero;
  let pointed: Foe | undefined, d = 1e9;
  // 足元に狙いを置く場合と、画面に映る体に置く場合の両方に合わせる。
  const mid = at(h.x,h.y), z = Math.abs(at(h.x,h.y,16).y-mid.y)/16;
  for (const f of g.foes) {
    if (f.hp<=0 || f.rank===3 || f.hidden || f.state==='dead' || f.state==='rise' || f.state==='sleep' && f.cds.unseen>0) continue;
    if (Math.abs(h.x-f.x)>720 || Math.abs(h.y-f.y)>720) continue;
    const foot = at(f.x,f.y);
    const w = Math.max(10, (f.r+4)*z) + (last === f.id ? 4 : 0);
    if (Math.abs(mouse.x-foot.x)>w) continue;
    const head = at(f.x,f.y,crownHeight(f));
    if (mouse.y>foot.y+w*0.6 || mouse.y<head.y-6) continue;
    const score = Math.abs(mouse.x-foot.x)/w + Math.abs(mouse.y-(foot.y+head.y)*0.5)/(foot.y-head.y+4);
    if (score<d && (f.state!=='sleep' || g.zone.sees(h.x,h.y,f.x,f.y))) { pointed = f; d = score; }
  }
  return pointed;
}

export class Quarry {
  readonly label = el('div','quarry');
  private current?: Foe;
  private candidate?: Foe;
  private hold = 0;
  private wait = 0;

  constructor() { this.label.hidden = true; }

  get reading() { return this.current?.id; }
  get readingTraits() { return !!this.current?.traits.length; }

  hide() {
    this.label.hidden = true;
    this.current = this.candidate = undefined;
    this.wait = this.hold = 0;
  }

  update(g:Game, dt:number, screen:Screen, mouse:Point, body?:Foe) {
    const pick = body && body.rank !== 3 ? body : target(g, screen, mouse, this.current?.id ?? 0);
    if (pick !== this.candidate) { this.candidate = pick; this.wait = 0; }
    this.wait += dt;
    this.hold -= dt;
    if (pick && (pick === this.current || this.wait > (pick.rank ? 0.08 : 0.28))) {
      this.current = pick; this.hold = 0.32;
    }
    const f = this.current;
    if (!f || this.hold<=0 || f.state==='dead' || f.hidden || !g.foes.includes(f)) {
      this.label.hidden = true;
      this.current = undefined;
      return;
    }
    this.label.hidden = false;
    // 上から来る相手は名札を横へ逃がす。一度ずらしたら、画面の端にいる間はそのまま。
    const p = screen(f.x,f.y,crownHeight(f)), scale = uiScale();
    const offset = Math.abs(p.x - window.innerWidth/2), keep = this.label.classList.contains('aside');
    const shift = p.y < scale*(keep ? 100 : 77) && offset < scale*(keep ? 165 : 147);
    this.label.classList.toggle('aside', shift);
    this.label.classList.toggle('left', shift && p.x > window.innerWidth/2 + scale*17);
    const extra = f.traits.map(id => tell(g,f,id));
    const weak = openings(f), part = f.giant ? partNote(f) : '';
    const key = [f.kind, f.rank, f.name, f.traits, f.id, part].join('|')+'|'+weak+'|'+extra.map(t=>t[0]).join();
    if (this.label.dataset.k === key) return;
    this.label.dataset.k = key;
    const species = FOES[f.kind].name;
    const title = el('div','foe-title',el('span',f.rank ? 'gold' : '', f.name ?? species));
    if (f.name && f.name!==species) title.append(el('span','small',species));
    if (weak) title.append(el('span','small up',weak));
    this.label.replaceChildren(title);
    if (part) this.label.append(el('div', f.loosed ? 'small lore' : 'small gold', part));
    f.traits.forEach((id,i) => {
      const [info,spent] = extra[i], glyph = document.createElement('canvas');
      glyph.width = glyph.height = BADGE_SIZE;
      badge(glyph.getContext('2d')!,id,0,0,1,spent);
      this.label.append(el('div', 'trait small', glyph, el('span', spent ? 'lore' : 'gold',TRAITS[id].name), info));
    });
  }
}
