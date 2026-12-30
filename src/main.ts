// 本体：固定刻みの更新、入力、描画・音・画面への受け渡し。規則は src/game にあり、ここは Game を動かして読むだけにする。
import { focusApproach } from './render/approach';
import './style.css';
import { regionOf } from './game/rewards';
import { Game } from './game/game';
import { directAim, directSwing } from './game/hero';
import { swingMarks } from './game/handling';
import { canSave } from './game/save';
import { NO_INTENT, type BuildKind, type Intent, type Sight } from './game/types';
import { STEP } from './core/ticks';
import { ORIGINS, ORIGIN_IDS, type OriginId } from './game/origins';
import { HARDNESS } from './game/scale';
import { DAY_LEN, DUSK, HORDE_AT } from './game/clock';
import { BUILDS } from './game/builds';
import { build, cannotBuild, moveStructure, onTop, scrap } from './game/base';
import { snapWall } from './game/snap';
import { Renderer, type View } from './render/renderer';
import { chamber, nearby } from './audio/air';
import { AudioEngine } from './audio/audio';
import { Boots } from './audio/tread';
import { Cues } from './audio/cues';
import { approachers, groanSources, waterSound, type Undead } from './audio/sources';
import { Input } from './input';
import { installPixelArt, uiScale } from './ui/pixelart';
import { skillFamilies } from './ui/icons';
import { SKILLS } from './game/skills';
import { makeLogo } from './ui/logo';
import { btn, el, img } from './ui/dom';
import { memory } from './ui/memories';
import { Ui } from './ui/ui';
import { portrait } from './ui/portrait';
import { loadSettings } from './settings';
import { changedSlot, dropSlot, freeSlot, matchesSlot, olderSlots, readSlot, SLOT_COUNT, slotInfo, writeSlot } from './save-slots';
import { Smooth } from './smooth';
import { makeLapse, type Lapse, type LapseKind } from './lapse';
import { deepen } from './game/spots';
import * as loading from './loading';
import * as report from './report/report';
import { PerfRecorder } from './perf/record';

const app = document.getElementById('app')!;
const canvas = document.createElement('canvas'); canvas.className = 'view'; app.append(canvas);
installPixelArt();
skillFamilies(SKILLS);
const settings = loadSettings(), audio = new AudioEngine(), cues = new Cues(audio), input = new Input(canvas), renderer = new Renderer(canvas), smooth = new Smooth();
const query = new URLSearchParams(location.search);
let game: Game | null = null, slot = 0, clock = 0, acc = 0, saveT = 0, zoneSeen = -1, lastBuild = { x: 0, y: 0 }, slow = 0, low = false;
/** 押してすぐ離したキーも、次の更新へ必ず渡す。 */
const blankPress = () => ({ skills: 0, attack: false, dodge: false, flask: false, use: false });
let latch = blankPress();
/** 会話を送った押しで、もう一度話しかけない。 */
let swallowUse = false;
let saveFailed = false, conflict = false, resuming = false;

// 戦いの間は直前の記録を守る。容量不足などで書けない時も、毎フレーム全装備を保存し直さない。
function record(): boolean {
  if (!game || slot < 0 || !canSave(game)) return false;
  saveT = 0;
  if (conflict) return false;
  const ok = writeSlot(slot, game, () => { conflict = true; });
  if (ok && saveFailed) game.note('記録を再開しました。', 'info');
  saveFailed = !ok;
  return ok;
}

