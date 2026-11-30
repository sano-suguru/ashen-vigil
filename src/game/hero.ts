// 主人公（設計書 §26）。世界に生まれた一人に「乗り移って」動かす。
//   - 名前・家族・記録・年齢・技は乗り移った住民の物。体（位置・体力・スタミナ・武具・運ぶ物）は g.knight を主人公の体として使う。
//   - 乗り移った住民は、住民の自動の動き・仕事の割り当て・夜襲の的から外す（体の方が狙われる）。
//   - 聖堂に縛られた騎士（sworn）は今までの騎士と同じ決まり。騎士でなければ、倒れればその場で死ぬ。
import type { Game } from './game';
import type { Resident, Settlement, Kit } from './types';
import { Rng } from '../core/rng';
import { MALE_NAMES, FEMALE_NAMES } from './lines';
import { skill } from './skills';
import { chapelOf, nearestSettlement, inRing } from './settlement';
import { seasonOf, AGE_DAYS } from './time';
import { winterHunger } from './character';
import { die } from './residents';
import { dropCarried } from './expedition';
import { lowerCorpse } from './funeral';



/** 乗り移っている住民。 */
export function heroOf(g: Game): Resident | undefined {
  const id = g.knight.rid;
  return id == null ? undefined : g.resident(id);
}

export function isHero(g: Game, r: Resident): boolean {
  return r.id === g.knight.rid;
}

/** 聖堂に縛られた騎士として生きているか。 */
export function sworn(g: Game): boolean {
  return g.knight.sworn !== false;
}

/** 体の大きさ（§26 F）：子ども 40・大人 60・見張り 70・騎士 100。 */
export function bodyOf(r: Resident, isSworn: boolean): { hp: number; stamina: number } {
  if (isSworn) return { hp: 100, stamina: 100 };
  if (r.age < 15) return { hp: 40, stamina: 60 };
  if (r.age >= 60) return { hp: 50, stamina: 65 };
  if (r.job === 'watchman') return { hp: 70, stamina: 85 };
  return { hp: 60, stamina: 80 };
}

export type WeaponKind = 'stick' | 'tool' | 'spear' | 'sword';

/** 手にしている物（§26 F）：棒 0.4・仕事道具 0.7・槍 0.8・剣 1.0。 */
export function weaponOf(g: Game): { kind: WeaponKind; mul: number } {
  const k = g.knight;
  const r = heroOf(g);
  if (sworn(g) || k.gear.sword > 0 || k.equip.sword) return { kind: 'sword', mul: 1 };
  if (!r || r.age < 15) return { kind: 'stick', mul: 0.4 };
  if (r.job === 'watchman') return { kind: 'spear', mul: 0.8 };
  if (r.job === 'none' || r.job === 'priest' || r.job === 'bellringer' || r.age >= 62) return { kind: 'stick', mul: 0.5 };
  return { kind: 'tool', mul: 0.7 };
}

/** 攻撃の倍率（剣の出来は別に掛ける）。騎士で「戦う」25 の時にちょうど 1（今までの騎士と同じ強さ）。 */
export function attackMul(g: Game): number {
  const r = heroOf(g);
  const f = 0.6 + skill(r, 'fight') / 250;
  const role = sworn(g) ? 1 / 0.7 : r?.job === 'watchman' ? 1.15 : 1;
  return weaponOf(g).mul * f * role;
}

/** 振りの速さ（「戦う」が高いほど速い）。 */
export function swingSpeed(g: Game): number {
  return Math.max(0.94, 1 + (skill(heroOf(g), 'fight') - 25) / 400);
}

function defaultKit(): Kit {
  return { gear: { sword: 0, armor: 0, shield: 0 }, relics: [], equip: { sword: null, armor: null, shield: null } };
}

/** 主人公が身に着けている物を、その人の持ち物として覚えておく（乗り移りを離れる時）。 */
export function stashKit(g: Game, r: Resident): void {
  const k = g.knight;
  r.kit = { gear: { ...k.gear }, relics: [...k.relics], equip: { ...k.equip } };
}

