// アンデッド。設計書 §7。夜ごとに墓所と廃村から湧き、近くの集落を襲う。
// 主人公の近くの集落（住民一人ずつ動かしている集落）にだけ実際に湧く。遠くの集落の襲撃は数字で決める（life.ts）。
import type { Game, Strike } from './game';
import type { Undead, Building, Resident, Settlement, RaidSize, NpcKnight, Corpse, Remains } from './types';
import { EMERGE_KINDS, EMERGE_ENDS, type UndeadKind, type UndeadVariant } from '../art/kinds';
import { dist, segDist, angleDiff } from '../core/math';
import { N_FREE as N_FREE_, N_WALL as N_WALL_, N_GATE as N_GATE_ } from '../world/world';
import { DITCH_OUT, PLAZA_R, gateOut, type Enclosure } from '../world/execution';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const N_FREE = N_FREE_, N_WALL = N_WALL_, N_GATE = N_GATE_;
import { cellCenter as cellCenter_, findPath as findPath_, wallBetween as wallBetween_, outward as outward_ } from '../world/nav';
/** 毎フレーム一体ずつ呼ぶので、ローカル変数にコピーする（AGENTS.md「テストを書く時」）。 */
const cellCenter = cellCenter_, findPath = findPath_;
const wallBetween = wallBetween_, outward = outward_, nearestSettlement = nearestSettlement_;
const heroTorchLit = heroTorchLit_, poseOf = poseOf_, heroPose = heroPose_;
// 狙える相手かは、すべて高さの判定（height.ts）を通す。毎フレーム一体ずつ呼ぶのでローカル変数にコピーする。
const preyResident = preyResident_, preyBody = preyBody_, preyNpc = preyNpc_, reachOf = reachOf_;
const GROUND = R_GROUND_, AIR = R_AIR_, SPIRIT = R_SPIRIT_, NEAR = R_NEAR_;
const hits = hits_, W_HUNT = W_HUNT_, reachesH = reaches_;
import { passableNow as passableNow_ } from './gate';
import { isStanding, isLine, isGate as isGate_, BUILD_DEFS, bodyDist, isHall } from './buildings';
// 屍者が歩くたびに壁を確かめる blockingWall で使うので、ローカル変数にコピーする（AGENTS.md：重いループで import した値を直接使わない）。
const passableNow = passableNow_, isGate = isGate_;
import { damageBuilding, standingOccupied } from './village';
import { rimR as rimR_, rimAt as rimAt_ } from './ring';
/** 屍者ごとに毎フレーム呼ぶのでローカル変数にコピーする（AGENTS.md）。 */
const rimR = rimR_, rimAt = rimAt_;
import { hurtBody, heroLightAt, moveFriendly } from './body';
import { PARRY, PARRIABLE, bodyOf, dodgeSafe, type Tiring } from './arms';
import { torchOf } from './hands';
import { GEAR } from './expedition';
import * as Brawl from './brawl';
import * as Hero from './hero';

import { hurtResident, chipResident, evacuate } from './residents';
import { preyResident as preyResident_, preyBody as preyBody_, preyNpc as preyNpc_, reachOf as reachOf_, reaches as reaches_, hits as hits_, W_HUNT as W_HUNT_, R_GROUND as R_GROUND_, R_AIR as R_AIR_, R_SPIRIT as R_SPIRIT_, R_NEAR as R_NEAR_ } from './height';
import { heroTorchLit as heroTorchLit_, poseOf as poseOf_, heroPose as heroPose_, watchEntries } from './watch';
import { nightLen, dayLen } from './time';
import { lightAt } from './light';
import { HOLD as SEEN_HOLD, HERO_REACH as SEEN_HIT_R } from './notice';
import { leashRadius, summonMinions, onLordDown, trampleOutsideFarms, announceLord, riderPatrol, tollerFrame, LORD_WAKE } from './expedition';
import { FlowField } from '../world/nav';
import { WORLD_W, WORLD_H, RAID_RANGE, RING_R, DETAIL_NEAR, GRID_W, GRID_H } from './constants';
import { hurtNpc, chipNpc } from './npc';
import { HURT_T } from './motion';
import { resolveRaid, detailFocus } from './life';
import { blessed } from './character';
import { originCleansed } from './lore';
import { B_SWAMP, B_FOREST, B_BATTLE, B_ASH, B_HIGH, B_FARM } from '../world/terrain';
import { seasonOf, seasonEnd, seasonDays, seasonName } from './time';
import * as Funeral from './funeral';
import { sourceUp, miasma as miasmaOf } from './miasma';
import { ringBell, nearestSettlement as nearestSettlement_ } from './settlement';
import * as Werewolf from './werewolf';
import * as Keepsakes from './keepsakes';
import { whereIs as whereIs_, levelOf as levelOf_ } from './whereabouts';
import * as Wx from './weather';
import * as Wander from './wander';
import { hasSourceThing as hasSourceThing_ } from '../world/source';
const hasSourceThing = hasSourceThing_; // 主ごとに毎フレーム呼ぶので、ローカル変数にコピーする
/** 人の居場所と高さ（whereabouts.ts）。瘴気ごとに住民の数だけ呼ぶので、ローカル変数にコピーする。 */
const whereIs = whereIs_, levelOf = levelOf_;
// Vitest では import.meta.env が Proxy になる。毎フレーム環境変数を読み直さない。
const DEV = import.meta.env?.DEV;

interface UStat {
  name: string;
  hp: number;
  guard: number;
  speed: number;
  dmg: number;
  bdmg: number;
  wind: number;
  cd: number;
  range: number;
  cost: number;
  /**
   * 間合いの中や獲物を追う間に向き直る速さ（ラジアン毎秒）。盾は向いている側だけを受けるので、盾を持つ者ほど遅くし、
   * 背後へ跳んだ主人公が向き直られる前に背を斬れるようにする（§28）。重い者も遅い。Infinity はすぐ向く
   * （身軽な死霊・獣・虫と、向きを自分の動きで決める者）。
   */
  turn: number;
}

export const USTATS: Record<UndeadKind, UStat> = {
  // 屍者は柔らかく、多く来る（§44）：一体の硬さでなく、数と囲まれることで怖くする。一晩の強さの目安では半分と数える。
  zombie: { name: '屍者', hp: 40, guard: 0, speed: 15, dmg: 12, bdmg: 3, wind: 0.75, cd: 1.1, range: 18, cost: 0.5, turn: 6 },
  skeleton: { name: '骸骨兵', hp: 70, guard: 64, speed: 21, dmg: 16, bdmg: 4, wind: 0.55, cd: 1.2, range: 20, cost: 2, turn: 3 },
  wraith: { name: '死霊', hp: 46, guard: 0, speed: 27, dmg: 9, bdmg: 0, wind: 0.45, cd: 1.3, range: 16, cost: 2, turn: Infinity },
  sourcelord: { name: '祭壇の主', hp: 420, guard: 0, speed: 18, dmg: 30, bdmg: 14, wind: 1.0, cd: 1.6, range: 30, cost: 8, turn: 2.2 },
  // 行方知れずの騎士の成れの果て（設計書 §19）。盾で構え、重く斬る。
  deadknight: { name: '屍騎士', hp: 300, guard: 90, speed: 22, dmg: 24, bdmg: 6, wind: 0.6, cd: 1.3, range: 24, cost: 8, turn: 2.4 },
  // 膨れ屍（設計書 §28）：屍者より硬く遅く、柵や扉を押し破る力が強い。倒れると破れて瘴気を撒く。
  bloated: { name: '膨れ屍', hp: 110, guard: 0, speed: 10, dmg: 12, bdmg: 7, wind: 0.9, cd: 1.3, range: 18, cost: 2, turn: 3 },
  // 旗持ちの骸骨（設計書 §28）：自分は弱い。旗のまわりのアンデッドを勢いづかせる。
  banner: { name: '旗持ちの骸骨', hp: 50, guard: 0, speed: 19, dmg: 6, bdmg: 2, wind: 0.6, cd: 1.4, range: 22, cost: 2, turn: 6 },
  // 吊られ屍（設計書 §28）：森の木に吊られて待ち、真下に来た者へ落ちてくる。落ちた後は屍者と同じく歩く。
  hanged: { name: '吊られ屍', hp: 40, guard: 0, speed: 13, dmg: 12, bdmg: 3, wind: 0.75, cd: 1.1, range: 18, cost: 1, turn: 6 },
  // 屍馬（設計書 §28）：ふだんはゆっくり歩き、ひらけた所で獲物を見つけると、嘶いてからまっすぐ突進する。
  // 屍犬（設計書 §28）：一匹は弱く速い。群れで回り込み、身を沈めてから飛びかかる。火を怖がる。
  dog: { name: '屍犬', hp: 30, guard: 0, speed: 30, dmg: 12, bdmg: 1, wind: 0.3, cd: 1.0, range: 14, cost: 1, turn: Infinity },
  horse: { name: '屍馬', hp: 90, guard: 0, speed: 18, dmg: 12, bdmg: 4, wind: 0.6, cd: 1.4, range: 20, cost: 3, turn: 4 },
  // 屍喰い鴉（設計書 §28）：弔われない亡骸に降りてくる鴉の群れ。一羽は一太刀で落ちる。襲撃には加わらない。
  // 死者の荷車（設計書 §28）：屍者二体が引く。自分では攻撃しない。柵の外で積んだ亡骸を降ろし、それが屍者として起き上がる。
  cart: { name: '死者の荷車', hp: 160, guard: 0, speed: 9, dmg: 0, bdmg: 6, wind: 1, cd: 1, range: 0, cost: 5, turn: Infinity },
  // 弔い鐘（設計書 §28）：動かず、攻撃しない。鳴るたびに地面から屍者を呼び寄せる。
  bell: { name: '弔い鐘', hp: 200, guard: 0, speed: 0, dmg: 0, bdmg: 0, wind: 1, cd: 1, range: 0, cost: 6, turn: Infinity },
  // 背骨の長虫（設計書 §28）：背骨 10 節の低く長い骨の虫。噛みつきは盾の下から来る。胴の途中を斬ると二つに分かれる。
  worm: { name: '背骨の長虫', hp: 80, guard: 0, speed: 24, dmg: 12, bdmg: 2, wind: 0.45, cd: 1.2, range: 16, cost: 2, turn: Infinity },
  // 穢れの樹（設計書 §28）：祭壇の場所に根を張る枯れ木。動かず、近づいた者の足元へ根を突き出す。
  tree: { name: '穢れの樹', hp: 300, guard: 0, speed: 0, dmg: 18, bdmg: 0, wind: 1, cd: 1, range: 0, cost: 0, turn: Infinity },
  // 墓虫（設計書 §28）：墓所の土から湧く大きな甲虫の群れ。人より建物を狙い、土台をかじる。噛みつきは溜めずに噛むので、wind は使わない（beetleBehaviour）。
  beetle: { name: '墓虫', hp: 6, guard: 0, speed: 30, dmg: 3, bdmg: 1, wind: 0.2, cd: 1, range: 10, cost: 1, turn: Infinity },
  // 空の鎧（設計書 §28）：中身のない古い鎧。構えで受けて傷がほとんど通らない。構えが尽きると膝をつく。
  armor: { name: '空の鎧', hp: 120, guard: 100, speed: 15, dmg: 20, bdmg: 5, wind: 0.9, cd: 1.6, range: 22, cost: 3, turn: 2.2 },
  crow: { name: '屍喰い鴉', hp: 8, guard: 0, speed: 60, dmg: 4, bdmg: 0, wind: 0.3, cd: 3, range: 8, cost: 1, turn: Infinity },
  // 人狼（設計書 §28）：昼は住民、夜に獣になる。柵を跳び越え、一撃離脱で裂く。傷を負うと闇へ退いて癒える。襲撃の枠は使わない。
  werewolf: { name: '人狼', hp: 140, guard: 0, speed: 26, dmg: 16, bdmg: 0, wind: 0.5, cd: 1.1, range: 18, cost: 0, turn: Infinity },
};

/** 人狼の獣の姿（設計書 §28）。hopWarn は柵を跳ぶ前に身を沈める秒、hop は跳ぶ秒、hopLen は跳ぶ長さ、crouch・leap・leapSpeed・lunge・bite は飛びかかり、
 * back は一撃の後に下がる秒、retreat は退く体力の割合、regen は闇の中で 1 秒に癒える量、healed は戻ってくる癒え方、dark・far は退いて癒える闇の暗さと、人からの遠さ、
 * hunt は獲物を探す広さ、crowd は獲物のそばの人を数える広さ（一人でいる者を好む）。 */
/**
 * 飢えの獣（主の系統。設計書 §51）。hp・speed は主の元の値（USTATS の sourcelord）に掛ける倍率、see は起きる前に食らう姿を見せる穢れの元からの間、
 * orbit は獲物のまわりを回る間合い、near・far は飛びかかる間合い、crouch は身を沈める予兆、leap・leapSpeed は跳ぶ秒と速さ、bite は当たる間、
 * land は着地して動けない秒（打ち込める隙）、pounceCd は次に飛びかかるまで、pin は押し倒している長さの上限、biteEvery・biteMul は首を噛む間と一撃の倍率、
 * pinAt は押し倒した者から体の中ほどまでの間、kick は蹴りとばすスタミナ、kicked は蹴られてよろめく秒、chain・chainWind・chainCd は鎖の届く間・予兆・次に振れるまで、chainMul は鎖の一撃の倍率、
 * eatAt は退いて食べる体力の割合、eat は食べる秒、reach は食べる時に骸から体の中ほどまでの間（頭が骸に届く）、fedDmg は一つ食べるごとに一撃が重くなる割合（腹が垂れる姿はモデルが持つ）。
 */
export const FAMISHED = {
  hp: 1.1, speed: 1.7, see: 280, orbit: 92, near: 54, far: 140, crouch: 0.55, leap: 0.5, leapSpeed: 240, bite: 24, land: 0.9, pounceCd: 1.4,
  pin: 4, pinAt: 30, biteEvery: 0.8, biteMul: 0.35, kick: 34, kicked: 1.1, chain: 42, chainWind: 0.5, chainCd: 2.6, chainMul: 0.7,
  eatAt: [0.66, 0.33], eat: 3.2, reach: 33, fedDmg: 0.15,
};

/**
 * 疫病の塊（主の系統。設計書 §51）。hp・speed は主の元の値（USTATS の sourcelord）に掛ける倍率。grab は腹から伸ばす腕の届く間、grabWind は膨らむ予兆、grabMul は一撃の倍率、
 * pull は掴んで引き寄せる間、slamNear・slamFar はのしかかる間合い、slamWind は落ちる影の予兆、slamR はのしかかって潰す輪、slamMul は一撃の倍率、
 * land はのしかかった後に崩れて起き上がるまでの秒（打ち込める隙）、slamCd は次にのしかかるまで、infect は受けても打たれても感染する確率、
 * spawnFirst・spawnEvery・spawnMax は膨れ屍を生むまでの秒と、一度に連れる数、gasCd は斬られて瘴気が漏れてから次に漏れるまで、torch は松明の一撃の倍率。
 */
export const PLAGUE = {
  hp: 1.35, speed: 0.6, grab: 44, grabWind: 0.75, grabMul: 0.7, pull: 16, slamNear: 46, slamFar: 120, slamWind: 1.0, slamR: 34, slamMul: 1.2, land: 1.5, slamCd: 3.5,
  infect: 0.25, spawnFirst: 6, spawnEvery: 9, spawnMax: 3, gasCd: 2.5, torch: 1.5,
};

/**
 * 火を放った騎手（主の系統。設計書 §51）。hp・trot は体力と、起きる前に通りを巡る速さの倍率、hear は蹄の音が届き騎手が町を巡りはじめる間、
 * hoof は蹄の音の間、see は通りの先に獲物を見つける間（見通せる時）、close はそれより近ければ見通せなくても気づく間、
 * rear は嘶いて前足を上げる突進の予兆、dash・dashSpeed は駆け抜ける長さ（秒）と速さ、over は獲物を越えてから駆け抜ける距離、
 * hit は突進が当たる間、dmgMul は突進の一撃の倍率、knock は盾で受けた者が弾き飛ばされる距離、push は受けなかった者が押される距離、
 * rest は駆け抜けた後に馬首を返すまで（打ち込める隙）、wall は建物や柵に突っ込んでよろめく秒、near は踏みつけに切り替える近さ、
 * stomp・stompR・stompMul は前足で踏みつける予兆・届く間・倍率、
 * flameEvery は火を落とす間（走った距離）、flameR・flameLife は跡の火の届く半径と燃える秒、burn・burnEvery は跡の火が焼く傷と間。
 */
export const RIDER = {
  hp: 1.25, trot: 1.6, hear: 380, hoof: 0.42, see: 220, close: 70,
  rear: 0.85, dash: 1.6, dashSpeed: 200, over: 70, hit: 18, dmgMul: 1.4, knock: 56, push: 14,
  rest: 1.5, wall: 1.8, near: 40, stomp: 0.6, stompR: 30, stompMul: 0.9,
  flameEvery: 12, flameR: 10, flameLife: 8, burn: 4, burnEvery: 0.5,
};

/**
 * 守りを率いた者（主の系統。設計書 §51）。see は列が遠くから見える間（ここまで来ると長と列が現れる）、wake は列か長にここまで寄ると起きる間、
 * front は長から列までの間、gap は列の骸骨兵どうしの間、keep は長が獲物から取る間（列の後ろに立つ）、close はこれより寄られると長が自ら斬る間、
 * shout は号令の角笛を吹く予兆、hold・advance・surround は号令の長さ、ring は囲む輪の半径、far はこれより獲物が列から遠いと押し出す（近いと囲む）、
 * min・max は列の数（場所の穢れの濃さで増える）、hp は長の体力の倍率、turn は扉を掲げた重い体が向き直る速さ（ラジアン毎秒）、
 * guard は前に掲げた扉で受けられる構え、door は扉で受けられる正面の幅（向きからの角度）。
 */
export const WARDEN = {
  see: 260, wake: 130, front: 34, gap: 15, keep: 78, close: 30, shout: 0.8, hold: 2.6, advance: 2.4, surround: 3.2, ring: 15, far: 70,
  min: 4, max: 7, hp: 0.9, turn: 1.4, guard: 160, door: 1.1,
};

/**
 * 鳴り続ける鐘（主の系統。設計書 §51）。hp・speed は体力と歩む速さの倍率、hear は起きる前に台の鐘がひとりでに鳴るのが聞こえる間、
 * every はその鳴る間（秒）、wake は台にここまで寄ると綱を握った骸が鐘を背負って起き上がる間、toll は鳴らす前に背を反らす予兆、
 * tollCd は鳴らす間、R は音の輪の半径、cow は輪の中ですくむ秒、wraiths・wraithMax は一度に呼び寄せる死霊の数と連れる数、
 * stun は予兆の間に打たれて止められた時によろめく秒、near・bash・bashR・bashMul は寄った者を鐘で横に打つ間・予兆・届く間・倍率。
 */
/** 鳴らした音の波が広がりきって消えるまでの秒（描く）。 */
export const TOLLER_RUNG = 0.7;
export const TOLLER = {
  hp: 1.3, speed: 0.55, hear: 420, every: 7, wake: 110, toll: 1.1, tollCd: 6, R: 95, cow: 1.3, wraiths: 2, wraithMax: 4,
  stun: 1.4, near: 30, bash: 0.7, bashR: 34, bashMul: 1.1,
};

/**
 * あふれた骨（墓所の主。設計書 §51）。hear は起きる前に骨の山が崩れ動く音が聞こえる間、every はその間（秒）、wake は山にここまで寄ると起きる間、
 * stand は骨が寄り集まって立ち上がる秒、hp・speed は体力と歩む速さの倍率。shed は火のない一撃の傷のうち骨として剥がれる割合、
 * back は剥がれた骨が転がり戻りはじめるまでの秒、roll は転がり戻る秒（戻ると傷が癒える）。
 * near・slam・slamR・slamArc・slamMul・slamCd は骨の腕を叩きつける間・予兆・届く間・扇の広さ・倍率・次までの秒。
 * spill・spillR・spillMul・spillCd・spillFirst は骨を撒き散らす予兆・届く間・倍率・次までの秒・起きてから初めて撒けるまでの秒、
 * rise は撒かれた骨が骸骨兵に立つまでの秒、min・max は一度に立つ数（場所の穢れの濃さで増える）、cap は連れる数。
 */
export const OSSUARY = {
  hear: 240, every: 3.5, wake: 90, stand: 1.6, hp: 1.5, speed: 0.6,
  shed: 0.5, back: 8, roll: 1.2,
  near: 34, slam: 0.85, slamR: 40, slamArc: 0.9, slamMul: 1.3, slamCd: 1.8,
  spill: 1.2, spillR: 80, spillMul: 0.7, spillCd: 8, spillFirst: 4, rise: 3, min: 1, max: 4, cap: 8,
};

/**
 * 首切り役人（処刑場の丘の主。設計書 §51）。wake は首切り台から起きる遠さ、stand は跪いた姿から立ち上がる秒、hp・speed は体力と歩む速さの倍率。
 * see・seeArc は刑場の杭の晒し首が見る遠さと、顔の向きから見える扇の広さ（半分）（首のどれかに見られている者へは turnSeen、いなければ turnBlind（ラジアン毎秒）で向き直る）。
 * 首は刑場の内を向くので、どの首も広場の真ん中は見ているが、杭の手前の脇は、その杭の首にしか見えない（下ろすとそこが見えない所になる）。
 * front・frontArc は正面からの一撃を大斧の刃と柄で受けて通す割合と、正面の扇の広さ（半分）。open は振り終えた隙の秒。
 * near は技を出す間合い、sweep・sweepR・sweepArc・sweepMul は首の高さを横に薙ぐ振りかぶり・届く間・扇の広さ・倍率、
 * chop・chopR・chopArc・chopMul は振り下ろす振りかぶり・届く間・扇・倍率、chopLand は振り下ろした大斧が地に食い込む所までの遠さ、follow は盾を弾いた後の振り下ろしの振りかぶりの縮み、
 * cd は次の技までの秒。haste は場所の穢れが濃いほど振りかぶりが縮む割合（濃さ 40 から 100 で 0 から haste）。
 */
export const HEADSMAN = {
  wake: 70, stand: 1.4, hp: 1.6, speed: 0.75,
  see: 100, seeArc: 1.4, turnSeen: 9, turnBlind: 1.1,
  front: 0.12, frontArc: 1.0, open: 0.8,
  near: 44, sweep: 0.95, sweepR: 52, sweepArc: 1.6, sweepMul: 1.3, chop: 0.75, chopR: 42, chopArc: 0.55, chopMul: 1.7, chopLand: 18, follow: 0.55, cd: 1.3,
  haste: 0.3,
};

export const BEAST = { hopWarn: 0.5, hop: 0.45, hopLen: 30, crouch: 0.5, leap: 0.3, leapSpeed: 170, lunge: 46, bite: 14, back: 0.9, retreat: 0.5, regen: 4, healed: 0.9, dark: 0.12, far: 120, hunt: 260, crowd: 50 };

/** 死者の荷車（設計書 §28）。stop は柵からこれだけ手前で止まる、load は積んだ亡骸の数、drop は一体を降ろす秒、rise は降ろされた亡骸が
 * うごめいてから起き上がるまでの秒、reach は荷車の中心から引き手までの間、torch は松明を持った主人公の一撃の倍率、push は空の荷車が柵を押す一秒あたりの傷。 */
export const CART = { stop: 60, load: 4, drop: 4, rise: 2, reach: 24, torch: 2, push: 4, chance: 0.04, from: 6 };

/** 弔い鐘（設計書 §28）。chance はその夜に出る確率、from は集落が何日目から、near・far は柵から外へ置く間、every は鳴る間、
 * warn は鳴る前に揺れはじめる秒、call は一度に呼び寄せる数、max は一晩に呼べる数、guards は番の屍者の数（呼ばれた屍者は EMERGE_SECONDS かけて這い出す）。 */
/** 土の下から這い出しきるまでの秒（片手が出てから、前かがみに立つまで）。 */
export const EMERGE_SECONDS = 2.4;

/**
 * 地面から這い出させる。土の下から這い出せる者（這い出す姿のある者）は EMERGE_SECONDS かけて這い出し、
 * それ以外の者は secs の間、伏せた姿から起き上がる。どちらもその間は動かない。
 * 向かう集落があればそちら、なければ（野の死者）いちばん近い生きた集落の方を向いて出る。一体ごとに少しずつ向きがずれ、群れが一斉に同じ向きで出ない。
 */
export function riseFromGround(g: Game, u: Undead, secs: number): void {
  const st = g.settlement(u.sid ?? -1) ?? nearestLiving(g, u);
  if (st) u.heading = Math.atan2(st.y - u.y, st.x - u.x) + riseTurn(u);
  u.rising = true;
  if (!EMERGE_KINDS.has(u.kind)) {
    u.parryGuard = u.guard; // 立ち上がった時に構えを半分に崩さない（よろめきの後と同じく、前の構えに戻す）
    u.staggerT = secs;
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 2, life: 0.8 });
    return;
  }
  // 土の下から出る者は、土くれだけで見せる（土埃は地面に平らな丸く広がるパーティクルで、足もとに置いた円盤に見える）。
  u.staggerT = u.emerge = EMERGE_SECONDS;
  u.emergeT = 0;
  soilSpray(g, u, 0);
}

/** 這い出した割合（0 で土の下、1 で這い出しきった。這い出していない者は 1）。 */
export function emergeProgress(u: Undead): number {
  return u.emerge ? Math.min(1, Math.max(0, (u.emergeT ?? 0) / u.emerge)) : 1;
}

