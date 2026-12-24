// 写真モード：HUD と、シーンに重ねる遊ぶための印を消し、景色と人物だけを見せる。
// 見せ方の状態なので Game には置かず、セーブデータにも入れない（続きから始めた時に HUD が消えたままにならないように）。
// main が持ち、毎フレーム Renderer.photo と UI.photo に渡す。
// 戻り方を画面に出す所がないので、戻る操作は、入る時と同じ P と、いつもの Esc にそろえる。
// 体力などの棒は、敵の分だけでなく住民や建物の分も消す（一部だけ残ると、消える理由が見る人に分からない）。

/** 写真モードに入れる・居続けられる時の様子（main が毎フレーム集める）。 */
export interface PhotoContext {
  /** 遊び始めている。 */
  started: boolean;
  /** UI がメニュー・手帳・対話などを開いていない（ui.mode === 'none'）。 */
  uiIdle: boolean;
  /** 早送りの景色（これまで・人生の間）・時が流れる間・一生の終わり。それぞれの画面の文字を消さないよう、入らない。 */
  busy: boolean;
}

export class PhotoMode {
  on = false;

  /** 入れるか。HUD を消した後ろで対話やメニューが開くと、見えない画面が遊びを止めるので、何も開いていない時だけにする。 */
  static canStay(c: PhotoContext): boolean {
    return c.started && c.uiIdle && !c.busy;
  }

  /** キーを受ける。扱ったら true（ゲームに渡さない）。P で入る・戻る。Esc は戻るだけで、一時停止のメニューは開かない。 */
  key(code: string, c: PhotoContext): boolean {
    if (this.on) {
      if (code === 'KeyP' || code === 'Escape') { this.on = false; return true; }
      return false;
    }
    if (code === 'KeyP' && PhotoMode.canStay(c)) { this.on = true; return true; }
    return false;
  }

  /** メニューの行から入る（閉じた後に呼ぶ）。入れたら true。 */
  enter(c: PhotoContext): boolean {
    if (PhotoMode.canStay(c)) this.on = true;
    return this.on;
  }

  /** 毎フレーム：対話が開いた・時が流れ始めた・一生が終わった時は戻る（HUD を戻してから見せる）。 */
  update(c: PhotoContext): void {
    if (this.on && !PhotoMode.canStay(c)) this.on = false;
  }
}