/** 住民に乗り移る。place なら体をその人の位置に置く。 */
export function possess(g: Game, r: Resident, place = true): void {
  const k = g.knight;
  const old = heroOf(g);
  if (old && old !== r && old.alive) stashKit(g, old);
  k.rid = r.id;
  k.sworn = !!r.sworn;
  const body = bodyOf(r, k.sworn);
  const kit = r.kit ?? defaultKit();
  k.gear = { ...kit.gear };
  k.relics = [...kit.relics];
  k.equip = { ...kit.equip };
  k.maxHp = body.hp;
  k.maxStamina = body.stamina;
  k.hp = Math.max(1, Math.round(body.hp * Math.min(1, r.hp / 100)));
  k.stamina = body.stamina;
  k.dead = false;
  k.action = 'none';
  k.channel = null;
  k.inside = null;
  k.carrying = {};
  k.corpse = null;
  if (place) {
    if (r.inside != null) {
      const b = g.building(r.inside);
      if (b) b.occupants = b.occupants.filter((id) => id !== r.id);
      r.inside = null;
      if (b) { r.x = b.doorX; r.y = b.doorY + 6; }
    }
    k.x = r.x;
    k.y = r.y;
  }
  if (r.carrying) {
    const s = g.settlement(r.sid);
    if (s) s.stock[r.carrying.res] += r.carrying.amt;
    r.carrying = null;
  }
  r.task = null;
  r.path = [];
  r.sayText = null;
  if (!k.sworn && r.sid >= 0) g.boundSid = r.sid;
  g.residentsChanged();
}

/** 身体の大きさを、年齢と務めに合わせ直す（年を取った・務めが変わった・縛られた）。 */
export function refreshBody(g: Game): void {
  const r = heroOf(g);
  if (!r) return;
  const k = g.knight;
  const body = bodyOf(r, sworn(g));
  if (body.hp === k.maxHp && body.stamina === k.maxStamina) return;
  const f = k.maxHp > 0 ? k.hp / k.maxHp : 1;
  k.maxHp = body.hp;
  k.maxStamina = body.stamina;
  k.hp = Math.max(1, Math.round(body.hp * f));
  k.stamina = Math.min(k.stamina, body.stamina);
}

/**
 * 縛られた騎士として生まれた主人公を作る（§26 A「生まれつき縛られた者」・第5段階までの保存の騎士）。
 * 世界の成り行き（g.rng）を変えないよう、自分のくじで名前と見た目を決める。
 */
export function createBound(g: Game, s: Settlement, age: number, note: string): Resident {
  const rng = new Rng(g.world.seed ^ 0x6b1d2f37);
  const sex = rng.chance(0.75) ? 'm' : 'f';
  const used = new Set(g.residents.filter((o) => o.alive).map((o) => o.name));
  const pool = (sex === 'm' ? MALE_NAMES : FEMALE_NAMES).filter((n) => !used.has(n));
  const k = g.knight;
  const r = g.makeResident(s.id, sex, age, 'none', 'founder', k.x, k.y, rng.pick(pool.length ? pool : MALE_NAMES), rng);
  r.sworn = true;
  r.birth = 'bound';
  r.bornDay = g.clock.day - age * AGE_DAYS;
  r.hp = 100;
  r.skills = { ...r.skills, fight: 25 };
  // 縛られる前のことは、覚えていない（年齢の問いは、もう過ぎた物として）。
  r.answers = [5, 15, 30, 45, 60].filter((x) => x <= age).map((x) => ({ age: x, q: '', a: '（覚えていない）' }));
  g.note(r, note);
  k.rid = r.id;
  k.sworn = true;
  g.residentsChanged();
  return r;
}

