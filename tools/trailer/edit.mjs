// 編集：並び・長さ・音楽。ここを書き換えれば、順番の変更と差し替えができる。
// from と to は場面の中の秒。to を延ばした時と、場面（scenes.ts）を変えた時は、そのカットを撮り直す（--only）。

/** lead は映さない助走の秒、gain は効果音の大きさ、tail は次のカットへこぼす余韻の秒。 */
export const CUTS = [
  // 殴る → 拾う → 着ける → 技が変わる。音がなくても、最初の十秒でどんなゲームかを見せる。
  { id: 'cleave', zone: 'field', from: 0, to: 2.9, tail: 1.5 },
  { id: 'equip', zone: 'field', from: 0.1, to: 1.75 },
  { id: 'circle', zone: 'field', from: 0.05, to: 2.0 },
  { id: 'siege', zone: 'home', from: 0, to: 1.9 },
  // 静かな景色。
  { id: 'snow', zone: 'valley', from: 0, to: 2.1 },
  { id: 'bridge', zone: 'bridge', from: 0, to: 2.0 },
  // 主：読んでかわし、ぶつけて、打つ。
  { id: 'boss', zone: 'fort', from: 0.1, to: 3.05, lead: 2 },
  // ビルド：大剣を拾う前 → 持ち替え → 後。続けて、別の戦い方を三つ。
  { id: 'wave', zone: 'field', from: 0, to: 1.0, tail: 1.5 },
  { id: 'find', zone: 'field', from: 0.1, to: 1.9 },
  { id: 'waves', zone: 'field', from: 0, to: 1.8 },
  { id: 'oil', zone: 'gallows', from: 0, to: 1.9 },
  { id: 'hammers', zone: 'abbey', from: 0, to: 1.8 },
  { id: 'burst', zone: 'field', from: 0.05, to: 1.9 },
  // 日暮れの備え → 大群の夜 → 夜明け。
  { id: 'build', zone: 'home', from: 0, to: 3.95 },
  { id: 'horn', zone: 'home', from: 0, to: 2.4 },
  { id: 'arrive', zone: 'home', from: 1.6, to: 3.9 },
  { id: 'hold', zone: 'home', from: 0.1, to: 2.2 },
  { id: 'breach', zone: 'home', from: 0, to: 1.95 },
  { id: 'last', zone: 'home', from: 0, to: 3.4 },
  { id: 'dawn', zone: 'home', from: 0, to: 7.4 },
];

/** ゲームの主題を、静かな所にだけ敷く。旅では最後の一音の手前で途切れ、夜明けで初めて言い切る。at は、そのカットの頭からの秒。 */
export const SCORE = [
  { on: 'snow', at: 0.05, ins: 'harp', beat: 0.78, vel: 0.62, notes: 5 },
  { on: 'build', at: 0.1, ins: 'cello', beat: 1.15, down: 12, vel: 0.75, notes: 4 },
  { on: 'dawn', at: 0.5, ins: 'harp', beat: 0.95, vel: 0.62 },
];
/** 低い持続音の強さ。 */
export const DRONE = [{ on: 'build', at: 0, k: 0.35, slow: 1.2 }, { on: 'horn', at: 1.5, k: 0, slow: 0.8 }];
/** 全体の大きさ（LUFS）と、山の上限（dBTP）。 */
export const LOUD = { lufs: -15, peak: -1.5 };
