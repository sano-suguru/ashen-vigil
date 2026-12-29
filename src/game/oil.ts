// 地面を伝う油と、敵が身に浴びて走る油は別。後者は、着火してから一歩ほど先で爆ぜる。
import type { Game } from './game';
import type { AttackKit, Foe } from './types';
import { circle, strike } from './combat';
import { weaponPower } from './scale';
import { burn } from './ailments';

interface Wick {
  foe: Foe;
  kit: AttackKit | null;
  power: number;
  blast: number;
}

export class OilFire {
  private wicks: Wick[] = [];
  private lights: Foe[] = [];

  constructor(readonly tick: number) {}

  kindle(g: Game, f: Foe, kit: AttackKit | null): void {
    const power = kit ? g.power('fire', 'fire', ['area'], kit) : weaponPower(g.zoneLevel());
    burn(f, power * 0.7, kit ?? undefined);
    // 体ごとに燃え続ける。重なる閃光と炸裂音だけを一つにする。
    if (!this.lights.some(p => close(g, p, f, 30))) {
      this.lights.push(f);
      g.fx({ k: 'blast', art: 'oilflash', x: f.x, y: f.y, r: 34, type: 'fire' });
    }
    this.wicks.push({ foe: f, kit, power, blast: power * 1.3 });
  }

  spread(g: Game): void {
    // 押し込んでから点火する利点は残す。壁の向こうの火と、別々の手でつけた火は威力を足さない。
    // 施設と主人公の火が同時に重なれば、主人公が手を出した方で判定する。
    for (const w of this.wicks) {
      let extra = 0;
      for (const other of this.wicks) {
        if (w.foe === other.foe || w.kit !== other.kit || !close(g, w.foe, other.foe, 40)) continue;
        if (++extra === 2) break;
      }
      w.blast *= 1 + extra * 0.25;
    }
    this.wicks.sort((a, b) => Number(!a.kit) - Number(!b.kit) || b.blast - a.blast);
    for (const { foe, kit, power, blast } of this.wicks) {
      const { x, y } = foe;
      const struck = strike(g, circle(x, y, 40), {
        kit: kit ?? undefined, hazard: !kit, dmg: blast,
        type: 'fire', far: true, burn: power * 0.4, poise: 16, push: 60,
      }, { allow: exposed });
      for (const f of struck) f.cds.flashover = 0.25;
      // 火を受けた体が二度目の爆風を無視しても、別の敵、油だまり、導火線や樽には火が回る。
      g.igniteAt(x, y, 34, false, kit);
    }
  }
}

const exposed = (f: Foe) => !(f.cds.flashover > 0);
function close(g: Game, a: Foe, b: Foe, r: number): boolean {
  const x = a.x - b.x, y = a.y - b.y;
  return x * x + y * y < r * r && g.zone.sees(a.x, a.y, b.x, b.y);
}
