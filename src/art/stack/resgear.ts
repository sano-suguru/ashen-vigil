// 務めごとの装い・持ち物・姿（採集人から先の住民）。体の組み立ては resident.ts の build。
// 農夫・薬師・男の子は resident.ts の中で作る（前に作った見た目を変えないため）。
import { Part, hsh, add, lerp3, type Model, type V3 } from './kit';
import {
  SKIN, SKIN_SH, HAIR, HAIR_D, CLOTH, CLOTH_D, BELT, BUCKLE, ROPE, ROPE_D, WOOD, IRON, IRON_D, STEEL, SHIRT, HOOD, HOOD_D,
  LEATHER, LEATHER_D, STICK_W, STRING, FEATHER, HERB_L, STRAW, STRAW_D, LINEN, LINEN_D, APRON, APRON_D, HOT, SHIRT_D, GOLD, BRONZE, EMBER, SMOKE, ZEYE, SOCKET, ASH, BANDAGE, MARK,
  backShift, frameOf,
} from './resmats';
import { torsoLen, type Ctx, type Rig, type ResPose } from './resident';
import type { Look } from './resmats';
import type { Off } from './knight';

// ---------------------------------------------------------------------------------------------
// 小さなヘルパー
// ---------------------------------------------------------------------------------------------
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const scale = (v: V3, k: number): V3 => [v[0] * k, v[1] * k, v[2] * k];
/** x 軸まわりに前へ倒す（胴の傾きと同じ）。 */
export const rotX = (p: V3, c: V3, a: number): V3 => {
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co + dz * si, c[2] - dy * si + dz * co];
};

// ---------------------------------------------------------------------------------------------
// 姿
// ---------------------------------------------------------------------------------------------

/** 大人の女の、腕を下ろした手（薬師と同じ）。男は農夫と同じ。 */
function rest(l: Look): Rig {
  const f = l.sex === 'f';
  return {
    crouch: 0, bob: 0, stride: [0, 0], lift: [0, 0], lean: 0,
    handR: f ? [-3.8, 0.7, 12.1] : [-4.3, 0.8, 12.2], handL: f ? [3.8, 0.3, 12.1] : [4.3, 0.2, 12.2], tool: [0, 0.3, -1],
  };
}
/** 歩きの脚と腕（道具を持たない腕は大きく振る）。 */
function walk(r: Rig, l: Look, f: number, swingR = true): number {
  const s = [1, 0, -1, 0][f], st = l.sex === 'f' ? 2.6 : 2.8, lift = l.sex === 'f' ? 1.1 : 1.2;
  r.stride = [s * st, -s * st];
  r.lift = [f === 3 ? lift : 0, f === 1 ? lift : 0];
  r.crouch = f % 2 ? -0.4 : 0;
  r.handL = add(r.handL, [0, s * 1.8, 0.2]);
  if (swingR) r.handR = add(r.handR, [0, -s * 1.8, 0.2]);
  return s;
}

/**
 * 職業の姿勢の癖（体つき）を、立つ・歩く姿のリグに付ける。ほかの姿（働く・攻撃・倒れる）や、
 * 立ち姿から作る姿（のけぞる・倒れ伏す・攻撃の戻り）には付けない（resident.ts の rigOf0。付けると、横たわる頭が地面に着かず、道具が届かない）。務めのない老人には付けない。
 */
export function posture(l: Look, r: Rig): Rig {
  if (l.age !== 'adult') return r;
  switch (l.job) {
    // 墓守：背を丸めて前へ倒れ、手も肩と一緒に前へ出る。
    case 'gravekeeper': r.lean += 0.22; shiftHands(r, [0, 1.3, -0.3]); break;
    case 'gatherer': bend(r, l, 0.1); break; // 斧を担いで少し前かがみ
    case 'peddler': bend(r, l, 0.15); break; // 背負子の重みで前かがみ
    case 'bellringer': r.stoop = (r.stoop ?? 0) + 0.55; break; // 肩が丸く、首が前へ出る
    case 'exorcist': bend(r, l, -0.04); break; // 背筋を伸ばす
    case 'hunter': {
      // 獲物に忍び寄る、腰を少し落とした構え。肩も同じだけ下がるので、手も下げる。
      const c = 0.6;
      r.crouch += c; shiftHands(r, [0, 0, -c]);
      bend(r, l, 0.05);
      break;
    }
  }
  return r;
}

/**
 * 腰を軸に胴を a だけ前へ倒し、手と肘を肩と一緒に前へ出す（下げた手も、担いだ手も、肩から下がっているので肩と同じだけ動く）。
 */
function bend(r: Rig, l: Look, a: number): void {
  const arm = torsoLen(l) + frameOf(l).torso; // 腰から肩まで
  r.lean += a;
  shiftHands(r, [0, arm * Math.sin(a), -arm * (1 - Math.cos(a))]);
}

/** 手と肘、手に付いた物（抱えた石・摘んだ薬草・穂の束・鐘の綱）を、肩と一緒に d だけ動かす。 */
function shiftHands(r: Rig, d: V3): void {
  const o = (p: V3 | undefined): V3 | undefined => (p ? add(p, d) : undefined);
  r.handR = add(r.handR, d); r.handL = add(r.handL, d);
  r.elbowR = o(r.elbowR); r.elbowL = o(r.elbowL); r.stone = o(r.stone); r.herb = o(r.herb); r.sheaf = o(r.sheaf); r.rope = o(r.rope);
}

export function rigJob(l: Look, pose: ResPose, f: number): Rig {
  if (l.age === 'elder') return rigElder(l, pose, f);
  switch (l.job) {
    case 'gatherer': return rigGatherer(l, pose, f);
    case 'hunter': return rigHunter(l, pose, f);
    case 'carpenter': return rigCarpenter(l, pose, f);
    case 'blacksmith': return rigSmith(l, pose, f);
    case 'priest': return rigPriest(l, pose, f);
    case 'watchman': return rigWatch(l, pose, f);
    case 'gravekeeper': return rigGrave(l, pose, f);
    case 'peddler': return rigPeddler(l, pose, f);
    case 'bellringer': return rigBell(l, pose, f);
    case 'exorcist': return rigBell(l, pose, f); // 香炉も手鐘と同じく、下げて振る
    default: return rest(l);
  }
}

/**
 * 採集人：斧は、ふだん右肩に担ぐ（手は胸の前、柄は肩の上を越え、斧の頭は肩の後ろ）。
 * 働く：振り上げる → 前の低い所へ打ち下ろす。攻撃：振り上げる → 前へ振り出す（柄は水平） → 体の前を振り抜く。
 */
function rigGatherer(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l);
  const fem = l.sex === 'f', dz = fem ? 0 : 0.9; // 男は肩が 0.9 高い
  const carry = () => {
    r.handR = [-2.0, 2.0, 15.0 + dz]; r.elbowR = [-4.0, 0.6, 13.2 + dz];
    r.tool = [-0.42, -0.38, 0.82]; // 肩の上に乗せ、斧の頭は頭の外（ドット絵：柄は縦から 30 度ほど外へ）
  };
  // 振り上げ：手は頭の上の外、斧は外と後ろへ傾ける（ドット絵：正面から見て柄が外へ斜めに立つ）。
  const raise = () => { r.handR = [-3.5, -0.9, 23.0 + dz]; r.tool = [-0.4, -0.5, 0.77]; r.lean = -0.08; };
  switch (pose) {
    case 'idle': carry(); r.bob = f ? 0.7 : 0; break;
    case 'walk': {
      carry();
      const s = walk(r, l, f, false);
      r.handR = add(r.handR, [0, 0, Math.abs(s) * 0.15]);
      break;
    }
    case 'work':
      if (f === 0) raise();
      else { r.crouch = 1; r.lean = 0.16; r.handR = [-1.2, 4.4, 12.6 + dz]; r.tool = [0.06, 0.62, -0.78]; r.handL = add(r.handL, [0, 1.2, 0.3]); }
      break;
    case 'attack':
      if (f === 0) { raise(); r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.4, 5.6, 15.2 + dz]; r.tool = [0.05, 1, -0.05]; }
      if (f === 2) { r.lean = 0.12; r.stride = [1.8, -1.6]; r.handR = [1.4, 5, 11.2 + dz]; r.tool = [0.45, 0.55, -0.7]; }
      break;
    case 'down': r.handR = [-3.9, 0.5, 11.6 + dz]; r.tool = [0, 0.06, -1]; break;
  }
  return r;
}

/**
 * 片手で振る道具（槌など）の、働く・攻撃の手と柄の向き。働く：振り上げる → 前の低い所へ打ち下ろす。
 * 攻撃：振り上げる → 前へ振り出す（柄は水平） → 体の前を振り抜く。dz は肩の高さの違い（男は女より 0.9 高い）。
 */
function swing(r: Rig, pose: ResPose, f: number, dz: number): void {
  const raise = () => { r.handR = [-3.5, -0.9, 23.0 + dz]; r.tool = [-0.4, -0.5, 0.77]; r.lean = -0.08; };
  if (pose === 'work') {
    if (f === 0) raise();
    else { r.crouch = 1; r.lean = 0.16; r.handR = [-1.2, 4.4, 12.6 + dz]; r.tool = [0.06, 0.62, -0.78]; r.handL = add(r.handL, [0, 1.2, 0.3]); }
  }
  if (pose === 'attack') {
    if (f === 0) { raise(); r.stride = [0.8, -0.8]; }
    if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-1.4, 5.6, 15.2 + dz]; r.tool = [0.05, 1, -0.05]; }
    if (f === 2) { r.lean = 0.12; r.stride = [1.8, -1.6]; r.handR = [1.4, 5, 11.2 + dz]; r.tool = [0.45, 0.55, -0.7]; }
  }
}

/** 大工：槌はふだん右手に下げる（頭は膝の高さ）。歩く時は両腕を振る。働く・攻撃は振る道具の姿。 */
function rigCarpenter(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.tool = [-0.32, 0.2, -1]; // 下げた槌の頭は、スカートの外へ（体に沿わせると裾に隠れる）
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f); r.tool = [-0.32, 0.2 - s * 0.35, -1]; break; }
    case 'work': case 'attack': swing(r, pose, f, dz); break;
  }
  return r;
}

/**
 * 鍛冶屋：右手に重い槌、左手に火ばさみ（先に焼けた鉄）。ふだんはどちらも下げる（肩幅が広いので手も外）。
 * 働く・攻撃は、槌を振りながら、火ばさみを胸の前に立てて構える（ドット絵の左手の「構え」）。
 */
function rigSmith(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l);
  r.handR = [-4.8, 0.9, 12.2]; r.handL = [4.8, 0.3, 12.2];
  r.tool = [-0.3, 0.2, -1]; r.toolL = [0.25, 0.25, -1];
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f); r.tool = [-0.3, 0.2 - s * 0.35, -1]; r.toolL = [0.25, 0.25 + s * 0.35, -1]; break; }
    case 'work': case 'attack':
      swing(r, pose, f, 0.9);
      r.handL = [3.4, 3.4, 18.6]; r.toolL = [0.2, 0.35, 1]; // 火ばさみを胸の前に立てる
      break;
  }
  return r;
}

/**
 * 司祭：道具を持たない。働く 1：両手を頭の脇へ上げて祈る。働く 2：胸の前で手を合わせ、頭を垂れる。
 * 攻撃（ドット絵：素手の「引く → 打つ → 下ろす」）：拳を胸へ引き、踏み込んで前へ打ち出し、腕を下ろす。
 */
function rigPriest(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? -0.9 : 0;
  r.handR = [-3.9, 1.0, 12.4 + dz]; r.handL = [3.9, 0.8, 12.4 + dz]; // 長衣の袖の手は、少し前
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': walk(r, l, f); r.stride = r.stride.map((v) => v * 0.8) as [number, number]; break;
    case 'work':
      if (f === 0) { r.handR = [-2.7, 1.3, 24.0 + dz]; r.handL = [2.7, 1.3, 24.0 + dz]; r.lean = -0.06; }
      else { r.handR = [-0.75, 2.6, 16.4 + dz]; r.handL = [0.75, 2.6, 16.4 + dz]; r.bob = 0.8; r.stoop = 0.6; }
      break;
    case 'attack':
      if (f === 0) { r.handR = [-2.6, 0.2, 16.8 + dz]; r.lean = -0.04; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.2, -1.8]; r.handR = [-1.3, 6.2, 16.0 + dz]; }
      if (f === 2) { r.lean = 0.05; r.stride = [0.8, -0.6]; }
      break;
  }
  return r;
}

/**
 * 見張り：槍はふだん右手で体の脇に立てる（石突きは地面の近く）。
 * 働く：腰の脇で後ろへ引く（柄は水平）→ 斜め上へ立てて構える。攻撃：引く → 踏み込んで前へ突く → 構える。両手で持つ。
 */
function rigWatch(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.handR = [-4.0, 1.1, 12.4 + dz]; r.tool = [0, 0, 1];
  const two = (hr: V3, td: V3, gap: number) => { r.handR = hr; r.tool = td; r.handL = add(hr, scale(norm(td), gap)); };
  const pull = () => two([-2.6, -1.4, 13.0 + dz], [0.12, 1, 0.04], 4.2);
  const guard = () => two([-1.6, 2.2, 13.2 + dz], [0.06, 0.38, 0.92], 4.0);
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f, false); r.handR = add(r.handR, [0, -s * 0.5, 0]); break; }
    case 'work': if (f === 0) pull(); else guard(); break;
    case 'attack': thrustRig(r, f, dz, l.aim ?? 0); break;
    case 'down': r.handR = [-3.9, 0.6, 12.0 + dz]; r.tool = [0, 0.04, 1]; break;
  }
  return r;
}

/**
 * 槍の突き（見張りの住民と、槍を持った主人公）：
 * 0 溜め（両手を右の腰まで大きく引き、体を後ろへひねる） → 1 突く（大きく踏み込み、腕を伸ばし切る。ここで当たる）
 * → 2 突き切った姿を少し残す（わずかに引く）。戻りは 2 と立ち姿の間（rigOf）。
 * aim は狙う相手の高さ：-1 は低い敵（犬・甲虫・地を這う虫）へ斜め下、1 は宙の鴉へ斜め上。
 */
export function thrustRig(r: Rig, f: number, dz: number, aim: number): void {
  const two = (hr: V3, td: V3, gap: number) => { r.handR = hr; r.tool = norm(td); r.handL = add(hr, scale(r.tool, gap)); };
  const pitch = aim < 0 ? -0.5 : aim > 0 ? 0.55 : 0.02, zA = aim < 0 ? -1.8 : aim > 0 ? 1.6 : 0;
  r.thrust = true;
  if (f === 0) {
    two([-3.4, -4.2, 12.6 + dz + zA * 0.4], [0.1, 1, pitch * 0.6], 4.0);
    r.lean = -0.1; r.stride = [0.4, -1.0]; r.elbowR = [-5.4, -2.6, 14.6 + dz];
    return;
  }
  if (f === 3) {
    // 引き戻す：手を胸の前へ戻し、穂先を立て始める（突き切った姿から立ち姿へつなぐ）。
    two([-2.6, 1.0, 13.0 + dz], [0.06, 0.62, 0.78], 4.0);
    r.lean = 0.04; r.stride = [1.2, -1.0];
    return;
  }
  const ext = f === 1 ? 7.6 : 6.6;
  two([-1.0, -1.2 + ext, 13.6 + dz + zA], [0.03, 1, pitch], 4.8);
  r.crouch = aim < 0 ? 2.0 : 1.2; r.lean = aim < 0 ? 0.26 : 0.18; r.stride = [3.2, -2.4];
}

/** 墓守：鋤はふだん右手で刃を上にして立てる（ドット絵の「杖のように持つ」）。働く・攻撃は振る道具の姿。 */
function rigGrave(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.handR = [-3.9, 1.2, 12.4 + dz]; r.tool = [-0.04, 0.03, 1]; r.handL = [3.9, 0.8, 12.4 + dz];
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f, false); r.stride = r.stride.map((v) => v * 0.8) as [number, number]; r.handR = add(r.handR, [0, -s * 0.5, 0]); break; }
    case 'work': case 'attack': swing(r, pose, f, dz); break;
    case 'down': r.handR = [-3.9, 0.6, 12.0 + dz]; r.tool = [0, 0.04, -1]; break;
  }
  return r;
}

/**
 * 行商人：杖は右手で上の方を握り、ふだんは体の脇の少し前に突く（tool は手から杖の先への向き）。
 * 歩く時は杖を前へ出して突く。働く・攻撃は、握りの側を手に持ったまま振る道具の姿（先で打つ）。
 */
