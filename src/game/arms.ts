// 手にする武器と、武器ごとの連撃・パリィ（設計書 §44）。主人公（body.ts）と、人の側（住民・騎士。residents.ts・npc.ts・brawl.ts）で同じ表を使う。
// ほかのモジュールを import しない（どこからでも import できるように）。

export type WeaponKind = 'stick' | 'tool' | 'spear' | 'sword';

/** 体の大きさ（§26 F・§29）：子ども 40・大人 60・見張りと騎士 70。主人公も住民も騎士も同じ（§44）。 */
export function bodyOf(job: string, age: number): { hp: number; stamina: number } {
  if (age < 15) return { hp: 40, stamina: 60 };
  if (job === 'watchman' || job === 'knight') return { hp: 70, stamina: 85 };
  return { hp: 60, stamina: 80 };
}

/**
 * スタミナ（§5・§44）：主人公・住民・騎士で同じ。振る・射るたびに attack（連撃の段の cost を掛ける）を使い、min より少なければ振れない。
 * 使ってから delay 秒たつと、毎秒 regen ずつ戻る。
 */
/** guard は盾を構えている間のスタミナの戻りの倍率（主人公・住民・騎士で同じ。§44）。 */
export const STAMINA = { attack: 22, regen: 24, delay: 0.8, min: 10, guard: 0.35 } as const;

/** スタミナを持つ者（住民・騎士）。stamina がなければ満ちている。 */
export interface Tiring { stamina?: number; staminaDelay?: number }

/** スタミナを戻す（max はその者のスタミナの上限、mul は戻りの倍率）。 */
export function recover(o: Tiring, max: number, dt: number, mul = 1): void {
  if (o.stamina == null) return;
  if ((o.staminaDelay ?? 0) > 0) { o.staminaDelay = Math.max(0, o.staminaDelay! - dt); return; }
  o.stamina += STAMINA.regen * mul * dt;
  if (o.stamina >= max) { o.stamina = undefined; o.staminaDelay = undefined; } // 満ちたら持たない（保存を軽くする）
}

/** 振れるだけのスタミナがあるか。 */
export function fresh(o: Tiring): boolean {
  return o.stamina == null || o.stamina >= STAMINA.min;
}

/** スタミナを cost だけ使う（主人公と同じく、振り出せば足りなくても 0 まで使う）。 */
export function spend(o: Tiring, max: number, cost: number): void {
  o.stamina = Math.max(0, (o.stamina ?? max) - cost);
  o.staminaDelay = STAMINA.delay;
}

/** 剣を持たない者の手にしている物（§26 F）：子どもは棒 0.4、見張りは槍 0.8、務めの道具のない者は棒 0.5、ほかは仕事道具 0.7。 */
export function armsOf(job: string, age: number): { kind: WeaponKind; mul: number } {
  if (age < 15) return { kind: 'stick', mul: 0.4 };
  if (job === 'watchman') return { kind: 'spear', mul: 0.8 };
  if (job === 'none' || job === 'priest' || job === 'bellringer') return { kind: 'stick', mul: 0.5 };
  return { kind: 'tool', mul: 0.7 };
}

/**
 * 武器ごとの連撃。どの武器も同じ三連撃にせず、武器の個性を出す。
 * t は振りの長さの倍率、dmg は一撃の倍率、arc は斬る幅の倍率、range は届く長さに足す分、knock は押し戻しの倍率、
 * cost はスタミナの倍率、heavy は重い一撃（画面の揺れと止めを強め、構えを削る）、daze は屍者などを短くよろめかせる秒。
 * 剣：軽い二振りと、広く重い薙ぎの三連撃。槍：突きと、踏み込んで深く突く二連。棒：速い二連打の二打目でよろめかせる。
 * 仕事道具：連撃はなく、遅いが重い一振り。
 */
export type ComboStep = { t: number; dmg: number; arc: number; range: number; knock: number; cost: number; heavy?: boolean; daze?: number };
const LIGHT: ComboStep = { t: 1, dmg: 1, arc: 1, range: 0, knock: 1, cost: 1 };
export const COMBO: Record<WeaponKind, ComboStep[]> = {
  sword: [
    { ...LIGHT, t: 0.85, dmg: 0.85, cost: 0.75 },
    { ...LIGHT, t: 0.85, dmg: 0.85, cost: 0.75 },
    { t: 1.25, dmg: 1.5, arc: 1.5, range: 6, knock: 3, cost: 1.2, heavy: true },
  ],
  spear: [
    { ...LIGHT, t: 0.9, dmg: 0.9, cost: 0.8 },
    { t: 1.15, dmg: 1.35, arc: 1, range: 12, knock: 2.5, cost: 1.1, heavy: true },
  ],
  stick: [
    { ...LIGHT, t: 0.75, dmg: 0.9, cost: 0.6 },
    { ...LIGHT, t: 0.75, dmg: 0.9, cost: 0.6, daze: 0.6 },
  ],
  tool: [{ t: 1.2, dmg: 1.25, arc: 1.1, range: 0, knock: 2.2, cost: 1.15, heavy: true }],
};

