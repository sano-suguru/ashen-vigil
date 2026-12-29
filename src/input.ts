// キーボードとマウス。押された瞬間（pressed）と押しっぱなし（down）を分けて持つ。

import { ACTIONS, type Settings } from './settings';

const arrows = { right: 'ArrowRight', left: 'ArrowLeft', down: 'ArrowDown', up: 'ArrowUp' };

export class Input {
  private down = new Set<string>();
  private pressed = new Set<string>();
  private overUi: { x: number; y: number } | null = null;
  mouseX = 0;
  mouseY = 0;
  lmb = false;
  rmb = false;
  /** すぐ離しても次の描画までは残す。建築では押した場所と、今指している場所を区別する。 */
  lmbPressed: { x: number; y: number } | null = null;
  rmbPressed: { x: number; y: number } | null = null;
  /** 次の固定刻みまで保留中の入力も取り消す。 */
  onClear: (() => void) | null = null;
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
      // 開閉と絞り込みに使うキーが、装備・鍛冶など画面の既定のボタンにも届くのを防ぐ。
      const target = e.target as HTMLInputElement | null;
      if (target?.tagName === 'INPUT' && target.type === 'text' && e.code !== 'Escape' && e.code !== 'Tab') return;
      if ((target?.tagName === 'SELECT' || target?.tagName === 'INPUT') &&
          /^(Arrow.*|PageUp|PageDown|Home|End|Enter|NumpadEnter|Space|Digit\d|Numpad\d|Backspace|Delete)$/.test(e.code)) return;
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
    window.addEventListener('blur', () => this.clear());
    // パネルの上を動かしてから閉じても、盾は今の照準へ向ける。一方で施設の一覧を
    // 操作中は、その裏へ工事中の壁を伸ばしたり、注目した施設を取り違えたりしない。
    const track = (e: MouseEvent) => {
      if (e.target !== canvas) this.overUi = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('mousemove', track, true);
    window.addEventListener('mousedown', track, true);
    canvas.addEventListener('mousemove', (e) => {
      this.overUi = null;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.overUi = null;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
      if (e.button === 0) {
        this.lmb = true;
        this.lmbPressed = { x: e.clientX, y: e.clientY };
      }
      if (e.button === 2) {
        this.rmb = true;
        this.rmbPressed = { x: e.clientX, y: e.clientY };
      }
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

  resumeAim(): void {
    if (!this.overUi) return;
    this.mouseX = this.overUi.x; this.mouseY = this.overUi.y;
    this.overUi = null;
  }

  /** 矢印を技や別の方向に割り当てた時は、そのキーで元の方向へ歩かない。 */
  walking(keys: Settings['keys'], dir: keyof typeof arrows): boolean {
    const key = arrows[dir];
    return this.down.has(keys[dir]) || (this.down.has(key) && !ACTIONS.some(a => keys[a.id] === key));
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
    this.lmbPressed = this.rmbPressed = null;
    this.wheel = 0;
  }
  clear(): void {
    this.down.clear();
    this.endFrame();
    this.onClear?.();
    this.lmb = this.rmb = false;
  }
}
