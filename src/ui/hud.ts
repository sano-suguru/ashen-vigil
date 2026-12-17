// 体力バーの残像、通知、イベントログのフェードを同じ速度で進める。時間は秒。
import type { Game } from '../game/game';
import type { LogEntry } from '../game/types';

export const LOG_LINES = 4;
export const LOG_SECONDS = 14;
export const TOAST_SECONDS = 3.5;

export function damageBar(hp: number, previous: number, dt: number): number {
  return Math.max(hp, previous - dt * 0.4);
}

export interface HudFrame {
  ghostHp: number;
  lines: LogEntry[];
  logAge: number;
  toast: string;
  toastT: number;
}

/** 描画を省略しても通知を受け取り、途中から描画するのに必要な分だけ保持する。 */
export function advanceHud(g: Game, dt: number, hud?: HudFrame): HudFrame {
  const hp = Math.max(0, g.body.hp / g.body.maxHp);
  hud ??= { ghostHp: hp, lines: [], logAge: 0, toast: '', toastT: 0 };
  hud.ghostHp = damageBar(hp, hud.ghostHp, dt);
  if (g.newLog.length) {
    hud.lines = hud.lines.concat(g.newLog).slice(-LOG_LINES);
    hud.logAge = 0;
  } else hud.logAge += dt;
  for (const text of g.toasts) {
    if (!text) continue;
    hud.toast = text;
    hud.toastT = TOAST_SECONDS;
  }
  hud.toastT = Math.max(0, hud.toastT - dt);
  return hud;
}