function rigPeddler(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.handR = [-3.9, 1.7, 12.4 + dz]; r.tool = [-0.06, 0.1, -1];
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f, false); r.handR = add(r.handR, [0, -s * 0.9, 0.2]); r.tool = [-0.06, 0.1 + s * 0.22, -1]; break; }
    case 'work': case 'attack': swing(r, pose, f, dz); r.reach = 7.4; break; // 振る時は杖の中ほどを握る
    case 'down': r.handR = [-3.9, 0.6, 12.0 + dz]; r.tool = [0, 0.04, -1]; r.noBasket = true; break;
  }
  return r;
}

/** 鐘つき：手鐘はふだん右手に下げる。働く：振り上げて鳴らす → 前の低い所へ振り下ろす。攻撃は振る道具の姿。 */
function rigBell(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.tool = [-0.45, 0.25, -1]; // 下げた鐘は体の外へ（脚に隠れないように）
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': { const s = walk(r, l, f); r.tool = [-0.45, 0.25 - s * 0.4, -1]; break; }
    case 'work': case 'attack': swing(r, pose, f, dz); break;
  }
  return r;
}

/**
 * 老人：背が曲がり（胴を少し前へ倒し、頭をさらに前へ出す）、杖を体の前に突く（ドット絵：杖を持つ手を前へ 2 出す）。
 * 歩幅は小さい（ドット絵の歩きの振れ幅 1）。働く・攻撃は、杖の中ほどを握って振る。
 */
function rigElder(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), fem = l.sex === 'f', dz = -1.0 + (fem ? -0.0 : 0.9); // 脚が 1 短い
  r.lean = 0.13; r.stoop = 0.9;
  r.handR = [-3.4, 3.4, 11.6 + dz]; r.tool = [-0.08, 0.22, -1]; r.reach = 11.0;
  r.handL = fem ? [3.6, 0.9, 11.4 + dz] : [4.0, 0.8, 11.5 + dz];
  switch (pose) {
    case 'idle': r.bob = f ? 0.6 : 0; break;
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 1.3, -s * 1.3]; r.lift = [f === 3 ? 0.6 : 0, f === 1 ? 0.6 : 0];
      r.handL = add(r.handL, [0, s * 0.9, 0]);
      r.handR = add(r.handR, [0, -s * 0.6, 0.2]); r.tool = [-0.08, 0.22 + s * 0.12, -1];
      break;
    }
    case 'work': case 'attack': swing(r, pose, f, dz); r.lean += 0.06; r.reach = 7.4; break;
    case 'down': r.handR = [-3.9, 0.6, 11.0 + dz]; r.tool = [0, 0.04, -1]; r.reach = 9; r.lean = 0; r.stoop = 0; break;
  }
  return r;
}

/**
 * 狩人：弓は左手。ふだんは体の脇に縦に下げ、弓の背を外と前の間へ向ける（前へ向けると正面から一本の線、真横へ向けると先が脚に刺さる）。
 * 引き絞る姿は、左腕を前へ伸ばして弓を立て、右手で弦を胸まで引く（体は正面のまま。ドット絵と同じ）。
 * 働く（狩り。4 フレーム）：弓を上げて矢をつがえる → 引き絞る → 放つ → 弓を下ろす。攻撃：引き絞る → 放った右手が後ろへ抜ける → 両腕を下ろす。
 */
function rigHunter(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l);
  r.handL = [4.6, 0.4, 12.2]; r.toolL = [0, 0, 1]; r.belly = [1, 0.3, 0]; // 弓の背は外（少し前）へ。正面からも弧が見える
  const aim = () => {
    r.handL = [2.4, 6.7, 17.3]; r.toolL = norm([0.5, 0, 1]); r.belly = [0.45, 1, 0]; // 弓を外へ傾けて構える（正面と背中から見ても、弓が体に重ならない）
    r.handR = [-0.6, 1.9, 17.8]; r.elbowR = [-4.5, -0.3, 18.2];
  };
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': walk(r, l, f); break;
    case 'work':
      // 狩り：0 弓を上げて矢をつがえる → 1 引き絞って狙う → 2 放つ（右手が後ろへ抜ける） → 3 弓を下ろす。
      if (f === 0) { r.handL = [3.0, 5.2, 16.4]; r.toolL = norm([0.4, 0.05, 1]); r.belly = [0.45, 1, 0]; r.handR = [0.2, 5.0, 16.6]; }
      if (f === 1) { aim(); r.drawn = true; r.lean = -0.04; }
      if (f === 2) { aim(); r.handR = [-2.7, -1.7, 18.0]; r.elbowR = [-4.6, 0.6, 16.4]; }
      if (f === 3) { r.handL = [3.4, 4.0, 15.0]; r.toolL = norm([0.1, 0.2, 1]); r.belly = [0.5, 1, 0]; r.handR = [-4.0, 0.6, 13.6]; }
      break;
    case 'attack':
      if (f === 0) { aim(); r.drawn = true; }
      if (f === 1) { aim(); r.handR = [-2.7, -1.7, 18.0]; r.elbowR = [-4.6, 0.6, 16.4]; }
      break;
  }
  return r;
}

/**
 * 主人公（ドット絵の heroSprite：住民の姿のまま、手の物と左手の丸盾か松明で戦う。姿は騎士と同じ）。
 * 立つ・歩きは右手の道具を下げ、丸盾は脇に面を外へ、松明は胸の前に掲げる。攻撃：振り上げる → 体の前を横に薙ぐ
 * （軌跡は画面の上に描く） → 振り抜く。受ける：盾を体の前へ（松明の時は道具を斜めに立てて受ける）。
 * 回避：後ろと横へは盾を前に上げて跳び退き、前へは低く踏み込む（宙と着地の 2 フレームずつ。騎士と同じ型）。怯む：両腕が外へ跳ね、体が反る。
 */
export function rigHero(l: Look, off: Off, pose: string, f: number, weapon?: string): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.hero = off; r.tool = [-0.3, 0.2, -1]; r.shieldN = [0.85, 0.5, 0];
  r.handL = off === 'torch' ? [3.0, 2.8, 15.6 + dz] : [4.0, 0.6, 12.6 + dz];
  if (off === 'torch') r.toolL = [0.08, 0.08, 1];
  switch (pose) {
    case 'idle': r.bob = f ? 0.7 : 0; break;
    case 'walk': {
      const s = walk(r, l, f, off === 'shield');
      if (off === 'torch') r.handL = [3.0, 2.8, 15.6 + dz];
      r.tool = [-0.3, 0.2 - s * 0.35, -1];
      break;
    }
    case 'dodge': {
      // 回避（騎士と同じ型）。跳ぶ向きで姿を分ける：0・1 は後ろと横へ跳び退く、2・3 は前へ低く踏み込む。
      if (f < 2) {
        // 盾を前に上げ、0 は両足が浮いて後ろ足を伸ばし（胴は少し反る）、1 は低く着地して踏ん張る。
        if (f === 0) { r.crouch = -0.6; r.lean = -0.14; r.stride = [1.8, -3.2]; r.lift = [2.0, 3.0]; }
        else { r.crouch = 3; r.lean = 0.2; r.stride = [2.4, -3.2]; }
        const hz = 13.6 + dz - r.crouch * 0.8;
        r.handR = [-3.9, 1.8, hz]; r.tool = [-0.15, 0.6, -0.78];
        if (off === 'shield') { r.handL = [2.0, 3.0, hz + 1.2]; r.shieldN = [0.3, 0.95, 0]; }
        else r.handL = [3.0, 2.8, hz + 2];
      } else {
        // 胴を前へ倒し、2 は前足を大きく出して後ろ足で蹴り、3 は前へ低く着地する。手の物は後ろへ引き、盾は正面に構える。
        if (f === 2) { r.crouch = 1.2; r.lean = 0.3; r.stride = [2.8, -2.8]; r.lift = [0, 1.8]; }
        else { r.crouch = 2.6; r.lean = 0.34; r.stride = [3.0, -3.0]; }
        const hz = 13.0 + dz - r.crouch * 0.8;
        r.handR = [-3.9, -0.8, hz]; r.tool = [-0.2, -0.5, -0.84];
        if (off === 'shield') { r.handL = [1.6, 3.8, hz + 1.6]; r.shieldN = [0.15, 0.99, 0]; }
        else r.handL = [3.0, 3.2, hz + 2.4];
      }
      break;
    }
    case 'attack':
      if (weapon === 'spear' || (weapon === 'tool' && (l.job === 'watchman' || l.job === 'knight'))) { const hl = r.handL; thrustRig(r, f, dz, l.aim ?? 0); if (off === 'torch') r.handL = add(hl, [0, f ? 1.2 : -0.6, 0]); break; } // 松明は左手のまま、槍は片手で突く
      if (f === 0) { r.handR = [-3.5, -0.9, 23.0 + dz]; r.tool = [-0.4, -0.5, 0.77]; r.lean = -0.08; r.stride = [0.8, -0.8]; }
      if (f === 1) { r.crouch = 1; r.lean = 0.12; r.stride = [2.4, -2]; r.handR = [-0.4, 5.6, 13.8 + dz]; r.tool = [0.62, 0.78, -0.08]; }
      if (f >= 2) { r.lean = 0.1; r.stride = [2, -2]; r.handR = [2.2, 4.6, 11.6 + dz]; r.tool = [0.75, 0.25, -0.6]; } // 3（戻り）は振り抜いた姿のまま
      break;
    // 連撃の二段目・三段目。段ごとに振り方を変える（同じ振りの繰り返しに見えないように）。
    case 'attack2':
      if (weapon === 'spear' || (weapon === 'tool' && (l.job === 'watchman' || l.job === 'knight'))) {
        // 槍の二の突き：腰を深く落とし、さらに大きく踏み込んで低く突く。
        const hl = r.handL; thrustRig(r, f, dz, l.aim ?? 0);
        if (f === 1 || f === 2) { r.handR = add(r.handR, [0, 1.4, -1.6]); r.handL = add(r.handL, [0, 1.4, -1.6]); r.crouch += 1.4; r.lean += 0.08; r.stride = [3.8, -2.8]; }
        if (off === 'torch') r.handL = add(hl, [0, f ? 1.2 : -0.6, 0]);
        break;
      }
      if (weapon === 'stick' || weapon === 'mace' || weapon === 'staff') {
        // 棒の二打目：右の後ろへ引いて、体の前を水平に払う（足を払う低さ）。
        if (f === 0) { r.handR = [-5.0, -1.6, 13.2 + dz]; r.tool = [-0.85, -0.4, 0.1]; r.lean = -0.04; r.stride = [1.2, -1.2]; r.twist = -0.3; }
        if (f === 1) { r.crouch = 1.2; r.lean = 0.12; r.stride = [2.6, -2.2]; r.handR = [0.4, 6.0, 12.0 + dz]; r.tool = [0.55, 0.83, -0.1]; }
        if (f >= 2) { r.crouch = 1; r.lean = 0.1; r.stride = [2.2, -2]; r.handR = [3.8, 3.4, 11.6 + dz]; r.tool = [0.9, -0.3, -0.1]; r.twist = 0.25; }
        break;
      }
      // 剣の二段目：振り下ろした低い所から、手首を返して左下から右上へ斬り上げる。
      if (f === 0) { r.crouch = 1; r.lean = 0.14; r.stride = [1.8, -1.6]; r.handR = [2.6, 2.0, 10.6 + dz]; r.tool = [0.7, -0.2, -0.68]; }
      if (f === 1) { r.lean = -0.04; r.stride = [2.4, -2]; r.handR = [-2.2, 5.4, 18.0 + dz]; r.tool = [-0.55, 0.6, 0.58]; }
      if (f >= 2) { r.lean = -0.06; r.stride = [2, -1.8]; r.handR = [-3.4, 2.6, 20.0 + dz]; r.tool = [-0.5, -0.1, 0.86]; }
      break;
    case 'attack3':
      // 剣の三段目：右の後ろへ大きく引いて体をひねり、深く踏み込んで水平に薙ぎ払う。
      if (f === 0) { r.lean = -0.04; r.stride = [1.4, -1.4]; r.handR = [-5.4, -2.2, 14.0 + dz]; r.tool = [-0.85, -0.45, 0.1]; r.twist = -0.35; }
      if (f === 1) { r.crouch = 1.6; r.lean = 0.16; r.stride = [3.2, -2.6]; r.handR = [0.8, 6.4, 13.0 + dz]; r.tool = [0.6, 0.8, -0.05]; }
      if (f >= 2) { r.crouch = 1.4; r.lean = 0.12; r.stride = [3, -2.6]; r.handR = [4.2, 3.8, 12.6 + dz]; r.tool = [0.9, -0.2, -0.1]; r.twist = 0.3; }
      break;
    case 'block':
      r.crouch = 1; r.stride = [1.2, -1.2];
      if (off === 'shield') { r.handL = [1.1, 3.5, 15.2 + dz]; r.shieldN = [0.05, 1, 0]; }
      else { r.handR = [-2.6, 2.8, 15.6 + dz]; r.tool = [0.5, 0.2, 0.84]; }
      break;
    case 'hurt':
      r.crouch = 1; r.lean = -0.12;
      r.handR = [-6.0, -0.6, 15.6 + dz]; r.tool = [-0.8, 0.1, -0.5];
      if (off === 'shield') { r.handL = [5.8, -0.4, 15.6 + dz]; r.shieldN = [0.7, 0.3, 0.65]; }
      break;
    case 'down': r.handR = [-3.9, 0.5, 11.6 + dz]; r.tool = [0, 0.06, -1]; r.handL = [3.9, 0.6, 11.8 + dz]; r.shieldN = [0.2, 1, 0]; r.toolL = [0, 0.1, -1]; break;
  }
  if (off === 'both' && weapon === 'sword' && (pose === 'idle' || pose === 'walk' || pose === 'block')) {
    r.handR = [-0.8, 4.8, 14.5 + dz - r.crouch];
    r.tool = [-0.53, 0.64, 0.55];
  }
  // 子どもは手の位置・腰の落とし方・歩幅を体の大きさに縮める（上の数は大人の体の物。そのままだと手が頭の高さに来る）。
  if (l.age === 'child') {
    const kid = (v: V3): V3 => [v[0] * 0.66, v[1] * 0.7, v[2] * 0.6];
    r.handR = kid(r.handR); r.handL = kid(r.handL); r.crouch *= 0.6;
    r.stride = [r.stride[0] * 0.75, r.stride[1] * 0.75]; r.lift = [r.lift[0] * 0.75, r.lift[1] * 0.75]; // 子どもの歩幅（rigChild の 2.1 ほど）
    if (weapon === 'stick' || weapon === 'mace' || weapon === 'staff') r.reach = 9; // 棒の長さ（hero.ts の heroTip と同じ）
  }
  if (off === 'both' && weapon === 'sword') r.handL = add(r.handR, scale(norm(r.tool), l.age === 'child' ? -1.5 : -2.2));
  return r;
}

/**
 * 左手の物：丸盾（板を並べた木の面・鉄の縁と中央の鉄の鋲・右上が欠けた古い盾。裏は革の帯）か、松明の柄（炎は画面の上）。
 * 盾は 1.2 より厚く。
 */
function heroOff(c: Ctx): void {
  const { m, g } = c;
  if (g.hero === 'both') return;
  if (g.hero === 'torch') {
    // 子どもは体に合わせて短い松明（炎の位置は hero.ts の heroFlame と合わせる）。
    const up = norm(g.toolL ?? [0, 0, 1]), hd = g.handL, t = c.kid ? 0.72 : 1;
    rod(c, Part.ItemL, add(hd, scale(up, -1.6 * t)), add(hd, scale(up, 3.2 * t)), WOOD, 0.62);
    m.cap(Part.ItemL, add(hd, scale(up, 3.0 * t)), add(hd, scale(up, 4.0 * t)), 0.75, LEATHER_D);
    return;
  }
  const n = norm(g.shieldN ?? [1, 0, 0]);
  let up = norm(cross(cross(n, [0, 0, 1]), n));
  if (Math.hypot(...up) < 0.3) up = [0, 0, 1];
  const side = cross(up, n);
  const sc = add(g.handL, scale(n, 1.0));
  // 子どもは体に合わせて小さな盾。
  const k = c.kid ? 0.72 : 1;
  m.fill(Part.ItemL, add(sc, [-5, -5, -5]), add(sc, [5, 5, 5]), (x, y, z) => {
    const d = sub([x, y, z], sc), al = dot(d, n), u = dot(d, side) / k, v = dot(d, up) / k, rr = Math.hypot(u, v);
    if (Math.abs(al) > 0.7 || rr > 3.6) return 0;
    if (u > 1.7 && v > 1.7 && rr > 2.7) return 0; // 欠けた縁
    if (al < -0.15) return Math.abs(v) < 0.45 || Math.abs(v - 1.6) < 0.4 ? LEATHER_D : WOOD; // 裏の革の帯
    if (rr > 2.95) return IRON_D;
    if (rr < 0.75) return IRON;
    return (Math.floor((u + 8) / 1.15) % 2) ? WOOD : ROPE_D;
  });
}

