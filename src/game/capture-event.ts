// 撮影中だけ Game.onCapture に送る。入力・構え・音ではなく、決まりが結果を確定した時点を拾う。
// 何秒目の何コマかは、ヒットストップを含む時計を持つ撮影側が付ける。
export const CAPTURE_EVENTS = [
  'parry', 'hit', 'multiHit', 'combo3', 'kill', 'hurt', 'residentHit',
  'arrow', 'arrowHit', 'stone', 'stoneHit', 'spawn', 'invasion',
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
  /** 当たって減った体力。 */
  damage?: number;
  /** 連撃の何段目か（1 から）。count と kills は一振りで傷を負わせた数と倒した数。 */
  step?: number;
  count?: number;
  kills?: number;
  /** 集落の段階（1 から）。 */
  stage?: number;
  /** 遠くの集落など、人数や守りの数字で決まった結果。 */
  abstract?: boolean;
}
