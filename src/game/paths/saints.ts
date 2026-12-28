import { ALTAR_STEP, ALTAR_TOP } from '../../world/land/belongings';
import type { Game } from '../game';
import { openGate, type Mech } from '../mechanisms';
import { cache, dist, done, flag, forward, mark, resume, rouse, spot, undo } from './wayside';

const saints = [
  { key: 'helm', relic: '兜', act: '重い打ち下ろしが鈍る' },
  { key: 'lamp', relic: '灯', act: '降る蝋が減る' },
  { key: 'sword', relic: '剣', act: '刃の列に隙間が増える' },
];

const free = (g: Game, i: number) => flag(g, 'relic' + i) && !flag(g, 'placed' + i);
function holding(g: Game, n: number) {
  return free(g, n) ? n : saints.findIndex((_, i) => free(g, i));
}
function lay(g: Game, n: number, i: number) {
  const q = spot(g, 'altar' + n);
  q.look = spot(g, 'relic' + i).look;
  const relic = saints[i];
  if (i === n) {
    // 返した品に対応する棺は最初から開く。戦いの最中に砕かせて主を倒す手も、その分だけ失う。
    const p = g.zone.posts.find(k => k.tag === 'saint:' + relic.key);
    if (p) g.zone.fell(p);
  }
  g.zone.lights.push({ x: q.x, y: q.y - ALTAR_STEP, r: 138, z: ALTAR_TOP + 12, rgb: i === n ? [0.54, 0.78, 1] : [1, 0.4, 0.2], k: 0.88, flicker: 0.3, fire: false });
}

function labels(g: Game) {
  saints.forEach((saint, n) => {
    const s = spot(g, 'altar' + n), i = holding(g, n);
    s.label = i < 0 ? saint.relic + 'の台（遺品がない）' : i === n ? saint.relic + 'を元の台へ戻す' : saints[i].relic + 'を' + saint.relic + 'の台へ（墓荒らしを呼ぶ）';
  });
}
const crypt: Mech = {
  enter(g) {
    resume(g);
    for (let n = 0; n < saints.length; n++) {
      const i = flag(g, 'altar' + n);
      if (i > 0) lay(g, n, i - 1);
    }
    labels(g);
    if (flag(g, 'open')) openGate(g, true);
  },
  use(g, s) {
    const n = +s.id.slice(-1);
    if (s.kind === 'relic') {
      rouse(g, s.id);
      g.note(saints[n].relic + 'を拾った。元の台に納めれば、' + saints[n].act + '。', 'info');
      labels(g); return;
    }
    if (s.kind !== 'altar') return;
    const i = holding(g, n);
    if (i < 0) {
      undo(g, s.id);
      g.note('台のくぼみは、' + saints[n].relic + 'の形だ。', 'info'); return;
    }
    done(g, 'placed' + i, n + 1); done(g, s.id, i + 1);
    lay(g, n, i); labels(g);
    if (!flag(g, 'open')) openGate(g);
    if (i === n) {
      g.fx({ k: 'bury', x: s.x, y: s.y });
      g.note('宝物庫の棺が一つ開いた。' + saints[i].act + '。', 'place');
    } else {
      g.fx({ k: 'bind', x: s.x, y: s.y });
      rouse(g, 'thief' + n);
      g.note('石の中を何かが這う。聖者の名が混じった。', 'warn');
    }
  },
  won(g, id) {
    if (!id.startsWith('thief:')) return;
    cache(g, spot(g, 'altar' + id.slice(-1)), 'robber', ['conduit', 'fan', 'cleave', 'javelin', 'shards', 'bellrope']);
    g.note('隠してあった荷が、床石ごと浮いた。', 'place');
  },
  wait(g, id) {
    if (!id.startsWith('altar')) return false;
    const n = +id.slice(-1);
    return holding(g, n) < 0 || (!free(g, n) && !flag(g, 'placed' + n));
  },
};