/**
 * 起き上がった住民（ドット絵の risenSprite と、屍者の姿 undeadPose('zombie')）：背を深く曲げ（首から上を前へ）、
 * 両腕を前へ伸ばす。道具は持たない。歩きは小さく、足を上げず、頭が上下する。
 * 攻撃：両腕を振り上げる → 踏み込んで前の下へ打ち下ろす → 伸ばした腕に戻る。構え：両手を顔の前へ。
 * よろめき：両腕が外へ開き、体が後ろへ反る（2 フレーム目は膝が沈む）。
 */
export function rigRisen(l: Look, pose: string, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9;
  r.bare = true; r.lean = 0.2; r.stoop = 1.4;
  r.handR = [-2.3, 6.2, 15.4 + dz]; r.handL = [2.3, 6.0, 15.2 + dz];
  switch (pose) {
    case 'walk': {
      const s = [1, 0, -1, 0][f];
      r.stride = [s * 1.5, -s * 1.5]; r.bob = f % 2 ? 0.8 : 0;
      r.handR = add(r.handR, [0, -s * 0.5, 0]); r.handL = add(r.handL, [0, s * 0.5, 0]);
      break;
    }
    case 'attack':
      if (f === 0) { r.handR = [-2.7, 3.2, 23.2 + dz]; r.handL = [2.7, 3.2, 23.2 + dz]; r.lean = 0.04; }
      if (f === 1) { r.crouch = 1; r.lean = 0.36; r.stride = [2.4, -2]; r.bob = 0.8; r.handR = [-1.7, 8.0, 12.0 + dz]; r.handL = [1.7, 8.0, 12.0 + dz]; }
      break;
    case 'guard':
      if (l.hanged) { // 吊られている：腕は力なく垂れ、頭が傾き、脚はそろってつま先が下を向く
        r.lean = 0; r.stoop = 0; r.bob = 0.8; r.headDx = 0.9; r.dangle = true;
        r.handR = [-3.9, 0.3, 11.6 + dz]; r.handL = [3.9, 0.3, 11.6 + dz];
        break;
      }
      r.crouch = 1; r.handR = [-1.2, 4.2, 19.0 + dz]; r.handL = [1.2, 4.2, 19.2 + dz]; break;
    case 'stagger':
      r.lean = -0.12 + f * 0.05; r.crouch = f; r.stoop = 0.6;
      r.handR = [-5.6, 0.6, 16.4 + dz]; r.handL = [5.6, 1.2, 16.0 + dz];
      break;
    case 'down': r.lean = 0; r.stoop = 0; r.handR = [-3.9, 0.5, 12.0 + dz]; r.handL = [3.9, 0.4, 12.0 + dz]; r.noBasket = true; break;
    case 'emerge': emergeRisen(r, f, dz); break;
  }
  return r;
}

/**
 * 土の下から這い出す（描く側が画像を沈め、土の線より上だけを見せる）：0 片手が土を突き破って上へ伸びる・
 * 1 両手で土の縁をつかむ（頭はまだ土の中）・2 土を押して頭と肩が出る（肘を張る）・3 前へ身を乗り出し、腰まで出る・
 * 4 片膝を立てて脚を引き抜く・5 前かがみのまま立ち上がる。1〜3 は両手の高さが土の線になる（risenEmergeGrip）。
 */
function emergeRisen(r: Rig, f: number, dz: number): void {
  switch (f) {
    case 0: r.lean = 0.05; r.stoop = 1.0; r.handR = [-2.4, 2.0, 26.6 + dz]; r.handL = [3.9, 0.4, 12.0 + dz]; break;
    case 1: r.lean = 0.1; r.stoop = 1.6; r.handR = [-4.6, 3.0, 21.4 + dz]; r.handL = [4.6, 2.6, 21.4 + dz]; break;
    case 2:
      r.lean = 0.32; r.stoop = 1.6;
      r.handR = [-5.8, 3.6, 17.4 + dz]; r.handL = [5.8, 3.2, 17.4 + dz];
      r.elbowR = [-6.4, 0.6, 20.6 + dz]; r.elbowL = [6.4, 0.4, 20.6 + dz];
      break;
    case 3: r.lean = 0.5; r.stoop = 1.2; r.handR = [-3.8, 6.8, 11.4 + dz]; r.handL = [3.8, 6.4, 11.4 + dz]; break;
    case 4: r.crouch = 4; r.lean = 0.45; r.stride = [2.6, -2.2]; r.lift = [2.4, 0]; r.handR = [-2.2, 5.0, 9.6]; r.handL = [3.4, 4.0, 10.2]; break;
    default: r.crouch = 1.6; r.lean = 0.3; r.stride = [1.2, -1.2]; r.handR = [-2.3, 5.4, 13.4 + dz]; r.handL = [2.3, 5.2, 13.4 + dz];
  }
}

/** 這い出す姿 f で、両手が土の縁に着いている高さ（手の下の面。1〜3 の姿で画像をこれだけ沈める）。 */
export function risenEmergeGrip(l: Look, f: number): number {
  const g = rigRisen(l, 'emerge', f);
  return Math.min(g.handR[2], g.handL[2]) - 0.8;
}

/**
 * 吊られ屍の首の縄：首に巻いた輪と結び目。吊られている間は結び目から真上へ（体の上の外まで）まっすぐ伸び、
 * 落ちた後は切れた端が胸へ垂れて揺れる（ドット絵の noose）。
 */
function noose(c: Ctx): void {
  const { m, T, sho, g, hc } = c;
  const nz = sho + 1.0;
  m.fill(Part.Extra, ...c.B([-3, -3, nz - 1], [3, 3, nz + 1]), (x, y, z) => {
    const [lx, ly, lz] = c.Ti(x, y, z);
    const rr = Math.hypot(lx, ly - 0.1);
    return Math.abs(lz - nz) < 0.5 && rr < 1.7 && rr > 0.9 ? ROPE : 0;
  });
  const knot = T([1.2, 0.6, nz + 0.4]);
  m.ell(Part.Extra, knot, 0.65, 0.65, 0.65, ROPE);
  if (g.dangle) rod(c, Part.Extra, add(knot, [0.2, -0.2, 0.5]), [hc[0] + 1.6, hc[1] - 0.3, 45.5], ROPE, 0.55);
  else {
    const sw = (g.bob > 0 ? 1 : 0) * 0.5;
    m.cap(Part.Extra, knot, add(knot, [0.2 + sw, 0.5, -1.4]), 0.45, ROPE);
    m.cap(Part.Extra, add(knot, [0.2 + sw, 0.5, -1.4]), add(knot, [0.5 + sw, 0.7, -2.8]), 0.45, ROPE_D);
  }
}

/** 屍者の顔：片目だけ淡く光り（光る目は残す）、もう片方は暗い眼窩、その下に暗い口（ドット絵の屍者の顔）。 */
export function risenFace(c: Ctx): void {
  const { m, hc, g } = c;
  const n = rotX([0, 1, 0], [0, 0, 0], g.lean);
  m.feature(add(hc, [-0.85, 2.25, 0.05]), n, ZEYE);
  m.feature(add(hc, [0.85, 2.25, 0.05]), n, SOCKET);
  m.feature(add(hc, [0, 2.2, -1.25]), n, SOCKET);
}

// ---------------------------------------------------------------------------------------------
// 体の差し替え
// ---------------------------------------------------------------------------------------------

/** 袖の素材。 */
export function armMat(c: Ctx): number {
  switch (c.G.sleeve) {
    case 'skin': return SKIN;
    case 'shirt': return SHIRT;
    case 'hood': return HOOD;
    default: return CLOTH;
  }
}

/** 務めの胴（長衣・スカートのない女の上着など）。作ったら true。 */
export function torsoOf(c: Ctx): boolean {
  if (c.kid && c.fem) { childDress(c); return true; }
  if (c.G.robe) { robe(c); return true; }
  if (c.fem && !c.G.skirt && !c.kid) { tunicF(c); return true; }
  if (c.G.quilt) { tunicF(c); return true; }
  return false;
}

/** その高さでの脚の前の縁（いちばん前の脚）と後ろの縁。脚を包む布の裾を、脚に合わせて伸ばす。 */
export function legSpan(c: Ctx, z: number, rad = 1.05): [number, number] {
  let fr = -9, bk = 9;
  for (const [a, k, f] of c.legs) {
    const [p, q] = z >= k[2] ? [a, k] : [k, f];
    const t = Math.max(0, Math.min(1, (p[2] - z) / (p[2] - q[2] || 1)));
    const y = p[1] + (q[1] - p[1]) * t;
    fr = Math.max(fr, y + rad); bk = Math.min(bk, y - rad);
  }
  return [fr, bk];
}

/**
 * スカートをはかない女の上着（見張り・祓い手）と、綿入れ：男の上着と同じ形（肩から腰、帯の下に短い裾）を、
 * 女は細めに（ドット絵の女の胴は男と同じ幅だが、立体では女の体つきに合わせる）。
 * 綿入れは刺し子の点（ドット絵：一段おきの市松の暗い点）を、暗い一段の点の列で入れる。
 */
function tunicF(c: Ctx): void {
  const { m, Ti, sho, belt, hip, fem, G } = c;
  const k = (fem ? 0.9 : 1) * c.F.wide, SH = G.shirt != null ? SHIRT : CLOTH, SHD = G.shirt != null ? SHIRT_D : CLOTH_D;
  m.fill(Part.Body, ...c.B([-5, -4, hip - 4], [5, 5, sho + 1.5]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.6 || lz < hip - 3) return 0;
    let hw: number, hd = 1.6 * (fem ? 0.95 : 1);
    if (lz < belt) { const t = (belt - lz) / 3; hw = 3.2 + t * 0.7; hd = 1.8 + t * 0.5; }
    else if (lz > sho - 1.2) hw = 3.6 - (lz - (sho - 1.2)) * 0.8;
    else hw = 3.0 + (lz - belt) * 0.08;
    hw *= k; hd *= c.F.deep;
    if (Math.abs(lx) > hw || Math.abs(ly) > hd) return 0;
    if (ly > 0.2 && lz > sho - 0.5 - Math.max(0, 0.6 - Math.abs(lx) * 0.5) && Math.abs(lx) < 1.5) return 0; // 襟ぐり
    if (lz < hip - 2.2) return hsh(lx, 0, 0, 9) < 0.3 ? 0 : SHD;
    if (G.quilt) {
      const u = Math.abs(ly) > hd - 0.6 ? lx : ly * 1.3 + (lx > 0 ? 9 : 0); // 前後の面は横、脇の面は奥行きで数える
      const row = Math.floor(lz / 1.25);
      if (((lz / 1.25) % 1) < 0.42 && (((u / 1.25 + row * 0.5) % 1) + 1) % 1 < 0.5) return SHD;
    }
    return SH;
  });
}

/**
 * 女の子の服：上は男の子の上着と同じ細い胴（角の丸い四角・丸い襟ぐり）、帯から下は足首の少し上までのスカート
 * （ドット絵の子どものスカートは足元の 1 段上まで）。裾へ広がり、縦の襞と裾の一回りは暗い。歩く脚に合わせて裾を伸ばす。
 */
function childDress(c: Ctx): void {
  const { m, Ti, sho, belt, hip } = c;
  const hem = 1.5;
  m.fill(Part.Body, ...c.B([-5, -5, hem - 0.5], [5, 6, sho + 1.5]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.5 || z < hem) return 0;
    if (lz > belt) {
      let hw: number, hd: number;
      if (lz > sho - 1.0) { hw = 2.25 - (lz - (sho - 1.0)) * 0.75; hd = 1.4; }
      else { const t = Math.max(0, Math.min(1, (lz - hip) / (sho - 1.0 - hip))); hw = 2.15 + t * 0.1; hd = 1.5 - t * 0.1; }
      if ((lx / hw) ** 4 + (ly / hd) ** 4 > 1) return 0;
      if (ly > 0.2 && lz > sho - 0.45 - Math.max(0, 0.5 - Math.abs(lx) * 0.45) && Math.abs(lx) < 1.3) return 0;
      return CLOTH;
    }
    const t = Math.min(1, (belt - z) / (belt - hem));
    const hw = 2.3 + t * 1.25;
    const [fr, bk] = legSpan(c, z, 0.85);
    const hdF = Math.max(1.6 + t * 0.7, fr + 0.3), hdB = Math.max(1.6 + t * 0.7, -bk + 0.3);
    if ((x / hw) ** 2 + (y / (y > 0 ? hdF : hdB)) ** 2 > 1) return 0;
    if (z < hem + 0.55) return CLOTH_D;
    const th = Math.atan2(y / (y > 0 ? hdF : hdB), x / hw);
    if (t > 0.25 && (((th / (2 * Math.PI)) * 8) % 1 + 1) % 1 < 0.2) return CLOTH_D;
    return CLOTH;
  });
}

/**
 * 女の子の頭：男の子と同じく首はなく、頭が肩に乗る（大きさも同じ）。長い髪は顔の両脇から肩の外へ流れ（ドット絵：
 * 小さな頭の長い髪は、頭の外にも毛先を垂らして形を作る）、背へ肩甲骨の上まで垂れる。前髪は額に下りる。目は描かない。
 */
export function girlHead(c: Ctx): void {
  const { m, g, T, sho } = c;
  const neck = T([0, 0.25, sho - 0.4]);
  m.cap(Part.Head, neck, add(neck, [0, 0, 1.1]), 0.8, SKIN);
  m.ell(Part.Head, T([0, 0.65, sho - 0.15]), 1.1, 0.85, 0.65, SKIN);
  const hc = add(T([0, 0.3, sho + 2.05]), [0, 0, -g.bob]);
  c.hc = hc;
  const hairAt = (x: number, y: number, z: number): boolean => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    const rag = hsh(x, y, z, 11) < 0.3 ? 0.3 : 0;
    // 前の生え際は高め（見下ろしでは頭の上が広く見え、低いと顔が髪の下の細い帯になる）。
    if (dz > 0.8 + rag + Math.max(0, dy) * 0.3) return true;
    if (dy < -0.5) return true; // 後ろは下まで（背へ続く）
    if (Math.abs(dx) > 1.7 && dy < 0.9) return true; // 横は顔の脇まで
    return false;
  };
  const col = (x: number, _y: number, z: number) => (hsh(x * 1.3, 0, z * 0.4, 13) < 0.22 ? HAIR_D : HAIR);
  m.ell(Part.Head, add(hc, [0, -0.15, 0.1]), 2.6, 2.65, 2.62, (x, y, z) => (hairAt(x, y, z) && y - hc[1] < 1.3 ? col(x, y, z) : 0));
  m.ell(Part.Head, hc, 2.32, 2.32, 2.45, (x, y, z) => (hairAt(x, y, z) ? col(x, y, z) : SKIN));
  m.ell(Part.Head, T([0, 0.3 + 2.25, sho + 1.75 - g.bob]), 0.5, 0.5, 0.55, SKIN); // 鼻
  // 背へ垂れる髪。
  const low = sho - 2.3;
  m.fill(Part.Head, [hc[0] - 3, hc[1] - 4, low - 1], [hc[0] + 3, hc[1] + 0.5, hc[2]], (x, y, z) => {
    const [lx, ly, lz] = c.Ti(x, y, z);
    if (z > hc[2] - 0.3 || lz < low) return 0;
    const back = lz > sho + 0.3 ? hc[1] - Math.sqrt(Math.max(0, 1 - ((z - hc[2]) / 2.6) ** 2)) * 2.6 : -1.45;
    const yy = lz > sho + 0.3 ? y : ly, w = 2.15 - Math.max(0, sho - lz) * 0.12;
    if (Math.abs(lx) > w || yy > back + 0.3 || yy < back - 1.0) return 0;
    if (lz < low + (hsh(x, 0, 0, 17) < 0.4 ? 0.6 : 0)) return 0;
    return ((lx * 1.4) % 1.6 + 1.6) % 1.6 < 0.42 ? HAIR_D : HAIR;
  });
  // 横の髪：顔の両脇から肩の外へ。
  for (const sd of [-1, 1]) {
    m.cap(Part.Head, add(hc, [sd * 2.2, 0.0, 0.2]), T([sd * 2.55, 0.2, sho - 1.2]), 0.72, (x, _y, z) => col(x, 0, z));
    m.cap(Part.Head, add(hc, [sd * 2.1, -1.0, 0.0]), T([sd * 2.3, -0.8, sho - 1.6]), 0.75, HAIR);
  }
}