/** 毎コマ：住民の記録の方を、体に合わせる。騎士でない主人公は腹が減り、食べていれば少しずつ傷が癒える。 */
export function update(g: Game, dt: number): void {
  const k = g.knight;
  const r = heroOf(g);
  if (!r || !r.alive) return;
  checkShelter(g);
  if (k.inside == null) {
    r.x = k.x;
    r.y = k.y;
  }
  r.moving = k.moving;
  r.anim = k.anim;
  r.hp = Math.max(0, (k.hp / Math.max(1, k.maxHp)) * 100);
  if (!sworn(g) && r.sid >= 0 && r.sid !== g.boundSid && !g.settlement(r.sid)?.fallen) g.boundSid = r.sid;
  noticeT -= dt;
  if (noticeT <= 0) { noticeT = 1; notice(g, r); }
  if (sworn(g) || k.dead) { r.satiety = 100; return; }
  // 腹が減る（住民と同じ速さ。家の中で夜を明かす間は半分）。
  const inside = k.inside != null;
  const cold = seasonOf(g.clock.day) === 3 ? winterHunger(g.settlement(r.sid)) : 1;
  r.satiety = Math.max(0, r.satiety - dt * (100 / 600) * (inside && g.night ? 0.5 : 1) * cold);
  if (r.satiety < 40) autoEat(g, r);
  if (g.flowing) r.satiety = Math.max(r.satiety, 30);
  if (r.satiety <= 0) {
    k.hp -= dt * 0.035 * (k.maxHp / 100);
    if (k.hp <= 0) { k.hp = 0; diedOf(g, r, '飢え'); return; }
  } else if (r.satiety > 30 && k.hp < k.maxHp && !k.dead) {
    // 騎士でない者は、食べていれば少しずつ傷が癒える（騎士は自然には癒えない。§5）。
    k.hp = Math.min(k.maxHp, k.hp + dt * (inside ? 0.025 : 0.012) * (k.maxHp / 100));
  }
}

/** 自分の集落の中にいて、蓄えに食料があれば、勝手に食べる（運んでいる食料でもよい）。 */
function autoEat(g: Game, r: Resident): void {
  const k = g.knight;
  if ((k.carrying.food ?? 0) >= 1) {
    k.carrying.food! -= 1;
  } else {
    const s = g.settlement(r.sid);
    if (!s || s.fallen || !inRing(s, k.x, k.y, 20) || s.stock.food < 1) return;
    s.stock.food -= 1;
  }
  r.satiety = Math.min(100, r.satiety + 55);
  r.lastAte = g.clock.day;
}

function diedOf(g: Game, r: Resident, cause: string): void {
  die(g, r, cause);
}

/** いまの「自分の集落」（騎士なら縛られている集落、そうでなければ住んでいる集落）。落ちていれば近くの集落。 */
export function homeOf(g: Game): Settlement | undefined {
  const r = heroOf(g);
  const s = g.settlement(sworn(g) ? g.boundSid : r?.sid ?? g.boundSid);
  if (s && !s.fallen) return s;
  return nearestSettlement(g, g.knight.x, g.knight.y);
}

/** 主人公の家（休む・夜を明かす・時を流す所）。騎士なら縛られた聖堂。 */
export function restPlace(g: Game): { x: number; y: number; id: number } | undefined {
  const r = heroOf(g);
  if (sworn(g)) {
    const ch = chapelOf(g, g.home);
    return ch ? { x: ch.doorX, y: ch.doorY, id: ch.id } : undefined;
  }
  const h = g.building(r?.homeId ?? null);
  return h ? { x: h.doorX, y: h.doorY, id: h.id } : undefined;
}


/** 主人公が死んだ（residents.die から）。体を倒し、運んでいた物を落とし、振り返りを待つ（§26 C）。 */
export function ended(g: Game, r: Resident, cause: string): void {
  const k = g.knight;
  stashKit(g, r);
  if (!k.dead) {
    k.dead = true;
    k.action = 'down';
    k.actionT = 0;
    k.blocking = false;
    k.channel = null;
    k.downDay = g.clock.day;
    k.downByDay = !g.night;
  }
  if (k.inside != null) {
    const b = g.building(k.inside);
    if (b) { k.x = b.doorX; k.y = b.doorY + 6; }
    k.inside = null;
  }
  dropCarried(g);
  if (k.corpse != null) lowerCorpse(g);
  g.lifeOver = { rid: r.id, day: g.clock.day, cause };
  g.banner = { text: `${r.name}は死んだ`, sub: `${cause}。享年${Math.floor(r.age)}。`, t: 0 };
  g.play('knight_down', k.x, k.y);
}

// ---- 家で夜を明かす（騎士でない主人公。§26 の作る中で決めた細かいこと） ----