const ui = new Ui({
  settings,
  applySettings,
  save: record,
  get saveFailed() { return saveFailed; },
  get conflict() { return conflict; },
  get backupSlot() { return freeSlot(slot); },
  saveElsewhere(at) {
    if (!game || !conflict || at === slot || at < 0 || at >= SLOT_COUNT || !writeSlot(at, game)) return false;
    slot = at; saveT = 0; saveFailed = conflict = false;
    game.note(`記録 ${at + 1} で旅を続けます。`, 'info');
    return true;
  },
  get temporary() { return slot < 0; },
  quit: leave,
  showTrace: (q, floor) => {
    // 記録から直接建築に入る時も、直前の攻撃で施設を置いたり壊したりしない。
    input.clear();
    focusApproach(renderer.cam, q, innerWidth, innerHeight, floor);
  },
  sound: (n) => audio.play(n === 'open' ? 'ui_open' : n === 'close' ? 'ui_close' : 'ui_select', { volume: n === 'deny' ? 0.25 : 0.5 }),
  ending: (choice) => { if (game) { const g = game; play(choice, () => credits(g, choice)); } },
});
const fade = el('div', 'fade');
app.append(ui.root); ui.root.append(fade); ui.setGame(null); ui.reportRow = report.available;

const perf = new PerfRecorder({ now: () => performance.now(), screen: () => ({ w: canvas.width, h: canvas.height, dpr: renderer.dpr }) } as never);
function applySettings(): void {
  audio.setVolume(settings.vol); audio.setMusicVolume(settings.music);
  renderer.fx.calm = settings.calm; renderer.fx.numbers = settings.digits; renderer.allTells = settings.tells;
  const want = settings.quality === 'low' || (settings.quality === 'auto' && (low || renderer.post.software)) ? 'low' : 'high';
  if (renderer.level !== want) { renderer.level = want; renderer.resize(); }
  if (report.available) { report.saveSetting(settings.report); if (settings.report) report.start({ perf: () => perf.take() }); else report.stop(); }
}
function fit(): void { document.documentElement.style.setProperty('--s', String(uiScale())); renderer.resize(); }
window.addEventListener('resize', fit);
fit(); applySettings();

input.onClear = () => { latch = blankPress(); };
input.onGesture = () => { audio.unlock(); audio.setVolume(settings.vol); audio.setMusicVolume(settings.music); };
input.onKey = (code) => {
  if (lapse) { if (['Escape', 'Space', 'Enter', settings.keys.use].includes(code)) lapse.skip(); return true; }
  const talked = ui.talking, building = !!ui.building, used = ui.key(code);
  if (used && talked) swallowUse = true;
  // 右ボタンで技を出したまま建築に入っても、足元の施設を片付けない。逆も同様。
  if (building !== !!ui.building) input.clear();
  return used;
};

// ───── 題と始め方

function begin(g: Game, at: number, resume = false): void {
  game = g; slot = at; resuming = resume; saveFailed = conflict = false; acc = 0; saveT = 0; zoneSeen = -1; input.clear();
  ui.setGame(g);
}
function leave(): void { game = null; backdrop = null; // 描く側はいた区画の地面を持っているので、題の裏も作り直す
  ui.setGame(null); titleScreen(); }