/**
 * 足元までの長衣（司祭・墓守）：肩から足首まで一枚。上は上着と同じ幅、帯から下はまっすぐ垂れて裾へ少し広がる
 * （ドット絵：6 段ごとに 1 ピクセル広がる）。縦の襞は暗い一段、裾の一回りも暗い。歩くと脚に押されて裾が前後へ伸びる。
 */
function robe(c: Ctx): void {
  const { m, Ti, sho, belt, hip } = c;
  const wide = (c.fem ? 0.9 : 1) * c.F.wide, deep = c.F.deep;
  const bot = 0.55;
  m.fill(Part.Body, ...c.B([-6, -6, bot - 0.5], [6, 7, sho + 1.5]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.6) return 0;
    if (z < bot) return 0;
    let hw: number, hdF: number, hdB: number;
    if (lz > belt) {
      hw = (lz > sho - 1.2 ? 3.6 - (lz - (sho - 1.2)) * 0.8 : 3.15 + (lz - belt) * 0.06) * wide;
      hdF = hdB = 1.65 * deep;
    } else {
      const t = Math.min(1, (belt - z) / (belt - bot)); // 0 腰 … 1 裾
      hw = (3.2 + t * 1.15) * wide;
      const [fr, bk] = legSpan(c, z);
      hdF = Math.max((1.75 + t * 0.6) * deep, fr + 0.35);
      hdB = Math.max((1.75 + t * 0.6) * deep, -bk + 0.35);
    }
    const yy = lz > belt ? ly : y, xx = lz > belt ? lx : x;
    if ((xx / hw) ** 2 + (yy / (yy > 0 ? hdF : hdB)) ** 2 > 1) return 0;
    // 襟ぐり（首の付け根を見せる）
    if (yy > 0.2 && lz > sho - 0.5 - Math.max(0, 0.6 - Math.abs(xx) * 0.5) && Math.abs(xx) < 1.5) return 0;
    if (z < bot + 0.6) return SHIRT_D;
    if (lz < hip) {
      const th = Math.atan2(yy / (yy > 0 ? hdF : hdB), xx / hw);
      if ((((th / (2 * Math.PI)) * 10) % 1 + 1) % 1 < 0.22) return SHIRT_D; // 縦の襞
    }
    return SHIRT;
  });
  if (c.G.symbol) {
    // 胸の金の聖印（縦 4・横 3。ドット絵と同じ形）。
    const { T } = c;
    // 頭巾の肩のケープ（裾は肩の 2.1 下）より下に置く。
    const y = 1.8 * c.F.deep; // 胸の面（長衣の奥行きは体つきで変わる）
    m.cap(Part.Body, T([-0.2, y, sho - 2.2]), T([-0.2, y, sho - 5.4]), 0.5, GOLD);
    m.cap(Part.Body, T([-1.45, y, sho - 3.1]), T([1.05, y, sho - 3.1]), 0.5, GOLD);
  }
}

/** 務めの帯（採集人から先）。作ったら true。農夫・薬師・男の子は false（resident.ts の中で作る）。 */
export function beltOf(c: Ctx): boolean {
  const { m, l, T, Ti, belt, fem, G } = c;
  if (isOld(l)) return false;
  if (G.belt === 'none') return true;
  // 帯の輪の大きさ：女はスカートの腰、男は上着の腰。
  if (c.kid) {
    // 子どもの細い革の帯と留め金（男の子と同じ）。
    m.fill(Part.Body, ...c.B([-4, -4, belt - 1], [4, 4, belt + 1]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - belt) > 0.45) return 0;
      return (lx / 2.55) ** 2 + (ly / (ly > 0 ? 1.85 : 1.7)) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(T([-0.6, 1.8, belt]), rotX([0, 1, 0], [0, 0, 0], c.g.lean), BUCKLE);
    return true;
  }
  const rx = (fem ? 2.95 : 3.45) * c.F.wide;
  let ryF = (fem ? 2.12 : 1.95) * c.F.deep, ryB = (fem ? 2.02 : 1.95) * c.F.deep;
  const at = belt + (fem ? 0.15 : 0.4);
  if (fem && !G.skirt && !G.robe) { ryF = ryB = 1.82 * c.F.deep; } // スカートのない女の上着の腰
  if (G.belt === 'rope') {
    m.fill(Part.Body, ...c.B([-5, -5, belt - 1], [5, 5, belt + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - at) > 0.5) return 0;
      return (lx / rx) ** 2 + (ly / (ly > 0 ? ryF : ryB)) ** 2 <= 1 ? ROPE : 0;
    });
    // 結び目と、垂れた端（ドット絵：前の右寄りに縄の端が 3 段垂れる）。
    const knot = T([-0.9, ryF - 0.05, at - 0.05]);
    m.ell(Part.Body, knot, 0.65, 0.6, 0.6, ROPE);
    m.cap(Part.Body, knot, T([-1.15, ryF + 0.2, at - 2.4]), 0.45, ROPE);
    m.ell(Part.Body, T([-1.15, ryF + 0.2, at - 2.5]), 0.5, 0.5, 0.45, ROPE_D);
  } else {
    m.fill(Part.Body, ...c.B([-5, -5, belt - 1], [5, 5, belt + 1.5]), (x, y, z) => {
      const [lx, ly, lz] = Ti(x, y, z);
      if (Math.abs(lz - at) > 0.5) return 0;
      return (lx / rx) ** 2 + (ly / (ly > 0 ? ryF : ryB)) ** 2 <= 1 ? BELT : 0;
    });
    m.feature(T([-1.2, ryF + 0.05, at]), rotX([0, 1, 0], [0, 0, 0], c.g.lean), BUCKLE);
  }
  if (G.coil) coil(c, rx, at);
  if (G.apron === 'short') apronTies(c);
  if (G.apron === 'long') longApron(c, ryF);
  if (G.pouch) pouch(c, rx, at);
  return true;
}
/**
 * 胸当てのある短い前掛けの紐（大工。薬師と同じ作り）：首に掛ける紐と、背中で交差して腰で結ぶ紐（結び目と垂れ）。
 */
function apronTies(c: Ctx): void {
  const { m, Tb, sho, belt } = c;
  for (const sd of [-1, 1]) {
    m.cap(Part.Body, Tb([sd * 1.7, 2.0, sho - 1.4]), Tb([sd * 1.0, -0.4, sho + 0.9]), 0.45, APRON_D);
    m.cap(Part.Body, Tb([sd * 2.5, -1.55, sho - 0.7]), Tb([-sd * 1.6, -1.5, belt + 0.7]), 0.45, APRON_D);
  }
  const tie = Tb([0, -2.0, belt + 0.2]);
  m.ell(Part.Body, tie, 0.75, 0.55, 0.55, APRON_D);
  m.cap(Part.Body, tie, Tb([-0.5, -2.3, belt - 1.9]), 0.45, APRON_D);
  m.cap(Part.Body, tie, Tb([0.6, -2.2, belt - 1.6]), 0.45, APRON_D);
}

/**
 * 膝までの革の前掛け（鍛冶屋）：胸から膝まで、体の前に一枚の厚い革。縁は暗く、裾は少し広がる。
 * 腰から下は脚の前に垂れ、前へ出た脚に押されて前へ出る（脚が革を突き抜けないように）。首紐と、背で交差する紐。
 */
function longApron(c: Ctx, ryF: number): void {
  const { m, Ti, Tb, sho, belt, hip, legs } = c;
  const bot = hip - 5.2, top = sho - 1.2;
  // 脚の前の面（その高さで、いちばん前の脚の前の縁）。
  const legFront = (z: number) => {
    let best = -9;
    for (const [a, k, f] of legs) {
      const [p, q] = z >= k[2] ? [a, k] : [k, f];
      const t = Math.max(0, Math.min(1, (p[2] - z) / (p[2] - q[2] || 1)));
      best = Math.max(best, p[1] + (q[1] - p[1]) * t + 1.05);
    }
    return best;
  };
  m.fill(Part.Body, ...c.B([-5, -3, bot - 1], [5, 7, top + 1]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > top || lz < bot) return 0;
    const hw = (lz > belt ? 2.55 - Math.max(0, lz - (top - 1.2)) * 0.35 : 2.75 + (belt - lz) * 0.09) * c.F.wide;
    if (Math.abs(lx) > hw) return 0;
    const front = lz > belt ? 1.75 * c.F.deep : Math.max(ryF - 0.1, legFront(z) + 0.05);
    if (ly < front - 0.15 || ly > front + 0.75) return 0;
    if (Math.abs(lx) > hw - 0.5 || lz < bot + 0.6) return APRON_D;
    return APRON;
  });
  for (const sd of [-1, 1]) {
    m.cap(Part.Body, Tb([sd * 2.0, 2.0, top - 0.2]), Tb([sd * 1.1, -0.4, sho + 0.9]), 0.45, APRON_D); // 首紐
    m.cap(Part.Body, Tb([sd * 2.9, -1.75, sho - 0.7]), Tb([-sd * 1.8, -1.75, belt + 0.7]), 0.45, APRON_D); // 背で交差
    m.cap(Part.Body, Tb([sd * 2.7, 1.9, belt + 0.3]), Tb([sd * 3.1, -1.6, belt + 0.5]), 0.42, APRON_D); // 腰紐
  }
  m.ell(Part.Body, Tb([0, -2.0, belt + 0.4]), 0.75, 0.55, 0.55, APRON_D);
}

/** 腰の道具袋（左腰の前寄り）：革の袋とかぶせ蓋、口から道具の柄がのぞく。 */
function pouch(c: Ctx, rx: number, at: number): void {
  const { m, T, Ti } = c;
  const cx = rx - 0.1, cy = 0.9;
  m.fill(Part.ItemL, ...c.B(T([cx - 1.5, cy - 1.6, at - 3.2]).map((v) => v - 1.5) as V3, T([cx + 1.5, cy + 1.6, at + 0.6]).map((v) => v + 1.5) as V3), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (Math.abs(lx - cx - 0.35) > 0.7 || Math.abs(ly - cy) > 1.15 || lz > at - 0.3 || lz < at - 2.8) return 0;
    return lz > at - 1.0 ? LEATHER_D : LEATHER; // かぶせ蓋は暗い
  });
  m.cap(Part.ItemL, T([cx + 0.3, cy + 0.5, at - 0.5]), T([cx + 0.45, cy + 0.75, at + 1.0]), 0.5, WOOD, true); // 鑿の柄
}

function isOld(l: Look): boolean {
  return l.age !== 'elder' && (l.job === 'farmer' || l.job === 'herbalist' || (l.age === 'child' && l.sex === 'm'));
}

/**
 * 腰に下げた縄の束（左腰の少し後ろ）。巻いた縄の厚い輪で、巻きの間は暗い。帯から吊る短い縄。
 * 細い輪にすると回した時に点線になるので、輪の幅（縄の巻きの束）を太くとる。
 */
function coil(c: Ctx, rx: number, at: number): void {
  const { m, T } = c;
  const cc = T([rx + 0.55, -0.45, at - 2.0]);
  const ax: V3 = norm(T([1, 0.25, at - 2.0]).map((v, i) => v - T([0, 0, at - 2.0])[i]) as V3); // 輪の軸（ほぼ横）
  m.fill(Part.ItemL, add(cc, [-2.2, -2.2, -2.2]), add(cc, [2.2, 2.2, 2.2]), (x, y, z) => {
    const d = sub([x, y, z], cc), along = dot(d, ax);
    if (Math.abs(along) > 0.62) return 0;
    const rr = Math.hypot(d[0] - ax[0] * along, d[1] - ax[1] * along, d[2] - ax[2] * along);
    if (rr > 1.55 || rr < 0.55) return 0;
    return (rr * 2.6) % 1 < 0.32 ? ROPE_D : ROPE; // 巻きの筋
  });
  m.cap(Part.ItemL, T([rx - 0.1, -0.3, at]), add(cc, [0, 0, 1.2]), 0.42, ROPE_D); // 吊る縄
}

// ---------------------------------------------------------------------------------------------
// 頭（帽子のない髪・頭巾など）
// ---------------------------------------------------------------------------------------------

/**
 * 首から上（首は resident.ts で作る）。顔は肌と髪だけで、目は描かない。小さな鼻のふくらみで向きを見せる。
 * 帽子のない頭は、髪を頭より一回り外へ盛る（地肌と同じ大きさだと見下ろしで頭が肌の玉に見える）。
 */
export function headOf(c: Ctx): void {
  const { m, G, hc } = c;
  // 布の頭巾・鍋兜は髪の上にかぶる（下から髪がのぞく）。帽子は髪の後に重ねる。
  const hatless = G.hat === 'none' || G.hat === 'cap' || G.hat === 'kettle' || G.hat === 'brim' || G.hat === 'mitre';
  if (G.hat === 'hood' || G.hat === 'cowl') { hood(c, G.hat === 'cowl'); greyHead(c); return; }
  const hairAt = (x: number, y: number, z: number): boolean => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    const rag = hsh(x, y, z, 11) < 0.3 ? 0.3 : 0;
    if (G.hair === 'bald') return (dy < -0.9 || Math.abs(dx) > 1.9) && dz > -1.3 + rag && dz < 0.5 - rag && dy < 0.5;
    if (dz > 0.62 + rag + Math.max(0, dy) * 0.3) return true; // 上と前髪（前の生え際は高め）
    if (dy < -0.55 && dz > -1.7 + rag) return true; // 後ろ
    if (Math.abs(dx) > 1.65 && dy < 0.7 && dz > -0.5 + rag) return true; // 耳の上の横
    return false;
  };
  const hairCol = (x: number, _y: number, z: number) => (hsh(x * 1.3, 0, z * 0.4, 13) < 0.22 ? HAIR_D : HAIR);
  if (hatless) {
    m.ell(Part.Head, add(hc, [0, -0.18, 0.14]), 2.72, 2.78, 2.78, (x, y, z) => (hairAt(x, y, z) && y - hc[1] < 1.4 ? hairCol(x, y, z) : 0));
  }
  m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (x, y, z) => (hatless && hairAt(x, y, z) ? hairCol(x, y, z) : SKIN));
  if (G.hat === 'cap') cap(c);
  if (G.hair === 'long' && hatless) longHair(c);
  if (G.hat === 'kettle') kettle(c); // 長い髪の上から兜をかぶせ直す
  if (G.hat === 'brim') brim(c);
  if (G.hat === 'mitre') mitre(c);
  // 髷：帽子のない頭は後ろの上、布の頭巾の下では襟足にのぞく。
  if (G.hair === 'bun' && hatless) m.ell(Part.Head, add(hc, G.hat === 'cap' ? [0, -2.4, -0.6] : [0, -2.45, 0.7]), 1.3, 1.15, 1.2, HAIR);
  m.ell(Part.Head, add(hc, [0, 2.38, -0.4]), 0.5, 0.5, 0.55, SKIN); // 鼻
  if (G.beard) beard(c);
  greyHead(c);
}

/**
 * 白髪の人：帽子や頭巾で髪が隠れても白髪と分かるよう、顔のまわりに白い髪をのぞかせる。
 * 頭巾の下では額の窓の上に前髪、ほかは帽子のつばの下のこめかみ（鬢）。男は白い髭も生える。務めの装いは変えない。
 */
export function greyHead(c: Ctx): void {
  const { m, G, hc, l } = c;
  if (!l.grey) return;
  const hairCol = (x: number, _y: number, z: number) => (hsh(x * 1.3, 0, z * 0.4, 31) < 0.2 ? HAIR_D : HAIR);
  if (G.hat === 'hood' || G.hat === 'cowl') {
    const cowl = G.hat === 'cowl', w = cowl ? 1.35 : 1.65;
    m.ell(Part.Head, add(hc, [0, 2.1, cowl ? 0.1 : 0.45]), w, 0.6, 0.5, hairCol); // 窓の上の前髪
    // 女は窓の両脇から顎へ下りる房も（髭のない顔でも白髪と分かるように）。
    if (c.fem) for (const sd of [-1, 1]) m.ell(Part.Head, add(hc, [sd * (w - 0.25), 2.0, -1.0]), 0.5, 0.55, 1.35, hairCol);
  } else {
    // こめかみの鬢。女は顔の両脇を顎の下まで下りる房にする。
    for (const sd of [-1, 1]) {
      if (c.fem) m.ell(Part.Head, add(hc, [sd * 2.1, 1.1, -1.0]), 0.7, 0.9, 1.75, hairCol);
      else m.ell(Part.Head, add(hc, [sd * 2.2, 1.0, -0.35]), 0.6, 0.85, 1.05, hairCol);
    }
  }
  if (!c.fem && !G.beard) beard(c);
}