/** 家に籠もる（夜は朝まで）。 */
export function shelter(g: Game, buildingId: number): void {
  const k = g.knight;
  const r = heroOf(g);
  const b = g.building(buildingId);
  if (!r || !b) return;
  k.inside = b.id;
  k.channel = null;
  k.moving = false;
  r.inside = b.id;
  if (!b.occupants.includes(r.id)) b.occupants.push(r.id);
  g.flowDirty = true;
}

/** 家から出る（朝になった・家が破られた）。 */
export function unshelter(g: Game): void {
  const k = g.knight;
  if (k.inside == null) return;
  const b = g.building(k.inside);
  const r = heroOf(g);
  if (b) {
    b.occupants = b.occupants.filter((id) => id !== r?.id);
    k.x = b.doorX;
    k.y = b.doorY + 6;
  }
  if (r) r.inside = null;
  k.inside = null;
  g.flowDirty = true;
}

/** 籠もっている家が破られたら、外へ放り出される。 */
export function checkShelter(g: Game): void {
  const k = g.knight;
  if (k.inside == null) return;
  const b = g.building(k.inside);
  if (!b || b.broken || b.hp <= 0) {
    unshelter(g);
    g.resting = false;
    g.addLog('戸が破られた。外へ逃げ出した。', 'bad');
    g.banner = { text: '戸が破られた', sub: '夜はまだ明けない。', t: 0 };
  }
}

/** 一生の印を数える（振り返りで珍しい経歴を拾う。§26 C）。 */
export function mark(g: Game, key: string, n = 1): void {
  const r = heroOf(g);
  if (!r || !r.alive) return;
  if (!r.deedsOf) r.deedsOf = {};
  r.deedsOf[key] = (r.deedsOf[key] ?? 0) + n;
}

/** 印の数。 */
export function marked(r: Resident, key: string): number {
  return r.deedsOf?.[key] ?? 0;
}

let noticeT = 0;
/** 一秒ごと：初めて訪ねた集落、同じ季節に生まれた者との出会いを覚える。 */
function notice(g: Game, r: Resident): void {
  const k = g.knight;
  if (k.dead) return;
  const s = g.settlements.find((o) => !o.fallen && inRing(o, k.x, k.y, 20));
  if (s && !marked(r, `v${s.id}`)) {
    mark(g, `v${s.id}`);
    if (s.id !== r.sid && Object.keys(r.deedsOf ?? {}).filter((x) => x.startsWith('v')).length === 2) g.note(r, `初めて、生まれた集落の外の集落（${s.name}）を見た。`);
  }
  for (const id of g.life.peers) {
    if (id === r.id || marked(r, `p${id}`)) continue;
    const p = g.resident(id);
    if (!p || !p.alive || p.sid === r.sid || Math.abs(p.x - k.x) > 60 || Math.hypot(p.x - k.x, p.y - k.y) > 60) continue;
    mark(g, `p${id}`);
    mark(g, 'peers');
    g.note(r, `同じ季節に生まれた${p.name}と、${g.settlement(p.sid)?.name ?? '旅の途中'}で出会った。`);
    g.note(p, `同じ季節に生まれた${r.name}と出会った。`);
    g.toasts.push(`同じ季節に生まれた${p.name}だ。`);
  }
}

/** 老いの最期の日を迎える（この日の夕暮れに息を引き取る）。 */
export function lastDay(g: Game): void {
  const r = heroOf(g);
  if (!r || g.life.lastDay != null) return;
  g.life.lastDay = g.clock.day;
  g.note(r, '体が言うことを聞かなくなった。今日が最期の一日になるだろう。');
  g.banner = { text: '最期の一日', sub: `${r.name}の体は、もう長くはもたない。日が沈む時、静かに目を閉じるだろう。`, t: 0 };
}

/** 夕暮れ：最期の日なら、息を引き取る。 */
export function onDusk(g: Game): void {
  const r = heroOf(g);
  if (!r || !r.alive || g.life.lastDay == null || g.clock.day < g.life.lastDay) return;
  g.life.lastDay = undefined;
  die(g, r, '老衰');
}
