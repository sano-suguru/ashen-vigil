/**
 * 打って出る（設計書 §45 の二段目）。
 *
 * 主人公（か NPC の騎士）が、群れの来る側で柵の輪の外へ出ると、前線に並ぶ夜番が一人ずつ、ついて行くかを自分で決める
 * （主人公は命じない）。ついて行った者は先頭に立つ者のそばで戦い、深手・群れが柵に着いた・先頭が戻った・先頭が遠くへ
 * 行き過ぎた時に柵の内へ戻る。柵の外で斃れた者は記録に残り、家族は翌朝から主人公に話しかけられた時に言葉を返す。
 * 夜に主人公が開けた門は、主人公が門から離れ、ついて来る者が出終えたら見張りが閉める（§31 を直した）。
 * 打って出ている間の状態は保存しない（読み込み直すと、外にいた者は持ち場へ戻る）。
 */
import type { Game } from './game';
import type { Building, NpcKnight, Resident, Settlement } from './types';
import { dist as dist_, angleDiff as angleDiff_ } from '../core/math';
import { rimAt as rimAt_, reachR } from './ring';
import { isGate as isGate_, isWall } from './buildings';
import { skill } from './skills';
import * as Watch from './watch';
import * as Gate from './gate';
import * as Hero from './hero';
import { H_GROUND as H_GROUND_, bodyLevel as bodyLevel_ } from './height';
import { npcAfoot as npcAfoot_ } from './whereabouts';
const npcAfoot = npcAfoot_;

// 毎フレーム使うのでローカル変数にコピーする（AGENTS.md）。
const dist = dist_, angleDiff = angleDiff_, rimAt = rimAt_, isGate = isGate_, bodyLevel = bodyLevel_, H_GROUND = H_GROUND_;
const workingGate = Gate.workingGate, openable = Gate.openable, setOpen = Gate.setOpen;
// watch.ts とは循環 import（watch → npc → residents → このファイル）で、import した時点ではまだ値がないので、初回の呼び出し時にコピーする。
let frontSee = 0;
const seeR = (): number => frontSee || (frontSee = Watch.FRONT.see);
let onWatchL: typeof Watch.onWatch | undefined;
const onWatch: typeof Watch.onWatch = (g, r) => (onWatchL ??= Watch.onWatch)(g, r);

/** 先頭に立つ者が主人公であることを示す値。 */
export const HERO = -2;

/**
 * out は輪の外へ出たとみなす柵からの遠さ、back は輪の内へ戻ったとみなす柵からの内への深さ。side は群れの来る向きからの
 * ずれの許し（この内なら「群れの来る側」）。hurt は打って出るのを断る深手の体力、stay は柵の内に残す守り手の数。
 * slot は先頭のそばに立つ者の間。gateR は主人公が門から離れたとみなす遠さ、gateWait は出て来ない者を待つ長さ（秒）。
 */
export const SORTIE = { out: 14, back: 10, side: Math.PI / 2, hurt: 80, stay: 2, slot: 22, gateR: 60, gateWait: 12 } as const;

/** 打って出ている一団（集落ごとに一つ）。leader は主人公（HERO）か NPC の騎士の ID。 */
export interface Sortie { leader: number; name: string; members: Set<number> }

type Why = 'back' | 'far' | 'fence' | 'gone';

// ---- 先頭に立つ者 ----

/** 先頭に立つ者の今いる所（いなくなった・倒れて死んだ・建物の中なら null）。 */
function leaderAt(g: Game, s: Settlement, id: number, knight?: NpcKnight): { x: number; y: number } | null {
  if (id === HERO) {
    const k = g.body;
    if (k.dead || k.inside != null || bodyLevel(g) !== H_GROUND) return null;
    return k;
  }
  const n = knight ?? g.npcs.find((o) => o.id === id); // 毎フレーム騎士の一覧を探し直さないよう、分かっていれば渡す
  return n && npcAfoot(g, n) && n.sid === s.id ? n : null;
}

/**
 * 一番外に建っている柵・石壁の輪の段。輪を広げている間は、今の輪より外に新しい柵が建っているので、
 * 柵の外へ出たか・柵の前の地面かは、一番外の柵で測る（二つの柵の間はまだ柵の内）。歩けるマスが変わるまでキャッシュしておく。
 */