/**
 * 髭（老人の男）：顔の下半分を覆い、顎の下へ一段垂れる（ドット絵：目の 2 段下から顎の 1 段下まで）。
 * 口の所は肌の暗い一段を残さない（この大きさでは口が穴に見える）。毛先は少し不揃い。
 */
function beard(c: Ctx): void {
  const { m, hc } = c;
  m.ell(Part.Head, add(hc, [0, 1.25, -1.55]), 2.05, 1.5, 1.75, (x, y, z) => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    if (dy < 0.35 || dz > -0.55 + Math.abs(dx) * 0.12) return 0;
    if (dz < -2.9 - (Math.abs(dx) < 0.9 ? 0.6 : 0) + (hsh(x, y, z, 23) < 0.3 ? 0.4 : 0)) return 0;
    return hsh(x * 1.5, 0, z, 29) < 0.2 ? HAIR_D : HAIR;
  });
}

/**
 * 布の頭巾（大工）：頭の上を覆い、耳の脇まで下りる明るい亜麻の布。前は額の上、後ろは頭の半ば。
 * 下の縁の一回りは暗い一段（布の折り返し）。頭より一回り外に作り、下から髪がのぞく。
 */
function cap(c: Ctx): void {
  const { m, hc } = c;
  const edge = (dx: number, dy: number) => (Math.abs(dx) > 1.55 && dy < 1.0 ? -0.9 : dy > 0.8 ? 0.85 : 0.3 + Math.max(0, -dy) * 0.2); // 後ろは高めに止め、髪と髷を見せる
  m.ell(Part.Head, add(hc, [0, -0.1, 0.18]), 2.92, 2.92, 2.95, (x, y, z) => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2], e = edge(dx, dy);
    if (dz < e) return 0;
    return dz < e + 0.55 ? LINEN_D : HOOD;
  });
}

/**
 * 大司教の冠：頭の上に高く立つ、前後に平たい尖った白い冠。額の縁と真ん中の縦に金の帯。
 * 見下ろしでも頭の上に白い尖りが見えるよう、頭の倍ほどの高さにする。
 */
function mitre(c: Ctx): void {
  const { m, hc } = c;
  const base = hc[2] + 1.1, top = base + 5.2;
  m.fill(Part.Head, add(hc, [-3, -2, 0]), add(hc, [3, 2, 7]), (x, y, z) => {
    const dx = x - hc[0], dy = y - hc[1];
    if (z < base || z > top) return 0;
    const t = (z - base) / (top - base); // 0 額 … 1 頂
    const hw = 2.5 * (1 - t * t * 0.85), hd = 1.55 * (1 - t * 0.6);
    if (Math.abs(dx) > hw || Math.abs(dy) > hd) return 0;
    if (z < base + 0.7 || Math.abs(dx) < 0.45) return GOLD; // 額の帯と縦の帯
    return BANDAGE;
  });
}

/**
 * 鍋兜（見張り）：鉄の丸い鉢と、まわりに張り出した縁。鉢の頂の前に明るい点（ドット絵の鋲）。
 * 縁は 1.2 より厚く（薄いと層の間が透ける）、見下ろしで顔を隠さないよう少し後ろへ傾ける。
 */
function kettle(c: Ctx): void {
  const { m, hc } = c;
  const tilt = 0.2, rim = hc[2] + 0.75;
  m.fill(Part.Head, add(hc, [-5, -5, -1]), add(hc, [5, 5, 4]), (x, y, z) => {
    const dx = x - hc[0], dy = y - hc[1], rr = Math.hypot(dx, dy);
    const zz = z - dy * tilt;
    if (rr <= 3.75 && zz >= rim - 0.62 && zz <= rim + 0.62 - Math.max(0, rr - 3.0) * 0.4) return rr > 3.2 ? IRON_D : IRON;
    const dome = Math.sqrt(Math.max(0, 1 - (rr / 2.95) ** 2)) * 2.75;
    if (zz > rim && zz <= rim + dome) return IRON;
    return 0;
  });
  m.ell(Part.Head, add(hc, [0, 0.9, 3.25]), 0.5, 0.5, 0.45, STEEL); // 鋲
}

/**
 * 平たいつばの旅の帽子（行商人）：低く平たい山と、広くて暗いつば（ドット絵：つばは頭の両脇へ 2 ピクセルずつ張り出し、
 * 顔につばの影）。麦わら帽子と同じく、見下ろしで顔を隠さないよう後ろへ傾ける。山の付け根に暗い帯。
 */
function brim(c: Ctx): void {
  const { m, hc } = c;
  const hb = hc[2] + 1.35, tilt = 0.3;
  m.fill(Part.Head, add(hc, [-6, -6, -1]), add(hc, [6, 6, 5]), (x, y, z) => {
    const dy = y - hc[1], rr = Math.hypot(x - hc[0], dy), zz = z - dy * tilt;
    // 上を向いた面は明るい段になるので、帽子はほぼ暗い一段で作る（ドット絵のつばは暗い）。縁だけ中の色。
    if (rr <= 4.3 && zz >= hb - 0.62 && zz <= hb + 0.62) return rr > 3.75 ? HOOD : HOOD_D;
    if (rr <= 2.75 && zz > hb && zz <= hb + 1.9 - Math.max(0, rr - 2.2) * 0.8) return HOOD_D;
    return 0;
  });
  // 顔の上はつばの影。
  m.ell(Part.Head, add(hc, [0, 1.6, 0.35]), 1.6, 1.0, 0.55, (_x, y, _z) => (y - hc[1] > 1.9 ? SKIN_SH : 0));
}

/**
 * 長い髪：後ろは肩甲骨の上まで背へ垂れ、横は顔の両脇から肩の前へ下りる（ドット絵：横の髪が顎の 2 段下まで、
 * 後ろは頭の下に 4 段）。毛束の筋は暗い一段、毛先は不揃い。
 */
function longHair(c: Ctx): void {
  const { m, hc, sho, T } = c;
  const low = sho - 2.9;
  const hcL = c.Ti(hc[0], hc[1], hc[2]); // 頭の中心を胴の中の座標で（頭の高さではひねりがないので、傾きを戻すだけ）
  m.fill(Part.Head, ...c.B([hc[0] - 3.2, hc[1] - 4.5, low - 1], [hc[0] + 3.2, hc[1] + 1.2, hc[2] + 1]), (x, y, z) => {
    if (z > hc[2] + 0.2 || z < low - 0.8) return 0;
    // 背の面（頭の後ろの丸みから、首を越えて背へ）。高さのどこでも胴の中の座標で測る：胴のひねりは肩でいっぱい、
    // 首の上（sho+2）で戻るので、その間の髪も同じだけ回り、襟・肩掛けとずれない（頭の高さではひねりがなく、頭に沿う）。
    const [lx, ly, lz] = c.Ti(x, y, z);
    const dx = lz > sho + 0.6 ? lx - hcL[0] : lx - hc[0];
    const back = lz > sho + 0.6 ? hcL[1] - Math.sqrt(Math.max(0, 1 - ((lz - hcL[2]) / 2.75) ** 2)) * 2.7 : -1.65 - Math.max(0, sho + 0.6 - lz) * 0.06;
    const yy = ly;
    const w = 2.35 - Math.max(0, sho - lz) * 0.12;
    if (Math.abs(dx) > w || yy > back + 0.35 || yy < back - 1.15) return 0;
    const tip = low + (hsh(x, 0, 0, 17) < 0.4 ? 0.7 : 0) + (Math.abs(dx) > w - 0.6 ? 0.6 : 0);
    if (lz < tip) return 0;
    return ((dx * 1.4) % 1.6 + 1.6) % 1.6 < 0.42 ? HAIR_D : HAIR; // 毛束の筋
  });
  // 横の髪：顔の両脇から、首の脇を通って肩の前へ。
  for (const sd of [-1, 1]) {
    const a = add(hc, [sd * 2.25, -0.4, 0.4]), b = T([sd * 2.0, 0.35, sho - 0.9]);
    m.cap(Part.Head, a, b, 0.75, (x, _y, z) => (hsh(x, 0, z, 19) < 0.2 ? HAIR_D : HAIR));
    m.cap(Part.Head, add(hc, [sd * 2.15, -1.2, 0.2]), T([sd * 1.9, -0.6, sho - 0.6]), 0.8, HAIR);
  }
}

/**
 * 頭巾：頭を一回り大きく包み、顔の窓を開ける。頂は後ろへ尖り、肩には短いケープ（ドット絵：肩の 2 段）、
 * 背には頭巾の垂れ（ドット絵：背の真ん中に頭巾の色の筋が胴の 3 段目まで）。窓の顔の上は頭巾の影。
 * 深い頭巾（cowl：司祭）は窓が狭く、顔はまるごと影に沈む。
 */
function hood(c: Ctx, cowl: boolean): void {
  const { m, hc, sho, T, Ti } = c;
  const win = (dx: number, dy: number, dz: number) => dy > 0.35 && Math.abs(dx) < (cowl ? 1.45 : 1.75) && dz < (cowl ? 0.35 : 0.75) && dz > -2.7;
  m.ell(Part.Head, hc, 2.45, 2.45, 2.6, (_x, _y, z) => (cowl || z - hc[2] > 0.15 ? SKIN_SH : SKIN));
  m.ell(Part.Head, add(hc, [0, 2.38, -0.4]), 0.5, 0.5, 0.55, cowl ? SKIN_SH : SKIN); // 鼻
  const oc = add(hc, [0, -0.15, 0.1]);
  m.ell(Part.Head, oc, 2.95, 2.95, 3.05, (x, y, z) => {
    const dx = x - hc[0], dy = y - hc[1], dz = z - hc[2];
    if (win(dx, dy, dz)) return (dx / 2.95) ** 2 + ((y - oc[1]) / 2.95) ** 2 + ((z - oc[2]) / 3.05) ** 2 > 0.8 && dy > 1.9 ? 0 : 0;
    // 窓の縁は暗い一段（顔の周りの折り返し）。
    if (dy > 0.6 && Math.abs(dx) < (cowl ? 2.0 : 2.3) && dz < (cowl ? 0.9 : 1.3) && dz > -2.9) return HOOD_D;
    return HOOD;
  });
  if (!cowl) peak();
  // 肩のケープ（深い頭巾も、ドット絵では肩に 2 段かかる）。
  cape();
  if (!cowl) m.cap(Part.Body, add(hc, [0, -2.4, -0.6]), T([0, -2.35, sho - 3.0]), 0.75, (_x, _y, _z, t) => (t > 0.8 ? HOOD_D : HOOD)); // 背の垂れ
  return;
  function peak(): void {
  // 頂：後ろ上へ尖る。
  const p0 = add(hc, [0, -0.7, 2.2]), p1 = add(hc, [0, -2.5, 4.0]);
  m.fill(Part.Head, add(p0, [-2, -3, -1]), add(p1, [2, 1, 1]), (x, y, z) => {
    const d = sub(p1, p0), q = sub([x, y, z], p0), t = Math.max(0, Math.min(1, dot(q, d) / dot(d, d)));
    const e = sub(q, scale(d, t));
    return Math.hypot(...e) <= 1.55 - t * 1.15 ? HOOD : 0;
  });
  }
  function cape(): void {
  // 肩のケープ：首から肩を覆い、腕の付け根の下まで。裾の一回りは暗い。
  m.fill(Part.Body, ...c.B([-6, -5, sho - 3], [6, 5, sho + 2]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    const top = sho + 1.3, bot = sho - 2.1;
    if (lz > top || lz < bot) return 0;
    const t = (top - lz) / (top - bot); // 0 首 … 1 裾
    const hw = 1.9 + Math.min(1, t * 1.9) * 2.6 + t * 0.25, hd = 1.7 + Math.min(1, t * 2) * 0.85;
    const q = (lx / hw) ** 2 + ((ly + 0.05) / hd) ** 2;
    if (q > 1 || (q < 0.55 && t > 0.3)) return 0;
    return lz < bot + 0.6 ? HOOD_D : HOOD;
  });
  }
}

// ---------------------------------------------------------------------------------------------
// 持ち物
// ---------------------------------------------------------------------------------------------

/**
 * 細い棒（槍の柄など）。半径 0.6 の棒は、まっすぐ立てると軸がボクセルの中心の間に入って丸ごと消えることがある。
 * 太くすると板に見えるので、半径 0.6 に、軸が通るボクセルを一列必ず足す（芯）。
 */
export function rod(c: Ctx, part: Part, a: V3, b: V3, col: number, rad = 0.6): void { rodIn(c.m, part, a, b, col, rad); }
/** rod を、住民の組み立てを持たない立体（騎士）にも使えるように。 */
export function rodIn(m: Model, part: Part, a: V3, b: V3, col: number, rad = 0.6): void {
  const r = m.r;
  m.cap(part, a, b, rad, col, true);
  const n = Math.ceil(Math.hypot(...sub(b, a)) * r * 2) + 1;
  for (let i = 0; i <= n; i++) {
    const p = lerp3(a, b, i / n);
    const X = Math.floor(m.c + p[0] * r), Y = Math.floor(m.c + p[1] * r), Z = Math.floor(p[2] * r);
    if (X < 0 || Y < 0 || Z < 0 || X >= m.w || Y >= m.d || Z >= m.h) continue;
    const at = m.idx(X, Y, Z);
    m.mat[at] = col; m.thin[at] = 1; m.part[at] = part;
  }
}
// ---------------------------------------------------------------------------------------------

/** 聖騎士団の白い陣羽織の、胸と背の赤い十字（聖印より大きく、肩の下から腰の上まで）。 */
function crossMark(c: Ctx): void {
  const { m, T, sho } = c;
  for (const y of [2.15, -2.05]) {
    m.cap(Part.Body, T([0, y * 1.12, sho - 1.0]), T([0, y * 1.12, sho - 5.2]), 0.7, MARK);
    m.cap(Part.Body, T([-1.9, y, sho - 2.8]), T([1.9, y, sho - 2.8]), 0.6, MARK);
  }
}

export function gearOf(c: Ctx): void {
  if (c.l.hanged) noose(c);
  if (c.G.cross && !c.g.hero) crossMark(c);
  if (c.g.hero) heroOff(c);
  if (c.G.capelet) capelet(c, c.G.capelet);
  if (c.g.hero) { heroGear(c); return; }
  if (c.l.hold && !c.g.bare) {
    // 持ち替えても背の物と外套は残す（務めの手の道具だけを替える）。
    if (c.l.job === 'peddler' && !c.g.noBasket) pack(c);
    if (c.l.job === 'exorcist') mantle(c);
    holdGear(c);
    return;
  }
  if (c.g.bare) { if (c.l.job === 'peddler' && !c.g.noBasket) pack(c); if (c.l.job === 'exorcist') mantle(c); if (c.l.job === 'hunter') quiver(c); return; } // 亡骸は手の物を持たない（背の物・外套は残す）
  if (c.elder && c.l.job === 'none') { stick(c, c.g.reach); return; }
  switch (c.l.job) {
    case 'gatherer': axe(c); break;
    case 'hunter': quiver(c); bow(c); break;
    case 'carpenter': hammer(c, false); break;
    case 'blacksmith': hammer(c, true); tongs(c); break;
    case 'watchman': spear(c); break;
    case 'gravekeeper': spade(c); break;
    case 'peddler': if (!c.g.noBasket) pack(c); stick(c, c.g.reach); break;
    case 'bellringer': bell(c); break;
    case 'exorcist': mantle(c); censer(c); break;
    default: break;
  }
}

