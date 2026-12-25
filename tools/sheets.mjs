// 並べた画像を作る。見分けられるか・使い回しが残っていないかを、同じ条件のコマを並べて見るため。
// npm run sheets -- <effects|virtues|swings|heroes|weapons|bosses|boss|tells|arena|props|icons> [出力先] [--dark] [--noglow] [--nolabel] [--only id,id]
import { mkdirSync } from 'node:fs';
import { Stage } from './lib/stage.mjs';

const args = process.argv.slice(2), flag = (n) => { const i = args.indexOf(`--${n}`); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const dark = flag('dark'), noglow = flag('noglow'), nolabel = flag('nolabel'), zoom = +(opt('zoom') ?? 0), only = opt('only')?.split(',') ?? null, [what = 'effects', out = 'tools/out/sheets'] = args;
const o = { dark, noglow, nolabel, only, zoom };
mkdirSync(out, { recursive: true });
const s = await Stage.open(), name = `${out}/${what}${only ? `-${only[0]}` : ''}${dark ? '-dark' : ''}${noglow ? '-noglow' : ''}${nolabel ? '-nolabel' : ''}`;
/** 首切り役人の丘を空けて、広い地面の真ん中に立つ。 */
const field = async (origin = 'knight') => {
  await s.start({ zone: 'gallows', origin });
  await s.run((o) => {
    const g = window.lychgate.game, b = g.zone.packs.find((q) => q.boss);
    g.zone.packs = []; g.time = o.dark ? 340 : 140; g.plan = null; window.HOME = { x: b.x + 60, y: b.y - 40 }; for (const p of g.zone.props) if (Math.hypot(p.x - HOME.x, p.y - HOME.y) < 700) { p.hidden = true; g.zone.block(p, 0); }
    window.at = () => { stage.clear(); g.hero.x = HOME.x; g.hero.y = HOME.y; g.hero.vx = g.hero.vy = 0; g.time = o.dark ? 340 : 140; g.hero.heading = g.hero.aim = 0; stage.cam(HOME.x + 40, HOME.y, 2.4); };
    if (o.noglow) window.lychgate.renderer.fx.glow = false;
  }, o);
};
const RUNS = {
  /** すべての技を、当たる頃の四コマで。 */
  async effects() {
    await field();
    const ids = only ?? await s.run(async () => (await import('/src/game/skills.ts')).SKILL_IDS);
    for (let k = 0; k < ids.length; k += 11) {
      await s.run(async ([ids, o]) => {
        const g = window.lychgate.game, { SKILLS } = await import('/src/game/skills.ts'), { setSkill } = await import('/src/game/learn.ts'), { foeStrike, circle } = await import('/src/game/combat.ts'), { makeFoe } = await import('/src/game/foe-ai.ts'), { makeItem } = await import('/src/game/gear.ts');
        const FAM = { sword: 'sword', great: 'great', spear: 'spear', mace: 'mace', bow: 'bow', rite: 'rite' };
        for (const id of ids) {
          at(); const sk = SKILLS[id], base = FAM[sk.fam] ?? 'rite';
          g.gear.weapon = makeItem(g.rng, { level: 8, base, rank: 0, kind: 'weapon' }); g.level = 20; g.flags[`learn:${id}`] = 1; setSkill(g, 0, id); g.refresh(); g.hero.spirit = 1e6; g.stats.spirit = 1e6;
          const near = sk.tags.includes('shot') ? 62 : id === 'tremor' ? 78 : 46; // 当たる所がコマに収まる近さ
          for (const [dx, dy] of [[near, 0], [near + 26, -20], [near + 22, 24]]) { const f = makeFoe(g, id === 'riposte' ? 'skeleton' : 'zombie', g.hero.x + dx, g.hero.y + dy, 1); f.state = 'stagger'; f.stateT = 1e9; f.speed = 0; f.hp = f.max = 1e7; f.poise = f.poiseMax = 1e9; g.foes.push(f); }
          if (id === 'raise' || id === 'corpseburst') for (const [dx, dy] of [[60, 0], [90, -24]]) g.bodies.push({ id: 9e5 + dx, kind: 'skeleton', x: g.hero.x + dx, y: g.hero.y + dy, t: 1, rank: 0, used: false, heading: 0, dir: 0, scale: 1, tint: 0 });
          stage.settle(3);
          const it = { ax: g.hero.x + 70, ay: g.hero.y, skills: 1 }, w = Math.round(sk.wind * 60) + 1;
          const seq = id === 'keg' ? [w + 30, 74, 6, 12] : id === 'riposte' ? [w + 4, 4, 5, 6] : id === 'tremor' ? [w + 3, 29, 8, 20] : id === 'bones' || id === 'lance' || id === 'longshot' ? [w + 1, 4, 5, 7] : id === 'hurl' ? [w + 1, 3, 3, 4] : id === 'volley' || id === 'sending' ? [w + 3, 5, 5, 8] : id === 'hammers' || id === 'rain' ? [w + 12, 12, 10, 14] : id === 'knell' || id === 'shroud' || id === 'mire' || id === 'smoke' || id === 'orbit' ? [w + 6, 20, 30, 34] : ['oil', 'torch'].includes(id) ? [w + 6, 18, 8, 10] : [w + 2, 4, 6, 9];
          let first = true;
          for (const n of seq) { if (id === 'riposte' && n === 4) { const f = g.foes[0]; f.state = 'act'; f.pose = 'attack'; f.poseDur = 1; f.poseHit = 0.6; f.poseT = 0.6; f.x = g.hero.x + 34; foeStrike(g, f, circle(g.hero.x, g.hero.y, 30), 5, 'cut'); } // 打たせて、弾き返す所まで撮る
            stage.step(n, () => { const q = first ? it : { ax: it.ax, ay: it.ay, ...(id === 'tremor' ? { mx: 1, my: 0.1 } : {}) }; first = false; return q; }); for (let i = 0; i < 3; i++) stage.draw(0); stage.cells.push({ img: stage.crop(HOME.x + 46, HOME.y, 316, 236, 10), label: o.nolabel ? '' : sk.name }); }
        }
      }, [ids.slice(k, k + 11), o]);
      await s.sheet(`${name}-${k / 11 + 1}.png`, 4);
    }
  },
  /** 装備の特別な効果。攻撃・技・回避・薬・被弾・撃破をひととおり起こし、その効果が初めて出た所から三コマ。 */
  async virtues() {
    await field();
    await s.run(async ([ids, o]) => {
      const g = window.lychgate.game, { VIRTUES, VIRTUE_IDS } = await import('/src/game/virtues.ts'), { makeItem, SLOTS } = await import('/src/game/gear.ts'), { makeFoe } = await import('/src/game/foe-ai.ts'), { setSkill } = await import('/src/game/learn.ts'), { hurtHero } = await import('/src/game/combat.ts');
      let seen = 0; for (const n of ['fx', 'shoot', 'patch', 'ward']) { const f = g[n].bind(g); g[n] = (...a) => { if (!seen && new Error().stack.includes('virtues.ts')) seen = 1; return f(...a); }; }
      const put = (dx, dy, hp) => { const f = makeFoe(g, 'zombie', g.hero.x + dx, g.hero.y + dy, 1); f.speed = 0; f.hp = f.max = hp; f.poise = f.poiseMax = hp > 1 ? 1e9 : 1; f.state = hp > 1 ? 'stagger' : 'chase'; f.stateT = 1e9; g.foes.push(f); return f; };
      for (const id of ids ?? VIRTUE_IDS) {
        const v = VIRTUES[id], slot = SLOTS.find((q) => v.kinds.includes(q.kind)); at(); g.patches.length = 0; g.level = 20;
        for (const q of SLOTS) g.gear[q.slot] = null;
        g.gear.weapon = makeItem(g.rng, { level: 8, base: 'sword', rank: 0, kind: 'weapon' }); if (slot.kind !== 'weapon') g.gear[slot.slot] = makeItem(g.rng, { level: 8, rank: 0, kind: slot.kind }); g.gear[slot.slot].virtue = id;
        g.flags['learn:whirl'] = 1; setSkill(g, 0, 'whirl'); g.refresh(); g.stats.hp = 1e5; g.hero.hp = 6e4; g.hero.spirit = g.stats.spirit; g.hero.flasks = 3;
        for (const [x, y] of [[44, 0], [70, -26], [66, 30], [-40, 36], [110, 6], [20, -52]]) put(x, y, 1e7); stage.settle(2); seen = 0;
        let left = 0;
        for (let i = 0; i < 620 && !seen; i++) {
          if (i % 40 === 20 && i < 420) { const f = put(40, 16 - (i % 3) * 14, 1); f.burn = 1; f.burnT = 9; f.rot = 1; f.rotT = 9; }
          if (['second', 'flame', 'hallow', 'blight'].includes(id) && i === (id === 'second' ? 72 : 30)) seen = 1; // 自分の合図を出さない効果は、通常攻撃の間を見る
          if (id === 'miniature' && i === 126) seen = 1;
          if (i >= 420 && i % 20 === 0) hurtHero(g, ['furnace', 'window'].includes(id) ? 1e5 * 0.6 : 40, 'blunt', g.hero.x + 30, g.hero.y - 4, { foe: g.foes[0] });
          if (id === 'pawned' && i === 118) g.hero.spirit = 0;
          if (id === 'gatewall' && i === 418) { const f = g.foes[0]; f.x = g.hero.x + 40; f.y = g.hero.y; } // 押し返せるのは前からの一打だけ
          stage.step(1, { attack: i < 100 || (i > 190 && i < 420), skills: i === 120 || i === 470 ? 1 : 0, dodge: i === 160 || i === 455, flask: i === 185, ax: g.hero.x + 80, ay: g.hero.y, mx: i > 156 && i < 175 ? 1 : 0, my: 0 });
        }
        const prey = id === 'bounty' ? g.foes.find((f) => f.id === g.works.bounty) : null; if (prey) { prey.x = g.hero.x + 44; prey.y = g.hero.y; }
        for (const [k, n] of (id === 'duel' ? [8, 3, 7] : id === 'bounty' ? [12, 30, 7] : id === 'belfry' || id === 'tally' ? [4, 9, 14] : [2, 5, 9]).entries()) {
          if (id === 'duel' && k === 1) { g.hero.x = HOME.x; g.hero.y = HOME.y; g.foes.length = 0; put(34, 0, 1e7); for (let j = 0; j < 60 && !window.lychgate.renderer.fx.plays.some((q) => q.id === 'riposteLine'); j++) stage.step(1, { ax: g.hero.x + 80, ay: g.hero.y, attack: j % 2 === 0 }); }
          if (prey && k === 1) { prey.hp = 1; }
          stage.step(n, { ax: g.hero.x + 80, ay: g.hero.y, attack: (id === 'duel' || id === 'bounty') && k === 1 }); stage.draw(0); stage.settle(2); stage.cells.push({ img: stage.crop(g.hero.x + 24, g.hero.y, 300, 280, 34), label: o.nolabel ? '' : `${seen ? '' : '×'}${v.owner} ${id}` }); }
      }
    }, [only, o]);
    await s.sheet(`${name}.png`, 6);
  },
  /** 系統ごとの通常攻撃の三段。 */
  async swings() {
    await field(only?.[0]);
    await s.run(async (o) => {
      const g = window.lychgate.game, { makeItem } = await import('/src/game/gear.ts'), { makeFoe } = await import('/src/game/foe-ai.ts');
      for (const base of ['sword', 'great', 'spear', 'mace', 'bow', 'rite']) {
        at(); g.gear.weapon = makeItem(g.rng, { level: 26, base, rank: 0, kind: 'weapon' }); g.refresh();
        const f = makeFoe(g, 'zombie', g.hero.x + 42, g.hero.y, 1); f.state = 'stagger'; f.stateT = 1e9; f.speed = 0; f.hp = f.max = 1e7; f.poise = f.poiseMax = 1e9; g.foes.push(f); stage.settle(2);
        let last = null;
        for (let i = 0, n = 0; i < 160 && n < 6; i++) { f.x = g.hero.x + 42; f.y = g.hero.y; stage.step(1, { attack: true, ax: g.hero.x + 80, ay: g.hero.y }); const a = g.hero.act; if (a?.fired && a !== last) { last = a; for (const k of [2, 4]) { stage.step(k, { attack: true, ax: g.hero.x + 80, ay: g.hero.y }); stage.settle(3); stage.cells.push({ img: stage.crop(g.hero.x + 24, g.hero.y, 230, 200, 22), label: o.nolabel ? '' : base }); n++; } } }
      }
    }, o);
    await s.sheet(`${name}.png`, 6);
  },
  /** 武器の形：系統 × 4 等級と、固有の 14 本。 */
  async weapons() {
    await field();
    await s.run(async (o) => {
      const { Model } = await import('/src/art/stack/kit.ts'), { ARMS, ARM_MATS, arm, shield, stringOf } = await import('/src/art/stack/arms.ts'), { shadeFigure, paintFigure } = await import('/src/art/stack/kit.ts');
      for (const id of Object.keys(ARMS)) {
        const A = ARMS[id], m = new Model(1.15, ARM_MATS, 34, 60), at = [-8, 0, 12 + A.back * 0.7]; arm(m, id, 7, at, [0.62, 0, 0.78], [0.78, 0, -0.62]);
        if (id.startsWith('sword')) shield(m, +id[5], 8, [12, 2, 12], [0, 1, 0], 9); if (/^(bow|murder|starfall)/.test(id)) { const [p, q] = stringOf(id, at, [0.62, 0, 0.78], [0.78, 0, -0.62]); m.cap(8, p, q, 0.85, 15, true); }
        const b = shadeFigure(m, 0), im = new ImageData(b.width, b.height), c = document.createElement('canvas'); c.width = 210; c.height = 230; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#4a4438'; x.fillRect(0, 0, 210, 230); paintFigure(b, im, m.mats);
        const d = document.createElement('canvas'); d.width = b.width; d.height = b.height; d.getContext('2d').putImageData(im, 0, 0); x.drawImage(d, 100 - b.ax * 3.5, 225 - b.ay * 3.5, d.width * 3.5, d.height * 3.5); stage.cells.push({ img: c, label: o.nolabel ? '' : id });
      }
    }, o);
    await s.sheet(`${name}.png`, 8);
  },
  /** 出自 × 武器の系統。立ち姿と打つ瞬間。 */
  async heroes() {
    const list = [];
    for (const origin of ['knight', 'watch', 'cleanser', 'sexton', 'herbalist', 'hunter']) {
      await field(origin);
      list.push(...await s.run(async ([origin, o]) => {
        const g = window.lychgate.game, { makeItem } = await import('/src/game/gear.ts'), { ORIGINS } = await import('/src/game/origins.ts');
        const out = [];
        for (const base of ['sword', 'great', 'spear', 'mace', 'bow', 'rite']) {
          at(); g.gear.weapon = makeItem(g.rng, { level: 8, base, rank: 0, kind: 'weapon' }); g.refresh(); g.hero.heading = 0.9; g.hero.aim = 0.9; stage.cam(HOME.x, HOME.y, 3.6); stage.settle(4);
          out.push([stage.crop(HOME.x, HOME.y, 150, 190, 26).toDataURL(), o.nolabel ? '' : `${ORIGINS[origin].name}・${base}`]);
          for (let i = 0; i < 40 && !(g.hero.act?.fired); i++) stage.step(1, { attack: true, ax: g.hero.x + 60, ay: g.hero.y + 70 });
          stage.step(2, { ax: g.hero.x + 60, ay: g.hero.y + 70 }); stage.settle(4);
          out.push([stage.crop(g.hero.x, g.hero.y, 150, 190, 26).toDataURL(), '']);
        }
        return out;
      }, [origin, o]));
    }
    await s.run(async (list) => { for (const [u, label] of list) { const i = new Image(); i.src = u; await i.decode(); stage.cells.push({ img: i, label }); } }, list);
    await s.sheet(`${name}.png`, 12);
  },
  /** 主の姿：歩き・構え・打つ瞬間。 */
  async bosses() {
    await field();
    await s.run(async (o) => {
      const g = window.lychgate.game, { BOSSES } = await import('/src/game/deep-bosses.ts'), { makeFoe } = await import('/src/game/foe-ai.ts');
      for (const id of o.only ?? Object.keys(BOSSES)) {
        at(); g.hero.x += 400; const f = makeFoe(g, id, HOME.x, HOME.y, 1, { rank: 3, boss: id, traits: [] }); f.heading = 0.9; f.boss = id; g.foes.push(f); stage.cam(HOME.x, HOME.y, 2.6);
        const poses = o.only ? [['walk', 0], ['attack', 0.2], ['attack', 0.7], ['attack', 0.95], ['stagger', 0.3]] : [['walk', 0], ['attack', 0.66]];
        for (const [p, k] of poses) { f.state = p === 'walk' ? 'chase' : p === 'stagger' ? 'stagger' : 'act'; f.pose = p; f.poseDur = 1; f.poseHit = 0.6; f.poseT = k; f.moving = false; for (let i = 0; i < 4; i++) stage.draw(0); stage.cells.push({ img: stage.crop(HOME.x, HOME.y, 250, 290, 40), label: o.nolabel ? '' : BOSSES[id].title }); }
      }
    }, o);
    await s.sheet(`${name}.png`, only ? 5 : 8);
  },
  /** 主を一体ずつ、姿のすべてのコマで（--only id,id）。上の段が正面寄り、下の段が後ろ寄り。 */
  async boss() {
    await field();
    for (const id of only ?? await s.run(async () => Object.keys((await import('/src/art/stack/boss/index.ts')).BOSS_ART))) {
      await s.run(async (o) => {
        const { BOSS_ART } = await import('/src/art/stack/boss/index.ts'), { bossFigure } = await import('/src/art/figures.ts'), { figures } = await import('/src/render/atlas.ts'); void figures; void bossFigure;
        const g = window.lychgate.game, { makeFoe } = await import('/src/game/foe-ai.ts'), { BOSSES } = await import('/src/game/deep-bosses.ts'), A = BOSS_ART[o.id];
        for (const h of [0.95, -2.2]) for (const [p, n] of Object.entries(A.n)) for (let k = 0; k < n; k++) {
          at(); g.hero.x += 420; const lord = o.id in BOSSES, f = makeFoe(g, o.id, HOME.x, HOME.y, 1, lord ? { rank: 3, boss: o.id, traits: [] } : { traits: [] }); f.heading = h; if (lord) f.boss = o.id; f.moving = p === 'walk'; f.state = p === 'walk' ? 'chase' : p === 'stagger' ? 'stagger' : p === 'down' ? 'dead' : 'act';
          f.pose = p; f.poseDur = 1; f.poseHit = 0.6; f.poseT = p === 'stagger' ? k * 0.2 : n === 4 ? [0.1, 0.5, 0.65, 0.9][k] : 0; f.walk = (k + 0.1) / 4;
          if (p === 'down') g.bodies.push({ id: f.id, kind: o.id, x: f.x, y: f.y, heading: h, dir: h, t: 1, rank: 3, scale: 1, tint: 0, used: false }); else g.foes.push(f);
          stage.cam(HOME.x, HOME.y, 2.6); for (let i = 0; i < 3; i++) stage.draw(0); stage.cells.push({ img: stage.crop(HOME.x, HOME.y, 250, 270, 34), label: o.nolabel ? '' : `${p} ${k}` });
        }
      }, { ...o, id });
      await s.sheet(`${out}/boss-${id}.png`, 9, id);
    }
  },
  /** 敵の攻撃：構えの途中・打つ直前・打った直後。大技は地面の絵、ふつうの一打は構えだけで読めるかを見る。 */
  async tells() {
    await field();
    const ids = only ?? await s.run(async () => { const { FOES } = await import('/src/game/foes.ts'), { BOSSES } = await import('/src/game/deep-bosses.ts'); return Object.keys(FOES).filter((k) => !BOSSES[k] && FOES[k].moves.length); });
    for (let k = 0; k < ids.length; k += only ? 1 : 6) {
      await s.run(async ([ids, o]) => {
        const g = window.lychgate.game, { FOES } = await import('/src/game/foes.ts'), { BOSSES } = await import('/src/game/deep-bosses.ts'), { makeFoe } = await import('/src/game/foe-ai.ts');
        const big = !!o.only; // 主の技は広いので引いて撮る。雑兵を選んで撮る時は寄る。
        for (const id of ids) for (const m of FOES[id].moves) {
          const Z = BOSSES[id] ? [400, 310, 1.5] : big ? [400, 310, 2.8] : [330, 250, 2.4]; if (o.zoom) Z[2] = o.zoom;
          at(); g.stats.hp = g.hero.hp = 1e6; const d = Math.max(m.min + 12, Math.min(m.max * 0.55, 110)), f = makeFoe(g, id, HOME.x, HOME.y, 1, { rank: BOSSES[id] ? 3 : 0, boss: BOSSES[id] ? id : undefined, traits: [] });
          const hx = HOME.x + Math.max(34, d * 0.94), hy = HOME.y + d * 0.34; /* 主人公の体で構えを隠さない向き */ g.hero.x = hx; g.hero.y = hy; f.heading = Math.atan2(g.hero.y - f.y, g.hero.x - f.x); f.phase = o.phase ?? 0; g.foes.push(f); stage.cam(HOME.x + d * 0.35, HOME.y + d * 0.2, Z[2]); stage.step(1); f.state = 'act'; f.wait = 0; const s0 = f.script = m.run(g, f);
          const shot = (tag) => { stage.settle(big ? 4 : 3); stage.cells.push({ img: stage.crop(HOME.x + d * 0.35, HOME.y + d * 0.2, Z[0], Z[1], 26), label: o.nolabel ? '' : `${FOES[id].name} ${m.id} ${tag}` }); };
          const calm = () => { /* 呼び声など、地に兆しを出さない技は、構える姿の時刻で撮る */ stage.step(12); shot('構え'); stage.step(20); shot('直前'); stage.step(16); shot('打つ'); }; if (m.id === 'heads') { calm(); continue; }
          const list = () => g.tells.filter((t) => t.t < t.dur && (!t.foe || t.foe === f.id) && !t.safe); // 呼ばれた者の技は数えない
          const beats = ['last', 'close', 'blank', 'beat', 'orbit'].includes(m.id) && big ? 4 : 1, before = stage.cells.length; // 最後の形は、打ち込みごとに来る場所が変わる
          for (let b = 0; b < beats; b++) {
            let half = false, near = false; const n = b ? ` ${b + 1}` : '';
            for (let i = 0; i < 300 && !near; i++) { stage.step(1); if (f.script !== s0) break; /* 技が終われば、次の技の兆しを撮らない */ g.hero.x = hx; g.hero.y = hy; if (m.id === 'stance' && i === 24) f.hp *= 0.99; /* 打たれて初めて返す技 */ const t = list().sort((a, b) => a.dur - a.t - b.dur + b.t)[0]; if (!t) continue; const left = t.dur - t.t; if (!half && left < t.dur * 0.55) { half = true; shot(`構え${n}`); } if (left < 0.05) { near = true; if (!half) shot(`構え${n}`); shot(`直前${n}`); stage.step(Math.ceil(left * 60)); } }
            if (!near) break;
            stage.step(3); shot(`打つ${n}`);
          }
          while ((stage.cells.length - before) % 3) stage.cells.pop();
          if (big && stage.cells.length === before) { stage.clear(); f.x = HOME.x; f.y = HOME.y; f.z = 0; g.foes.push(f); f.script = m.run(g, f); f.state = 'act'; f.wait = 0; calm(); }
        }
      }, [ids.slice(k, k + (only ? 1 : 6)), o]);
      await s.sheet(`${out}/tells-${only ? ids[k] : k / 6 + 1}${dark ? '-dark' : ''}${nolabel ? '-nolabel' : ''}.png`, 6);
    }
  },
  /** 主の間：主のまわりを広く、昼と夜で。柱や足場など、戦いに使う地形と見せ方を見る。 */
  async arena() {
    const HOME = { headsman: 'gallows', warden: 'fort', swordheap: 'swords', rider: 'bridge', toller: 'abbey', plague: 'inn', root: 'tree', lampkeeper: 'chapel', quarry: 'quarry', bones: 'valley', stargazer: 'tower', manor: 'manor', reliquary: 'crypt', bishop: 'cathedral', firstkeeper: 'cathedral', turnkey: 'fortdeep', undersong: 'abbeydeep', ferryman: 'inndeep', broodmother: 'treedeep', foreman: 'quarrydeep', fallenstar: 'towerdeep', nurse: 'manordeep', ropewife: 'gallowsdeep', swordchild: 'swordsdeep', pierman: 'bridgedeep', wickman: 'chapeldeep', heartward: 'valleydeep', nameless: 'cryptdeep' };
    for (const id of only ?? Object.keys(HOME)) {
      await s.start({ zone: HOME[id], origin: 'knight' });
      await s.run(async (id) => {
        const g = window.lychgate.game, { makeFoe } = await import('/src/game/foe-ai.ts'), b = g.zone.packs.find((q) => q.boss === id || q.foes.includes(id));
        if (!b) throw new Error(`${id} の間が見つからない`);
        g.zone.packs = []; stage.clear(); g.plan = null; g.hero.x = b.x - 70; g.hero.y = b.y + 60; const f = makeFoe(g, id, b.x, b.y, 5, { rank: 3, boss: id, traits: [] }); f.state = 'chase'; f.heading = 2; g.foes.push(f);
        for (const t of [140, 340]) { g.time = t; stage.cam(b.x, b.y, 1.5); stage.settle(6); const c = window.lychgate.renderer.canvas, o = document.createElement('canvas'); o.width = c.width; o.height = c.height; stage.draw(0); o.getContext('2d').drawImage(c, 0, 0); stage.cells.push({ img: o, label: `${id} ${t < 200 ? '昼' : '夜'}` }); }
      }, id);
      await s.sheet(`${out}/arena-${id}.png`, 1);
    }
  },
  /** 土地の小物と主の間の物を、番号と並べて（--only fieldset,fieldhold）。 */
  async props() {
    for (const kind of only ?? ['fieldset', 'marshset', 'highset', 'cityset']) {
      await field();
      const n = await s.run(async (kind) => (await import('/src/art/models.ts')).MODEL_VARIANTS[kind], kind);
      // 描画は区画に入った時の物だけを覚えるので、先に全種を隠して置いてから覚え直させ、一つずつ見せる。
      await s.run(async ([kind, n]) => { const g = window.lychgate.game, all = Array.from({ length: n }, (_, v) => g.zone.put(kind, v, HOME.x, HOME.y, 0.5, { hidden: true })); g.zoneStamp++; at(); stage.settle(4); await new Promise((r) => setTimeout(r, 300)); for (const p of all) { at(); g.hero.x += 900; p.hidden = false; stage.cam(HOME.x, HOME.y, 2); stage.settle(4); stage.cells.push({ img: stage.crop(HOME.x, HOME.y, 300, 290, 40), label: `${p.variant}` }); p.hidden = true; } }, [kind, n]);
      if (n) await s.sheet(`${out}/props-${kind}${dark ? '-dark' : ''}.png`, 6, kind);
    }
  },
  /** 技と装備の絵を、名前と並べて大きく。 */
  async icons() {
    await s.start({ zone: 'home', origin: 'knight' });
    for (const kind of ['skills', 'items', 'marks']) {
      await s.run(async (kind) => {
        const I = await import('/src/ui/icons.ts'), { SKILLS } = await import('/src/game/skills.ts'), { BASES } = await import('/src/game/gear.ts'), { UNIQUES } = await import('/src/game/uniques.ts');
        const { buildIcon, modIcon, talentIcon, MARKED } = await import('/src/ui/marks.ts'), { MODS } = await import('/src/game/mods.ts'), { TALENTS } = await import('/src/game/talents.ts');
        const list = kind === 'marks' ? [...MARKED.builds.map((k) => [buildIcon(k), k]), ...MARKED.mods.map((k) => [modIcon(k), MODS[k].name]), ...MARKED.talents.map((k) => [talentIcon(k, TALENTS[k].line), TALENTS[k].name])] : kind === 'skills' ? Object.values(SKILLS).map((k) => [I.skillIcon(k.id), k.name]) : [...Object.keys(BASES).flatMap((b) => [0, 1, 2, 3].map((q) => [I.itemArt({ base: b, level: q * 12 + 1 }), `${BASES[b].names?.[q] ?? b}`])), ...Object.values(UNIQUES).map((u) => [I.uniqueArt(u.id), u.name])];
        for (const [u, label] of list) { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 124; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.fillStyle = '#2a2622'; x.fillRect(0, 0, 124, 124); x.drawImage(im, 6, 6, im.width * 4, im.height * 4); stage.cells.push({ img: c, label }); }
      }, kind);
      await s.sheet(`${name}-${kind}.png`, 12);
    }
  },
};
/** ページの例外は落とす。 */
await RUNS[what]();
await s.close();
process.exitCode = s.g.errors.length ? 1 : 0;
