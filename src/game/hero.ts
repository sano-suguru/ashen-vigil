import * as Eq from './equipment';
// 主人公（設計書 §26）。世界に生まれた一人に「乗り移って」動かす。
//   - 名前・家族・記録・年齢・技は乗り移った住民の物。体（位置・体力・スタミナ・武具・運ぶ物）は g.body を主人公の体として使う。
//   - 乗り移った住民は、住民の自動の動き・仕事の割り当て・夜襲の的から外す（体の方が狙われる）。
//   - 騎士（聖堂で誓いを立てた者。§29）も、ほかの人と同じく倒れればその場で死に、年を取り、腹が減り、病む。
import type { Game } from './game';
import type { Resident, Settlement, Kit, DeedHero } from './types';
import { skill } from './skills';
import { nearestSettlement, inRing, settlementAt, canReach } from './settlement';
import { isKnight, AWAY_RANGE, returnGear, CHAPEL_GEAR } from './oath';
import { dist } from '../core/math';
import { seasonOf, mendRate } from './time';
import { winterHunger } from './character';
import { die, assignHomes, assignJobs } from './residents';
import { lowerCorpse } from './funeral';
import * as Npc from './npc';
import * as Travel from './travel';
import { PROWLING } from './constants';
import { WOLF } from './werewolf';
import * as Werewolf from './werewolf';
import { dropResident, dropHero } from './watch';
import { bodyCap } from './downed';
import { personAt } from './whereabouts';
import { armsOf, bodyOf as bodyOf_, type WeaponKind } from './arms';



/** 乗り移っている住民。 */
export function heroOf(g: Game): Resident | undefined {
  const id = g.body.rid;
  return id == null ? undefined : g.resident(id);
}

/**
 * 主人公とつながりのある人か（家族：連れ合い・親・子・孫・兄弟姉妹）。弔いの音楽はこの人たちにだけ鳴らす（§35）。
 * 縁の人・弟子は、その仕組みが決まったら加える（§13・§33）。
 */
export function tiedToHero(g: Game, r: Resident): boolean {
  const h = heroOf(g);
  if (!h || h.id === r.id) return false;
  if (h.spouseId === r.id || h.parents.includes(r.id) || h.children.includes(r.id)) return true;
  if (h.children.some((c) => g.resident(c)?.children.includes(r.id))) return true;
  return r.parents.some((p) => p != null && h.parents.includes(p));
}

export function isHero(g: Game, r: Resident): boolean {
  return r.id === g.body.rid;
}

/** 主人公に家（住んでいる、落ちていない集落）があるか。ない主人公は、住み直す仲間に数え、時を流せない（§30）。 */
export function housed(g: Game): boolean {
  const r = heroOf(g);
  const s = r ? g.settlement(r.sid) : undefined;
  return !!s && !s.fallen;
}

/** 家のない主人公が、生き残りの集落の柵の中に入った：その集落に身を寄せ、住民になる（§30）。 */
function settleIn(g: Game, r: Resident): void {
  const k = g.body;
  const s = settlementAt(g, k.x, k.y, -20);
  // 聖都にはまだ身を寄せられない（流れ者は迎えるが、主人公を迎えるかは未決。設計書 §13）。
  if (!s || s.holy) return;
  r.sid = s.id;
  r.homeId = null;
  g.homeSid = s.id;
  g.residentsChanged();
  assignHomes(g, s);
  assignJobs(g, s);
  g.note(r, `${s.name}に身を寄せ、住民になった。`);
  g.addLog(`${r.name}は${s.name}に身を寄せ、住民になった。`, 'good', true);
}

/** 聖堂で誓いを立てた騎士として生きているか（§29）。 */
export function sworn(g: Game): boolean {
  return isKnight(heroOf(g));
}

/** 住民が主人公に語りかける時の呼び方（§31）：騎士なら「騎士様」、そうでなければ「あんた」。 */
export function youCall(g: Game): string {
  return sworn(g) ? '騎士様' : 'あんた';
}

