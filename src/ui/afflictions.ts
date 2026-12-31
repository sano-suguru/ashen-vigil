// 体力を奪うものと、足を奪うもの。同じときに受けても別の側に残す。
import type { Game } from '../game/game';
import { canDodge } from '../game/hero';
import { el, img, text, width } from './dom';
import { Pix } from './draw';

const signs = {
  burn: [
    '     d     ',
    '     do    ',
    '    doo  d ',
    '  d doh  o ',
    '  odohho oo',
    ' doohhhoood',
    ' dohhphohod',
    'dohhpphhohd',
    ' dohppphod ',
    '  dohhhod  ',
    '    ddd    ',
  ],
  rot: [
    ' do   do   ',
    ' oo  doo  h',
    '    oo    o',
    '  ohhhoo   ',
    ' ohhpphoo  ',
    ' ohhhphhoo ',
    'ohdhohoodo ',
    'ohdodhoddo ',
    ' ohhodoho  ',
    '  oddddo   ',
    '  dohho    ',
  ],
  root: [
    ' hd   po   ',
    '  oh  ho  h',
    '   o  ho oh',
    'h   d hh o ',
    ' ho ohoooh ',
    '  dooddhoo ',
    ' oohhphho  ',
    '  dhdo oooh',
    ' ohodd ddo ',
    ' o  dhh  oh',
    'hh   o    o',
  ],
  slow: [
    '    hhoo   ',
    '   hpphho  ',
    '  hhoooho  ',
    '  ohdphoho ',
    '  ohdhooo h',
    '  dohhoho o',
    '  ddoooddoh',
    '   oooooohh',
    ' ohhhhhho  ',
    'oddddddd   ',
    '           ',
  ],
};

function engraved(key: keyof typeof signs, palette: number[]): string {
  const p = new Pix(13);
  for (const [y,row] of signs[key].entries()) for (let x=0; x<row.length; x++) {
    const i = 'dohp'.indexOf(row[x]);
    if (i >= 0) p.set(x+1,y+1,palette[i]);
  }
  return p.outline().url();
}

class Mark {
  private line = el('i');
  private full = 0;
  readonly tag: HTMLElement;

  constructor(key: keyof typeof signs, name: string, colors: number[]) {
    this.tag = el('span', key, img(engraved(key, colors), 'sign'), name, this.line);
    this.tag.hidden = true;
  }

  show(t: number): void {
    if (t <= 0) {
      if (this.full) this.tag.hidden = true;
      this.full = 0;
      return;
    }
    if (!this.full) this.tag.hidden = false;
    this.full = Math.max(t, this.full);
    width(this.line, t / this.full);
  }
}

export class Afflictions {
  private burn = new Mark('burn', '燃焼', [0x973422,0xe26a24,0xffb43d,0xfff3bd]);
  private rot = new Mark('rot', '腐敗', [0x394529,0x7f953b,0xc9d563,0xf8ffbe]);
  private root = new Mark('root', '足止め', [0x693919,0xbe743c,0xedb96c,0xffecbc]);
  private slow = new Mark('slow', '鈍足', [0x464665,0x7777a0,0xb1b2e3,0xe9f7fa]);
  private remedy = el('small');
  private escape = el('small');
  readonly body = el('div','disease wounds',this.burn.tag,this.rot.tag,this.remedy);
  readonly feet = el('div','disease snares',this.root.tag,this.slow.tag,this.escape);

  draw(g: Game): void {
    const h = g.hero, s = h.statuses;
    const fire = s.burn > 0, rot = s.rot > 0, stuck = s.root > 0, slow = s.slow > Math.max(0, s.root);
    if (h.dead > 0 || !(fire || rot || stuck || slow)) {
      if (!this.body.hidden) {
        this.body.hidden = this.feet.hidden = true;
        this.burn.show(0); this.rot.show(0); this.root.show(0); this.slow.show(0);
      }
      return;
    }
    if (this.body.hidden) this.body.hidden = this.feet.hidden = false;
    this.burn.show(s.burn);
    this.rot.show(s.rot);
    this.root.show(s.root);
    this.slow.show(slow ? s.slow : 0);
    const slip = !!g.flag('v.slip'), ready = canDodge(h, slip);
    const cure = !(fire || rot) ? '' : g.flag('v.molt') && ready ? '回避で移す' : h.flasks ? '薬で治す' : '薬切れ';
    const move = !(stuck || slow) ? '' : slip && ready ? '回避で脱出' : stuck && !slip ? '回避不可' : '';
    text(this.remedy, fire && rot ? '' : cure);
    text(this.escape, stuck && slow ? '' : fire && rot && !(stuck || slow) ? cure : move);
  }
}