export function fenceLv(g: Game, s: Settlement): number {
  const m = g.fenceMemo.get(s.id);
  if (m && m.nav === g.world.navVersion) return m.lv;
  let lv = s.ringLv;
  for (const b of g.bOf(s)) if (isWall(b.type) && b.progress >= 1 && b.ringLv != null && b.ringLv > lv) lv = b.ringLv;
  g.fenceMemo.set(s.id, { nav: g.world.navVersion, lv });
  return lv;
}

/** (x, y) の向きの、一番外の柵の線までの半径（fenceLv の輪で測る）。 */
export function fenceR(g: Game, s: Settlement, x: number, y: number): number {
  return rimAt(s, x, y, fenceLv(g, s));
}

/** 一番外の柵の線を包む円の半径（近くにいるかの粗い見分けに）。 */
export function fenceReach(g: Game, s: Settlement): number {
  return reachR(s, fenceLv(g, s));
}

/** 輪の外（一番外の柵から out より外）か。 */
function outside(g: Game, s: Settlement, p: { x: number; y: number }): boolean {
  return dist(p.x, p.y, s.x, s.y) > fenceR(g, s, p.x, p.y) + SORTIE.out;
}
/** 輪の内（一番外の柵から back より内）か。 */
function inside(g: Game, s: Settlement, p: { x: number; y: number }): boolean {
  return dist(p.x, p.y, s.x, s.y) < fenceR(g, s, p.x, p.y) - SORTIE.back;
}

// ---- 毎フレーム ----

/** 先頭に立つ者が輪の外へ出たかを見て打って出る・戻るを決め、夜に主人公が開けた門を閉める（Game.update から）。 */
export function update(g: Game, dt: number): void {
  // 戻って柵の内まで着いた者は、連れ帰れた（その後に外で斃れても、打って出て斃れたとは書かない）。夜が明けても、外に残る者は見る。
  if (g.sortieWent.size) for (const id of g.sortieWent.keys()) {
    if (g.sortieOut.has(id)) continue;
    const r = g.resident(id), s = r && g.settlement(r.sid);
    // 集落が数字で進むようになったら、居場所が分からなくなるので記録から消す（後で別の死に方をした時に、打って出て斃れたと書かない）。
    //   昼は、柵の外に倒れたままの者だけを記録する（起こされた・歩いている者は、もう打って出た者ではない）。
    if (!r?.alive || !s || !g.detailed.has(s.id) || (!g.night && !r.down) || dist(r.x, r.y, s.x, s.y) < fenceR(g, s, r.x, r.y)) g.sortieWent.delete(id);
  }
  if (!g.night) { if (g.sorties.size) clear(g); return; }
  for (const [sid, so] of g.sorties) {
    const s = g.settlement(sid);
    if (!s || !g.detailed.has(sid) || !g.watchFront.has(sid)) { end(g, sid, 'gone'); continue; }
    // 夜番でなくなった者・逃げ出した者は、一団から外す（前線の並びに戻す）。倒れた者は一団のまま（起こされれば、また並ぶ）。
    for (const id of so.members) {
      const r = g.resident(id);
      if (!r?.alive || r.task?.kind === 'flee' || !onWatch(g, r)) { so.members.delete(id); g.sortieOut.delete(id); }
    }
    const at = leaderAt(g, s, so.leader);
    if (!so.members.size) g.sorties.delete(sid); // ついて行った者が皆いなくなった一団は解く（ほかの先頭の邪魔をしない）
    else if (!at) end(g, sid, 'gone');
    else if (inside(g, s, at)) end(g, sid, 'back');
    // 群れが柵に着いた（柵・門が叩かれている・破られた）：柵の内へ戻る。
    else if (g.watchStruck.has(sid) || g.watchAlarm.has(sid)) end(g, sid, 'fence');
    // 見張りが群れに気づく遠さより先へは、ついて行かない（戻る間がなくなる）。
    else if (dist(at.x, at.y, s.x, s.y) > fenceR(g, s, at.x, at.y) + seeR()) end(g, sid, 'far');
  }
  // 輪の内と外は、前線のない間（押し返した後・波の前）も見ておく（前線ができた時に、前から外にいた者を出たとみなさない）。
  for (const sid of g.detailed) {
    const s = g.settlement(sid);
    if (!s || s.fallen) continue;
    const f = g.watchFront.get(sid);
    const a = f && !f.done ? f.a : null;
    seeLeave(g, s, HERO, a);
    for (const n of g.npcs) if (n.sid === sid) seeLeave(g, s, n.id, a, n);
  }
  closeGates(g, dt);
}

