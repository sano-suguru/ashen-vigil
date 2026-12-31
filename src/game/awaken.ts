// 初めの一息。普段の技と同じ時計・構え・よろめきを使う。間の仕掛けを壊す前に、それが誰とつながっているか見せる。
import { recognize } from './orders';
import type { Game } from './game';
import type { Foe } from './types';
import { face, pose, type Script } from './foes';
import { EX_GALLOWS } from '../world/execution';
import { FIELDHOLD as F } from '../world/land/fieldhold';
import { MARSHHOLD as M } from '../world/land/marshhold';
import { HIGHHOLD as H } from '../world/land/highhold';
import { CITYHOLD as C } from '../world/land/cityhold';

type At = { x: number; y: number };
export type Signal = 'iron' | 'shackle' | 'rope' | 'powder' | 'hoof' | 'stone' | 'water' | 'panel' | 'lamp' | 'glass' | 'chime' | 'chisel' | 'paper' | 'breath' | 'bone' | 'vermin' | 'pulse' | 'ember' | 'gravel' | 'snarl' | 'coin' | 'cradle';
const distance = (p: At, q: At) => Math.hypot(p.x - q.x, p.y - q.y);
export function stir(g: Game, text: Signal, p: At, z: number, to?: At, height = 0, art?: string) {
  g.fx({
    k: 'stir', text, x: p.x, y: p.y, z, ...(art ? { art } : {}),
    ...(to ? { a: Math.atan2(to.y - p.y, to.x - p.x), r: distance(p, to), n: height } : {}),
  });
}

export function awaken(g: Game, f: Foe) {
  recognize(g,f);
  if (!f.boss || f.horde || f.cds.arrived !== undefined || !f.pack || f.hp < f.max * 0.68) return;
  f.cds.arrived = 4;
  f.tgt = g.hero;
  f.state = 'act'; f.script = greeting(g, f); f.wait = 0;
}