/** 這い出す時の向きのずれ（±RISE_TURN）。一体ごとに決まり、世界の乱数列は変えない。 */
const RISE_TURN = Math.PI / 6;
function riseTurn(u: Undead): number {
  const h = Math.sin(u.id * 12.9898 + 4.1414) * 43758.5453;
  return (h - Math.floor(h) - 0.5) * 2 * RISE_TURN;
}
function nearestLiving(g: Game, u: Undead): Settlement | undefined {
  let best: Settlement | undefined, bd = Infinity;
  for (const s of g.settlements) {
    if (s.fallen) continue;
    const d = Math.hypot(s.x - u.x, s.y - u.y);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/** 這い出す途中で土くれが跳ねる頃（這い出した割合）。手が土をつかむ・頭と肩・腰・脚が土を割る時（姿 0〜3 の終わり）。 */
const SPRAY_AT = EMERGE_ENDS.slice(0, 4);

/**
 * 這い出す者のまわりで土が割れ、土くれが跳ねる（埋葬で土を盛る時・墓所の土が蠢く兆しと同じパーティクル。土埃は添えない）。
 * 跳ねる向きと数は、屍ごと・回ごとにずらす（毎回同じ向きに等しく散ると、飾りの模様に見える）。
 */
function soilSpray(g: Game, u: Undead, k: number): void {
  const n = 2 + ((u.id + k) % 2);
  for (let i = 0; i < n; i++) {
    const a = u.id * 1.7 + k * 2.3 + i * 2.6;
    const r = 2 + ((u.id * 7 + i * 3 + k) % 4);
    g.addFx({ kind: 'chips', x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r * 0.6, z: 1, life: 0.6, color: 'soil', angle: a });
  }
}

export const BELL = { chance: 0.1, from: 7, near: 250, far: 350, every: 20, warn: 2, call: 2, max: 12, guards: 3, guardR: 80 };

/** 背骨の長虫（設計書 §28）。segs は節の数（頭を含む）、gap は節の間、segHp は一節の体力、minSplit はこれより短いと分かれない、
 * end は頭と尾からこれだけ離れた節でだけ分かれる、head は頭とみなす節の数、headMul は頭に当てた一撃の倍率。 */
export const WORM = { segs: 10, gap: 4, segHp: 8, minSplit: 6, end: 3, head: 2, headMul: 2, chance: 0.1, from: 5, max: 2 };

/** 穢れの樹（設計書 §28）。share は樹のある場所の割合、r は根の届く半径、warn は根が突き出る前の予兆、every は根の間、
 * hold は根に当たった主人公が足を取られる秒、spike は根が当たる幅、torch は松明の一撃の倍率、burn・burnDmg は幹に移った火の秒と傷、bones はこぼれる骨の数。 */
export const TREE = { share: 0.5, r: 60, warn: 0.8, every: 2, hold: 1, spike: 10, torch: 2, burn: 5, burnDmg: 20, bones: 3 };
/** 穢れの樹の、物の裏の輪郭（設計書 §28）：最後の予兆からこの秒だけ出し続け（予兆どうしの間は warn＋every 秒なので、攻めている間は途切れない）、fade 秒で現れて消える。 */
export const TREE_SEEN = { hold: TREE.warn + TREE.every + 2, fade: 0.4 };

/** 墓虫（設計書 §28）。chance は墓所の群れの屍者の枠が群れになる確率、from は何日目から、max は一つの襲撃の群れの数、
 * min・most は一つの群れの数、graves・night は集落の墓地から湧く墓の数と確率、after は夕暮れから湧くまでの秒、
 * gnaw は一匹が一秒に建物へ与える傷、bite は人に噛みつく間合い。 */
export const BEETLE = { chance: 0.1, from: 4, max: 2, min: 6, most: 10, graves: 6, night: 1 / 3, after: 20, gnaw: 1, bite: 14 };

/** 空の鎧（設計書 §28）。through は構えが残る間に通る傷の割合、down は膝をつく秒、brokenMul は膝をついた間の傷の倍率、iron は残る鉄くず。 */
export const ARMOR = { chance: 0.08, from: 6, max: 1, through: 0.1, down: 3, brokenMul: 2, iron: 2 };

/** 屍喰い鴉（設計書 §28）。wait は亡骸が野ざらしになってから群れが降りてくるまでの秒、flocks は一つの集落のまわりの群れの数の上限、
 * r は亡骸のまわりの、人を襲う半径、warn は急降下の前に舞い上がる予兆、dive は急降下の速さ、hit は一撃、cd は次の急降下までの秒、
 * scatter は斬られた時に群れが散って舞う秒、rot は亡骸が傷むまでにかかる、ついばむ鴉一羽あたりの秒、leave は飛び去るのにかかる秒、
 * near はこれより主人公に近い亡骸（か住民一人ずつ動かしている集落の亡骸）にだけ降りてくる。 */
export const CROW = { wait: 30, flocks: 3, min: 3, max: 5, r: 70, warn: 0.35, dive: 120, hit: 4, cd: [2.5, 5] as const, scatter: 3, high: 44, rot: 40, leave: 4, near: 1100 };

/** 旗持ちの骸骨の旗（設計書 §28）：まわりのアンデッドが勢いづく。 */
export const RALLY = { r: 90, speed: 1.2, dmg: 1.25, shaken: 1.5, keepBack: 40, flee: 70 };

/** 屍犬の群れ（設計書 §28）。ring は回り込む半径、lunge は飛びかかる間合い、light はこれより明るい所に入らない。 */
export const PACK = { ring: 46, lunge: 40, crouch: 0.3, leap: 0.25, leapSpeed: 150, bite: 10, light: 0.3, torchKeep: 64, flankMax: 3, fleeTime: 6 };

/** 屍馬の突進（設計書 §28）。dmgMul は屍者（12）の倍、wallDmg は突っ込んだ柵や建物への傷。 */
export const CHARGE = { min: 60, max: 140, rear: 0.7, speed: 4, time: 1.5, dmgMul: 2, hit: 12, knock: 28, down: 2.5, rest: 1.5, cd: 3, wallDmg: 60, blockMul: 2.5 };

/** 吊られ屍（設計書 §28）：真下に来たら予兆の後に落ち、落ちた所の者に重い一撃。外れると起き上がれない。 */
export const HANG = { r: 30, warn: 0.6, hit: 12, dmgMul: 2, missDown: 2 };

/** 膨れ屍の瘴気（設計書 §28）。 */
export const GAS = { r: 40, life: 8, infect: 0.4 };

/** 枝絡み（一体で待ち伏せる屍者）の、一晩の強さの目安での負荷。 */
const THORN_COST = 1;
/** 変わり種の名前（設計書 §19）。 */
export const VARIANT_NAMES: Record<UndeadVariant, string> = { drowned: '溺れ屍', ashen: '灰被り', frost: '凍え屍', thorn: '枝絡み' };

/** 土地と季節から、屍者の変わり種を選ぶ（なければ undefined）。 */
export function variantFor(g: Game, biome: number | undefined, x: number, y: number): UndeadVariant | undefined {
  const winter = seasonOf(g.cal, g.clock.day) === 3;
  const b = biome ?? g.world.biomeAt(x, y);
  const r = g.rng.next();
  if (b === B_SWAMP) return r < 0.4 ? 'drowned' : undefined;
  if (b === B_ASH) return r < 0.4 ? 'ashen' : undefined;
  if (b === B_HIGH) return r < (winter ? 0.5 : 0.3) ? 'frost' : undefined;
  if (b === B_FOREST) return r < 0.35 ? 'thorn' : winter && r < 0.5 ? 'frost' : undefined;
  return winter && r < 0.25 ? 'frost' : undefined;
}

/** 変わり種の強さを当てはめる。 */
export function applyVariant(g: Game, u: Undead, v: UndeadVariant | undefined): void {
  if (!v || u.kind !== 'zombie') return;
  u.variant = v;
  if (v === 'frost') { u.maxHp = u.hp = Math.round(u.maxHp * 1.4); u.spd = (u.spd ?? 1) * 0.7; }
  if (v === 'drowned') { u.maxHp = u.hp = Math.round(u.maxHp * 1.1); }
  if (v === 'thorn') { u.lurk = true; u.spd = (u.spd ?? 1) * 1.15; }
  void g;
}

/** アンデッドが通れるか。 */
function passable(g: Game, u: Undead, x: number, y: number): boolean {
  if (x < 8 || y < 8 || x > WORLD_W - 8 || y > WORLD_H - 8) return false;
  if (u.kind === 'wraith' || u.kind === 'crow') return true;
  return g.world.nav[g.world.cellOf(x, y)] === N_FREE;
}

function inWorld(x: number, y: number): boolean {
  return x >= 8 && y >= 8 && x <= WORLD_W - 8 && y <= WORLD_H - 8;
}

/** 足元が塞がった屍者が踏み出せるか：世界の内で、柵・石壁・門でなければ、塞がったマスへも踏み出せる。 */
function trappedStep(g: Game, x: number, y: number): boolean {
  if (!inWorld(x, y)) return false;
  const v = g.world.nav[g.world.cellOf(x, y)];
  return v !== N_WALL && v !== N_GATE;
}

/** 柵の上から降ろす決まりに入らない者：宙を行く者と、自分では歩かない主たち。 */
const WALL_SKIP: Partial<Record<UndeadKind, true>> = { crow: true, wraith: true, tree: true, bell: true, cart: true };

/** 柵の上から降ろす先を探す広さ（マス）。柵・石壁の厚みより広く。 */
const OFF_WALL_REACH = 5;

/** 歩く屍者が柵・石壁・閉じた門のマスの上に立っているか。 */
function footOnWall(g: Game, u: Undead): boolean {
  const v = g.world.nav[g.world.cellOf(u.x, u.y)];
  return v === N_WALL || v === N_GATE;
}

/** (x, y) の柵・石壁を建てた集落の真ん中（垣はめぐらせた家。持ち主の分からない壁なら、いちばん近い集落）。外は、ここから遠い側。 */
function wallHome(g: Game, x: number, y: number): { x: number; y: number } | undefined {
  const b = g.building(g.world.navOwner[g.world.cellOf(x, y)]);
  // 家ごとの垣の内は、村の真ん中の側ではなく、めぐらせた家の側（§55）。
  if (b?.type === 'hedge') { const h = g.building(b.house ?? null); if (h) return h; }
  return g.settlement(b?.sid) ?? nearestSettlement(g, x, y, (o) => !o.fallen);
}

/**
 * 柵・石壁・閉じた門・垣の上に立つ屍者を降ろすマス：壁を建てた集落の真ん中（垣はめぐらせた家）から、立っているマスより遠い空いたマスのうち、
 * いちばん近い物（なければ -1）。歩かせて降ろすと、階段状に並ぶ柵のマスの角から内へ渡ってしまうので、マスで外を選んで置き直す。
 */
function offWallCell(g: Game, u: Undead): number {
  const w = g.world, s = wallHome(g, u.x, u.y);
  if (!s) return -1;
  const k0 = w.cellOf(u.x, u.y), c0 = cellCenter(k0), d0 = Math.hypot(c0.x - s.x, c0.y - s.y);
  const gx0 = k0 % GRID_W, gy0 = (k0 / GRID_W) | 0;
  let best = -1, bd = Infinity;
  for (let dy = -OFF_WALL_REACH; dy <= OFF_WALL_REACH; dy++)
    for (let dx = -OFF_WALL_REACH; dx <= OFF_WALL_REACH; dx++) {
      const gx = gx0 + dx, gy = gy0 + dy;
      if (gx < 1 || gy < 1 || gx >= GRID_W - 1 || gy >= GRID_H - 1) continue;
      const k = gx + gy * GRID_W;
      if (w.nav[k] !== N_FREE) continue;
      const c = cellCenter(k);
      // 真ん中から遠いだけでは足りない（まっすぐな柵に沿って横へ離れると、内のマスも遠くなる）。真ん中との間に壁があるマスだけ。
      if (Math.hypot(c.x - s.x, c.y - s.y) <= d0 || !wallBetween(w, s.x, s.y, c.x, c.y)) continue;
      const d = (c.x - u.x) ** 2 + (c.y - u.y) ** 2;
      if (d < bd) { bd = d; best = k; }
    }
  return best;
}

/** 柵の上に立つ屍者の一歩 (x, y) が、壁を建てた集落の内へ寄るか（立っているマスより真ん中に近いマスへ）。 */
function inwardFromWall(g: Game, u: Undead, x: number, y: number): boolean {
  const w = g.world, k = w.cellOf(x, y), k0 = w.cellOf(u.x, u.y);
  if (k === k0) return false;
  const s = wallHome(g, u.x, u.y);
  if (!s) return false;
  const c = cellCenter(k), c0 = cellCenter(k0);
  return Math.hypot(c.x - s.x, c.y - s.y) < Math.hypot(c0.x - s.x, c0.y - s.y);
}

/** 屍者が (x, y) へ踏み出せるか。柵の上からは、内へ寄るマスへは踏み出さない（直した柵をすり抜けて入らないように）。 */
function stepOk(g: Game, u: Undead, x: number, y: number, wallFoot: boolean, trapped: boolean): boolean {
  if (wallFoot && inwardFromWall(g, u, x, y)) return false;
  return trapped ? trappedStep(g, x, y) : passable(g, u, x, y);
}

function moveUndead(g: Game, u: Undead, dx: number, dy: number): boolean {
  let moved = false;
  // 飛ぶ者のほかは、描画の水際を越えて水へ踏み込まない（world.canWade）。
  const fly = u.kind === 'wraith' || u.kind === 'crow', w = g.world;
  const at = fly ? -1 : w.cellOf(u.x, u.y);
  const foot = fly ? N_FREE : w.nav[at];
  // 水際では足の浸かる深さに応じて遅くなる。
  if (!fly && !w.water.dry[at]) {
    const sp = w.wadeSpeed(u.x, u.y);
    dx *= sp; dy *= sp;
  } else if (!fly && foot === N_FREE && inWorld(u.x, u.y) && inWorld(u.x + dx, u.y + dy)) {
    // 乾いた空き地だけを通る一歩は、足の遅れも水際の判定もない。横、縦の順に通る両方のマスを見る。
    const mid = w.cellOf(u.x + dx, u.y), end = w.cellOf(u.x + dx, u.y + dy);
    if (w.nav[mid] === N_FREE && w.nav[end] === N_FREE && w.water.dry[mid] && w.water.dry[end]) {
      if (dx !== 0) u.x += dx;
      if (dy !== 0) u.y += dy;
      return dx !== 0 || dy !== 0;
    }
  }
  // 足元が塞がった（水が上がった・物が建った）時は、どの向きへの一歩も断られて閉じ込められるので、いちばん近い立てるマスへ向きを変え、
  // 出るまでは塞がったマスも歩ける。行き先へ向かったままだと、増水した川をそのまま渡り切ってしまう。
  // 柵・石壁と門だけは越えない（屍者は柵を破って入る。塞がったマスに立つだけで、柵をすり抜けて内へ入れてしまわないように）。
  const trapped = foot !== N_FREE, wallFoot = foot === N_WALL || foot === N_GATE;
  if (trapped) {
    // 柵・石壁の向こうのマスは選ばない（越えられず、突き当たって止まる）。近くに立てるマスがなければ動かない（行き先へ向かうと、広く塞がった所を渡り切る）。
    const o = outward(w, u.x, u.y, dx, dy);
    if (o) [dx, dy] = o; else dx = dy = 0;
  }
  let wet = false; // 水際で止められた（壁ではなく）
  if (dx !== 0 && stepOk(g, u, u.x + dx, u.y, wallFoot, trapped)) { if (fly || trapped || w.canWade(u.x, u.y, u.x + dx, u.y)) { u.x += dx; moved = true; } else wet = true; }
  if (dy !== 0 && stepOk(g, u, u.x, u.y + dy, wallFoot, trapped)) { if (fly || trapped || w.canWade(u.x, u.y, u.x, u.y + dy)) { u.y += dy; moved = true; } else wet = true; }
  // 水際で止められたら、水際に沿って進む（world.shoreSlide）。
  if (!moved && wet) {
    const s = w.shoreSlide(u.x, u.y, dx, dy);
    if (s && passable(g, u, s.x, s.y)) { u.x = s.x; u.y = s.y; moved = true; }
  }
  return moved;
}

/** 直進して詰まった時だけ短い経路を求める。集落を襲う群れは範囲内ならフローフィールドに任せる。 */
function detour(g: Game, u: Undead, tx: number, ty: number, step: number): { x: number; y: number } | null {
  const st = u.sid >= 0 ? g.settlement(u.sid) : undefined;
  if (st && !st.fallen && Math.abs(u.x - st.x) <= FLOW_HALF && Math.abs(u.y - st.y) <= FLOW_HALF) return null;
  const w = g.world, goal = w.cellOf(tx, ty);
  let route = g.undeadPaths?.get(u);
  if (!route || route.goal !== goal || u.anim >= route.until) {
    if (route) g.undeadPaths?.delete(u);
    if (u.stuckT <= 0 || w.nav[w.cellOf(u.x, u.y)] !== N_FREE || wallBetween(w, u.x, u.y, tx, ty)) return null;
    // 経路がない時も結果を少しの間キャッシュし、毎フレーム探し直さない。
    const path = findPath(w, u.x, u.y, tx, ty, -1, 256) ?? [];
    route = { goal, path, index: 0, until: u.anim + (path.length ? 2 : 0.5) };
    (g.undeadPaths ??= new WeakMap()).set(u, route);
  }
  while (route.index < route.path.length) {
    const k = route.path[route.index];
    if (w.nav[k] !== N_FREE) return null;
    const p = cellCenter(k);
    if (Math.hypot(p.x - u.x, p.y - u.y) > Math.max(0.5, step)) return p;
    route.index++;
  }
  return null;
}

/** 道を塞いでいる壁（なければ null）。 */
export function blockingWall(g: Game, x: number, y: number): Building | null {
  const k = g.world.cellOf(x, y);
  const v = g.world.nav[k];
  if (v !== N_WALL && v !== N_GATE) return null;
  const b = g.building(g.world.navOwner[k]);
  // 開いた門の両脇の門柱に突き当たっても、門はかじらない（戸から入れる）。
  if (b && v === N_WALL && isGate(b.type) && passableNow(g, b)) return null;
  return b ?? null;
}

/** フローフィールドのウィンドウの半径（襲いに来る場所の遠さより少し広く）。 */
const FLOW_HALF = RAID_RANGE + 60;

/**
 * 一から計算するフローフィールドを、ゲームの 1 歩でどこまで進めるか（取り出すマスの数。集落一つのウィンドウを一から計算し切るのに 7〜8 万マスほど）。
 * 一度に計算し切ると 10〜30 ms かかり、夜に建物や住民の出入りがあるたびにフレームが落ちていた。
 */
const FLOW_BUDGET = 8000;

/**
 * 夕暮れの何秒前から、フローフィールドを前もって計算し始めるか。夕暮れには、弔われずにいた死者が柵の内で起き上がり、すぐにフローフィールドを使う。
 * 夕暮れに一から計算し切るとフレームが落ちるので、その前に何歩かに分けて計算しておく（住民を一人ずつ動かす集落が三つで、
 * 近づいている集落の先回りと 1 フレームの量を分け合っていても、30 Hz で 4 倍ほどの余裕がある長さ）。
 */
const PRE_DUSK = 8;

/** 夕暮れの少し前（PRE_DUSK 秒）か。 */
function nearDusk(g: Game): boolean {
  return !g.night && dayLen(g.cal, g.clock.day) - g.clock.t <= PRE_DUSK;
}

/**
 * 詳しさの境目（DETAIL_NEAR）の外の、この幅の内まで主人公が来ていれば、住民を一人ずつ動かし始める前からフローフィールドを計算し始める（夜と、夕暮れの少し前だけ）。
 * 夜に近づいて切り替えると、数字で進めていた襲撃がすぐに屍者になってフローフィールドを使うので、計算結果がないとその場で計算し切ることになり、フレームが落ちていた。
 * 歩いて幅を越える間に出来上がる幅で、DETAIL_FAR より狭い（数字に畳んだ直後に、また計算し始めない）。
 */
const PRE_NEAR = 150;
const APPROACH_R = DETAIL_NEAR + PRE_NEAR;

/** 夜（か夕暮れの少し前）に、まだ数字で進めている集落のそばまで主人公が来ていて、もうすぐ住民を一人ずつ動かし始めるか（時が流れる間は、どの集落も動かさない）。 */
function approaching(g: Game, s: Settlement, focus: { x: number; y: number }, dusk: boolean): boolean {
  return (g.night || dusk) && !g.flowing && !g.detailed.has(s.id) && !s.fallen && !s.holy && dist(focus.x, focus.y, s.x, s.y) < APPROACH_R;
}

/** 襲撃を受けている、住民一人ずつ動かしている集落のフローフィールドを計算し直す（計算結果のあるものは、始めるだけ。stepFlows で進める）。 */
export function computeFlows(g: Game): void {
  const dusk = nearDusk(g);
  const focus = detailFocus(g);
  // 一人ずつ動かしていない集落のフローフィールドは捨てる（もうすぐ動かし始める集落の分は残す。stepFlows）。
  for (const id of [...g.flows.keys()]) {
    if (g.detailed.has(id)) continue;
    const s = g.settlement(id);
    if (!s || !approaching(g, s, focus, dusk)) g.flows.delete(id);
  }
  for (const s of g.settlements) {
    // 聖都には夜襲が来ないので、フローフィールドを持たない。
    if (!g.detailed.has(s.id) || s.holy) continue;
    // 落ちた集落の途中の計算は、ほかの集落の分を使わないように捨てる。昼は屍者のいない集落のフローフィールドを持たない（夕暮れの少し前からは持つ）。
    // 夜明けに焼け崩れていく屍者はフローフィールドを使わないので、数えない（夜明けのフレームに、使わないフローフィールドを計算し直さないように）。
    if (s.fallen || (!g.night && !dusk && !g.undead.some((u) => u.sid === s.id && u.deadT <= 0 && u.burnT <= 0))) { g.flows.delete(s.id); continue; }
    computeFlow(g, s, false);
  }
}

/**
 * 途中のフローフィールドの計算を、決まった量だけ進める（毎歩）。出来上がるまでは前の計算結果を使う。
 * 計算している集落どうしで等しく分ける（前の集落が計算し直し続けて、後の集落がいつまでも出来上がらないことがないように）。
 *
 * もうすぐ一人ずつ動かし始める集落（approaching）のフローフィールドも、ここで始めて、同じ 1 フレームの量を分けて進める。
 * 出来上がっても計算し直しは頼まない（使う屍者がいない。一人ずつ動かし始めた時に、間に変わった物を入れて計算し直す。life.ts の unfold）。
 */
export function stepFlows(g: Game): void {
  const dusk = nearDusk(g);
  // 夕暮れが近いのにフローフィールドのない集落があれば、計算し始めるよう頼む（computeFlows）。
  if (!g.flowDirty && dusk) {
    for (const s of g.settlements) if (g.detailed.has(s.id) && !s.fallen && !s.holy && !g.flows.has(s.id)) { g.flowDirty = true; break; }
  }
  let n = 0, pre = 0;
  const focus = detailFocus(g);
  for (const s of g.settlements) {
    if (g.detailed.has(s.id)) continue;
    const near = approaching(g, s, focus, dusk);
    if (near && !g.flows.has(s.id)) computeFlow(g, s, false);
    else if (!near && g.flows.has(s.id)) g.flows.delete(s.id);
  }
  for (const [id, f] of g.flows) if (f.pending) { if (g.detailed.has(id)) n++; else pre++; }
  if (!n && !pre) return;
  // 1 フレームの量は、計算しているすべてのフローフィールドで分ける（近づいている集落の分を別の量で進めると、1 フレームに倍の量が重なるため）。
  // 両方ある時は半分ずつ。近づいている集落の分は、一人ずつ動かしている集落がいくつあっても半分を受け取り、
  // 主人公が境目までの幅（PRE_NEAR）を歩く間に、4 倍ほどの余裕で出来上がる（切り替えた時に計算し切るコマ落ちを出さない）。
  // 一人ずつ動かしている集落の分は出来上がりが遅れるが、それまでは前の計算結果を使う。
  const half = n && pre ? FLOW_BUDGET / 2 : FLOW_BUDGET;
  const share = Math.ceil(half / Math.max(1, n)), preShare = Math.ceil(half / Math.max(1, pre));
  for (const [id, f] of g.flows) {
    if (!f.pending) continue;
    f.step(g.world, g.detailed.has(id) ? share : preShare);
    // 計算の間に変わった物（削られた柵・建物・住民の出入り）を、次の computeFlows で入れる。
    if (!f.pending && g.detailed.has(id)) g.flowDirty = true;
  }
}

/**
 * 屍者が使う、集落のフローフィールド。まだ計算結果がなく計算の途中なら、ここで計算し切る（計算結果のないまま、柵へまっすぐ向かわないように）。
 * 出来上がった時は stepFlows と同じく、計算の間に変わった物を入れるよう計算し直しを頼む。
 * まだ数字で進めている集落の分（近づいている時に先に計算している分。approaching）は渡さない。
 * そうした集落へ向かう屍者（主人公のそばで起き上がった死者など）は、前と同じく集落へまっすぐ向かう。
 */
function flowOf(g: Game, sid: number): FlowField | undefined {
  if (!g.detailed.has(sid)) return undefined;
  const f = g.flows.get(sid);
  if (f && f.empty && f.pending) {
    f.step(g.world, Infinity);
    g.flowDirty = true;
  }
  return f;
}

/** フローフィールドを最後に計算し始めた時の入力（同じなら一から計算し直さない）。 */
interface FlowInput {
  navVersion: number;
  /** 門の開け閉めのバージョン（開いた門は通れる）。 */
  gateVersion: number;
  targets: string;
}
const flowInputs = new WeakMap<FlowField, FlowInput>();

/** 柵・門を越えるコスト（体力が多いほど高い）。 */
function wallCostOf(g: Game, owner: number): number {
  const b = g.building(owner);
  return b ? 4 + b.hp / 12 : 10;
}

/**
 * 集落のフローフィールドを計算し直す。now でなければ、始めるだけ（stepFlows で進める）。
 * まだ計算結果のないフローフィールド（夕暮れの前・読み込んだ直後・近づいて住民を一人ずつ動かし始める時）も、ほかと同じく何歩かに分けて進め、
 * 出来上がる前に屍者が使おうとした時だけ、そこで計算し切る（flowOf。出来上がるまで屍者が柵へまっすぐ向かわないように）。
 * 夕暮れの分はその少し前から（PRE_DUSK）、夜に近づいた集落の分は一人ずつ動かし始める前から（PRE_NEAR）計算し始めるので、たいていは使う時までに出来上がっている。
 */
export function computeFlow(g: Game, s: Settlement, now = true): void {
  let f = g.flows.get(s.id);
  if (!f) g.flows.set(s.id, (f = new FlowField()));
  // 途中の計算は捨てない（夜は住民の出入りや門で入力がしきりに変わり、捨てて始め直すと、いつまでも出来上がらない）。
  // 出来上がった時に stepFlows が flowDirty を立てるので、その間に変わった物は次に入れる。
  if (f.pending) {
    if (!now) return;
    f.step(g.world, Infinity);
  }
  const targets = standingOccupied(g, s).map((b) => ({ x: b.doorX, y: b.doorY }));
  if (!targets.length) targets.push({ x: s.x, y: s.y });
  const wallCost = (owner: number) => wallCostOf(g, owner);
  // 通行のグリッド・目標が前と同じなら、一から計算し直さず、柵・門のコストが下がった所（夜の間に削られた柵）から先だけを直す。
  // コストが上がった時（直した柵）は一から。
  const key = targets.map((t) => `${t.x},${t.y}`).join(';');
  const last = flowInputs.get(f);
  const same = last && last.navVersion === g.world.navVersion && last.gateVersion === g.world.gateVersion && last.targets === key;
  if (!same || !f.lower(g.world, wallCost)) {
    f.begin(g.world, s.x, s.y, FLOW_HALF, targets, wallCost);
    flowInputs.set(f, { navVersion: g.world.navVersion, gateVersion: g.world.gateVersion, targets: key });
  }
  if (now) f.step(g.world, Infinity);
}

// ---- 夜の始まりと終わり ----


/** 集落の近くの、浄化していない場所。 */
export function raidSites(g: Game, s: Settlement) {
  return g.world.sites.filter((o) => sourceUp(g, o) && dist(o.x, o.y, s.x, s.y) < RAID_RANGE && dist(o.x, o.y, s.x, s.y) > RING_R);
}

/** 集落が生き延びた日数（襲撃の強さの元）。 */
export function ageOf(g: Game, s: Settlement): number {
  return g.clock.day - s.foundedDay + 1;
}

/** 生き延びた日数による強さ。 */
export function growth(age: number): number {
  if (age <= 10) return age * 1.1;
  if (age <= 40) return 11 + (age - 10) * 0.25;
  return 18.5 + 4 * (1 - Math.exp(-(age - 40) / 60));
}

/** 夜ごとの揺らぎの倍率。大群（horde）はここに入れず、季節で変わる hordeMul で決める。 */
const SIZE_MUL: Record<Exclude<RaidSize, 'horde'>, number> = { quiet: 0.5, normal: 1, restless: 1.3 };
/** 季節の終わりの大群の倍率（一年の最後の夜はもっと大きい）。最初の一生の最初の大群は、ふつうより少し強い程度に抑える（§33 の 30）。 */
export const HORDE = { season: 1.6, yearEnd: 2.0, first: 1.3, young: 6, afterLoss: 0.6, bell: 0.8 } as const;
/** 夜ごとの揺らぎ（§33 の 14 と「B を作った」）。騒がしい夜の確率は、3% に近くの浄化していない場所一つにつき 1.5% を足し、15% まで。静かな夜は 2 割。 */
const RESTLESS = { base: 0.03, perSite: 0.015, max: 0.15, quiet: 0.2 } as const;

/** 季節の終わりの大群の倍率（その夜が季節の最後の夜の時）。 */
export function hordeMul(g: Game, s: Settlement): number {
  const day = g.clock.day;
  let m: number = seasonOf(g.cal, day) === 3 ? HORDE.yearEnd : HORDE.season;
  // 初めて遊ぶプレイヤーの最初の一回は、最後の山場として越えられる強さに（世界の最初の季節の終わり）。
  if (g.life.gentle && day <= seasonDays(g.cal, 1)) m = HORDE.first;
  // 開いたばかりの集落にも、最初の大群は越えられる強さで来る（まだ柵も守り手も揃っていない）。
  if (ageOf(g, s) <= HORDE.young) m = Math.min(m, HORDE.first);
  // 人を失った直後は、来なくするのではなく弱める（大群で崩れた集落が、次の変わり目で必ず落ちる流れを避ける。§33 の 13）。
  if (s.lossDay != null && day - s.lossDay <= 1) m = Math.max(1, m * HORDE.afterLoss);
  // 鐘の恵みは、群れを和らげる（§17：前は大きな群れの確率を半分にした）。
  if (blessed(g, s, 'bell')) m = Math.max(1, m * HORDE.bell);
  return m;
}

/**
 * 夜襲の強さ全体にかける倍率。数字の夜襲が守り切った夜にも人を失うようにした時（life.ts の resolveRaid）、世界の厳しさが前と
 * 同じになるよう、22 のシード・30 日で落ちた集落と生き残った人の数を見て合わせた。
 */
const RAID_SCALE = 0.65;

/** 住民一人が引き寄せる死者の多さ（夜襲の大きさの倍率。5 人で前の倍率の下限の曲線と同じになる）。 */
const POP_DRAW = 0.185;

/**
 * 今夜の襲撃の強さ（アンデッドの数の目安。屍者 1・骸骨兵と死霊 2）。設計書 §7・§14。
 * 生き延びた日数と近くの浄化していない場所の数で増える。季節の最後の夜は必ず大群が来て（§33 の 13）、
 * ほかの夜は静かな夜・ふつう・騒がしい夜の小さな揺らぎがある（§33 の 14）。
 */
export function rollRaid(g: Game, s: Settlement): { budget: number; size: RaidSize } {
  const near = raidSites(g, s).length;
  if (near === 0) return { budget: 0, size: 'quiet' };
  const age = ageOf(g, s);
  // はじめの 10 日は第2段階と同じ伸び方。その後はゆっくり強くなり、40 日を過ぎると頭打ちに近づく
  // （世界は何世代も続くので、強さが際限なく伸びないように。§26「世界が長く続くように」）。
  const base = (2 + growth(age) + near * 0.5) * RAID_SCALE;
  const pop = g.rOf(s).length;
  // 死者は生きた者に引き寄せられるので、人の少ない集落ほど寄る群れも小さい。数人の村には、聖堂に籠もって夜明けまで持ちこたえられる
  //   ほどしか来ない（大きな村と同じほど来ると、柵のない数人の村はただ落ちる）。5 人からは前と同じ。
  const popF = Math.min(Math.max(0.75, Math.min(1.3, 0.55 + pop * 0.075)), pop * POP_DRAW);
  // 騒がしい夜の確率（§33 の 14）。季節の終わりの大群が主役になるよう、前の「大きな群れ」の半分ほどにする。
  const pRestless = age <= 2 ? 0 : Math.min(RESTLESS.max, RESTLESS.base + RESTLESS.perSite * near);
  const pQuiet = age <= 2 ? 0 : RESTLESS.quiet;
  // 世界の性格・疫病の出どころ・鐘の恵み（設計書 §17）。
  const mods = g.world.mods;
  let mul = mods.raidMul * (originCleansed(g) ? 0.85 : 1);
  let restless = pRestless * mods.largeMul * (blessed(g, s, 'bell') ? 0.5 : 1);
  if (s.biome === B_SWAMP) mul *= 1.08;
  // 鐘の音は死者も寄せる（§26 G）。
  if (s.belledDay === g.clock.day) mul *= 1.1;
  // 季節の最後の夜は、必ず大群が来る（§33 の 13）。揺らぎの乱数は引かない。
  if (seasonEnd(g.cal, g.clock.day)) return { budget: Math.floor(base * popF * hordeMul(g, s) * mul), size: 'horde' };
  // 前の晩に人を失った集落には、騒がしい夜は来ず、襲撃も和らぐ（§15 の 6：緊張と休みの波。失った日はその夜の日付）。
  if (s.lossDay != null && g.clock.day - s.lossDay <= 1) { mul *= 0.6; restless = 0; }
  // 大群の前の晩も、騒がしい夜は来ない（二晩続けて山場にすると、予告の意味が薄れる）。
  if (seasonEnd(g.cal, g.clock.day + 1)) restless = 0;
  restless = Math.min(0.4, restless);
  const r = g.rng.next();
  const size: Exclude<RaidSize, 'horde'> = r < restless ? 'restless' : r < restless + pQuiet ? 'quiet' : 'normal';
  return { budget: Math.floor(base * popF * SIZE_MUL[size] * mul), size };
}

/** 夕方の兆し。「」で始まる物は見張りの台詞（吹き出しで言う。設計書 §41）、ほかは地の文。 */
const OMEN: Record<RaidSize, string[]> = {
  quiet: ['「今夜の風は凪いでいる。静かな夜になりそうだ」', '墓所の方角が、妙に静まり返っている。'],
  normal: [],
  restless: ['「墓所の方がざわついている。今夜は少し多いぞ」', '遠くで鴉が飛び立った。今夜は騒がしくなりそうだ。'],
  // 大群は夕方の知らせを出さない。前の日からの住民の言葉と、当日の午後の世界の様子で伝える（§33 の 29）。
  horde: [],
};

/** 夕方の兆しを言う見張り（主人公のいちばん近く。主人公・倒れ伏した・獣の姿・眠る人狼・匿われている・感染した・追われた人は言わない）。 */
export function omenWatch(g: Game, s: Settlement): Resident | undefined {
  return g.rOf(s).filter((r) => r.job === 'watchman' && r.age >= 15 && r.id !== g.heroRid && r.beast == null && r.slumberT == null && !r.down && !r.hidden && r.infectedDay == null && r.exiled == null).sort((a, b) => dist(a.x, a.y, g.body.x, g.body.y) - dist(b.x, b.y, g.body.x, g.body.y))[0];
}

/** 見張りが夕方の兆しを知らせる。台詞は見張りの頭の上で言い、主人公がそばで聞けない時だけできごとに残す。 */
function omen(g: Game, s: Settlement, text: string, kind: 'info' | 'bad'): void {
  const where = s.id === g.homeSid ? '' : s.name + 'で、';
  if (text.startsWith('遠くで鴉')) crowOmen(g, s);
  if (!text.startsWith('「')) { g.report(s, where + text, kind); return; }
  const w = omenWatch(g, s);
  if (w) { w.sayText = text.slice(1, -1); w.sayT = 6; }
  const heard = w && w.inside == null && !g.body.dead && dist(w.x, w.y, g.body.x, g.body.y) < OMEN_HEAR;
  if (!heard) g.report(s, `${where}見張り${w ? w.name : ''}が言う。${text}`, kind);
}

/** 騒がしい夜の兆し：いちばん近い墓所の方から鴉の群れが飛び立ち、集落の上を渡っていく（設計書 §41）。 */
function crowOmen(g: Game, s: Settlement): void {
  const sites = raidSites(g, s);
  const site = sites.sort((a, b) => dist(a.x, a.y, s.x, s.y) - dist(b.x, b.y, s.x, s.y))[0];
  const a = site ? Math.atan2(site.y - s.y, site.x - s.x) : (s.id * 2.399) % (Math.PI * 2);
  const far = site ? Math.min(dist(site.x, site.y, s.x, s.y), 360) : 300;
  const x = s.x + Math.cos(a) * far, y = s.y + Math.sin(a) * far;
  // 墓所から集落の方へ、集落の上を越えて飛ぶ。
  g.addFx({ kind: 'flock', x, y, z: 20, life: 6, angle: a + Math.PI });
  g.play('crow_caw', x, y, 0.7);
  g.play('wings', x, y, 0.6);
}

/** 見張りの夕方の台詞を、吹き出しで聞ける遠さ（画面に入っているくらい）。 */
const OMEN_HEAR = 320;

export function beginNight(g: Game): void {
  g.killedAtDusk = g.stats.killed;
  g.deathsAtDusk = g.stats.deaths;
  // 明け方に霧の出る夜も、夕方には分かっている（§49）。
  const fog = Wx.foggyNight(g);
  for (const s of g.settlements) {
    // 聖都には夜襲も大群も来ない（厚い市壁と聖域の清め。§34）。
    if (s.fallen || s.holy) { s.raid = null; continue; }
    const { budget, size } = rollRaid(g, s);
    s.raid = { budget, spawned: 0, size, wraithShare: budget > 0 ? wraithsOf(g, s, budget) / budget : 0 };
    // 夕方に見張りが兆しを知らせる（主人公の近くの集落だけ）。
    // 鐘の恵みがあれば見張りがいなくても鐘が知らせ、深い森の集落では見張りが掴みそこねることがある（設計書 §17）。
    const bell = blessed(g, s, 'bell');
    // 霧の夜も、見張りは兆しを掴みにくい（設計書 §19）。
    // 季節の終わりの大群は前もって分かっているので、見えなくても見張りが取り違えることはない（§33 の 13）。
    const blind = size !== 'horde' && (s.biome === B_FOREST || fog) && !bell && s.belledDay !== g.clock.day && g.rng.chance(0.5);
    if (budget > 0 && (g.detailed.has(s.id) || s.id === g.homeSid) && blind && s.id === g.homeSid) {
      if (size !== 'normal') g.addLog(fog ? '霧が濃い。見張りにも、何が来るのか見えない。' : '森が静まり返っている。見張りにも、何が来るのか見えない。', 'info');
    } else if (budget > 0 && bell && (g.detailed.has(s.id) || s.id === g.homeSid) && (size === 'quiet' || size === 'restless')) {
      // 誰も触れない鐘が、ゆっくり揺れて低く鳴る（設計書 §41）。
      ringBell(g, s, size === 'restless' ? 'restless' : 'quiet');
      g.report(s, `${s.id === g.homeSid ? '' : s.name + 'で、'}引き上げた鐘が、ひとりでに低く鳴った。${size === 'restless' ? '今夜は騒がしい。' : '今夜は静かだろう。'}`, size === 'restless' ? 'bad' : 'info');
    } else if (budget > 0 && (g.detailed.has(s.id) || s.id === g.homeSid) && OMEN[size].length && g.rOf(s).some((r) => r.job === 'watchman')) {
      omen(g, s, g.rng.pick(OMEN[size]), size === 'quiet' ? 'info' : 'bad');
    }
  }
  const home = g.home;
  const age = ageOf(g, home);
  if (age === 4) {
    g.addLog('墓所の土が蠢いている。今夜は骸骨兵も来るだろう。', 'bad');
    // 近くの墓所の土が盛り上がり、土くれが跳ねる（設計書 §41）。
    for (const st of raidSites(g, home)) {
      if (dist(st.x, st.y, g.body.x, g.body.y) > 1200) continue;
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + st.id, rr = st.r * 0.25 * (1 + (i % 3));
        g.addFx({ kind: 'chips', x: st.x + Math.cos(a) * rr, y: st.y + Math.sin(a) * rr * 0.7, z: 1, life: 0.9, color: 'soil', angle: a });
        g.addFx({ kind: 'dust', x: st.x + Math.cos(a) * rr, y: st.y + Math.sin(a) * rr * 0.7, z: 1, life: 1.4 });
      }
      g.play('skeleton_rattle', st.x, st.y, 0.6);
    }
  }
  if (age === 6) {
    g.addLog('冷たい風が吹く。死霊が彷徨い出る夜だ。', 'bad');
    // 一陣の冷たい風が吹き抜ける（設計書 §41）：霜の粒と枯れ葉が飛び、煙がなびく（描画の側がこのフラグを見て描く）。
    g.addFx({ kind: 'wind', x: g.body.x, y: g.body.y, z: 10, life: 6, angle: (home.id * 1.7) % (Math.PI * 2) });
  }
  g.flowDirty = true;
}

export function endNight(g: Game): string {
  // 夜明けに崩れる。場所の番人（祭壇の主とその配下を含む）は昼も残る。
  for (const u of g.undead) if (u.deadT <= 0 && u.burnT <= 0 && u.leash == null && u.kind !== 'crow' && u.kind !== 'werewolf' && (!u.wander || Wander.sinksAtDawn(g, u))) u.burnT = 0.01; // 屍喰い鴉は日の光でも崩れない。人狼は人へ戻る（werewolf.ts）
  const killed = g.stats.killed - g.killedAtDusk;
  const deaths = g.stats.deaths - g.deathsAtDusk;
  // 明けた夜が季節の終わりの夜だったか（夜明けには日が変わっている）。集落が落ちていても、夜で決める。
  const horde = seasonEnd(g.cal, g.clock.day - 1);
  // 主人公から遠くの集落は、今夜の襲撃を数字で決める。
  for (const s of g.settlements) {
    const raid = s.raid;
    s.raid = null;
    if (!raid || s.fallen) continue;
    const left = raid.budget - raid.spawned;
    if (left > 0) resolveRaid(g, s, left, raid.size, raid.wraithShare, raid.wraithBack);
    // 一人ずつ戦った大群の夜も、年代記にふつうの言葉で残す（数字で決めた夜襲は resolveRaid が書く。§33 の 29）。
    else if (raid.size === 'horde' && raid.budget > 0) g.addChronicle(`${seasonName(g.cal, g.clock.day - 1)}の終わりの晩、死者の群れが${s.name}に押し寄せた。`, 'bad');
    if (s.fallen) continue;
    s.raidsSurvived++;
    Keepsakes.bellNight(g, s);
    trampleOutsideFarms(g, s, raid.budget);
  }
  let t = horde ? `群れの夜を越えた。${killed}体を討った。` : `昨夜は${killed}体を討った。`;
  if (deaths > 0) t += `${deaths}人が死んだ。`;
  return t;
}

/** 旗持ちの骸骨：骸骨兵の枠から、古戦場の群れでは 15%、ほかでは 5%。一つの群れに二体まで（設計書 §28）。 */
export function promoteBanner(g: Game, raid: { banners?: number }, site: { biome?: number }, kind: UndeadKind): UndeadKind {
  if (kind !== 'skeleton' || (raid.banners ?? 0) >= 2 || !g.rng.chance(site.biome === B_BATTLE ? 0.15 : 0.05)) return kind;
  raid.banners = (raid.banners ?? 0) + 1;
  return 'banner';
}

/** 群れの一体をランダムに選ぶ重み：死霊・骸骨兵（死霊の分を含めた上限まで）・屍者の枠のうちの膨れ屍。 */
function planOdds(g: Game, s: Settlement, site?: { biome?: number }, day = g.clock.day): { w: number; sk: number; bl: number } {
  const age = day - s.foundedDay + 1;
  const mods = g.world.mods;
  // 沼から来る群れには死霊が、古戦場から来る群れには骸骨兵が多い。灯りの恵みがあれば死霊は入りにくい（設計書 §17）。
  let pW = 0.2 * mods.wraithMul * (site?.biome === B_SWAMP ? 1.8 : 1);
  if (blessed(g, s, 'lamp')) pW *= 0.15;
  const pS = 0.25 * mods.skeletonMul * (site?.biome === B_BATTLE ? 2 : 1);
  const w = age >= 6 - mods.earlyWraith ? Math.min(0.6, pW) : 0;
  const sk = age >= 4 - mods.earlySkeleton ? Math.min(0.85, Math.min(0.6, pW) + pS) : w;
  // 膨れ屍：沼から来る群れでは屍者の枠の 2 割、ほかの土地でも 6 日目からまれに（設計書 §28）。
  const bl = site?.biome === B_SWAMP ? 0.2 : age >= 6 ? 0.05 : 0;
  return { w, sk: Math.max(w, sk), bl };
}

export function spawnPlan(g: Game, s: Settlement, site?: { biome?: number }): UndeadKind {
  const o = planOdds(g, s, site);
  const r = g.rng.next();
  if (r < o.w) return 'wraith';
  if (r < o.sk) return 'skeleton';
  if (o.bl > 0 && g.rng.chance(o.bl)) return 'bloated';
  return 'zombie';
}

/**
 * 一晩の強さ power の群れに入る死霊の見込みの数（数字の夜襲で、柵を抜けて籠もった人を襲う死霊の分を数える）。day はその夜の日付
 * （夜明けに決める時は前の日。群れを組むのは日暮れなので）。
 */
export function wraithsOf(g: Game, s: Settlement, power: number, day = g.clock.day): number {
  const sites = raidSites(g, s);
  if (!sites.length || power <= 0) return 0;
  let n = 0;
  for (const st of sites) {
    const o = planOdds(g, s, st, day);
    // 屍者を一回引く時は、二体目を借りて（raid.owed）二体分を使う。
    const cost = o.w * USTATS.wraith.cost + (o.sk - o.w) * USTATS.skeleton.cost + (1 - o.sk) * ((1 - o.bl) * USTATS.zombie.cost * 2 + o.bl * USTATS.bloated.cost);
    n += (power / cost) * o.w;
  }
  return n / sites.length;
}

export function spawn(g: Game, kind: UndeadKind, x: number, y: number, siteId: number): Undead {
  const u = makeUndead(g, kind, x, y, siteId);
  if (DEV) captureSpawn(g, u);
  return u;
}

/** 荷車の引き手と、鐘や荷車から出る屍者は、立つ位置が決まってから出現を知らせる。 */
function captureSpawn(g: Game, u: Undead): void {
  g.onCapture?.({ type: 'spawn', x: u.x, y: u.y, kind: u.kind, actor: u.id });
}

function makeUndead(g: Game, kind: UndeadKind, x: number, y: number, siteId: number): Undead {
  const st = USTATS[kind];
  const u: Undead = {
    id: g.id(), kind, x, y, heading: Math.PI / 2, hp: st.hp, maxHp: st.hp, guard: st.guard, maxGuard: st.guard,
    staggerT: 0, attackT: 0, winding: false, cooldown: 0, targetKind: 'none', targetId: -1,
    anim: g.rng.range(0, 4), moving: false, hurtT: 0, siteId, sid: -1, burnT: 0, deadT: 0, stuckT: 0,
  };
  if (kind === 'worm') u.segs = Array.from({ length: WORM.segs - 1 }, (_, i) => ({ x: x + (i + 1) * WORM.gap, y }));
  g.undead.push(u);
  return u;
}

/**
 * 波の出方（§44）。rate は波の間に一秒あたり湧かせる確率（前は 4 で、少しずつ湧いた）、spread は場所の半径に対する散らばり、
 * near は波の場所を選ぶ時、前の夜に破られた方角に寄せる倍率。
 * flank は波の枠のうち別働隊に回す割合、apart は別働隊の場所が本隊の場所から離れているべき向きの差（集落から見て）。
 */
export const WAVE = { rate: 14, spread: 0.3, near: 2, flank: 0.2, apart: Math.PI / 3 } as const;

/**
 * 波 w が来る場所を一つ選ぶ（§44。§15：大きな場所ほど眠る死者が多く、前の夜に破った方角はまた狙われやすい）。
 * 選んだ場所は raid.waves に記録し、その波の間は変えない。
 */
function waveSite(g: Game, st: Settlement, raid: NonNullable<Settlement['raid']>, w: number, sites: ReturnType<typeof raidSites>): (typeof sites)[number] | null {
  if (w < 0) return null;
  const waves = raid.waves ?? (raid.waves = []);
  const had = sites.find((o) => o.id === waves[w]);
  if (had) return had;
  const br = g.watchBreach.get(st.id);
  const ba = br ? Math.atan2(br.y - st.y, br.x - st.x) : null;
  let sum = 0;
  const ws = sites.map((o) => {
    let v = o.r;
    if (ba != null && Math.abs(angleDiff(Math.atan2(o.y - st.y, o.x - st.x), ba)) < Math.PI / 4) v *= WAVE.near;
    sum += v;
    return v;
  });
  let r = g.rng.next() * sum, pick = sites[sites.length - 1];
  for (let i = 0; i < sites.length; i++) { r -= ws[i]; if (r <= 0) { pick = sites[i]; break; } }
  waves[w] = pick.id;
  return pick;
}

/**
 * 波 w の別働隊が来る場所を一つ選ぶ（§44）。本隊の場所 main と集落から見て向きの離れた、まわりの別の場所から（§15：眠る場所が
 * ほかになければ来ない）。大きな場所ほど選ばれやすい。選んだ場所は raid.flanks に記録する（来ない波は -1）。
 */
function flankSite(g: Game, st: Settlement, raid: NonNullable<Settlement['raid']>, w: number, sites: ReturnType<typeof raidSites>, main: (typeof sites)[number]): (typeof sites)[number] | null {
  const flanks = raid.flanks ?? (raid.flanks = []);
  const ma = Math.atan2(main.y - st.y, main.x - st.x);
  const apart = (o: (typeof sites)[number]): boolean => o.id !== main.id && Math.abs(angleDiff(Math.atan2(o.y - st.y, o.x - st.x), ma)) >= WAVE.apart;
  // 記録した場所を使う。ただし本隊の場所が夜のうちに選び直された（主の骸を火に送って浄化した）時は、本隊と離れているかを見直す。
  //   来ないと決めた波（-1）は、本隊の場所が同じなら来ないまま（選んだ時の本隊の場所は raid.flankOf に記録する）。
  const had = flanks[w];
  if (had != null && had >= 0) { const o = sites.find((x) => x.id === had); if (o && apart(o)) return o; }
  else if (had != null && raid.flankOf?.[w] === main.id) return null;
  const far = sites.filter(apart);
  let pick: (typeof sites)[number] | null = null;
  if (far.length) {
    let r = g.rng.next() * far.reduce((a, o) => a + o.r, 0);
    pick = far[far.length - 1];
    for (const o of far) { r -= o.r; if (r <= 0) { pick = o; break; } }
  }
  flanks[w] = pick ? pick.id : -1;
  (raid.flankOf ??= [])[w] = main.id;
  return pick;
}

/** 打たれて血でなく骨の火花が散る者。 */
const boneOf = (u: Undead): boolean => u.kind === 'skeleton' || u.kind === 'worm' || u.kind === 'armor';

/** 場所 s の中で湧く所。集落に面した側に寄る（§15：一様に散らさない。群れは集落の方から歩き出す）。歩けない所なら場所の真ん中（死霊は歩けない所でもよい）。 */
export function spawnSpot(g: Game, st: Settlement, s: { x: number; y: number; r: number; enclosure?: Enclosure }, anywhere: boolean): { x: number; y: number } {
  // 柵と堀に囲まれた丘は、柵の外で湧く（内で湧くと、群れが門を探して丘の内に溜まる。設計書 §60）。
  const e = s.enclosure, d0 = e ? e.r + DITCH_OUT + 20 : 0, d1 = e ? Math.max(d0 + 20, s.r * 0.8) : s.r * WAVE.spread;
  const a = Math.atan2(st.y - s.y, st.x - s.x) + g.rng.range(-1, 1), d = g.rng.range(d0, d1);
  const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
  if (anywhere || g.world.nav[g.world.cellOf(x, y)] === N_FREE) return { x, y };
  return e ? gateOut(s) : { x: s.x, y: s.y };
}

/** n0 番目から後に湧いた者を、波 wave に入れる（§44）。 */
function tagWave(g: Game, n0: number, wave: number, flank: boolean): void {
  for (let i = n0; i < g.undead.length; i++) { g.undead[i].wave = wave; if (flank) g.undead[i].flank = true; }
}

/** n0 番目から後に湧いた者に、払った一晩の強さ cost を分けて持たせる（数字に畳む時に、払った分だけ返す）。 */
function payFor(g: Game, n0: number, cost: number): void {
  const n = g.undead.length - n0;
  if (n <= 0) return;
  for (let i = n0; i < g.undead.length; i++) g.undead[i].paid = cost / n;
}

function updateSpawning(g: Game, dt: number): void {
  if (!g.night) return;
  const nl = nightLen(g.cal, g.clock.day);
  const sinceDusk = g.clock.t - dayLen(g.cal, g.clock.day);
  // 夜の前半に、3 つの波に分けて出す。
  const waveTimes = [8, nl * 0.28, nl * 0.5];
  const waveShare = [0.4, 0.35, 0.25];
  let allowed = 0;
  waveTimes.forEach((t, i) => { if (sinceDusk >= t) allowed += waveShare[i]; });
  // 墓虫：墓が多いのに墓守のいない集落では、夜に墓地の土から一群れ湧く（設計書 §28）。
  if (sinceDusk >= BEETLE.after) for (const st of g.settlements) {
    const raid = st.raid;
    if (!raid || raid.graveRolled || st.fallen || !g.detailed.has(st.id)) continue;
    raid.graveRolled = true;
    const gp = graveSwarmAt(g, st);
    if (gp) spawnSwarm(g, st, gp, g.rng.int(BEETLE.min, BEETLE.most));
  }
  // 今の波（0〜2）。
  let wave = -1;
  waveTimes.forEach((t, i) => { if (sinceDusk >= t) wave = i; });
  for (const st of g.settlements) {
    const raid = st.raid;
    if (raid) raid.now = wave; // 枠を使い切った後も、今の波は進む（鐘が呼んだ屍者が加わる）
    if (!raid || st.fallen || !g.detailed.has(st.id) || raid.spawned >= raid.budget) continue;
    const target = Math.round(raid.budget * Math.min(1, allowed + 1e-6));
    if (raid.spawned >= target) continue;
    // 波は一つの場所からまとめて出る（§44）：少しずつ湧くと「来た」が分からないので、短い間に続けて出す。
    if (!g.rng.chance(dt * WAVE.rate)) continue;
    const all = raidSites(g, st);
    if (!all.length) continue;
    const ws = waveSite(g, st, raid, wave, all);
    // 別働隊（§44）：本隊は一つの場所から濃く来るが、まわりに別の眠る場所があれば、そこから少しだけ同じ頃に来る。
    const fs = ws ? flankSite(g, st, raid, wave, all, ws) : null;
    const flank = !!fs && g.rng.chance(WAVE.flank);
    const sites = flank ? [fs!] : ws ? [ws] : all;
    const s = g.rng.pick(sites);
    // 屍者を引いた時に借りた一体（下の、屍者の数を倍にする分）は、次に湧く拍子に一体だけで出す（連れ立たせない。§44）。
    if (raid.owed && USTATS.zombie.cost <= raid.budget - raid.spawned) {
      raid.owed--;
      const at = spawnSpot(g, st, s, false);
      let v = variantFor(g, s.biome, at.x, at.y);
      if (v === 'thorn') v = undefined; // 枝絡みは木のそばで待つ者で、ここでは道に湧く一体なので、ふつうの屍者
      const m = spawn(g, 'zombie', at.x, at.y, s.id);
      m.sid = st.id;
      m.wave = wave;
      if (flank) m.flank = true;
      applyVariant(g, m, v);
      if (s.kind === 'graveyard') riseFromGround(g, m, 0);
      raid.spawned += USTATS.zombie.cost;
      m.paid = USTATS.zombie.cost;
      continue;
    }
    // 弔い鐘：墓所から来る群れがある夜の 1 割。夕暮れの最初の波と一緒に、墓所と集落の間にせり上がる。
    if (!raid.bellRolled) {
      const gy = bellRoll(g, raid, all, ageOf(g, st)); // 鐘は波の場所でなく、まわりの墓所から選ぶ（波の場所が廃村でも鐘は来る）
      if (gy && USTATS.bell.cost <= raid.budget - raid.spawned) {
        const n0 = g.undead.length;
        spawnBell(g, st, gy);
        payFor(g, n0, USTATS.bell.cost);
        raid.spawned += USTATS.bell.cost;
        continue;
      }
    }
    if (raid.owed) raid.owed = 0; // 枠に収まらなかった借りは捨てる
    let kind = spawnPlan(g, st, s);
    kind = promoteBanner(g, raid, s, kind);
    kind = promoteWorm(g, raid, s, ageOf(g, st), kind);
    kind = promoteArmor(g, raid, s, ageOf(g, st), kind);
    if (USTATS[kind].cost > raid.budget - raid.spawned) {
      // 枠に収まらず屍者に戻した物は、今夜の数に入れない（一晩に一つまでの物が、出ないまま尽きないように）。
      if (kind === 'banner') raid.banners = (raid.banners ?? 1) - 1;
      if (kind === 'worm') raid.worms = (raid.worms ?? 1) - 1;
      if (kind === 'armor') raid.armors = (raid.armors ?? 1) - 1;
      kind = 'zombie';
    }
    let { x, y } = spawnSpot(g, st, s, kind === 'wraith');
    // 死者の荷車：墓所と廃村から来る群れの、屍者の枠の 4%。屍者二体が引いてくる。
    if (kind === 'zombie' && USTATS.cart.cost <= raid.budget - raid.spawned && cartRoll(g, raid, s, ageOf(g, st))) {
      const n0 = g.undead.length;
      spawnCart(g, st, s);
      tagWave(g, n0, wave, flank); // 荷車と引き手も同じ波（§44。鐘はその場を動かないので波に数えない）
      payFor(g, n0, USTATS.cart.cost);
      raid.spawned += USTATS.cart.cost;
      continue;
    }
    // 吊られ屍：深い森から来る群れの、屍者の枠の 2 割。場所と集落の間の森の木に吊られて待つ（設計書 §28）。
    kind = promoteHorse(g, raid, s, ageOf(g, st), kind);
    if (USTATS[kind].cost > raid.budget - raid.spawned) { if (kind === 'horse') raid.horses = (raid.horses ?? 1) - 1; kind = 'zombie'; } // 屍馬は重いので、残りの枠に収まらなければ屍者のまま
    // 屍犬：三〜四匹の群れで、まとめて出る。
    // 墓虫：墓所から来る群れの、屍者の枠の 1 割が一つの群れになる。
    // 屍者は前の半分と数えるので、残りが屍者一体分しかない時に、それより重い物（墓虫の群れ・犬の群れ・吊られ屍）へ変えない（§44）。
    const room = raid.budget - raid.spawned;
    const swarmN = kind === 'zombie' ? swarmSize(g, raid, s, ageOf(g, st)) : 0;
    if (swarmN > 0 && room < 1) raid.swarms = (raid.swarms ?? 1) - 1; // 枠に収まらず湧かせなかった群れは、今夜の数に入れない
    if (swarmN > 0 && room >= 1) {
      const n0 = g.undead.length;
      spawnSwarm(g, st, s, swarmN);
      tagWave(g, n0, wave, flank);
      payFor(g, n0, 1);
      raid.spawned += 1;
      continue;
    }
    const packN = kind === 'zombie' ? dogPackSize(g, raid, s, ageOf(g, st)) : 0;
    if (packN > 0 && packN * USTATS.dog.cost > room) raid.packs = (raid.packs ?? 1) - 1;
    if (packN > 0 && packN * USTATS.dog.cost <= room) {
      const n0 = g.undead.length;
      spawnPack(g, st, s, packN);
      tagWave(g, n0, wave, flank);
      payFor(g, n0, packN * USTATS.dog.cost);
      raid.spawned += packN * USTATS.dog.cost;
      continue;
    }
    let hangAt = kind === 'zombie' ? hangSpot(g, s, st) : null;
    if (hangAt && USTATS.hanged.cost > room) hangAt = null;
    if (hangAt) { kind = 'hanged'; x = hangAt.x; y = hangAt.y; }
    let v: UndeadVariant | undefined = kind === 'zombie' ? variantFor(g, s.biome, x, y) : undefined;
    // 枝絡み：森の木の間で待ち伏せる（場所と集落の間の木のそば）。
    if (v === 'thorn') {
      const at = THORN_COST <= room ? treeOnRoute(g, s, st) : null;
      if (at) { x = at.x; y = at.y; } else v = undefined;
    }
    const u = spawn(g, kind, x, y, s.id);
    u.sid = st.id;
    u.wave = wave;
    if (flank) u.flank = true;
    if (hangAt) u.hang = true;
    applyVariant(g, u, v);
    // 墓所から来る者は、墓所の土から這い出す（木に吊られた者と、木の間で待つ枝絡みは除く）。
    if (s.kind === 'graveyard' && EMERGE_KINDS.has(kind) && !hangAt && v !== 'thorn') riseFromGround(g, u, 0);
    // 枝絡みは連れ立たず一体で待つので、吊られ屍と同じく前の一体分（§44）。
    const cost = v === 'thorn' ? THORN_COST : USTATS[kind].cost;
    raid.spawned += cost;
    u.paid = cost;
    // 屍者は前の倍の数で来る（§44）：屍者を一体引くたびに、もう一体を借りておく（一体で前の半分と数える）。種類を引く割合を変えずに、
    //   屍者の数だけを倍にする。借りた一体は、その場に並べず、次に湧く拍子に別の所から一体で出す（二体ずつ連れ立って見えないように）。
    if (kind === 'zombie' && v !== 'thorn' && raid.spawned + USTATS.zombie.cost <= target) raid.owed = (raid.owed ?? 0) + 1; // 借りる一体も、その波の分の内で

  }
}

/** 集落が遠ざかって数字に畳まれた：その集落を襲いに行くアンデッドは、数字の襲撃に戻す。 */
export function foldRaid(g: Game, s: Settlement): void {
  if (!s.raid) return;
  let back = 0;
  for (const u of g.undead) {
    if (u.sid !== s.id || u.leash != null || u.deadT > 0 || u.burnT > 0 || u.kind === 'werewolf') continue;
    back += u.paid ?? 0; // 払った分だけ返す（荷車の引き手・墓虫の一匹ずつ・鐘が呼んだ屍者・降ろされた亡骸で返し過ぎない）
    if (u.kind === 'wraith') s.raid.wraithBack = (s.raid.wraithBack ?? 0) + 1;
    s.raid.budget += u.adds ?? 0; // 襲撃の枠の外から加わった者（そばで起き上がった屍者）は、その分だけ襲撃を強める
    u.deadT = 2.5;
  }
  // 墓虫の一匹ずつ（強さの目安の何分の一）を足し合わせた端数で、目安に届かないまま湧き続けないように丸める。
  s.raid.spawned = Math.max(0, Math.round((s.raid.spawned - back) * 1e6) / 1e6);
  g.undead = g.undead.filter((u) => !(u.sid === s.id && u.leash == null && u.deadT >= 2.5));
}

// ---- 空の鎧（設計書 §28） ----

/** 骸骨兵の枠から、古戦場と廃村の群れでは 8% ほどが空の鎧になる。6 日目から。一つの群れに一体まで。 */
export function promoteArmor(g: Game, raid: { armors?: number }, site: { biome?: number; kind?: string }, age: number, kind: UndeadKind): UndeadKind {
  if (kind !== 'skeleton' || age < ARMOR.from || (raid.armors ?? 0) >= ARMOR.max) return kind;
  if (site.biome !== B_BATTLE && site.kind !== 'ruin') return kind;
  if (!g.rng.chance(ARMOR.chance)) return kind;
  raid.armors = (raid.armors ?? 0) + 1;
  return 'armor';
}

/** 空の鎧を斬る：構えが残る間は傷が 1 割しか通らず構えが削れる（前からでも横からでも）。構えが尽きると膝をつき、その間は倍で通る。 */
export function strikeArmor(g: Game, u: Undead, dmg: number, guardMul = 1): void {
  if (u.deadT > 0) return;
  if (u.staggerT > 0 && u.guard <= 0) {
    // 膝をついた間：留め具が外れて、傷がそのまま（倍で）通る（弾かれてよろめいただけの間は、構えのまま受ける。§44）。
    g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 8, life: 0.3 });
    damageUndead(g, u, dmg * ARMOR.brokenMul, 0, 0);
    return;
  }
  u.guard = Math.max(0, u.guard - dmg * guardMul);
  g.play('block', u.x, u.y, 0.7);
  g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 14, life: 0.25 });
  damageUndead(g, u, dmg * ARMOR.through, 0, 0);
  if (u.deadT <= 0 && u.guard <= 0) {
    // 構えが尽きた：膝から崩れて動けない（割れる音と火花で見せる）。
    u.staggerT = ARMOR.down;
    u.winding = false;
    g.play('guard_break', u.x, u.y);
    for (let i = 0; i < 3; i++) g.addFx({ kind: 'spark', x: u.x + g.rng.range(-6, 6), y: u.y + g.rng.range(-3, 3), z: g.rng.range(6, 16), life: 0.4 });
  }
}