/** 持ち替えた物（Look.hold）。狩人でなくても、弓を持てば矢筒を負う。 */
export function holdGear(c: Ctx): void {
  switch (c.l.hold) {
    case 'axe': axe(c); break;
    case 'pick': pickaxe(c); break;
    case 'hammer': hammer(c, false); break;
    case 'bow': quiver(c); bow(c); break;
    case 'stone': if (c.g.stone) heldStone(c, c.g.stone); break;
    case 'tend': break; // 手当ては素手
    case 'knife': arrowShaft(c); knife(c); break;
    case 'pluck': if (c.g.herb) herbTuft(c, c.g.herb); break;
    case 'reap': if (c.g.herb) sheaf(c, c.g.herb, 0.8); if (c.g.sheaf) sheaf(c, c.g.sheaf, 1.2); break;
    case 'pray': break; // 手を合わせる（素手）
    case 'hoe': hoeTool(c.m, c.g.handR, c.g.tool, RES_TOOL); break;
    case 'smith': hammer(c, true); tongs(c); break;
    case 'butcher': knife(c); break;
    case 'rope': if (c.g.rope) ropeTool(c.m, c.g.rope, RES_TOOL); break;
  }
  if (c.l.job === 'hunter' && c.l.hold !== 'bow') quiver(c);
}

/**
 * つるはし：長い木の柄と、柄に直角の弓なりの鉄の頭。片側は尖り、片側は平たい（石を割る・こじる）。
 * 頭の向きは振る向き（振り上げた時は前後、打ち下ろした時は上下）。
 */
function pickaxe(c: Ctx): void {
  pickTool(c.m, c.g.handR, c.g.tool, RES_TOOL);
}

/** 道具の色の番号（住民の色の表。騎士は自分の表に同じ色を置いて渡す）。 */
export interface ToolMats {
  wood: number; iron: number; ironD: number; steel: number;
  leatherD: number; herb: number; rope: number; ropeD: number; straw: number; strawD: number; hot: number;
}
export const RES_TOOL: ToolMats = {
  wood: WOOD, iron: IRON, ironD: IRON_D, steel: STEEL,
  leatherD: LEATHER_D, herb: HERB_L, rope: ROPE, ropeD: ROPE_D, straw: STRAW, strawD: STRAW_D, hot: HOT,
};

/** つるはし（住民と騎士で同じ形）。hd は右手（頭の側）、tool は柄の向き（手から頭へ）。 */
export function pickTool(m: Model, hd: V3, tool: V3, k: ToolMats): void {
  const { wood: WOOD, iron: IRON, ironD: IRON_D, steel: STEEL } = k;
  const td = norm(tool), len = 7.2;
  m.cap(Part.ItemR, add(hd, scale(td, -2.4)), add(hd, scale(td, len + 0.5)), 0.6, WOOD, true);
  // 振る面（柄と、体の前後の向きが作る面）の中で、柄に直角な向き。
  let bd = cross(td, [1, 0, 0]);
  if (Math.hypot(...bd) < 0.35) bd = cross(td, [0, 0, 1]);
  bd = norm(bd);
  if (dot(bd, [0, 1, 0.2]) < 0) bd = scale(bd, -1); // 尖った側を前（振る向き）へ
  const top = add(hd, scale(td, len)), N = 10;
  const at = (w: number): V3 => add(top, add(scale(bd, w), scale(td, -0.16 * w * w))); // 両端が柄の方へ垂れる
  for (let i = 0; i < N; i++) {
    const w0 = -2.6 + (5.9 * i) / N, w1 = -2.6 + (5.9 * (i + 1)) / N, mid = (w0 + w1) / 2;
    const rad = mid > 0 ? 0.85 - mid * 0.12 : 0.85;
    m.cap(Part.ItemR, at(w0), at(w1), Math.max(0.6, rad), mid > 2.4 ? STEEL : IRON, true);
  }
  m.ell(Part.ItemR, top, 0.95, 0.95, 0.95, IRON_D); // 柄を受ける目
}

/** 削りかけの矢柄：左手に横たえた細い木の棒。手の後ろの端に矢羽根。 */
function arrowShaft(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.toolL ?? [-1, 0, 0]), hd = g.handL;
  m.cap(Part.ItemL, add(hd, scale(td, -1.6)), add(hd, scale(td, 6.2)), 0.36, STICK_W, true);
  m.cap(Part.ItemL, add(hd, scale(td, -2.6)), add(hd, scale(td, -1.2)), 0.5, FEATHER);
}

/** 小刀：右手に握る短い柄と、矢柄へ当てる小さな刃。 */
function knife(c: Ctx): void {
  knifeTool(c.m, c.g.handR, c.g.tool, RES_TOOL);
}

/** 小刀（住民と騎士で同じ形）：革を巻いた握りと短い刃。 */
export function knifeTool(m: Model, hd: V3, tool: V3, k: ToolMats): void {
  const td = norm(tool);
  m.cap(Part.ItemR, add(hd, scale(td, -0.9)), add(hd, scale(td, 0.4)), 0.42, k.leatherD, true);
  m.cap(Part.ItemR, add(hd, scale(td, 0.5)), add(hd, scale(td, 1.9)), 0.36, k.steel, true);
}

/** 鍬（住民と騎士で同じ形）：長い木の柄。先の鉄の刃は柄と直角に、刃先を前（使う人の側）へ向ける。 */
export function hoeTool(m: Model, hd: V3, tool: V3, k: ToolMats): void {
  const td = norm(tool);
  const a = add(hd, scale(td, -5)), b = add(hd, scale(td, 8.2));
  m.cap(Part.ItemR, a, b, 0.6, k.wood, true);
  const to: V3 = Math.abs(td[1]) > 0.8 ? [0, 0, -1] : [0, 1, -0.3];
  const bladeDir = norm(sub(to, scale(td, dot(to, td))));
  const across = norm(cross(td, bladeDir));
  m.fill(Part.ItemR, add(b, [-5, -5, -5]), add(b, [5, 5, 5]), (x, y, z) => {
    const d: V3 = [x - b[0], y - b[1], z - b[2]];
    const s1 = dot(d, bladeDir), s2 = dot(d, across), s3 = dot(d, td);
    return s1 > -0.3 && s1 < 3.2 && Math.abs(s2) <= 1.1 && Math.abs(s3) <= 0.55 ? k.iron : 0;
  });
}

/** 鐘の綱：上（鐘楼）から垂れ、両手の間を通って、手の下へ少し余る。p は両手の間。 */
export function ropeTool(m: Model, p: V3, k: ToolMats): void {
  // まっすぐ垂れる細い綱は、軸がボクセルの中心の間に入ると消えるので、芯を一列足す（rod）。
  rodIn(m, Part.ItemR, [p[0], p[1], ROPE_TOP], p, k.ropeD, 0.3);
  rodIn(m, Part.ItemR, p, add(p, [0.2, 0.3, -4.2]), k.ropeD, 0.3);
  rodIn(m, Part.ItemR, add(p, [0.2, 0.3, -4.2]), add(p, [0.25, 0.4, -5.2]), k.rope, 0.3);
}
/** 綱の上の端（描く箱の天井の少し下。鐘楼まで続いて見える）。 */
const ROPE_TOP = 31;

/** 摘み取った薬草の束：手から上へ伸びる数本の葉と、下に垂れる根。 */
function herbTuft(c: Ctx, p: V3): void { herbTool(c.m, p, RES_TOOL); }
export function herbTool(m: Model, p: V3, k: ToolMats): void {
  for (const [dx, dy, h] of [[-0.5, 0, 2.0], [0.4, 0.3, 1.7], [0, -0.4, 2.3]] as [number, number, number][]) {
    m.cap(Part.ItemR, p, add(p, [dx, dy, h]), 0.5, k.herb, true);
  }
  m.cap(Part.ItemR, add(p, [0, 0, -1.0]), add(p, [0.2, 0.1, -2.0]), 0.36, k.ropeD, true);
}

/** 刈った穂の束：手から上へ伸びる麦わら色の茎と、先の重い穂（s は大きさ）。 */
function sheaf(c: Ctx, p: V3, s: number): void { sheafTool(c.m, p, s, RES_TOOL); }
export function sheafTool(m: Model, p: V3, s: number, k: ToolMats): void {
  const { straw: STRAW, strawD: STRAW_D } = k;
  for (const [dx, dy, h] of [[-0.6, 0.1, 2.6], [0.5, 0.3, 2.3], [0, -0.4, 2.9], [0.2, 0.5, 2.0]] as [number, number, number][]) {
    const top = add(p, [dx * s, dy * s, h * s]);
    m.cap(Part.ItemR, add(p, [0, 0, -0.8 * s]), top, 0.36, STRAW, true);
    m.ell(Part.ItemR, add(top, [dx * 0.3, 0.2, 0.2]), 0.55, 0.55, 0.7, STRAW_D);
  }
}

/** 両手で持った石（灰色の荒い塊）。 */
function heldStone(c: Ctx, p: V3): void {
  c.m.fill(Part.ItemR, add(p, [-3, -3, -3]), add(p, [3, 3, 3]), (x, y, z) => {
    const dx = x - p[0], dy = y - p[1], dz = z - p[2];
    if ((dx / 2.3) ** 2 + (dy / 2.1) ** 2 + (dz / 1.9) ** 2 > 1 + (hsh(x, y, z, 41) - 0.5) * 0.5) return 0;
    return dz > 0.6 ? ASH : IRON_D;
  });
}

// ---------------------------------------------------------------------------------------------
// 持ち替えた物の姿（どの務めでも同じ）
// ---------------------------------------------------------------------------------------------

/**
 * 持ち替えた物の姿。立つ・歩く：斧・つるはしは右肩に担ぎ、槌は右手に下げ、弓は左手に下げ、石は腹の前に抱える。
 * 働く（4 フレーム）：振り上げる途中 → 振り上げ切る → 打つ → 跳ね返り。斧は右の肩の後ろから腰の高さを横へ振って幹へ水平に、つるはしは足元の石へ上から打つ。
 * 攻撃（4 フレーム）：弓は つがえる → 引き絞る → 放つ（右手が後ろへ抜ける） → 下ろす。石は 頭の上へ持ち上げる → 投げ下ろす
 * （手を離れた石は描かない） → 振り下ろし切る → 戻る。斧・つるはし・槌は振る道具の攻撃の姿。
 */
export function rigHold(l: Look, pose: ResPose, f: number): Rig {
  const r = rest(l), dz = l.sex === 'f' ? 0 : 0.9, h = l.hold!;
  // 両手で柄を握る：右手は頭の側、左手は柄の尻の側（gap だけ下）。
  const grip = (hr: V3, td: V3, gap: number) => { r.handR = hr; r.tool = norm(td); r.handL = add(hr, scale(r.tool, -gap)); };
  const shoulder = () => { r.handR = [-2.0, 2.0, 15.0 + dz]; r.elbowR = [-4.0, 0.6, 13.2 + dz]; r.tool = [-0.42, -0.38, 0.82]; };
  if (h === 'tend') {
    // 手当て：相手の方へ少し身を乗り出し、両手を胸の前へかざす。かざした手はゆっくり上下する（祈りの両手を上げる姿とは別）。
    if (pose === 'work' || pose === 'attack') {
      const up = f === 1 || f === 2 ? 0.7 : 0;
      r.handR = [-2.0, 5.8, 15.0 + dz + up]; r.handL = [2.0, 5.8, 15.0 + dz + up];
      r.elbowR = [-3.7, 2.6, 14.0 + dz]; r.elbowL = [3.7, 2.6, 14.0 + dz];
      r.lean = 0.18; r.crouch = 0.6; r.stride = [1.2, -0.8];
    } else if (pose === 'walk') walk(r, l, f, false);
    else if (pose === 'idle') r.bob = f ? 0.7 : 0;
    return r;
  }
  if (h === 'pray' && (pose === 'work' || pose === 'attack')) {
    // 祈る（司祭のいない弔い）：片膝をつき、胸の前で手を合わせる。
    // 0 手を合わせる → 1 頭を垂れていく → 2 深く頭を垂れる → 3 頭を上げていく。
    r.crouch = 2.4; r.stride = [1.3, -1.5];
    const bow = [0.25, 0.6, 0.95, 0.6][f];
    r.stoop = bow; r.lean = bow * 0.14; r.bob = bow * 0.6;
    const hz = 14.2 + dz - bow * 0.9;
    r.handR = [-0.6, 3.6 + bow * 0.4, hz]; r.handL = [0.6, 3.6 + bow * 0.4, hz];
    r.elbowR = [-3.4, 1.8, hz - 1.6]; r.elbowL = [3.4, 1.8, hz - 1.6];
    return r;
  }
  if ((h === 'pluck' || h === 'reap') && (pose === 'work' || pose === 'attack')) {
    // 薬草を摘む（素手）：深くしゃがんで前へかがみ、左手を膝に置く。
    // 0 足元の草へ手を伸ばす → 1 根元をつかむ → 2 引き抜く（ここで音） → 3 抜いた束を手元へ寄せる。
    r.crouch = 2.6; r.lean = 0.34; r.stride = [1.1, -0.9];
    r.handL = [2.5, 3.8, 9.2 + dz];
    r.handR = ([[-1.4, 5.2, 6.2], [-1.0, 5.8, 3.6], [-1.6, 4.6, 8.6], [-0.2, 3.4, 10.2]] as V3[])[f];
    r.handR = add(r.handR, [0, 0, dz]);
    if (f >= 2) r.herb = add(r.handR, [0, 0.2, 0.9]);
    // 刈り入れは、左手に刈った穂の束を抱えたまま（膝の上）。
    if (h === 'reap') r.sheaf = add(r.handL, [-0.4, 0.4, 0.6]);
    return r;
  }
  if (h === 'knife' && (pose === 'work' || pose === 'attack')) {
    // 矢を作る：しゃがんで前へかがみ、左手で矢柄を体の前に横たえて持ち、右手の小刀で手元から先へ削る。
    // 0 刃を当てる → 1 押し当てる → 2 先まで引き切る（ここで削り屑） → 3 刃を浮かせて戻す。
    r.crouch = 2.2; r.lean = 0.3; r.stride = [0.9, -0.7];
    r.handL = [1.9, 4.6, 11.0 + dz]; r.toolL = norm([-1, 0.35, 0.12]); r.elbowL = [3.7, 2.0, 12.0 + dz];
    const s = [1.4, 1.7, 4.6, 2.9][f], lift = [0.55, 0.35, 0.4, 1.3][f];
    r.handR = add(add(r.handL, scale(r.toolL, s)), [0, 0.35, lift]);
    r.tool = norm([-0.35, 0.45, -0.8]);
    return r;
  }
  if (h === 'butcher' && (pose === 'work' || pose === 'attack')) {
    // 獲物を捌く：獲物の前にしゃがんで前へかがみ、左手で獲物を押さえ、右手の小刀で手前へ引き切る。
    // 0 刃を当てる → 1 押し込む → 2 手前へ引き切る（ここで音） → 3 刃を浮かせて戻す。
    r.crouch = 2.4; r.lean = 0.36; r.stride = [1.0, -0.8];
    r.handL = [1.8, 5.6, 6.6 + dz]; r.elbowL = [3.8, 2.6, 9.6 + dz];
    r.handR = ([[-0.6, 6.6, 6.4], [-0.4, 6.8, 5.6], [-1.0, 4.6, 6.0], [-1.0, 5.6, 7.6]] as V3[])[f];
    r.handR = add(r.handR, [0, 0, dz]);
    r.tool = norm(f === 2 ? [0.2, 0.3, -0.9] : [0.1, 0.55, -0.8]);
    return r;
  }
  if (h === 'rope' && (pose === 'work' || pose === 'attack')) {
    // 鐘の綱を引く：両手を頭の上へ伸ばして綱を握り、体を沈めて胸の下まで引き下ろし、綱が戻るのに任せて手を上げる。
    // 0 手を伸ばしていく → 1 頭の上で握る → 2 引き下ろす → 3 綱に引かれて戻る。
    const hz = [21.5, 24.6, 14.6, 18.4][f] + dz;
    r.crouch = [0.2, 0, 1.3, 0.6][f]; r.lean = [0, -0.06, 0.12, 0.04][f]; r.stride = [0.6, -0.6];
    r.handR = [-0.5, 2.6, hz + 0.9]; r.handL = [0.5, 2.6, hz];
    r.rope = [0, 2.6, hz + 0.45];
    return r;
  }
  if (pose === 'idle' || pose === 'walk' || pose === 'down') {
    if (h === 'axe' || h === 'pick') shoulder();
    if (h === 'hammer') r.tool = [-0.32, 0.2, -1];
    if (h === 'bow') { r.handL = [4.6, 0.4, 12.2]; r.toolL = [0, 0, 1]; r.belly = [1, 0.3, 0]; }
    if (h === 'stone') { r.handR = [-2.3, 2.5, 13.2 + dz]; r.handL = [2.3, 2.5, 13.2 + dz]; r.stone = [0, 3.0, 13.8 + dz]; }
    if (pose === 'walk') {
      const s = walk(r, l, f, h === 'hammer');
      if (h === 'stone') r.handL = add(r.handL, [0, -s * 1.8, -0.2]); // 両手で抱えたまま
      if (h === 'axe' || h === 'pick') r.handR = add(r.handR, [0, 0, Math.abs(s) * 0.15]);
    }
    if (pose === 'idle') r.bob = f ? 0.7 : 0;
    return r;
  }
  if (h === 'axe') {
    if (pose === 'work') {
      // 木を伐る：両手で柄を握り、胴を右へ大きくひねって右の肩の後ろへ引き（溜め）、腰からひねり戻して横へ振り抜き、
      // 刃を幹へ水平に打ち込む（振り下ろさない）。溜めは握りを広く（右手は柄の中ほど）、打つ時は右手を柄の尻へ滑らせて
      // 両手をそろえ、へその前で両肩と手が三角になる（両手で振っていると読めるように）。刃は横へ振る向きの前（右から左へ）。
      if (f === 0) { grip([-4.0, 0.6, 14.4 + dz], [-0.8, 0, 0.55], 3.2); r.twist = 0.35; r.stride = [0.4, -0.5]; }
      if (f === 1) { grip([-4.4, -1.6, 15.0 + dz], [-0.7, -0.7, 0.15], 3.4); r.twist = 0.75; r.lean = -0.04; r.stride = [0.8, -0.9]; }
      if (f === 2) { grip([-0.6, 5.0, 12.6 + dz], [0.15, 1, -0.02], 1.5); r.twist = -0.2; r.lean = 0.14; r.crouch = 0.8; r.stride = [1.8, -1.3]; }
      if (f === 3) { grip([0.2, 4.6, 13.0 + dz], [0.45, 0.9, 0.04], 1.5); r.twist = -0.4; r.lean = 0.1; r.crouch = 0.6; r.stride = [1.6, -1.2]; }
      r.blade = [r.tool[1], -r.tool[0], 0];
      return r;
    }
  }
  if (h === 'pick') {
    if (pose === 'work') {
      if (f === 0) grip([-2.4, 1.4, 17.0 + dz], [-0.2, 0.15, 1], 3.2);
      if (f === 1) { grip([-1.6, -0.8, 24.0 + dz], [-0.1, -0.75, 0.66], 3.2); r.lean = -0.14; r.stride = [0.6, -0.8]; }
      if (f === 2) { grip([-0.8, 5.6, 11.2 + dz], [0.05, 0.6, -0.8], 3.4); r.lean = 0.34; r.crouch = 1.7; r.stride = [2.4, -1.8]; }
      if (f === 3) { grip([-1.2, 4.6, 13.2 + dz], [0, 0.9, -0.35], 3.4); r.lean = 0.24; r.crouch = 1.1; r.stride = [2, -1.5]; }
      return r;
    }
  }
  if (h === 'axe' || h === 'pick' || h === 'hammer') {
    // 槌の働く姿と、持ち替えた道具での攻撃は、片手で振る道具の姿（4 フレームにする）。
    const fr = pose === 'work' ? [1, 0, 1, 1][f] : [0, 1, 2, 2][f];
    swing(r, pose, fr, dz);
    if (pose === 'work' && f === 0) { r.handR = add(r.handR, [0.6, 1.4, -4.5]); r.tool = norm(add(r.tool, [0, 0.6, 0.4])); }
    if (pose === 'work' && f === 3) { r.handR = add(r.handR, [0, -0.6, 1.4]); r.tool = norm(add(r.tool, [0, 0, 0.5])); }
    if (pose === 'attack' && f === 3) { r.handR = [-3.6, 1.6, 13.5 + dz]; r.tool = [0, 0.6, -0.8]; r.lean = 0.04; }
    if (h !== 'hammer' && pose === 'attack') r.handL = add(r.handR, scale(norm(r.tool), -3.2));
    return r;
  }
  if (h === 'bow') {
    const aim = () => {
      r.handL = [2.4, 6.7, 17.3]; r.toolL = norm([0.5, 0, 1]); r.belly = [0.45, 1, 0]; // 弓を外へ傾けて構える（正面と背中から見ても、弓が体に重ならない）
      r.handR = [-0.6, 1.9, 17.8]; r.elbowR = [-4.5, -0.3, 18.2];
    };
    if (pose === 'attack' || pose === 'work') {
      if (f === 0) { r.handL = [3.0, 5.2, 16.4]; r.toolL = norm([0.4, 0.05, 1]); r.belly = [0.45, 1, 0]; r.handR = [0.2, 5.0, 16.6]; } // つがえる
      if (f === 1) { aim(); r.drawn = true; r.lean = -0.04; } // 引き絞る
      if (f === 2) { aim(); r.handR = [-3.0, -2.2, 18.4]; r.elbowR = [-4.8, 0.4, 16.8]; } // 放つ
      if (f === 3) { r.handL = [3.4, 4.0, 15.0]; r.toolL = norm([0.1, 0.2, 1]); r.belly = [0.5, 1, 0]; r.handR = [-4.0, 0.6, 13.6]; }
    }
    return r;
  }
  // 石：持ち上げる → 投げ下ろす → 振り下ろし切る → 戻る。
  if (f === 0) { r.handR = [-1.9, 0.2, 23.4 + dz]; r.handL = [1.9, 0.2, 23.4 + dz]; r.stone = [0, 0.2, 25.0 + dz]; r.lean = -0.12; r.elbowR = [-4.2, 0.2, 20.5 + dz]; r.elbowL = [4.2, 0.2, 20.5 + dz]; }
  if (f === 1) { r.handR = [-1.7, 5.8, 15.6 + dz]; r.handL = [1.7, 5.8, 15.6 + dz]; r.lean = 0.26; r.crouch = 0.5; }
  if (f === 2) { r.handR = [-1.9, 5.2, 12.6 + dz]; r.handL = [1.9, 5.2, 12.6 + dz]; r.lean = 0.32; r.crouch = 0.8; }
  if (f === 3) { r.handR = [-3.2, 2.6, 13.4 + dz]; r.handL = [3.2, 2.6, 13.4 + dz]; r.lean = 0.12; }
  return r;
}