/** 先頭に立てる者の、輪の内と外の移り変わりを見る。内から群れの来る側の外へ出たら打って出る。 */
function seeLeave(g: Game, s: Settlement, id: number, a: number | null, knight?: NpcKnight): void {
  const at = leaderAt(g, s, id, knight);
  const key = s.id * 1e9 + id + 2; // 集落と先頭ごと（主人公は HERO = -2）。毎フレーム作るので文字列にしない
  if (!at) { g.sortieSide.delete(key); return; }
  // 初めて見た時は、柵のどちら側にいるかで決める（夕暮れに門の中に立っていた・柵のそばで読み込み直した者も、出れば出たとみなす）。
  const was = g.sortieSide.get(key) ?? dist(at.x, at.y, s.x, s.y) > fenceR(g, s, at.x, at.y);
  const now = outside(g, s, at) ? true : inside(g, s, at) ? false : was;
  if (was === false && now) {
    // 外にいると記録する。打って出るのは、出たその時に打って出られる時だけ（§45）：前線のない時・ほかの一団が出ている時・
    //   群れがもう柵に着いている（柵・門が叩かれている・警鐘が鳴っている）時に出た者は、その後も外にいる間は打って出たとみなさない
    //   （一度内へ戻れば、また出られる）。群れの来る側でない所から出た者も同じ（回り込んでも打って出たとはみなさない）。
    g.sortieSide.set(key, true);
    if (a == null || g.sorties.has(s.id) || g.watchStruck.has(s.id) || g.watchAlarm.has(s.id)) return;
    if (Math.abs(angleDiff(Math.atan2(at.y - s.y, at.x - s.x), a)) > SORTIE.side) return;
    begin(g, s, id);
    return;
  }
  g.sortieSide.set(key, now);
}

// ---- 打って出る ----

const JOIN = ['行くぞ！', '俺も行く！', '背中は任せろ！', '置いて行くな、俺も出る！', '続け！'];
const STAY_FEW = ['俺は柵を守る！', '誰かが柵に残らないと！', 'ここは任せろ、柵は俺が守る！', '柵が空になる、俺は残る！'];
const STAY_HURT = ['この傷じゃ足手まといだ…', '悪い、もう走れない…', '柵の内で踏ん張る！'];
const STAY_WEAK = ['俺には無理だ…！', '外は…外は無理だ！', 'すまない、ここで待つ！'];
/** 残る守り手も足り、傷も技も足りるのに、乱数で行かなかった者（ためらう）。 */
const STAY_BALK = ['…俺は、ここで待つ。', 'すまない、足がすくむ…', '柵の内で迎え撃つ！'];

/** 先頭に立つ者の名（記録と家族の言葉に使う）。 */
function leaderName(g: Game, id: number): string {
  if (id === HERO) return Hero.heroOf(g)?.name ?? '';
  return g.npcs.find((n) => n.id === id)?.name ?? '騎士';
}
/** 先頭に立つ者の家族か。 */
function kinOf(g: Game, id: number, r: Resident): boolean {
  const lead = id === HERO ? Hero.heroOf(g) : (() => { const n = g.npcs.find((o) => o.id === id); return n?.rid != null ? g.resident(n.rid) : undefined; })();
  if (!lead) return false;
  return r.spouseId === lead.id || r.parents.includes(lead.id) || lead.parents.includes(r.id);
}

/** 前線に並ぶ夜番（ついて行くかを決める者）。見張り台の射手・門の見張り・前の夜に破られた所の者は、前線に持ち場がないので入らない。 */
function frontLine(g: Game, s: Settlement): Resident[] {
  return g.rOf(s).filter((r) => r.alive && !r.down && r.inside == null && r.id !== g.heroRid && r.task?.kind !== 'flee'
    && !g.watchFalling.has(r.id) && !Watch.aloft(g, r) && Watch.frontPost(g, s, r) != null);
}

/**
 * ついて行く確率（§15：原因から）。体力・「戦う」の技・先頭に立つ者の家族か・その夜主人公がそばで戦って踏みとどまらせたか。
 */
