import { CAPTURE_EVENTS } from '../game/capture-event';

export interface Expect {
  heroVisible?: boolean;
  clearSubject?: string;
  minSubjectMargin?: number;
  eventInFrame?: boolean;
  alive?: boolean;
  minEnemies?: number;
  maxEnemyOverlap?: number;
  events?: string[];
  deathAt?: number;
  maxOffset?: number;
  minHeight?: number;
  allowStatic?: boolean;
  unobstructed?: boolean | 'upper';
}

/** 投影位置・生存・敵の数は各出力フレームで、イベントは撮影区間全体で検証する。 */
export function validateExpect(value: unknown): asserts value is Expect {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('expect はオブジェクトで指定してください');
  for (const [key, v] of Object.entries(value)) {
    switch (key) {
      case 'heroVisible': case 'eventInFrame': case 'alive': case 'allowStatic':
        if (typeof v !== 'boolean') throw new Error(`expect.${key} は true または false で指定してください`);
        break;
      case 'clearSubject':
        if (typeof v !== 'string' || !/^(?:enemy|resident|npc):\d+$/.test(v)) {
          throw new Error('expect.clearSubject は enemy:番号、resident:番号、npc:番号のいずれかです。inspect で ID を確認してください');
        }
        break;
      case 'minSubjectMargin':
        if (!Object.hasOwn(value, 'clearSubject') || typeof v !== 'number' || !(v >= 0 && v < 0.5)) {
          throw new Error('expect.minSubjectMargin は clearSubject と一緒に 0 以上 0.5 未満の割合で指定してください');
        }
        break;
      case 'unobstructed':
        if (typeof v !== 'boolean' && v !== 'upper') throw new Error('expect.unobstructed は true、false または "upper" で指定してください');
        break;
      case 'minEnemies': case 'maxEnemyOverlap': case 'deathAt': case 'minHeight': case 'maxOffset':
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || ((key === 'minEnemies' || key === 'maxEnemyOverlap') && !Number.isInteger(v))
            || ((key === 'maxOffset' || key === 'minHeight') && v > 1)) {
          throw new Error(`expect.${key} の範囲を確認してください（人数は 0 以上の整数、時刻は秒、位置と高さは 0〜1）`);
        }
        break;
      case 'events':
        if (!Array.isArray(v) || !v.every(e => CAPTURE_EVENTS.includes(e))) throw new Error(`expect.events には次の名前を配列で指定してください。 ${CAPTURE_EVENTS.join(', ')}`);
        break;
      default: throw new Error(`expect.${key} は使えません。capture help で条件を確認してください`);
    }
  }
}
