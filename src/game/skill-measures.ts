// 身を守る、癒す、死者を連れ歩く。攻撃の威力が変わっても、回復量まで同じ割合では増えない。
// 発動と帳面の双方から使う。どの時点の装備を参照するかは呼び出す側で決める。
import type { Params } from './skills';
import type { Stats } from './types';

export const spiritPerSecond = (level: number, st: Stats) => (7 + level * 0.05) * (1 + st.spiritRegen / 100);
export const spiritPerHit = (st: Stats) => 4 + st.spiritHit;
export const healing = (st: Stats, n: number) => n * (1 + st.heal / 100);

export const PARRY_SPIRIT = 22;
export const parryTime = (P: Params) => 0.45 * P.dur;
export const wardSize = (st: Stats, P: Params) => st.hp * 0.3 * P.dmg;
export const wardTime = (P: Params) => 8 * P.dur;

export const WARCRY_POWER = 1.25, WARCRY_HURT = 0.8;
export const cryTime = (P: Params) => 8 * P.dur;
export const tremorTime = (P: Params) => 7 * P.dur;
export const tremorSteps = (P: Params) => Math.round(12 * P.dur);

export const SMOKE_INTERVAL = 0.5;
export const smokeHeal = (st: Stats) => st.hp * 0.03;
export const smokeTime = (P: Params) => 6 * P.dur;
export const novaHeal = (st: Stats) => st.hp * 0.022;

export const shadeTime = (P: Params) => 14 * P.dur;
export const shadeLife = (st: Stats) => st.hp * 0.9;
export const wingLife = (st: Stats) => st.hp * 0.34;
export const thrallTime = (P: Params) => 24 * P.dur;
export const thrallLife = (st: Stats, P: Params) => st.hp * 0.5 * P.dmg * (1 + st.ally / 100);
export const thrallLimit = (P: Params) => P.f.has('crown') ? 9 : 5;
export const thrallCount = (P: Params) => P.f.has('crown') ? 4 : 2;
export const shroudDrain = (P: Params) => P.f.has('painless') ? 0 : 0.02;