export function joinChance(g: Game, lead: number, r: Resident): number {
  const p = 0.1 + 0.35 * Math.min(1, r.hp / 100) + 0.4 * Math.min(1, skill(r, 'fight') / 100)
    + (kinOf(g, lead, r) ? 0.25 : 0) + (g.sortieRallied.has(r.id) ? 0.2 : 0);
  return Math.max(0.05, Math.min(0.95, p));
}

/** 打って出る：前線の夜番が、一人ずつついて行くかを決める。断る者は理由に合う言葉で断る。 */
export function begin(g: Game, s: Settlement, lead: number): void {
  const line = frontLine(g, s);
  // 柵の内に残る守り手：前線に並ばない夜番（見張り台・破られた所の持ち場）と見張り。
  const keep = g.rOf(s).filter((r) => r.alive && !r.down && r.inside == null && r.id !== g.heroRid && !line.includes(r)
    && r.task?.kind !== 'flee' && !g.watchFalling.has(r.id) && (r.job === 'watchman' || Watch.onWatch(g, r))).length; // 傷で退いている者は数えない
  // 先に決めるのは、行く気の強い者から（強い者が先に名乗り出る）。
  const order = line.map((r) => ({ r, p: joinChance(g, lead, r) })).sort((a, b) => b.p - a.p || a.r.id - b.r.id);
  const maxGo = Math.max(0, line.length + keep - SORTIE.stay);
  const members = new Set<number>();
  // 名乗り出る声と断る声は、それぞれ数人まで（皆が一度に叫ばない）。
  const said = { join: 0, stay: 0 };
  const say = (r: Resident, kind: 'join' | 'stay', text: string): void => {
    if (said[kind] >= 3 || !text) return;
    r.sayText = text; r.sayT = 3; said[kind]++;
  };
  for (const { r, p } of order) {
    let why: 'few' | 'hurt' | 'weak' | 'balk' | null = null;
    if (r.hp < SORTIE.hurt) why = 'hurt';
    else if (members.size >= maxGo) why = 'few';
    else if (!g.rng.chance(p)) why = skill(r, 'fight') < 40 ? 'weak' : 'balk';
    if (why) {
      say(r, 'stay', Watch.drawLine(g, `stay_${why}`, why === 'few' ? STAY_FEW : why === 'hurt' ? STAY_HURT : why === 'weak' ? STAY_WEAK : STAY_BALK));
      continue;
    }
    members.add(r.id);
    g.sortieOut.add(r.id);
    g.sortieWent.set(r.id, { name: leaderName(g, lead), hero: lead === HERO ? g.heroRid : null, day: g.clock.day });
    say(r, 'join', Watch.drawLine(g, 'join', JOIN));
  }
  if (members.size) g.sorties.set(s.id, { leader: lead, name: leaderName(g, lead), members }); // 誰も来なければ一団は作らない（ほかの先頭の邪魔をしない）
  if (lead === HERO && line.length) {
    const names = line.filter((r) => members.has(r.id)).map((r) => r.name);
    g.addLog(names.length ? `${names.join('・')}がついて来た。` : '誰もついて来ない。柵の内で待つと言う。', 'info');
  }
}

const BACK: Record<Why, string[]> = {
  back: ['戻るぞ！', '柵の内へ戻れ！', '引き上げるぞ！'],
  gone: ['下がれ、柵の内へ！', '戻るぞ！'],
  far: ['ここまでだ、戻るぞ！', 'これ以上は離れられない！', '柵から離れすぎる、戻る！'],
  fence: ['柵が叩かれてる、戻るぞ！', '柵だ！ 戻れ！', '群れが柵に着いた！ 戻るぞ！'],
};

/** 打って出た一団が柵の内へ戻る（集落ごと）。 */
function end(g: Game, sid: number, why: Why): void {
  const so = g.sorties.get(sid);
  if (!so) return;
  g.sorties.delete(sid);
  let said = false;
  for (const id of so.members) {
    g.sortieOut.delete(id);
    const r = g.resident(id);
    if (!r?.alive || r.down || said || !BACK[why].length) continue; // 倒れている者は呼びかけない
    r.sayText = Watch.drawLine(g, `back_${why}`, BACK[why]);
    r.sayT = 3;
    said = true;
  }
}

/** 一人だけ戻る（深手）。 */
export function drop(g: Game, r: Resident): void {
  if (!g.sortieOut.delete(r.id)) return;
  forget(g, r.id);
  if (r.alive && !r.down) { r.sayText = Watch.drawLine(g, 'back_hurt', ['下がる…！', '傷が深い、戻る！', 'すまない、先に戻る！']); r.sayT = 3; }
}