function titleScreen(): void {
  ui.custom('title-screen', '', (b) => {
    b.append(el('div', 'logo', makeLogo()), el('div', 'small sub', '― 灰の世に生まれ、灰に還る ―'));
    let empty = false;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const s = slotInfo(i);
      if (s?.problem === 'access') {
        b.append(el('div', 'small down notice', s.line), btn('記録せずに遊ぶ', () => originScreen(-1), 'main'));
        break;
      }
      if (s === null) {
        if (empty) continue;
        empty = true;
        b.append(btn('初めから', () => originScreen(i), 'main'));
        if (olderSlots()) b.append(el('div', 'small notice', '旧版の記録は残っています。この版では読み込めません。'));
        continue;
      }
      const row = el('div', 'save-row');
      if (s.problem) row.append(el('div', 'small down', s.line));
      else {
        const label = el('span', 'nm', `続きから　${s.traveler}`,
          el('span', 'small save-when', el('span', '', s.place), el('span', '', s.elapsed)));
        row.append(btn(label, () => {
          if (!matchesSlot(i, s)) { titleScreen(); return; }
          const g = readSlot(i);
          if (!g) { label.replaceChildren(el('span', 'small down', '読み込めません。記録はそのまま残します。')); return; }
          ui.closePanel(true); begin(g, i, true);
        }, 'main'));
      }
      const erase = btn('消す', () => {
        // 確認を同じ位置に置くと、連打だけで消えてしまう。
        const confirm = btn('この記録を消す', () => {
          if (!matchesSlot(i, s)) { titleScreen(); return; }
          if (dropSlot(i, s)) titleScreen();
          else confirm.textContent = '消せませんでした';
        }, 'down');
        row.replaceChildren(el('div', 'small', s.line), el('div', 'erase-choices', confirm, btn('やめる', titleScreen, 'main')));
        row.classList.add('confirm');
      }, 'erase');
      erase.setAttribute('aria-label', `記録 ${i + 1} を消す`);
      row.append(erase);
      b.append(row);
    }
    b.append(btn('設定', () => { ui.settings(); back(); }), btn('操作', () => { ui.keys(); back(); }));
  }, { stay: true });
}
/** 題から開いた画面を閉じたら、題へ戻す。 */
function back(): void { const t = setInterval(() => { if (game) clearInterval(t); else if (!ui.open) { clearInterval(t); titleScreen(); } }, 60); }
function originScreen(at: number): void {
  let pick: OriginId = 'knight', hard = 1;
  // 同じ戦装束を毎回焼き直すと、難しさを変えるだけでも引っかかる。
  const portraits = ORIGIN_IDS.map(origin => portrait(new Game({ seed: 1, origin })));
  ui.custom('origin', 'あなたは、何者だったか', (b) => {
    b.append(
      el('div', 'cand', ...ORIGIN_IDS.map((id, i) => {
        const o = ORIGINS[id];
        const option = btn([portraits[i], el('span', 'nm', o.name, el('span', 'small gold', o.arms), el('span', 'small', o.desc))],
          () => {
            if (pick !== id) { pick = id; ui.refresh(); audio.play('ui_select', { volume: 0.45 }); }
            else option.blur();
          }, id === pick ? 'sel' : '');
        option.setAttribute('aria-pressed', String(id === pick));
        return option;
      })),
      el('div', 'past memory', img(memory(pick), 'fragment'),
        el('div', '', el('div', 'tx', ORIGINS[pick].past),
          el('div', 'small gold', '最初の技　' + ORIGINS[pick].skills.map(k => SKILLS[k].name).join(' ・ ')),
          el('div', 'small', 'どの出自でも、武器と技は後から自由に替えられる。'))),
      btn(el('span', 'nm', `難しさ：${HARDNESS[hard].name}`, el('span', 'small', `${HARDNESS[hard].desc}遊んでいる間も変えられる。`)), () => { hard = (hard + 1) % HARDNESS.length; ui.refresh(); b.querySelector<HTMLElement>('.difficulty')?.focus(); }, 'difficulty'),
      btn('起き上がる', () => { ui.closePanel(true); const g = new Game({ seed: +(query.get('seed') ?? 0) || (Math.random() * 2 ** 31) >>> 0, origin: pick, hard }); g.enter('home'); begin(g, at); play('fall'); }, 'main'),
      btn('戻る', () => titleScreen(), 'return'));
  }, { stay: true });
}

// ───── 時の早送り

