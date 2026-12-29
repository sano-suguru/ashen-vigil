import { expect, test, vi } from 'vitest';
import { buildKey, loadSettings } from '../../src/settings';
import { Input } from '../../src/input';

function mouse(body: (input: Input, canvas: EventTarget, win: EventTarget) => void): void {
  const win = new EventTarget(), canvas = new EventTarget();
  vi.stubGlobal('window', win);
  try { body(new Input(canvas as HTMLCanvasElement), canvas, win); }
  finally { vi.unstubAllGlobals(); }
}

test('建築の短いクリックは、手を離し別の施設へ移っても最初に指した所に一度だけ届く', () => {
  mouse((input, canvas, win) => {
    for (const button of [0,2]) {
      canvas.dispatchEvent(Object.assign(new Event('mousedown'), {button,clientX:104,clientY:162}));
      win.dispatchEvent(Object.assign(new Event('mouseup'), {button}));
      canvas.dispatchEvent(Object.assign(new Event('mousemove'), {clientX:224,clientY:319}));
      expect([input.mouseX,input.mouseY]).toEqual([224,319]);
      expect(input.lmb || input.rmb).toBe(false);
      expect(button ? input.rmbPressed : input.lmbPressed).toEqual({x:104,y:162});
      input.endFrame();
      expect(input.lmbPressed ?? input.rmbPressed).toBeNull();
    }
  });
});

test('画面を離れた時の押し残しで攻撃や撤去をしない', () => {
  mouse((input, canvas, win) => {
    for (const button of [0,2]) canvas.dispatchEvent(Object.assign(new Event('mousedown'), {button,clientX:104,clientY:162}));
    canvas.dispatchEvent(Object.assign(new Event('wheel'), {deltaY:20}));
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'KeyF'}));
    expect(input.wheel).toBe(1);
    expect(input.wasPressed('KeyF')).toBe(true);
    const cleared=vi.fn();
    input.onClear=cleared;
    win.dispatchEvent(new Event('blur'));
    expect(input.lmb || input.rmb).toBe(false);
    expect(input.lmbPressed ?? input.rmbPressed).toBeNull();
    expect(cleared).toHaveBeenCalledOnce();
    expect(input.isDown('KeyF') || input.wasPressed('KeyF')).toBe(false);
    expect(input.wheel).toBe(0);
  });
});

test('絞り込みの開閉・音量・ページ番号を操作しても、既定の装備や鍛冶が決定されない', () => {
  mouse((input, _canvas, win) => {
    const use = vi.fn(() => true);
    input.onKey = use;
    for (const [tagName, type] of [['SELECT', 'select-one'], ['INPUT', 'range'], ['INPUT', 'text']]) {
      Object.assign(win, { tagName, type });
      for (const code of ['Enter', 'NumpadEnter', 'Space', 'PageDown', 'ArrowDown', 'Digit1', 'Home', 'End']) {
        const event = Object.assign(new Event('keydown', { cancelable: true }), { code });
        win.dispatchEvent(event);
        expect(event.defaultPrevented || input.wasPressed(code) || input.isDown(code)).toBe(false);
      }
    }
    expect(use).not.toHaveBeenCalled();
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'Escape'}));
    expect(use).toHaveBeenCalledWith('Escape');
    Object.assign(win, { tagName: 'BUTTON' });
    win.dispatchEvent(Object.assign(new Event('keydown'), {code:'Enter'}));
    expect(use).toHaveBeenCalledWith('Enter');
  });
});

test('袋の上に移した照準は再開時に盾へ渡し、パネルのクリックは攻撃に使わない', () => {
  mouse((input, canvas, win) => {
    const move = (target: EventTarget, x: number) =>
      target.dispatchEvent(Object.assign(new Event('mousemove'), { clientX: x, clientY: 275 }));
    move(canvas, 62);
    move(win, 783);
    win.dispatchEvent(Object.assign(new Event('mousedown'), { button: 0, clientX: 791, clientY: 280 }));
    input.endFrame();
    expect(input.mouseX).toBe(62);
    input.resumeAim();
    expect([input.mouseX, input.mouseY]).toEqual([791, 280]);
    expect(input.lmb || input.lmbPressed).toBeNull();
    move(win, 29); move(canvas, 410);
    input.resumeAim();
    expect(input.mouseX).toBe(410);
  });
});

test('矢印は割り当てた一つの操作を優先し、建てる時の数字も実際に選べるものだけを表示する', () => {
  mouse((input, _canvas, win) => {
    const k = loadSettings().keys;
    win.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowLeft' }));
    expect(input.walking(k, 'left')).toBe(true);
    k.s2 = 'ArrowLeft';
    expect(input.walking(k, 'left')).toBe(false);
    k.s2 = 'KeyQ'; k.up = 'ArrowLeft';
    expect(input.walking(k, 'left')).toBe(false);
    expect(input.walking(k, 'up')).toBe(true);
    expect(Array.from({ length: 12 }, (_, i) => buildKey(k, i))).toEqual([...'1234567890', '', '']);
    k.s4 = 'Digit2'; k.map = 'Digit0';
    expect(buildKey(k, 1)).toBe('');
    expect(buildKey(k, 9)).toBe('');
  });
});