// 道を開いた三人。鐘を撞けば、弔った所には夜をしのぐ灯、穢れを宿した所には追っ手が残る。
export const PROCESSION = [
  { boss: 'rider', sign: '橋の焼け板', call: '馬の蹄', focus: ['pyre', 'brand', 'trail', 'stubble', 'furnace'] },
  { boss: 'lampkeeper', sign: '礼拝堂の燭台', call: '油を注ぐ音', focus: ['stray', 'gravewax', 'belfry', 'nightwatch', 'rearguard'] },
  { boss: 'manor', sign: '館の肉切り包丁', call: '爪の音', focus: ['butcher', 'duel', 'pursuit', 'bounty', 'tally'] },
] as const;
export function vigilSeat(g: Game, i: number) {
  const fixed = g.zone.marks.get('seat' + i);
  if (fixed) return fixed;
  const p = mark(g, 'apse'), q = forward(p, 0.32 + i * Math.PI * 2 / 3, 172);
  return g.zone.near(q.x, q.y, 9, 88);
}

function chime(g: Game) {
  const s = spot(g, 'vespers');
  const count = PROCESSION.filter(o => g.flags['bound:' + o.boss]).length;
  s.label = count ? `弔鐘を撞く（追っ手が${count}組）` : '弔鐘を撞く';
}
const cathedral: Mech = {
  enter(g) {
    resume(g);
    chime(g);
    for (let i = 0; i < PROCESSION.length; i++) g.zone.marks.set('seat' + i, vigilSeat(g, i));
    if (g.flags['slain:bishop']) openGate(g, true);
  },
  use(g, s) {
    if (s.id !== 'vespers') return;
    g.fx({ k: 'bell', x: s.x, y: s.y, r: 356, text: 'belllow' });
    const sounds: string[] = [];
    for (const [i, q] of PROCESSION.entries()) {
      if (g.flags['buried:' + q.boss]) done(g, 'seat' + i);
      else if (g.flags['bound:' + q.boss]) {
        sounds.push(q.call); rouse(g, 'march' + i);
      }
    }
    if (sounds.length) g.note(sounds.join('、') + '。鐘の下まで来ている。', 'warn');
    else if (PROCESSION.some((_, i) => flag(g, 'seat' + i))) g.note('奥の堂で、弔った者の席に火がともった。', 'place');
    else g.note('誰も答えない。', 'info');
  },
  won(g, id) {
    if (!id.startsWith('march:')) return;
    const i = +id.slice(-1), p = PROCESSION[i];
    if (!p || flag(g, 'gift:' + id)) return;
    cache(g, spot(g, 'vespers'), id, p.focus);
    g.note(p.call + 'がやんだ。弔鐘の下に荷がある。', 'place');
  },
  tick(g) {
    const f = g.boss;
    if (f?.boss !== 'firstkeeper' || !flag(g, 'vespers') || g.hero.dead > 0 || g.tick % 5 !== 0) return;
    const m = g.mechState;
    for (const [i, q] of PROCESSION.entries()) {
      if (!flag(g, 'seat' + i) || flag(g, 'spent' + i)) continue;
      if (!m.seen) { m.seen = 1; g.note('灯に触れると一度だけ身を守れる。', 'info'); }
      const p = vigilSeat(g, i);
      if (dist(g.hero, p) > 39 || g.hero.ward > 0) continue;
      done(g, 'spent' + i);
      g.ward(g.stats.hp * 0.25, 9);
      g.fx({ k: 'vow', ...p, r: 50 });
      g.note(q.sign + 'に、最後の火が移った。', 'place');
    }
  },
  boss(g, f) {
    if (f.boss === 'bishop') openGate(g);
    if (f.boss === 'firstkeeper') g.note('もう交替の鐘は鳴らない。門へ戻る。', 'place');
  },
};
export const SAINTS: Record<string, Mech> = { crypt, cathedral };