let lapse: { l: Lapse; t: number; line: number; box: HTMLElement; words: HTMLElement; frame: number; skip(): void } | null = null;
/** 早送りを見せる。飛ばしても、終わった時と同じ所へ続く。 */
function play(kind: LapseKind, then: () => void = () => undefined): void {
  const g = game; if (!g || lapse) return;
  const l = makeLapse(kind, g), words = el('div', 'words'), skip = btn('飛ばす', () => lapse?.skip(), 'skip'), box = el('div', 'lapse', words, skip), frame0 = renderer.cam.frame;
  fade.classList.add('on');
  lapse = { l, t: 0, line: -1, box, words, frame: frame0, skip() {
    if (!lapse) return; lapse = null; box.remove(); renderer.cam.frame = frame0; renderer.cam.fit(innerHeight); input.clear(); acc = 0; zoneSeen = -1; then();
  } };
  ui.root.append(box); renderer.setZone(l.g); renderer.cam.zoomBy(2.2, innerHeight); const p = l.at(0); renderer.cam.jump(p.x, p.y); renderer.warm(l.g, 1800);
  requestAnimationFrame(() => fade.classList.remove('on'));
}
function lapseFrame(real: number): void {
  const s = lapse!, { l } = s; s.t += Math.min(real, 0.05) / l.secs; clock += real;
  if (s.t >= 1) { s.skip(); return; }
  const n = l.lines.filter(([at]) => s.t >= at).length - 1; if (n !== s.line) { s.line = n; s.words.replaceChildren(el('div', '', l.lines[n]?.[1] ?? '')); }
  l.step(s.t, real, renderer.fx); const p = l.at(s.t), dk = l.dark(s.t);
  renderer.cam.update(real, p.x, p.y);
  renderer.render(l.g, { time: clock, dt: real, real, scenery: true, keeper: !!l.hero, dark: dk, weather: 'clear' });
  audio.updateMusic({ started: true, time: false, between: true, paused: false, day: 1, t: 0, dayLen: DUSK, nightLen: DAY_LEN - DUSK, season: 2 });
}
/** 結末の後：歩いた道のりを見せ、深い夜へ続ける。 */
function credits(g: Game, choice: 'sleep' | 'keep'): void {
  g.flags[`end:${choice}`] = 1; const t = Math.round(g.tally.time / 60), n = Object.keys(g.flags).filter((k) => k.startsWith('buried:')).length, m = Object.keys(g.flags).filter((k) => k.startsWith('bound:')).length;
  const next = (title: boolean): void => {
    ui.closePanel(true);
    deepen(g);
    const saved = record();
    if (!title) return;
    if (saved || slot < 0) leave(); else ui.menu();
  };
  ui.custom('small remains', choice === 'sleep' ? '眠った' : '門の番', (b) => b.append(
    el('p', 'pre', `${ORIGINS[g.origin as OriginId].name}　レベル ${g.level}\n${g.day} 日　${Math.floor(t / 60)}時間${t % 60}分\n倒した死者　${g.tally.kills}\n弔った主　${n}　穢れを取った主　${m}\n退けた大群　${g.tally.hordes}\n倒れた数　${g.tally.deaths}`),
    btn(el('span', 'nm', '深い夜へ', el('span', 'small', choice === 'sleep' ? '……また、目が覚めた。主も死者も戻り、前より強い。装備と技と本拠地は残る。' : '主も死者も戻り、前より強い。装備と技と本拠地は残る。')), () => next(false), 'main'),
    btn(slot < 0 ? '記録せずに題へ戻る' : '深い夜を記録して題へ戻る', () => next(true))), { stay: true });
}
ui.onAsk = (a) => { if (a.kind === 'lapse') play(a.id as LapseKind); };

// ───── 入力