/**
 * 武器ごとの、盾の構え（と空の鎧）を削る強さの倍率。弾いて崩すのは腕（「戦う」の技）で、構えを削るのは武器で分ける：
 * 剣が最も削り、見張りの槍が次ぎ、仕事道具と棒は削りにくい（骸骨兵には剣を持つ者が強い。夜の守りの務めの見張りは弱めない。§28）。剣の出来（鍛えた長剣など）はこの上に掛ける。
 */
export const GUARD_BITE: Record<WeaponKind, number> = { sword: 1, spear: 0.9, tool: 0.6, stick: 0.45 };

/**
 * 一撃が敵に当たった時の押し戻しの強さ（knock。連撃の段の knock を掛ける）と、構えを崩した時に敵がよろめく秒（broke）。
 * 打つ者で変えない（§28）：手の武器は誰が振っても同じで、武器ごとの違いは連撃の段で付ける。矢・石は手の武器より軽い。
 */
export const HIT = { melee: { knock: 10, broke: 2.4 }, shot: { knock: 5, broke: 2 } } as const;

/** パリィ：構えた瞬間から window 秒の間に正面から受けた一撃は弾く。続けて構え直しても cd 秒は弾けない。stagger は弾かれた敵がよろめく秒。 */
export const PARRY = { window: 0.18, cd: 0.6, stagger: 1.2, buffer: 0.15 } as const;

/** 弾ける敵（重すぎる主・人狼・突進・下から来るもの・鴉は弾けない）。 */
export const PARRIABLE: ReadonlySet<string> = new Set(['zombie', 'skeleton', 'bloated', 'hanged', 'banner', 'deadknight', 'armor', 'dog']);

/**
 * 人の側（住民・騎士）の連撃の拍子。gap は連撃の中の段の間（一振りずつの間に対する倍率）。window は前の段の間が明けてから、次の段に
 * つなげられる秒。連撃の重さは、主人公と同じくスタミナで払う（重い段ほど使い、尽きれば振れない）。
 */
export const CHAIN = { gap: 0.45, window: 0.6 } as const;

/** 段 i を振った後の間。base はその人の一振りずつの間（技と傷で決まる）。中の段は短く詰め、最後の段の後は一振りずつの間。 */
export function chainGap(steps: readonly ComboStep[], i: number, base: number): number {
  return i < steps.length - 1 ? base * CHAIN.gap * steps[i].t : base;
}

/** 次に振る段：前の段の間が明けてすぐなら（until がまだ来ていなければ）続きの段、最後の段の後と、間が空いたら初めから。 */
export function nextStep(steps: readonly ComboStep[], prev: number | undefined, until: number | undefined, now: number): number {
  if (prev == null || until == null || now > until) return 0;
  return prev + 1 < steps.length ? prev + 1 : 0;
}

/**
 * 人の側が、気づいた振りかぶりを弾こうとする確率。気づいてから振り下ろしまでの残り slack（秒）が長いほど・
 * 「戦う」の技が高いほど弾きにいき、深手では落ち着いて構えられない。
 * 一様な乱れにはせず、原因（技・間合いの余裕・傷）で重みを付ける（§15・§47）。
 */
export function parryChance(skill: number, slack: number, hurt: boolean): number {
  const s = Math.min(100, Math.max(0, skill)) / 100;
  const room = Math.min(1, Math.max(0, slack) / 0.4);
  const p = (0.1 + 0.55 * s) * (0.4 + 0.6 * room) * (hurt ? 0.6 : 1);
  return Math.min(0.75, p);
}

/**
 * 気づいた予兆を、弾かずに跳び退いてよける確率（parryChance と同じ原因で重みを付ける）。技が高く、余裕があるほど跳び、
 * 深手では足が出ない。上限を 1 より下に置き、技が高くてもいつも避けることはない。
 */
export function dodgeChance(skill: number, slack: number, hurt: boolean, noGuard = false): number {
  const s = Math.min(100, Math.max(0, skill)) / 100;
  const room = Math.min(1, Math.max(0, slack) / 0.4);
  const p = Math.min(0.85, (0.35 + 0.5 * s) * (0.4 + 0.6 * room) * (hurt ? 0.7 : 1));
  // 盾で受けられない（noGuard）時は、跳ぶしかないので二度試すほどに寄せる。それでも 1 にはならない。
  return noGuard ? 1 - (1 - p) * (1 - p) : p;
}

/**
 * 回避（跳び退き）：主人公・住民・騎士で同じ決まり（§44）。cost はスタミナ、time は跳ぶ秒、speed は跳び始めの速さ（だんだん落ちる）、
 * invuln は跳び始めから打たれない秒、delay はスタミナが戻り始めるまでの秒。
 */
export const DODGE = { cost: 26, time: 0.4, speed: 175, invuln: 0.3, delay: 0.7 } as const;

/** 跳んでいる者（住民・騎士）。vx・vy は跳び始めの速さ、t は跳び始めてからの秒。 */
export interface Dodge { vx: number; vy: number; t: number }

/** 跳べるか（スタミナが足りるか。主人公と同じく、振れるだけのスタミナがあれば跳べる）。 */
export function canDodge(o: Tiring): boolean {
  return fresh(o);
}

/** 打たれない間か（跳び始めの invuln 秒）。 */
export function dodgeSafe(d: Dodge | undefined): boolean {
  return !!d && d.t < DODGE.invuln;
}