function* greeting(g: Game, f: Foe): Script {
  const h = g.hero;
  const near = (kind: string, ...vs: number[]) => g.zone.posts
    .filter(p => p.kind === kind && vs.includes(p.variant) && distance(p, f) < 410)
    .sort((a, b) => distance(a, h) - distance(b, h));
  const field = (...vs: number[]) => near('fieldhold', ...vs);
  const marsh = (...vs: number[]) => near('marshhold', ...vs);
  const high = (...vs: number[]) => near('highhold', ...vs);
  const city = (...vs: number[]) => near('cityhold', ...vs);
  const turn = (p?: At) => { if (p) f.heading = Math.atan2(p.y - f.y, p.x - f.x); };
  const cue = (s: Signal, at: At, z: number, to?: At, height?: number) => stir(g, s, at, z, to, height);
  const reply = (at: At | undefined, s: Signal, z: number) => { if (at) cue(s, at, z); };
  face(g, f);
  switch (f.boss) {
    case 'headsman': {
      const gallows = near('execution', EX_GALLOWS)[0];
      turn(gallows);
      pose(f, 'chain', 1.2, 0.39);
      yield 0.38;
      cue('shackle', f, 21, gallows, 35);
      yield 0.21;
      reply(gallows, 'panel', 31);
      yield 0.36;
      break;
    }
    case 'warden': {
      // 閂を落とし、盾の縁を二度叩く。格子の前に立たせる。
      pose(f, 'guard', 1);
      reply(field(F.GRILLE, F.GATEPOST)[0], 'shackle', 29);
      yield 0.38;
      cue('iron', f, 23);
      yield 0.21;
      cue('iron', f, 15);
      yield 0.29;
      break;
    }
    case 'swordheap':
      pose(f, 'rise', 1.27, 0.85);
      for (const p of field(F.BLADEWALL).slice(0, 3)) { cue('iron', p, 19, f, 34); yield 0.24; }
      cue('bone', f, 27);
      yield 0.42;
      break;
    case 'rider': {
      const barrel = field(F.KEGS)[0];
      pose(f, 'rear', 1.09, 0.68);
      cue('snarl', f, 40);
      yield 0.68;
      // 踏み下ろした前脚の間。馬の腹から土を上げない。
      cue('hoof', { x: f.x + 26 * Math.cos(f.heading), y: f.y + 26 * Math.sin(f.heading) }, 1);
      yield 0.13;
      reply(barrel, 'powder', 19);
      yield 0.28;
      break;
    }
    case 'toller':
      pose(f, 'horn', 1.4, 0.42);
      yield 0.42;
      cue('chime', f, 46);
      for (const p of marsh(M.pier).slice(0, 3)) { yield 0.16; cue('stone', p, 37); }
      yield 0.26;
      break;
    case 'plague':
      pose(f, 'grab', 1.1, 0.65);
      cue('water', f, 0);
      for (const p of marsh(M.raft).slice(0, 3)) { yield 0.24; cue('panel', p, 2); }
      yield 0.28;
      break;
    case 'root': {
      const prop = marsh(M.prop)[0];
      turn(prop);
      pose(f, 'slam', 1.27, 0.74);
      cue('panel', f, 46, prop, 24);
      yield 0.68;
      reply(prop, 'rope', 26);
      yield 0.28;
      reply(marsh(M.cairn)[0], 'gravel', 2);
      yield 0.21;
      break;
    }
    case 'lampkeeper':
      pose(f, 'heave', 1.19, 0.66);
      for (const p of marsh(M.stand).slice(0, 4)) { cue('lamp', p, 29, f, 32); yield 0.15; }
      cue('breath', f, 28);
      yield 0.38;
      break;
    case 'quarry':
      pose(f, 'rise', 1.4, 0.66);
      cue('gravel', f, 5);
      yield 0.44;
      for (const p of high(H.DERRICK).slice(0, 2)) { cue('stone', p, 49); yield 0.22; }
      cue('breath', f, 10);
      yield 0.34;
      break;
    case 'bones':
      pose(f, 'heave', 1.31, 0.9);
      for (const p of high(H.BUNDLE).slice(0, 3).reverse()) { cue('bone', p, 20, f, 52); yield 0.19; }
      yield 0.28;
      cue('stone', f, 3);
      yield 0.33;
      break;
    case 'stargazer':
      pose(f, 'horn', 1.4, 0.4);
      yield 0.38;
      for (const p of high(H.LENS).slice(0, 3)) { cue('glass', f, 38, p, 28); yield 0.2; }
      yield 0.29;
      break;
    case 'manor': {
      const wick = high(H.CANDLES)[0];
      pose(f, 'crouch', 0.63, 0.29);
      cue('snarl', f, 17);
      yield 0.52;
      turn(wick); pose(f, 'chain', 0.78, 0.32);
      yield 0.31;
      cue('shackle', f, 20, wick, 29);
      yield 0.17;
      reply(wick, 'ember', 30);
      yield 0.23;
      break;
    }
    case 'reliquary':
      // 奉納済みの人の分は鳴らない。
      pose(f, 'rise', 1.4, 0.73);
      for (const p of city(C.helm, C.lamp, C.sword)) {
        cue(p.variant === C.lamp ? 'lamp' : p.variant === C.helm ? 'iron' : 'chisel', p, 20, f, 41);
        yield 0.28;
      }
      cue('bone', f, 39);
      yield 0.46;
      break;
    case 'bishop':
      pose(f, 'rise', 1.32, 0.5);
      cue('breath', f, 39);
      yield 0.48;
      for (const p of city(C.pier).slice(0, 3)) { cue('lamp', f, 42, p, 35); yield 0.19; }
      yield 0.23;
      break;
    case 'ropewife': {
      const spindle = field(F.WINDER)[0];
      turn(spindle);
      pose(f, 'grab', 1.21, 0.74);
      cue('rope', f, 20, spindle, 16);
      yield 0.67;
      reply(spindle, 'panel', 17);
      yield 0.34;
      break;
    }
    case 'swordchild':
      pose(f, 'rise', 0.52);
      reply(field(F.SWORDRACK)[0], 'iron', 14);
      yield 0.42;
      pose(f, 'attack', 0.73, 0.2);
      yield 0.19;
      cue('iron', f, 12, field(F.EARTHPIER)[0], 14);
      yield 0.32;
      break;
    case 'pierman':
      pose(f, 'heave', 1.38, 0.6);
      for (const p of field(F.SHORING).slice(0, 2)) { cue('panel', p, 21); yield 0.33; }
      cue('stone', f, 46);
      yield 0.28;
      reply(field(F.ASHLARS)[0], 'water', 0);
      yield 0.28;
      break;
    case 'wickman':
      pose(f, 'heave', 1.22, 0.6);
      cue('ember', f, 29);
      yield 0.36;
      for (const p of marsh(M.rushlight).slice(0, 3)) { cue('lamp', p, 23); yield 0.2; }
      reply(marsh(M.vat)[0], 'water', 9);
      yield 0.26;
      break;
    case 'heartward':
      // 休符を埋めるのは部屋に残った太鼓。
      pose(f, 'grab', 1.5, 0.82);
      cue('pulse', f, 28);
      yield 0.31;
      cue('pulse', f, 28);
      yield 0.44;
      reply(high(H.DRUM)[0], 'pulse', 20);
      yield 0.5;
      break;
    case 'turnkey': {
      const post = field(F.CHAINPOST)[0];
      cue('coin', f, 26);
      pose(f, 'chain', 1.12, 0.53);
      yield 0.51;
      cue('shackle', f, 23, post, 13);
      yield 0.19;
      reply(field(F.CAGE)[0], 'iron', 16);
      yield 0.36;
      break;
    }
    case 'undersong': {
      pose(f, 'horn', 1.37, 0.49);
      cue('water', f, 2);
      yield 0.38;
      cue('breath', f, 31);
      // 一枚ずつ、風下の譜面まで。
      const posts = marsh(M.lectern).sort((a, b) => a.x - b.x).slice(0, 4);
      for (const p of posts) { yield 0.18; cue('paper', p, 18); }
      yield 0.24;
      break;
    }
    case 'ferryman':
      pose(f, 'heave', 1.32, 0.72);
      cue('coin', f, 23);
      yield 0.48;
      cue('water', f, 0);
      yield 0.24;
      cue('rope', f, 8, marsh(M.mooring)[0], 12);
      yield 0.4;
      break;
    case 'broodmother':
      pose(f, 'rear', 1.3, 0.6);
      cue('breath', f, 10);
      yield 0.54;
      for (const p of marsh(M.clutch).slice(0, 3)) { cue('vermin', p, 8); yield 0.15; }
      yield 0.27;
      break;
    case 'foreman': {
      // つるはしの三打目だけ遅い。坑木から砂がこぼれる。
      const beam = high(H.PROP)[0]; turn(beam);
      for (const d of [0.19, 0.19, 0.55]) {
        pose(f, 'chop', d + 0.2, d);
        yield d;
        cue('chisel', f, 3);
        yield 0.15;
      }
      reply(beam, 'gravel', 37);
      yield 0.18;
      break;
    }
    case 'fallenstar': {
      pose(f, 'rise', 1.24, 0.7);
      const shards = high(H.SHARD).sort((a, b) => Math.atan2(a.y - f.y, a.x - f.x) - Math.atan2(b.y - f.y, b.x - f.x));
      for (const p of shards.slice(0, 6)) { cue('glass', p, 16); yield 0.125; }
      cue('ember', f, 33);
      yield 0.36;
      break;
    }
    case 'nurse': {
      const bed = high(H.BED)[0]; turn(bed);
      pose(f, 'guard', 1.36, 0.64);
      reply(bed, 'cradle', 6);
      yield 0.64;
      cue('breath', f, 17);
      yield 0.36;
      reply(high(H.SCREEN)[0], 'ember', 21);
      yield 0.24;
      break;
    }
    case 'nameless': {
      const names = city(C.names).find(p => !p.erased);
      turn(names);
      pose(f, 'kneel', 0.87);
      reply(names, 'chisel', 18);
      yield 0.42;
      reply(names, 'chisel', 15);
      yield 0.36;
      pose(f, 'heave', 0.61, 0.26);
      cue('paper', f, 3);
      yield 0.46;
      break;
    }
    case 'firstkeeper':
      pose(f, 'kneel', 0.73);
      reply(city(C.tally)[0], 'stone', 23);
      yield 0.54;
      pose(f, 'heave', 0.63, 0.39);
      yield 0.34;
      cue('iron', f, 14);
      yield 0.21;
      pose(f, 'guard', 0.37);
      yield 0.29;
      break;
  }
  face(g, f);
}