/**
 * 主人公の右手の物と背の物（ドット絵の heroSprite：右手は剣・槍・杖か務めの道具、左手は丸盾か松明なので、
 * 左手で持つ務めの道具（狩人の弓・鍛冶屋の火ばさみ）は持たない。務めの道具のない者は斧）。農夫の鍬・薬師の鎌は体の組み立ての中で描く。
 */
function heroGear(c: Ctx): void {
  const job = c.kid ? 'none' : c.l.job;
  if (job === 'peddler' && !c.g.noBasket) pack(c);
  if (job === 'hunter') quiver(c);
  if (job === 'exorcist') mantle(c);
  if (c.g.bare) return;
  const w = c.g.weapon ?? 'tool';
  if (w === 'sword') { heroSword(c); return; }
  if (w === 'stick') { stick(c, c.g.reach); return; }
  if (w === 'mace') { maceHead(c, false); return; }
  if (w === 'staff') { maceHead(c, true); return; }
  if (w === 'spear' || (w === 'tool' && (job === 'watchman' || job === 'knight'))) {
    // 構えていない時は、槍は穂先を上へ立てて持つ（ドット絵の staff）。
    const g = c.g, td = g.tool;
    if (td[2] < 0 && !g.thrust) g.tool = [-td[0] * 0.2, -td[1] * 0.2, -td[2]];
    spear(c);
    g.tool = td;
    return;
  }
  switch (job) {
    case 'farmer': case 'herbalist': break;
    case 'carpenter': hammer(c, false); break;
    case 'blacksmith': hammer(c, true); break;
    case 'gravekeeper': spade(c); break;
    case 'peddler': stick(c, c.g.reach); break;
    case 'bellringer': bell(c); break;
    case 'exorcist': censer(c); break;
    default: axe(c); break;
  }
}

/** 鈍器（鉄の頭に短い突起）と、祭具（杖の先の灯籠。中の火は光る）。 */
function maceHead(c: Ctx, lamp: boolean): void {
  const { m, g } = c, td = norm(g.tool), hd = g.handR, len = lamp ? 10.5 : 8, top = add(hd, scale(td, len));
  m.cap(Part.ItemR, add(hd, scale(td, lamp ? -5 : -1.8)), top, lamp ? 0.6 : 0.72, lamp ? WOOD : IRON_D, true);
  if (lamp) {
    m.fill(Part.ItemR, add(top, [-3, -3, -3]), add(top, [3, 3, 4]), (x, y, z) => {
      const dx = Math.abs(x - top[0]), dy = Math.abs(y - top[1]), dz = z - top[2];
      if (dz < -1.2 || dz > 2.2 || Math.max(dx, dy) > 1.7) return 0;
      if (dz > 1.4 || dz < -0.6) return IRON_D;
      return Math.max(dx, dy) < 1.1 ? EMBER : dx > 1.1 && dy > 1.1 ? IRON : EMBER;
    });
    return;
  }
  m.ell(Part.ItemR, top, 2.1, 2.1, 1.9, IRON);
  for (const [x, y, z] of [[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 2]] as const) m.ell(Part.ItemR, add(top, [x, y, z]), 0.8, 0.8, 0.8, STEEL);
}

/** 剣を描く長さと、振った軌跡の先をそろえる。 */
export function swordLength(kid: boolean, off?: Off): number {
  return off === 'both' ? (kid ? 8 : 12) : (kid ? 6.7 : 9.6);
}

function heroSword(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR, bl = swordLength(c.kid, g.hero); // 子どもは体に合わせて短い刃（hero.ts の heroTip と同じ）
  const grip = g.hero === 'both' ? (c.kid ? 2.1 : 3.1) : 1.3;
  m.cap(Part.ItemR, add(hd, scale(td, -grip)), add(hd, scale(td, 0.8)), 0.55, LEATHER_D, true); // 握り
  m.ell(Part.ItemR, add(hd, scale(td, -grip - 0.3)), 0.6, 0.6, 0.6, IRON_D); // 柄頭
  let px = cross(td, [0, 0, 1]);
  if (Math.hypot(...px) < 0.3) px = [1, 0, 0];
  px = norm(px);
  m.cap(Part.ItemR, add(add(hd, scale(td, 1.0)), scale(px, -1.5)), add(add(hd, scale(td, 1.0)), scale(px, 1.5)), 0.5, IRON_D, true); // 鍔
  m.cap(Part.ItemR, add(hd, scale(td, 1.4)), add(hd, scale(td, bl)), g.hero === 'both' ? 0.95 : 0.66, (_x, _y, _z, t) => (t > 0.75 ? IRON : STEEL), true); // 刃
}

/**
 * 斧：木の柄と、先の鉄の頭。刃は柄と直角に、振る向きの前へ（振り上げた時は前、前へ振り出した時は下）。
 * 刃先は研いだ明るい縁で、刃は先へ広がる（髭のある斧）。刃の厚みは 1.2 より厚く（薄いと層の間が透ける）。
 */
function axe(c: Ctx): void {
  axeTool(c.m, c.g.handR, c.g.tool, c.g.blade, RES_TOOL);
}

/** 斧（住民と騎士で同じ形）。blade は刃の向き（決めなければ柄の向きから求める）。 */
export function axeTool(m: Model, hd: V3, tool: V3, blade: V3 | undefined, k: ToolMats): void {
  const { wood: WOOD, iron: IRON, ironD: IRON_D, steel: STEEL } = k;
  const td = norm(tool);
  const top = add(hd, scale(td, 7.0));
  m.cap(Part.ItemR, add(hd, scale(td, -2.2)), add(hd, scale(td, 7.6)), 0.6, WOOD, true);
  let bd: V3;
  if (blade) bd = norm(blade); // 木を伐る時は、横へ振る向きの前へ
  else {
    bd = cross(td, [1, 0, 0]);
    if (Math.hypot(...bd) < 0.35) bd = cross(td, [0, 0, 1]);
    bd = norm(bd);
    if (Math.abs(td[0]) > 0.3 && dot(bd, [0, 0.3, -1]) < 0) bd = scale(bd, -1); // 横へ振る時は、刃を下・前へ
  }
  const ac = norm(cross(td, bd));
  m.fill(Part.ItemR, add(top, [-4, -4, -4]), add(top, [4, 4, 4]), (x, y, z) => {
    const d = sub([x, y, z], top), u = dot(d, td), w = dot(d, bd), a = Math.abs(dot(d, ac));
    if (w < -1.0 || w > 3.5) return 0;
    if (w < 0.85) { // 柄を包む受け口と、後ろの小さな出っ張り
      if (Math.abs(u) > 0.95 || a > 0.85) return 0;
      if (w < -0.6 && Math.abs(u) > 0.55) return 0;
      return IRON_D;
    }
    const half = 0.95 + (w - 0.85) * 0.45; // 刃は先へ広がる
    if (u < -half - 0.2 || u > half * 0.75 + 0.15) return 0;
    if (a > 0.72 - (w - 0.85) * 0.06) return 0;
    return w > 2.85 ? STEEL : IRON;
  });
}

/**
 * 矢筒：革の筒を背に斜めに負う（口は右肩の後ろ、底は左腰の後ろ。ドット絵と同じ向き）。口から矢羽が 3 本のぞく。
 * 胸には右肩から左腰への負い紐。
 */
function quiver(c: Ctx): void {
  const { m, T, Tb, sho, hip } = c, bs = backShift(c.F);
  const top = T([-1.9, -2.45 + bs, sho + 0.9]), bot = T([1.5, -2.3 + bs, hip + 1.6]);
  m.cap(Part.Extra, top, bot, 1.0, (_x, _y, _z, t) => (t < 0.1 || t > 0.94 ? LEATHER_D : LEATHER));
  const ax = norm(sub(top, bot));
  for (const [ox, oy, h] of [[-0.45, 0.2, 1.7], [0.45, -0.1, 1.4], [0, -0.45, 1.9]] as [number, number, number][]) {
    const a = add(top, [ox, oy, 0]), b = add(a, add(scale(ax, h), [ox * 0.4, oy * 0.4, 0]));
    m.cap(Part.Extra, a, b, 0.5, (_x, _y, _z, t) => (t > 0.35 ? FEATHER : WOOD));
  }
  // 負い紐（胸の前を斜めに）。
  m.cap(Part.Body, Tb([-2.7, 1.62, sho - 0.3]), Tb([2.5, 1.75, c.belt + 1.0]), 0.42, LEATHER_D);
}

/**
 * 弓：左手で握る長い弓（背丈の 4 割ほど）。木は太さ 2 ボクセルを保ち（細い物の拾い方）、先は細る。
 * 弦は淡い一本。引いた時は弦を右手まで引き、矢をつがえる（矢は弓より少し前へ出る）。
 */
function bow(c: Ctx): void {
  const { m, g } = c;
  const up = norm(g.toolL ?? [0, 0, 1]);
  let bl = g.belly ?? [0, 1, 0];
  bl = norm(sub(bl, scale(up, dot(bl, up))));
  // 下げた弓は、手の外へ弓の背を出す（ドット絵：弓は手より 2 ピクセル外。体と同じ茶色なので、形の外へ出ないと読めない）。
  const grip = add(g.handL, scale(bl, g.drawn || dot(bl, [0, 1, 0]) > 0.9 ? 0 : 0.95)), L = 7.2, B = 1.5;
  const at = (t: number): V3 => add(grip, add(scale(up, t * L), scale(bl, -B * t * t)));
  const N = 12;
  for (let i = 0; i < N; i++) {
    const t0 = -1 + (2 * i) / N, t1 = -1 + (2 * (i + 1)) / N;
    m.cap(Part.ItemL, at(t0), at(t1), 0.74 - Math.abs((t0 + t1) / 2) * 0.2, STICK_W, true); // 服に埋もれないよう明るい木
  }
  const a = at(-1), b = at(1);
  if (g.drawn) {
    const nock = add(g.handR, [0.2, 0.3, 0]);
    m.cap(Part.ItemL, a, nock, 0.32, STRING, true);
    m.cap(Part.ItemL, b, nock, 0.32, STRING, true);
    const dir = norm(sub(grip, nock)), tip = add(grip, scale(dir, 2.0));
    m.cap(Part.ItemR, nock, tip, 0.4, WOOD, true);
    m.ell(Part.ItemR, tip, 0.55, 0.55, 0.55, STEEL);
    m.cap(Part.ItemR, add(nock, scale(dir, 0.3)), add(nock, scale(dir, 1.5)), 0.55, FEATHER);
  } else m.cap(Part.ItemL, a, b, 0.32, STRING, true);
}

