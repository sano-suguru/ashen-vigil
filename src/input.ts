// キーボードとマウス。押された瞬間（pressed）と押しっぱなし（down）を分けて持つ。

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  mouseX = 0;
  mouseY = 0;
  lmb = false;
  rmb = false;
  lmbPressed = false;
  /** 右ボタンが、このフレームの間に押された（すぐ離しても技が出るように）。 */
  rmbPressed = false;
  /** 左ボタンを離したのではなく、押している状態が消された（ウィンドウを離れた・画面を閉じた）。次に押すまで立つ。引いた弓を放たずにやめるのに使う。 */
  lmbLost = false;
  wheel = 0;
  /** 何かキーかクリック・タップが来たら呼ぶ（音の解錠など）。画面のどこを押しても（メニューのボタンでも）呼ぶ。 */
  onGesture: (() => void) | null = null;
  /** UI がキーを横取りする時に使う。true を返すとゲームには渡さない。 */
  onKey: ((code: string) => boolean) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    // 押した所が canvas でなくても（メニューのボタンなど）音を解錠できるよう、window で先に（capture で）受ける。
    // ブラウザが音を許す操作（mousedown・touchend）で呼ぶ。キーは下の keydown。
    for (const type of ['mousedown', 'touchend'] as const) window.addEventListener(type, () => this.onGesture?.(), true);
    window.addEventListener('keydown', (e) => {
      this.onGesture?.();
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      if (this.onKey?.(e.code)) {
        e.preventDefault();
        return;
      }
      this.down.add(e.code);
      this.pressed.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.lmbLost = true;
      this.lmb = this.rmb = false;
    });
    canvas.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) {
        this.lmb = true;
        this.lmbPressed = true;
        this.lmbLost = false;
      }
      if (e.button === 2) this.rmb = this.rmbPressed = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.lmb = false;
      if (e.button === 2) this.rmb = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.wheel += Math.sign(e.deltaY);
      },
      { passive: false },
    );
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }
  /** フレームの終わりに呼ぶ。 */
  endFrame(): void {
    this.pressed.clear();
    this.lmbPressed = this.rmbPressed = false;
    this.wheel = 0;
  }
  clear(): void {
    this.down.clear();
    this.pressed.clear();
    this.lmbLost = true;
    this.lmb = this.rmb = this.lmbPressed = this.rmbPressed = false;
  }
}
