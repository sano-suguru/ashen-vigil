// 木を揺らす風。ふだんはごく弱く、突風の帯が風下へ森を渡っていく。冷たい風の間ははっきり大きく揺れる
// （いつも同じに揺れていると、兆しの風が目立たない）。
// 風の向きは雲と同じ（clouds.ts）。木は焼いたスプライトを根元を軸に傾けて揺らす（描画側：renderer.ts の drawModel）。
// 穢れの樹（敵）は風に揺れない。森じゅうが揺れる中で一本だけ止まっていることが不気味さと見分けの手がかりになり、根の予兆の幹の震えも風に紛れない。

/** 天候ごとの風の強さ（揺れの大きさの倍率）。霧の日は風がない。 */
const STRENGTH: Record<string, number> = { clear: 0.45, cloudy: 0.6, rain: 0.85, storm: 1.4, snow: 0.5, fog: 0.12 };
/** 揺れの大きさ：強さ 1 で、根元から 1 ピクセル上がるごとに横へずらすピクセル（傾き）。 */
const LEAN = 0.022;
/** 突風の帯の間隔（ワールド単位）と、帯が風下へ渡る速さ（単位／秒）。 */
const BAND = 260, BAND_SPEED = 140;

export class Wind {
  private str = 0;
  private started = false;
  private cx = 1;
  private cy = 0;
  private gust = 0;
  /** 画面の横向きへの変換（風の向きを画面の x に）。 */
  private sx = 0;
  /** 冷たい風の向きの、画面の横向きへの変換。 */
  private gx = 0;
  private t = 0;

  /**
   * dirAngle は風下への向き（ワールド、ラジアン）。gust は冷たい風の強さ 0..1（吹いていなければ 0）、gustAngle はその向き。camAngle はカメラの向き。
   * ふだんの揺れと突風の帯は dirAngle に、冷たい風の傾きは gustAngle に従う（冷たい風の吹き始めと終わりに、ふだんの揺れが跳ばないように）。
   * hold の間（早送りの景色・時が流れる間）は揺らさない（木が細かく震えて見えるので）。
   */
  step(weather: string, dt: number, dirAngle: number, gust: number, gustAngle: number, camAngle: number, hold: boolean): void {
    const want = hold ? 0 : (STRENGTH[weather] ?? 0.4);
    if (!this.started) { this.started = true; this.str = want; }
    this.str += (want - this.str) * Math.min(1, dt * 0.5);
    this.gust = hold ? 0 : gust;
    this.cx = Math.cos(dirAngle);
    this.cy = Math.sin(dirAngle);
    // 画面の x：camera.ts の toScreen と同じ回し方。
    const c = Math.cos(camAngle), s = Math.sin(camAngle);
    // 風が画面の手前・奥へ吹く日も揺れが見えるよう、横の分は小さくしすぎない（向きの符号は保つ）。
    const side = (ax: number, ay: number) => { const v = ax * c - ay * s; return (v < 0 ? -1 : 1) * Math.max(Math.abs(v), 0.45); };
    this.sx = side(this.cx, this.cy);
    this.gx = side(Math.cos(gustAngle), Math.sin(gustAngle));
    this.t += dt;
  }

  /** 風の強さ（天候の強さに、冷たい風を足した物）。灯りの火のあおられ方に使う（flicker.ts）。 */
  get strength(): number {
    return this.str + this.gust * 1.2;
  }

  /** 揺れていない（描画側が傾けずに済む）。 */
  get still(): boolean {
    return this.str * (1 + this.gust * 3) < 0.02;
  }

  /**
   * (x, y) に立つ木の、いまの傾き（根元から上へ 1 ピクセルごとの横のずれ）。flex は木のしなりやすさ（若木は大きく、枯れ木は小さい）。
   * ふだんの揺れ（木ごとにずれた小さな往復）に、風下へ渡っていく突風の帯（帯が来た木だけが大きく傾く）を重ねる。
   */
  lean(x: number, y: number, flex: number): number {
    const t = this.t;
    const ph = (x * 0.037 + y * 0.051) % 6.283;
    // 突風の帯：風の向きに沿った位置で、帯が風下へ流れる。二つの波を掛けて、帯の強さを不揃いにする（一様に並べない）。
    const q = ((x * this.cx + y * this.cy) / BAND - (t * BAND_SPEED) / BAND) * 6.283;
    const band = Math.max(0, Math.sin(q)) * (0.55 + 0.45 * Math.sin(q * 0.37 + 1.3));
    const sway = 0.25 * Math.sin(t * 1.7 + ph) + band * (0.9 + 0.2 * Math.sin(t * 5.3 + ph * 2));
    // 冷たい風は、帯を待たずにどの木も大きく風下へ傾け、細かく震わせる。
    const cold = this.gust * (1.6 + 0.4 * Math.sin(t * 9 + ph * 3));
    return (this.str * sway * this.sx + cold * this.gx) * flex * LEAN;
  }
}