// ---- 墓虫（設計書 §28） ----

/** 墓所から来る群れの屍者の枠が、墓虫の群れになるなら、その数（4 日目から。一つの襲撃に二つまで）。ならなければ 0。 */
export function swarmSize(g: Game, raid: { swarms?: number }, site: { kind?: string }, age: number): number {
  if (age < BEETLE.from || (raid.swarms ?? 0) >= BEETLE.max || site.kind !== 'graveyard' || !g.rng.chance(BEETLE.chance)) return 0;
  raid.swarms = (raid.swarms ?? 0) + 1;
  return g.rng.int(BEETLE.min, BEETLE.most);
}

/** 集落の墓地の土から墓虫が湧くなら、その墓地（墓が 6 つ以上・墓守がいない・三晩に一度ほど）。湧かなければ null。 */
export function graveSwarmAt(g: Game, s: Settlement): Building | null {
  const plots = Funeral.graveplots(g, s);
  const graves = plots.reduce((n, b) => n + (b.graves?.length ?? 0), 0);
  if (graves < BEETLE.graves) return null;
  if (g.rOf(s).some((r) => r.alive && r.job === 'gravekeeper' && r.age >= 15)) return null; // 墓守が墓地を整えている
  if (!g.rng.chance(BEETLE.night)) return null;
  return plots.slice().sort((a, b) => (b.graves?.length ?? 0) - (a.graves?.length ?? 0))[0];
}

/** 墓虫の群れを、場所のそばの土から出す。 */
export function spawnSwarm(g: Game, st: { id: number }, at: { x: number; y: number; id?: number }, n: number): Undead[] {
  const out: Undead[] = [];
  for (let i = 0; i < n; i++) {
    let x = at.x + g.rng.range(-14, 14), y = at.y + g.rng.range(-10, 10);
    if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) { x = at.x; y = at.y; }
    const u = spawn(g, 'beetle', x, y, (at as { id?: number }).id ?? -1);
    u.sid = st.id;
    out.push(u);
  }
  g.addFx({ kind: 'dust', x: at.x, y: at.y, z: 2, life: 1 });
  return out;
}

/** 墓虫が噛みつく相手（すぐそばの者）。 */
function beetlePrey(g: Game, u: Undead): { x: number; y: number; hit: () => void } | null {
  const k = g.body;
  if (preyBody(g, GROUND) && dist(u.x, u.y, k.x, k.y) < BEETLE.bite && reaches(g, u, k.x, k.y)) return { x: k.x, y: k.y, hit: () => hurtBody(g, USTATS.beetle.dmg, u.x, u.y, 1, 'beetle', true) };
  for (const n of g.npcs) if (preyNpc(GROUND, n) && dist(u.x, u.y, n.x, n.y) < BEETLE.bite && reaches(g, u, n.x, n.y)) return { x: n.x, y: n.y, hit: () => hurtNpc(g, n, USTATS.beetle.dmg, 'beetle', u) };
  for (const r of g.residents) {
    if (Math.abs(r.x - u.x) > BEETLE.bite || !preyResident(g, GROUND, r)) continue;
    if (dist(u.x, u.y, r.x, r.y) < BEETLE.bite && reaches(g, u, r.x, r.y)) return { x: r.x, y: r.y, hit: () => hurtResident(g, r, USTATS.beetle.dmg, 'beetle', false, u) }; // 噛んでも感染しない
  }
  return null;
}

/** 墓虫が狙う建物：一番近い、立っている建物（柵と門も）。 */
function beetleTarget(g: Game, u: Undead): Building | null {
  let best: Building | null = null, bd = 400;
  const st = g.settlement(u.sid);
  for (const b of st ? g.bOf(st) : g.buildings) {
    if (!isStanding(b) || BUILD_DEFS[b.type].walkable || b.maxHp >= 9000) continue;
    const d = buildingDist(u.x, u.y, b);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function beetleBehaviour(g: Game, u: Undead, dt: number): void {
  u.anim += dt;
  // 噛みつき：すぐそばの者に（盾では受けられない）。
  const p = u.cooldown <= 0 ? beetlePrey(g, u) : null;
  if (p) {
    u.cooldown = USTATS.beetle.cd;
    u.attackT = 0.25; // 顎を開いた姿
    faceTo(u, p.x - u.x, p.y - u.y);
    p.hit();
    return;
  }
  if (u.attackT > 0) u.attackT = Math.max(0, u.attackT - dt);
  // 建物に取りついて土台をかじる。
  let b = u.targetKind === 'building' ? g.building(u.targetId) : undefined;
  if (!b || !isStanding(b) || Math.floor(u.anim * 2) !== Math.floor((u.anim - dt) * 2)) {
    const nb = beetleTarget(g, u);
    if (nb) { u.targetKind = 'building'; u.targetId = nb.id; b = nb; } else { u.targetKind = 'none'; b = undefined; }
  }
  if (b && buildingDist(u.x, u.y, b) < 8) { // 戸口（体の縁から 6）に着いた虫もかじれる
    u.moving = false;
    faceTo(u, b.x - u.x, b.y - u.y);
    if (damageBuilding(g, b, BEETLE.gnaw * dt)) { if (b.occupants.length) evacuate(g, b); u.targetKind = 'none'; }
    if (g.rng.chance(dt * 0.6)) g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 2, life: 0.4 });
    return;
  }
  // 這って向かう：建物へまっすぐ（遠ければ集落へ）。
  const st = g.settlement(u.sid);
  const tx = b ? (isLine(b.type) ? b.x : b.doorX) : st?.x ?? u.x, ty = b ? (isLine(b.type) ? b.y : b.doorY) : st?.y ?? u.y;
  const mx = tx - u.x, my = ty - u.y, l = Math.hypot(mx, my);
  if (l < 0.5) { u.moving = false; return; }
  const sp = USTATS.beetle.speed * g.world.walkMul(u.x, u.y);
  // 斜めに這う（虫らしく、少し左右に揺れながら）
  const wob = Math.sin(u.anim * 7 + u.id) * 0.35;
  const dx = (mx / l) - (my / l) * wob, dy = (my / l) + (mx / l) * wob;
  const moved = moveUndead(g, u, dx * sp * dt, dy * sp * dt);
  u.moving = moved;
  faceTo(u, mx, my);
  if (!moved) {
    u.stuckT += dt;
    // 行く手を塞ぐ柵や壁があれば、それをかじる。
    const wall = blockingWall(g, u.x + (mx / l) * 6, u.y + (my / l) * 6);
    if (wall) { u.targetKind = 'building'; u.targetId = wall.id; }
  } else u.stuckT = Math.max(0, u.stuckT - dt * 0.5);
}

// ---- 穢れの樹（設計書 §28） ----

/** その場所に穢れの樹があるか（浄化していない墓所と廃村の、およそ半分。世界ごとに決まる）。 */
export function hasTree(g: Game, s: { id: number; kind: string; special?: string | null }): boolean {
  if (s.special || (s.kind !== 'graveyard' && s.kind !== 'ruin')) return false;
  return hash01(g.world.seed, s.id) < TREE.share;
}

function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul((b + 1) | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 場所に穢れの樹を立てる（祭壇から少し離れた、歩ける地面に）。 */
export function spawnTree(g: Game, s: { id: number; x: number; y: number; r: number; sourceX: number; sourceY: number; enclosure?: Enclosure }): Undead | null {
  const a0 = hash01(g.world.seed + 7, s.id) * Math.PI * 2;
  const e = s.enclosure;
  for (let t = 0; t < 16; t++) {
    // 柵と堀に囲まれた丘は、柵の内の刑場の外れに根を張る（柵の外に立つと、番人のいない裏手の切れ目を塞いだ。設計書 §60）。
    const a = a0 + t * 0.7, d = e ? PLAZA_R + 10 + (t % 3) * ((e.r - PLAZA_R - 40) / 2) : s.r * (0.45 + (t % 3) * 0.12);
    if (e && (Math.abs(angleDiff(a, e.gate)) < 0.5 || Math.abs(angleDiff(a, e.breach)) < 0.5)) continue;
    const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
    if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE || dist(x, y, s.sourceX, s.sourceY) < 50) continue;
    const u = spawn(g, 'tree', x, y, s.id);
    u.leash = s.id;
    u.rootT = TREE.every;
    return u;
  }
  return null;
}

/** 根の狙い：根の届く所にいる生きた者のうち、幹に一番近い者。 */
function rootPrey(g: Game, u: Undead): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null, bd = TREE.r;
  const k = g.body;
  const take = (x: number, y: number) => { const d = dist(u.x, u.y, x, y); if (d < bd) { bd = d; best = { x, y }; } };
  if (preyBody(g, GROUND)) take(k.x, k.y);
  for (const n of g.npcs) if (preyNpc(GROUND, n)) take(n.x, n.y);
  for (const r of g.residents) if (Math.abs(r.x - u.x) < TREE.r && preyResident(g, GROUND, r)) take(r.x, r.y);
  return best;
}

function treeBehaviour(g: Game, u: Undead, dt: number): void {
  u.moving = false;
  u.anim += dt;
  if (u.spikeT) u.spikeT = Math.max(0, u.spikeT - dt);
  // 物の裏の輪郭：予兆が始まってから出し、根が狙う相手がいなくなって少しすると薄れて消える。
  if (u.seenT) u.seenT = Math.max(0, u.seenT - dt);
  const shown = u.shown ?? 0, want = u.seenT ? 1 : 0;
  if (shown !== want) u.shown = want > shown ? Math.min(1, shown + dt / TREE_SEEN.fade) : Math.max(0, shown - dt / TREE_SEEN.fade);
  // 幹に移った火：少しずつ焼ける。
  if ((u.fireT ?? 0) > 0) {
    u.fireT! -= dt;
    u.hp -= (TREE.burnDmg / TREE.burn) * dt;
    if (g.rng.chance(dt * 8)) g.addFx({ kind: 'burn', x: u.x + g.rng.range(-6, 6), y: u.y, z: g.rng.range(6, 30), life: 0.7 });
    if (u.hp <= 0) { kill(g, u, true); return; }
  }
  // 根が突き出る：予兆の場所にいる者を貫く。
  if (u.rootWarn != null) {
    u.rootWarn -= dt;
    if (u.rootWarn > 0) return;
    u.rootWarn = undefined;
    u.spikeT = 0.5;
    const x = u.rootX!, y = u.rootY!, k = g.body;
    g.play('hit_bone', x, y, 0.8);
    g.addFx({ kind: 'dust', x, y, z: 4, life: 0.5 });
    if (preyBody(g, GROUND) && dist(k.x, k.y, x, y) < TREE.spike) {
      const hp = k.hp;
      hurtBody(g, USTATS.tree.dmg, x, y, 1, 'tree', true); // 下から来るので盾では受けられない
      if (k.hp < hp && !k.dead) { k.action = 'stagger'; k.actionT = 0.9 - TREE.hold; } // 足を取られる
    }
    for (const n of g.npcs) if (preyNpc(GROUND, n) && dist(n.x, n.y, x, y) < TREE.spike) hurtNpc(g, n, USTATS.tree.dmg, 'tree', { x, y });
    for (const r of g.residents) if (preyResident(g, GROUND, r) && dist(r.x, r.y, x, y) < TREE.spike) hurtResident(g, r, USTATS.tree.dmg, 'tree', false, { x, y });
    return;
  }
  u.rootT = (u.rootT ?? 0) - dt;
  if (u.rootT > 0) return;
  const p = rootPrey(g, u);
  if (!p) { u.rootT = 0; return; }
  // 予兆：狙った者の足元の地面が盛り上がり、土が跳ねる。
  u.rootT = TREE.every;
  u.rootWarn = TREE.warn;
  u.rootX = p.x; u.rootY = p.y;
  u.seenT = TREE_SEEN.hold;
  g.addFx({ kind: 'dust', x: p.x, y: p.y, z: 1, life: TREE.warn });
  g.play('wall_hit', p.x, p.y, 0.3);
}

// ---- 背骨の長虫（設計書 §28） ----

/** 骸骨兵の枠から、古戦場の群れでは 1 割ほどが背骨の長虫になる。5 日目から。一つの群れに二体まで。 */
export function promoteWorm(g: Game, raid: { worms?: number }, site: { biome?: number }, age: number, kind: UndeadKind): UndeadKind {
  if (kind !== 'skeleton' || site.biome !== B_BATTLE || age < WORM.from || (raid.worms ?? 0) >= WORM.max || !g.rng.chance(WORM.chance)) return kind;
  raid.worms = (raid.worms ?? 0) + 1;
  return 'worm';
}

/** 節の数（頭を含む）。 */
export function wormLen(u: Undead): number {
  return 1 + (u.segs?.length ?? 0);
}

/** i 番目の節の位置（0 が頭）。 */
export function wormNode(u: Undead, i: number): { x: number; y: number } {
  return i === 0 || !u.segs ? u : u.segs[i - 1];
}

/** 胴が頭の通った跡をなぞる：前の節から離れすぎた節を、前の節へ引き寄せる。 */
function follow(u: Undead): void {
  let px = u.x, py = u.y;
  for (const sgm of u.segs!) {
    const dx = sgm.x - px, dy = sgm.y - py, l = Math.hypot(dx, dy);
    if (l > WORM.gap) { sgm.x = px + (dx / l) * WORM.gap; sgm.y = py + (dy / l) * WORM.gap; }
    px = sgm.x; py = sgm.y;
  }
}

