// 写真モード（設計書 §57）：入り方・戻り方と、対話や時の流れが始まった時に戻ること。
import { describe, expect, test } from 'vitest';
import { PhotoMode, type PhotoContext } from '../../src/ui/photo';

const playing: PhotoContext = { started: true, uiIdle: true, busy: false };

describe('写真モード', () => {
  test('P で入り、P でも Esc でも戻る', () => {
    const p = new PhotoMode();
    expect(p.key('KeyP', playing)).toBe(true);
    expect(p.on).toBe(true);
    expect(p.key('KeyP', playing)).toBe(true);
    expect(p.on).toBe(false);
    p.key('KeyP', playing);
    expect(p.key('Escape', playing)).toBe(true);
    expect(p.on).toBe(false);
  });

  test('入っている間も、歩く・調べるなどのキーはゲームに渡す（時間を止めない）', () => {
    const p = new PhotoMode();
    p.key('KeyP', playing);
    for (const code of ['KeyW', 'KeyF', 'Space', 'KeyQ', 'Tab']) expect(p.key(code, playing)).toBe(false);
    expect(p.on).toBe(true);
  });

  test('入っていない時の Esc は受けない（一時停止のメニューを開く）', () => {
    expect(new PhotoMode().key('Escape', playing)).toBe(false);
  });

  test('遊び始める前・メニューや対話が開いている間・早送りや一生の終わりの間は入れない', () => {
    for (const c of [{ ...playing, started: false }, { ...playing, uiIdle: false }, { ...playing, busy: true }]) {
      const p = new PhotoMode();
      expect(p.key('KeyP', c)).toBe(false);
      expect(p.enter(c)).toBe(false);
      expect(p.on).toBe(false);
    }
  });

  test('メニューの行から入れる', () => {
    const p = new PhotoMode();
    expect(p.enter(playing)).toBe(true);
    expect(p.on).toBe(true);
  });

  test('入っている間に対話が開いた・時が流れ始めたら戻る（見えない画面で遊びが止まらないように）', () => {
    for (const c of [{ ...playing, uiIdle: false }, { ...playing, busy: true }]) {
      const p = new PhotoMode();
      p.key('KeyP', playing);
      p.update(playing);
      expect(p.on).toBe(true);
      p.update(c);
      expect(p.on).toBe(false);
    }
  });
});