function intent(sight?: Sight): Intent {
  const k = settings.keys, c = renderer.cam, m = renderer.toWorld(input.mouseX, input.mouseY);
  let sx = (input.walking(k, 'right') ? 1 : 0) - (input.walking(k, 'left') ? 1 : 0), sy = (input.walking(k, 'down') ? 1 : 0) - (input.walking(k, 'up') ? 1 : 0);
  const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
  const d = c.screenDirToWorld(sx, sy);
  let skills = latch.skills | (input.rmb ? 1 : 0);
  (['s2', 's3', 's4', 's5', 's6'] as const).forEach((a, i) => { if (input.isDown(k[a])) skills |= 2 << i; });
  if (!input.isDown(k.use)) swallowUse = false;
  const it: Intent = { mx: l ? d.x : 0, my: l ? d.y : 0, ax: m.x, ay: m.y, attack: input.lmb || latch.attack, skills, dodge: input.isDown(k.dodge) || latch.dodge, flask: input.isDown(k.flask) || latch.flask, use: (input.isDown(k.use) || latch.use) && !ui.talking && !swallowUse };
  if (sight) it.sight = sight;
  return it;
}
function latchKeys(): void {
  const k = settings.keys;
  if (input.lmbPressed) latch.attack = true;
  if (input.rmbPressed) latch.skills |= 1;
  if (input.wasPressed(k.recall)) game?.startRecall();
  if (input.wasPressed(k.dodge)) latch.dodge = true;
  if (input.wasPressed(k.flask)) latch.flask = true;
  if (input.wasPressed(k.use)) latch.use = true;
  (['s2', 's3', 's4', 's5', 's6'] as const).forEach((a, i) => { if (input.wasPressed(k[a])) latch.skills |= 2 << i; });
}
function buildMode(g: Game): View['ghost'] {
  const b = ui.building!, click = input.rmbPressed ?? input.lmbPressed;
  let { x, y } = renderer.toWorld(click?.x ?? input.mouseX, click?.y ?? input.mouseY);
  if (input.wheel) b.rot += (input.wheel * Math.PI) / 8;
  const near = g.structs.filter((q) => Math.hypot(q.x - x, q.y - y) < q.r + 8).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0] ?? null;
  ui.hover = b.moving ? null : near;
  if (input.rmbPressed) {
    input.lmb = false;
    if (b.moving) delete b.moving;
    else if (near) scrap(g, near);
    ui.hover = null; ui.why = '';
    return null;
  }
  let rot = b.rot;
  const s = BUILDS[b.kind].walls ? snapWall(g, b.kind, x, y, rot, b.moving) : null;
  if (s) ({ x, y, rot } = s);
  const why = cannotBuild(g, b.kind, x, y, rot, b.moving), over = !b.moving && !!near && onTop(g, b.kind, x, y);
  ui.why = over ? '' : why;
  if (b.moving) {
    if (input.lmbPressed && moveStructure(g, b.moving, x, y, rot)) {
      delete b.moving; lastBuild = { x, y };
      input.lmb = false;
      return null;
    }
    if (input.lmbPressed) audio.play('ui_close', { volume: 0.25 });
  } else if ((input.lmbPressed || (input.lmb && BUILDS[b.kind].walls && Math.hypot(x - lastBuild.x, y - lastBuild.y) > 12)) && !why) {
    const kind: BuildKind = b.kind;
    build(g, kind, x, y, rot); lastBuild = { x, y };
  } else if (input.lmbPressed) audio.play('ui_close', { volume: 0.25 });
  // 建っている物に重ねて指している間は、鍛える・片付けるの案内だけを出す。置いた直後の物が赤く囲まれると、失敗に見える。
  return over ? null : { kind: b.kind, x, y, rot, ok: !why, moving: b.moving };
}

// ───── 毎フレーム