/** (x, y) に一番近い節の番号（0 が頭）。 */
export function nearestNode(u: Undead, x: number, y: number): number {
  let best = 0, bd = Infinity;
  for (let i = 0; i < wormLen(u); i++) {
    const p = wormNode(u, i), d = dist(p.x, p.y, x, y);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** 長虫の i 番目の節を斬る：頭なら倍効き、胴の途中ならその節で二つに分かれる。分かれた後ろの半分を返す。 */
export function strikeWorm(g: Game, u: Undead, dmg: number, i: number): Undead | null {
  if (i < WORM.head) dmg *= WORM.headMul;
  damageUndead(g, u, dmg, 0, 0);
  const n = wormLen(u);
  if (u.deadT > 0 || n < WORM.minSplit || i < WORM.end || i > n - 1 - WORM.end) return null;
  // その節で二つに分かれる。後ろの半分は、切り口の節を新しい頭にして別に動く。
  const segs = u.segs!;
  const head = segs[i - 1];
  const o = spawn(g, 'worm', head.x, head.y, u.siteId);
  o.segs = segs.slice(i).map((p) => ({ ...p }));
  u.segs = segs.slice(0, i - 1);
  const total = u.hp, keep = Math.max(1, Math.round((total * i) / n));
  u.hp = keep; u.maxHp = i * WORM.segHp;
  o.hp = Math.max(1, total - keep); o.maxHp = (n - i) * WORM.segHp;
  o.sid = u.sid; o.targetKind = u.targetKind; o.targetId = u.targetId; o.wave = u.wave; o.flank = u.flank; // 分かれた半分も同じ波・同じ隊（前線の残りに数える）
  o.staggerT = 0.5; // 新しい頭を持ち上げる
  faceTo(o, head.x - (o.segs[0]?.x ?? head.x + 1), head.y - (o.segs[0]?.y ?? head.y));
  g.play('hit_bone', head.x, head.y, 1);
  g.play('skeleton_rattle', head.x, head.y, 0.8);
  for (let k = 0; k < 3; k++) g.addFx({ kind: 'spark', x: head.x + g.rng.range(-3, 3), y: head.y + g.rng.range(-2, 2), z: 3, life: 0.35 });
  return o;
}

// ---- 弔い鐘（設計書 §28） ----

/** その夜に弔い鐘が出るなら、元になる墓所を返す（墓所から来る群れがある夜の 1 割。7 日目から。一夜に一つまで）。 */
export function bellRoll(g: Game, raid: { bellRolled?: boolean }, sites: readonly { kind?: string; x: number; y: number }[], age: number): { x: number; y: number; id?: number } | null {
  if (raid.bellRolled) return null;
  raid.bellRolled = true;
  if (age < BELL.from) return null;
  const graves = sites.filter((o) => o.kind === 'graveyard');
  if (!graves.length || !g.rng.chance(BELL.chance)) return null;
  return g.rng.pick(graves);
}

/** 弔い鐘を、墓所と集落の間（柵から 250〜350 外）に置き、番の屍者を三体付ける。 */
export function spawnBell(g: Game, st: Settlement, site: { x: number; y: number; id?: number }): Undead {
  const a = Math.atan2(site.y - st.y, site.x - st.x);
  const want = Math.min(rimR(st, a) + g.rng.range(BELL.near, BELL.far), dist(st.x, st.y, site.x, site.y));
  let x = st.x + Math.cos(a) * want, y = st.y + Math.sin(a) * want;
  // 歩ける地面を探す（木・岩・水の上には立てない）。
  const w = g.world;
  if (w.nav[w.cellOf(x, y)] !== N_FREE) {
    let best: { x: number; y: number } | null = null;
    for (let r = 8; r <= 80 && !best; r += 8) for (let i = 0; i < 12 && !best; i++) {
      const px = x + Math.cos((i / 12) * Math.PI * 2) * r, py = y + Math.sin((i / 12) * Math.PI * 2) * r;
      if (w.nav[w.cellOf(px, py)] === N_FREE) best = { x: px, y: py };
    }
    if (best) { x = best.x; y = best.y; }
  }
  return spawnBellAt(g, st, x, y, site.id ?? -1);
}

/** 位置を決めた後に、鐘と番の屍者をひと組で置く。 */
export function spawnBellAt(g: Game, st: Settlement, x: number, y: number, siteId: number): Undead {
  const u = spawn(g, 'bell', x, y, siteId);
  u.sid = st.id;
  u.tollT = 0; u.called = 0;
  g.addFx({ kind: 'dust', x, y, z: 6, life: 1.2 });
  for (let i = 0; i < BELL.guards; i++) {
    const ga = (i / BELL.guards) * Math.PI * 2;
    const z = spawn(g, 'zombie', x + Math.cos(ga) * 22, y + Math.sin(ga) * 22, siteId);
    z.sid = st.id;
    z.anchor = { x, y, r: BELL.guardR };
  }
  return u;
}

/** 鐘が揺れている（鳴る前の予兆）。 */
export function bellSwinging(u: Undead): boolean {
  return u.kind === 'bell' && (u.tollT ?? 0) >= BELL.every - BELL.warn;
}

function bellBehaviour(g: Game, u: Undead, dt: number): void {
  u.moving = false;
  u.anim += dt;
  u.tollT = (u.tollT ?? 0) + dt;
  if (u.tollT < BELL.every) return;
  u.tollT = 0;
  g.play('bell_toll', u.x, u.y, 1.4);
  // 鳴るたびに、鐘のまわりの地面から屍者が這い出して集落へ向かう（一晩に 12 体まで）。
  const n = Math.min(BELL.call, BELL.max - (u.called ?? 0));
  for (let i = 0; i < n; i++) {
    const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(18, 34);
    const z = makeUndead(g, 'zombie', u.x + Math.cos(a) * d, u.y + Math.sin(a) * d, u.siteId);
    if (!passable(g, z, z.x, z.y)) {
      // 外れたら鐘の脇へ。そこも水や壁なら、通れるマスに置いた鐘の足もとから這い出す（水の中で立ち往生させない）。
      z.x = u.x + 14; z.y = u.y + 6;
      if (!passable(g, z, z.x, z.y)) { z.x = u.x; z.y = u.y; }
    }
    z.sid = u.sid;
    if (DEV) captureSpawn(g, z);
    const now = g.settlement(u.sid ?? -1)?.raid?.now; // 鐘が呼んだ屍者は、今の波に加わる（集落へ向かうので、前線の残りに数える）
    if (now != null && now >= 0) z.wave = now;
    riseFromGround(g, z, 0);
  }
  u.called = (u.called ?? 0) + n;
}

// ---- 死者の荷車（設計書 §28） ----

/** 死者の荷車が出るか：墓所と廃村から来る群れの、屍者の枠の 4%。6 日目から。一つの襲撃に一台まで。 */
export function cartRoll(g: Game, raid: { carts?: number }, site: { kind?: string }, age: number): boolean {
  if (age < CART.from || (raid.carts ?? 0) >= 1) return false;
  if (site.kind !== 'graveyard' && site.kind !== 'ruin') return false;
  if (!g.rng.chance(CART.chance)) return false;
  raid.carts = (raid.carts ?? 0) + 1;
  return true;
}

/** 荷車と、それを引く屍者二体を出す。向きの指定がなければ集落の方を向く。 */
export function spawnCart(g: Game, st: { id: number; x: number; y: number }, site: { x: number; y: number; id?: number }, heading?: number): Undead {
  const u = spawn(g, 'cart', site.x, site.y, site.id ?? -1);
  u.sid = st.id;
  u.load = CART.load;
  u.unloadT = 0;
  u.cartA = heading ?? Math.atan2(st.y - site.y, st.x - site.x);
  faceTo(u, Math.cos(u.cartA), Math.sin(u.cartA));
  for (const side of [-1, 1]) {
    const z = makeUndead(g, 'zombie', site.x, site.y, site.id ?? -1);
    z.sid = st.id;
    z.hitch = u.id; z.hitchSide = side;
  }
  harness(g, u, true);
  return u;
}

/** 引き手の繋がれた荷車（壊れていれば undefined）。 */
function hitchedTo(g: Game, z: Undead): Undead | undefined {
  const c = g.undead.find((o) => o.id === z.hitch && o.kind === 'cart' && o.deadT <= 0 && o.burnT <= 0);
  if (!c) { z.hitch = undefined; z.hitchSide = undefined; }
  return c;
}

/** 引き手を轅の先に並べる（荷車の進む向きの前、左右に一体ずつ）。 */
function harness(g: Game, u: Undead, first?: boolean): void {
  const a = u.cartA ?? 0, cx = Math.cos(a), cy = Math.sin(a);
  for (const z of g.undead) {
    if (z.hitch !== u.id || z.deadT > 0) continue;
    const sd = (z.hitchSide ?? 1) * 6;
    z.x = u.x + cx * CART.reach - cy * sd;
    z.y = u.y + cy * CART.reach + cx * sd;
    if (!z.winding) { faceTo(z, cx, cy); z.moving = u.moving; }
    if (u.moving) z.anim += 1 / 60;
    if (DEV && first) captureSpawn(g, z);
  }
}

/** 荷車から亡骸を一体降ろす（荷台の後ろの地面に。うごめいてから屍者として起き上がる）。 */
function unloadOne(g: Game, u: Undead): Undead {
  const a = (u.cartA ?? 0) + Math.PI + g.rng.range(-0.6, 0.6);
  const z = makeUndead(g, 'zombie', u.x + Math.cos(a) * 22, u.y + Math.sin(a) * 22, u.siteId);
  if (!passable(g, z, z.x, z.y)) { z.x = u.x; z.y = u.y; }
  if (DEV) captureSpawn(g, z);
  z.sid = u.sid;
  z.wave = u.wave; z.flank = u.flank; // 荷車から降ろされた亡骸も、荷車と同じ波・同じ隊
  z.rising = true;
  z.staggerT = CART.rise;
  u.load = (u.load ?? 1) - 1;
  g.addFx({ kind: 'dust', x: z.x, y: z.y, z: 2, life: 0.7 });
  g.play('undead_groan', z.x, z.y, 0.6);
  return z;
}

function cartBehaviour(g: Game, u: Undead, dt: number): void {
  const pullers = g.undead.filter((z) => z.hitch === u.id && z.deadT <= 0 && z.burnT <= 0);
  if (!pullers.length) u.halted = true;
  const st = g.settlement(u.sid);
  const at = st && !st.fallen ? dist(u.x, u.y, st.x, st.y) <= rimAt(st, u.x, u.y) + CART.stop : false;
  u.moving = false;
  // 柵の外に着いた・引き手が倒れて止まった・道を塞がれた：積んだ亡骸を一体ずつ降ろす。
  if ((u.load ?? 0) > 0 && (at || u.halted || u.stuckT > 1.5)) {
    u.unloadT = (u.unloadT ?? 0) + dt;
    if (u.unloadT >= CART.drop) { u.unloadT = 0; unloadOne(g, u); }
    harness(g, u);
    return;
  }
  if (u.halted || !st || st.fallen) { harness(g, u); return; }
  // 進む：フローフィールドに沿って集落へ（引き手が歩いている間だけ）。引き手が攻撃している間は止まる。
  if (pullers.some((z) => z.winding)) { harness(g, u); return; }
  const flow = flowOf(g, st.id);
  const nk = flow ? flow.next(g.world, u.x, u.y) : -1;
  const c = nk >= 0 ? cellCenter(nk) : st;
  const mx = c.x - u.x, my = c.y - u.y, l = Math.hypot(mx, my);
  if (l > 0.5) {
    const sp = USTATS.cart.speed * g.world.walkMul(u.x, u.y);
    const sx = (mx / l) * sp * dt, sy = (my / l) * sp * dt;
    const moved = moveUndead(g, u, sx, sy);
    u.moving = moved;
    if (moved) u.anim += dt;
    // 向きはゆっくり変わる（長い荷車が回り込む）。
    const want = Math.atan2(my, mx);
    u.cartA = (u.cartA ?? want) + angleDiff(u.cartA ?? want, want) * Math.min(1, dt * 2);
    faceTo(u, Math.cos(u.cartA), Math.sin(u.cartA));
    if (!moved) {
      u.stuckT += dt;
      // 空の荷車は柵や扉にぶつかって押す。
      const wall = blockingWall(g, u.x + (mx / l) * 10, u.y + (my / l) * 10);
      if (wall && (u.load ?? 0) === 0) damageBuilding(g, wall, CART.push * dt);
    } else u.stuckT = Math.max(0, u.stuckT - dt * 0.5);
  }
  if (u.moving && g.rng.chance(dt * 0.5)) g.play('creak', u.x, u.y, 0.4); // 車輪のきしみ
  harness(g, u);
}

// ---- 屍喰い鴉（設計書 §28） ----

/** 亡骸に鴉が寄りつかない（運ばれている・弔いの場に下ろされた・骨）。 */
function crowShy(c: Corpse): boolean {
  return !!c.bones || c.carrier != null || !!c.staged;
}

/** 生きている鴉（飛び去る途中は数えない）。 */
function liveCrow(u: Undead): boolean {
  return u.kind === 'crow' && u.deadT <= 0 && u.leaveT == null;
}

/** その亡骸に鴉の群れが降りているか。 */
export function hasFlock(g: Game, c: Corpse): boolean {
  return g.undead.some((u) => liveCrow(u) && u.flock === c.id);
}

/** 弓で狙える鴉：亡骸に群がって低く飛んでいる物（散って高く舞う・飛び去る鴉は狙えない。§28）。 */
export function lowCrows(g: Game, c: Corpse): Undead[] {
  return g.undead.filter((u) => liveCrow(u) && u.flock === c.id && !((u.scatterT ?? 0) > 0) && hits(W_HUNT, u)); // 狩人の弓が届く高さ（height.ts）
}

/** 鴉の群れが降りている亡骸のうち、(x, y) が襲われる輪（と pad）の内にある物（住民が近づかないように。§28）。skip はその亡骸を見ない（運ぶ・弔う亡骸）。 */
export function crowedCorpse(g: Game, x: number, y: number, pad = 0, skip = -1): Corpse | null {
  const R = CROW.r + pad;
  for (const c of g.corpses) {
    if (c.id === skip) continue;
    if (Math.abs(c.x - x) > R || Math.hypot(c.x - x, c.y - y) > R) continue; // 毎フレーム住民ごとに呼ぶので、import した関数を使わない
    if (g.undead.some((u) => liveCrow(u) && u.flock === c.id)) return c;
  }
  return null;
}

/** 毎 tick：野ざらしの亡骸を数え、30 秒たてば鴉の群れが降りてくる。一つの集落のまわりに群れは三つまで。 */
export function updateCrows(g: Game, dt: number): void {
  if (!g.corpses.length) return;
  const k = g.body;
  for (const c of g.corpses) {
    if (crowShy(c)) { c.bareT = 0; continue; }
    if (!g.detailed.has(c.sid) && dist(c.x, c.y, k.x, k.y) > CROW.near) continue;
    c.bareT = (c.bareT ?? 0) + dt;
    if (c.bareT < CROW.wait) continue;
    if (g.undead.some((u) => liveCrow(u) && u.flock === c.id)) continue;
    const flocks = new Set(g.undead.filter((u) => liveCrow(u) && u.flockSid === c.sid && (c.sid >= 0 || dist(u.x, u.y, c.x, c.y) < 600)).map((u) => u.flock));
    if (flocks.size >= CROW.flocks) continue;
    spawnFlock(g, c, g.rng.int(CROW.min, CROW.max));
  }
}

/** 亡骸に鴉の群れを降ろす（遠くの空から舞い降りてくる）。 */
export function spawnFlock(g: Game, c: Corpse, n: number): Undead[] {
  c.bareT = 0;
  const a0 = g.rng.range(0, Math.PI * 2);
  const out: Undead[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + g.rng.range(-0.5, 0.5), d = g.rng.range(110, 160);
    const u = spawn(g, 'crow', c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, -1);
    u.flock = c.id; u.flockSid = c.sid;
    u.fly = g.rng.range(50, 70);
    u.orbitA = g.rng.range(0, Math.PI * 2);
    u.cooldown = g.rng.range(1, 3);
    out.push(u);
  }
  g.play('crow_caw', c.x, c.y, 0.8);
  return out;
}

/** 鴉の獲物：亡骸のまわり（半径 70）にいる生きた者のうち、鴉に一番近い者。 */
/**
 * 鴉がつつく獲物。z は獲物の立つ高さ（見張り台・石壁の上や梯子の途中なら、その高さ。地面なら 0）。
 * 体の場所（x, y）は上の立つ所なので、高さも合わせないと、塔の中ほどをつつくように見える（§36）。
 */
function crowPrey(g: Game, u: Undead, c: Corpse): { x: number; y: number; z: number; hit: () => void } | null {
  let best: { x: number; y: number; z: number; hit: () => void } | null = null, bd = 1e9;
  const k = g.body;
  // 亡骸からの遠さは体の場所で測り、降りる先は描く所（梯子・石段の途中なら、その途中の点と高さ）にする。
  const take = (x: number, y: number, hit: () => void, at: { x: number; y: number; z: number } | null = null) => {
    if (Math.abs(x - c.x) > CROW.r || dist(x, y, c.x, c.y) > CROW.r) return;
    const px = at ? at.x : x, py = at ? at.y : y;
    const d = dist(u.x, u.y, px, py);
    if (d < bd) { bd = d; best = { x: px, y: py, z: at ? at.z : 0, hit }; }
  };
  if (preyBody(g, AIR)) take(k.x, k.y, () => hurtBody(g, CROW.hit, u.x, u.y, 1, 'crow'), heroPose(g));
  for (const n of g.npcs) if (preyNpc(AIR, n)) take(n.x, n.y, () => hurtNpc(g, n, CROW.hit, 'crow', u));
  for (const r of g.residents) {
    // 亡骸から遠い人は take でも外れるので、先に外す（鴉ごとに、毎歩すべての人の高さを見ない）。
    if (Math.abs(r.x - c.x) > CROW.r || Math.abs(r.y - c.y) > CROW.r || !preyResident(g, AIR, r)) continue;
    take(r.x, r.y, () => hurtResident(g, r, CROW.hit, 'crow', false, u), poseOf(g, r)); // 噛まないので感染しない
  }
  return best;
}

/** 鴉を一歩、(tx, ty) の高さ h へ向けて飛ばす。vs は上り下りの速さ。 */
function flyTo(u: Undead, tx: number, ty: number, h: number, sp: number, dt: number, vs = 40): number {
  const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy);
  const m = Math.min(l, sp * dt);
  if (l > 0.01) { u.x += (dx / l) * m; u.y += (dy / l) * m; faceTo(u, dx, dy); }
  const f = u.fly ?? 0;
  u.fly = f + Math.sign(h - f) * Math.min(Math.abs(h - f), vs * dt);
  u.moving = l > 1;
  return l;
}

function crowBehaviour(g: Game, u: Undead, dt: number): void {
  u.anim += dt;
  const c = Funeral.corpseOf(g, u.flock);
  // 亡骸が弔われた（運ばれた・埋められた・焼かれた）か起き上がった：群れは飛び去る。
  if (u.leaveT != null || !c || crowShy(c)) {
    if (u.leaveT == null) { u.leaveT = 0; u.diveT = undefined; if (u.id % 3 === 0) g.play('wings', u.x, u.y, 0.5); }
    u.leaveT += dt;
    const a = u.orbitA ?? 0;
    flyTo(u, u.x + Math.cos(a) * 100, u.y + Math.sin(a) * 100, 90, 70, dt);
    if (u.leaveT > CROW.leave) u.deadT = 3; // 見えなくなった（片付ける）
    return;
  }
  // 斬られて散った：高く舞い、亡骸の上を大きく回る。
  if ((u.scatterT ?? 0) > 0) {
    u.scatterT! -= dt;
    u.orbitA = (u.orbitA ?? 0) + dt * 1.6;
    flyTo(u, c.x + Math.cos(u.orbitA) * 60, c.y + Math.sin(u.orbitA) * 60, CROW.high, 90, dt);
    return;
  }
  // 急降下：少し舞い上がる予兆の後、獲物へまっすぐ降りてつつき、また舞い上がる。
  if (u.diveT != null) {
    u.diveT += dt;
    const p = crowPrey(g, u, c);
    if (!p || u.diveT > CROW.warn + 1.2) { u.diveT = undefined; u.cooldown = g.rng.range(CROW.cd[0], CROW.cd[1]); return; }
    const h = 8 + p.z, f = u.fly ?? 0;
    // 予兆に舞い上がる高さは、獲物の高さより上（高い所の獲物へも、上から降りてつつく）。
    if (u.diveT < CROW.warn) { const top = Math.max(30, h + 22); if (f < top) u.fly = Math.min(top, f + 50 * dt); faceTo(u, p.x - u.x, p.y - u.y); return; }
    // つつける遠さ（6）に着くまでに獲物の高さへ着くよう上り下りする（高い所の獲物の下や、地面の獲物の頭の上でつつかない）。
    const vs = Math.max(40, Math.abs(h - f) * CROW.dive / Math.max(dist(u.x, u.y, p.x, p.y) - 6, 1));
    const l = flyTo(u, p.x, p.y, h, CROW.dive, dt, vs);
    if (l < 6) {
      p.hit();
      u.diveT = undefined;
      u.cooldown = g.rng.range(CROW.cd[0], CROW.cd[1]);
    }
    return;
  }
  const prey = u.cooldown <= 0 ? crowPrey(g, u, c) : null;
  if (prey) {
    u.diveT = 0;
    g.play('crow_caw', u.x, u.y, 0.6);
    return;
  }
  // 亡骸に群がる：まわりを回って降り、ついばんではまた跳ぶ。
  const ph = (u.anim * 0.3 + u.id * 0.37) % 1;
  const landed = ph < 0.6;
  if (landed) {
    const a = u.id * 2.4;
    const l = flyTo(u, c.x + Math.cos(a) * (5 + (u.id % 3) * 2), c.y + Math.sin(a) * 3, 0, 40, dt);
    if (l < 2 && (u.fly ?? 0) < 1) {
      u.moving = false;
      c.peckT = (c.peckT ?? 0) + dt;
      if (!c.rotted && c.peckT >= CROW.rot) rot(g, c);
    }
  } else {
    u.orbitA = (u.orbitA ?? 0) + dt * (1.2 + (u.id % 3) * 0.2);
    flyTo(u, c.x + Math.cos(u.orbitA) * 18, c.y + Math.sin(u.orbitA) * 12, 14, 45, dt);
  }
  if (g.rng.chance(dt * 0.08)) g.play('crow_caw', u.x, u.y, 0.35);
}

/** ついばまれて亡骸が傷んだ：その晩に起き上がる（夜ならすぐに）。行方知れずの騎士の亡骸は変わらない。 */
export function rot(g: Game, c: Corpse): void {
  c.rotted = true;
  if (c.knight || c.bones || c.riseDay >= 1e9) return;
  c.riseDay = Math.min(c.riseDay, g.clock.day);
  if (g.night) Funeral.rise(g, c);
}

// ---- 毎 tick ----

/** 屍犬の群れの大きさ：廃村と古戦場から来る群れの、屍者の枠の 6%。5 日目から。一つの襲撃に群れは二つまで。出ないなら 0。 */
export function dogPackSize(g: Game, raid: { packs?: number }, site: { kind?: string; biome?: number }, age: number): number {
  if (age < 5 || (raid.packs ?? 0) >= 2) return 0;
  if (site.kind !== 'ruin' && site.biome !== B_BATTLE) return 0;
  if (!g.rng.chance(0.06)) return 0;
  raid.packs = (raid.packs ?? 0) + 1;
  return g.rng.int(3, 4);
}

/** 屍犬の群れを、場所のそばにまとめて出す。受け持ちの向きは、正面・左・右・背後。 */
export function spawnPack(g: Game, st: { id: number }, site: { x: number; y: number; r: number }, n: number): Undead[] {
  const id = g.packSeq++;
  const slots = [0, 2.1, -2.1, Math.PI];
  const out: Undead[] = [];
  for (let i = 0; i < n; i++) {
    let x = site.x + g.rng.range(-20, 20), y = site.y + g.rng.range(-20, 20);
    if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) { x = site.x; y = site.y; }
    const u = spawn(g, 'dog', x, y, (site as { id?: number }).id ?? -1);
    u.sid = st.id;
    u.pack = id; u.packN = n; u.slot = slots[i % slots.length];
    out.push(u);
  }
  return out;
}

/** 屍犬の的（主人公・住民）の位置。 */
function dogTarget(g: Game, u: Undead): { x: number; y: number; body: boolean; r?: Resident } | null {
  if (u.targetKind === 'body' && preyBody(g, GROUND)) return { x: g.body.x, y: g.body.y, body: true };
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (r && preyResident(g, GROUND, r)) return { x: r.x, y: r.y, body: false, r }; // 登り切った者には地上から届かない
  }
  return null;
}

/** 屍犬を動かす。ふつうの歩き方をさせないなら true。 */
function dogBehaviour(g: Game, u: Undead, dt: number, speed: number): boolean {
  const step = (tx: number, ty: number, sp: number) => {
    const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy);
    if (l < 0.5) { u.moving = false; return; }
    const m = Math.min(l, sp * dt);
    moveUndead(g, u, (dx / l) * m, (dy / l) * m);
    faceTo(u, dx, dy);
    u.moving = true;
    u.anim += dt;
  };
  // 群れが半分倒れたら、残りは逃げ出して闇へ去る。
  if (u.flee != null) {
    u.flee += dt;
    const k = g.body, st = g.settlement(u.sid);
    const from = st ?? k;
    const dx = u.x - from.x, dy = u.y - from.y, l = Math.hypot(dx, dy) || 1;
    step(u.x + (dx / l) * 50, u.y + (dy / l) * 50, speed * 1.2);
    if (u.flee > PACK.fleeTime) { u.hp = 0; u.deadT = 9; } // 闇へ去った（骨も残さない）
    return true;
  }
  if (u.pack != null && u.packN) {
    const alive = g.undead.filter((o) => o.pack === u.pack && o.deadT <= 0 && o.burnT <= 0 && o.hp > 0).length;
    if (alive <= u.packN / 2) {
      for (const o of g.undead) if (o.pack === u.pack && o.deadT <= 0) { o.flee = 0; o.crouchT = 0; o.leapT = 0; }
      return true;
    }
  }
  // 跳んでいる：まっすぐ跳び、当たれば噛みつく。
  if ((u.leapT ?? 0) > 0) {
    u.leapT! -= dt;
    const t = dogTarget(g, u);
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0;
    moveUndead(g, u, dx * PACK.leapSpeed * dt, dy * PACK.leapSpeed * dt);
    u.moving = true;
    if (t && dist(u.x, u.y, t.x, t.y) < PACK.bite && reaches(g, u, t.x, t.y)) {
      const dmg = USTATS.dog.dmg * (u.power ?? 1) * (u.rally ? RALLY.dmg : 1);
      if (t.body) hurtBody(g, dmg, u.x, u.y, 1, u.kind);
      else if (t.r) strikeResident(g, u, t.r, dmg);
      u.leapT = 0;
      u.cooldown = USTATS.dog.cd;
      u.flankT = 0;
    }
    if (u.leapT! <= 0) { u.leapT = 0; u.cooldown = Math.max(u.cooldown, USTATS.dog.cd); }
    return true;
  }
  // 身を沈めている（飛びかかる予兆）
  if ((u.crouchT ?? 0) > 0) {
    u.crouchT! -= dt;
    u.moving = false;
    if (u.crouchT! <= 0) { u.crouchT = 0; u.leapT = PACK.leap; }
    return true;
  }
  const t = dogTarget(g, u);
  if (!t) return false; // 的がなければ、ふつうに集落へ向かう
  // 火を怖がる：灯りの中に入らず、松明を持った主人公（作業の間は地面に立てた松明）には近づかない。
  const k = g.body, fire = heroLightAt(k);
  const torch = preyBody(g, GROUND) && heroTorchLit(g) && dist(u.x, u.y, fire.x, fire.y) < PACK.torchKeep;
  if (lightAt(g, u.x, u.y) > PACK.light || torch) {
    const fx = torch ? fire.x : t.x, fy = torch ? fire.y : t.y;
    const dx = u.x - fx, dy = u.y - fy, l = Math.hypot(dx, dy) || 1;
    step(u.x + (dx / l) * 20, u.y + (dy / l) * 20, speed);
    faceTo(u, fx - u.x, fy - u.y);
    u.flankT = 0;
    return true;
  }
  // 回り込む：群れの頭（いちばん番号の若い犬）が来た向きを正面とし、受け持ちの向きの輪の上へ。
  const lead = g.undead.find((o) => o.pack === u.pack && o.deadT <= 0 && o.hp > 0) ?? u;
  const base = Math.atan2(lead.y - t.y, lead.x - t.x) + (lead === u ? 0 : 0);
  const a = base + (u.slot ?? 0);
  const px = t.x + Math.cos(a) * PACK.ring, py = t.y + Math.sin(a) * PACK.ring;
  u.flankT = (u.flankT ?? 0) + dt;
  const d = dist(u.x, u.y, t.x, t.y);
  const inPlace = dist(u.x, u.y, px, py) < 12 || u.flankT > PACK.flankMax;
  if (inPlace && d < PACK.lunge + 12 && u.cooldown <= 0 && clearLine(g, u.x, u.y, t.x, t.y)) {
    // 身を沈めて、跳ぶ向きを決める
    const l = d || 1;
    u.dashX = (t.x - u.x) / l; u.dashY = (t.y - u.y) / l;
    faceTo(u, t.x - u.x, t.y - u.y);
    u.crouchT = PACK.crouch;
    return true;
  }
  step(inPlace ? t.x : px, inPlace ? t.y : py, speed);
  return true;
}

// ---- 人狼の獣の姿（設計書 §28） ----

interface WolfPrey { x: number; y: number; name: string; hit: (dmg: number) => void }

/** 人狼の獲物：狙っている者（主人公・NPC の騎士・外にいる住民）。いなくなっていれば null。 */
function wolfPrey(g: Game, u: Undead): WolfPrey | null {
  const k = g.body;
  if (u.targetKind === 'body' && preyBody(g, GROUND)) {
    const hr = Hero.heroOf(g);
    return { x: k.x, y: k.y, name: hr?.name ?? '', hit: (d) => hurtBody(g, d, u.x, u.y, 1, 'werewolf') };
  }
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (n && preyNpc(GROUND, n)) return { x: n.x, y: n.y, name: `騎士${n.name}`, hit: (d) => strikeNpc(g, u, n, d) };
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (r && preyResident(g, GROUND, r)) return { x: r.x, y: r.y, name: r.name, hit: (d) => strikeResident(g, u, r, d) };
  }
  return null;
}

/** まわりに何人いるか（獲物が一人でいるかを見る）。 */
function crowdAt(g: Game, x: number, y: number, not: unknown): number {
  let n = 0;
  const k = g.body;
  if (preyBody(g, NEAR) && k !== not && dist(x, y, k.x, k.y) < BEAST.crowd) n++; // 上にいても、そばにいる者として数える（住民と同じ）
  for (const o of g.npcs) if (preyNpc(NEAR, o) && o !== not && dist(x, y, o.x, o.y) < BEAST.crowd) n++;
  for (const r of g.residents) if (r !== not && Math.abs(r.x - x) < BEAST.crowd && preyResident(g, NEAR, r) && dist(x, y, r.x, r.y) < BEAST.crowd) n++;
  return n;
}

/** 獲物を選ぶ：近く（BEAST.hunt）の生きた者のうち、一人でいる者ほど選ぶ。建物の中の者は狙わない。 */
function chooseWolfPrey(g: Game, u: Undead): void {
  const k = g.body;
  let best = Infinity, kind: Undead['targetKind'] = 'none', id = -1;
  const score = (x: number, y: number, who: unknown) => dist(u.x, u.y, x, y) + crowdAt(g, x, y, who) * 60;
  if (preyBody(g, GROUND) && dist(u.x, u.y, k.x, k.y) < BEAST.hunt) { const s = score(k.x, k.y, k); if (s < best) { best = s; kind = 'body'; } }
  for (const n of g.npcs) {
    if (!preyNpc(GROUND, n) || dist(u.x, u.y, n.x, n.y) > BEAST.hunt) continue;
    const s = score(n.x, n.y, n);
    if (s < best) { best = s; kind = 'npc'; id = n.id; }
  }
  for (const r of g.residents) {
    if (r.id === u.wolf || !preyOf(u, r) || !preyResident(g, GROUND, r)) continue;
    if (Math.abs(r.x - u.x) > BEAST.hunt || dist(u.x, u.y, r.x, r.y) > BEAST.hunt) continue;
    const s = score(r.x, r.y, r);
    if (s < best) { best = s; kind = 'resident'; id = r.id; }
  }
  u.targetKind = kind;
  u.targetId = id;
}

/** 人狼が跳び越える物：木戸の柵（石壁でない柵）と、家ごとの垣（§55）。石壁は越えない。 */
export function wolfHops(b: Building): boolean {
  return b.type === 'palisade' || b.type === 'palisade_gate' || b.type === 'hedge';
}

/** 人狼を一歩進める。跳び越える物（wolfHops）に阻まれたら、身を沈めてから跳び越える。 */
function wolfStep(g: Game, u: Undead, tx: number, ty: number, sp: number, dt: number): void {
  const dx = tx - u.x, dy = ty - u.y, l = Math.hypot(dx, dy);
  if (l < 0.5) { u.moving = false; return; }
  const m = Math.min(l, sp * dt), ux = dx / l, uy = dy / l;
  const moved = moveUndead(g, u, ux * m, uy * m);
  faceTo(u, dx, dy);
  u.moving = moved;
  u.anim += dt;
  if (moved && passable(g, u, u.x + ux * 6, u.y + uy * 6)) { u.stuckT = Math.max(0, u.stuckT - dt); return; }
  u.stuckT += dt;
  const wall = blockingWall(g, u.x + ux * 8, u.y + uy * 8);
  if (wall && wolfHops(wall)) {
    u.hopWarn = BEAST.hopWarn;
    u.dashX = ux; u.dashY = uy;
    u.stuckT = 0;
  }
}

/** 獲物のいない時：集落の柵の内をうろつく（住民は家の中なので、外にいる者を探す）。 */
function wolfProwl(g: Game, u: Undead, dt: number, speed: number): void {
  const st = g.settlement(u.sid);
  const far = u.prowlX == null || dist(u.x, u.y, u.prowlX, u.prowlY ?? u.y) < 12 || u.stuckT > 1.5;
  if (far) {
    const cx = st && !st.fallen ? st.x : u.x, cy = st && !st.fallen ? st.y : u.y;
    for (let i = 0; i < 8; i++) {
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(20, st && !st.fallen ? rimR(st, a) * 0.85 : 120);
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (passable(g, u, x, y)) { u.prowlX = x; u.prowlY = y; break; }
    }
    u.stuckT = 0;
  }
  if (u.prowlX != null) wolfStep(g, u, u.prowlX, u.prowlY ?? u.y, speed * 0.7, dt);
}

/** 退く先から見た、いちばん近い脅し（主人公・NPC の騎士・見張り）。なければ集落の真ん中（灯りの元）。 */
function wolfThreat(g: Game, u: Undead): { x: number; y: number; d: number } | null {
  let best: { x: number; y: number; d: number } | null = null;
  const k = g.body;
  const take = (x: number, y: number) => { const d = dist(u.x, u.y, x, y); if (!best || d < best.d) best = { x, y, d }; };
  if (preyBody(g, NEAR)) take(k.x, k.y); // 上にいても怖れる（見張りと同じ）
  for (const n of g.npcs) if (preyNpc(NEAR, n)) take(n.x, n.y);
  for (const r of g.residents) if (r.job === 'watchman' && r.age >= 15 && Math.abs(r.x - u.x) < 400 && preyResident(g, NEAR, r)) take(r.x, r.y);
  if (best) return best;
  const st = g.settlement(u.sid);
  return st && !st.fallen ? { x: st.x, y: st.y, d: dist(u.x, u.y, st.x, st.y) } : null;
}

/** 人狼の獣の姿を動かす。柵を跳ぶ・飛びかかる・下がる・退いて癒える・うろつく。 */
function wolfBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  // 柵を跳び越えている：壁を無視してまっすぐ進む。降りた所が通れなければ、通れる所まで進む（なければ戻る）。
  if ((u.hopT ?? 0) > 0) {
    u.hopT! -= dt;
    const v = BEAST.hopLen / BEAST.hop, ux = u.dashX ?? 0, uy = u.dashY ?? 0;
    const nx = u.x + ux * v * dt, ny = u.y + uy * v * dt;
    if (nx > 8 && ny > 8 && nx < WORLD_W - 8 && ny < WORLD_H - 8) { u.x = nx; u.y = ny; }
    u.moving = true;
    u.anim += dt;
    if (u.hopT! <= 0) {
      u.hopT = 0;
      if (!passable(g, u, u.x, u.y)) {
        let ok = false;
        for (let s = 4; s <= 24 && !ok; s += 4) if (passable(g, u, u.x + ux * s, u.y + uy * s)) { u.x += ux * s; u.y += uy * s; ok = true; }
        if (!ok) { u.x -= ux * BEAST.hopLen; u.y -= uy * BEAST.hopLen; }
      }
      u.prowlX = undefined;
    }
    return;
  }
  if ((u.hopWarn ?? 0) > 0) {
    u.hopWarn! -= dt;
    u.moving = false;
    if (u.hopWarn! <= 0) { u.hopWarn = 0; u.hopT = BEAST.hop; g.play('dodge', u.x, u.y, 0.7); }
    return;
  }
  // 跳びかかっている：まっすぐ跳び、当たれば裂いて、下がる。
  if ((u.leapT ?? 0) > 0) {
    u.leapT! -= dt;
    moveUndead(g, u, (u.dashX ?? 0) * BEAST.leapSpeed * dt, (u.dashY ?? 0) * BEAST.leapSpeed * dt);
    u.moving = true;
    const t = wolfPrey(g, u);
    if (t && dist(u.x, u.y, t.x, t.y) < BEAST.bite && reaches(g, u, t.x, t.y)) {
      t.hit(USTATS.werewolf.dmg * (u.power ?? 1) * (u.rally ? RALLY.dmg : 1));
      if (t.name && !(u.victims ?? []).includes(t.name)) (u.victims ??= []).push(t.name);
      const st = g.settlement(u.sid);
      if (st) st.wolfDay = g.clock.day;
      u.leapT = 0;
      u.backT = BEAST.back;
      u.cooldown = USTATS.werewolf.cd;
    }
    if (u.leapT! <= 0) { u.leapT = 0; u.cooldown = Math.max(u.cooldown, USTATS.werewolf.cd); }
    return;
  }
  // 身を沈めている（飛びかかる予兆）。
  if ((u.crouchT ?? 0) > 0) {
    u.crouchT! -= dt;
    u.moving = false;
    if (u.crouchT! <= 0) { u.crouchT = 0; u.leapT = BEAST.leap; }
    return;
  }
  // 退いて癒える：体力が半分を切ったら、灯りのない、人から遠い所へ退き、癒えてから戻る。火の傷の分は癒えない。
  const cap = u.maxHp - (u.scar ?? 0);
  if (!u.retreat && u.hp < u.maxHp * BEAST.retreat && cap - u.hp > 10) { u.retreat = true; u.backT = 0; u.targetKind = 'none'; }
  if (u.retreat) {
    const th = wolfThreat(g, u);
    if (lightAt(g, u.x, u.y) < BEAST.dark && (!th || th.d > BEAST.far)) {
      u.moving = false;
      u.hp = Math.min(cap, u.hp + BEAST.regen * dt);
      if (u.hp >= cap * BEAST.healed) u.retreat = false;
      return;
    }
    const fx = th ? th.x : u.x - 1, fy = th ? th.y : u.y;
    const dx = u.x - fx, dy = u.y - fy, l = Math.hypot(dx, dy) || 1;
    wolfStep(g, u, u.x + (dx / l) * 40, u.y + (dy / l) * 40, speed * 1.15, dt);
    if (u.stuckT > 1) { const a = g.rng.range(0, Math.PI * 2); wolfStep(g, u, u.x + Math.cos(a) * 30, u.y + Math.sin(a) * 30, speed, dt); }
    return;
  }
  if (!wolfPrey(g, u) || g.rng.chance(dt * 2)) chooseWolfPrey(g, u);
  const t = wolfPrey(g, u);
  // 一撃の後は、獲物から下がる。
  if ((u.backT ?? 0) > 0) {
    u.backT! -= dt;
    if (t) {
      const dx = u.x - t.x, dy = u.y - t.y, l = Math.hypot(dx, dy) || 1;
      wolfStep(g, u, u.x + (dx / l) * 20, u.y + (dy / l) * 20, speed, dt);
      faceTo(u, t.x - u.x, t.y - u.y);
    }
    return;
  }
  if (!t) { wolfProwl(g, u, dt, speed); return; }
  const d = dist(u.x, u.y, t.x, t.y);
  if (d < BEAST.lunge + 10 && u.cooldown <= 0 && clearLine(g, u.x, u.y, t.x, t.y)) {
    const l = d || 1;
    u.dashX = (t.x - u.x) / l; u.dashY = (t.y - u.y) / l;
    faceTo(u, t.x - u.x, t.y - u.y);
    u.crouchT = BEAST.crouch;
    return;
  }
  // 次の一撃まで間合いの外を回る。
  if (u.cooldown > 0 && d < BEAST.lunge + 6) {
    const a = Math.atan2(u.y - t.y, u.x - t.x) + 0.9;
    wolfStep(g, u, t.x + Math.cos(a) * (BEAST.lunge + 4), t.y + Math.sin(a) * (BEAST.lunge + 4), speed * 0.8, dt);
    return;
  }
  wolfStep(g, u, t.x, t.y, speed, dt);
}

