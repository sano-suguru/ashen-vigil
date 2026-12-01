// 向きの切り替え方（ゲームの側でできる、ちらつきを減らす工夫）。
//   n 方向に丸める・ゆとり（境目を越えてもすぐには変えない）・歩きのコマの変わり目まで待つ。
export interface Policy {
  name: string;
  /** 向きの数。 */
  n: number;
  /** ゆとり：境目から、1 段の何割ぶん越えたら切り替えるか（0 で境目ちょうど）。 */
  slack: number;
  /** 歩きのコマが変わる時だけ切り替える。 */
  onFrame: boolean;
  /** 動きの向きをならす時間（秒）。0 でならさない。 */
  smooth?: number;
}
export const POLICIES: Policy[] = [
  { name: '4 方向（今のドット絵）', n: 4, slack: 0, onFrame: false },
  { name: '16 方向・そのまま', n: 16, slack: 0, onFrame: false },
  { name: '8 方向・そのまま', n: 8, slack: 0, onFrame: false },
  { name: '16 方向・ゆとり', n: 16, slack: 0.35, onFrame: false },
  { name: '16 方向・向きをならす（0.3 秒）', n: 16, slack: 0, onFrame: false, smooth: 0.3 },
  { name: '16 方向・ならす＋ゆとり', n: 16, slack: 0.35, onFrame: false, smooth: 0.3 },
  { name: '16 方向・ゆとり＋コマの変わり目', n: 16, slack: 0.35, onFrame: true },
  { name: '16 方向・ならす＋ゆとり＋コマの変わり目', n: 16, slack: 0.35, onFrame: true, smooth: 0.3 },
];

/** 今の段 cur のまま続けるか、角度 a（ラジアン）の段へ変えるか。 */
export function nextStep(cur: number | null, a: number, p: Policy): number {
  const step = (Math.PI * 2) / p.n;
  const raw = ((Math.round(a / step) % p.n) + p.n) % p.n;
  if (cur == null || raw === cur) return raw;
  // 今の段の中心からのずれが、半段＋ゆとりを越えた時だけ変える。
  let d = a - cur * step;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) > step * (0.5 + p.slack) ? raw : cur;
}

export function faceSteps(tr: { t: number; a: number; moving: boolean; anim: number }[], p: Policy): { switches: number; back: number } {
  let cur: number | null = null, prev: number | null = null, lastT = -1e9, switches = 0, back = 0, frame = -1;
  let vx = 0, vy = 0, lt = -1;
  for (const s of tr) {
    if (!s.moving) continue;
    const f = Math.floor(s.anim) & 3;
    let a = s.a;
    if (p.smooth) {
      // 動きの向きの単位ベクトルを、時間 smooth で追いかける（指数のならし）。
      const k = lt < 0 ? 1 : 1 - Math.exp(-(s.t - lt) / p.smooth);
      vx += (Math.cos(a) - vx) * k; vy += (Math.sin(a) - vy) * k;
      a = Math.atan2(vy, vx);
    }
    lt = s.t;
    const want = nextStep(cur, a, p);
    const frameChanged = f !== frame;
    frame = f;
    if (want === cur) continue;
    if (p.onFrame && cur != null && !frameChanged) continue;
    if (cur != null) {
      switches++;
      if (want === prev && s.t - lastT < 0.5) back++;
      prev = cur;
      lastT = s.t;
    }
    cur = want;
  }
  return { switches, back };
}