const pan = (x: number, y: number): number => { const p = renderer.toCss(x, y); return Math.max(-1, Math.min(1, ((p.x / innerWidth) * 2 - 1) * 1.1)); };
let prev = 0, lightT = 0, marked = 0;
function canAim(g: Game): boolean {
  const h = g.hero;
  if (h.dead > 0) return false;
  return h.act && !h.act.fired ? directAim(h.act) : directSwing(g, swingMarks(h));
}
function frame(now: number): void {
  requestAnimationFrame(frame);
  const real = Math.min(0.1, Math.max(0.001, (now - prev) / 1000)); prev = now;
  if (document.hidden) { perf.skip(); return; }
  perf.frameStart(now);
  const g = game;
  if (lapse) { lapseFrame(real); input.endFrame(); perf.frameEnd(null); return; }
  if (!g) { titleFrame(real); input.endFrame(); perf.frameEnd(null); return; }
  tick(g, real);
  perf.frameEnd({ phase: ui.open ? 'menu' : 'play', night: g.dark() > 0.5, sinceRotate: 99, sinceSave: saveT, moving: g.hero.moving } as never);
}
/** 一フレーム。検査の道具からも同じ物を呼ぶ。 */
export function tick(g: Game, real: number): void {
  const pause = ui.paused || loading.isOpen();
  let ghost: View['ghost'] = null, sight: Sight | undefined;
  if (!pause) {
    input.resumeAim();
    latchKeys(); acc = Math.min(acc + real, STEP * 6);
    // この画面を見てクリックした一点。次の絵まで複数回の更新を進める時も、敵を追わせない。
    sight = settings.aimAtBody ? renderer.sight(g, input.mouseX, input.mouseY)?.sight : undefined;
    while (acc >= STEP) {
      acc -= STEP; smooth.mark(g); g.update(intent(sight));
      latch = blankPress();
      if (g.zoneStamp !== zoneSeen) break;
    }
  } else { acc = 0; if (ui.building) ghost = buildMode(g); }
  if (g.zoneStamp !== zoneSeen) {
    zoneSeen = g.zoneStamp; fade.classList.add('on'); renderer.setZone(g); renderer.warm(g, 1500);
    requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on')));
    // 「続きから」を開いただけで別のタブの旅を止めない。
    if (!resuming) record();
    resuming = false; acc = 0;
  }
  const list = g.takeFx(), t = performance.now() / 1000;
  for (const e of list) { renderer.fx.on(e, g); ui.on(e); if (e.k === 'dawn' || e.k === 'hordewon' || e.k === 'hordelost') saveT = 1e9; }
  if (!settings.shake) renderer.fx.shake = 0;
  cues.on(g, list, t, pan);
  clock += pause ? 0 : real; saveT += real;
  // 大群の間は記録できないので、来る直前に残しておく。
  if (g.plan?.day === g.day && !g.horde && !g.flags[`horde:${g.day}`] && g.time > HORDE_AT - 3 && saveT > 5) saveT = 1e9;
  if (saveT > (saveFailed ? 15 : 90)) record();
  const h = g.hero, moving = !pause;
  const marks = pause || ui.building ? 0 : swingMarks(h);
  if (marked !== marks) { marked = marks; canvas.dataset.swings = String(marks); }
  if (moving) smooth.apply(g, acc / STEP);
  const shooting = !pause && canAim(g);
  if (!ui.building) renderer.cam.follow(real, h.x, h.y, renderer.toWorld(input.mouseX, input.mouseY), !!sight && shooting && !h.moving);
  else { const e = edge(); renderer.cam.update(real, renderer.cam.x + e.x, renderer.cam.y + e.y); }
  if (input.wheel && !ui.building && !ui.open) renderer.cam.zoomBy(input.wheel, innerHeight);
  renderer.render(g, { time: clock, dt: pause ? 0 : real, real, ghost, trace: ui.trace, inspecting: ui.building ? ui.hover : null, hint: true, reading: ui.reading });
  const at = (x: number, y: number, z = 0): { x: number; y: number } => renderer.toCss(x, y, z);
  const pointed = !pause && !ui.building && settings.aimAtBody ? renderer.sight(g, input.mouseX, input.mouseY) : undefined;
  const aim = pointed && shooting ? 'body' : '';
  if ((canvas.dataset.sight ?? '') !== aim) canvas.dataset.sight = aim;
  ui.frame(real, at, { x:input.mouseX, y:input.mouseY, foe: pointed?.foe }, renderer.cam.angle);
  if (moving) smooth.restore();
  sound(g, real);
  pace(real);
  input.endFrame();
}
/** 建てる間は、画面の端とキーで見回す。 */
function edge(): { x: number; y: number } {
  const k = settings.keys, sx = (input.walking(k, 'right') ? 1 : 0) - (input.walking(k, 'left') ? 1 : 0), sy = (input.walking(k, 'down') ? 1 : 0) - (input.walking(k, 'up') ? 1 : 0), d = renderer.cam.screenDirToWorld(sx, sy);
  return sx || sy ? { x: d.x * 90, y: d.y * 90 } : { x: 0, y: 0 };
}
/** 重い時は、描画の細かさを自分で下げる（設定が「自動」の時だけ。上げ直しはしない）。 */
function pace(real: number): void { if (settings.quality !== 'auto' || low || clock < 6) return; slow = real > 0.028 ? slow + real : Math.max(0, slow - real * 0.7); if (slow > 5) { low = true; applySettings(); } }