/** 飢えの獣の獲物の位置と、打つ手立て（主人公・NPC の騎士・住民）。 */
function famishedPrey(g: Game, u: Undead): { x: number; y: number; body: boolean; strike: (dmg: number, blockMul: number) => void } | null {
  if (u.targetKind === 'body' && preyBody(g, GROUND)) return { x: g.body.x, y: g.body.y, body: true, strike: (d, m) => hurtBody(g, d, u.x, u.y, m, u.kind) };
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (n && preyNpc(GROUND, n)) return { x: n.x, y: n.y, body: false, strike: (d, m) => strikeNpc(g, u, n, d, m) };
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (r && r.alive && r.inside == null && preyResident(g, GROUND, r)) return { x: r.x, y: r.y, body: false, strike: (d, m) => strikeResident(g, u, r, d, m) };
  }
  return null;
}

/** 飢えの獣の一撃（食べた骸の数で重くなる）。 */
function famishedDmg(u: Undead): number {
  return USTATS.sourcelord.dmg * (u.power ?? 1);
}

/** 押し倒していた主人公を放す。 */
function unpin(g: Game, u: Undead): void {
  u.pin = undefined;
  if (g.body.pinned?.by === u.id) g.body.pinned = undefined;
}

/**
 * 飢えの獣（設計書 §51）：起きる前は骸を食らう。起きると獲物のまわりを回りながら間合いを取り、身を沈めてから飛びかかる。
 * 盾で受けた主人公は押し倒されて首を噛まれ続け、回避で蹴りとばすまで起き上がれない。寄りすぎた者は枷の鎖で足元から払う（盾では受けられない）。
 * 深手を負うたびに退いて近くの骸を食べ、食べている間は背が空き、食べ終えると一撃が重くなる。
 */
function famishedBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  const k = g.body;
  const s = g.world.sites[u.leash!];
  const st = s ? g.siteState[s.id] : undefined;
  u.anim += dt;
  u.moving = false;
  if (u.chainCd) u.chainCd = Math.max(0, u.chainCd - dt);
  // 起きる前：穢れの元の前で骸を食らっている。近づかれるか、打たれると起きる。
  if (u.feeding) {
    if (u.hp < u.maxHp || (preyBody(g, GROUND) && dist(u.x, u.y, k.x, k.y) < LORD_WAKE + 30) || g.npcs.some((n) => n.duel === u.leash && dist(n.x, n.y, u.x, u.y) < LORD_WAKE + 30)) {
      u.feeding = false;
      if (s) announceLord(g, u, s);
    }
    return;
  }
  // 押し倒している：獲物の上に乗り、首を噛み続ける。蹴りとばされるか、長く押さえたら放す。
  if (u.pin) {
    const p = k.pinned;
    if (!p || p.by !== u.id || k.dead || k.down) { unpin(g, u); u.landT = FAMISHED.land; return; }
    if (p.kick) {
      unpin(g, u);
      const a = Math.atan2(u.y - k.y, u.x - k.x);
      moveUndead(g, u, Math.cos(a) * 34, Math.sin(a) * 34);
      u.staggerT = FAMISHED.kicked;
      u.cooldown = FAMISHED.pounceCd;
      g.play('block', k.x, k.y, 1.2);
      return;
    }
    u.x = k.x + Math.cos(u.heading + Math.PI) * FAMISHED.pinAt; u.y = k.y + Math.sin(u.heading + Math.PI) * FAMISHED.pinAt; // 倒れた者が前足の間、頭の真下に来る
    u.pin.t -= dt; u.pin.biteT -= dt;
    if (u.pin.biteT <= 0) {
      u.pin.biteT = FAMISHED.biteEvery;
      hurtBody(g, famishedDmg(u) * FAMISHED.biteMul, u.x, u.y, 1, u.kind, true, false);
      if (k.pinned) { k.action = 'none'; k.actionT = 0; } // 噛まれても倒れたまま（打たれてのけぞる姿にしない）
    }
    if (u.pin.t <= 0) { unpin(g, u); u.landT = FAMISHED.land; u.cooldown = FAMISHED.pounceCd; }
    return;
  }
  // 跳んでいる：まっすぐ跳び、当たれば押し倒すか裂く。
  if ((u.leapT ?? 0) > 0) {
    u.leapT! -= dt;
    moveUndead(g, u, (u.dashX ?? 0) * FAMISHED.leapSpeed * dt, (u.dashY ?? 0) * FAMISHED.leapSpeed * dt);
    u.moving = true;
    const t = famishedPrey(g, u);
    if (t && dist(u.x, u.y, t.x, t.y) < FAMISHED.bite && reaches(g, u, t.x, t.y)) {
      u.leapT = 0;
      u.landT = FAMISHED.land;
      u.cooldown = FAMISHED.pounceCd;
      g.play('claw', u.x, u.y, 1.1);
      // 盾で受けた（構えた瞬間の弾きも）主人公は、重さに押し倒される。押し倒す一撃は弾けない（§44 の重すぎる一撃）。
      const guarded = t.body && k.invulnT <= 0 && (k.blocking || (k.parryT ?? 0) > 0) && Math.abs(angleDiff(k.facing, Math.atan2(u.y - k.y, u.x - k.x))) < 1.25;
      if (guarded) {
        k.pinned = { by: u.id };
        k.blocking = false; k.parryT = 0; k.action = 'none'; k.actionT = 0;
        u.pin = { kind: 'body', t: FAMISHED.pin, biteT: FAMISHED.biteEvery * 0.6 };
        u.landT = 0;
        g.shake = Math.max(g.shake, 0.5);
        g.play('door_break', k.x, k.y, 0.6);
      } else t.strike(famishedDmg(u), 2.2);
    }
    if (u.leapT! <= 0) { u.leapT = 0; if (!u.pin) u.landT = Math.max(u.landT ?? 0, FAMISHED.land); }
    return;
  }
  // 着地して動けない（打ち込める隙）。
  if ((u.landT ?? 0) > 0) { u.landT! -= dt; return; }
  // 身を沈めている（飛びかかる予兆）。
  if ((u.crouchT ?? 0) > 0) {
    u.crouchT! -= dt;
    if (u.crouchT! <= 0) { u.crouchT = 0; u.leapT = FAMISHED.leap; g.play('dodge', u.x, u.y, 0.9); }
    return;
  }
  // 鎖を振る：身をよじる予兆の後、まわりの足元をまとめて払う。低いので盾では受けられない。
  if ((u.chainT ?? 0) > 0) {
    u.chainT! -= dt;
    if (u.chainT! <= 0) {
      u.chainT = 0;
      u.chainCd = FAMISHED.chainCd;
      g.addFx({ kind: 'sweep', x: u.x, y: u.y, z: 3, life: 0.3, angle: u.heading });
      g.play('swing', u.x, u.y, 0.8);
      const dmg = famishedDmg(u) * FAMISHED.chainMul, R = FAMISHED.chain + 6;
      if (preyBody(g, GROUND) && dist(u.x, u.y, k.x, k.y) < R && reaches(g, u, k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 1, u.kind, true, false);
      for (const n of g.npcs) if (preyNpc(GROUND, n) && dist(u.x, u.y, n.x, n.y) < R && reaches(g, u, n.x, n.y)) strikeNpc(g, u, n, dmg, 2);
      for (const r of g.residents) if (r.alive && r.inside == null && preyResident(g, GROUND, r) && dist(u.x, u.y, r.x, r.y) < R && reaches(g, u, r.x, r.y)) strikeResident(g, u, r, dmg, 2);
    }
    return;
  }
  // 食べる：深手を負うたびに、近くの骸へ退いて食らう。食べ終えた骸は消え（弔われたのではない）、一撃が重くなる。
  // 持ち場へ戻って癒えきったら、また深手のたびに食べる。
  if (u.hp >= u.maxHp) u.fedAt = FAMISHED.eatAt[0];
  const fedAt = u.fedAt ?? 0;
  if (!u.eat && s && fedAt > 0 && u.hp < u.maxHp * fedAt) {
    const meal = g.remains.filter((r) => r.starved && r.site === s.id).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y))[0];
    u.fedAt = FAMISHED.eatAt.find((v) => v < fedAt && u.hp >= u.maxHp * v) ?? 0;
    if (meal) u.eat = { id: meal.id, t: FAMISHED.eat };
  }
  if (u.eat) {
    const meal = g.remains.find((r) => r.id === u.eat!.id);
    if (!meal) { u.eat = undefined; return; } // 先に運ばれた
    // 頭が骸に届く所（体の中ほどから頭の先まで）で止まる。
    const d = dist(u.x, u.y, meal.x, meal.y);
    if (d > FAMISHED.reach + 4) {
      faceTo(u, meal.x - u.x, meal.y - u.y);
      u.moving = moveUndead(g, u, ((meal.x - u.x) / d) * speed * 1.3 * dt, ((meal.y - u.y) / d) * speed * 1.3 * dt);
      if (u.moving) return; // 塞がれて近づけなければ、届く所から食らう
    }
    faceTo(u, meal.x - u.x, meal.y - u.y);
    u.eat.t -= dt;
    if (u.eat.t <= 0) {
      g.remains = g.remains.filter((r) => r !== meal);
      u.eat = undefined;
      if (st) st.fed = (st.fed ?? 0) + 1;
      u.power = (u.power ?? 1) * (1 + FAMISHED.fedDmg);
      g.play('undead_groan', u.x, u.y, 1.2);
    }
    return;
  }
  // 獲物がいなければ、持ち場へ戻る（戻ると傷が癒える。食べた分の強さは残る）。
  if (guardBehaviour(g, u, dt, speed)) return;
  const t = famishedPrey(g, u);
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  faceTo(u, t.x - u.x, t.y - u.y);
  if (d < FAMISHED.chain && !u.chainCd) { u.chainT = FAMISHED.chainWind; return; }
  if (u.cooldown <= 0 && d > FAMISHED.near && d < FAMISHED.far && clearLine(g, u.x, u.y, t.x, t.y)) {
    u.dashX = (t.x - u.x) / d; u.dashY = (t.y - u.y) / d;
    u.crouchT = FAMISHED.crouch;
    return;
  }
  // 間合いの外を回る（向きは時々変える）。
  if (!u.prowl || g.rng.chance(dt * 0.25)) u.prowl = g.rng.chance(0.5) ? 1 : -1;
  const a = Math.atan2(u.y - t.y, u.x - t.x) + u.prowl * 0.7;
  const gx = t.x + Math.cos(a) * FAMISHED.orbit, gy = t.y + Math.sin(a) * FAMISHED.orbit;
  const gd = dist(u.x, u.y, gx, gy) || 1;
  if (gd > 3) { u.moving = moveUndead(g, u, ((gx - u.x) / gd) * speed * dt, ((gy - u.y) / gd) * speed * dt); }
}

/** 跡の火を落とす（騎手が駆け抜けた所）。 */
function dropFlame(g: Game, x: number, y: number): void {
  g.flames.push({ x, y, t: 0, life: RIDER.flameLife, lit: g.flames.length % 3 === 0 }); // 灯すかは落とした時に決める（古い火が消えても、灯る火が入れ替わらない）
}

/** 跡の火：中に立つ主人公・NPC の騎士・住民を、決まった間ごとに焼く（盾でも回避でも防げない。出て離れるしかない）。 */
export function updateFlames(g: Game, dt: number): void {
  g.flameHurtT = Math.max(0, g.flameHurtT - dt);
  g.flameTickT = Math.max(0, g.flameTickT - dt);
  if (!g.flames.length) return;
  for (const f of g.flames) f.t += dt;
  g.flames = g.flames.filter((f) => f.t < f.life);
  if (!g.flames.length) return;
  const fireAt = (x: number, y: number) => g.flames.find((f) => Math.abs(f.x - x) < RIDER.flameR && dist(f.x, f.y, x, y) < RIDER.flameR);
  const k = g.body;
  // 主人公は、火に入るとすぐに焼かれ、出るまで間ごとに焼かれ続ける（焼く間を皆で共にすると、間の合間に横切れば焼かれない）。
  // 倒れ伏した主人公は焼かない（火の中に倒れても、起こされるのを待てる。§45）。
  const hf = g.flameHurtT <= 0 && !k.down && preyBody(g, GROUND) ? fireAt(k.x, k.y) : undefined;
  if (hf) {
    g.flameHurtT = RIDER.burnEvery;
    // 焼いた火の所から打たれたことにする（のけぞりと血は火から離れる向き。主人公の所を渡すと、向きが決まらず西へ押される）。
    hurtBody(g, RIDER.burn, hf.x, hf.y, 1, 'sourcelord', true, false);
    g.addFx({ kind: 'burn', x: k.x, y: k.y, z: 10, life: 0.5 });
  }
  if (g.flameTickT > 0) return;
  g.flameTickT = RIDER.burnEvery;
  // 騎士と住民は怯まずに焼ける（盾で受けて通った傷と同じ扱い。火の中で打ち合いを止めない）。倒れ伏した住民は焼かない（主人公と同じ）。
  for (const n of g.npcs) { const f = preyNpc(GROUND, n) ? fireAt(n.x, n.y) : undefined; if (f) chipNpc(g, n, RIDER.burn, 'sourcelord', f); }
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || r.down || !preyResident(g, GROUND, r)) continue;
    const f = fireAt(r.x, r.y);
    if (f) chipResident(g, r, RIDER.burn, 'sourcelord', f);
  }
}

/** 騎手の突進が当たった：盾で受けた主人公は大きく弾き飛ばされ（跡の火の上へ落ちることもある）、受けなかった者は裂かれて押される。 */
function riderStrike(g: Game, u: Undead): boolean {
  const k = g.body, dmg = USTATS.sourcelord.dmg * RIDER.dmgMul * (u.power ?? 1);
  const dx = u.dashX ?? 0, dy = u.dashY ?? 0;
  if (preyBody(g, GROUND) && k.invulnT <= 0 && dist(u.x, u.y, k.x, k.y) < RIDER.hit && reaches(g, u, k.x, k.y)) {
    const guarded = k.blocking && Math.abs(angleDiff(k.facing, Math.atan2(u.y - k.y, u.x - k.x))) < 1.25; // 弾けない一撃なので、弾きの間だけでは受けたことにならない
    hurtBody(g, dmg, u.x, u.y, 1, u.kind, false, false); // 突進は弾けない（重すぎる一撃。§44）
    if (k.down || k.dead) return true; // 倒れ伏した者は飛ばさない（倒れた所に血だまりが残る。§45）
    const far = guarded ? RIDER.knock : RIDER.push;
    for (let d = 4; d <= far; d += 4) if (!moveFriendly(g, k, dx * 4, dy * 4)) break;
    if (guarded) { k.blocking = false; k.action = 'hurt'; k.actionT = 0; g.shake = Math.max(g.shake, 0.4); }
    return true;
  }
  for (const n of g.npcs) {
    if (!preyNpc(GROUND, n) || dist(u.x, u.y, n.x, n.y) >= RIDER.hit || !reaches(g, u, n.x, n.y)) continue;
    strikeNpc(g, u, n, dmg, 1.6);
    return true;
  }
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || dist(u.x, u.y, r.x, r.y) >= RIDER.hit || !preyResident(g, GROUND, r) || !reaches(g, u, r.x, r.y)) continue;
    if (dodgeSafe(r.dodge)) continue;
    strikeResident(g, u, r, dmg, 1.6);
    return true;
  }
  return false;
}

/** 騎手が起きる：通りを巡るのをやめ、嘶いて名乗る（一度だけ）。 */
function riderWake(g: Game, u: Undead, t?: { kind: 'body' | 'npc'; id: number }): void {
  u.patrol = undefined;
  if (t) { u.targetKind = t.kind; u.targetId = t.id; } // 見つけた者を狙う（狙いを選び直す間合いの外で見つけても、追いはじめる）
  if (u.told) return;
  u.told = true;
  const s = g.world.sites[u.leash!];
  if (s) announceLord(g, u, s);
}

/**
 * 火を放った騎手（設計書 §51）：燃える屍馬に跨り、起きる前は焼けた町の通りを巡っていて、蹄の音で居ることが分かる。
 * 通りの先に獲物を見つけると嘶いて突進し、獲物を越えて駆け抜け、通った跡に火を残す（戦うほど立てる所が狭まる）。
 * 駆け抜けた後は馬首を返すまで止まる（打ち込める隙）。盾で受けると大きく弾き飛ばされる。寄りすぎた者は前足で踏みつける。手下は連れない。
 */
function riderBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  const k = g.body;
  const s = g.world.sites[u.leash!];
  u.anim += dt;
  u.moving = false;
  if (u.stompHitT) u.stompHitT = Math.max(0, u.stompHitT - dt);
  // 起きる前：通りを巡る。蹄の音が鳴り、通りの先に獲物が見えるか、すぐそばまで来られるか、打たれると起きる。
  if (u.patrol != null) {
    const path = s ? riderPatrol(g, s) : [];
    u.hoofT = (u.hoofT ?? 0) - dt;
    if (u.hoofT <= 0) { u.hoofT = RIDER.hoof; g.play('hoof', u.x, u.y, 0.9); }
    // 町の外の者は見つけても追わない（追えずに巡り直すだけになる）。
    const inTown = (x: number, y: number) => !s || dist(x, y, s.x, s.y) < s.r + 40;
    const seen = (x: number, y: number) => { const d = dist(u.x, u.y, x, y); return inTown(x, y) && (d < RIDER.close || (d < RIDER.see && clearLine(g, u.x, u.y, x, y))); };
    // 打たれて起きた時は、町の中の主人公を狙う（狙いのないまま起きると、次のフレームで巡りに戻って傷が癒える）。
    if (u.hp < (u.patrolHp ?? u.maxHp)) { riderWake(g, u, preyBody(g, GROUND) && inTown(k.x, k.y) ? { kind: 'body', id: 0 } : undefined); return; }
    if (preyBody(g, GROUND) && seen(k.x, k.y)) { riderWake(g, u, { kind: 'body', id: 0 }); return; }
    const n = g.npcs.find((n) => n.duel === u.leash && !n.dead && seen(n.x, n.y));
    if (n) { riderWake(g, u, { kind: 'npc', id: n.id }); return; }
    // 巡る間に傷が癒える（ほかの主が持ち場で癒えるのと同じ速さ）。癒えた分は、打たれたと見る体力も上げる。
    if (u.hp < u.maxHp) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.15 * dt); u.patrolHp = Math.max(u.patrolHp ?? 0, u.hp); }
    if (!path.length) return;
    const p = path[u.patrol % path.length], d = dist(u.x, u.y, p.x, p.y);
    if (d < 10) { u.patrol = (u.patrol + 1) % path.length; return; }
    faceTo(u, p.x - u.x, p.y - u.y);
    const step = speed * RIDER.trot * dt;
    u.moving = moveUndead(g, u, ((p.x - u.x) / d) * step, ((p.y - u.y) / d) * step);
    if (!u.moving) { u.stuckT += dt; if (u.stuckT > 1) { u.stuckT = 0; u.patrol = (u.patrol + 1) % path.length; } }
    return;
  }
  // 駆け抜けた後、馬首を返すまで止まる。
  if ((u.restT ?? 0) > 0) { u.restT! -= dt; return; }
  // 嘶いて前足を上げる（突進の予兆）：終わった時の獲物の向きへ駆け出す。
  if ((u.rearT ?? 0) > 0) {
    const t = famishedPrey(g, u);
    if (t) { faceTo(u, t.x - u.x, t.y - u.y); const l = dist(u.x, u.y, t.x, t.y) || 1; u.dashX = (t.x - u.x) / l; u.dashY = (t.y - u.y) / l; u.dashLen = Math.min(RIDER.dash, (l + RIDER.over) / RIDER.dashSpeed); }
    u.rearT! -= dt;
    if (u.rearT! <= 0) { u.rearT = 0; u.dashT = u.dashLen ?? RIDER.dash; u.struck = false; u.trailD = 0; g.play('door_break', u.x, u.y, 0.5); }
    return;
  }
  // 駆け抜ける：まっすぐ走り、通った所に火を落とす。当たった者は打つが止まらない。建物や柵に突っ込むとよろめく。
  if ((u.dashT ?? 0) > 0) {
    u.dashT! -= dt;
    u.moving = true;
    u.anim += dt * 2;
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0, step = RIDER.dashSpeed * dt;
    if (!u.struck && riderStrike(g, u)) { u.struck = true; g.play('claw', u.x, u.y, 1.2); }
    // マスの幅より細かく刻んで先を調べる（一フレームが長い時に、一マスの柵や壁の角を飛び越さない）。
    let moved = 0;
    for (; moved < step; moved += 3) {
      const a = Math.min(3, step - moved), nx = u.x + dx * (a + 4), ny = u.y + dy * (a + 4);
      if (g.world.nav[g.world.cellOf(nx, ny)] !== N_FREE) {
        u.dashT = 0;
        u.staggerT = RIDER.wall;
        g.play('wall_hit', u.x, u.y, 1.1);
        g.addFx({ kind: 'dust', x: nx, y: ny, z: 8, life: 0.8 });
        return;
      }
      u.x += dx * a; u.y += dy * a;
    }
    u.trailD = (u.trailD ?? 0) + step;
    if (u.trailD >= RIDER.flameEvery) { u.trailD = 0; dropFlame(g, u.x - dx * 8, u.y - dy * 8); }
    if (u.dashT! <= 0) { u.dashT = 0; u.restT = RIDER.rest; u.cooldown = 0; }
    return;
  }
  // 前足で踏みつける：寄りすぎた者を、前の輪の中で打つ（盾で受けられる）。
  if ((u.stompT ?? 0) > 0) {
    u.stompT! -= dt;
    if (u.stompT! <= 0) {
      u.stompT = 0;
      u.stompHitT = 0.35;
      g.play('wall_hit', u.x, u.y, 0.8);
      g.addFx({ kind: 'dust', x: u.x + Math.cos(u.heading) * 14, y: u.y + Math.sin(u.heading) * 14, z: 2, life: 0.6 });
      const dmg = USTATS.sourcelord.dmg * RIDER.stompMul * (u.power ?? 1);
      const inside = (x: number, y: number) => dist(u.x, u.y, x, y) < RIDER.stompR && Math.abs(angleDiff(u.heading, Math.atan2(y - u.y, x - u.x))) < 1.3 && reaches(g, u, x, y);
      if (preyBody(g, GROUND) && inside(k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 1, u.kind);
      for (const n of g.npcs) if (preyNpc(GROUND, n) && inside(n.x, n.y)) strikeNpc(g, u, n, dmg, 1.6);
      for (const r of g.residents) if (r.alive && r.inside == null && preyResident(g, GROUND, r) && inside(r.x, r.y)) strikeResident(g, u, r, dmg, 1.6);
    }
    return;
  }
  // 獲物がいなければ、また通りを巡る（遠くへ逃げた者は追わない）。
  if (guardBehaviour(g, u, dt, speed)) { if (s) { u.patrol = nearestStop(riderPatrol(g, s), u.x, u.y); u.patrolHp = u.hp; } return; }
  const t = famishedPrey(g, u);
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  faceTo(u, t.x - u.x, t.y - u.y);
  if (d < RIDER.near) { u.stompT = RIDER.stomp; return; }
  if (clearLine(g, u.x, u.y, t.x, t.y)) { u.rearT = RIDER.rear; g.play('undead_groan', u.x, u.y, 1.3); return; } // 嘶き
  // 見通せなければ、獲物の方へ歩む。
  u.moving = moveUndead(g, u, ((t.x - u.x) / d) * speed * dt, ((t.y - u.y) / d) * speed * dt);
}

/** 鐘を鳴らす：音の輪の中の者はすくみ、輪の縁に死霊が集まる。 */
function tollerRing(g: Game, u: Undead): void {
  g.play('great_bell', u.x, u.y, 1.3);
  g.shake = Math.max(g.shake, 0.35);
  u.rungT = TOLLER_RUNG;
  const k = g.body, inRing = (x: number, y: number) => dist(u.x, u.y, x, y) < TOLLER.R;
  // すくむと、していた動作（振り・回避・よろめき）はやめる（すくみが解けた後に残りが続かないように）。
  // 回避で跳んでいる最中の者はすくまない（振りかぶりを見て輪の外へ跳ぶ対処を、鳴った瞬間に打ち消さない）。
  if (preyBody(g, GROUND) && !k.down && k.invulnT <= 0 && k.action !== 'dodge' && inRing(k.x, k.y)) { k.cowT = TOLLER.cow; k.action = 'none'; k.actionT = 0; }
  // NPC の騎士もすくむ（振りと回避をやめる）。
  for (const n of g.npcs) if (!n.dead && !n.dodge && preyNpc(GROUND, n) && inRing(n.x, n.y)) { n.cowT = TOLLER.cow; n.action = 'none'; n.actionT = 0; }
  // 死霊は輪の縁に集まる（連れる数まで）。
  const alive = g.undead.filter((o) => o.kind === 'wraith' && o.leash === u.leash && o.deadT <= 0 && o.burnT <= 0).length;
  for (let i = 0; i < Math.min(TOLLER.wraiths, TOLLER.wraithMax - alive); i++) {
    const a = g.rng.range(0, Math.PI * 2), r = TOLLER.R * g.rng.range(0.75, 0.95);
    const w = spawn(g, 'wraith', u.x + Math.cos(a) * r, u.y + Math.sin(a) * r, u.leash ?? -1);
    w.leash = u.leash;
    g.addFx({ kind: 'gas', x: w.x, y: w.y, z: 10, life: 0.8 });
  }
}

/**
 * 鳴り続ける鐘（設計書 §51）：綱を握ったまま死んだ者が、鐘を背負って起き上がった姿。重く、ゆっくり歩む。
 * 背を反らして鐘を振りかぶる予兆の後、鳴らすと音の輪が広がり、中の者はすくんで動けず、死霊が集まる。振りかぶる間に打てば止められる。
 * 寄った者は、鐘で横に打つ（盾で受けられる）。
 */
function tollerBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  u.anim += dt;
  u.moving = false;
  if (u.heaveCd) u.heaveCd = Math.max(0, u.heaveCd - dt);
  if (u.rungT) u.rungT = Math.max(0, u.rungT - dt);
  if (u.swingT) u.swingT = Math.max(0, u.swingT - dt);
  // 振りかぶる：終わると鳴らす。
  if ((u.heaveT ?? 0) > 0) {
    u.heaveT! -= dt;
    if (u.heaveT! <= 0) { u.heaveT = 0; u.heaveCd = TOLLER.tollCd; tollerRing(g, u); }
    return;
  }
  // 鐘で横に打つ：予兆の後、前の扇の中を打つ。
  if ((u.bashT ?? 0) > 0) {
    u.bashT! -= dt;
    if (u.bashT! <= 0) {
      u.bashT = 0;
      u.swingT = 0.45; // 打った姿を見せる間
      g.play('bell_strike', u.x, u.y, 0.9);
      g.addFx({ kind: 'sweep', x: u.x, y: u.y, z: 14, life: 0.3, angle: u.heading });
      const dmg = USTATS.sourcelord.dmg * TOLLER.bashMul * (u.power ?? 1), k = g.body;
      const inside = (x: number, y: number) => dist(u.x, u.y, x, y) < TOLLER.bashR && Math.abs(angleDiff(u.heading, Math.atan2(y - u.y, x - u.x))) < 1.4 && reaches(g, u, x, y);
      if (preyBody(g, GROUND) && inside(k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 1.6, u.kind);
      for (const n of g.npcs) if (preyNpc(GROUND, n) && inside(n.x, n.y)) strikeNpc(g, u, n, dmg, 1.6);
      for (const r of g.residents) if (r.alive && r.inside == null && preyResident(g, GROUND, r) && inside(r.x, r.y)) strikeResident(g, u, r, dmg, 1.6);
    }
    return;
  }
  // 獲物がいなければ、台のそばへ戻る（戻ると傷が癒える）。
  if (guardBehaviour(g, u, dt, speed)) return;
  const t = famishedPrey(g, u);
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  faceTo(u, t.x - u.x, t.y - u.y);
  if (!u.heaveCd && d < TOLLER.R * 0.9) { u.heaveT = TOLLER.toll; g.play('creak', u.x, u.y, 1.2); return; }
  if (d < TOLLER.near) { if (u.cooldown <= 0) { u.bashT = TOLLER.bash; u.cooldown = 2; } return; }
  u.moving = moveUndead(g, u, ((t.x - u.x) / d) * speed * dt, ((t.y - u.y) / d) * speed * dt);
}

/** 列の骸骨兵の、いまの持ち場（長の号令と獲物の所から求める）。 */
function rankSpot(lord: Undead, slot: number, n: number, prey: { x: number; y: number } | null): { x: number; y: number; face: number } {
  const off = (slot - (n - 1) / 2) * WARDEN.gap;
  if (!prey || lord.standing) {
    const p = lord.post ?? { x: lord.x, y: lord.y, a: lord.heading };
    const cx = p.x + Math.cos(p.a) * WARDEN.front, cy = p.y + Math.sin(p.a) * WARDEN.front;
    return { x: cx - Math.sin(p.a) * off, y: cy + Math.cos(p.a) * off, face: p.a };
  }
  // 列は長の向きの前に組む（長は扉を掲げて重く、ゆっくり向き直るので、回り込まれると列の組み直しも遅れる）。
  const a = lord.heading;
  if (lord.order === 'surround') {
    // 囲む：獲物のまわりの輪に、長の側から両脇へ回り込む順で散る。
    const b = Math.atan2(lord.y - prey.y, lord.x - prey.x) + (slot - (n - 1) / 2) * ((Math.PI * 2) / n);
    return { x: prey.x + Math.cos(b) * WARDEN.ring, y: prey.y + Math.sin(b) * WARDEN.ring, face: b + Math.PI };
  }
  // 押し出す：列ごと獲物の手前まで。組む：長の前、獲物との間。
  const d = lord.order === 'advance' ? Math.max(WARDEN.front, dist(lord.x, lord.y, prey.x, prey.y) - 14) : WARDEN.front;
  const cx = lord.x + Math.cos(a) * d, cy = lord.y + Math.sin(a) * d;
  return { x: cx - Math.sin(a) * off, y: cy + Math.cos(a) * off, face: a };
}

/** 長と列の体力の合計。 */
function wardenHp(g: Game, u: Undead): number {
  let h = u.hp;
  for (const o of g.undead) if (o.rank?.lord === u.id && o.deadT <= 0) h += o.hp;
  return h;
}
/** 立ち尽くす間に、長か列が打たれたか（前のフレームの体力の合計より減った。列の者が倒れても減る）。 */
function wardenHurt(g: Game, u: Undead): boolean {
  return u.patrolHp != null && wardenHp(g, u) < u.patrolHp - 0.01;
}

/** 長が起きる：叫んで名乗り、列を組む（一度だけ）。 */
function wardenWake(g: Game, u: Undead, t?: { kind: 'body' | 'npc'; id: number }): void {
  if (t) { u.targetKind = t.kind; u.targetId = t.id; } // 起こした者を狙う（狙いのないまま起きると、すぐ立ち尽くしに戻る）
  if (!u.standing) return;
  u.standing = false;
  u.order = 'hold'; u.orderT = WARDEN.hold * 0.5;
  if (u.told) return; // 名乗るのは初めて起きた時だけ
  u.told = true;
  const s = g.world.sites[u.leash!];
  if (s) announceLord(g, u, s);
}

/**
 * 守りを率いた者（設計書 §51）：立て籠もりを率いた守備の長。起きる前は、穢れの元の前に骸骨兵が列を組んだまま立っていて、遠くから見える。
 * 近づくか打たれると叫んで起き、列の後ろに立って号令をかける（角笛を吹いた後、列ごと押し出すか、囲ませる）。長を討つと列は崩れる。
 * 寄られた時だけ、長も自ら斬る（false を返して、ふつうの主の斬り合いに任せる）。
 */
function wardenBehaviour(g: Game, u: Undead, dt: number, speed: number): boolean {
  const k = g.body;
  u.anim += dt;
  u.moving = false;
  if (u.guard < u.maxGuard) u.guard = Math.min(u.maxGuard, u.guard + dt * 6); // 扉の構えは、骸骨兵の盾と同じく戻る
  // 扉を掲げた重い体は、ゆっくりとしか向き直れない（横や後ろへ回り込めば、扉のない側を打てる）。
  const turn = (dx: number, dy: number) => { const d = angleDiff(u.heading, Math.atan2(dy, dx)), m = WARDEN.turn * dt; u.heading += Math.max(-m, Math.min(m, d)); };
  const near = (x: number, y: number) => dist(u.x, u.y, x, y) < WARDEN.wake || g.undead.some((o) => o.rank?.lord === u.id && o.deadT <= 0 && dist(o.x, o.y, x, y) < WARDEN.wake);
  if (u.standing) {
    const n = g.npcs.find((n) => n.duel === u.leash && !n.dead && near(n.x, n.y));
    const hero = preyBody(g, GROUND) && (near(k.x, k.y) || ((u.hp < u.maxHp || g.undead.some((o) => o.rank?.lord === u.id && o.hp < o.maxHp)) && dist(k.x, k.y, u.x, u.y) < WARDEN.wake * 2.5));
    if (hero) wardenWake(g, u, { kind: 'body', id: 0 });
    else if (n) wardenWake(g, u, { kind: 'npc', id: n.id });
    else if (wardenHurt(g, u)) {
      // 立ち尽くす間に長か列が打たれた（巡回の騎士・住民など、起こす間の外から来た者にも）：町の中のいちばん近い者を狙って起きる。
      const home = homeOf(g, u), inTown = (x: number, y: number) => !home || dist(x, y, home.hx, home.hy) < home.R;
      const nn = g.npcs.filter((o) => !o.dead && preyNpc(GROUND, o) && inTown(o.x, o.y)).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y))[0];
      if (preyBody(g, GROUND) && inTown(k.x, k.y) && (!nn || dist(k.x, k.y, u.x, u.y) <= dist(nn.x, nn.y, u.x, u.y))) wardenWake(g, u, { kind: 'body', id: 0 });
      else if (nn) wardenWake(g, u, { kind: 'npc', id: nn.id });
      else wardenWake(g, u);
    } else {
      // 立ち尽くす間に、長と列の傷は癒える（打った者が去った後に、傷だけで起き直さない）。
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.15 * dt);
      for (const o of g.undead) if (o.rank?.lord === u.id && o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.15 * dt);
      if (u.post) turn(Math.cos(u.post.a), Math.sin(u.post.a));
      u.patrolHp = wardenHp(g, u); // 癒えた分も含めて、次に打たれたかを測る元にする
      return true;
    }
  }
  // 獲物がいなければ、持ち場へ戻って列を組み直し、また立ち尽くす（戻ると傷が癒える）。
  if (guardBehaviour(g, u, dt, speed)) {
    if (u.post && dist(u.x, u.y, u.post.x, u.post.y) < 20) { u.standing = true; u.shoutT = 0; u.patrolHp = wardenHp(g, u); }
    return true;
  }
  const t = famishedPrey(g, u);
  if (!t) return true;
  const d = dist(u.x, u.y, t.x, t.y);
  // 号令：角笛を吹く予兆の後に、獲物が列から遠ければ押し出し、近ければ囲ませる。号令の後は列を組み直す。
  if ((u.shoutT ?? 0) > 0) {
    u.shoutT! -= dt;
    turn(t.x - u.x, t.y - u.y);
    if (u.shoutT! <= 0) {
      u.shoutT = 0;
      u.order = d > WARDEN.front + WARDEN.far ? 'advance' : 'surround';
      u.orderT = u.order === 'advance' ? WARDEN.advance : WARDEN.surround;
      g.play('skeleton_rattle', u.x, u.y, 1.3);
    }
    return true;
  }
  u.orderT = (u.orderT ?? 0) - dt;
  if (u.orderT <= 0) {
    if (u.order === 'hold') { u.shoutT = WARDEN.shout; g.play('horn', u.x, u.y, 1); } // 角笛を吹く（号令の予兆）
    else { u.order = 'hold'; u.orderT = WARDEN.hold; }
  }
  turn(t.x - u.x, t.y - u.y);
  // 寄られたら、扉の前にいる獲物だけを自ら斬る（ふつうの主の斬り合い。横や後ろの獲物には、向き直るまで斬れない）。
  // 一撃は向いている方へ振る（ふつうの主の斬り合いに任せると、一撃の前に獲物へ一瞬で向き直る）。配下は呼ばない（列が手下）。
  if (d < WARDEN.close) {
    if (u.cooldown <= 0 && Math.abs(angleDiff(u.heading, Math.atan2(t.y - u.y, t.x - u.x))) < WARDEN.door) {
      u.winding = true; u.attackT = 0; u.sweepA = u.heading;
      g.play('swing', u.x, u.y, 0.4);
    }
    return true;
  }
  // 列の後ろ、獲物から決まった間に立つ。
  const gx = t.x + ((u.x - t.x) / (d || 1)) * WARDEN.keep, gy = t.y + ((u.y - t.y) / (d || 1)) * WARDEN.keep;
  const gd = dist(u.x, u.y, gx, gy);
  if (gd > 4) u.moving = moveUndead(g, u, ((gx - u.x) / gd) * speed * dt, ((gy - u.y) / gd) * speed * dt);
  return true;
}