/** 一団から一人外す。皆いなくなった一団は解く（ほかの先頭の邪魔をしない）。 */
function forget(g: Game, id: number): void {
  for (const [sid, so] of g.sorties) if (so.members.delete(id) && !so.members.size) g.sorties.delete(sid);
}

/** ついて行った者の立つ所（先頭のそば。集落から見て先頭の少し内側に、横へ並ぶ）。ついて行っていなければ null。 */
export function followSpot(g: Game, s: Settlement, r: Resident): { x: number; y: number } | null {
  if (!g.sortieOut.has(r.id)) return null;
  const so = g.sorties.get(s.id);
  if (!so || !so.members.has(r.id)) return null;
  const at = leaderAt(g, s, so.leader);
  if (!at) return null;
  let i = 0;
  for (const id of so.members) { if (id === r.id) break; i++; }
  const a = Math.atan2(at.y - s.y, at.x - s.x);
  const side = i === 0 ? 1 : (i % 2 ? -1 : 1) * Math.ceil((i + 1) / 2);
  const back = 14 + (i >> 1) * 6;
  let x = at.x - Math.cos(a) * back - Math.sin(a) * side * SORTIE.slot * 0.6, y = at.y - Math.sin(a) * back + Math.cos(a) * side * SORTIE.slot * 0.6;
  // 柵の上や内側に立つ所にしない（先頭が柵のすぐ外にいる時も、ついて行った者は輪の外に立つ）。
  const R = fenceR(g, s, x, y) + SORTIE.out + 4, d = dist(x, y, s.x, s.y);
  if (d < R) { const b = Math.atan2(y - s.y, x - s.x); x = s.x + Math.cos(b) * R; y = s.y + Math.sin(b) * R; }
  return { x, y };
}

// ---- 夜に主人公が開けた門 ----

/**
 * 夜に開いている門（夜に開けるのは主人公だけ）は、主人公が門から離れ、打って出てついて来る者が輪の外へ出終えたら、
 * 見張り（いなければ誰か）が閉める（§45 で §31 を直した。門の中に誰かいれば、出るまで待ってから閉まる）。
 * 出て来ない者は長くは待たない。
 */
function closeGates(g: Game, dt: number): void {
  // 門のマスを記録している門だけを見る（毎フレーム、世界じゅうの建物をなめない）。
  for (const id of g.gateCells.keys()) {
    const b = g.building(id);
    // 閉めるのは、夜に主人公が開けた門だけ（住民のいない集落の日暮れに開けたままの門などは閉めない）。
    if (!b || !b.heroOpen || !b.open || !isGate(b.type) || !workingGate(b) || !openable(g, b)) { if (g.gateLeft.size) g.gateLeft.delete(id); if (b && !b.open) b.heroOpen = undefined; continue; }
    const k = g.body;
    if (!k.dead && !k.down && k.inside == null && dist(k.x, k.y, b.x, b.y) < SORTIE.gateR) { g.gateLeft.delete(b.id); continue; } // 倒れた主人公は門を見ていられない
    const t = (g.gateLeft.get(b.id) ?? 0) + dt;
    g.gateLeft.set(b.id, t);
    if (t < SORTIE.gateWait && coming(g, b)) continue;
    g.gateLeft.delete(b.id);
    b.heroOpen = undefined;
    setOpen(g, b, false);
  }
}

/** 打って出てついて来る者が、まだ輪の内にいるか（その集落の門は、出終えるまで閉めない）。 */
function coming(g: Game, b: Building): boolean {
  const so = g.sorties.get(b.sid);
  const s = g.settlement(b.sid);
  if (!so || !s) return false;
  for (const id of so.members) {
    const r = g.resident(id);
    // 柵を越えた者は出終えた。倒れた者・歩けずに立ち止まった者（経路がない・詰まった）は出て来ないので待たない。
    //   柵の内で戦っている者は、片付けば出て来るので待つ（待つのは gateWait まで）。
    if (r?.alive && !r.down && (r.moving || r.state === 'fight') && dist(r.x, r.y, s.x, s.y) <= fenceR(g, s, r.x, r.y)) return true;
  }
  return false;
}

// ---- 連れ帰れなかった ----