function sound(g: Game, dt: number): void {
  const h = g.hero, z = g.zone, near = g.foes.filter((f) => f.state === 'chase' || f.state === 'act').length, dk = g.dark();
  audio.updateMusic({ started: true, time: !g.boss && h.dead <= 0, between: false, paused: ui.open, day: g.day, t: g.time, dayLen: DUSK, nightLen: DAY_LEN - DUSK, season: 2 });
  lightT -= dt;
  const undead: Undead[] = g.foes.filter((f) => !f.hidden && f.state !== 'dead').map((f) => ({ id: f.id, kind: f.kind, x: f.x, y: f.y, heading: f.heading, moving: f.moving, deadT: 0, lurk: f.state === 'sleep' && dk < 0.5 }));
  audio.update({
    room: chamber(z, regionOf(z.id) === 'city'), source: nearby(g, pan),
    ...(g.mechState.squall ? { windMul: 1 + g.mechState.squall * 2.8 } : {}),
    earsCovered: z.id === 'abbeymid' && !!g.flags['abbeymid/wax'] && !g.flags['abbeymid/bare'],
    night: z.indoor ? 0.6 : dk, weather: renderer.weather, biome: z.terrain.biome[z.cellOf(h.x, h.y)], winter: z.snow > 0, dawn: Math.max(0, 1 - g.time / 60), dayT: g.time, dayLen: DUSK, calm: h.dead > 0,
    threat: Math.min(1, near / 14 + (g.horde ? 0.4 : 0) + (g.boss ? 0.6 : 0)), groans: groanSources(undead, h.x, h.y, 120, pan), water: waterSound(z, h.x, h.y, pan, (r, i) => z.rivers[r]?.pts[i]?.v ?? 0.5), indoors: z.indoor, paused: ui.open,
  }, dt);
  audio.updateSteps(approachers(undead, h.x, h.y, pan), dt);
  if (boots.next(h, ui.paused)) audio.play(boots.at(z, h, z.id === 'marsh' && !!g.mechState.aboard), { volume: 0.22 });
}
const boots = new Boots();

// 題の裏：聖堂の夕べをゆっくり眺める。
let backdrop: Game | null = null;
function titleFrame(real: number): void {
  if (!backdrop) { backdrop = new Game({ seed: +(query.get('seed') ?? 42) }); backdrop.enter('home'); backdrop.time = 318; backdrop.takeFx(); backdrop.notes.length = 0; renderer.setZone(backdrop); renderer.warm(backdrop, 1200); }
  clock += real;
  if (document.hidden) return;
  renderer.cam.update(real, 2048 + Math.sin(clock * 0.03) * 90, 2130 + Math.cos(clock * 0.025) * 50);
  renderer.render(backdrop, { time: clock, dt: real, real, scenery: true });
  audio.updateMusic({ started: false, time: false, between: false, paused: false, day: 1, t: 318, dayLen: DUSK, nightLen: DAY_LEN - DUSK, season: 2 });
}

// 休止を開いたまま別のタブで旅が進んだり、退避用の枠が空いたりする。
window.addEventListener('storage', e => {
  if (!game || slot < 0 || (e.key !== null && !e.key.startsWith('lychgate.save.'))) return;
  if (!conflict && changedSlot(slot, game)) saveFailed = conflict = true;
  if (conflict) ui.refreshPause();
});

for (const e of ['pagehide', 'visibilitychange'] as const) window.addEventListener(e, () => { if (e === 'pagehide' || document.hidden) record(); });

if (import.meta.env.DEV && query.has('zone')) {
  // 検査の道具のための入口：?zone=区画&seed=数&origin=出自
  const g = new Game({ seed: +(query.get('seed') ?? 42), origin: (query.get('origin') ?? 'knight') as OriginId }); g.enter('home'); if (query.get('zone') !== 'home') g.enter(query.get('zone')!);
  begin(g, 9); loading.dismiss();
} else { titleScreen(); titleFrame(0.016); loading.finish(); }
Object.assign(window, { lychgate: { get game() { return game; }, renderer, ui, input, tick, audio, NO_INTENT, lapseAt: (t: number): void => { if (lapse) lapse.t = t; } } });
requestAnimationFrame((t) => { prev = t; frame(t); });