/** 列の骸骨兵：長の号令の持ち場へ動き、届く獲物は斬る（false を返して、ふつうの一撃に任せる）。長が討たれると崩れる。 */
function rankBehaviour(g: Game, u: Undead, dt: number, speed: number): boolean {
  const lord = g.undead.find((o) => o.id === u.rank!.lord && o.deadT <= 0 && o.burnT <= 0 && o.hp > 0);
  if (!lord) { kill(g, u, false); return true; }
  const t = lord.standing ? null : famishedPrey(g, lord);
  const spot = rankSpot(lord, u.rank!.slot, u.rank!.n, t);
  // 届く獲物は斬る（列のまま。持ち場を離れて追わない）。長の狙いを先に、届かなければ自分を打ちに来た者を。
  // 囲む号令の間は、輪の持ち場に着いてから長の狙いを斬る（手前で斬り合うと回り込まない）。
  const atSpot = dist(u.x, u.y, spot.x, spot.y) < 8;
  const reach = (p: { x: number; y: number } | null) => !!p && dist(u.x, u.y, p.x, p.y) < USTATS.skeleton.range && reaches(g, u, p.x, p.y);
  const same = u.targetKind === lord.targetKind && (u.targetKind === 'body' || u.targetId === lord.targetId);
  const own = same ? null : famishedPrey(g, u); // 長の狙いと同じ者は、長の号令に従って打つ
  const hitLord = t && (lord.order !== 'surround' || atSpot) && reach(t);
  if (hitLord || reach(own)) {
    // 列のまま、ここで振る（ふつうの番人の処理に任せると、持ち場の測り方が長と違い、狙いを捨てて町の真ん中へ戻る）。
    const p = hitLord ? t! : own!;
    if (hitLord) { u.targetKind = lord.targetKind; u.targetId = lord.targetId; }
    u.moving = false;
    turnToward(u, p.x - u.x, p.y - u.y, dt);
    if (u.cooldown <= 0 && facingWithin(u, p.x - u.x, p.y - u.y, WIND_FACE)) { u.winding = true; u.attackT = 0; }
    return true;
  }
  const d = dist(u.x, u.y, spot.x, spot.y);
  if (d > 2) {
    const sp = speed * (lord.order === 'hold' ? 1.15 : 1.6) * dt, step = Math.min(sp, d); // 号令の間は駆ける
    u.moving = moveUndead(g, u, ((spot.x - u.x) / d) * step, ((spot.y - u.y) / d) * step);
  } else u.moving = false;
  // 動く間は列の向きを向く（獲物の方へ毎フレーム向き直らない。列の横や裏へ回れば、盾のない側を打てる）。
  faceTo(u, Math.cos(spot.face), Math.sin(spot.face));
  return true;
}

/** 道のりのうち、いちばん近い所の番号。 */
function nearestStop(path: { x: number; y: number }[], x: number, y: number): number {
  let best = 0, bd = Infinity;
  path.forEach((p, i) => { const d = dist(p.x, p.y, x, y); if (d < bd) { bd = d; best = i; } });
  return best;
}

/** 疫病の塊に打たれた主人公・住民は、盾で受けても感染しうる（病んだ亡骸に触れる。設計書 §51）。 */
function plagueTouch(g: Game, r: Resident | null | undefined, take = 1): void {
  if (r && r.alive && r.infectedDay == null && g.rng.chance(PLAGUE.infect * take)) Funeral.infect(g, r);
}

/** 疫病の塊の一撃を、主人公・NPC の騎士・住民のうち届く者に。arc は正面からの角度の幅（なければまわりすべて）。 */
function plagueStrike(g: Game, u: Undead, R: number, dmg: number, unblockable: boolean, arc?: number): { body: boolean; blocked: boolean } {
  const k = g.body;
  const inside = (x: number, y: number) => dist(u.x, u.y, x, y) < R && (arc == null || Math.abs(angleDiff(u.heading, Math.atan2(y - u.y, x - u.x))) < arc) && reaches(g, u, x, y);
  let body = false, blocked = false;
  if (preyBody(g, GROUND) && inside(k.x, k.y)) {
    body = true;
    blocked = !unblockable && k.blocking && Math.abs(angleDiff(k.facing, Math.atan2(u.y - k.y, u.x - k.x))) < 1.25;
    hurtBody(g, dmg, u.x, u.y, 1.6, u.kind, unblockable, false);
    const hero = Hero.heroOf(g);
    plagueTouch(g, hero, blocked ? 0.6 : 1);
  }
  for (const n of g.npcs) if (preyNpc(GROUND, n) && inside(n.x, n.y)) strikeNpc(g, u, n, dmg, 1.6);
  for (const r of g.residents) {
    if (!r.alive || r.inside != null || !preyResident(g, GROUND, r) || !inside(r.x, r.y)) continue;
    strikeResident(g, u, r, dmg, 1.6);
    plagueTouch(g, r);
  }
  return { body, blocked };
}

/**
 * 疫病の塊（設計書 §51）：運び積まれた亡骸が溶け合った塊。のろのろと寄り、近い者には膨らんでから腹の腕を伸ばして掴み、引き寄せる。
 * 離れた者には、落ちる影を見せてから跳んでのしかかり、輪の中をまとめて潰す（盾では受けられない）。のしかかった後は崩れて隙ができる。
 * 戦う間、膨れ屍を生む。打たれても受けても感染しうるので、避けるのが基本。剣で斬ると瘴気が漏れ、松明で焼けば漏れない（damageUndead）。
 */
function plagueBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  const k = g.body;
  u.anim += dt;
  u.moving = false;
  if (u.gasCd) u.gasCd = Math.max(0, u.gasCd - dt);
  if (u.armT) u.armT = Math.max(0, u.armT - dt);
  const dmg = USTATS.sourcelord.dmg * (u.power ?? 1);
  // のしかかる：影の予兆の後、その所へ落ちて輪の中を潰す。
  if ((u.slamT ?? 0) > 0) {
    u.slamT! -= dt;
    if (u.slamT! <= 0) {
      u.slamT = 0;
      const tx = u.slamX ?? u.x, ty = u.slamY ?? u.y;
      if (g.world.nav[g.world.cellOf(tx, ty)] === N_FREE && !wallBetween(g.world, u.x, u.y, tx, ty)) { u.x = tx; u.y = ty; }
      plagueStrike(g, u, PLAGUE.slamR, dmg * PLAGUE.slamMul, true);
      g.shake = Math.max(g.shake, 0.6);
      g.play('door_break', u.x, u.y, 0.9);
      g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 2, life: 0.8 });
      u.landT = PLAGUE.land;
      u.cooldown = PLAGUE.slamCd;
    }
    return;
  }
  // のしかかった後は崩れて、起き上がるまで動けない（打ち込める隙）。
  if ((u.landT ?? 0) > 0) { u.landT! -= dt; return; }
  // 腹の腕を伸ばす：膨らむ予兆の後、正面の者を掴んで引き寄せる。盾で受けると引き寄せられないが、病は移りうる。
  if ((u.grabT ?? 0) > 0) {
    u.grabT! -= dt;
    if (u.grabT! <= 0) {
      u.grabT = 0;
      u.armT = 0.45;
      g.play('claw', u.x, u.y, 1);
      const hit = plagueStrike(g, u, PLAGUE.grab + 8, dmg * PLAGUE.grabMul, false, 0.9);
      if (hit.body && !hit.blocked && !k.dead && !k.down) {
        const d = dist(u.x, u.y, k.x, k.y) || 1, pull = Math.min(PLAGUE.pull, Math.max(0, d - 16));
        moveFriendly(g, k, ((u.x - k.x) / d) * pull, ((u.y - k.y) / d) * pull);
      }
      u.cooldown = Math.max(u.cooldown, 1.0);
    }
    return;
  }
  const t = famishedPrey(g, u);
  // 戦う間、膨れ屍を生む（場所に繋がれた膨れ屍は、連れる数まで）。
  if (t && u.leash != null) {
    u.spawnT = (u.spawnT ?? PLAGUE.spawnFirst) - dt;
    if (u.spawnT <= 0) {
      u.spawnT = PLAGUE.spawnEvery;
      const n = g.undead.filter((o) => o.kind === 'bloated' && o.leash === u.leash && o.deadT <= 0 && o.burnT <= 0).length;
      if (n < PLAGUE.spawnMax) {
        // 引いた向きが塞がっていれば（亡骸の山・家の跡など）、向きを回して空いた所に生む（その回を空振りにしない）。
        const a0 = g.rng.range(0, Math.PI * 2);
        for (let i = 0; i < 8; i++) {
          const a = a0 + (i * Math.PI) / 4, x = u.x + Math.cos(a) * 26, y = u.y + Math.sin(a) * 18;
          if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) continue;
          const b = g.spawnUndead('bloated', x, y, u.leash);
          b.leash = u.leash;
          g.addFx({ kind: 'gas', x, y, z: 4, life: 1.2 });
          g.play('undead_groan', x, y, 1);
          break;
        }
      }
    }
  }
  if (guardBehaviour(g, u, dt, speed)) return;
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  faceTo(u, t.x - u.x, t.y - u.y);
  if (d < PLAGUE.grab && u.cooldown <= 0) { u.grabT = PLAGUE.grabWind; return; }
  if (d > PLAGUE.slamNear && d < PLAGUE.slamFar && u.cooldown <= 0 && clearLine(g, u.x, u.y, t.x, t.y)) {
    u.slamT = PLAGUE.slamWind; u.slamX = t.x; u.slamY = t.y;
    return;
  }
  // のろのろと寄る。
  if (d > PLAGUE.grab * 0.7) u.moving = moveUndead(g, u, ((t.x - u.x) / d) * speed * dt, ((t.y - u.y) / d) * speed * dt);
}

/** 骨の腕・撒いた骨が届く者を打つ（扇 arc を省くと輪）。 */
function boneStrike(g: Game, u: Undead, R: number, dmg: number, unblockable: boolean, arc?: number): void {
  const k = g.body;
  const inside = (x: number, y: number) => dist(u.x, u.y, x, y) < R && (arc == null || Math.abs(angleDiff(u.heading, Math.atan2(y - u.y, x - u.x))) < arc) && reaches(g, u, x, y);
  if (preyBody(g, GROUND) && inside(k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 1.6, u.kind, unblockable, false);
  for (const n of g.npcs) if (preyNpc(GROUND, n) && inside(n.x, n.y)) strikeNpc(g, u, n, dmg, 1.6);
  for (const r of g.residents) if (r.alive && r.inside == null && preyResident(g, GROUND, r) && inside(r.x, r.y)) strikeResident(g, u, r, dmg, 1.6);
}

/** 撒き散らした骨から、一度に立つ骸骨兵の数（場所の穢れが濃いほど多い。体の骨の量と戻る速さは変えない）。 */
export function spillCount(g: Game, u: Undead): number {
  const s = u.leash != null ? g.world.sites[u.leash] : undefined;
  const m = s ? miasmaOf(g, s) : 50;
  return Math.max(OSSUARY.min, Math.min(OSSUARY.max, Math.round(OSSUARY.min + ((m - 40) / 60) * (OSSUARY.max - OSSUARY.min))));
}

/** 骨を撒き散らす：まわりの輪の中を打ち（盾では受けられない）、撒いた骨の幾つかが骸骨兵に立ちはじめる。 */
function ossuarySpill(g: Game, u: Undead): void {
  boneStrike(g, u, OSSUARY.spillR, USTATS.sourcelord.dmg * (u.power ?? 1) * OSSUARY.spillMul, true);
  g.play('skeleton_rattle', u.x, u.y, 1.3);
  g.shake = Math.max(g.shake, 0.35);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + g.rng.range(-0.3, 0.3), d = g.rng.range(0.4, 0.9) * OSSUARY.spillR;
    g.addFx({ kind: 'dust', x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d * 0.8, z: 2, life: 0.8 });
  }
  if (u.leash == null) return;
  const alive = g.undead.filter((o) => o.heap === u.id && o.deadT <= 0 && o.burnT <= 0).length;
  const n = Math.min(spillCount(g, u), OSSUARY.cap - alive);
  for (let i = 0; i < n; i++) {
    for (let t = 0; t < 8; t++) {
      const a = g.rng.range(0, Math.PI * 2), d = g.rng.range(0.35, 0.85) * OSSUARY.spillR;
      const x = u.x + Math.cos(a) * d, y = u.y + Math.sin(a) * d;
      if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE || wallBetween(g.world, u.x, u.y, x, y)) continue;
      const o = g.spawnUndead('skeleton', x, y, u.leash);
      o.leash = u.leash;
      o.heap = u.id;
      // 散った骨が寄り集まって立つ間は動かない（その間は打てば崩れる。damageUndead）。
      o.heading = Math.atan2(y - u.y, x - u.x);
      o.rising = true;
      o.staggerT = o.emerge = OSSUARY.rise;
      o.emergeT = 0;
      break;
    }
  }
}

/** 剥がれた骨の時を進める：決まった間の後に主の方へ転がり戻り、戻りきると傷が癒える（よろめく間も進む）。 */
function ossuaryShed(g: Game, u: Undead, dt: number): void {
  const sh = u.shed!;
  for (let i = sh.length - 1; i >= 0; i--) {
    const b = sh[i];
    b.t -= dt;
    if (b.t > -OSSUARY.roll) continue;
    u.hp = Math.min(u.maxHp - (u.scar ?? 0), u.hp + b.amt);
    sh.splice(i, 1);
    g.play('bone_step', u.x, u.y, 0.6);
  }
}

/**
 * あふれた骨（設計書 §51）：墓所の納骨堂からあふれた骨が寄り集まった、大きな人の形。のろのろと寄り、近い者には骨の腕を振り上げて叩きつける（盾で受けられる）。
 * まわりに人がいると、身を縮めてから骨を撒き散らし、輪の中を打つ（盾では受けられない）。撒いた骨の幾つかは骸骨兵に立つ。
 * 火のない刃で斬ると骨が剥がれて落ち、しばらくすると転がり戻って傷が癒える。松明を持った手で打てば、剥がれた骨は焼けて戻らない（damageUndead）。
 */
function ossuaryBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  u.anim += dt;
  u.moving = false;
  if (u.spillCd) u.spillCd = Math.max(0, u.spillCd - dt);
  // 叩きつけた腕を地面に置いている間は動かず、ほかの技も出さない（打ち込める隙）。
  if (u.armT) { u.armT = Math.max(0, u.armT - dt); return; }
  // 骨の腕を叩きつける：振り上げた予兆の後、正面の扇の中を打つ。
  if ((u.slamT ?? 0) > 0) {
    u.slamT! -= dt;
    if (u.slamT! <= 0) {
      u.slamT = 0;
      u.armT = 0.5; // 叩きつけた腕を地面に置いた姿を見せる間（打ち込める隙）
      boneStrike(g, u, OSSUARY.slamR, USTATS.sourcelord.dmg * (u.power ?? 1) * OSSUARY.slamMul, false, OSSUARY.slamArc);
      g.play('door_break', u.x, u.y, 0.8);
      g.play('hit_bone', u.x, u.y, 1);
      g.shake = Math.max(g.shake, 0.3);
      g.addFx({ kind: 'dust', x: u.x + Math.cos(u.heading) * 26, y: u.y + Math.sin(u.heading) * 26, z: 2, life: 0.7 });
    }
    return;
  }
  if ((u.spillT ?? 0) > 0) {
    u.spillT! -= dt;
    if (u.spillT! <= 0) { u.spillT = 0; u.spillCd = OSSUARY.spillCd; ossuarySpill(g, u); }
    return;
  }
  if (guardBehaviour(g, u, dt, speed)) {
    // 狙う者がいなくなって持ち場に戻った：撒いた骨から立った骸骨兵のうち、手の空いた者は土に還る（戦いの後に残し続けない）。
    if (!u.moving) for (const o of g.undead) if (o.heap === u.id && o.deadT <= 0 && o.targetKind === 'none' && !o.emerge) o.deadT = 2.4;
    return;
  }
  const t = famishedPrey(g, u);
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  faceTo(u, t.x - u.x, t.y - u.y);
  if (!u.spillCd && d < OSSUARY.spillR * 0.8) { u.spillT = OSSUARY.spill; g.play('skeleton_rattle', u.x, u.y, 0.9); return; }
  if (d < OSSUARY.near) { if (u.cooldown <= 0) { u.slamT = OSSUARY.slam; u.cooldown = OSSUARY.slamCd; g.play('creak', u.x, u.y, 0.8); } return; }
  u.moving = moveUndead(g, u, ((t.x - u.x) / d) * speed * dt, ((t.y - u.y) / d) * speed * dt);
}

/** 首切り役人の場所の、杭の上に残った晒し首。 */
export function poleHeads(g: Game, siteId: number): Remains[] {
  return g.remains.filter((r) => r.head && r.site === siteId);
}

/** 首切り役人の振りかぶりの縮み（場所の穢れが濃いほど速く振る。設計書 §51 の、一騎打ちの主は自身が激しくなる）。 */
function headsmanHaste(g: Game, u: Undead): number {
  const s = u.leash != null ? g.world.sites[u.leash] : undefined;
  const m = s ? miasmaOf(g, s) : 50;
  return 1 - HEADSMAN.haste * Math.max(0, Math.min(1, (m - 40) / 60));
}

/** x, y が、首切り役人の場所の晒し首のどれかに見られているか。 */
export function headsWatch(g: Game, u: Undead, x: number, y: number): boolean {
  if (u.leash == null) return false;
  for (const r of g.remains) {
    if (!r.head || r.site !== u.leash || dist(r.x, r.y, x, y) >= HEADSMAN.see) continue;
    // 顔はモデルの +y、ワールドでは rot + π/2 の向き（刑場の杭の決め）。
    if (Math.abs(angleDiff(r.head.rot + Math.PI / 2, Math.atan2(y - r.y, x - r.x))) < HEADSMAN.seeArc) return true;
  }
  return false;
}

/** 大斧の一振り：正面の扇の中の者を打つ。盾で受けた時の息の減りの倍率は blockMul（大きいと盾ごと弾かれる）。弾くことはできない。 */
function headsmanStrike(g: Game, u: Undead, R: number, arc: number, dmg: number, blockMul: number): void {
  const k = g.body;
  const inside = (x: number, y: number) => dist(u.x, u.y, x, y) < R && Math.abs(angleDiff(u.heading, Math.atan2(y - u.y, x - u.x))) < arc && reaches(g, u, x, y);
  if (preyBody(g, GROUND) && inside(k.x, k.y)) hurtBody(g, dmg, u.x, u.y, blockMul, u.kind, false, false);
  for (const n of g.npcs) if (preyNpc(GROUND, n) && inside(n.x, n.y)) strikeNpc(g, u, n, dmg, blockMul);
  for (const r of g.residents) if (r.alive && r.inside == null && preyResident(g, GROUND, r) && inside(r.x, r.y)) strikeResident(g, u, r, dmg, blockMul);
}

/**
 * 首切り役人（設計書 §51）：首を刎ねられた役人が、首の代わりに山羊の頭蓋を載せている。手下を連れない一騎打ち。
 * 首の高さを横に薙ぐ一撃は、盾で受けると盾ごと弾かれ（息が尽きてよろめく）、そこへ振り下ろしが来る。回避でくぐるのが正しい。
 * 正面からの一撃は大斧の刃と柄で受けてほとんど通さず（damageUndead）、背や横、振り終えた隙なら通る。
 * 刑場の杭の晒し首に見られている者へはすぐ向き直り、見られていなければゆっくりとしか向き直れない（首を下ろすと背を取れる）。
 */
function headsmanBehaviour(g: Game, u: Undead, dt: number, speed: number): void {
  u.anim += dt;
  u.moving = false;
  // 振り終えた隙：大斧を戻す間は動かず、向きも変えない。
  if (u.openT) { u.openT = Math.max(0, u.openT - dt); return; }
  const dmg = USTATS.sourcelord.dmg * (u.power ?? 1), k = g.body;
  if ((u.sweepT ?? 0) > 0) {
    u.sweepT! -= dt;
    if (u.sweepT! > 0) return;
    u.sweepT = 0;
    const held = k.blocking;
    u.lastSwing = 'sweep';
    headsmanStrike(g, u, HEADSMAN.sweepR, HEADSMAN.sweepArc, dmg * HEADSMAN.sweepMul, 60);
    g.play('swing', u.x, u.y, 1.4);
    // 首の高さに大斧が通った弧と、届く縁に土埃を残す（右から左へ振り抜くので、太くなる先は向きの左）。
    g.addFx({ kind: 'sweep', x: u.x, y: u.y, z: 14, life: 0.6, angle: u.heading, r: HEADSMAN.sweepR - 4, span: -HEADSMAN.sweepArc * 2 });
    for (const k of [-0.75, 0, 0.75]) {
      const a = u.heading + k * HEADSMAN.sweepArc;
      g.addFx({ kind: 'dust', x: u.x + Math.cos(a) * (HEADSMAN.sweepR - 6), y: u.y + Math.sin(a) * (HEADSMAN.sweepR - 6), z: 3, life: 0.7 });
    }
    g.shake = Math.max(g.shake, 0.12);
    // 盾ごと弾かれてよろめいた者へは、間を置かずに振り下ろす。
    if (held && !k.blocking && k.action === 'stagger') { u.chopT = HEADSMAN.chop * HEADSMAN.follow * headsmanHaste(g, u); return; }
    u.openT = HEADSMAN.open;
    return;
  }
  if ((u.chopT ?? 0) > 0) {
    u.chopT! -= dt;
    if (u.chopT! > 0) return;
    u.chopT = 0;
    u.lastSwing = 'chop';
    headsmanStrike(g, u, HEADSMAN.chopR, HEADSMAN.chopArc, dmg * HEADSMAN.chopMul, 1.6);
    g.play('door_break', u.x, u.y, 0.7);
    // 大斧が地に食い込む所：土くれと火花が弾け、地面が割れて、しばらく割れ目が残る。
    const hx = u.x + Math.cos(u.heading) * HEADSMAN.chopLand, hy = u.y + Math.sin(u.heading) * HEADSMAN.chopLand;
    g.shake = Math.max(g.shake, 0.4);
    g.addFx({ kind: 'impact', x: hx, y: hy, z: 2, life: 0.9, angle: u.heading + Math.PI, style: 'blunt', big: true });
    g.addFx({ kind: 'crack', x: hx, y: hy, z: 0, life: 3.5, angle: u.heading });
    for (const k of [-1, 0, 1]) g.addFx({ kind: 'chips', x: hx, y: hy, z: 1, life: 0.8, color: 'soil', angle: u.heading + Math.PI + k * 1.1 });
    g.addFx({ kind: 'dust', x: hx, y: hy, z: 2, life: 1.1 });
    u.openT = HEADSMAN.open;
    return;
  }
  if (guardBehaviour(g, u, dt, speed)) return;
  const t = famishedPrey(g, u);
  if (!t) return;
  const d = dist(u.x, u.y, t.x, t.y);
  // 向き直る：晒し首に見られている者へはすぐ、見られていなければゆっくり。
  const want = Math.atan2(t.y - u.y, t.x - u.x), gap = angleDiff(u.heading, want);
  const rate = (headsWatch(g, u, t.x, t.y) ? HEADSMAN.turnSeen : HEADSMAN.turnBlind) * dt;
  u.heading += Math.max(-rate, Math.min(rate, gap));
  const facing = Math.abs(angleDiff(u.heading, want)) < 0.45;
  if (d < HEADSMAN.near) {
    if (facing && u.cooldown <= 0) {
      // 首の高さを横に薙ぐのが主の技。寄りすぎた者へは振り下ろす。
      const haste = headsmanHaste(g, u);
      if (d > HEADSMAN.chopR * 0.6) { u.sweepT = HEADSMAN.sweep * haste; g.play('creak', u.x, u.y, 0.7); }
      else { u.chopT = HEADSMAN.chop * haste; g.play('creak', u.x, u.y, 0.6); }
      u.cooldown = HEADSMAN.cd;
    }
    return;
  }
  // 歩むのは向いている方へだけ（横へは寄らない）：向き直りきるまでは、その場で向きを変える。
  if (Math.abs(gap) < 1.0) u.moving = moveUndead(g, u, Math.cos(u.heading) * speed * dt, Math.sin(u.heading) * speed * dt);
}

/** 屍馬：古戦場と農地から来る群れの、屍者の枠の 8%。6 日目から。一つの群れに三体まで（設計書 §28）。 */
export function promoteHorse(g: Game, raid: { horses?: number }, site: { biome?: number }, age: number, kind: UndeadKind): UndeadKind {
  if (kind !== 'zombie' || age < 6 || (raid.horses ?? 0) >= 3) return kind;
  if (site.biome !== B_BATTLE && site.biome !== B_FARM) return kind;
  if (!g.rng.chance(0.08)) return kind;
  raid.horses = (raid.horses ?? 0) + 1;
  return 'horse';
}

/** a から b までの間がひらけているか（建物・柵・物・水に遮られていない）。 */
function clearLine(g: Game, ax: number, ay: number, bx: number, by: number): boolean {
  const d = dist(ax, ay, bx, by), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) return false;
  }
  return true;
}

/** 屍馬の突進の的（主人公か住民）。 */
function chargeTarget(g: Game, u: Undead): { x: number; y: number } | null {
  if (u.targetKind === 'body' && preyBody(g, GROUND)) return g.body;
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (r && preyResident(g, GROUND, r)) return r; // 登り切った者には地上から届かない
  }
  return null;
}

/** 屍馬の嘶き・突進・息を整える間を動かす。ふつうの歩き方をさせないなら true。 */
function horseBehaviour(g: Game, u: Undead, dt: number): boolean {
  u.chargeCd = Math.max(0, (u.chargeCd ?? 0) - dt);
  if ((u.restT ?? 0) > 0) { u.restT! -= dt; u.moving = false; return true; }
  if ((u.rearT ?? 0) > 0) {
    // 前足を上げて嘶く：予兆の間に的の方を向き、終わった時の向きへまっすぐ走る。
    const t = chargeTarget(g, u);
    if (t) { faceTo(u, t.x - u.x, t.y - u.y); const l = dist(u.x, u.y, t.x, t.y) || 1; u.dashX = (t.x - u.x) / l; u.dashY = (t.y - u.y) / l; }
    u.rearT! -= dt;
    u.moving = false;
    if (u.rearT! <= 0) { u.dashT = CHARGE.time; g.play('door_break', u.x, u.y, 0.4); }
    return true;
  }
  if ((u.dashT ?? 0) > 0) {
    u.dashT! -= dt;
    u.moving = true;
    u.anim += dt * 2;
    const step = USTATS.horse.speed * CHARGE.speed * dt * (u.rally ? RALLY.speed : 1);
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0;
    // 当たる：通り道の主人公・住民に重い一撃（一度だけで止まる）。
    if (chargeHit(g, u)) { u.dashT = 0; u.restT = CHARGE.rest; u.chargeCd = CHARGE.cd; return true; }
    const nx = u.x + dx * (step + 4), ny = u.y + dy * (step + 4);
    const k = g.world.cellOf(nx, ny);
    if (g.world.nav[k] !== N_FREE) {
      // 突っ込む：柵・石壁・建物なら大きな傷を与え、自分も倒れて起き上がれない。物や水なら止まるだけ。
      const b = g.building(g.world.navOwner[k]);
      if (b && isStanding(b)) {
        // 家・聖堂を破ったら、中の者を外へ出す（ほかの破る処理と同じ）。
        if (damageBuilding(g, b, CHARGE.wallDmg) && b.occupants.length) evacuate(g, b);
        u.staggerT = CHARGE.down;
        g.play('wall_hit', u.x, u.y, 1.2);
        g.addFx({ kind: 'dust', x: nx, y: ny, z: 8, life: 0.8 });
        g.shake = Math.max(g.shake, 0.25);
      } else u.restT = CHARGE.rest;
      u.dashT = 0;
      u.chargeCd = CHARGE.cd;
      return true;
    }
    u.x = nx - dx * 4; u.y = ny - dy * 4;
    if (u.dashT! <= 0) { u.restT = CHARGE.rest; u.chargeCd = CHARGE.cd; }
    return true;
  }
  // 歩いている：ひらけた所で獲物との間が 60〜140 なら、嘶いて突進の構えに入る。
  if (u.chargeCd! > 0 || u.leash != null) return false;
  const t = chargeTarget(g, u);
  if (!t) return false;
  const d = dist(u.x, u.y, t.x, t.y);
  if (d < CHARGE.min || d > CHARGE.max || !clearLine(g, u.x, u.y, t.x, t.y)) return false;
  u.rearT = CHARGE.rear;
  u.winding = false;
  g.play('undead_groan', u.x, u.y, 1.3); // 嘶き
  return true;
}

/** 突進が誰かに当たったか。当たれば傷を与え、住民ははね飛ばす。 */
function chargeHit(g: Game, u: Undead): boolean {
  const dmg = USTATS.horse.dmg * CHARGE.dmgMul * (u.power ?? 1) * (u.rally ? RALLY.dmg : 1);
  const k = g.body;
  if (preyBody(g, GROUND) && dist(u.x, u.y, k.x, k.y) < CHARGE.hit && reaches(g, u, k.x, k.y)) {
    if (k.invulnT > 0) return false; // 回避の最中はすり抜ける
    hurtBody(g, dmg, u.x, u.y, CHARGE.blockMul, u.kind);
    return true;
  }
  for (const r of g.residents) {
    if (dist(u.x, u.y, r.x, r.y) >= CHARGE.hit || !preyResident(g, GROUND, r) || !reaches(g, u, r.x, r.y)) continue;
    if (dodgeSafe(r.dodge)) continue; // 跳んでいる最中はすり抜ける（主人公と同じ）
    strikeResident(g, u, r, dmg, CHARGE.blockMul);
    // はね飛ばす（通れる所までだけ）。手前から一歩ずつ進め、柵や建物に当たったらそこで止める（向こうへ飛び越さない）。
    const dx = u.dashX ?? 0, dy = u.dashY ?? 0;
    const x0 = r.x, y0 = r.y;
    for (let s = 4; s <= CHARGE.knock; s += 4) {
      const x = x0 + dx * s, y = y0 + dy * s;
      if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) break;
      r.x = x; r.y = y;
    }
    return true;
  }
  for (const n of g.npcs) if (preyNpc(GROUND, n) && !dodgeSafe(n.dodge) && dist(u.x, u.y, n.x, n.y) < CHARGE.hit && reaches(g, u, n.x, n.y)) { strikeNpc(g, u, n, dmg, CHARGE.blockMul); return true; }
  return false;
}

/** 場所と集落の間の森の木のそば（吊られ屍・枝絡みが待つ所）。なければ null。 */
export function treeOnRoute(g: Game, s: { x: number; y: number }, st: { x: number; y: number }): { x: number; y: number } | null {
  const f = g.rng.range(0.35, 0.7);
  const px = s.x + (st.x - s.x) * f, py = s.y + (st.y - s.y) * f;
  const tree = g.world.props.find((p) => p.kind === 'tree' && !p.hidden && p.amount > 0 && Math.abs(p.x - px) < 140 && Math.abs(p.y - py) < 140);
  if (!tree || g.world.nav[g.world.cellOf(tree.x + 10, tree.y + 6)] !== N_FREE) return null;
  return { x: tree.x + 10, y: tree.y + 6 };
}

/** 吊られ屍にするか：深い森から来る群れの、屍者の枠の 2 割。吊る木がなければ屍者のまま（null）。 */
export function hangSpot(g: Game, site: { x: number; y: number; biome?: number }, st: { x: number; y: number }): { x: number; y: number } | null {
  if (site.biome !== B_FOREST || !g.rng.chance(0.2)) return null;
  return treeOnRoute(g, site, st);
}

/** 吊られ屍の吊られている間：真下近くに誰かが来たら、きしむ予兆の後に落ちる。 */
function hangBehaviour(g: Game, u: Undead, dt: number): void {
  u.moving = false;
  u.anim += dt;
  if (u.dropT != null && u.dropT > 0) {
    u.dropT -= dt;
    if (g.rng.chance(dt * 10)) g.addFx({ kind: 'dust', x: u.x + g.rng.range(-4, 4), y: u.y, z: 30, life: 0.5 });
    if (u.dropT <= 0) drop(g, u);
    return;
  }
  const k = g.body;
  const near = (x: number, y: number) => Math.abs(x - u.x) < HANG.r && dist(x, y, u.x, u.y) < HANG.r;
  const someone = (preyBody(g, GROUND) && near(k.x, k.y))
    || g.residents.some((r) => near(r.x, r.y) && preyResident(g, GROUND, r))
    || g.npcs.some((n) => preyNpc(GROUND, n) && near(n.x, n.y));
  if (!someone) return;
  u.dropT = HANG.warn;
  g.play('creak', u.x, u.y, 0.4); // 縄がきしむ（予兆は音と、枝から落ちる土で見せる）
}

/** 落ちる：落ちた所の者に重い一撃。誰にも当たらなければ、しばらく起き上がれない。 */
export function drop(g: Game, u: Undead): void {
  u.hang = false;
  u.dropT = 0;
  const st = USTATS[u.kind];
  const dmg = st.dmg * HANG.dmgMul * (u.power ?? 1);
  let hit = false;
  const k = g.body;
  const under = (x: number, y: number) => dist(x, y, u.x, u.y) < HANG.hit;
  if (preyBody(g, GROUND) && under(k.x, k.y) && k.invulnT <= 0) { hurtBody(g, dmg, u.x, u.y - 1, 1, u.kind, false, false, u); hit = true; } // 上から落ちてくるので、盾で受けられても弾き返せない（§44）。血は落ちてきた者から離れる向きへ（真下なら向きがない）
  for (const r of g.residents) {
    if (!under(r.x, r.y) || !preyResident(g, GROUND, r) || dodgeSafe(r.dodge)) continue;
    strikeResident(g, u, r, dmg); // 上から落ちてくるので弾けない（予兆で弾くとは決めない）
    hit = true;
  }
  for (const n of g.npcs) if (preyNpc(GROUND, n) && under(n.x, n.y) && !dodgeSafe(n.dodge)) { strikeNpc(g, u, n, dmg); hit = true; }
  g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 4, life: 0.7 });
  g.play('door_break', u.x, u.y, 0.5);
  if (!hit) {
    u.staggerT = HANG.missDown; // 外れた：地に叩きつけられて起き上がれない（崩れた姿勢でもがく）
  }
  chooseTarget(g, u);
}

/** 主（祭壇の主・特別な場所の主・屍騎士のような一体きりの者）は旗で勢いづかない。 */
function rallyable(u: Undead): boolean {
  return u.kind !== 'sourcelord' && u.kind !== 'deadknight' && !u.boss && u.leash == null;
}

/** 旗のまわりのアンデッドに、勢いづいているかのフラグを付け直す（設計書 §28）。 */
export function updateRally(g: Game): void {
  const banners = g.undead.filter((u) => u.kind === 'banner' && u.deadT <= 0 && u.burnT <= 0 && u.hp > 0);
  for (const u of g.undead) {
    u.rally = banners.length > 0 && u.deadT <= 0 && u.burnT <= 0 && rallyable(u) && nearBanner(u, banners);
  }
}

function nearBanner(u: Undead, banners: Undead[]): boolean {
  for (const b of banners) {
    if (b !== u && Math.abs(b.x - u.x) < RALLY.r && dist(b.x, b.y, u.x, u.y) < RALLY.r) return true;
  }
  return false;
}

/** 旗持ちの骸骨の歩き方：主人公が近ければ下がる。仲間より集落に近ければ、仲間が追い越すまで待つ。動いた（止まった）なら true。 */
function bannerHold(g: Game, u: Undead, dt: number, speed: number): boolean {
  const k = g.body;
  if (preyBody(g, NEAR) && dist(u.x, u.y, k.x, k.y) < RALLY.flee) {
    const dx = u.x - k.x, dy = u.y - k.y, l = Math.hypot(dx, dy) || 1;
    moveUndead(g, u, (dx / l) * speed * dt, (dy / l) * speed * dt);
    faceTo(u, k.x - u.x, k.y - u.y);
    u.moving = true;
    u.anim += dt;
    return true;
  }
  const st = g.settlement(u.sid);
  if (!st || st.fallen) return false;
  let lead = Infinity;
  for (const o of g.undead) {
    if (o === u || o.kind === 'banner' || o.deadT > 0 || o.burnT > 0 || o.sid !== u.sid) continue;
    if (Math.abs(o.x - u.x) > 300 || Math.abs(o.y - u.y) > 300) continue;
    lead = Math.min(lead, dist(o.x, o.y, st.x, st.y));
  }
  if (lead === Infinity) return false; // 仲間がいなければ、ふつうに進む
  if (dist(u.x, u.y, st.x, st.y) < lead + RALLY.keepBack) {
    u.moving = false;
    faceTo(u, st.x - u.x, st.y - u.y);
    return true;
  }
  return false;
}