/** 案内の文や記録での主人公の呼び方（§31）：騎士なら「騎士」、そうでなければ名前。 */
export function heroCall(g: Game): string {
  const r = heroOf(g);
  if (!r) return '旅の者';
  return isKnight(r) ? '騎士' : r.name;
}

/** 主人公のした事の記録に添える、その時の主人公（§31）。 */
export function stamp(g: Game): DeedHero | undefined {
  const r = heroOf(g);
  return r ? { rid: r.id, name: r.name, knight: isKnight(r) } : undefined;
}

/** 体の大きさ（arms.ts。住民・騎士と同じ）。 */
export function bodyOf(r: Resident): { hp: number; stamina: number } {
  return bodyOf_(r.job, r.age);
}

export type { WeaponKind };

/** 利き手の武器。装備を選ぶまでは務めと年齢で決まる（§26 F・§61）。 */
export function weaponOf(g: Game): { kind: WeaponKind | 'bow'; mul: number } {
  return Eq.hasBow(g) ? { kind: 'bow', mul: 1 } : meleeWeapon(g);
}

/** 近接攻撃の連撃表に使う武器。 */
export function meleeWeapon(g: Game): { kind: WeaponKind; mul: number } {
  const k = g.body;
  const r = heroOf(g);
  if (k.gear.sword > 0 || k.equip.sword) return { kind: 'sword', mul: 1 };
  if (r?.outfit) {
    const type = r.outfit.worn.sword?.type;
    if (type === 'spear') return armsOf('watchman', 20);
    if (type === 'tool') return armsOf('farmer', 20);
    return armsOf('none', r.age);
  }
  return armsOf(r?.job ?? 'none', r?.age ?? 0);
}

/** 攻撃の倍率（剣の出来は別に掛ける）。見張りと騎士は 1.15（§29：騎士の上乗せは見張りと同じ）。 */
export function attackMul(g: Game): number {
  return weaponOf(g).mul * fightMul(g);
}

/** 飛び道具にも効く、技と務めによる倍率。 */
export function fightMul(g: Game): number {
  const r = heroOf(g);
  const f = 0.6 + skill(r, 'fight') / 250;
  const role = r?.job === 'watchman' || r?.job === 'knight' ? 1.15 : 1;
  return f * role;
}

/** 振りの速さ（「戦う」が高いほど速い）。 */
export function swingSpeed(g: Game): number {
  return Math.max(0.94, 1 + (skill(heroOf(g), 'fight') - 25) / 400);
}

function defaultKit(): Kit {
  return { gear: { sword: 0, armor: 0, shield: 0 }, relics: [], equip: { sword: null, armor: null, shield: null } };
}

/** 主人公が身に着けている物を、その人の持ち物として記録しておく（乗り移りを離れる時）。 */
export function stashKit(g: Game, r: Resident): void {
  const k = g.body;
  r.kit = { gear: { ...k.gear }, relics: [...k.relics], equip: { ...k.equip } };
}

/**
 * 仕える集落が落ちた騎士の誓いを終える：授かった聖堂の剣と鎧を手放し、務めのない人に戻り、流れ者として生き残りの集落へ向かう
 * （落ちた集落の住民のままでは、住民の 1 フレームが走らず動かないので）。
 */
