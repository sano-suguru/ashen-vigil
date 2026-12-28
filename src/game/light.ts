/** 灯りの出どころ。描画（src/render）が地面の灯りの輪・光の芯・面の陰影に使う。 */
export interface LightSource {
  x: number;
  y: number;
  /** 灯りの届く半径。 */
  r: number;
  /** 光の芯の高さ。 */
  z: number;
  /** 色（0〜1）。 */
  rgb: readonly [number, number, number];
  k: number;
  /** 揺れの強さ。 */
  flicker: number;
  fire?: boolean;
  /** 屋外の合図は風に流れる長い煙、覆いのある灯は揺れと影だけ。 */
  smoke?: 'signal' | 'covered';
  pulse?: boolean;
  /** 炎の見えない光（天井の穴・苔・星の欠片）。芯の光の玉を描かない。 */
  soft?: boolean;
  /** 人の持つ灯り（場所が動く）。 */
  person?: boolean;
}