// 枝絡みの時だけ探索する。更新ループの全員分、コールバック用に u を保持しないようにする。
function preyNearLurker(g: Game, u: Undead): boolean {
  return (preyBody(g, NEAR) && dist(u.x, u.y, g.body.x, g.body.y) < 70)
    || g.residents.some((r) => Math.abs(r.x - u.x) < 70 && preyResident(g, NEAR, r) && dist(r.x, r.y, u.x, u.y) < 70);
}

export function update(g: Game, dt: number): void {
  updateRally(g);
  updateSpawning(g, dt);
  updateCrows(g, dt);
  const entries = DEV && g.onCapture ? watchEntries(g) : null; // 昼の撮影や大群の日の夕暮れにも、門から入り込む
  const k = g.body;
  for (const u of g.undead) {
    // 打たれた光と押し戻しは、倒れた後も続ける（止めの一撃でも亡骸が打たれた向きへ滑り、光は引く。§38）。
    u.hurtT = Math.max(0, u.hurtT - dt);
    // 押し戻し：残りの多くを始めの数フレームで滑り、0.2 秒ほどで止まる。
    // 這い出している者は、まだ土の中にいるので押し戻されない（土ごと地面を滑って見える）。
    if (u.emerge && u.hp > 0) { delete u.kbX; delete u.kbY; }
    if (u.kbX != null || u.kbY != null) {
      const f = 1 - Math.exp(-dt * 22), mx = (u.kbX ?? 0) * f, my = (u.kbY ?? 0) * f;
      moveUndead(g, u, mx, my);
      u.kbX = (u.kbX ?? 0) - mx; u.kbY = (u.kbY ?? 0) - my;
      if (Math.abs(u.kbX) + Math.abs(u.kbY) < 0.15) { delete u.kbX; delete u.kbY; }
    }
    if (u.deadT > 0) {
      u.deadT += dt;
      continue;
    }
    u.cooldown = Math.max(0, u.cooldown - dt);
    // 墓虫は夜明けに土に潜って消える（焼け崩れない）。
    if (u.burnT > 0 && (u.kind === 'beetle' || u.wander)) { g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 1, life: 0.6 }); u.deadT = 3; continue; }
    if (u.burnT > 0) {
      u.burnT += dt;
      if (g.rng.chance(dt * 6)) g.addFx({ kind: 'burn', x: u.x + g.rng.range(-5, 5), y: u.y, z: g.rng.range(0, 16), life: 0.8 });
      if (u.burnT > 1.6 + (u.id % 7) * 0.3) kill(g, u, false);
      continue;
    }
    // 柵・石壁・閉じた門の上に立っている者（建つ・直す時にそこにいた）は、柵の外の空いたマスへ置き直す（直した柵が、内へ入る
    // 抜け道にならないように。立っている壁を目の前の壁と見てかじり始めないように）。跳び越えている人狼と、這い出している者は除く。
    // 外に空いたマスがなければ、いつもの動きに任せる（内へは踏み出さない。moveUndead）。
    if (!WALL_SKIP[u.kind] && !u.hang && !u.emerge && !((u.hopT ?? 0) > 0) && footOnWall(g, u)) {
      const k = offWallCell(g, u);
      if (k >= 0) { const c = cellCenter(k); u.x = c.x; u.y = c.y; u.winding = false; }
    }
    // 屍喰い鴉：亡骸に群がり、近づく者に急降下する。斬られると散り、亡骸が弔われると飛び去る。
    if (u.kind === 'crow') { crowBehaviour(g, u, dt); continue; }
    // 墓虫：近くの者には噛みつき、そうでなければ一番近い建物に取りついてかじる。
    if (u.kind === 'beetle' && u.staggerT <= 0) { beetleBehaviour(g, u, dt); continue; }
    // 穢れの樹：動かず、根の届く所に来た者の足元へ根を突き出す。
    if (u.kind === 'tree') { u.staggerT = 0; treeBehaviour(g, u, dt); continue; }
    // 弔い鐘：動かず、ときどき鳴って地面から屍者を呼び寄せる。
    if (u.kind === 'bell') { u.staggerT = 0; bellBehaviour(g, u, dt); continue; }
    // 死者の荷車：引き手に引かれて柵の外まで来て、亡骸を降ろす。自分では攻撃しない。
    if (u.kind === 'cart') { if (u.staggerT > 0) u.staggerT = 0; cartBehaviour(g, u, dt); continue; }
    // よろめいた獣は押し倒していた者を放す（よろめく間は famishedBehaviour が呼ばれず、主人公が起き上がれなくなる）。
    if (u.shed?.length) ossuaryShed(g, u, dt);
    if (u.staggerT > 0 && u.pin) unpin(g, u);
    if (u.staggerT > 0 && u.form === 'rider' && (u.dashT || u.rearT || u.stompT)) u.dashT = u.rearT = u.stompT = 0; // よろめいた騎手は突進と踏みつけをやめる
    if (u.staggerT > 0 && u.shoutT) u.shoutT = 0; // よろめいた守りの長は角笛をやめる
    if (u.staggerT > 0 && u.form === 'headsman' && (u.sweepT || u.chopT || u.openT)) u.sweepT = u.chopT = u.openT = 0; // よろめいた役人は振るのをやめる
    if (u.staggerT > 0 && u.form === 'ossuary' && (u.slamT || u.spillT || u.armT)) { if (u.spillT) u.spillCd = Math.max(u.spillCd ?? 0, OSSUARY.spillCd * 0.5); u.slamT = u.spillT = u.armT = 0; } // よろめいた骨は叩きつけも撒くのもやめる（撒くのは立ち直ってすぐには繰り返さない）
    if (u.staggerT > 0 && (u.bashT || u.heaveT)) { u.bashT = 0; if (u.heaveT) { u.heaveT = 0; u.heaveCd = Math.max(u.heaveCd ?? 0, TOLLER.tollCd * 0.5); } } // よろめいた鐘は横打ちも鳴らすのもやめる
    if (u.staggerT > 0) {
      if (u.emerge) {
        // 這い出しは、打たれてよろめいても止まらず戻らずに進む（よろめきで止まる・戻ると、土の中へ沈み直して見える）。
        const t0 = u.emergeT ?? 0, t1 = t0 + dt;
        if (u.heap == null) SPRAY_AT.forEach((at, i) => { if (t0 < at * u.emerge! && t1 >= at * u.emerge!) soilSpray(g, u, i + 1); }); // 撒かれた骨は地面の上から立つ
        if (t1 < u.emerge) { u.emergeT = t1; u.staggerT = Math.max(u.staggerT - dt, u.emerge - t1); continue; }
        u.rising = u.emerge = u.emergeT = undefined;
        // 這い出す間に構えを崩された者は、崩された時のよろめきの残りを続ける（立ち直る時の構えは、ふつうに崩された時と同じ）。
        if (u.staggerT - dt > 0) { u.staggerT -= dt; continue; }
        // 這い出しきった：土の中で構えは減らない。弾かれていれば弾かれる前の構え、崩されていれば半ばに戻る。
        u.staggerT = 0;
        u.guard = u.parryGuard ?? (u.guard > 0 ? u.guard : u.maxGuard * 0.5);
        u.parryGuard = undefined;
        continue;
      }
      u.staggerT -= dt;
      if (u.staggerT <= 0) {
        // 空の鎧は立ち直ると構えも戻る。弾かれてよろめいた者は、弾かれる前の構えに戻る（§44）。
        u.guard = u.parryGuard != null ? u.parryGuard : u.kind === 'armor' ? (u.guard > 0 ? u.guard : u.maxGuard) : u.maxGuard * 0.5;
        u.parryGuard = undefined;
        u.rising = undefined;
      }
      continue;
    }
    if ((u.kind === 'skeleton' || u.kind === 'deadknight' || u.boss) && u.maxGuard > 0 && u.guard < u.maxGuard) u.guard = Math.min(u.maxGuard, u.guard + dt * 6);
    // 枝絡み：誰かが近づくまで木の間に潜む。
    if (u.lurk) {
      if (!preyNearLurker(g, u)) { u.moving = false; continue; }
      u.lurk = false;
      // 木の間から飛び出す：土埃とうめき声で見せる（文字では書かない）。
      g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 8, life: 0.6 });
      g.addFx({ kind: 'dust', x: u.x + 6, y: u.y - 2, z: 14, life: 0.5 });
      g.play('undead_groan', u.x, u.y, 1.1);
      chooseTarget(g, u);
    }

    // 吊られ屍：吊られている間は動かず、真下に誰かが来たら落ちてくる。
    if (u.hang) { hangBehaviour(g, u, dt); continue; }
    // 屍馬：嘶き・突進・息を整える間は、ふつうの歩き方をしない。
    if (u.kind === 'horse' && horseBehaviour(g, u, dt)) continue;
    // 沼では屍者も足を取られる（死霊は浮いているので遅くならない）。
    let speed = USTATS[u.kind].speed * (u.spd ?? 1) * (u.kind === 'wraith' ? 1 : g.world.walkMul(u.x, u.y));
    if (u.rally) speed *= RALLY.speed;
    // 昼も残ったさまよう死者は、日の下で鈍る（§53）。
    if (u.wander && !g.night) speed *= Wander.DAY_SPEED;
    // 屍犬：群れで回り込み、身を沈めて飛びかかる。火を怖がり、群れが半分倒れると逃げる。
    // 群れの動き（回り込む・跳ぶ・火から退く・逃げる）に移ったら、ふつうの攻撃の構え（建物をかじる時など）は解く
    //   （構えた姿のまま走らず、後で古い的へ打ちかからないように）。
    if (u.kind === 'dog' && dogBehaviour(g, u, dt, speed)) { u.winding = false; continue; }
    // 人狼：一人でいる者を狙い、柵を跳び越え、一撃離脱で裂く。傷を負うと闇へ退いて癒える。
    if (u.kind === 'werewolf') { wolfBehaviour(g, u, dt, speed); continue; }
    // 旗持ちの骸骨は前に出ず、仲間の後ろに付く。主人公が近づくと下がる。
    //   下がる・待つ間は、打ちかかる構えを解く（構えた姿のまま下がらないように）。
    if (u.kind === 'banner' && u.leash == null && bannerHold(g, u, dt, speed)) { u.winding = false; continue; }
    // 死霊は灯りの近くで弱る。
    if (u.kind === 'wraith') {
      const light = lightAt(g, u.x, u.y);
      if (light > 0.15) {
        speed *= 1 - 0.55 * light;
        u.hp -= 7 * light * dt;
        if (g.rng.chance(dt * 3 * light)) g.addFx({ kind: 'burn', x: u.x, y: u.y, z: 14, life: 0.6 });
        if (u.hp <= 0) { kill(g, u, true); continue; }
      }
    }
    // 凍え屍は火に弱い（設計書 §19）。
    if (u.variant === 'frost') {
      const light = lightAt(g, u.x, u.y);
      if (light > 0.3) {
        u.hp -= 4 * light * dt;
        speed *= 1 - 0.3 * light;
        if (g.rng.chance(dt * 2 * light)) g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 12, life: 0.4 });
        if (u.hp <= 0) { kill(g, u, true); continue; }
      }
    }

    // 攻撃の予備動作。
    if (u.winding) {
      u.attackT += dt;
      if (u.attackT >= USTATS[u.kind].wind) resolveAttack(g, u);
      continue;
    }

    // 標的を選ぶ。
    u.anim += dt;
    if (Math.floor(u.anim * 2) !== Math.floor((u.anim - dt) * 2)) chooseTarget(g, u);
    if (u.form === 'famished') { famishedBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'plague') { plagueBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'rider') { riderBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'toller') { tollerBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'ossuary') { ossuaryBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'headsman') { headsmanBehaviour(g, u, dt, speed); continue; }
    if (u.form === 'warden' && wardenBehaviour(g, u, dt, speed)) continue;
    if (u.rank && rankBehaviour(g, u, dt, speed)) continue;
    if (u.leash != null || u.anchor) {
      // 祭壇の主：体力が半分を切ったら配下を呼ぶ。
      if (u.kind === 'sourcelord' && !u.summoned && u.hp < u.maxHp * 0.5) { u.summoned = true; summonMinions(g, u); }
      if (guardBehaviour(g, u, dt, speed)) continue;
    }

    let tx: number | null = null, ty: number | null = null, inRange = false;
    if (u.targetKind === 'body' && preyBody(g, reachOf(u.kind))) {
      tx = k.x; ty = k.y;
      inRange = dist(u.x, u.y, k.x, k.y) < USTATS[u.kind].range && reaches(g, u, k.x, k.y);
    } else if (u.targetKind === 'npc') {
      const n = g.npc(u.targetId);
      if (n && preyNpc(GROUND, n)) {
        tx = n.x; ty = n.y;
        inRange = dist(u.x, u.y, n.x, n.y) < USTATS[u.kind].range && reaches(g, u, n.x, n.y);
      } else u.targetKind = 'none';
    } else if (u.targetKind === 'resident') {
      const r = g.resident(u.targetId);
      if (r && r.alive) {
        if (r.inside != null) {
          const b = g.building(r.inside);
          if (b) { tx = b.doorX; ty = b.doorY; inRange = dist(u.x, u.y, b.doorX, b.doorY) < 16; }
        } else if (!preyResident(g, reachOf(u.kind), r)) {
          // 高い所に登り切った者には地上から届かないので、狙いを捨てて選び直す（§36）。
          u.targetKind = 'none';
        } else {
          tx = r.x; ty = r.y;
          inRange = dist(u.x, u.y, r.x, r.y) < USTATS[u.kind].range && reaches(g, u, r.x, r.y);
        }
      } else u.targetKind = 'none';
    } else if (u.targetKind === 'building') {
      const b = g.building(u.targetId);
      if (b && isStanding(b)) {
        const d = buildingDist(u.x, u.y, b);
        inRange = d < 12;
        if (!inRange) {
          tx = isLine(b.type) ? b.x : b.doorX;
          ty = isLine(b.type) ? b.y : b.doorY;
        }
      } else u.targetKind = 'none';
    }

    // 振りかぶるのは、狙う者の方へ向き直ってから（背を向けたまま振り始めて一瞬で振り向くと、遅い向き直りが意味を失う）。
    if (inRange && u.cooldown <= 0 && (tx == null || ty == null || facingWithin(u, tx - u.x, ty - u.y, WIND_FACE))) {
      u.winding = true;
      u.attackT = 0;
      u.moving = false;
      if (tx != null && ty != null) {
        faceTo(u, tx - u.x, ty - u.y);
        u.sweepA = Math.atan2(ty - u.y, tx - u.x);
      }
      if (u.kind === 'sourcelord') g.play('swing', u.x, u.y, 0.4);
      continue;
    }
    // 間合いの中で次の一撃を待つ間も、狙う者の方へ向き直る（描く向きと盾の向き）。向き直る速さは種類ごと（USTATS.turn）で、
    // 回り込まれると、向き直るまでの間は盾のない側を打たれる。
    if (inRange) { u.moving = false; if (tx != null && ty != null) turnToward(u, tx - u.x, ty - u.y, dt); continue; }
    // 荷車の引き手：轅に繋がれているので、自分では歩かない（荷車が動かす）。
    if (u.hitch != null && hitchedTo(g, u)) continue;

    // 移動。
    let mx = 0, my = 0, onFlow = false;
    let chasing = false;
    if (tx != null && ty != null && (u.kind === 'wraith' || dist(u.x, u.y, tx, ty) < 160)) {
      const via = u.kind !== 'wraith' && u.targetKind !== 'building' && (u.stuckT > 0 || g.undeadPaths?.has(u))
        ? detour(g, u, tx, ty, speed * dt) : null;
      if (via || u.stuckT < 1.2) {
        mx = (via?.x ?? tx) - u.x; my = (via?.y ?? ty) - u.y;
        chasing = true;
      }
    }
    if (!chasing) {
      const st = g.settlement(u.sid);
      const flow = st && !st.fallen ? flowOf(g, st.id) : undefined;
      const nk = flow ? flow.next(g.world, u.x, u.y) : -1;
      if (nk >= 0) {
        const c = cellCenter(nk);
        mx = c.x - u.x; my = c.y - u.y;
        onFlow = true;
      } else if (st && !st.fallen && (!flow || flow.costAt(g.world, u.x, u.y) >= 1e9)) {
        // フローフィールドの外（まだ遠い・計算前）：集落へまっすぐ向かう。
        mx = st.x - u.x; my = st.y - u.y;
      } else {
        // フローフィールドの終点：扉の前。近くの建物を叩く。
        const b = nearestTargetBuilding(g, u);
        if (b) { u.targetKind = 'building'; u.targetId = b.id; }
      }
    }
    const l = Math.hypot(mx, my);
    // 獲物を追う者は、向きを USTATS.turn の速さで変え、行く先から大きく外れて向いている間は足を緩める
    // （背後へ跳んだ獲物を追う時に、背を向けたまま後ろ歩きで寄らず、向き直ってから歩き出す）。
    const pace = chasing && l > 0.5 ? turnToward(u, mx, my, dt) : 1;
    if (l > 0.5 && pace < TURN_STILL) { u.moving = false; }
    else if (l > 0.5) {
      const sx = (mx / l) * speed * pace * dt, sy = (my / l) * speed * pace * dt;
      const moved = moveUndead(g, u, sx, sy);
      // 止まっていた所から歩き出す一歩（生まれた時・叩き終えた時）は、ならさずにすぐ向く。前の向きは今の歩みと関係がない。
      if (!chasing) { if (onFlow && u.moving) easeFace(u, mx, my, dt); else faceTo(u, mx, my); }
      u.moving = moved;
      if (!moved || (Math.abs(sx) > 0 && !passable(g, u, u.x + sx * 3, u.y + sy * 3))) {
        u.stuckT += dt;
        // 壁に阻まれたら壊しにかかる。
        const wall = blockingWall(g, u.x + (mx / l) * 8, u.y + (my / l) * 8);
        if (wall && u.kind !== 'wraith') {
          u.targetKind = 'building';
          u.targetId = wall.id;
        }
      } else u.stuckT = Math.max(0, u.stuckT - dt * 0.5);
    } else u.moving = false;
  }
  separate(g);
  if (DEV) entries?.();
  for (const u of g.undead) if (u.segs && u.deadT <= 0) follow(u);
  updateCamp(g);
  // 倒れた者を片付ける歩だけ一覧を作り直す。
  if (!g.undead.every((u) => u.deadT < 2.5)) g.undead = g.undead.filter((u) => u.deadT < 2.5);
}

/** 行方知れずの騎士の最期の野営地：夜、主人公が近づくと屍騎士が起き上がる（設計書 §19）。 */
function updateCamp(g: Game): void {
  const camp = g.world.camp;
  if (!camp || !g.night || g.missingRest || g.campNight === g.clock.day) return;
  const k = g.body;
  if (!preyBody(g, NEAR) || dist(k.x, k.y, camp.x, camp.y) > 300) return;
  if (g.corpses.some((c) => c.knight) || g.undead.some((u) => u.kind === 'deadknight' && u.rid == null && u.deadT <= 0)) return; // 集落の騎士が起き上がった屍騎士（rid がある）は別の者
  g.campNight = g.clock.day;
  const mk = g.world.history.knights.find((o) => o.fate === 'missing');
  const u = spawn(g, 'deadknight', camp.x + 18, camp.y + 10, -1);
  u.anchor = { x: camp.x, y: camp.y, r: 240 };
  g.addLog(`野営地の天幕の下から、鎧の擦れる音がした。屍騎士となった${mk ? '騎士' + mk.name : '騎士'}が起き上がった。`, 'bad', true);
  g.addFx({ kind: 'text', x: u.x, y: u.y, z: 44, life: 2.2, text: `屍騎士${mk?.name ?? ''}`, color: '#b8e0a0' });
  g.play('wraith_shriek', u.x, u.y, 1.2);
  g.shake = Math.max(g.shake, 0.3);
}

/** 建物の縁までの距離。 */
function buildingDist(x: number, y: number, b: Building): number {
  if (isLine(b.type)) {
    const ca = Math.cos(b.rot), sa = Math.sin(b.rot), h = b.w / 2;
    return segDist(x, y, b.x - ca * h, b.y - sa * h, b.x + ca * h, b.y + sa * h) - b.d / 2;
  }
  return bodyDist(b, x, y);
}

/**
 * 流れに沿って歩く時に、向き（u.heading）が向かう先へ追いつく速さ（秒）。流れは隣の 8 マスの真ん中へ順に向かうので、斜めに歩くと
 * 動きの角度が 30° ほどのジグザグ（0.5 秒と 0.2 秒の交互）になり、描く向き（16 方向）が隣へずれてはすぐ戻った。ならすと、ジグザグの平均の向きを向いて歩く。
 * 盾の向き（guardsFrom）も同じ u.heading を読むので、描く向きと守る側は揃ったまま。長いほど、角を曲がった時の向き直りが遅れる。
 */
const FLOW_FACE_EASE = 0.25;

/** 向き（u.heading）を (dx, dy) の向きへ FLOW_FACE_EASE でならして回す。 */
function easeFace(u: Undead, dx: number, dy: number, dt: number): void {
  if (!dx && !dy) return;
  const h = u.heading + angleDiff(u.heading, Math.atan2(dy, dx)) * (1 - Math.exp(-dt / FLOW_FACE_EASE));
  faceTo(u, Math.cos(h), Math.sin(h));
}

function faceTo(u: Undead, dx: number, dy: number): void {
  if (dx || dy) u.heading = Math.atan2(dy, dx);
}

/** 振りかぶりを始められる、狙う者からの向きのずれ（ラジアン）。これより外れていれば、先に向き直る。 */
export const WIND_FACE = 0.4;
/** 追う間の足の緩め方（turnToward の返す値）がこれより小さければ、その場で向き直るだけにする。 */
const TURN_STILL = 0.15;

/** 向き（u.heading）が (dx, dy) の向きから within ラジアンの内か。 */
function facingWithin(u: Undead, dx: number, dy: number, within: number): boolean {
  return (!dx && !dy) || Math.abs(angleDiff(u.heading, Math.atan2(dy, dx))) <= within;
}

/**
 * 向き（u.heading）を (dx, dy) の向きへ、種類ごとの速さ（USTATS.turn）で回す。回した後に残ったずれから、歩く速さに掛ける割合を返す
 * （向いている方へは 1、真横で 1/2、真後ろで 0）。
 */
export function turnToward(u: Undead, dx: number, dy: number, dt: number): number {
  if (!dx && !dy) return 1;
  const want = Math.atan2(dy, dx), m = USTATS[u.kind].turn * dt, d = angleDiff(u.heading, want);
  if (Math.abs(d) <= m) { u.heading = want; return 1; }
  const h = u.heading + Math.sign(d) * m;
  u.heading = Math.atan2(Math.sin(h), Math.cos(h));
  return (1 + Math.cos(d - Math.sign(d) * m)) / 2;
}

function nearestTargetBuilding(g: Game, u: Undead): Building | null {
  let best: Building | null = null, bd = 40;
  const st = g.settlement(u.sid);
  for (const b of st ? g.bOf(st) : g.buildings) {
    // 柵・石壁・垣は、目指す建物ではなく、行く手を塞いだ時に叩く物（blockingWall）。
    if (!isStanding(b) || isLine(b.type) || BUILD_DEFS[b.type].walkable || b.maxHp >= 9000) continue;
    const d = dist(u.x, u.y, b.doorX, b.doorY);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

/**
 * 場所の番人：持ち場（場所の周り）から離れない。標的が持ち場の外へ出たら戻る。
 * 戻って何もしていない祭壇の主は、傷が癒える。戻る・待つ時は true（通常の動きをしない）。
 */
/** 番人の持ち場（場所の周り、または野営地のような地点）。 */
function homeOf(g: Game, u: Undead): { hx: number; hy: number; R: number; lord: boolean } | null {
  if (u.anchor) return { hx: u.anchor.x, hy: u.anchor.y, R: u.anchor.r, lord: true };
  const s = g.world.sites[u.leash!];
  if (!s) return null;
  const lord = u.kind === 'sourcelord';
  if (!lord) return { hx: s.x, hy: s.y, R: leashRadius(s), lord };
  if (u.form === 'rider') return { hx: s.x, hy: s.y, R: s.r + 40, lord }; // 騎手は町の通りじゅうを駆ける
  if (u.form === 'toller') { const fr = tollerFrame(g, s); return { hx: fr.x, hy: fr.y, R: TOLLER.wake + 90, lord }; } // 鐘は台を持ち場にし、台へ寄って起こした者をどの側からでも狙う
  if (u.form === 'warden' && u.post) return { hx: u.post.x, hy: u.post.y, R: s.r + 60, lord }; // 守りの長は町の中で列を動かす。戻る所は列の持ち場
  const f = hasSourceThing(s) ? g.world.sourceFront(s) : { x: s.sourceX, y: s.sourceY }; // 穢れの元は大きく、その上には立てない
  return { hx: f.x, hy: f.y, R: 150, lord };
}

function guardBehaviour(g: Game, u: Undead, dt: number, speed: number): boolean {
  const home = homeOf(g, u);
  if (!home) return false;
  const { hx, hy, R } = home;
  const lord = u.kind === 'sourcelord' || u.kind === 'deadknight';
  const k = g.body;
  if (u.targetKind === 'body' && (!preyBody(g, GROUND) || dist(k.x, k.y, hx, hy) > R + 30)) u.targetKind = 'none';
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (!n || !preyNpc(GROUND, n) || dist(n.x, n.y, hx, hy) > R + 30) u.targetKind = 'none';
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (!r || !preyResident(g, GROUND, r) || dist(r.x, r.y, hx, hy) > R + 30) u.targetKind = 'none';
  }
  if (u.targetKind === 'building') u.targetKind = 'none';
  if (u.targetKind !== 'none') return false;
  const d = dist(u.x, u.y, hx, hy);
  // 火で負った傷（あふれた骨。設計書 §51）は持ち場でも癒えない。
  const cap = u.maxHp - (u.scar ?? 0);
  if (lord && d < 40 && u.hp < cap) {
    u.hp = Math.min(cap, u.hp + u.maxHp * 0.15 * dt);
    if (u.hp >= cap) u.summoned = false;
  }
  if (d > (lord ? 16 : R * 0.6)) {
    const mx = hx - u.x, my = hy - u.y;
    const moved = moveUndead(g, u, (mx / d) * speed * 0.8 * dt, (my / d) * speed * 0.8 * dt);
    u.moving = moved;
    faceTo(u, mx, my);
  } else {
    u.moving = false;
    // ゆっくり彷徨う。
    if (!lord && g.rng.chance(dt * 0.3)) faceTo(u, g.rng.range(-1, 1), g.rng.range(-1, 1));
  }
  return true;
}

/**
 * 夜襲の死者が狙ってよい住民：向かった集落の住民と、旅の途中の人だけ（設計書 §14）。
 * ほかの集落は、その集落自身の夜襲で襲われる。向かう先のない死者は誰でも狙う。
 */
function preyOf(u: Undead, r: Resident): boolean {
  return u.sid < 0 || r.sid < 0 || r.sid === u.sid;
}

export function chooseTarget(g: Game, u: Undead): void {
  const k = g.body;
  if (u.leash != null || u.anchor) {
    // 番人は、持ち場に入った主人公と住民だけを狙う。
    const home = homeOf(g, u);
    if (!home) return;
    const { hx, hy, R, lord } = home;
    u.targetKind = 'none';
    let bd = lord ? 200 : 150;
    if (preyBody(g, GROUND) && dist(k.x, k.y, hx, hy) < R) {
      const d = dist(u.x, u.y, k.x, k.y);
      if (d < bd) { bd = d; u.targetKind = 'body'; }
    }
    for (const n of g.npcs) {
      if (!preyNpc(GROUND, n) || dist(n.x, n.y, hx, hy) > R) continue;
      const d = dist(u.x, u.y, n.x, n.y);
      if (d < bd) { bd = d; u.targetKind = 'npc'; u.targetId = n.id; }
    }
    for (const r of g.residents) {
      if (Math.abs(r.x - hx) > R || dist(r.x, r.y, hx, hy) > R || !preyResident(g, GROUND, r)) continue;
      const d = dist(u.x, u.y, r.x, r.y);
      if (d < bd) { bd = d; u.targetKind = 'resident'; u.targetId = r.id; }
    }
    return;
  }
  // 死霊は住民を狙う（壁を抜けて家の中まで）。
  if (u.kind === 'wraith') {
    if (preyBody(g, SPIRIT) && dist(u.x, u.y, k.x, k.y) < 26) { u.targetKind = 'body'; return; }
    const n = nearNpc(g, u, 26);
    if (n) { u.targetKind = 'npc'; u.targetId = n.id; return; }
    let best: Resident | null = null, bd = 900;
    for (const r of g.residents) {
      // 獣の姿で外にいる人狼（人の体はどこにもいない）は狙えない。
      if (Math.abs(r.x - u.x) > 900 || !preyOf(u, r) || !preyResident(g, SPIRIT, r)) continue;
      const d = dist(u.x, u.y, r.x, r.y) + (r.inside != null ? 40 : 0);
      if (d < bd) { bd = d; best = r; }
    }
    if (best) { u.targetKind = 'resident'; u.targetId = best.id; }
    else if (preyBody(g, SPIRIT)) u.targetKind = 'body';
    return;
  }
  let bestD = 150, kind: Undead['targetKind'] = 'none', id = -1;
  if (preyBody(g, GROUND)) {
    const d = dist(u.x, u.y, k.x, k.y);
    if (d < bestD) { bestD = d; kind = 'body'; }
  }
  for (const n of g.npcs) {
    if (!preyNpc(GROUND, n)) continue;
    const d = dist(u.x, u.y, n.x, n.y);
    if (d < bestD) { bestD = d; kind = 'npc'; id = n.id; }
  }
  const residents = g.residents;
  for (let i = 0; i < residents.length; i++) {
    const r = residents[i];
    if (Math.abs(r.x - u.x) >= bestD || Math.abs(r.y - u.y) >= bestD || !preyOf(u, r) || !preyResident(g, GROUND, r)) continue;
    const d = dist(u.x, u.y, r.x, r.y);
    if (d < bestD) { bestD = d; kind = 'resident'; id = r.id; }
  }
  if (kind !== 'none') {
    u.targetKind = kind;
    u.targetId = id;
    return;
  }
  if (u.targetKind === 'building') {
    const b = g.building(u.targetId);
    if (b && isStanding(b) && dist(u.x, u.y, b.x, b.y) < Math.max(b.w, b.d) + 20) return;
  }
  // 起き上がった住民は、家族の家を目指す（設計書 §19）。
  if (u.rid != null) {
    const r = g.resident(u.rid);
    const fam = r ? [r.spouseId, ...r.children, ...r.parents].map((id) => g.resident(id)).filter((o): o is Resident => !!o && o.alive && !o.trip) : [];
    for (const o of fam) {
      const home = g.building(o.inside ?? o.homeId);
      if (home && isStanding(home) && dist(u.x, u.y, home.x, home.y) < 700) { u.targetKind = 'building'; u.targetId = home.id; return; }
    }
  }
  u.targetKind = 'none';
  const b = nearestTargetBuilding(g, u);
  if (b && b.occupants.length) { u.targetKind = 'building'; u.targetId = b.id; }
}

function nearNpc(g: Game, u: Undead, r: number): NpcKnight | undefined {
  return g.npcs.find((n) => preyNpc(SPIRIT, n) && dist(u.x, u.y, n.x, n.y) < r);
}

/** 柵・石壁・閉じた門の向こうには、爪も刃も届かない（§31）。死霊だけは壁を抜けて命を啜る。 */
function reaches(g: Game, u: Undead, x: number, y: number): boolean {
  return u.kind === 'wraith' || !wallBetween(g.world, u.x, u.y, x, y);
}

/**
 * 灯りが死霊の啜る力を弱める割合（灯りの強さ 1 で dim だけ弱まる）と、弱め始める灯りの強さ（主人公の盾の淡い光や家の窓くらいでは弱めない）、
 * 蝋燭の灯る聖堂の中の灯りの強さ。
 */
const WRAITH_LIGHT = { dim: 0.8, from: 0.4, chapel: 1 };

/** 灯りの強さ（0..1）での、死霊の一撃の倍率（火・松明・聖堂の灯りのそばほど弱い）。 */
export function wraithDim(light: number): number {
  const k = Math.max(0, Math.min(1, light) - WRAITH_LIGHT.from) / (1 - WRAITH_LIGHT.from);
  return 1 - WRAITH_LIGHT.dim * k;
}

function resolveAttack(g: Game, u: Undead): void {
  const st = USTATS[u.kind];
  u.winding = false;
  u.cooldown = st.cd;
  const k = g.body;
  // 死霊は灯りの中では、啜る力も弱まる（設計書 §19）。
  const dim = u.kind === 'wraith' ? wraithDim(lightAt(g, u.x, u.y)) : 1;
  const dmg = st.dmg * (u.power ?? 1) * (u.rally ? RALLY.dmg : 1) * dim;
  if (u.kind === 'sourcelord') {
    // なぎ払い：予備動作の始めに向いた方へ、広く。盾で受けるとスタミナを大きく削られる。
    const a = u.sweepA ?? 0;
    g.addFx({ kind: 'sweep', x: u.x, y: u.y, z: 12, life: 0.3, angle: a });
    g.play('door_break', u.x, u.y, 0.7);
    g.shake = Math.max(g.shake, 0.3);
    if (preyBody(g, GROUND)) {
      const d = dist(u.x, u.y, k.x, k.y);
      if (d < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(k.y - u.y, k.x - u.x))) < 1.3 && reaches(g, u, k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 2.2, u.kind);
    }
    for (const n of g.npcs) {
      if (!preyNpc(GROUND, n)) continue;
      if (dist(u.x, u.y, n.x, n.y) < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(n.y - u.y, n.x - u.x))) < 1.3 && reaches(g, u, n.x, n.y)) strikeNpc(g, u, n, dmg, 2.2);
    }
    for (const r of g.residents) {
      if (!preyResident(g, GROUND, r)) continue;
      if (dist(u.x, u.y, r.x, r.y) < st.range + 12 && Math.abs(angleDiff(a, Math.atan2(r.y - u.y, r.x - u.x))) < 1.3 && reaches(g, u, r.x, r.y)) strikeResident(g, u, r, dmg, 2.2);
    }
    return;
  }
  if (u.targetKind === 'body' && preyBody(g, reachOf(u.kind))) {
    if (dist(u.x, u.y, k.x, k.y) < st.range + 6 && reaches(g, u, k.x, k.y)) hurtBody(g, dmg, u.x, u.y, 1, u.kind, u.kind === 'worm');
    else g.play(u.kind === 'skeleton' || u.kind === 'deadknight' ? 'swing' : 'claw', u.x, u.y, 0.5);
    if ((u.kind === 'zombie' || u.kind === 'bloated') && g.rng.chance(0.3)) g.play('undead_groan', u.x, u.y);
    return;
  }
  if (u.targetKind === 'npc') {
    const n = g.npc(u.targetId);
    if (n && preyNpc(GROUND, n) && dist(u.x, u.y, n.x, n.y) < st.range + 6 && reaches(g, u, n.x, n.y)) {
      // 構えて待っていた騎士は、正面から受けた一撃を弾き、すぐ斬り返す（§44）。
      strikeNpc(g, u, n, dmg);
    }
    else g.play(u.kind === 'skeleton' || u.kind === 'deadknight' ? 'swing' : 'claw', u.x, u.y, 0.5);
    return;
  }
  if (u.targetKind === 'resident') {
    const r = g.resident(u.targetId);
    if (!r || !r.alive) return;
    if (r.inside != null) {
      const b = g.building(r.inside);
      if (!b) return;
      if (u.kind === 'wraith') {
        // 壁越しに、中の住民の命を啜る。蝋燭の灯る聖堂の中の人へは、灯りの中と同じく弱まる。
        const inDim = isHall(b) ? Math.min(dim, wraithDim(WRAITH_LIGHT.chapel)) : dim;
        hurtResident(g, r, st.dmg * 0.6 * (u.rally ? RALLY.dmg : 1) * inDim, u.kind);
        g.play('wraith_shriek', u.x, u.y, 0.6);
      } else hitBuilding(g, u, b);
      return;
    }
    if (dist(u.x, u.y, r.x, r.y) < st.range + 6 && reaches(g, u, r.x, r.y)) {
      // 構えて待っていた守り手は、正面から受けた一撃を盾で弾き、すぐ打ち返す（§44）。
      strikeResident(g, u, r, dmg);
      if (u.kind === 'wraith') g.play('wraith_shriek', u.x, u.y, 0.7);
    }
    return;
  }
  if (u.targetKind === 'building') {
    const b = g.building(u.targetId);
    if (b) hitBuilding(g, u, b);
  }
}