/**
 * 槌：短い木の柄と、柄に直角の太い鉄の頭（ドット絵：柄の先に 3×4 の鉄、打つ面は明るい）。
 * 頭の向きは振る向き（振り上げた時は前後、前へ振り出した時は上下）。big は鍛冶屋の重い槌。
 */
function hammer(c: Ctx, big: boolean): void {
  hammerTool(c.m, c.g.handR, c.g.tool, big, RES_TOOL);
}

/** 槌（住民と騎士で同じ形）。big は鍛冶屋の大槌。 */
export function hammerTool(m: Model, hd: V3, tool: V3, big: boolean, k: ToolMats): void {
  const { wood: WOOD, iron: IRON, ironD: IRON_D } = k;
  const td = norm(tool), len = big ? 5.4 : 5.0;
  m.cap(Part.ItemR, add(hd, scale(td, -1.2)), add(hd, scale(td, len + 0.6)), 0.6, WOOD, true);
  let bd = cross(td, [1, 0, 0]);
  if (Math.hypot(...bd) < 0.35) bd = cross(td, [0, 0, 1]);
  bd = norm(bd);
  const ac = norm(cross(td, bd)), top = add(hd, scale(td, len + 0.4));
  const half = big ? 2.3 : 2.0, th = big ? 1.1 : 0.95;
  m.fill(Part.ItemR, add(top, [-4, -4, -4]), add(top, [4, 4, 4]), (x, y, z) => {
    const d = sub([x, y, z], top), u = dot(d, td), w = dot(d, bd), a = dot(d, ac);
    if (Math.abs(u) > th || Math.abs(a) > th || w < -half * 0.75 || w > half) return 0;
    return w > half - 0.5 ? IRON_D : w < -half * 0.75 + 0.5 ? IRON_D : IRON; // 打つ面の縁
  });
}

/**
 * 火ばさみ：左手の二本の鉄の腕。先は少し開いて、焼けた鉄の塊をはさむ（夜でも暗くならない色）。
 * 腕は太さ 2 ボクセル（細い物の拾い方）。
 */
function tongs(c: Ctx): void { tongsTool(c.m, c.g.handL, c.g.toolL ?? [0, 0, -1], RES_TOOL); }
export function tongsTool(m: Model, hd: V3, toolL: V3, k: ToolMats): void {
  const { ironD: IRON_D, hot: HOT } = k;
  const td = norm(toolL);
  let side = cross(td, [0, 1, 0]);
  if (Math.hypot(...side) < 0.3) side = cross(td, [1, 0, 0]);
  side = norm(side);
  const tip = add(hd, scale(td, 6.2));
  for (const sd of [-1, 1]) {
    const a = add(hd, scale(td, -0.9)), mid = add(add(hd, scale(td, 3.6)), scale(side, sd * 0.25));
    m.cap(Part.ItemL, add(a, scale(side, sd * 0.2)), mid, 0.5, IRON_D, true);
    m.cap(Part.ItemL, mid, add(tip, scale(side, sd * 0.75)), 0.5, IRON_D, true);
  }
  m.ell(Part.ItemL, add(tip, scale(td, 0.3)), 0.95, 0.95, 0.95, HOT);
}

/**
 * 槍：長い木の柄（背丈を越える）と、先の木の葉の形の穂先（研いだ明るい鉄）、穂先の根元の小さな鍔。
 * 穂先は細長い楕円の塊にして、どの向きからも尖りが見えるようにする。
 */
function spear(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  // 穂先は兜の縁より上へ出す（同じ灰色なので、重なると穂先が兜に溶ける）。
  const butt = add(hd, scale(td, -9.4)), top = add(hd, scale(td, 12.6));
  rod(c, Part.ItemR, butt, top, WOOD);
  let px = cross(td, [0, 0, 1]);
  if (Math.hypot(...px) < 0.3) px = [1, 0, 0];
  px = norm(px);
  m.cap(Part.ItemR, add(top, scale(px, -1.0)), add(top, scale(px, 1.0)), 0.45, IRON_D, true); // 鍔
  const tc = add(top, scale(td, 1.7));
  m.fill(Part.ItemR, add(tc, [-3, -3, -3]), add(tc, [3, 3, 3]), (x, y, z) => {
    const d = sub([x, y, z], tc), u = dot(d, td), w = Math.hypot(...sub(d, scale(td, u)));
    if (Math.abs(u) > 1.85) return 0;
    // 細い所もボクセルの中心を外さないよう、半径は 0.72 より細くしない（尖りは先の段の数で出す）。
    const rad = u > 0 ? 1.15 * (1 - u / 1.85) + 0.1 : 1.15 * (1 - (-u / 1.85) ** 2);
    return w <= Math.max(0.72, rad) ? (u > -0.3 ? STEEL : IRON) : 0;
  });
}

/**
 * 鋤：長い木の柄と、先の平たい鉄の刃（幅は柄の 3 倍ほど、先は少し尖る。ドット絵：3×3 の刃と先の 1 ピクセル）。
 * 刃の面は振る向きに向ける（振り上げた時は前後、立てた時は前）。刃の厚みは 1.2 より厚く、明るい縁は片側だけ。
 */
function spade(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  const top = add(hd, scale(td, 6.6));
  rod(c, Part.ItemR, add(hd, scale(td, -5.4)), top, WOOD);
  let wd = cross(td, [0, 1, 0]);
  if (Math.hypot(...wd) < 0.35) wd = [1, 0, 0];
  wd = norm(wd);
  const nd = norm(cross(td, wd));
  const bc = add(top, scale(td, 1.9));
  m.fill(Part.ItemR, add(bc, [-4, -4, -4]), add(bc, [4, 4, 4]), (x, y, z) => {
    const d = sub([x, y, z], bc), u = dot(d, td), w = dot(d, wd), a = dot(d, nd);
    if (Math.abs(a) > 0.62 || u < -1.7 || u > 2.1) return 0;
    const hw = u > 1.1 ? 1.4 * (1 - (u - 1.1) / 1.2) : 1.4; // 先は少し尖る
    if (Math.abs(w) > Math.max(0.5, hw)) return 0;
    if (u < -1.2) return Math.abs(w) < 0.7 ? IRON_D : 0; // 柄を受ける首
    return w < -hw + 0.55 ? STEEL : IRON;
  });
}

/**
 * 杖：明るい木の長い棒と、握りの上のこぶ（ドット絵：服に埋もれないよう明るい木の色、頭に握りのこぶ）。
 * tool は手から杖の先への向き。握りは手の少し上。
 */
function stick(c: Ctx, len = 11.6): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  const knob = add(hd, scale(td, -2.2));
  rod(c, Part.ItemR, knob, add(hd, scale(td, len)), STICK_W);
  m.ell(Part.ItemR, add(knob, scale(td, -0.3)), 0.85, 0.85, 0.85, STICK_W);
}
/**
 * 背負子（行商人）：木の枠（背の両脇の柱と横木）に、布で包んだ荷を縄で縛って積む。荷は肩の上から頭の後ろへのぞく。
 * 枠は帯の高さまで下り、肩には負い紐。荷の縄は暗い一段の帯。
 */
function pack(c: Ctx): void {
  const { m, Ti, Tb, sho, belt } = c, bs = backShift(c.F);
  const by0 = -4.7 + bs, by1 = -1.95 + bs, bz0 = sho - 1.0, bz1 = sho + 4.2; // 荷の大きさは体つきで変えず、背の面に沿わせる
  m.fill(Part.Extra, ...c.B([-5, -7, bz0 - 2], [5, 2, bz1 + 3]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz < bz0 || lz > bz1 || ly < by0 || ly > by1) return 0;
    // 角の丸い包み（上は少し丸い）。
    const ex = Math.abs(lx) / 2.9, ez = (lz - (bz0 + bz1) / 2) / ((bz1 - bz0) / 2), ey = (ly - (by0 + by1) / 2) / ((by1 - by0) / 2);
    if (ex ** 4 + ez ** 4 + ey ** 4 > 1) return 0;
    if (Math.abs(lz - (bz1 - 1.3)) < 0.33 || Math.abs(lz - (bz0 + 1.2)) < 0.33 || Math.abs(lx + 0.4) < 0.3) return ROPE_D; // 縄
    return LINEN;
  });
  for (const sd of [-1, 1]) {
    rod(c, Part.Extra, Tb([sd * 2.55, -1.95, belt - 1.2]), Tb([sd * 2.55, -1.95, sho + 0.2]), WOOD, 0.62);
    // 負い紐：枠の上から肩を越えて、脇の前へ。
    m.cap(Part.Extra, Tb([sd * 1.9, -1.8, sho + 0.1]), Tb([sd * 2.4, 0.2, sho + 0.75]), 0.45, LEATHER_D);
    m.cap(Part.Extra, Tb([sd * 2.4, 0.2, sho + 0.75]), Tb([sd * 2.8, 1.6, sho - 2.4]), 0.45, LEATHER_D);
  }
  rod(c, Part.Extra, Tb([-2.55, -1.95, belt + 1.0]), Tb([2.55, -1.95, belt + 1.0]), WOOD, 0.62); // 横木
}

/**
 * 肩を覆う短いケープ（鐘つき・老いた女の肩掛け）：首から肩を包み、腕の付け根の下まで下りる。前は少し短い
 * （ドット絵：前の裾が一段短い）。裾の一回りは暗い一段。腕を上げても肩に残る。M は色の組の中の色（次の番号が暗い色）。
 */
function capelet(c: Ctx, M: number): void {
  const { m, Ti, sho, fem, F } = c;
  const k = (fem ? 0.92 : 1) * F.wide;
  m.fill(Part.Body, ...c.B([-6, -6, sho - 4], [6, 6, sho + 2]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    const top = sho + 1.2, bot = sho - 2.9 + (ly > 0.6 ? 0.55 : 0);
    if (lz > top || lz < bot) return 0;
    const t = Math.min(1, (top - lz) / 2.4); // 0 首 … 1 肩の下
    const hw = (1.9 + Math.min(1, t * 1.6) * 2.75 + Math.max(0, sho - 1.2 - lz) * 0.15) * k, hd = (1.75 + Math.min(1, t * 1.8) * 0.85) * F.deep;
    const q = (lx / hw) ** 2 + ((ly + 0.05) / hd) ** 2;
    if (q > 1 || (q < 0.5 && lz < sho - 0.2)) return 0;
    if (ly > 0.2 && lz > sho + 0.55 && Math.abs(lx) < 1.25) return 0; // 首の前の開き
    return lz < bot + 0.6 ? M + 1 : M;
  });
}

/**
 * 手鐘：短い木の柄の先に青銅の鐘。鐘はいつも口を下に吊る（ドット絵：柄だけを傾け、鐘はまっすぐ）。
 * 口の縁は明るく張り出し、口の下に鉄の舌がのぞく。
 */
function bell(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  const top = add(hd, scale(td, 2.3));
  rod(c, Part.ItemR, add(hd, scale(td, -0.8)), top, WOOD);
  const bt = add(top, [0, 0, td[2] < 0 ? 0.3 : 0.6]); // 鐘の頂
  m.fill(Part.ItemR, add(bt, [-2.5, -2.5, -3.4]), add(bt, [2.5, 2.5, 0.6]), (x, y, z) => {
    const dz = bt[2] - z; // 0 頂 … 3.3 口
    if (dz < -0.5 || dz > 3.3) return 0;
    const rr = Math.hypot(x - bt[0], y - bt[1]);
    // ドット絵の鐘は幅 5・高さ 4 と、手より大きい。見下ろしでも鐘の形が読めるよう大きめに。
    const rad = dz < 0 ? 0.7 : 1.0 + dz * 0.33 + (dz > 2.6 ? 0.35 : 0);
    if (rr > rad) return 0;
    if (dz > 1.4 && rr < rad - 0.75) return 0; // 口の中は空ける
    return dz > 2.6 ? GOLD : BRONZE;
  });
  m.ell(Part.ItemR, add(bt, [0, 0, -3.5]), 0.55, 0.55, 0.55, IRON_D); // 舌
}

/**
 * 膝までの外套（祓い手）：肩から膝へ広がる一枚の布。前は開いて、黒い上着と帯と脚が見える（ドット絵：正面は前の
 * 両脇だけ、横と背は体を覆う）。裾は裂けて不揃い、背の縦の襞は暗い一段。歩くと脚に押されて裾が前後へ伸びる。
 * 布は殻として作る（中を詰めると、前の開きから見える上着を潰す）。
 */
function mantle(c: Ctx): void {
  const { m, Ti, sho, belt, hip, fem, F } = c;
  const k = (fem ? 0.92 : 1) * F.wide, dp = F.deep, hem = hip - 4.4;
  m.fill(Part.Extra, ...c.B([-6, -6, hem - 1], [6, 7, sho + 1.5]), (x, y, z) => {
    const [lx, ly, lz] = Ti(x, y, z);
    if (lz > sho + 0.7 || z < hem - 0.6) return 0;
    let hw: number, hdF: number, hdB: number;
    if (lz > sho - 1.4) { hw = (3.9 - (lz - (sho - 1.4)) * 0.85) * k; hdF = hdB = 1.95 * dp; }
    else if (lz > belt) { hw = 4.0 * k; hdF = hdB = 2.0 * dp; }
    else {
      const t = Math.min(1, (belt - z) / (belt - hem));
      hw = (4.05 + t * 0.8) * k;
      const [fr, bk] = legSpan(c, z);
      hdF = Math.max((2.05 + t * 0.4) * dp, fr + 0.4); hdB = Math.max((2.05 + t * 0.4) * dp, -bk + 0.4);
    }
    const yy = lz > belt ? ly : y, xx = lz > belt ? lx : x;
    const q = (xx / hw) ** 2 + (yy / (yy > 0 ? hdF : hdB)) ** 2;
    if (q > 1 || q < 0.55) return 0;
    if (yy > 0.6 && Math.abs(xx) < 1.7 + Math.max(0, belt - lz) * 0.12) return 0; // 前の開き
    const torn = z < hem + 1.1 && hsh(Math.atan2(yy, xx) * 3, 0, 0, 31) < (hem + 1.1 - z) / 1.4;
    if (torn) return 0;
    if (lz < sho - 1 && yy < -0.5 && (((Math.atan2(yy, xx) / (2 * Math.PI)) * 9) % 1 + 1) % 1 < 0.25) return HOOD_D; // 背の襞
    return z < hem + 0.5 ? HOOD_D : HOOD;
  });
}

/**
 * 香炉：鎖で吊った青銅の炉。鎖だけを傾け、炉はまっすぐ吊るす（ドット絵と同じ）。炉の口に火の点（光る）、
 * 上へ煙が立ちのぼる（網目で半ば透ける）。鎖は芯のある細い棒。
 */
function censer(c: Ctx): void {
  const { m, g } = c;
  const td = norm(g.tool), hd = g.handR;
  const end = add(hd, scale(td, 3.4));
  rod(c, Part.ItemR, hd, end, IRON_D, 0.45);
  const cc = add(end, [0, 0, -1.3]); // 炉の真ん中
  m.fill(Part.ItemR, add(cc, [-2, -2, -2]), add(cc, [2, 2, 2]), (x, y, z) => {
    const dx = x - cc[0], dy = y - cc[1], dz = z - cc[2], rr = Math.hypot(dx, dy);
    if (dz > 0.9 || dz < -1.3) return 0;
    if (dz > 0.25) return rr < 1.05 - (dz - 0.25) * 0.9 ? (dz > 0.6 ? GOLD : BRONZE) : 0; // 蓋（透かし）
    return rr < Math.sqrt(Math.max(0, 1 - (dz / 1.3) ** 2)) * 1.35 ? (dz > 0 ? GOLD : BRONZE) : 0; // 丸い炉
  });
  m.ell(Part.ItemR, add(cc, [0.55, 0.45, 0.35]), 0.5, 0.5, 0.45, EMBER); // 透かしからのぞく火
  for (const [ox, oy, oz, rad] of [[0.4, 0.2, 1.7, 0.6], [0.0, 0.5, 2.7, 0.7], [0.7, 0.3, 3.8, 0.75], [1.3, 0.1, 4.9, 0.7]] as [number, number, number, number][])
    m.ell(Part.Extra, add(cc, [ox, oy, oz]), rad, rad, rad * 0.9, SMOKE);
}