/** 家族の言葉（間柄ごとに、責める・誇る・黙る）。{dead} は斃れた者、{lead} は先頭に立った者（主人公なら「あんた」）。 */
const WORDS: Record<'spouse' | 'parent' | 'child', string[]> = {
  spouse: [
    '{lead}が連れ出さなければ、{dead}は今もここにいた。', 'どうして{dead}を連れて帰ってくれなかったの。',
    '{dead}は自分で選んで出て行った。あの人らしいよ。', '{dead}は最後まで逃げなかったんだろう？　それでいい。',
    '……', '（黙って、{dead}の使っていた槍を見ている）',
  ],
  parent: [
    '{dead}はまだ若かった。外へ出すべきじゃなかった。', '{lead}について行ったせいで、{dead}は……',
    '{dead}は立派に戦ったんだな。……そうか。', 'あの子は、柵の外でも怖がらなかったか？',
    '……', '（何も言わず、背を向けた）',
  ],
  child: [
    '{dead}を返して！', '{lead}がいたのに、どうして……',
    '{dead}は、みんなを守ったんだよね？', '{dead}みたいに、強くなる。',
    '……', '（うつむいたまま、何も言わない）',
  ],
};

/** 住民が死んだ（residents.ts の die から）。その夜に打って出た者が柵の外で斃れたら、記録に残し、家族に言葉を持たせる。 */
export function onDie(g: Game, r: Resident): void {
  const went = g.sortieWent.get(r.id);
  if (!went) return;
  g.sortieOut.delete(r.id);
  forget(g, r.id);
  const s = g.settlement(r.sid);
  if (!s || dist(r.x, r.y, s.x, s.y) <= fenceR(g, s, r.x, r.y)) return; // 柵の内まで戻れた者は、連れ帰れた
  g.sortieWent.delete(r.id);
  g.note(r, `${went.name}と打って出て、柵の外で斃れた。`);
  const kin: [Resident | undefined, keyof typeof WORDS][] = [
    [g.resident(r.spouseId ?? -1), 'spouse'],
    ...r.parents.map((id) => [g.resident(id ?? -1), 'parent'] as [Resident | undefined, keyof typeof WORDS]),
    ...r.children.map((id) => [g.resident(id), 'child'] as [Resident | undefined, keyof typeof WORDS]),
  ];
  for (const [o, rel] of kin) {
    if (!o?.alive || o.id === g.heroRid || o.age < 6) continue;
    // 先に立った者の呼び方は、言う時に決める（その時の主人公が先に立った本人なら「あんた」、ほかは名で）。
    const text = Watch.drawLine(g, `grief_${rel}`, WORDS[rel]).replaceAll('{dead}', r.name);
    // 打って出た夜の日（翌朝から言う）。同じ夜に二人亡くしても先の言葉は消さないが、前の夜の言葉は新しい夜の言葉に替える。
    if (o.sortieWord?.day !== went.day) o.sortieWord = { text, day: went.day, lead: went.name, rid: went.hero ?? undefined };
  }
}

/** 主人公が話しかけた時、翌朝からは最初に一度だけ、打って出て斃れた家族のことを言う。言うことがなければ null。 */
export function griefLine(g: Game, r: Resident): string | null {
  const w = r.sortieWord;
  if (!w || g.night || g.clock.day <= w.day) return null;
  r.sortieWord = undefined;
  return w.text.replaceAll('{lead}', w.rid != null && w.rid === g.heroRid ? 'あんた' : w.lead);
}

// ---- 夜明け・読み込み ----

function clear(g: Game): void {
  g.sorties.clear();
  g.sortieOut.clear();
  g.sortieSide.clear();
  g.sortieRallied.clear();
  g.gateLeft.clear();
}

/** 夜明け：打って出た一団を解き、その夜の記録を消す。柵の外に倒れたままの者だけは、起こされるか死ぬまで記録しておく。 */
export function onDawn(g: Game): void {
  clear(g);
  for (const id of g.gateCells.keys()) { const b = g.building(id); if (b?.heroOpen) b.heroOpen = undefined; } // 夜明けには、どのみち開く
  for (const [id] of g.sortieWent) {
    const r = g.resident(id), s = r && g.settlement(r.sid);
    if (!r?.alive || !r.down || !s || dist(r.x, r.y, s.x, s.y) < fenceR(g, s, r.x, r.y)) g.sortieWent.delete(id);
  }
}