/**
 * 気づいていた一撃を、盾で受ける（§44。主人公の盾と同じ決まり）：受けた傷の重さだけスタミナが減り、傷は少しだけ通る。
 * スタミナが尽きると構えが崩れ、半分の傷を受けてよろめく。松明を持つ手・気づかなかった一撃・横や後ろからの一撃・下から来る長虫は受けられない。
 * blockMul は重い一撃ほど大きい（祭壇の主のなぎ払い）。受ければ 'held'、崩れれば 'broke'、受けなければ null。
 */
function shieldBlow(g: Game, u: Undead, me: Brawl.Fighter, facing: number, o: Tiring, max: number, dmg: number, blockMul: number, shield: number): 'held' | 'broke' | null {
  if (u.kind === 'worm' || (o.stamina ?? max) <= 0 || torchOf(g, me) || !Brawl.noticed(g, u, me)) return null;
  const a = Math.atan2(u.y - me.y, u.x - me.x);
  if (Math.abs(angleDiff(facing, a)) >= 1.25) return null;
  o.stamina = (o.stamina ?? max) - dmg * 1.4 * blockMul * (GEAR.shield[shield]?.block ?? 1);
  o.staminaDelay = 0.6;
  g.play('block', me.x, me.y, 0.6);
  g.addFx({ kind: 'spark', x: me.x + Math.cos(a) * 8, y: me.y + Math.sin(a) * 8, z: 12, life: 0.25 });
  if (o.stamina > 0) return 'held';
  o.stamina = 0;
  g.play('guard_break', me.x, me.y, 0.6);
  return 'broke';
}
/** 盾が崩れてよろめく秒（主人公のよろめきと同じくらい）。 */
const GUARD_BROKE = 1;

/**
 * 人の側（騎士・住民）に届いた敵の一撃（§44）：跳び退いている間は当たらず、弾こうと構えていれば弾き（すぐ打ち返せる）、
 * 予兆に気づいていれば盾で受け、どれでもなければそのまま受ける。blockMul は盾で受けた時のスタミナの減りの倍率。主人公の hurtBody と同じ順。
 */
export function strikeNpc(g: Game, u: Undead, n: NpcKnight, dmg: number, blockMul = 1): void {
  if (dodgeSafe(n.dodge)) return;
  if (Brawl.parryBlow(g, u, { kind: 'npc', id: n.id, x: n.x, y: n.y }, n.facing)) { n.cooldown = 0; return; }
  npcTakes(g, u, n, dmg, blockMul);
}
export function strikeResident(g: Game, u: Undead, r: Resident, dmg: number, blockMul = 1): void {
  if (dodgeSafe(r.dodge)) return;
  if (!r.down && Brawl.parryBlow(g, u, { kind: 'resident', id: r.id, x: r.x, y: r.y }, r.heading)) { r.cooldown = 0; return; }
  residentTakes(g, u, r, dmg, blockMul);
}

function npcTakes(g: Game, u: Undead, n: NpcKnight, dmg: number, blockMul: number): void {
  // スタミナの減りは、主人公と同じく鎧を通った後の重さで。
  const b = shieldBlow(g, u, { kind: 'npc', id: n.id, x: n.x, y: n.y }, n.facing, n, bodyOf('knight', 30).stamina, dmg * (GEAR.armor[n.gear.armor]?.take ?? 1), blockMul, n.gear.shield);
  if (!b) { hurtNpc(g, n, dmg, u.kind, u); return; }
  chipNpc(g, n, dmg * (b === 'held' ? 0.08 : 0.5), u.kind, u);
  if (b === 'broke' && !n.dead) { n.action = 'hurt'; n.actionT = 0; n.cooldown = Math.max(n.cooldown, GUARD_BROKE); }
}

function residentTakes(g: Game, u: Undead, r: Resident, dmg: number, blockMul: number): void {
  const b = r.down ? null : shieldBlow(g, u, { kind: 'resident', id: r.id, x: r.x, y: r.y }, r.heading, r, bodyOf(r.job, r.age).stamina, dmg, blockMul, 0);
  if (!b) { hurtResident(g, r, dmg, u.kind, false, u); return; }
  // 受けきれた間は踏みとどまる（退かず逃げ出さない。騎士と同じ）。崩れたら、打たれた時と同じく退く・逃げ出す。
  if (b === 'held') { chipResident(g, r, dmg * 0.08, u.kind, u); return; }
  hurtResident(g, r, dmg * 0.5, u.kind, true, u);
  if (b === 'broke' && r.alive && !r.down) { r.attackT = 0; r.hurtT = HURT_T; r.cooldown = Math.max(r.cooldown, GUARD_BROKE); }
}

function hitBuilding(g: Game, u: Undead, b: Building): void {
  const st = USTATS[u.kind];
  if (st.bdmg <= 0) return;
  u.cooldown = st.cd + 0.9;
  g.play('wall_hit', u.x, u.y, 0.6);
  g.addFx({ kind: 'dust', x: (u.x + b.x) / 2, y: (u.y + b.y) / 2, z: 6, life: 0.4 });
  if (damageBuilding(g, b, st.bdmg)) {
    if (b.occupants.length) evacuate(g, b);
    u.targetKind = 'none';
  }
}

function pushes(u: Undead): boolean {
  return u.deadT <= 0 && u.kind !== 'crow' && u.kind !== 'cart' && u.kind !== 'bell' && u.kind !== 'tree' && u.hitch == null;
}

const GAP = 10;
function pushPair(g: Game, a: Undead, b: Undead): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  if (d2 === 0 || d2 >= GAP * GAP) return false;
  const d = Math.sqrt(d2), push = (GAP - d) * 0.25;
  // 這い出している者は、まだ土の中にいるので押されない。相手だけが離れる。
  if (!a.emerge) moveUndead(g, a, (-dx / d) * push, (-dy / d) * push);
  if (!b.emerge) moveUndead(g, b, (dx / d) * push, (dy / d) * push);
  return true;
}

// 大群の押し合い。マスの幅は押す距離以上。自分と隣の計9マスに、候補の番号を32体ずつビットで記す。
// 遠くのマスが同じ場所に重なっても、最後に実際の距離で確かめるので余分に調べるだけで済む。
const PUSH_CELL = GAP, PUSH_ROW = 32, PUSH_SLOTS = 1024;
let pushBits = new Uint32Array(0);
let pushSlots = new Int32Array(0);
const smallGroup = new Uint8Array(96);
function pushCell(u: Undead): number {
  return (Math.floor(u.y / PUSH_CELL) * PUSH_ROW + Math.floor(u.x / PUSH_CELL)) & (PUSH_SLOTS - 1);
}

function markPush(cell: number, j: number, stride: number): void {
  const bit = 1 << (j & 31);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const slot = (cell + y * PUSH_ROW + x) & (PUSH_SLOTS - 1);
    pushBits[slot * stride + (j >>> 5)] |= bit;
  }
}

export function separate(g: Game): void {
  const us = g.undead;
  // 少ない時はマスに振り分けず、押し合う者の番号だけを順に拾う。
  if (us.length < smallGroup.length) {
    let n = 0;
    for (let i = 0; i < us.length; i++) if (pushes(us[i])) smallGroup[n++] = i;
    for (let i = 0; i < n; i++) {
      const a = us[smallGroup[i]];
      for (let j = i + 1; j < n; j++) pushPair(g, a, us[smallGroup[j]]);
    }
    return;
  }

  const stride = Math.ceil(us.length / 32);
  const size = PUSH_SLOTS * stride;
  if (pushBits.length < size) {
    pushBits = new Uint32Array(size);
    pushSlots = new Int32Array(stride * 32);
  } else pushBits.fill(0, 0, size);
  // 今回の押し合いの間だけマスを覚える。押されるまでは変わらない。対象外は -1。
  for (let i = 0; i < us.length; i++) {
    const slot = pushes(us[i]) ? pushCell(us[i]) : -1;
    pushSlots[i] = slot;
    if (slot >= 0) markPush(slot, i, stride);
  }
  for (let i = 0; i < us.length; i++) {
    const a = us[i];
    if (pushSlots[i] < 0) continue;
    let start = pushSlots[i] * stride;
    // 押すたびに位置が変わるので、総当たりと同じく i より後の相手を小さい番号から一度ずつ見る。
    let j = i + 1;
    while (j < us.length) {
      const word = j >>> 5;
      const bits = pushBits[start + word] & (-1 << (j & 31));
      if (!bits) { j = (word + 1) * 32; continue; }
      // 一番下の立ったビットを拾う。a が押されてマスを移った時も、次の番号から新しいマスで続ける。
      j = word * 32 + 31 - Math.clz32(bits & -bits);
      const b = us[j];
      if (pushPair(g, a, b)) {
        // a はこの先、相手として選ばれない。b は後でも押されるので新しいマスに印を足す。
        // 古い印は余分な候補になるだけなので残す。
        start = pushCell(a) * stride;
        const slot = pushCell(b);
        if (slot !== pushSlots[j]) {
          pushSlots[j] = slot;
          markPush(slot, j, stride);
        }
      }
      j++;
    }
  }
}

/**
 * 構え（盾）で一撃を受ける者か：骸骨兵・屍騎士・構えを持つ主で、構えが残り、よろめいていない。
 * toward は受ける者から打った者への向き。盾は向いている側（u.heading。描く向きと同じ）の左右およそ 69° から来る一撃だけを受ける（§28）。
 * 向きは、歩けば動きの向き、間合いの中では狙う者の方、振りかぶれば振る先。
 * 打つ者が主人公でも住民・騎士でも同じ（ほかの者と打ち合っている間に横・後ろから打てば通る）。
 */
export function guardsFrom(u: Undead, toward: number): boolean {
  if (!(u.kind === 'skeleton' || u.kind === 'deadknight' || (u.boss && u.maxGuard > 0) || u.form === 'warden') || u.guard <= 0 || u.staggerT > 0) return false;
  return Math.abs(angleDiff(u.heading, toward)) < (u.form === 'warden' ? WARDEN.door : 1.2); // 守りの長は前に掲げた扉で受ける
}

/**
 * 棒の二打目（§44）：構えのない敵を sec 秒よろめかせる（主人公・住民・騎士とも）。よろめくのは弾ける者と同じ（祭壇の主・屍馬・人狼など
 * 重い者は止まらない）。跳ぶ最中の獣は、その跳びを打ち切る（よろめきの後に続きを跳ばない）。
 */
export function dazeFoe(u: Undead, sec: number): void {
  if (u.hp <= 0 || u.maxGuard > 0 || u.boss || u.segs || !PARRIABLE.has(u.kind)) return;
  u.staggerT = Math.max(u.staggerT, sec);
  u.winding = false; u.attackT = 0;
  if ((u.crouchT ?? 0) > 0 || (u.leapT ?? 0) > 0 || (u.dashT ?? 0) > 0) u.cooldown = Math.max(u.cooldown, USTATS[u.kind].cd); // 打ち切った跳びは、跳び終えた時と同じく間を置く
  u.crouchT = undefined; u.leapT = undefined; u.dashT = undefined; u.rearT = undefined;
}

/**
 * 弾かれた（§44。主人公・住民・騎士とも）：敵はよろめいて構えも崩れ、弾いた者（x, y）から押し離される。
 * 構えは弾かれている間だけ崩れ、立ち直れば弾かれる前の構えに戻る（削った構えが、弾いたことで満ちて戻らないように）。
 * 空の鎧はよろめくだけで、鎧の固さは崩れない（弾いただけで膝をつかせず、構えを削る手順を飛ばさない。§28）。
 */
export function parried(g: Game, u: Undead, x: number, y: number): void {
  u.staggerT = Math.max(u.staggerT, PARRY.stagger);
  u.winding = false;
  u.attackT = 0;
  if (u.maxGuard > 0 && u.kind !== 'armor') { if (u.guard > 0) u.parryGuard = Math.max(u.parryGuard ?? 0, u.guard); u.guard = 0; }
  const a = Math.atan2(u.y - y, u.x - x);
  u.kbX = (u.kbX ?? 0) + Math.cos(a) * 14;
  u.kbY = (u.kbY ?? 0) + Math.sin(a) * 14;
  g.play('guard_break', u.x, u.y);
  // 火花は盾（武器）の縁に沿って、打った者の方へ扇に並べる（§15：散らさず、弾いた所と向きが分かる形に）。
  for (let i = 0; i < 4; i++) { const b = a + (i - 1.5) * 0.4; g.addFx({ kind: 'spark', x: x + Math.cos(b) * 9, y: y + Math.sin(b) * 9, z: 10 + (i % 2) * 4, life: 0.35 }); }
}

/** 撃破と同じフレームでも命中イベントを先に発火する。盾で防いだ矢・石・住民の攻撃はダメージ 0 で記録する。 */
export function captureHit(g: Game, u: Undead, dmg: number): void {
  const impact = g.captureImpact;
  if (!impact && !g.heroMelee) return;
  g.captureImpact = undefined;
  g.onCapture?.({
    ...(impact ?? { type: 'hit' as const, actor: g.heroRid, step: (g.body.combo ?? 0) + 1 }),
    target: u.id, kind: u.kind, x: u.x, y: u.y, damage: Math.min(dmg, u.hp),
  });
}

export function damageUndead(g: Game, u: Undead, dmg: number, kx: number, ky: number): void {
  if (u.deadT > 0) return;
  // 首切り役人：正面からの一撃は大斧の刃と柄で受けて、ほとんど通さない。背や横から、振り終えた隙、立ち上がる前、よろめく間なら通る（設計書 §51）。
  // 受けた一撃は鉄に当たった音と火花だけにし、血も肉を打つ音も出さず、押し戻されもしない（通ったように見せない）。
  if (u.form === 'headsman' && (kx || ky) && !u.openT && !u.rising && u.staggerT <= 0 && Math.abs(angleDiff(u.heading, Math.atan2(-ky, -kx))) < HEADSMAN.frontArc) {
    dmg *= HEADSMAN.front;
    if (DEV && g.onCapture) captureHit(g, u, dmg);
    u.hp -= dmg;
    if (Math.hypot(u.x - g.body.x, u.y - g.body.y) < SEEN_HIT_R) g.foeSeen.set(u.id, SEEN_HOLD);
    g.play('block', u.x, u.y);
    const a = Math.atan2(-ky, -kx);
    for (let i = 0; i < 3; i++) { const b = a + (i - 1) * 0.4; g.addFx({ kind: 'spark', x: u.x + Math.cos(b) * 10, y: u.y + Math.sin(b) * 10, z: 18, life: 0.3 }); }
    if (u.hp <= 0) kill(g, u, true);
    return;
  }
  if (DEV && g.onCapture) captureHit(g, u, dmg);
  // 撒かれた骨から立ちかけの骸骨兵は、寄り集まる前なら一撃で崩れる（設計書 §51）。
  if (u.heap != null && u.emerge) dmg = Math.max(dmg, u.hp);
  u.hp -= dmg;
  u.hurtT = 0.2;
  // 鐘を振りかぶる間に打たれると、鳴らせずによろめく（設計書 §51）。
  if (u.form === 'toller' && (u.heaveT ?? 0) > 0) { u.heaveT = 0; u.heaveCd = TOLLER.tollCd * 0.5; u.staggerT = Math.max(u.staggerT, TOLLER.stun); g.play('wall_hit', u.x, u.y, 1); }
  // 打たれた敵は居場所が知れる（主人公の目に届く所なら。設計書 §10）。
  if (Math.hypot(u.x - g.body.x, u.y - g.body.y) < SEEN_HIT_R) g.foeSeen.set(u.id, SEEN_HOLD);
  if ((u.kind === 'zombie' || u.kind === 'hanged') && !u.rally) u.winding = false; // 屍者は怯む（旗のそばで勢いづいていれば怯まない）
  if (u.kind === 'tree') {
    // 幹は斬られても動かない。乾いた木の裂ける音と木屑。
    g.play('chop', u.x, u.y, 0.8);
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 14, life: 0.5 });
    if (u.hp <= 0) kill(g, u, true);
    return;
  }
  if (u.kind === 'bell') {
    // 鐘は斬られると鈍く鳴る（呼び寄せはしない）。
    g.play('block', u.x, u.y, 0.8);
    g.play('bell_toll', u.x, u.y, 0.25);
    g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 20, life: 0.4 });
    if (u.hp <= 0) kill(g, u, true);
    return;
  }
  if (u.kind === 'cart') {
    // 荷車は押されても動かない。木の割れる音と木屑。
    g.play('wall_hit', u.x, u.y, 0.7);
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 10, life: 0.5 });
    if (u.hp <= 0) kill(g, u, true);
    return;
  }
  // 疫病の塊：火のない刃で斬ると、瘴気が漏れる（松明で焼けば漏れない。設計書 §51）。
  if (u.form === 'plague' && !g.strikeFire && !(u.gasCd ?? 0) && u.hp > 0) { u.gasCd = PLAGUE.gasCd; burst(g, u.x, u.y); }
  // あふれた骨：火のない刃の傷は、一部が骨として剥がれて落ち、後で転がり戻って癒える。松明を持った手の一撃なら、剥がれた骨は焼けて戻らず、その傷は持ち場でも癒えない（誰が打っても。設計書 §51）。
  if (u.form === 'ossuary' && u.hp > 0) {
    if (g.strikeFire) {
      u.scar = Math.min(u.maxHp, (u.scar ?? 0) + dmg);
      g.addFx({ kind: 'burn', x: u.x, y: u.y, z: 18, life: 0.8 });
    }
    else {
      const a = kx || ky ? Math.atan2(ky, kx) + g.rng.range(-0.8, 0.8) : g.rng.range(0, Math.PI * 2), d = g.rng.range(18, 34);
      (u.shed ??= []).push({ ox: u.x + Math.cos(a) * d, oy: u.y + Math.sin(a) * d * 0.8, amt: dmg * OSSUARY.shed, t: OSSUARY.back });
    }
  }
  // 人狼：松明を持った手の一撃で負った傷は、闇へ退いても癒えない（誰が打っても。設計書 §28）。
  if (u.kind === 'werewolf' && g.strikeFire) {
    u.scar = Math.min(u.maxHp, (u.scar ?? 0) + dmg);
    g.addFx({ kind: 'burn', x: u.x, y: u.y, z: 14, life: 0.7 });
  }
  // 押し戻しは一度に動かさず、打たれた向きへ数フレームかけて滑らせる（§38）。
  if (kx || ky) { u.kbX = (u.kbX ?? 0) + kx; u.kbY = (u.kbY ?? 0) + ky; }
  const bone = boneOf(u);
  g.play(bone ? 'hit_bone' : 'hit_flesh', u.x, u.y);
  // 血・骨の火花は、打った向きの先へ飛ぶ。血の幾粒かは地面に落ちて少し残る。閃きは当たり方で形を変える（§38）。
  const angle = kx || ky ? Math.atan2(ky, kx) : undefined;
  if (bone) g.addFx({ kind: 'spark', x: u.x, y: u.y, z: 10, life: 0.5, angle });
  else g.addBlood(u.x, u.y, 10, 0.5, angle);
  // 火の粉は、打った者の側の、体の縁（当たった所）から散る。
  const ix = angle != null ? u.x - Math.cos(angle) * 4 : u.x, iy = angle != null ? u.y - Math.sin(angle) * 4 : u.y;
  g.addFx({ kind: 'impact', x: ix, y: iy, z: 12, life: 0.32, angle, style: strikeStyle });
  if (u.hp <= 0) kill(g, u, true);
}

/** 今の一撃の当たり方（閃きの形。打つ側が damageUndead の前に決め、後で戻す。§38）。 */
let strikeStyle: Strike = 'cut';
export function strikeWith(style: Strike): void { strikeStyle = style; }

/**
 * 手の武器の一撃が、松明を持つ手か（torch）で変わる倍率。主人公・住民・騎士で同じ（設計書 §28・§19）：死霊・死者の荷車（木）・
 * 穢れの樹（枯れ木。火が幹に移る）には火が効き、凍え屍は火に弱く、火のない刃は通りにくい。矢・石には掛けない。
 */
export function torchBlow(u: Undead, torch: boolean): number {
  let m = 1;
  if (torch) {
    if (u.kind === 'wraith') m = 1.6;
    else if (u.kind === 'cart') m = CART.torch;
    else if (u.kind === 'tree') { m = TREE.torch; u.fireT = TREE.burn; }
    else if (u.form === 'plague') m = PLAGUE.torch; // 疫病の塊は火でよく焼ける
  }
  if (u.variant === 'frost') m *= torch ? 1.6 : 0.8;
  return m;
}

/** 主人公の一撃の間だけ立てる（主人公の一太刀で倒したかを一生の印に数える。Game に置く。テストがファイルをまたいでも漏れないように）。
 *  fire は松明を持っている（膨れ屍が破れない）、melee は手の武器で斬った（矢・石でない。とどめの見せ方に使う）。 */
export function strikeByHero(g: Game, on: boolean, fire = false, melee = false): void {
  g.heroStrike = on;
  g.strikeFire = on && fire;
  g.heroMelee = on && melee;
}

/**
 * 瘴気の広がり（0〜1。p は寿命のうち経った割合）。破れた所から這い広がり、寿命の 6 分の 1 で広がり切る。
 * 描く靄の大きさと、病と足止めの届く半径の両方に使う（靄が届く前に病の乱数を引かない）。
 */
export function gasSpread(p: number): number {
  return (16 + Math.min(1, p * 6) * 26) / 42;
}

/** 膨れ屍が破れて、瘴気が広がる（設計書 §28）。 */
export function burst(g: Game, x: number, y: number): void {
  g.gas.push({ x, y, r: GAS.r, t: 0, life: GAS.life, hit: [] });
  g.addFx({ kind: 'gas', x, y, z: 4, life: GAS.life });
  g.play('door_break', x, y, 0.5);
}

/** 瘴気：中にいる住民は一つの瘴気につき一度、感染の確率を引く。主人公は中で足が遅くなる。 */
export function updateGas(g: Game, dt: number): void {
  if (!g.gas.length) return;
  for (const c of g.gas) {
    c.t += dt;
    const hero = Hero.heroOf(g), reach = c.r * gasSpread(c.t / c.life);
    for (const r of g.residents) {
      // 瘴気は台の上にも届き、建物の中には届かない（height.ts）。
      if (r === hero || r.infectedDay != null || c.hit.includes(r.id) || !reachesH(AIR, levelOf(g, r))) continue;
      const at = whereIs(g, r); // 騎士は体の所
      if (!at || Math.abs(at.x - c.x) > reach || dist(at.x, at.y, c.x, c.y) > reach) continue;
      c.hit.push(r.id);
      if (g.rng.chance(GAS.infect)) Funeral.infect(g, r);
    }
    const k = g.body;
    if (preyBody(g, AIR) && dist(k.x, k.y, c.x, c.y) < reach) { // 建物の中の主人公には届かない（住民と同じ）
      k.slowT = Math.max(k.slowT ?? 0, 0.3);
      // 主人公も住民と同じく感染することがある（§26 F。騎士も同じ。§29）。
      if (hero && hero.infectedDay == null && !c.hit.includes(hero.id)) {
        c.hit.push(hero.id);
        if (g.rng.chance(GAS.infect)) Funeral.infect(g, hero);
      }
    }
  }
  g.gas = g.gas.filter((c) => c.t < c.life);
}

/** 骨と崩れた肉を残す屍者（ほかは灰・鉄くず・人の骨・亡骸など、それぞれの残り方がある）。 */
const DEBRIS_KINDS: ReadonlySet<UndeadKind> = new Set(['zombie', 'skeleton', 'banner', 'hanged', 'dog', 'horse', 'deadknight', 'worm']);
/** 残しておく跡の数の上限（古い物から消える）。 */
const DEBRIS_CAP = 160;

/** 手で倒した屍者の跡を、地面に残す（主人公の近くだけ。設計書 §41）。翌日の朝のうちに、住民が片付ける。 */
function leaveDebris(g: Game, u: Undead, at: () => { x: number; y: number }, byHand: boolean): void {
  if (!byHand || u.rid != null || !DEBRIS_KINDS.has(u.kind) || u.variant === 'ashen') return;
  if (Math.abs(u.x - g.body.x) > 1600 || Math.abs(u.y - g.body.y) > 1200) return;
  // 片付く時刻は屍者ごとに決める（ゲームの乱数は引かない：見せるだけの物で、世界の成り行きを変えないため）。
  const h = Math.sin(u.id * 12.9898 + 4.1) * 43758.5453;
  const dl = dayLen(g.cal, g.clock.day + 1);
  const p = at();
  g.debris.push({ x: p.x, y: p.y, day: g.clock.day, bone: u.kind === 'skeleton' || u.kind === 'banner' || u.kind === 'horse', clear: dl * (0.12 + (h - Math.floor(h)) * 0.33) });
  if (g.debris.length > DEBRIS_CAP) g.debris.shift();
}

/**
 * 主人公のとどめの一撃（§44）：ふつうの当たりとはっきり違って見えるようにする。止めを長く、画面を打った向きへ強く押し、
 * 亡骸を遠くへ滑らせ、火の粉と血を多く遠くまで散らし、倒れた所に血の溜まりを残す。重く鈍い音を重ねる。
 */
export const FINISH = { stop: 0.16, shake: 0.4, knock: 1.8 };
function finishing(g: Game, u: Undead): void {
  const k = g.body, a = Math.atan2(u.y - k.y, u.x - k.x);
  // 一振りで何体も倒した時は、とどめの見せ方は一体目だけ（二体目からはふつうに倒れる）。
  const now = g.clock.day * 1e5 + g.clock.t;
  if (g.finishAt === now) return;
  g.finishAt = now;
  g.hitStop = Math.max(g.hitStop, FINISH.stop);
  g.kick(FINISH.shake, a);
  g.play('finish', u.x, u.y);
  if (u.kbX != null || u.kbY != null) { u.kbX = (u.kbX ?? 0) * FINISH.knock; u.kbY = (u.kbY ?? 0) * FINISH.knock; }
  const bone = boneOf(u);
  g.addFx({ kind: 'impact', x: u.x - Math.cos(a) * 4, y: u.y - Math.sin(a) * 4, z: 12, life: 0.5, angle: a, style: strikeStyle, big: true });
  g.addFx({ kind: bone ? 'spark' : 'blood', x: u.x, y: u.y, z: 10, life: 0.7, angle: a, big: true });
  if (!bone) g.addFx({ kind: 'stain', x: u.x, y: u.y, z: 0, life: 6, angle: a, big: true });
}

/**
 * 屍者を描く濃さ（0〜1）。焼けている者は焼けるほど薄れ、倒れた者はしばらく倒れた姿を見せてから薄れて消える。
 * 焼け崩れた者は、焼けて薄れた濃さからさらに薄れる（倒れた時に濃く戻ると、燃え尽きた者がもう一度現れて見える）。
 */
export function undeadAlpha(u: Undead): number {
  const burn = u.burnT > 0 ? Math.min(1, Math.max(0.2, 1 - u.burnT / 2.5)) : 1;
  if (u.deadT <= 0) return burn;
  return burn * Math.min(1, Math.max(0, 1 - (u.deadT - 1.2) / 1.3));
}

/**
 * 倒れた亡骸が、打たれた向きへ滑り終えて止まる所（押し戻しの残り。とどめなら finishing で伸ばした後）。
 * 跡（骨・欠片・鉄くず・亡骸）はここに置く：打たれた所に置くと、亡骸が滑り去った後ろの地面に、先に跡が出て見える。
 */
function restSpot(g: Game, u: Undead): { x: number; y: number } {
  // update の押し戻しと同じ減り方で、コピーを滑らせる（moveUndead の通れない所・水際・浅瀬で鈍る足も同じに）。
  const v = { ...u };
  let kx = u.kbX ?? 0, ky = u.kbY ?? 0;
  const f = 1 - Math.exp(-KB_STEP * 22);
  for (let i = 0; i < 240 && Math.abs(kx) + Math.abs(ky) >= 0.15; i++) {
    const mx = kx * f, my = ky * f;
    moveUndead(g, v, mx, my);
    kx -= mx; ky -= my;
  }
  return { x: v.x, y: v.y };
}
/** restSpot が滑りをシミュレートする一刻み（秒。ゲームの一刻みと同じ）。 */
const KB_STEP = 1 / 60;

function kill(g: Game, u: Undead, byHand: boolean): void {
  const byHero = g.heroStrike;
  // 旗持ちの骸骨が倒れると、勢いづいていた者が一度だけ足を止める（骸骨兵は構えも崩れる）。
  if (u.kind === 'banner') {
    for (const o of g.undead) {
      if (o === u || !o.rally || o.deadT > 0 || dist(o.x, o.y, u.x, u.y) > RALLY.r) continue;
      o.staggerT = Math.max(o.staggerT, RALLY.shaken);
      o.winding = false;
      if (o.maxGuard > 0) { o.guard = 0; o.parryGuard = undefined; } // 弾かれてよろめいている間に崩れても、構えを返さない
      o.rally = false;
    }
    // 旗が倒れる：竿の倒れる音と土埃（まわりの者が足を止める姿で分かる）
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 20, life: 0.8 });
    g.play('skeleton_rattle', u.x, u.y, 0.9);
  }
  // 膨れ屍は、手で倒されると破れて瘴気を撒く。火（松明を持った手のとどめ・夜明けの光）なら焼け崩れる。
  if (u.kind === 'bloated' && byHand && !g.strikeFire) burst(g, u.x, u.y);
  else if (u.kind === 'bloated' && byHand) g.addFx({ kind: 'burn', x: u.x, y: u.y, z: 8, life: 1 });
  // 空の鎧：手で倒すと、ばらばらに崩れて灰が散り、鉄くずが残る（夜明けに崩れた時は残らない）。
  if (u.kind === 'armor' && byHand) {
    g.addFx({ kind: 'ash', x: u.x, y: u.y, z: 10, life: 3 });
    g.play('guard_break', u.x, u.y, 0.9);
  }
  // 穢れの樹：倒れると、根に抱えていた骨がこぼれる（その場所の骨。弔えば穢れが減る）。倒した樹は二度と生えない。
  if (u.kind === 'tree') {
    const site = u.leash != null ? g.world.sites[u.leash] : undefined;
    if (site) g.siteState[site.id].treeDown = true;
    // 祭壇を浄化して枯れ崩れた時は、骨はこぼれない（倒した時だけ）。
    for (let i = 0; i < (byHand ? TREE.bones : 0); i++) {
      const a = (i / TREE.bones) * Math.PI * 2 + 0.4;
      g.remains.push({ id: g.id(), rid: -1, x: u.x + Math.cos(a) * 12, y: u.y + Math.sin(a) * 8 + 4, site: site?.id, town: site?.town });
    }
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 20, life: 1.2 });
    g.addFx({ kind: 'dust', x: u.x + 8, y: u.y, z: 6, life: 1 });
    g.play('door_break', u.x, u.y, 1);
    g.shake = Math.max(g.shake, 0.25);
    u.rootWarn = undefined; u.spikeT = undefined; u.fireT = undefined;
  }
  // 弔い鐘：壊れると、櫓ごと崩れ落ちて割れる。
  if (u.kind === 'bell' && byHand) {
    g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 16, life: 1.2 });
    g.addFx({ kind: 'dust', x: u.x - 6, y: u.y + 2, z: 4, life: 1 });
    g.play('door_break', u.x, u.y, 0.9);
    g.play('bell_toll', u.x, u.y, 0.5);
  }
  // 死者の荷車：壊れると、まだ積まれていた亡骸は骨になって崩れ、起き上がらない。引き手は轅から外れて、ふつうの屍者として歩く。
  if (u.kind === 'cart') {
    for (const o of g.undead) if (o.hitch === u.id) { o.hitch = undefined; o.hitchSide = undefined; }
    if (byHand) {
      g.addFx({ kind: 'dust', x: u.x, y: u.y, z: 12, life: 1 });
      g.addFx({ kind: 'dust', x: u.x + 8, y: u.y + 2, z: 6, life: 0.9 });
      g.play('door_break', u.x, u.y, 0.8);
      if ((u.load ?? 0) > 0) g.play('hit_bone', u.x, u.y, 0.8);
    }
    u.load = 0;
  }
  // 屍喰い鴉：一羽が斬られると、群れの残りはぱっと散って高く舞う。
  if (u.kind === 'crow') {
    u.fly = 0;
    for (const o of g.undead) if (o !== u && o.kind === 'crow' && o.flock === u.flock && o.deadT <= 0 && o.leaveT == null) { o.scatterT = CROW.scatter; o.diveT = undefined; }
    g.play('wings', u.x, u.y, 0.8);
    g.play('crow_caw', u.x, u.y, 0.7);
  }
  if (byHero && g.heroMelee && byHand && u.kind !== 'tree' && u.kind !== 'bell' && u.kind !== 'cart' && u.kind !== 'crow' && u.kind !== 'beetle') finishing(g, u);
  // 跡を置く所（とどめの一撃で押し戻しが伸びた後に測る）。跡を残す時だけ測る（滑りをシミュレートするのは軽くない）。
  let restAt: { x: number; y: number } | undefined;
  const rest = () => (restAt ??= restSpot(g, u));
  leaveDebris(g, u, rest, byHand);
  // 空の鎧の鉄くずも、崩れた鎧が滑り終えた所に残る。
  if (u.kind === 'armor' && byHand) g.drops.push({ id: g.id(), x: rest().x, y: rest().y + 2, load: { iron: ARMOR.iron } });
  u.deadT = 0.01;
  u.hp = 0;
  u.winding = false;
  // 人狼：獣が倒れると人の姿に戻り、その人の亡骸が残る（獣の姿は残らない）。
  if (u.kind === 'werewolf') { u.deadT = 2.5; Werewolf.slain(g, u); }
  if (u.kind === 'sourcelord' && u.leash != null && byHand) onLordDown(g, u, rest(), byHero);
  // あふれた骨が崩れると、撒いた骨から立った骸骨兵も崩れる。剥がれた骨はもう戻らない。
  if (u.form === 'ossuary') {
    u.shed = undefined;
    for (const o of g.undead) if (o.heap === u.id && o.deadT <= 0) { g.addFx({ kind: 'dust', x: o.x, y: o.y, z: 6, life: 0.7 }); kill(g, o, false); }
  }
  // 起き上がった住民：崩れて骨が残り、それで終わり（設計書 §19）。
  if (u.rid != null) {
    const r = g.resident(u.rid);
    if (r) {
      if (byHand) {
        r.rest = 'slain';
        r.restDay = g.clock.day;
        g.deeds.push({ kind: 'slain', day: g.clock.day, rid: r.id, sid: r.restSid, hero: byHero ? Hero.stamp(g) : undefined });
        g.addLog(`${u.kind === 'deadknight' ? '屍騎士' : '屍者'}となった${r.name}を討った。骨だけが残った。`, 'info', true);
      }
      Funeral.addRemains(g, r.id, rest().x, rest().y);
    }
  }
  // 灰被りは倒れる時に灰を撒く。
  if (u.variant === 'ashen') {
    g.addFx({ kind: 'ash', x: u.x, y: u.y, z: 6, life: 5 });
    g.play('dodge', u.x, u.y, 0.6);
  }
  // 行方知れずの騎士の屍騎士：亡骸が残る。弔えば終わる（設計書 §19）。集落の騎士が起き上がった屍騎士は、ほかの起き上がった住民と同じく骨が残る（上）。
  if (u.kind === 'deadknight' && u.rid == null && byHand) {
    if (Funeral.addKnightCorpse(g, rest().x, rest().y)) u.corpse = true;
    const mk = g.world.history.knights.find((o) => o.fate === 'missing');
    g.addLog(`屍騎士を討った。騎士${mk?.name ?? ''}の亡骸が残った。集落へ運んで弔えば、もう起き上がらない。`, 'good', true);
    g.toasts.push(`騎士${mk?.name ?? ''}の亡骸を F で担ぎ、集落の墓地へ運べ。`);
  }
  if (byHand) {
    g.stats.killed++;
    if (DEV) g.onCapture?.({ type: 'kill', actor: byHero ? g.heroRid : undefined, target: u.id, x: u.x, y: u.y, kind: u.kind });
    if (byHero) Hero.mark(g, 'kills');
    if (u.kind !== 'crow' && u.kind !== 'cart' && u.kind !== 'bell' && u.kind !== 'tree') g.play(u.kind === 'skeleton' || u.kind === 'worm' ? 'skeleton_rattle' : u.kind === 'wraith' ? 'wraith_shriek' : 'undead_groan', u.x, u.y, 0.6);
  }
}

/** 脅威の度合い（音のため）。 */
export function threatNear(g: Game, x: number, y: number): number {
  let t = 0;
  for (const u of g.undead) if (u.deadT <= 0 && u.burnT <= 0) t += Math.max(0, 1 - dist(x, y, u.x, u.y) / 260);
  return Math.min(1, t / 4);
}

/** 前の計算の入力を引き継ぐ。引き継がないと、柵が削れた時に一から計算し直す分だけ屍者の道が変わる。 */
export function copyFlowMemory(g: Game, copy: import('../core/deep-clone').CopyMemory): void {
  for (const f of g.flows.values()) copy(f, flowInputs);
}

export { wallCostOf };
