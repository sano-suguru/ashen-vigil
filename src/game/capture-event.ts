// ゲーム内の判定が確定した時点で、撮影中だけ Game.onCapture にイベントを送信する。
// ヒットストップを含む経過秒数と tick は撮影側で付与する。
export const CAPTURE_EVENTS = [
  'parry', 'hit', 'multiHit', 'combo3', 'kill', 'hurt', 'residentHit',
  'arrow', 'arrowHit', 'stone', 'stoneHit', 'spawn', 'lordAwake', 'invasion',
  'gateBroken', 'buildingBroken', 'remnantCleared', 'built', 'stage', 'fall',
  'down', 'residentDown', 'death', 'residentDeath', 'rescue', 'funeral', 'successor', 'season',
] as const;

export interface CaptureEvent {
  type: typeof CAPTURE_EVENTS[number];
  x: number;
  y: number;
  /** 行動する者・対象の ID。主人公はその時の住民 ID。 */
  actor?: number;
  target?: number;
  /** 集落 ID。 */
  sid?: number;
  /** 敵・建物・弔いの種類、季節の名前など。 */
  kind?: string;
  /** 軽減後のダメージ。 */
  damage?: number;
  /** 連撃の何段目か（1 から）。count と kills は一振りで傷を負わせた数と倒した数。 */
  step?: number;
  count?: number;
  kills?: number;
  /** 集落の段階（1 から）。 */
  stage?: number;
  /** 遠方の集落などでの抽象シミュレーションによる結果。 */
  abstract?: boolean;
}