// 死体のまわりで最後に動くもの。倒れた体と、手に入った品を同じ閃光で覆わない。
export const QUIET: Record<string, readonly [Signal, string]> = {
  headsman: ['shackle', '砂に鎖の跡が残った。'],
  warden: ['iron', '盾が、内側を向いて倒れた。'],
  swordheap: ['iron', '剣が一本ずつ土に沈む。'],
  rider: ['hoof', '焼けた蹄鉄が転がる。'],
  toller: ['chime', '最後の一打は、ひどく鈍かった。'],
  plague: ['water', '水面に、部屋の鍵が浮いた。'],
  root: ['panel', '枝から古い靴が一足落ちた。'],
  lampkeeper: ['ember', '芯の先から煙が上る。'],
  quarry: ['gravel', '底へ落ちる砂の音が続く。'],
  bones: ['bone', '名札の紐が、端からほどけた。'],
  stargazer: ['glass', '鏡に曇り空が戻った。'],
  manor: ['shackle', '千切れた鎖の先に犬の歯がある。'],
  reliquary: ['bone', '三つの顎が床に並んだ。'],
  bishop: ['paper', '床に落ちた書の余白まで、名がある。'],
  firstkeeper: ['iron', '閂が手を離れた。'],
  ropewife: ['rope', '縄の端が、やっと床に着いた。'],
  swordchild: ['iron', '小さな鞘が一本、空いている。'],
  pierman: ['water', '頭上で車輪がひとつ軋んだ。'],
  wickman: ['powder', '油に黒い芯が漂う。'],
  heartward: ['pulse', '次の一打はなかった。'],
  turnkey: ['coin', '歯の間から鍵がこぼれた。'],
  undersong: ['water', '泡が三筋、水面で消えた。'],
  ferryman: ['coin', '銅貨が一枚、岸まで届いた。'],
  broodmother: ['vermin', '小さな脚が土を掻いている。'],
  foreman: ['chisel', '三打目だけが響いた。'],
  fallenstar: ['glass', '光が石の割れ目に引いた。'],
  nurse: ['cradle', '寝台の軋みが一度、止まった。'],
  nameless: ['paper', '削り粉の下にも、別の名がある。'],
};