function endOath(g: Game, r: Resident, s: Settlement | undefined): void {
  const granted = r.oathGear?.sword != null || r.oathGear?.armor != null;
  if (r.kit) { returnGear(r.kit.gear, r.oathGear); Eq.returnLoan(r, r.kit); }
  r.oathGear = undefined;
  r.job = 'none';
  r.look = { ...r.look, job: 'none' };
  const where = s ? `仕えた${s.name}は落ち` : '仕える集落はなく';
  g.note(r, `${where}、誓いは終わった。${granted ? '聖堂の剣と鎧を手放し、' : ''}流れ者として、生き残りの集落へ向かった。`);
  g.addLog(`${r.name}の${where}、誓いは終わった。`, 'info');
  // 歩いて行ける生き残りの集落（なければ、いちばん近い集落）。
  const to = nearestSettlement(g, r.x, r.y, (o) => !o.fallen && !o.holy && canReach(g, r.x, r.y, o)) ?? nearestSettlement(g, r.x, r.y);
  Travel.startTrip(g, r, 'wanderer', to, to?.x ?? r.x, to?.y ?? r.y);
  r.trip!.from = -1;
  r.origin = 'wanderer';
}

/** 住民に乗り移る。place なら体をその人の位置に置く。 */
export function possess(g: Game, r: Resident, place = true): void {
  const k = g.body;
  // 死んだ後に続ける人として始まる：継ぐ人の主題（§35）。
  if (g.lifeOver) g.music.push('heir');
  const old = heroOf(g);
  // 高い所の上から別の人に移るなら、前の体は登り口に下ろす（主人公の高い所の記録は、主人公である住民の ID の所にあるため。§36）。
  if (old !== r) dropHero(g);
  if (old && old !== r && old.alive) {
    stashKit(g, old);
    // 生きたまま離れた騎士は、NPC の騎士の体で動き続ける（§29）。仕える集落がもう落ちていれば、誓いは終わり、ふつうの人に戻る
    // （騎士の住民は描かず動かさないので、体のない騎士を残さない）。
    if (old.job === 'knight') {
      const s = g.settlement(old.sid);
      if (s && !s.fallen) Npc.create(g, s, old, old.kit?.gear);
      else endOath(g, old, s);
    }
  }
  // 獣の姿で出ている人を継ぐなら、獣のいた所で人へ戻して引き継ぐ（候補から外すと、顔ぶれで正体が漏れる。§28）。
  if (r.beast != null) Werewolf.wake(g, r);
  // 夜明けに眠り込んでいた人なら、目を覚まして始まる（主人公は眠り込まない。眠ったままだと自分の寝姿を見て正体が知られる）。
  r.slumberT = undefined;
  // NPC の騎士に乗り移る：その体（位置・武具）を引き継ぐ。
  const npcBody = r.job === 'knight' ? g.npcs.find((n) => n.rid === r.id && !n.gone) : undefined;
  if (npcBody) {
    // 本人が誓う前に持っていた私物と騎士の体に残る武具を合わせる。
    const had = r.kit;
    const gear = had ? { sword: Math.max(had.gear.sword, npcBody.gear.sword), armor: Math.max(had.gear.armor, npcBody.gear.armor), shield: Math.max(had.gear.shield, npcBody.gear.shield) } : { ...npcBody.gear };
    r.kit = { gear, relics: had?.relics ?? [], equip: had?.equip ?? { sword: null, armor: null, shield: null } };
    // 誓いを解く時に戻す前の段。受け継いだ物が聖堂の物と同じか良ければ、その枠は聖堂の物でないので記さない（解いても返さない）。
    if (had && !r.oathGear) {
      r.oathGear = {};
      for (const slot of ['sword', 'armor'] as const) if (had.gear[slot] < CHAPEL_GEAR[slot]) r.oathGear[slot] = had.gear[slot];
    }
    r.oathGear = r.oathGear ?? { sword: 0, armor: 0 };
    r.x = npcBody.x;
    r.y = npcBody.y;
    r.hp = Math.max(1, (npcBody.hp / Math.max(1, npcBody.maxHp)) * 100); // 傷は体からコピーする（騎士の記録は誓った時のまま動かない）
    g.npcs = g.npcs.filter((n) => n !== npcBody);
  }
  k.rid = r.id;
  g.bowAim = null;
  g.bowLoose = 0;
  // 前の主人公の最期の日と、答えていない申し出は持ち越さない（新しい主人公の最期の日は residents.lastDays が決め直す）。
  if (old !== r) { g.life.lastDay = undefined; g.life.proposal = undefined; }
  const body = bodyOf(r);
  const kit = r.kit ?? defaultKit();
  k.gear = { ...kit.gear };
  k.relics = [...kit.relics];
  k.equip = { ...kit.equip };
  if (r.job === 'hunter' && r.age >= 15) Eq.own(g);
  k.offhand = r.outfit && !r.outfit.worn.shield ? 'torch' : 'shield';
  k.maxHp = body.hp;
  k.maxStamina = body.stamina;
  k.hp = Math.max(1, Math.round(body.hp * Math.min(1, r.hp / 100)));
  k.stamina = body.stamina;
  k.dead = false;
  k.action = 'none';
  k.channel = null;
  k.inside = null;
  k.carrying = {};
  k.gifts = undefined;
  k.corpse = null;
  if (place) {
    if (r.inside != null) {
      const b = g.building(r.inside);
      if (b) b.occupants = b.occupants.filter((id) => id !== r.id);
      r.inside = null;
      if (b) { r.x = b.doorX; r.y = b.doorY + 6; }
    }
    // 高い所の上の見張りに移るなら、登り口に下ろしてから（体を建物の上に置かない。§36）。
    dropResident(g, r);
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
  r.sayT = 0;
  if (r.sid >= 0) g.homeSid = r.sid;
  g.residentsChanged();
  if (import.meta.env?.DEV && g.lifeOver) g.onCapture?.({ type: 'successor', actor: r.id, target: g.lifeOver.rid, x: k.x, y: k.y, sid: r.sid });
}

/** 身体の大きさを、年齢と務めに合わせ直す（年を取った・務めが変わった・誓った）。 */
export function refreshBody(g: Game): void {
  const r = heroOf(g);
  if (!r) return;
  const k = g.body;
  if (r.alive && r.job === 'hunter' && r.age >= 15 && !r.outfit) Eq.own(g);
  const body = bodyOf(r);
  if (body.hp === k.maxHp && body.stamina === k.maxStamina) return;
  const f = k.maxHp > 0 ? k.hp / k.maxHp : 1;
  k.maxHp = body.hp;
  k.maxStamina = body.stamina;
  if (!k.down) k.hp = Math.max(1, Math.round(body.hp * f));
  k.stamina = Math.min(k.stamina, body.stamina);
}

/** 毎フレーム：住民の記録の方を、体に合わせる。主人公は腹が減り、食べていれば少しずつ傷が癒える（騎士も同じ。§29）。 */
export function update(g: Game, dt: number): void {
  const k = g.body;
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
  if (r.sid >= 0 && r.sid !== g.homeSid && !g.settlement(r.sid)?.fallen) g.homeSid = r.sid;
  g.heroNoticeT -= dt;
  if (g.heroNoticeT <= 0) { g.heroNoticeT = 1; notice(g, r); }
  if (k.dead) return;
  if (!g.flowing && !housed(g)) settleIn(g, r);
  // 騎士が夜に誓った集落を遠く離れている（§29：誓いを破ったかを、夜明けに確かめる）。
  if (isKnight(r) && g.night && !g.flowing) {
    const s = g.settlement(r.sid);
    if (s && !s.fallen && dist(k.x, k.y, s.x, s.y) > AWAY_RANGE) g.life.awayNight = g.clock.day;
  }
  // 腹が減る（住民と同じ速さ。家の中で夜を明かす間は半分）。
  const inside = k.inside != null;
  const cold = seasonOf(g.cal, g.clock.day) === 3 ? winterHunger(g.settlement(r.sid)) : 1;
  // 獣の呪いを受けていれば、住民と同じく、よく食べ、傷の治りが速い（設計書 §28）。
  const wolf = r.curseDay != null;
  r.satiety = Math.max(0, r.satiety - dt * (100 / 600) * (inside && g.night ? 0.5 : 1) * cold * (wolf ? WOLF.eat : 1));
  if (r.satiety < 40) autoEat(g, r);
  // 流れる間は腹を 30 で止める（30 なら癒える）。
  if (g.flowing) r.satiety = Math.max(r.satiety, 30);
  if (r.satiety <= 0) {
    k.hp -= dt * 0.035 * (k.maxHp / 100);
    if (k.hp <= 0) { k.hp = 0; diedOf(g, r, '飢え'); return; }
  } else if (r.satiety >= 30 && k.hp < bodyCap(g) && !k.dead && !k.down) {
    // 食べていれば、少しずつ傷が癒える（倒れて減った最大体力までしか戻らない。§45）。
    k.hp = Math.min(bodyCap(g), k.hp + dt * k.maxHp * mendRate(g.cal, g.clock.day, g.night, inside) * (wolf ? WOLF.heal : 1));
  }
}

/** 運んでいる食料か、自分の集落の中にいれば蓄えから、勝手に食べる。 */
function autoEat(g: Game, r: Resident): void {
  const k = g.body;
  let from: string;
  if ((k.carrying.food ?? 0) >= 1) {
    k.carrying.food! -= 1;
    from = '持っていた食料';
  } else {
    const s = g.settlement(r.sid);
    if (!s || s.fallen || !inRing(s, k.x, k.y, 20) || s.stock.food < 1) return;
    s.stock.food -= 1;
    from = `${s.name}の蓄え`;
  }
  r.satiety = Math.min(100, r.satiety + 55);
  r.lastAte = g.clock.day;
  // 勝手に食べたことをプレイヤーに見せる（減った食料がどこへ行ったか分かるように）。時が流れる間と、休んで飛ばす間は
  // 黙って食べる（知らせが溜まって、後でまとめて出ないように）。
  if (!g.flowing && !g.resting) {
    g.toasts.push(`腹が減り、${from}から一つ食べた。`);
    g.play('eat', k.x, k.y);
  }
}

function diedOf(g: Game, r: Resident, cause: string): void {
  die(g, r, cause);
}

/** いまの「自分の集落」（住んでいる集落。騎士は誓った集落に住む）。落ちていれば近くの集落。 */
export function homeOf(g: Game): Settlement | undefined {
  const r = heroOf(g);
  const s = g.settlement(r?.sid ?? g.homeSid);
  if (s && !s.fallen) return s;
  return nearestSettlement(g, g.body.x, g.body.y);
}

/** 主人公の家（休む・夜を明かす・時を流す所。騎士も自分の家。§29）。 */
export function restPlace(g: Game): { x: number; y: number; id: number } | undefined {
  const r = heroOf(g);
  const h = g.building(r?.homeId ?? null);
  return h ? { x: h.doorX, y: h.doorY, id: h.id } : undefined;
}


/** 主人公が死んだ（residents.die から）。体を倒し、運んでいた物を落とし、振り返りを待つ（§26 C）。 */
export function ended(g: Game, r: Resident, cause: string): void {
  const k = g.body;
  r.kit = undefined; // 遺品は本人の outfit に残っている。
  if (!k.dead) {
    k.dead = true;
    k.action = 'down';
    k.actionT = 0;
    k.blocking = false;
    k.channel = null;
  }
  if (k.inside != null) {
    const b = g.building(k.inside);
    if (b) { k.x = b.doorX; k.y = b.doorY + 6; }
    k.inside = null;
  }
  if (k.corpse != null) lowerCorpse(g);
  g.lifeOver = { rid: r.id, day: g.clock.day, cause };
  if (import.meta.env?.DEV) g.onCapture?.({ type: 'death', actor: r.id, kind: cause, x: k.x, y: k.y, sid: r.sid });
  g.music.push('death');
  g.banner = { text: `${r.name}は死んだ`, sub: `${cause}。享年${Math.floor(r.age)}。`, t: 0 };
  g.play('knight_down', k.x, k.y);
}

// ---- 家で夜を明かす（騎士でない主人公。§26） ----

/** 家に籠もる（夜は朝まで）。 */
export function shelter(g: Game, buildingId: number): void {
  const k = g.body;
  const r = heroOf(g);
  const b = g.building(buildingId);
  if (!r || !b) return;
  // 担いできた亡骸は戸口に下ろす（担いだまま時を越さない。肩の上で起き上がらないように）。
  if (k.corpse != null) g.toasts.push(lowerCorpse(g));
  k.inside = b.id;
  k.channel = null;
  k.moving = false;
  // 振りかけの剣・避けの途中・守りの構えは解く（籠もる間は体を動かさないので、朝に家を出た所で振りの続きから始めないように）。
  k.action = 'none';
  k.actionT = 0;
  k.blocking = false;
  r.inside = b.id;
  if (!b.occupants.includes(r.id)) b.occupants.push(r.id);
  g.flowDirty = true;
}

/** 家から出る（朝になった・家が破られた）。 */
export function unshelter(g: Game): void {
  const k = g.body;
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

/**
 * 休む・籠もるを途中でやめて目を覚ます（F。押し間違えて休み始めても、すぐ戻れるように）。
 * 夜に籠もっていた時は、戸口へ出る（家の中で動く遊びはなく、戸でまた籠もり直せる）。籠もっている間に癒えた分は残る。
 * 獣の姿で夜を過ごしている間は、自分では操れないので起きない。起きたら true。
 */
export function wake(g: Game): boolean {
  if (!g.resting || g.body.inside === PROWLING) return false;
  const until = g.resting;
  g.resting = false;
  if (until === 'dawn') unshelter(g);
  return true;
}

/** 籠もっている家が破られたら、外へ放り出される。 */
export function checkShelter(g: Game): void {
  const k = g.body;
  if (k.inside == null || k.inside === PROWLING) return; // 獣の姿で外にいる（設計書 §28）は家に籠もっていない
  const b = g.building(k.inside);
  if (!b || b.broken || b.hp <= 0) {
    unshelter(g);
    g.resting = false;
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

/** 一秒ごと：初めて訪ねた集落、同じ季節に生まれた者との出会いを記録する。 */
function notice(g: Game, r: Resident): void {
  const k = g.body;
  if (k.dead) return;
  const s = g.settlements.find((o) => !o.fallen && inRing(o, k.x, k.y, 20));
  if (s && !marked(r, `v${s.id}`)) {
    mark(g, `v${s.id}`);
    if (s.id !== r.sid && Object.keys(r.deedsOf ?? {}).filter((x) => x.startsWith('v')).length === 2) g.note(r, `初めて、故郷のほかの集落（${s.name}）を見た。`);
  }
  for (const id of g.life.peers) {
    if (id === r.id || marked(r, `p${id}`)) continue;
    const p = g.resident(id);
    const at = p && personAt(g, p); // 騎士は体の所。獣の姿で出ている人には出会わない
    if (!p || !at || p.sid === r.sid || Math.abs(at.x - k.x) > 60 || Math.hypot(at.x - k.x, at.y - k.y) > 60) continue;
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
  // 体は最後まで衰えない（§33 の 18）。終わりは、知らせとしてだけ来る。
  g.note(r, '目を覚ますと、今日が最期の一日になると分かっていた。');
  g.banner = { text: '最期の一日', sub: `${r.name}は、今日が最期の一日になると知っている。日が沈む時、静かに目を閉じるだろう。`, t: 0 };
}

/** 夕暮れ：最期の日なら、息を引き取る。 */
export function onDusk(g: Game): void {
  const r = heroOf(g);
  if (!r || !r.alive || g.life.lastDay == null || g.clock.day < g.life.lastDay) return;
  g.life.lastDay = undefined;
  die(g, r, '老衰');
}
