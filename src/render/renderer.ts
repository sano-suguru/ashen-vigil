import { fireHeight, fixturePose, otherLamps } from './fixtures';
import type { Block } from './numbers';
import { needsNeedle } from '../game/accessories';
import { castOff, planted, candleGuard, needleMark, notch } from './garments';
import { filamentEye, guardPoint, shieldRim, bellCord, liveCoals, firesteel, lastBreath, heels, spur } from './tokens';
import { pursuitStep } from '../game/weapon-tech';
import { LifeBars } from './life';
import { Preparation } from './prepare';
// 一枚の絵を作る順番：地面 → 影 → 物と人物（奥から手前へ） → 効果 → 灯り → ポストプロセス → 雨雪・輪郭・文字。
// Game を読むだけで、書き換えない。
import { RECALL_TIME } from '../game/clock';
import { WAX_TIME } from '../game/skills';
import { ORIGINS } from '../game/origins';
import { LANDS } from '../game/places';
import { rareFind } from '../game/gear';
import { fitsWish } from '../game/leads';
import { hasCenser, type Swing } from '../core/censer';
import { censerAt, censerCel } from './censer';
import { GIANTS, joint } from '../game/giants';
import type { Game } from '../game/game';
import { woundHeight } from '../game/foes';
import { shotPose } from '../game/flight';
import { pickShot, type Shown } from './sight';
import type { Foe, Structure } from '../game/types';
import type { LightSource } from '../game/light';
import type { Prop, Zone } from '../world/zone';
import type { Bridge } from '../world/surface';
import { propScale } from '../world/zone';
import { BRAZIER_FIRE_Z, WORLD_W, WORLD_H } from '../game/constants';
import { BUILDS, BOLT_ARC, BOLT_REACH, LAMP_RADIUS } from '../game/builds';
import { ALTAR_STEP, ALTAR_TOP } from '../world/land/belongings';
import { spotLook, spotShown } from '../game/spots';
import { B_ASH, B_FOREST, B_HIGH, B_SWAMP } from '../world/terrain';
import type { ModelName } from '../art/models';
import type { Sprite } from '../art/kinds';
import { beginFrame, clearFigures } from '../art/figures';
import { placement } from '../game/kindling';
import { drawApproach, drawImpacts } from './approach';
import { bankPath, boltLane, shieldPoint } from '../game/shot-path';
import { marshLights, siegeLines, wetGround } from './siege';
import { traces } from './traces';
import { furrow, pitCel } from './earth-art';
import { lampAt } from '../game/rites';
import { candleStand, riteBell, sideCup } from './rite-art';
import { fangCel, showers } from './archery-art';
import { crossing } from '../game/javelins';
import { shieldFacing } from '../game/shield';
import { bierCel, mirrorCel, coinCel, ankleIron } from './retinue-art';
import { ironCel, ironRing } from './iron-art';
import { leech, mandible, rollingKeg, sieve } from './alchemy-art';
import type { Vertebra } from '../game/eel';
import { eelCel, nightCel, knotCel, errandLights } from './night';
import { trackCel } from './tracks';
import { millCel, skepCel, hookCel, sandCel, tideCel, mastiffCel, shoeCel } from './keepsakes';
import { bandRadius } from '../game/hearth';
import { funeralCel, ribsCel } from './funeral';
import { prayerCel } from './votives';
import { barrierCel, buriedBlade, hornFootman } from './relic-art';
import { Post, fogMap } from './post';
import { Camera, inView } from './camera';
import { Clouds, type Weather } from './clouds';
import { Wind } from './wind';
import { Overlay } from './overlay';
import { SmokeField } from './smoke';
import { clearFigureShadows, figureShadow } from './figshadow';
import { FLOW_STEP, Ground } from './ground';
import { ZCODE_R } from './groundgl';
import { bridgePieces, deckLift, type BridgePiece } from './bridges';
import { BRIDGE_SCALE } from '../art/bridges';
import { ANGLE_STEPS, SQ, beginBakeFrame, bakeIdle, getBaked, prefetchBaked, resetBakes, setSnow } from './stack';
import { waver } from './flicker';
import { SUN_TUNE } from './sun';
import { ambient, FOG, MOON, SHEEN, mixRgb, sunState, weatherOf, type SunState, type RGB } from './sky';
import { arcPts, circlePts, dotEllipse, edgeRegion, fillPoly, project, strokePoly, type Color } from './brush';
import { Effects, RANK_RGB } from './effects';
import { SunShadows } from './shadows';
import { drawBrews, drawOmens, put } from './omens';
import type { Cel } from './cels';
import { gongCel } from './mace-art';
import { LOW_CUE, bellCel, cueOf, fireCel, flyCel, glintCel, hemCel, hazardous, kegCel, lanternCel, markCel, patchCel, powder, shroudCel, smokeCel, stuckCel, trapCel, wardCel } from './hazards';
import { bloodDrop, carrion, sealCel, tar } from './wounds';
import { billCel, eyeCel, glassCel, quills, watchlight } from './boons';
import { CITYSET } from '../world/land/cityset';
import { gesture, SURVIVORS } from '../art/stack/survivors';
import { LAND_KINDS } from '../world/land';
import { Xray, XRAY_ALLY, XRAY_FOE, XRAY_HERO } from './xray';
import { PENITENT_REACH } from '../game/wild';
import { STRIKES } from './strikes';
import { FLAIL_TIME, allyShown, bodyShown, fallen, foeShown, heroShown, npcShown, reflectionShown, watchman } from './look';
import type { FrameProf } from './prof';

/** 画面のピクセルで大きさを決める物の、基準のウィンドウの高さ（2 倍の細かさで描いた時を 1 とする）。 */
const NUM_RGB: Record<string, string> = { cut: '236,230,214', pierce: '236,206,198', blunt: '216,200,168', fire: '255,160,80', holy: '255,232,160', taint: '180,208,120' };
const VIEW_REF_H = 860, MAX_LIGHTS = 16;
/** 高くて主人公を隠す物。隠した時は、主人公の形を半ば抜く。 */
// 台上の火籠は床の北西隅。台の向きだけに従い、射手が振り向いても動かない。
const watchFire = (b: Structure) => {
  const u = 12.5 * Math.cos(b.rot), w = 12.5 * Math.sin(b.rot);
  return { x: b.x - u + w, y: b.y - w - u, z: 94 };
};

const HIDES = new Set<string>([...LAND_KINDS, 'tree', 'ruin', 'landmark', 'townmark', 'execution', 'house', 'townhouse', 'chapel', 'citywall', 'walltower', 'citygate', 'cathedral', 'markethall', 'belltower', 'colossus', 'colonnade', 'sanctumwall', 'oratory', 'lychgate', 'smithy', 'watchtower', 'stonewall', 'palisade', 'cryptgate', 'burnthouse', 'woodchapel', 'pyre', 'lordpyre', 'rock']);
/** 風にしなる物。 */
const FLEX: Record<string, number> = { tree: 0.5, bush: 0.6, reeds: 1.2, tuft: 1 };
const TALL: Record<string, number> = { ...Object.fromEntries(LAND_KINDS.map((k) => [k, 130])), landmark: 380, townmark: 200, cathedral: 520, chapel: 220, belltower: 260, colossus: 240, walltower: 200, citygate: 200, tree: 90, townhouse: 160, markethall: 160, oratory: 200, watchtower: 170, smithy: 120 };
/** 区画の縁から、闇に沈み始めるまでの幅。 */
const RIM = 190;
const BIN = 256, BN = Math.ceil(WORLD_W / BIN);

interface Item { key: number; draw: () => void; shadow?: () => void }
interface Placed { p: Prop; i: number; scale: number; margin: number }
export interface View {
  time: number;
  /** 遊びの進み（止めている間は 0）と、実際の時間。 */
  dt: number;
  real: number;
  /** 置く場所を選んでいる時の、置く物の影。 */
  ghost?: { kind: Structure['kind']; x: number; y: number; rot: number; ok: boolean; moving?: Structure } | null;
  /** 建築中に指している施設。射程を置いた後でも見直せる。 */
  inspecting?: Structure | null;
  trace?: import('../game/approach').Incursion;
  /** 触れる物を示す。 */
  hint?: boolean;
  /** 名前や特性を読んでいる敵。数字の場所が重なった時に優先する。 */
  reading?: number;
  /** タイムラプス：主人公と敵を描かず、引いて見る。 */
  scenery?: boolean;
  /** scenery でも、立っている主人公だけは描く（門の番を続ける結末）。 */
  keeper?: boolean;
  /** 遊びの時刻のかわりに見せる暗さと天気。 */
  dark?: number;
  weather?: Weather;
}

/** 得物を持たず、蹄・牙・枝・車輪で打つ者。刃の光を出さない。 */
const BARE = new Set(['eel', 'horse', 'dog', 'cart', 'beetle', 'tree', 'rootheart', 'root', 'bell', 'crow', 'worm', 'werewolf']);
/** 地下の闇の色。壁の材（zone.ts の WALL_*）の照り返しで決まる。どこも同じ紺だと、どの地下か分からない。0 は材を決めていない地下。 */
const CAVE_AIR: readonly RGB[] = [[0.15, 0.16, 0.22], [0.2, 0.165, 0.14], [0.13, 0.18, 0.16], [0.16, 0.175, 0.205], [0.185, 0.18, 0.185], [0.21, 0.16, 0.15], [0.21, 0.145, 0.14], [0.19, 0.18, 0.155]];
// 接近戦で肩や足を白く潰さない。縁と炭の色はそのままに、発光する成分だけ距離で弱める。
const emberGlow = (near: number) => 1 - 0.78 * near;
const underfoot = (h: { x: number; y: number }, x: number, y: number) =>
  Math.max(0, Math.min(1, (58 - Math.hypot(x - h.x, y - h.y)) / 34));

export class Renderer {
  readonly post: Post;
  readonly cam = new Camera();
  private readonly bars = new LifeBars();
  readonly fx = new Effects();
  dpr = 1;
  level: 'high' | 'low' = 'high';
  /** ふつうの攻撃にも、地面の印を出すか（設定）。 */
  allTells = false;
  prof: FrameProf | null = null;
  ground!: Ground;
  private zone!: Zone;
  private zoneAt = -1;
  private readonly prep = new Preparation();
  private readonly overlay: Overlay;
  private clouds = new Clouds();
  private wind = new Wind();
  private readonly smoke = new SmokeField();
  private readonly xray: Xray;
  private readonly sunShadows: SunShadows;
  private viewK = 1;
  private nrmK = 0.5;
  private layerW = 1;
  private layerH = 1;
  private bins: Placed[][] = [];
  private bridges: Bridge[] = [];
  private bridgeParts: BridgePiece[][] = [];
  private lamps: LightSource[] = [];
  private waves: number[] = [];
  private lit: number[] = [];
  private amb: RGB = [0.5, 0.5, 0.5];
  private sun!: SunState;
  private air = { fog: 1, forest: 0, green: 0, haze: 0 };
  private flowKey = '';
  private flowHas = false;
  private sheenKey = '';
  private sheenHas = false;
  private drops: { x: number; y: number }[] = [];
  private flakes: { x: number; y: number; s: number; t: number }[] = [];
  private last = new WeakMap<object, Shown>();
  private frame = 0;
  private dk = 0;
  private lightning = 0;
  private tint: string | null = null;
  private tintHero = false;
  private mark: 'person' | 'dead' | 'plain' | 'eyes' = 'person';
  private bury: number[] | null = null;
  /** 打たれて反る向き（画面の右なら正）。 */
  private recoil = 0;
  private normals = false;
  weather: Weather = 'clear';

  constructor(readonly canvas: HTMLCanvasElement) {
    this.post = Post.create(canvas);
    this.overlay = new Overlay(this.post.scene);
    this.xray = new Xray(this.post);
    this.sunShadows = new SunShadows(this.post, this.cam, this.clouds);
    resetBakes(this.post); clearFigures(); clearFigureShadows();
    // GPU のない環境では、重い層を初めから落とす。
    if (this.post.software) this.level = 'low';
    this.resize();
  }

  resize(w = window.innerWidth, h = window.innerHeight): void {
    this.dpr = Math.min(this.level === 'low' ? 1 : 2, window.devicePixelRatio || 1);
    const c = this.canvas;
    c.width = Math.max(2, Math.round(w * this.dpr)); c.height = Math.max(2, Math.round(h * this.dpr));
    c.style.width = `${w}px`; c.style.height = `${h}px`;
    this.overlay.clear();
    this.ground?.resetStill();
    this.viewK = c.height / (VIEW_REF_H * 2);
    this.nrmK = this.level === 'low' ? 0.5 : Math.min(1, Math.max(0.5, 0.5 / Math.max(this.viewK, 1e-6)));
    this.layerW = Math.ceil(c.width * this.nrmK); this.layerH = Math.ceil(c.height * this.nrmK);
    this.post.resize();
    this.sunShadows.reset(); this.flowKey = this.sheenKey = '';
    this.cam.w = c.width; this.cam.h = c.height; this.cam.fit(h);
  }

  /** 区画が替わった時に、地面と物の置き場を作り直す。 */
  setZone(g: Game): void {
    const z = g.zone;
    this.zoneAt = g.zoneStamp;
    this.zone = z;
    this.prep.refresh(g,true);
    this.ground?.dispose();
    this.ground = new Ground(z, this.post);
    this.sunShadows.reset(); this.flowKey = this.sheenKey = '';
    this.fx.clear(); this.last = new WeakMap();
    this.ground.setSnow(z.snow, z.lights.filter((l) => l.fire).map((l) => ({ x: l.x, y: l.y, r: l.r * 0.4 })));
    this.bins = Array.from({ length: BN * BN }, () => []);
    const add = (p: Prop, i: number): void => { if (p.kind !== 'cliff') this.bins[Math.min(BN - 1, Math.max(0, Math.floor(p.x / BIN))) + Math.min(BN - 1, Math.max(0, Math.floor(p.y / BIN))) * BN].push({ p, i, scale: propScale(p.kind, p.variant), margin: TALL[p.kind] ?? 60 }); };
    z.props.forEach(add); z.decor.forEach(add);
    const { cam, ground } = this, h = g.hero;
    cam.ground = (x, y) => ground.lift.at(x, y);
    cam.liftMax = 60;
    cam.groundMax = (x0, y0, x1, y1) => ground.lift.maxIn(x0, y0, x1, y1);
    cam.jump(h.x, h.y);
    this.air = this.airOf(h.x, h.y);
  }

  /** 画面の点を世界の点にする（CSS ピクセル）。 */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    const c = this.cam, z = c.zoom; c.zoom = z * this.dpr;
    const p = c.toWorld(sx * this.dpr, sy * this.dpr); c.zoom = z;
    return p;
  }
  toCss(x: number, y: number, z = 0): { x: number; y: number } {
    const c = this.cam, k = c.zoom; c.zoom = k * this.dpr;
    const p = c.toScreen(x, y, z); c.zoom = k;
    return { x: p.x / this.dpr, y: p.y / this.dpr };
  }

  sight(g: Game, sx: number, sy: number) {
    if (g.zoneStamp !== this.zoneAt || g.zone !== this.zone) return;
    return pickShot(g, sx * this.dpr, sy * this.dpr, this.xray.figures, this.last);
  }

  private airOf(x: number, y: number): { fog: number; forest: number; green: number; haze: number } {
    const z = this.zone, b = z.terrain.biome[z.cellOf(x, y)];
    if (z.fog) return { fog: z.fog, forest: 0, green: 0.5, haze: 0.2 };
    if (z.indoor) return { fog: 0.5, forest: 0, green: 0, haze: 0.4 };
    return { fog: b === B_SWAMP ? 1.7 : b === B_ASH ? 1.35 : b === B_HIGH ? 0.75 : 1, forest: b === B_FOREST ? 0.3 : b === B_ASH ? 0.15 : 0, green: b === B_SWAMP ? 0.6 : 0, haze: b === B_ASH ? 1 : 0 };
  }

  render(g: Game, v: View): void {
    if (this.zoneAt !== g.zoneStamp || this.zone !== g.zone) this.setZone(g);
    const { post: p, cam, canvas } = this, z = this.zone, ctx = p.scene, W = canvas.width, H = canvas.height, h = g.hero;
    this.prof?.begin();
    const pm = (n: string): void => this.prof?.mark(n);
    this.frame++;
    if (this.frame%16===0) this.prep.refresh(g);
    beginFrame(); beginBakeFrame(); setSnow(z.snow);
    this.dk = v.dark ?? g.dark();
    this.weather = v.weather ?? (z.indoor ? 'clear' : weatherOf(g.seed, g.day, z.snow > 0, g.plan?.day === g.day));
    const dk = this.dk, w = this.weather, dt = v.dt;
    this.fx.step(dt);
    this.lightning = Math.max(0, this.lightning - v.real * 3);
    if (w === 'storm' && dt > 0 && Math.random() < dt * 0.09) this.lightning = this.fx.calm ? 0.3 : 1;
    const want = this.airOf(cam.x, cam.y), ease = Math.min(1, v.real * 0.6);
    for (const k of ['fog', 'forest', 'green', 'haze'] as const) this.air[k] += (want[k] - this.air[k]) * ease;
    this.clouds.step({ seed: g.seed, day: g.day, t: g.time, weather: w }, z.indoor ? 0 : v.real, z.indoor ? 1 : dk, !!v.scenery);
    this.wind.step(w, z.indoor ? 0 : v.real, this.clouds.windDir, g.mechState.squall ?? 0, g.mechState.cross ?? 0, cam.angle, z.indoor || !!v.scenery);

    ctx.begin(p.target('scene', W, H));
    const zoom0 = cam.zoom; cam.zoom = zoom0 * this.dpr;
    const s = this.fx.shake, jit = s * 5, push = s * s * 9;
    const ox = ((Math.random() - 0.5) * jit - Math.cos(this.fx.shakeA) * push) / cam.zoom * this.dpr, oy = ((Math.random() - 0.5) * jit - Math.sin(this.fx.shakeA) * push) / cam.zoom * this.dpr;
    if (s > 0) { cam.x += ox; cam.y += oy; }
    this.clampCam();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c0d0f'; ctx.fillRect(0, 0, W, H);
    this.normals = true;
    p.surfaces.start(p.target('nrm', this.layerW, this.layerH), this.nrmK, ZCODE_R);
    const view = cam.viewRect(120), px = Math.max(1, Math.round(cam.zoom));
    this.collectLights(g, view, v);
    pm('支度');
    this.ground.wantLift = cam.zoom >= 2;
    this.ground.draw(cam.matrix(), view);
    if (this.ground.heightTexture) p.surfaces.lift(this.ground.heightTexture);
    pm('地面');
    this.gatherBridges(view);
    // 止められた踏み込みで先にいる敵まで斬ったように見せない。返しの構えも足元を離れない。
    if (this.fx.plays.length) for (const q of this.fx.plays) {
      if (q.id === 'lunge' && h.act?.pose === 'lunge' && q.t < 0.122 || q.id === 'riposte' && h.act?.pose === 'riposte') {
        q.x = h.x; q.y = h.y;
      }
    }
    this.fx.drawGround(ctx, p.emission, cam, this.nrmK, dk);
    if (g.horde?.siege) wetGround(g, g.horde.siege, this.post.scene, cam, px, v.time);
    traces(g, this.post.scene, this.cam, px);
    this.drawPatches(g, px, v.time);
    if (!v.scenery) drawOmens(ctx, p.emission, cam, this.nrmK, dk, g.tells, { all: this.allTells, glow: this.fx.glow, hidden: (t) => this.veiled(g, t) });
    const site = v.inspecting ?? v.ghost;
    if (site) {
      const [r, gr, b]: Color = ('ok' in site ? site.ok : site.hp > 0) ? [170, 210, 140] : [220, 70, 50];
      fillPoly(ctx, project(cam, circlePts(site.x, site.y, BUILDS[site.kind].r)), px, r, gr, b, 0.3);
    }
    pm('地面の印');
    this.xray.begin(); this.sunShadows.begin();
    this.sun = sunState(cam.angle, dk, w, this.air.forest);
    if (z.indoor) this.sun.k = 0;
    const list = this.collect(g, view, v);
    list.sort((a, b) => a.key - b.key);
    pm('集める');
    if (this.sun.k > 0.02) { for (const d of list) d.shadow?.(); this.sunShadows.draw(ctx, this.sun, this.ground, this.dpr); }
    pm('日の影');
    for (const d of list) d.draw();
    if (g.horde) marshLights(g, this.post.scene, cam, px);
    if (g.horde?.siege) siegeLines(g.horde.siege, this.post.scene, cam, px, v.time);
    if (g.wish && !v.scenery) for (const d of g.drops) {
      if (d.item && fitsWish(d.item, g.wish) && inView(view, d.x, d.y, 30)) {
        const s = cam.toScreen(d.x, d.y, 27 + Math.sin(v.time * 3) * 1.5);
        for (let i = -6; i <= 6; i++) {
          const span = Math.round(4 - Math.abs(i) * 2 / 3);
          ctx.fillStyle = '#171413';
          ctx.fillRect(s.x - (span + 1) * px, s.y + i * px, (3 + 2 * span) * px, px);
          if (Math.abs(i) === 6) continue;
          ctx.fillStyle = '#f8f1ce';
          for (const x of [-span, Math.max(0, span - 1)]) ctx.fillRect(s.x + x * px, s.y + i * px, Math.min(2, 1 + span) * px, px);
        }
      }
    }
    pm('物と人物');
    const sc = this.nrmK;
    p.emission.additive();
    this.drawShots(g); if (!v.scenery) drawBrews(ctx, p.emission, cam, this.nrmK, g, v.time);
    this.fx.drawLights(p.emission, cam, sc, dk);
    this.fx.drawMotes(ctx, p.emission, cam, px, sc, g);
    this.spawnAir(g, v, view);
    this.drawSmoke(g, v, sc);
    this.normals = false;
    p.scene.flush(); p.surfaces.flush();
    this.drawGlows(sc);
    const emisOn = p.emission.draw(p.target('emis', this.layerW, this.layerH));
    pm('効果');
    this.lightMap(z, w);
    const flow = this.flowMap();
    pm('灯り');
    const rainy = w === 'rain' || w === 'storm' ? 1 : 0, vk = Math.min(1, Math.max(0, (dk - 0.4) / 0.2));
    p.render({
      emisOn, dk, time: v.time, mini: v.scenery ? 0.5 : 0, amb: this.amb, lights: this.lit,
      fog: (z.indoor ? 0.4 : FOG[w]) * this.air.fog,
      fogDay: mixRgb(mixRgb(z.snow ? [0.84, 0.86, 0.9] : mixRgb([0.8, 0.78, 0.72], [0.66, 0.68, 0.7], rainy), [0.56, 0.62, 0.52], this.air.green), [0.5, 0.48, 0.46], this.air.haze * 0.7),
      fogMap: fogMap(cam, W, H), flash: Math.max(this.lightning * 0.6, this.fx.flash),
      moon: z.indoor ? 0 : dk * (MOON[w] ?? 0) * (1 - this.air.forest), sun: this.sun.screen, sunK: this.sun.k * SUN_TUNE.face,
      grade: 1 - dk, gradeWarm: z.snow ? 0 : 1, grey: h.dead > 0 && !v.scenery ? Math.min(1, (3 - h.dead) * 1.2) : 0,
      veil: mixRgb([0.77, 0.78, 0.76], [0.27, 0.3, 0.35], vk), veilA: w === 'fog' && !z.indoor ? 0.4 - 0.1 * vk : 0,
      cloud: this.cloudShade(W, H), flow,
      rim: Math.max(3 * this.viewK, 1 / this.nrmK), grainK: Math.min(1, this.viewK),
      foeRim: dk * (z.indoor ? 0.5 : 0.35 + 0.65 * (MOON[w] ?? 0)) * (1 - this.air.forest * 0.5), foeEye: dk,
    }, this.prof ? pm : undefined);
    const top = p.scene;
    top.begin(null, false);
    if (!z.indoor) this.drawWeather(top, w, v.real);
    this.drawRim(top, view);
    // 包囲の直前はもう夜。地面の陰に沈んだ経路や射程を読めるように、建築時の線は夜の明暗を付けた後に描く。
    if (v.inspecting) this.drawGhostRange(g, { ...v.inspecting, ok: v.inspecting.hp > 0 }, px, v.inspecting);
    else if (v.ghost) this.drawGhostRange(g, v.ghost, px, v.ghost.moving);
    if (v.trace) drawApproach(top, cam, px, v.trace, v.trace.arrow && shieldPoint(g,v.trace.arrow,v.ghost));
    if (v.ghost?.ok) this.drawRebound(g, v.ghost, px, v.ghost.moving);
    else if (v.inspecting && v.inspecting.hp > 0) this.drawRebound(g, v.inspecting, px);
    const previous = v.ghost?.moving ?? v.inspecting;
    if (previous) {
      const bank = placement(g, previous)?.bank;
      if (bank) drawImpacts(top, cam, px, bank);
    }
    if (!v.scenery) { this.xray.end(top, dk); this.drawNumbers(this.drawBars(g, top, v.reading), v.reading); }
    top.flush();
    pm('文字の層');
    if (Math.abs(cam.angle - cam.aim()) < 1e-6) bakeIdle(this.level === 'low' ? 2 : 3);
    this.prof?.end();
    if (s > 0) { cam.x -= ox; cam.y -= oy; }
    cam.zoom = zoom0;
  }

  /** 雲の影。戦う相手が影に沈まないよう、濃さを抑える。 */
  private cloudShade(W: number, H: number): ReturnType<Clouds['params']> { const c = this.clouds.params(this.cam, W, H); return { ...c, k: c.k * 0.55 }; }

  /**
   * 区画の縁を、外の闇へ滑らかに沈める。縁に近い入口では、遊ぶ時の寄りでも外が画面に入り、地面が直線で切れて見えるため。
   * 立ち木の梢も一緒に沈むよう、明かりを当てた後の絵に重ねる。
   */
  private drawRim(o: Post['scene'], view: ReturnType<Camera['viewRect']>): void {
    if (view.x0 > RIM && view.y0 > RIM && view.x1 < WORLD_W - RIM && view.y1 < WORLD_H - RIM) return;
    const m = this.cam.matrix(), far = 3000, n = 14;
    o.save(); o.transform(m[0], m[1], m[2], m[3], m[4], m[5]); o.fillStyle = '#05070a';
    // 帯を重ねるほど濃くなる。k 枚重ねた所の透け残りは (1 - a)^k。
    for (let i = 0; i < n; i++) {
      const d = RIM * (1 - i / n); o.globalAlpha = i === n - 1 ? 1 : 0.24;
      const w = WORLD_W - 2 * d, h = WORLD_H - 2 * d;
      o.fillRect(-far, -far, WORLD_W + 2 * far, far + d); o.fillRect(-far, WORLD_H - d, WORLD_W + 2 * far, far + d);
      if (w > 0 && h > 0) { o.fillRect(-far, d, far + d, h); o.fillRect(WORLD_W - d, d, far + d, h); }
    }
    o.restore(); o.globalAlpha = 1;
  }

  /** 世界の外を映さない。 */
  private clampCam(): void {
    const c = this.cam, m = 40;
    c.x = Math.max(m, Math.min(WORLD_W - m, c.x)); c.y = Math.max(m, Math.min(WORLD_H - m, c.y));
  }

  // ───── 物を並べる

  private gatherBridges(view: ReturnType<Camera['viewRect']>): void {
    const z = this.zone, shown: Bridge[] = [], parts: BridgePiece[][] = [];
    for (const b of z.bridges) if (inView(view, b.x, b.y, b.half + 40)) { shown.push(b); parts.push(bridgePieces(b)); }
    for (const ps of parts) for (const q of ps) if (q.part === 'pier') this.model('bridge', q.variant, q.x, q.y, this.cam.angle + q.ang, 0, 1, BRIDGE_SCALE);
    this.bridges = shown; this.bridgeParts = parts;
  }

  private collect(g: Game, view: ReturnType<Camera['viewRect']>, v: View): Item[] {
    const { cam, zone: z } = this, out: Item[] = [], h = g.hero, sun = this.sun;
    let hk = cam.flatY(h.x, h.y);
    if (!v.scenery) for (const t of g.tells) {
      if (!t.safe || t.by !== 'turnkey' || t.t >= t.dur) continue;
      const key = cam.flatY(t.x, t.y), at = cam.toScreen(t.x, t.y);
      const r = 1.06 * t.r * cam.zoom * Math.min(1, 7*t.t, 14*(t.dur - t.t));
      if (r < 2) continue;
      hk = Math.min(hk, key);
      out.push({ key, draw: () => this.xray.revealFloor(at.x, at.y, r, r*SQ) });
    }
    const prefetch = this.frame % 24 === 0 && Math.abs(cam.angle - cam.aim()) < 1e-6;
    for (const ps of this.bridgeParts) for (const q of ps) {
      if (q.part === 'pier') continue;
      let key = cam.flatY(q.x, q.y);
      if (q.part !== 'rail') { const ax = Math.cos(q.ang), ay = Math.sin(q.ang); for (const [l, w] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) key = Math.min(key, cam.flatY(q.x + ax * q.hl * l - ay * q.hw * w, q.y + ay * q.hl * l + ax * q.hw * w)); }
      const a = cam.angle + q.ang;
      out.push({ key, draw: () => this.model('bridge', q.variant, q.x, q.y, a, 0, 1, BRIDGE_SCALE), ...(q.part === 'rail' ? {} : { shadow: () => this.sunShadows.model(sun, 'bridge', q.variant, q.x, q.y, a, 0, 1, BRIDGE_SCALE) }) });
    }
    const B = 400, bx0 = Math.max(0, Math.floor((view.x0 - B) / BIN)), bx1 = Math.min(BN - 1, Math.floor((view.x1 + B) / BIN)), by0 = Math.max(0, Math.floor((view.y0 - B) / BIN)), by1 = Math.min(BN - 1, Math.floor((view.y1 + B) / BIN));
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) for (const q of this.bins[bx + by * BN]) {
      const { p } = q;
      if (p.hidden || !inView(view, p.x, p.y, q.margin)) continue;
      // 前哨の祠は道端の祠と違い、奪い返されると灯が消える。火は手前の蝋燭に合わせる。
      const post = p.kind === 'wayshrine' && p.variant === 1 && g.flags[`post:${z.id}`] === 1;
      const shutter = p.kind === 'cityset' && p.variant === CITYSET.wicket;
      const variant = shutter ? p.variant + Math.max(0, gesture(SURVIVORS.warder, v.time)) : post ? 2 : p.variant;
      this.pushModel(out, p.kind as ModelName, variant, p.x, p.y, p.rot ?? 0, q.scale, p.ruin ?? 0, hk, v.time, prefetch, p.flat);
      if (p.kind === 'lychgate') this.pushGate(out, g, p.x, p.y, p.variant, q.scale, hk, v.time);
      if (post) out.push({ key: cam.flatY(p.x, p.y) + 0.1, draw: () => {
        for (const dx of [-2.5, -0.5, 2.5]) this.flame(p.x + dx * q.scale, p.y + (dx === -0.5 ? 4.5 : 3.5) * q.scale, 2 * q.scale, v.time + dx, dx === -0.5 ? 0.86 : 0.47);
      } });
    }
    for (const p of z.pots) if (inView(view, p.x, p.y, 20)) this.pushModel(out, p.kind as ModelName, p.variant, p.x, p.y, p.rot ?? 0, 1, 0, hk, v.time, prefetch);
    for (const p of g.movingProps) if (inView(view, p.x, p.y, 95)) {
      const name = p.kind as ModelName, scale = propScale(p.kind, p.v);
      // 背負っている物は戦装束と同じ。主人公を隠す壁として透かしたり、足元にもう一つ影を置いたりしない。
      if (p.carried) out.push({ key: cam.flatY(p.x, p.y), draw: () =>
        this.model(name, p.v, p.x, p.y, p.dir + cam.angle, 0, 1, scale, 1, false, 0, p.z ?? 0, true) });
      else this.pushModel(out, name, p.v, p.x, p.y, p.dir, scale, 0, hk, v.time, prefetch, 0, p.z ?? 0);
    }
    this.collectSpots(g, view, out, hk, v);
    if (z.id === 'home') for (const b of g.structs) if (inView(view, b.x, b.y, 170)) this.pushStruct(g, out, b, hk, v.time);
    if (v.ghost) { const q = v.ghost, d = BUILDS[q.kind]; out.push({ key: cam.flatY(q.x, q.y), draw: () => { this.normals = false; this.model(this.structModel(q.kind), fixturePose(g, q.kind, q.moving), q.x, q.y, cam.angle + q.rot - (q.kind === 'ballista' ? Math.PI / 2 : 0), 0, 1, propScale(d.model), q.ok ? 0.75 : 0.35); this.normals = true; } }); }
    if (v.scenery) { if (v.keeper) this.pushFigure(out, h, () => ({ sp: heroShown(g, cam.angle, v.time), scale: 1 }), h.x, h.y, 0, null, 0); return out; }
    for (const ghost of this.fx.fading) {
      const { kind, x, y, heading, t, life } = ghost;
      out.push({ key: cam.flatY(x, y) - 6, draw: () => {
        const s = fallen(kind, heading, t, cam.angle);
        this.mark = 'plain';
        this.sprite(s.sp, x, y, Math.max(0, t - 0.42) * 12, 1 - (t / life) ** 1.7, 0, s.scale);
        this.mark = 'person';
      } });
    }
    for (const b of g.bodies) if (inView(view, b.x, b.y, b.spine ? 135 : 60)) {
      if (b.spine) this.backbone(out,b.spine,false,true);
      const slide = !b.spine && b.rank !== 3 && !GIANTS[b.kind] && b.t < 0.22 ? (1 - b.t / 0.22) ** 2 * 13 : 0, x = b.x - Math.cos(b.dir) * slide, y = b.y - Math.sin(b.dir) * slide;
      out.push({ key: cam.flatY(x, y) - 6, draw: () => { const s = bodyShown(g, b, cam.angle); this.mark = 'plain'; this.sprite(s.sp, x, y, 0, 1, b.t < 0.05 ? 0.9 : 0, s.scale); this.mark = 'person'; } });
    }
    for (const d of g.drops) if (inView(view, d.x, d.y, 40)) out.push({ key: cam.flatY(d.x, d.y), draw: () => this.drop(d, v.time) });
    for (const f of g.foes) if (f.state !== 'dead' && inView(view, f.x, f.y, f.spine ? 135 : 90)) this.pushFoe(g, out, f, v.time);
    for (const {foe:f, opacity} of g.departures) if (inView(view,f.x,f.y,64))
      this.pushFigure(out,f,()=>foeShown(g,f,cam.angle,v.time),f.x,f.y,0,null,0,opacity,false,0,'dead');
    for (const a of g.allies) if (inView(view, a.x, a.y, 60)) this.pushFigure(out, a, () => allyShown(g, a, cam.angle, v.time), a.x, a.y, 0, XRAY_ALLY, 0, a.kind === 'decoy' ? 0.55 : a.kind === 'shade' ? 0.9 : 1);
    for (const q of g.errands.values()) for (const p of q.props) if (p.lift && p.opacity && inView(view,p.x,p.y,62)) {
      if (p.tie) {
        // 長い紐を一枚絵にすると途中で主人公の頭を横切る。束の奥行きに沿って振り分ける。
        const r=p.tie, z=p.height ?? 1;
        const hue:Color=p.kind==='veil' ? [216,202,180] : p.frame===2 ? [226,163,85] : [130,89,59];
        const n=Math.ceil(Math.hypot(r.x-p.x,r.y-p.y)/(p.kind==='sinker'?9:14));
        let x=p.x,y=p.y,w=p.lift;
        for(let i=1;i<=n;i++) {
          const a=x,b=y,c=w,t=i/n;
          const u=x=p.x+(r.x-p.x)*t, v=y=p.y+(r.y-p.y)*t;
          const j=w=Math.max(1,p.lift+(z-p.lift)*t-Math.sin(t*Math.PI)*(p.frame===1?7:2.5));
          out.push({key:cam.flatY((a+u)/2,(b+v)/2)-2, draw:()=>{
            this.stick(a,b,c,u,v,j,[24,16,17],p.opacity*0.75,2.4);
            this.stick(a,b,c,u,v,j,hue,p.opacity*0.92);
            if (p.kind==='sinker' && p.frame) this.stamp(knotCel(),u,v,j,p.frame===2?0.94:0.55);
          }});
        }
      }
      const reflection=p.reflection;
      if(reflection){
        // 重なった時は主人公の輪郭を手前に置く。水面の像に影や遮蔽を追加しない。
        out.push({key:cam.flatY(p.x,p.y)-1,draw:()=>this.sprite(reflectionShown(g,cam.angle,p.dir,reflection),p.x,p.y,0,p.opacity,0,1)});
      }else out.push({ key:cam.flatY(p.x,p.y)+10, draw:()=>this.stamp(nightCel(p,cam.angle),p.x,p.y,p.lift,p.opacity) });
    }
    if (g.company) for(const p of g.company.marks) if(p.lift && inView(view,p.x,p.y,60))
      out.push({ key:cam.flatY(p.x,p.y)+9, draw:()=>this.stamp(trackCel(p.kind,cam.angle+p.dir,p.v),p.x,p.y,p.lift) });
    for (const k of g.kegs) out.push({ key: cam.flatY(k.x, k.y), draw: () => { this.blob(k.x, k.y, 8, 0.4); this.stamp(k.roll ? rollingKeg(cam.angle + k.roll.a, k.roll.d) : kegCel(cam.angle, Math.floor(v.time * 12)), k.x, k.y); } });
    for (const t of g.traps) out.push({ key: cam.flatY(t.x, t.y) - 4, draw: () => {
      if (t.hub && t.hub.life > 0) {
        this.stick(t.x, t.y, 1, t.hub.x, t.hub.y, 1, [50, 32, 18], 0.74, 2);
        this.stick(t.x, t.y, 2, t.hub.x, t.hub.y, 2, [202, 166, 112], 0.89);
      }
      this.stamp(trapCel(t.look, t.r, Math.min(1, t.t / 0.35), t.t >= WAX_TIME, Math.floor(t.t * 8)), t.x, t.y);
    } });
    const { teeth, cloud } = g.relics.archery;
    for (const { f, t } of teeth) out.push({ key: cam.flatY(f.x, f.y) + 8, draw: () => {
      this.stamp(fangCel(t), f.x, f.y, f.z + 5, Math.min(1, t * 2.25));
    } });
    if (cloud) {
      const { x, y } = cloud.f ?? cloud.origin;
      out.push({ key: cam.flatY(x, y) - cloud.r, draw: () => this.stamp(showers(cloud.r, v.time), x, y, 0, 0.77) });
    }
    this.pushPatches(g, out, v.time);
    this.pushWorn(g, out, v.time);
    for (const o of g.orbs) {
      if (o.watch && o.still) {
        const { x, y } = o.still, z = o.watch.target ? 5 : 1;
        out.push({ key: cam.flatY(x, y), draw: () => {
          this.blob(x, y, 12, 0.37);
          this.stamp(candleStand(cam.angle, v.time, !!o.watch?.ready), x, y, z, Math.min(1, (o.life - o.t) * 2));
        } });
      }
      for (let i = 0; i < o.n; i++) {
        if (o.fuel[i] <= 0) continue;
        const { x, y } = lampAt(g, o, i);
        out.push({ key: cam.flatY(x, y), draw: () => {
          this.blob(x, y, 4, 0.3);
          const alpha = Math.min(1,(o.life-o.t)*2);
          if (o.satellite) this.stamp(sideCup((o.heading ?? g.hero.aim) + cam.angle,i,v.time),x,y,13,alpha);
          else this.stamp(lanternCel(o.hit.type, Math.floor(v.time * 8) + i), x, y, 13, alpha * (0.6 + o.fuel[i]*0.08));
        } });
      }
    }
    const rope = g.relics.rites.rope;
    if (rope) {
      const { victims } = rope;
      for (let i = 1; i < victims.length; i++) {
        const a = victims[i - 1], b = victims[i], low = rope.next > 0 ? 17 : 9;
        if (!g.zone.sees(a.x, a.y, b.x, b.y)) continue;
        out.push({ key: cam.flatY((a.x + b.x) / 2, (a.y + b.y) / 2) - 6, draw: () => {
          for (const f of [a, b]) {
            const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
            this.stick(f.x, f.y, 17, x, y, low, [41, 27, 15], 0.81, 2);
            this.stick(f.x, f.y, 18, x, y, low + 1, rope.pulls > 1 ? [189, 151, 94] : [169, 96, 62], 0.82);
          }
        } });
      }
    }
    for (const q of this.fx.plays) if (q.s.air && inView(view, q.x, q.y, q.r + 60)) out.push({ key: cam.flatY(q.x + Math.cos(q.a) * (q.s.ahead ?? 0), q.y + Math.sin(q.a) * (q.s.ahead ?? 0)) + (q.s.front ?? 0) + (q.id.startsWith('hit:') ? 12 : 0), draw: () => this.fx.drawAir(q, this.post.scene, this.post.emission, cam, this.nrmK, this.dk) });
    {
      const z0 = h.z + (g.mechState.aboard ? 6 : 0), blink = h.ghost > 0 && h.act?.kind === 'dodge';
      if (z.id === 'candlehouse' && g.mechState.wax > 0) {
        const wick = z.lights[g.mechState.torch];
        const { x, y, z: tip } = wick, wax = g.mechState.wax, cup = tip - 4 - wax * 0.46;
        out.push({ key: cam.flatY(x, y), draw: () => {
          const dx = Math.cos(cam.angle), dy = -Math.sin(cam.angle);
          this.stick(h.x, h.y, cup + 2, x, y, cup, [73, 44, 22], 1, 2);
          this.stick(x, y, cup, x, y, tip - 2, [122, 75, 32], 1, 4);
          this.stick(x, y, cup + 1, x, y, tip - 2, [255, 226, 151], 1, 2.4);
          this.stick(x - 2 * dx, y - 2 * dy, tip - 3, x - 2 * dx, y - 2 * dy, Math.max(cup, tip - 7), [232, 192, 116]);
          this.stick(x - 3 * dx, y - 3 * dy, cup - 1, x + 3 * dx, y + 3 * dy, cup - 1, [61, 34, 16], 1, 3);
          this.stick(x - 4 * dx, y - 4 * dy, cup, x + 4 * dx, y + 4 * dy, cup, [195, 123, 58], 1, 1.6);
          this.stick(x, y, tip - 2, x, y, tip + 1, [59, 28, 16]);
          this.flame(x, y, tip, v.time * 0.7, 0.49 + Math.min(wax, 9) * 0.021);
        } });
      }
      this.pushFigure(out, h, () => ({ sp: heroShown(g, cam.angle, v.time), scale: 1 }), h.x, h.y, z0, XRAY_HERO, h.hurtT > 0 ? Math.min(1, h.hurtT / 0.2) : 0, blink ? 0.72 : 1, true, h.wet);
      const s = h.statuses;
      if (h.dead <= 0 && (s.rot > 0 || s.burn > 0 || s.root > 0)) {
        // 盾と刃先が見えるよう、火は腰の脇、腐敗は反対の肩に寄せる。
        const { x,y } = h;
        out.push({ key: cam.flatY(x,y) + 0.42, draw: () => {
          if (s.rot > 0) this.stamp(carrion(v.time), x,y,z0+21, Math.min(1,s.rot*8), -6);
          if (s.burn > 0) this.flame(x+6*Math.cos(cam.angle),y-6*Math.sin(cam.angle),z0+11,v.time*1.45,Math.min(0.48, s.burn*4));
          if (s.root > 0) this.stamp(ankleIron(h.r), x,y, z0, Math.min(1,s.root*8));
        } });
      }
    }
    return out;
  }

  private pushModel(out: Item[], name: ModelName, v: number, x: number, y: number, rot: number, scale: number, ruin: number, hk: number, time: number, prefetch: boolean, flat = 0, z = 0): void {
    const { cam, sun } = this, angle = cam.angle + rot, key = cam.flatY(x, y) - flat, flex = FLEX[name] ?? 0;
    const see = !flat && key > hk && HIDES.has(name);
    if (prefetch) { const st = (Math.PI * 2) / ANGLE_STEPS; for (const d of [-2, 2]) prefetchBaked(name, v, angle + d * st, ruin, 1, scale); }
    out.push({ key, draw: () => this.model(name, v, x, y, angle, ruin, 1, scale, 1, see, flex && !this.wind.still ? this.wind.lean(x, y, flex) : 0, z), ...(name === 'tuft' || name === 'stones' || name === 'bonebits' ? {} : { shadow: () => this.sunShadows.model(sun, name, v, x, y, angle, ruin, 1, scale) }) });
    if (name === 'brazier' && ruin < 0.5) out.push({ key: key + 0.1, draw: () => this.flame(x, y, BRAZIER_FIRE_Z[v] ?? 11, time + x, v === 1 ? 2 : 1.25) });
  }

  private pushGate(out: Item[], g: Game, x: number, y: number, home: number, scale: number, hk: number, time: number): void {
    // 両所とも南北に通る。近くでは屋根を透かし、台と通路、弔った数を見せる。
    const { cam, sun } = this, key = cam.flatY(x, y), angle = cam.angle;
    const cut = (Math.hypot(g.hero.x - x, g.hero.y - y) - 67) / 43;
    out.push({ key: key + 0.1, draw: () => {
      if (!home) {
        for (let i = 0; i < 5; i++) if (!g.flags['chapel/snuff' + i]) {
          this.flame(x + (i % 2 ? 1.5 : -1.5) * scale, y + (5 * i - 9.5) * scale, 9 * scale, time + i, 0.87);
        }
        return;
      }
      this.model('keepsake', ORIGINS[g.origin].look, x, y + 7 * scale, angle, 0, 1, scale, 1, key > hk, 0, 6 * scale);
      LANDS.forEach(({ lord }, i) => {
        const wax = !!g.flags['buried:' + lord];
        if (!wax && !g.flags['bound:' + lord]) return;
        const px = x + (i % 2 ? 16.5 : -16.5) * scale, py = y + (i < 2 ? -4.5 : 4.5) * scale;
        this.model('votive', +wax, px, py, angle, 0, 1, scale, 1, key > hk, 0, 12 * scale);
        if (wax) this.flame(px, py, 17.3 * scale, time + i, 0.95);
      });
    } });
    out.push({ key: key + 0.2, draw: () => {
      if (cut > 0) this.model('lychroof', home, x, y, angle, 0, 1, scale, Math.min(1, cut), key > hk);
    }, shadow: () => this.sunShadows.model(sun, 'lychroof', home, x, y, angle, 0, 1, scale) });
  }

  private collectSpots(g: Game, view: ReturnType<Camera['viewRect']>, out: Item[], hk: number, v: View): void {
    const { cam, zone: z } = this, h = g.hero;
    for (const s of z.spots) {
      if (!inView(view, s.x, s.y, 90)) continue;
      const shown = spotShown(g, s), used = !!g.flags[`${z.id}/${s.id}`];
      if (s.kind === 'npc') {
        if (!shown || s.data === 'warder' || (z.id === 'home' && g.horde && s.data !== 'lookout')) continue;
        const near = Math.hypot(h.x - s.x, h.y - s.y) < 70, a = near ? Math.atan2(h.y - s.y, h.x - s.x) : 1.2 + (s.x % 7) * 0.2;
        this.pushFigure(out, s, () => ({ sp: npcShown(s.data ?? s.id, a, cam.angle, v.time), scale: 1 }), s.x, s.y, 0, XRAY_ALLY, 0);
        continue;
      }
      const look = spotLook(g, s, shown, used);
      if (!look) continue;
      const [m, lv, rot] = look, variant = m === 'chest' && used ? lv + 2 : lv;
      if (s.kind === 'altar') {
        this.pushModel(out, 'offering', variant, s.x, s.y - ALTAR_STEP, rot, propScale(m, variant), 0, hk, v.time, false, 0, ALTAR_TOP);
        continue;
      }
      this.pushModel(out, m as ModelName, variant, s.x, s.y, rot, propScale(m, variant), 0, hk, v.time, false);
      // 鋳場の鐘。取り付けた舌だけ揺らし、返せない間は徐々に振幅を落とす。
      if (z.id === 'foundry' && s.id === 'strike') {
        const t = g.tick - g.mechState.peal, left = g.mechState.silent;
        const swing = left > 0 ? (0.18 + 0.71 * Math.exp(-t / 196)) * Math.min(1, left) * Math.sin(1.35 + t * 0.133) : 0;
        const dx = 16 * Math.sin(swing), bottom = 23 - 18 * Math.cos(swing);
        // 鐘口より奥へ。横へ振れた舌が青銅の手前を横切らないようにする。
        out.push({ key: cam.flatY(s.x, s.y) - 0.15, draw: () => {
          this.stick(s.x, s.y, 21, s.x + dx, s.y, bottom, [43, 30, 18], 1, 3.2);
          this.stick(s.x + dx, s.y, bottom - 1, s.x + dx, s.y, bottom + 2, [61, 34, 20], 1, 6);
          this.stick(s.x + dx - 1, s.y, bottom + 1, s.x + dx, s.y, bottom + 2, left > 0 ? [227, 120, 55] : [208, 164, 96], 1, 4.5);
        } });
      }
      if (used && s.kind === 'light' && m === 'pyre') out.push({ key: cam.flatY(s.x, s.y) + 0.2, draw: () => {
        for (const dx of [-9, 9, 0]) this.flame(s.x + dx, s.y + 5, dx ? 12 : 21, v.time + dx, dx ? 1.47 : 2.12);
      } });
    }
    if (z.id === 'cathedral') for (let i = 0; i < 3; i++) {
      if (!g.flags['cathedral/seat' + i]) continue;
      const p = z.mark('seat' + i);
      if (!inView(view, p.x, p.y, 90)) continue;
      this.pushModel(out, 'relic', [16, 11, 1][i], p.x, p.y, 2 * i, 1.5, 0, hk, v.time, false);
      if (!g.flags['cathedral/spent' + i] && !g.flags['slain:firstkeeper']) out.push({ key: cam.flatY(p.x, p.y) + 0.3, draw: () => this.flame(p.x, p.y, 7, v.time, 1.3) });
    }
    if (z.id === 'home' && z.marks.has('lamp')) {
      const l = z.mark('lamp'), k = g.horde ? Math.max(0.3, g.horde.hp / g.horde.max) : 1;
      this.pushModel(out, 'holylamp', 0, l.x, l.y, 0, 1.5, 0, hk, v.time, false);
      out.push({ key: cam.flatY(l.x, l.y) + 0.2, draw: () => this.flame(l.x, l.y, 22, v.time, 1.2 + k) });
    }
  }

  private structModel(k: Structure['kind']): ModelName { return BUILDS[k].model as ModelName; }
  private pushStruct(g: Game, out: Item[], b: Structure, hk: number, time: number): void {
    const { cam } = this, d = BUILDS[b.kind], name = this.structModel(b.kind), scale = propScale(d.model), key = cam.flatY(b.x, b.y);
    const v = fixturePose(g, b.kind, b);
    const ruin = b.hp <= 0 ? 1 : Math.max(0, 0.9 - b.hp / b.max) * 0.95, shake = b.hitT > 0 ? Math.sin(time * 90) * 1.2 * Math.min(1, b.hitT * 6) : 0;
    const angle = cam.angle + (b.kind === 'ballista' ? (b.heading ?? b.rot) - Math.PI / 2 : b.rot);
    out.push({ key, draw: () => this.model(name, v, b.x + shake, b.y, angle, Math.round(ruin * 4) / 4, 1, scale, 1, key > hk && HIDES.has(name)), shadow: () => this.sunShadows.model(this.sun, name, v, b.x, b.y, angle, Math.round(ruin * 4) / 4, 1, scale) });
    if (b.hp > 0 && (b.kind === 'brazier' || b.kind === 'holylamp' || b.kind === 'firepot')) out.push({ key: key + 0.1, draw: () => this.flame(b.x, b.y, b.kind === 'holylamp' ? 22 : b.kind === 'firepot' ? fireHeight(g) : 11, time + b.id, b.kind === 'brazier' ? 1.3 : 0.8) });
    if (b.hp > 0 && b.kind === 'tower') {
      const a = watchFire(b);
      out.push({ key, draw: () => this.flame(a.x, a.y, a.z, time * 0.83 + b.id, 0.62) });
      this.pushFigure(out, b, () => ({ sp: watchman(b, cam.angle, time), scale: 0.92 }), b.x, b.y, 75, null, 0);
    }
  }

  private backbone(out: Item[], joints: Vertebra[], live: boolean, down: boolean, rise = 1): void {
    const { cam } = this;
    for (let i=joints.length-1; i>=0; i--) {
      const p=joints[i], k=down ? -10 : -3, hot=live && i>=3 && i<=5;
      if (rise<(i+1)/(joints.length+1)) continue;
      out.push({ key:cam.flatY(p.x,p.y)+k, draw:()=>{
        if (!down) this.blob(p.x,p.y,p.r+1,0.33);
        this.stamp(eelCel(p.r,cam.angle+p.a,hot,down,i===joints.length-1),p.x,p.y,down?0:p.lift);
      } });
    }
  }

  private censer(out: Item[], f: Foe, x: number, y: number, pose: Swing): void {
    const cam = this.cam, t = f.poseT - f.poseHit;
    const { left: a, right: b, end: [u, v, h] } = censerAt(pose, t, x, y, f.heading, cam.angle, f.censer);
    // 二本を束ねる環を手の少し先に置く。長い部分は弛みを付け、奥行き順に敵や主人公と重ねる。
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2;
    const len = Math.hypot(u - mx, v - my, h + 11 - mz);
    const k = Math.min(0.47, 11 / Math.max(1, len));
    const ox = mx + (u - mx) * k, oy = my + (v - my) * k, oz = mz + (h + 11 - mz) * k - 3;
    out.push({ key: cam.flatY(mx, my), draw: () => {
      for (const p of [a, b]) {
        this.stick(...p, ox, oy, oz, [50, 34, 25], 1, 2.5);
        this.stick(...p, ox, oy, oz, [181, 134, 67]);
      }
    } });
    const n = Math.max(2, Math.round(len / 6)), bend = 2 + 8 * Math.min(1, 42 / Math.max(1, len));
    let px = ox, py = oy, pz = oz;
    for (let i = 1; i <= n; i++) {
      const q = i / n;
      const X = ox + (u - ox) * q, Y = oy + (v - oy) * q, Z = oz + (h + 11 - oz) * q - bend * 4 * q * (1 - q);
      const sx = px, sy = py, sz = pz;
      out.push({ key: cam.flatY(X, Y), draw: () => {
        this.stick(sx, sy, sz, X, Y, Z, [46, 31, 28], 1, i % 2 ? 2.7 : 3.5);
        this.stick(sx, sy, sz, X, Y, Z, i % 2 ? [204, 157, 96] : [129, 87, 45], 1, i % 2 ? 1 : 1.7);
      } });
      px = X; py = Y; pz = Z;
    }
    out.push({ key: cam.flatY(u, v) + 1, draw: () => {
      this.blob(u, v, 9, Math.min(0.43, 7 / h));
      this.stamp(censerCel(f.heading + cam.angle + (v - y) * 0.034 + (u - x) * 0.026), u, v, h);
    } });
  }

  private pushFoe(g: Game, out: Item[], f: Foe, time: number): void {
    const { cam } = this;
    if (f.spine && !f.hidden) this.backbone(out,f.spine,f.cds.live>0,false,f.state==='rise'?f.poseT/f.poseDur:1);
    if (f.hidden) { out.push({ key: cam.flatY(f.x, f.y) - 4, draw: () => { const s = Math.sin(time * 12 + f.id); this.disc(f.x + s * 2, f.y, 11 + s, [70, 56, 42], 0.55); this.disc(f.x - s * 2, f.y - 2, 7, [96, 78, 58], 0.6); } }); if (Math.random() < 0.3) this.fx.on({ k: 'dirt', x: f.x, y: f.y }, g); return; }
    const kick = f.hitT > 0 ? f.hitT * (GIANTS[f.kind] ? 6 : 16) : 0, x = f.x + Math.cos(f.hitDir) * kick, y = f.y + Math.sin(f.hitDir) * kick;
    const bob = f.kind === 'wraith' || f.boss === 'lampkeeper' || f.boss === 'stargazer' || f.boss === 'fallenstar' || f.boss === 'nurse' ? 3 + Math.sin(time * 2.6 + f.id) * 2 : 0;
    this.pushFigure(out, f, () => foeShown(g, f, cam.angle, time), x, y, f.z + bob, XRAY_FOE, f.hitT > 0 ? f.hitT / 0.16 : 0, 1, false, 0, 'dead');
    if (f.kind === 'shrinebearer' && f.state === 'act' && hasCenser(f.pose)) this.censer(out, f, x, y, f.pose);
    if (f.kind === 'penitent' && f.state === 'act' && f.pose === 'chain') {
      const t = f.poseT - f.poseHit;
      if (t >= 0 && t < FLAIL_TIME) {
        const id = 'chain:penitent', s = STRIKES[id], a = f.heading;
        const play = { id, s, x, y, z: f.z, a, r: Math.round(f.scale * PENITENT_REACH), t, q: 0, dye: '', k: 1 };
        out.push({
          key: cam.flatY(x + 20 * Math.cos(a), y + 20 * Math.sin(a)),
          draw: () => this.fx.drawAir(play, this.post.scene, this.post.emission, cam, this.nrmK, this.dk),
        });
      }
    }
    if (f.regiment && f.hp > 0) {
      // 旗の切れ端を二軍の肩に結ぶ。敵の構えに掛けないよう、手と反対へ垂らす。
      const home = f.regiment === 'post', d = f.heading + (home ? -1.39 : 1.39);
      const sx = x + Math.cos(d) * 8, sy = y + Math.sin(d) * 8, z = f.z + f.scale * (f.kind === 'pavise' ? 24 : 28);
      const flutter = f.moving ? 4 + 1.7 * Math.sin(f.walk * 2.3) : 1;
      const tx = sx - Math.cos(f.heading) * flutter, ty = sy - Math.sin(f.heading) * flutter;
      out.push({ key: cam.flatY(sx, sy), draw: () => {
        this.stick(sx, sy, z, tx, ty, z - 10, home ? [164, 50, 33] : [65, 112, 152], 1, 3);
        this.stick(sx, sy, z - 2, sx, sy, z - 3, [219, 189, 128], 1, 3);
      } });
    }
    if (GIANTS[f.kind] && !f.loosed && (f.cds.expose > 0 || f.state === 'stagger')) {
      const p = joint(f);
      out.push({ key: cam.flatY(x, y) + 0.5, draw: () => {
        const shown = this.last.get(f);
        if (shown?.frame === this.frame) {
          const s = cam.toScreen(p.x, p.y, p.z);
          shown.seam = { ...p, sx: s.x, sy: s.y };
        }
        // 弛んだ継ぎ目からだけ、二度明滅する火の粉が漏れる。
        const k = 0.67 + Math.cos(f.poseT * 13) * 0.27;
        this.stick(p.x, p.y, p.z - 2, p.x, p.y, p.z + 4, [115, 42, 23], k, 5);
        this.stick(p.x, p.y, p.z, p.x, p.y, p.z + 5, [254, 203, 114], k, 2);
      } });
    }
    if (f.cds.shelter > 0 || f.cds.fed > 0) {
      const z = f.cds.shelter > 0 ? f.z + 23 : 6;
      out.push({ key: cam.flatY(x, y) + 0.6, draw: () => {
        this.stick(x, y, z - 3, x, y, z + 2, f.cds.shelter > 0 ? [222, 195, 121] : [173, 51, 30], 0.9, 2.5);
        if (f.cds.shelter > 0) this.stick(x - 3, y, z, x + 3, y, z, [222, 195, 121], 0.93, 1.6);
      } });
    }
    // 体の影に使う絵を基準に高さを決める。炎や振り上げた刃の軌跡に蠅を飛ばさない。
    if (f.cds.incised>0 && g.flag('v.switch')) out.push({key:cam.flatY(x,y)+0.31, draw:()=>{
      this.stamp(notch(cam.angle+f.heading+Math.PI,f.r,f.cds.incised),x,y,f.z,Math.min(1,f.cds.incised*4));
    }});
    if (g.works.stitch===f.id && g.buffed('stitch')) {
      const z=f.z+Math.min(25,f.r+3);
      out.push({key:cam.flatY(x,y)+0.6, draw:()=>this.stamp(needleMark(g.hero.buffs.stitch,needsNeedle(g)),x,y,z,1,Math.min(28,f.r+7))});
    }
    if (f.bleedT > 0 || f.rotT > 0 || f.oil > 0 || f.cds.hallow > 0) out.push({ key: cam.flatY(x, y) + 0.4, draw: () => {
      const last = this.last.get(f);
      if (!last) return;
      const sp = last.sp.body ?? last.sp, t = time + 0.37 * f.id;
      const high = Math.min(sp.ay * last.scale, GIANTS[f.kind]?.height ?? 28 * f.scale);
      const z = last.z + deckLift(this.bridges, x, y);
      const side = Math.min(7, f.r * 0.52);
      if (f.bleedT > 0) this.stamp(bloodDrop(t, f.moving), x, y, z + Math.min(13, high * 0.38), 1, -side);
      if (f.oil > 0) this.stamp(tar(t), x, y, z + high * 0.59, 1, side - 1);
      if (f.rotT > 0) this.stamp(carrion(t), x, y, z + high * 0.66, 1, -side);
      if (f.cds.hallow > 0) this.stamp(sealCel(), x, y, z + high * 0.48);
    } });
    if (f.burnT > 0) out.push({ key: cam.flatY(x, y) + 0.3, draw: () => { this.flame(x - 4 * f.scale, y, 7 * f.scale + f.z, time * 1.3 + f.id, 0.64 * f.scale); this.flame(x + 5 * f.scale, y, 12 * f.scale + f.z, time * 1.5 + f.id * 2, 0.47 * f.scale); } });
    if (f.root > 0 && f.cds.fetter>0) out.push({ key:cam.flatY(x,y)+0.32, draw:() =>
      this.stamp(ankleIron(f.r),x,y,0,Math.min(1,f.root*6)) });
    else if (f.root > 0) out.push({ key: cam.flatY(x, y) + 0.3, draw: () => { for (let i = 0; i < 5; i++) { const a = i * 1.26 + f.id; this.stick(f.x + Math.cos(a) * f.r * 1.3, f.y + Math.sin(a) * f.r * 1.3, 0, f.x + Math.cos(a) * f.r * 0.5, f.y + Math.sin(a) * f.r * 0.5, 12, [92, 72, 48]); } } });
    const bill = g.works.bounty === f.id; if (bill) out.push({ key: cam.flatY(x, y) + 0.4, draw: () => this.stamp(billCel(Math.floor(time * 5)), f.x, f.y, (f.rank === 2 ? 64 : 51) * f.scale + f.z) });
    if (f.cds.gong > 0) {
      out.push({ key: cam.flatY(x, y) + 0.4, draw: () => this.stamp(gongCel(f.cds.gong), f.x, f.y, (f.rank === 2 ? 64 : 51) * f.scale + f.z + (bill ? 17 : 0)) });
    } else if (f.mark > 0 && !bill) { // 体力の棒と名前の上に置き、どちらも隠さない
      const old = this.marks.get(f), type = old && f.mark <= old.t ? old.type : this.fx.wounds.get(f.id) ?? 'blunt'; this.marks.set(f, { t: f.mark, type });
      out.push({ key: cam.flatY(x, y) + 0.4, draw: () => this.stamp(f.cds.revealed > 0 ? eyeCel(f.cds.revealed) : markCel(type, Math.floor(time * 5)), f.x, f.y, (f.rank === 2 ? 64 : 51) * f.scale + f.z) });
    }
    // 打つ直前の刃の光。ふつうの一打は、これと構えと音で読ませる。
    const left = f.poseHit - f.poseT; if (f.state === 'act' && f.poseHit > 0 && left > -0.02 && left < 0.24 && f.pose !== 'walk') out.push({ key: cam.flatY(x, y) + 20, draw: () => { const l = this.last.get(f), t = l?.sp.tip, cue = cueOf(f.kind, !!l?.sp.armed && !BARE.has(f.kind), f.pose), k = Math.floor(((0.24 - left) / 0.26) * 5); if (LOW_CUE.has(cue)) { const b = cue === 'kickoff' ? 14 * f.scale : 0; this.stamp(glintCel(k, cue), x - Math.cos(f.heading) * b, y - Math.sin(f.heading) * b, f.z); } else if (l && t) this.stamp(glintCel(k, cue), x, y, f.z, 1, t[0] * l.scale, t[1] * l.scale); } });
  }

  private pushFigure(out: Item[], owner: object, get: () => { sp: Sprite; scale: number; sink?: number }, x: number, y: number, z: number, tint: string | null, flash: number, alpha = 1, hero = false, wade = 0, mark: 'person' | 'dead' = 'person'): void {
    const { cam } = this, deck = deckLift(this.bridges, x, y);
    out.push({
      key: cam.flatY(x, y),
      draw: () => {
        const s = get();
        const shown: Shown = { sp: s.sp, scale: s.scale, frame: this.frame, x, y, z };
        if (tint === XRAY_FOE) shown.chest = woundHeight(owner as Foe);
        this.last.set(owner, shown);
        this.footShadow(owner, x, y, z, deck, 6.5 * s.scale, s.sink ?? 0);
        this.tint = tint; this.tintHero = hero; this.mark = mark; this.xray.owner = owner;
        const hd = (owner as { hitDir?: number }).hitDir; this.recoil = hd === undefined ? (hero ? -1 : 0) : Math.cos(hd + cam.angle) >= 0 ? 1 : -1;
        const wet = wade || this.zone.wade(x, y);
        if (s.sink || (wet > 0.04 && z <= 0))
          shown.waterline = this.sunk(s.sp, x, y, deck, s.sink ?? Math.round(wet * 8), alpha, flash, s.scale, !s.sink);
        else this.sprite(s.sp, x, y, z + deck, alpha, flash, s.scale);
        this.tint = null; this.tintHero = false; this.mark = 'person';
      },
      shadow: () => { const c = this.last.get(owner); if (c && c.frame >= this.frame - 1 && z < 3 && this.zone.wade(x, y) < 0.04) this.sunShadows.figure(this.sun, c.sp, x, y, deck, c.scale); },
    });
  }

  // ───── 描く

  private model(name: ModelName, v: number, x: number, y: number, angle: number, ruin: number, cut: number, scale: number, alpha = 1, see = false, lean = 0, z = 0, carried = false): void {
    const b = getBaked(name, v, angle, ruin, cut, scale), { cam, post } = this, s = cam.toScreen(x, y, z), k = cam.zoom, ctx = post.scene;
    const dx = Math.round(s.x - b.ax * k), dy = Math.round(s.y - b.ay * k), dw = b.sw * k, dh = b.sh * k, sl = Math.abs(lean) * dh;
    if (dx + dw + sl < 0 || dy + dh < 0 || dx - sl > ctx.canvas.width || dy > ctx.canvas.height) return;
    const edge = cam.buryEdge(x, y, z, Math.max(s.x - dx, dx + dw - s.x) + sl);
    if (!carried && alpha >= 0.5 && this.normals) this.xray.occlude(b, dx, dy, dw, dh, lean, s.y, edge);
    if (edge) this.clip(edge);
    if (lean) { ctx.save(); ctx.transform(1, 0, -lean, 1, lean * s.y, 0); post.surfaces.lean = lean; post.surfaces.base = s.y; }
    if (see && this.xray.covers(dx, dy, dw, dh, lean, s.y)) {
      if (this.normals) this.xray.holed(b, dx, dy, dw, dh, alpha, lean, s.y, 'normal');
      this.xray.holed(b, dx, dy, dw, dh, alpha, lean, s.y, ctx);
    } else {
      if (this.normals && alpha >= 0.5) post.surfaces.draw(b, dx, dy, dw, dh, 'normal');
      if (alpha < 1) ctx.globalAlpha = alpha;
      b.color.draw(ctx, b.sx, b.sy, b.sw, b.sh, dx, dy, dw, dh);
      if (alpha < 1) ctx.globalAlpha = 1;
    }
    if (lean) { post.surfaces.lean = 0; ctx.restore(); }
    if (edge) this.unclip();
  }
  private clip(edge: number[]): void { const p = edgeRegion(edge, -1e5, 0, 0), c = this.post.scene; c.save(); c.clip(p); if (this.normals) this.post.surfaces.clips.push(p); }
  private unclip(): void { if (this.normals) this.post.surfaces.clips.pop(); this.post.scene.restore(); }

  private sprite(sp: Sprite, x: number, y: number, z: number, alpha: number, flash: number, scale: number): void {
    const { cam } = this, k = cam.zoom * scale, s = cam.toScreen(x, y, z), edge = cam.buryEdge(x, y, z, Math.max(sp.ax, sp.tile.width - sp.ax) * k);
    if (edge) { this.bury = edge; this.clip(edge); }
    this.put(sp, s.x, s.y, k, alpha, flash);
    if (edge) { this.unclip(); this.bury = null; }
  }
  private put(sp: Sprite, sx: number, sy: number, k: number, alpha: number, flash: number): void {
    // 打たれた体は、足を残して打たれた向きへ反る（白く塗らずに、効いたことを見せる）。
    const bend = flash > 0.05 ? this.recoil * flash * flash * 0.34 : 0;
    if (bend) { const c = this.post.scene; c.save(); c.transform(1, 0, -bend, 1, bend * sy, 0); this.post.surfaces.lean = bend; this.post.surfaces.base = sy; }
    this.putStill(sp, sx, sy, k, alpha);
    if (bend) { this.post.scene.restore(); this.post.surfaces.lean = 0; }
  }
  private putStill(sp: Sprite, sx: number, sy: number, k: number, alpha: number): void {
    const { post } = this, ctx = post.scene, t = sp.tile, dx = Math.round(sx - sp.ax * k), dy = Math.round(sy - sp.ay * k), w = t.width * k, h = t.height * k;
    if (dx + w < 0 || dy + h < 0 || dx > ctx.canvas.width || dy > ctx.canvas.height) return;
    if (this.normals && alpha >= 0.5) post.surfaces.draw(t, dx, dy, w, h, 'normal', this.mark);
    if (alpha < 1) ctx.globalAlpha = alpha;
    ctx.figure(t, dx, dy, w, h);
    if (this.tint) this.xray.figure(t, this.tint, this.tintHero, alpha, dx, dy, w, h, this.bury, post.surfaces.lean, sy);
    if (this.tintHero) { const b = sp.body ?? sp; this.xray.parts.push({ src: b.tile, dx: dx + (sp.ax - b.ax) * k, dy: dy + (sp.ay - b.ay) * k, dw: b.tile.width * k, dh: b.tile.height * k, lean: post.surfaces.lean, by: sy }); }
    ctx.globalAlpha = 1;
  }
  /** 土や水に沈んだ体：地面の線より下を切る。水なら、下も薄く透かす。 */
  private sunk(sp: Sprite, x: number, y: number, deck: number, sink: number, alpha: number, flash: number, scale: number, water: boolean): number {
    const { cam, post } = this, s = cam.toScreen(x, y, deck), k = cam.zoom * scale, edge = [-1e4, Math.round(s.y - (water ? 2 * k : 0)), 1e4, Math.round(s.y - (water ? 2 * k : 0))];
    const top = edgeRegion(edge, -1e5, 0, 0), ctx = post.scene;
    ctx.save(); ctx.clip(top); post.surfaces.clips.push(top);
    this.put(sp, s.x, s.y + sink * k, k, alpha, flash);
    post.surfaces.clips.pop(); ctx.restore();
    if (!water) return edge[1];
    const low = edgeRegion(edge, 1e5, 0, 0), t = this.tint, hero = this.tintHero, n = this.normals;
    this.tint = null; this.tintHero = false; this.normals = false;
    ctx.save(); ctx.clip(low); this.put(sp, s.x, s.y + sink * k, k, alpha * 0.28, 0); ctx.restore();
    this.tint = t; this.tintHero = hero; this.normals = n;
    return edge[1];
    const q = Math.max(1, Math.round(cam.zoom)), r = Math.round(7 * k);
    ctx.fillStyle = 'rgba(196,212,208,0.45)';
    for (let i = -r; i <= r; i += q) { const u = i / r; if (Math.abs(u) > 0.25 && Math.abs(u) < 0.45) continue; ctx.fillRect(Math.round(s.x) + i, edge[1] + Math.round((Math.sqrt(1 - u * u) * r * 0.28) / q) * q, q, q); }
  }

  /** 足元の影：昼は日の影が出る分だけ丸い影を薄め、夜は近い火から離れる向きに影を伸ばす。 */
  private footShadow(owner: object, x: number, y: number, z: number, deck: number, r: number, sink: number): void {
    const { cam } = this, ctx = this.post.scene;
    if (cam.buried(x, y, deck) > 1) return;
    const s = cam.toScreen(x, y, deck), c = this.last.get(owner)!, k = cam.zoom, wet = this.zone.wade(x, y) > 0.04;
    let lit = this.sun.k > 0.02 && !wet && !sink ? Math.min(1, this.sun.k / 0.35) : 0;
    if (lit > 0 && this.sunShadows.clouded) lit *= 1 - this.clouds.coverAt(s.x, s.y);
    if (this.dk > 0.2 && !wet && !sink && z < 3) {
      let n = 0;
      for (const l of this.lamps) {
        if (!l.fire || l.person) continue;
        const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy);
        if (d < 4 || d > l.r * 0.8 || n >= 2) continue;
        n++;
        const a = (1 - d / (l.r * 0.8)) * this.dk, q = Math.max(1, Math.round((0.7 + d / l.r) / 0.4)) * 0.4, fa = cam.angle + Math.round(Math.atan2(dy, dx) / (Math.PI / 8)) * (Math.PI / 8), sh = figureShadow(c.sp, Math.cos(fa) * q, Math.sin(fa) * q * SQ), kz = k * c.scale;
        ctx.globalAlpha = Math.min(0.5, 0.6 * a);
        sh.tile.draw(ctx, Math.round(s.x - sh.ax * kz), Math.round(s.y - sh.ay * kz), sh.tile.width * kz, sh.tile.height * kz);
        lit = Math.max(lit, Math.min(1, a * 1.5));
      }
    }
    const a = (wet ? 0.1 : 0.34) * (1 - lit) * (z > 0 ? 0.75 : 1);
    if (a > 0.01) { const t = dotEllipse(r, r * SQ); ctx.globalAlpha = a; t.draw(ctx, Math.round(s.x - (t.width / 2) * k), Math.round(s.y - (t.height / 2) * k), t.width * k, t.height * k); }
    ctx.globalAlpha = 1;
  }

  private flame(x: number, y: number, z: number, t: number, size: number): void {
    const { cam } = this, s = cam.toScreen(x, y, z), ctx = this.post.scene, q = Math.max(1, Math.round(cam.zoom)), e = this.post.emission, sc = this.nrmK;
    if (s.x < -40 || s.y < -40 || s.x > ctx.canvas.width + 40 || s.y > ctx.canvas.height + 60) return;
    const n = Math.max(2, Math.round(3 * size));
    for (let i = -n; i <= n; i++) {
      const w = 1 - Math.abs(i) / (n + 1), f = Math.sin(t * 9 + i * 1.7) * 0.5 + Math.sin(t * 15.7 + i * 2.9) * 0.3 + 0.7, h = Math.max(1, Math.round((2 + f * 6) * w * size)), X = Math.round(s.x / q) * q + i * q, Y = Math.round(s.y / q) * q;
      ctx.fillStyle = 'rgba(196,84,34,0.85)'; ctx.fillRect(X, Y - h * q, q, h * q);
      if (h > 2) { ctx.fillStyle = 'rgba(240,170,72,0.9)'; ctx.fillRect(X, Y - Math.round(h * 0.66) * q, q, Math.round(h * 0.66) * q); }
      if (h > 4) { ctx.fillStyle = 'rgba(252,226,156,0.95)'; ctx.fillRect(X, Y - Math.round(h * 0.34) * q, q, Math.round(h * 0.34) * q); }
      e.rect(X * sc, (Y - h * q) * sc, q * sc, h * q * sc, [255, 176, 84], 0.55);
    }
  }
  private disc(x: number, y: number, r: number, c: Color, a: number): void { fillPoly(this.post.scene, project(this.cam, circlePts(x, y, r)), Math.max(1, Math.round(this.cam.zoom)), c[0], c[1], c[2], a); }
  /** 太さ一ピクセルの棒（矢・槍・縄）。 */
  private stick(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: Color, a = 1, thick = 1): void {
    const { cam } = this, p = cam.toScreen(x0, y0, z0), q = cam.toScreen(x1, y1, z1), ctx = this.post.scene, u = Math.max(1, Math.round(cam.zoom)), n = Math.max(1, Math.round(Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) / u));
    for (let i = 0; i <= n; i++) ctx.dot(Math.round((p.x + ((q.x - p.x) * i) / n) / u) * u, Math.round((p.y + ((q.y - p.y) * i) / n) / u) * u, u * thick, c[0] / 255, c[1] / 255, c[2] / 255, a);
  }

  /** 落とし物。拾える物だけが淡い光を持つ（設計書「見た目と音」）。 */
  private drop(d: Game['drops'][number], time: number): void {
    const { cam } = this, ctx = this.post.scene, q = Math.max(1, Math.round(cam.zoom)), hop = d.t < 0.4 ? Math.sin((d.t / 0.4) * Math.PI) * 14 : 0;
    const glint = (c: Color, a: number, r: number): void => { const s = cam.toScreen(d.x, d.y, 4 + hop); this.post.emission.halo(s.x * this.nrmK, s.y * this.nrmK, r * cam.zoom * this.nrmK, c as unknown as number[], a, [0, 0, 0], a * 0.3); };
    const beam = (c: Color, h: number, a: number): void => { const s = cam.toScreen(d.x, d.y, 2); for (let i = 0; i < h; i += 2) { ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${(a * (1 - i / h) * (0.8 + 0.2 * Math.sin(time * 5 - i * 0.2))).toFixed(3)})`; ctx.fillRect(Math.round(s.x / q) * q - q, s.y - (i + 2) * cam.zoom, q * 2, 2 * cam.zoom + 1); } };
    if (d.orb) {
      const s = cam.toScreen(d.x, d.y, 5 + hop + Math.sin(time * 4 + d.id) * 1.5), c: Color = d.orb === 'hp' ? [206, 62, 50] : [132, 176, 84];
      for (const [dx, dy, w, h] of [[-2, -1, 4, 2], [-1, -2, 2, 4]] as const) { ctx.fillStyle = `rgb(${c.join(',')})`; ctx.fillRect(s.x + dx * q, s.y + dy * q, w * q, h * q); }
      ctx.fillStyle = 'rgba(255,240,220,0.9)'; ctx.fillRect(s.x - q, s.y - q, q, q);
      glint(c, 0.5, 9); return;
    }
    if (d.mat) { const v = { iron: 0, wood: 2, stone: 3, dust: 4 }[d.mat]; if (d.mat === 'dust') { const s = cam.toScreen(d.x, d.y, 2 + hop); for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#b9b6ac' : '#87857e'; ctx.fillRect(s.x + ((i * 7) % 5 - 2) * q, s.y - (i % 3) * q, q, q); } } else this.model('drop', v, d.x, d.y, cam.angle, 0, 1, 1); glint([200, 200, 186], 0.16 + 0.08 * Math.sin(time * 3 + d.id), 8); return; }
    if (d.item) {
      const c = RANK_RGB[d.item.rank];
      this.model('drop', 5, d.x, d.y, cam.angle + d.id, 0, 1, 1);
      const light = Math.min(1, 0.1 + Math.max(0, d.t - 0.16) * 3.3);
      glint(c, (0.23 + d.item.rank * 0.11) * light, 8 + d.item.rank * 4);
      if (d.item.rank > 0) beam(c, (22 + d.item.rank * 20) * light, 0.28 + d.item.rank * 0.11);
      // 並に細工があれば短い銀糸。逸品の三つ目は、目を凝らさなくても二股で分かる。
      if (rareFind(d.item)) {
        for (const v of [-1, 1]) {
          const k = cam.angle, a = 0.67 + Math.sin(time * 4 + d.id) * 0.16;
          this.stick(d.x, d.y, 5, d.x + Math.cos(k) * v * 6, d.y - Math.sin(k) * v * 6, 20, d.item.rank ? c : [196, 213, 234], a);
        }
      }
      return;
    }
    if (d.key === 'lost') { this.model('relic', 9, d.x, d.y, cam.angle, 0, 1, 1); glint([255, 220, 150], 0.6, 16); beam([255, 220, 150], 60, 0.4); } else glint([210, 214, 230], 0.45 + 0.2 * Math.sin(time * 2), 18);
  }

  /** 印を付けた一打の種類。印の絵を選ぶためだけに、見た目の側で覚える。 */
  private marks = new WeakMap<Foe, { t: number; type: string }>();
  /** ox, oy は絵のずれ（画素）、gain は発光する画素の明るさ。 */
  private stamp(c: Cel | null, x: number, y: number, z = 0, a = 1, ox = 0, oy = 0, gain = 1): void {
    if (!c) return;
    const s = this.cam.toScreen(x, y, z);
    put(this.post.scene, this.post.emission, c, s.x + ox * this.cam.zoom, s.y + oy * this.cam.zoom, this.cam.zoom, this.nrmK, a, this.fx.glow ? (0.2 + 0.8 * this.dk) * gain : 0);
  }
  private drawPatches(g: Game, px: number, time: number): void {
    const { cam } = this, ctx = this.post.scene;
    for (const q of g.errands.values()) for (const p of q.props)
      if (!p.lift && p.opacity && Math.hypot(g.hero.x-p.x,g.hero.y-p.y)<1050)
        this.stamp(nightCel(p,cam.angle),p.x,p.y,0,p.opacity);
    if (g.company && Math.hypot(g.company.sight.x-g.hero.x,g.company.sight.y-g.hero.y)<1100) {
      const c=g.company;
      for (const p of c.traces) this.stamp(trackCel(p.kind,cam.angle+p.dir,p.v),p.x,p.y,0,0.86);
      for (const {a,b,z,iron} of c.cords) {
        const x=(a.x+b.x)*0.5, y=(a.y+b.y)*0.5;
        for (const p of [a,b]) {
          if (iron) {
            this.stick(p.x,p.y,11,x,y,z,[20,18,23],1,3);
            const n=Math.ceil(Math.hypot(p.x-x,p.y-y)/4);
            for (let i=0;i<n;i++) {
              const t=i/n, end=(i+0.72)/n;
              this.stick(p.x+(x-p.x)*t,p.y+(y-p.y)*t,12+(z-11)*t,
                p.x+(x-p.x)*end,p.y+(y-p.y)*end,12+(z-11)*end,i%2?[126,128,123]:[205,198,173],0.88,1);
            }
            continue;
          }
          this.stick(p.x,p.y,z+2,x,y,z,[34,23,15],1,2);
          this.stick(p.x,p.y,z+3,x,y,z+1,[204,172,107],0.88);
        }
      }
      for (const p of c.marks) if(!p.lift)this.stamp(trackCel(p.kind,cam.angle+p.dir,p.v),p.x,p.y);
      if (c.leader.kind==='pavise' && c.leader.hp>0) {
        for (const q of c.group) if (q.waiting && q.hp>0) {
          this.stick(c.leader.x,c.leader.y,4,q.x,q.y,3,[48,37,23],0.93,2);
          this.stick(c.leader.x,c.leader.y,5,q.x,q.y,4,[197,155,98],0.8);
        }
      }
    }
    if (g.zone.id === 'chapeldeep') for (let i = 0; i < 11; i++) {
      const p = g.zone.mark('oil' + i);
      if (!g.flags['chapeldeep/ash' + i] && Math.hypot(p.x - g.hero.x, p.y - g.hero.y) < 728) {
        this.stamp(patchCel('oil', 78, i, time, 1, false), p.x, p.y);
      }
    }
    for (const p of g.patches) {
      if (p.chime?.folded || p.chime && p.follow) continue;
      const life = Math.min(1, p.t * 5) * Math.min(1, (p.life - p.t) * 2);
      if (p.molt) this.stamp(castOff(p.molt.dir+cam.angle,p.t,!!p.hit.burn,!!p.hit.rot),p.x,p.y,0,Math.min(1,(p.life-p.t)*3));
      else if (p.furrow !== undefined) this.stamp(furrow(cam.angle + p.furrow, time + p.id, p.kind === 'fire'), p.x, p.y, 0, Math.min(1, life + 0.15));
      else {
        const glow = p.kind === 'fire' ? emberGlow(underfoot(g.hero, p.x, p.y)) : 1;
        this.stamp(patchCel(p.kind, p.r, p.id, time, life, hazardous(p)), p.x, p.y, 0, 1, 0, 0, glow);
      }
      if (p.kind === 'rot' && Math.random() < 0.06) this.fx.fume(p.x, p.y, 2, 1, [120, 136, 62], p.r * 0.8);
    }
    const { hooves, pool, still, hook } = g.relics.keeps;
    if (hook) {
      // 岩床の上では弛みを暗く。足がかかる時だけ交互に節の上端を見せる。
      const h = g.hero, a = Math.min(1, hook.t * 6);
      const dx = h.x - hook.x, dy = h.y - hook.y, length = Math.hypot(dx, dy);
      const n = Math.max(5, Math.ceil(length / 5.4));
      let x = hook.x, y = hook.y, z = 8;
      for (let i = 1; i <= n; i++) {
        const t = i / n, bow = Math.sin(t * Math.PI);
        const u = hook.x + dx * t + (hook.taut ? 0 : 7 * bow);
        const v = hook.y + dy * t + (hook.taut ? 0 : 8 * bow);
        const w = Math.max(0.5, 8 + t * 3 - (hook.taut ? 4.6 : 13) * bow);
        this.stick(x, y, z, u, v, w, [29, 22, 19], a, i % 2 ? 3.7 : 2.7);
        const gap = i % 2 ? 0.13 : 0.22;
        this.stick(x + (u - x) * gap, y + (v - y) * gap, z + 1,
          u - (u - x) * gap, v - (v - y) * gap, w + 1, !hook.taut ? [119, 92, 70] :
            length > 165 ? [235, 110, 56] : i % 2 ? [230, 196, 132] : [147, 133, 111], a, i % 2 ? 1.84 : 1.12);
        x = u; y = v; z = w;
      }
      this.stamp(hookCel(hook.taut), hook.x, hook.y, 0, a);
    }
    if (pool) this.stamp(tideCel(pool.t), pool.x, pool.y, 0, Math.min(0.89, pool.t * 10, (0.81 - pool.t) * 6));
    for (const q of hooves) this.stamp(shoeCel(cam.angle + q.a, q.t, q.left), q.x, q.y, 0, Math.min(1, (0.73 - q.t) * 3));
    if (still) {
      for (let i = 0; i < 60; i++) {
        const a = i * Math.PI / 30, x = Math.sin(a), y = -Math.cos(a), d = i % 5 ? 255 : 243;
        this.stick(still.x + x * d, still.y + y * d, 2, still.x + x * 260, still.y + y * 260, 2, i < 60 * still.t / 1.5 ? [228, 190, 116] : [77, 76, 79], Math.min(still.t * 3, 0.84), i % 5 ? 1 : 2);
      }
    }
    for (const q of g.relics.hearth.rings) {
      const r = bandRadius(q.age, q.scale) - 9, alpha = Math.min(1, q.age * 12, (0.82 - q.age) * 7);
      for (let i = 0; i < 22; i++) {
        const a = i * Math.PI / 11 + q.age, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r;
        if (g.zone.blocksShot(x, y) || !g.zone.sees(q.x, q.y, x, y)) continue;
        this.stick(x, y, 1, q.x + Math.cos(a + 0.18) * r, q.y + Math.sin(a + 0.18) * r, 1, [173, 68, 20], alpha, 2);
        this.stamp(fireCel(i, Math.floor(time * 13) + i, i % 3 === 1 ? 12 : 7), x, y, 1, alpha);
      }
    }
    // 油は光が細く揺れる黒い帯。実際に火のつく所までで途切れる。
    const { pit } = g.relics.earth;
    if (pit) this.stamp(pitCel(pit.r, pit.t), pit.x, pit.y, 0, Math.min(0.94, pit.t * 5));
    const { chain, bell } = g.relics.iron;
    if (chain) this.stamp(ironRing(true, 72, chain.t), chain.x, chain.y, 0, Math.min(1, (1.68 - chain.t) * 6));
    if (bell) this.stamp(ironRing(false, bell.r, bell.t), bell.x, bell.y, 0, 0.68);
    for (const q of g.relics.alchemy.mandibles) if (q.phase < 0 && (q.ready || q.pad.tide)) {
      const k = Math.min(1, q.pad.t * 9, (q.pad.life - q.pad.t) * 4);
      this.stamp(mandible(cam.angle + q.a, q.phase, q.ready), q.x, q.y, 0, k * (q.ready ? 1 : 0.58));
    }
    const { fuses, burning } = g.relics.alchemy;
    for (const list of [fuses, burning]) for (const q of list) {
      const first = 'first' in q ? Number(q.first) : -1;
      const a = first >= 0 ? 0.9 : Math.min(1, q.t * 3);
      for (let i = 0; i < q.n; i++) {
        const left = Math.abs(first - i) * 0.024 - q.t;
        if (first >= 0 && left < -0.03) continue;
        const x = q.x + i * q.dx, y = q.y + i * q.dy, w = 0.2 * Math.sin(1.46 * i + time);
        this.stick(x, y, 0, x + q.dx, y + q.dy, 0, [33, 20, 16], a * 0.85, 3 + i % 4);
        if (first >= 0 && left < 0.044) this.stick(x, y, 1, x + q.dx, y + q.dy, 6, [255, 204, 114], 0.87, 2.6);
        this.stick(x, y, 1, x + q.dx, y + q.dy, 1, [133, 74, 30], a * 0.72, 2);
        this.stick(x + q.dy * w, y - q.dx * w, 1, x + q.dx * 0.67 + q.dy * w, y + q.dy * 0.67 - q.dx * w, 1, [245, 187, 96], a * (i % 3 ? 0.53 : 0.95));
      }
    }
    // 二本を結ぶ糸はたわんで見える。先に刺した杭は、まだ糸がない間も目印になる。
    const peg = (x: number, y: number, a: number) => {
      this.stick(x, y, 0, x, y, 12, [63, 42, 20], a, 3);
      this.stick(x, y, 9, x, y, 12, [230, 201, 151], a, 2);
    };
    for (const w of g.hitches) if (w.pin) peg(w.pin.x, w.pin.y, Math.min(1, w.t * 4));
    for (const w of g.wires) {
      const x = (w.x + w.bx) / 2, y = (w.y + w.by) / 2, a = Math.min(1, w.t * 2);
      for (const [u, v] of [[w.x, w.y], [w.bx, w.by]]) {
        peg(u, v, a);
        this.stick(u, v, 7, x, y, 1, [49, 26, 15], a, 2);
        this.stick(u, v, 8, x, y, 2, [228, 181, 113], a);
      }
    }
    // どこへ戻るかを、使える時間だけ足元に残す。敵の予兆は必ずこの上に描く。
    const w = g.works, h = g.hero, b = h.buffs;
    if (b.anchored>0 && g.flag('v.anchored') && h.dead<=0)
      this.stamp(planted(w.impulse),h.x,h.y,0,Math.min(1,b.anchored*5));
    if (b.conduit > 0 && g.flag('v.conduit')) {
      this.stamp(filamentEye(time), w.lightX,w.lightY,0,Math.min(1,b.conduit*3));
    }
    if (b.emberTrail > 0 && w.coalBlade === g.gear.weapon?.id && g.flag('v.trail'))
      this.stamp(firesteel(time, cam.angle+w.coalDir), w.coalX, w.coalY, 0, Math.min(1,b.emberTrail*3));
    if (b.retort > 1e-6 && h.dead <= 0) this.stamp(shieldRim(h.aim + cam.angle, b.retort), h.x, h.y, 0, 0.9);
    if (b.pursuit > 0 && (!h.act || h.act.fired)) {
      const step = pursuitStep(g);
      if (step) this.stamp(spur(h.aim + cam.angle), h.x + Math.cos(h.aim)*step, h.y + Math.sin(h.aim)*step, 0, Math.min(1, b.pursuit*6));
    }
    if (b.bellrope > 0 && g.flag('v.bellrope'))
      this.stamp(bellCord(!!w.ringOut, cam.angle), w.ringX, w.ringY, 0, Math.min(0.84, b.bellrope*2));
    if (b.kindled > 0 && g.flag('v.brand'))
      this.stamp(liveCoals(time), w.kindX, w.kindY, 0, Math.min(1, b.kindled*3));
    if (g.wisps.length && g.flag('v.exchange')) for (const p of g.wisps)
      this.stamp(lastBreath(time - p.t*0.08), p.x, p.y, 0, Math.min(1, p.t*2.5));
    if (b.rewind > 0 && g.flag('v.rewind') && Math.hypot(w.rewindX-h.x,w.rewindY-h.y)<165)
      this.stamp(heels(cam.angle + (w.rewindDir ?? 0)), w.rewindX, w.rewindY, 0, Math.min(1, b.rewind*5));
    for (const k in g.toggles) this.stamp(shroudCel(g.toggles[k].r, Math.floor(time * 8)), g.hero.x, g.hero.y);
    if (g.recall > 0) { const k = 1 - g.recall / RECALL_TIME; strokePoly(ctx, project(cam, arcPts(g.hero.x, g.hero.y, 0, 22, 6.28 * k)), px, 220, 226, 240, 0.8, 0, false); }
  }
  /** 主人公がまとっている物：護りの枠と、穢れの衣の裾。体の手前と奥に分けて挟む。 */
  private pushWorn(g: Game, out: Item[], time: number): void {
    const h = g.hero, key = this.cam.flatY(h.x, h.y), f = Math.floor(time * 8); if (h.dead > 0) return;
    const { spines, lamp } = g.works;
    const p = g.braced;
    if (p) out.push({ key: this.cam.flatY(p.x, p.y), draw: () => {
      this.blob(p.x,p.y,7,0.28);
      this.stamp(guardPoint(this.cam.angle+p.dir, p.life),p.x,p.y,0,Math.min(1,0.36+p.life*6));
    } });
    if (spines && g.flag('v.spines')) out.push({ key: key - 0.4, draw: () => this.stamp(quills(spines, this.cam.angle + h.aim), h.x, h.y, h.z) });
    if (lamp && g.flag('v.rearguard')) out.push({ key: key + 0.45, draw: () => this.stamp(watchlight(lamp), h.x, h.y, h.z) });
    if (h.ward>0 && !this.fx.plays.some(p=>p.id==='aegis' || p.id==='panes' || p.id==='tallow')) {
      const {tallow,glass}=g.works;
      for (const s of [-1,1]) out.push({ key:key+s*0.6, draw:()=>{
        const frame = tallow ? candleGuard(s>0,f,Math.min(h.ward/tallow,h.wardT*1.5)) : (glass?glassCel:wardCel)(s>0,f);
        this.stamp(frame,h.x,h.y,h.z);
      } });
    }
    if (Object.keys(g.toggles).length) out.push({ key: key + 0.5, draw: () => this.stamp(hemCel(f), h.x, h.y, h.z) });
  }
  /** 残る物のうち、人の背丈にかかる絵：炎・煙・据えた鐘。奥行きの順に並べる。 */
  private pushPatches(g: Game, out: Item[], time: number): void {
    const { cam } = this;
    // 視点に沿って横幅と奥行きを測る。拡大率を変えても、主人公の手前の煙や火だけが低くなる。
    const h = g.hero, hy = cam.flatY(h.x, h.y), u = Math.cos(cam.angle), v = Math.sin(cam.angle);
    const veil = (x: number, y: number): boolean => {
      const dx = x-h.x, dy = y-h.y, depth = dx*v + dy*u;
      return depth > 0 && depth < 54 && Math.abs(dx*u - dy*v) < 29;
    };
    const frame = Math.floor(time * 10);
    const { ribs, paths, twin } = g.relics.dead;
    if (ribs) for (const side of [-1, 1]) out.push({ key: hy + side, draw: () => {
      this.stamp(ribsCel(ribs.n, side > 0, frame), h.x, h.y, h.z, Math.min(1, 0.42 + ribs.life));
    } });
    if (g.toggles.shroud?.hp === 0) out.push({ key: hy + 1, draw: () => {
      this.stamp(funeralCel('winding', frame), h.x, h.y, h.z, 0.76);
    } });
    for (const a of g.allies) {
      if (a.role === 'king' && !paths.some(p => p.heir === a && p.age * 1.45 < p.life)) out.push({ key: cam.flatY(a.x, a.y) + 1, draw: () => {
        this.stamp(funeralCel('diadem', frame), a.x, a.y, 31 + Math.sin(4 * time));
      } });
      if (a === twin?.a || a.quarry) out.push({ key: cam.flatY(a.x, a.y) + 1, draw: () => {
        this.stamp(funeralCel(a.quarry ? 'wing' : 'veil', frame), a.x, a.y, 1, a.quarry ? 0.74 : 0.94);
      } });
    }
    for (const q of paths) {
      const { from, kind } = q, to = q.heir ?? q.to, t = q.age / q.life, k = Math.min(1, t * 1.45);
      const x = from.x + (to.x - from.x) * k, y = from.y + (to.y - from.y) * k;
      const z = (kind === 'inherit' ? 31 : kind === 'charnel' ? 4 : 12) + Math.sin(k * Math.PI) * 13;
      out.push({ key: cam.flatY(x, y) + 1, draw: () => {
        const col: Color = kind === 'inherit' ? [240, 190, 99] : kind === 'trade' ? [62, 45, 84] : kind === 'pall' ? [210, 202, 174] : [189, 76, 40];
        const tail = Math.max(0, k - 0.45);
        this.stick(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail, z - 8, x, y, z, col, (kind === 'trade' ? 0.52 : 0.85) * (1 - t), kind === 'trade' ? 3 : 2);
        if (kind !== 'inherit' || k < 1) this.stamp(funeralCel(kind === 'charnel' ? 'key' : kind === 'inherit' ? 'diadem' : kind === 'trade' ? 'veil' : 'winding', frame), x, y, z, Math.min(1, (1 - t) * 2));
      } });
    }
    const mill = g.relics.iron.mill;
    if (mill) out.push({ key: cam.flatY(mill.x, mill.y), draw: () => {
      const fade = Math.min(1, mill.life*5, mill.age*25);
      this.blob(mill.x, mill.y, 10, 0.32*fade);
      this.stamp(millCel(cam.angle + mill.a, mill.arc), mill.x, mill.y, mill.speed > 20 ? 0.6*Math.abs(Math.sin(3*mill.arc)) : 0, fade);
    } });
    const { dog, still, skep } = g.relics.keeps;
    if (skep) out.push({ key: cam.flatY(skep.x, skep.y), draw: () => {
      this.blob(skep.x, skep.y, 11, 0.28);
      this.stamp(skepCel(skep.brood, time), skep.x, skep.y, 0, Math.min(1, skep.t * 6));
    } });
    if (dog) out.push({ key: cam.flatY(dog.x, dog.y), draw: () => {
      this.blob(dog.x, dog.y, 13, 0.27);
      this.stamp(mastiffCel(cam.angle + dog.a, dog.t, dog.stop), dog.x, dog.y, 1, Math.min(0.94, 6 * (0.56 - dog.t)));
    } });
    if (still) out.push({ key: cam.flatY(still.x, still.y) + 3, draw: () => {
      this.stamp(sandCel(still.t), still.x, still.y, 50, Math.min(1, still.t * 8));
    } });
    const { wicks, tracks } = g.relics.hearth;
    for (const q of wicks) out.push({ key: cam.flatY(q.x, q.y) + 2, draw: () => {
      this.stamp(flyCel('nightlight', 'fire', 0, time), q.x, q.y, 17 + Math.sin(time * 7), Math.min(1, q.life * 4));
    } });
    for (const q of tracks) out.push({ key: cam.flatY(q.x, q.y) + 1, draw: () => {
      this.stamp(flyCel('backfire', 'fire', q.a + cam.angle, q.t), q.x, q.y, 3, Math.min(1, (0.27 - q.t) * 9));
    } });
    const { biers, mirror } = g.relics.retinue;
    for (const b of biers) if (b.age >= 0) out.push({ key: cam.flatY(b.x, b.y) - 2, draw: () => {
      this.blob(b.x, b.y, 16, 0.29);
      this.stamp(bierCel(cam.angle + b.a, b.spent), b.x, b.y, 5 + 1.4 * Math.sin(b.age * 17), veil(b.x, b.y) ? 0.52 : 0.91);
    } });
    if (mirror) {
      const a = shieldFacing(h), x = h.x - 23 * Math.cos(a), y = h.y - 23 * Math.sin(a);
      out.push({ key: cam.flatY(x, y), draw: () => {
        this.stamp(mirrorCel(a + cam.angle, time), x, y, h.z + 15, Math.min(1, mirror.t * 2) * (veil(x, y) ? 0.64 : 0.98));
      } });
    }
    if (g.gear.weapon?.unique === 'pricetag' && g.relics.tolls && g.buffed('credit')) {
      out.push({ key: hy + 5, draw: () => this.stamp(coinCel(g.relics.tolls), h.x, h.y, h.z + 39) });
    }
    const { bell, tongue, shoes, splints } = g.relics.iron;
    if (bell) out.push({ key: cam.flatY(bell.x, bell.y) + 2, draw: () => {
      this.stamp(ironCel('judge', time), bell.x, bell.y, 45 + 12 * bell.t, 0.92);
    } });
    if (tongue) {
      const d = tongue.d, u = Math.cos(tongue.a), v = Math.sin(tongue.a), x = tongue.x + d * u, y = tongue.y + d * v;
      const rise = Math.max(0, 1 - d / 46);
      out.push({ key: cam.flatY(x, y) + 0.4 - 2 * rise, draw: () => {
        this.blob(x, y, 14, 0.5);
        if (rise) {
          for (const s of [-1, 1]) {
            this.stick(x - 10, y + s * 14, 1, x + 10, y + s * 14, 1, [231, 175, 70], 0.81 * rise, 1.4);
            this.stick(x + s * 14, y - 10, 1, x + s * 14, y + 10, 1, [231, 175, 70], 0.81 * rise, 1.4);
          }
        }
        if (d > 6) {
          const tail = (tongue.coming ? 1 : -1) * Math.min(d, 24);
          this.stick(x, y, 25 + tongue.z, x + u * tail, y + v * tail, 35 + tongue.z, [143, 106, 44], 0.74, 2);
          this.stick(x, y, 7 + tongue.z, x + u * tail, y + v * tail, 7 + tongue.z, [230, 188, 117], 0.52, 1);
        }
        this.stamp(ironCel('tongue', time, cam.angle + tongue.a), x, y, 4 + 47 * rise + tongue.z, d ? 1 : 0.90);
      } });
    }
    if (shoes?.steps === 3) out.push({ key: hy + 10, draw: () => this.stamp(ironCel('hot', time, cam.angle + h.heading), h.x, h.y, h.z) });
    for (let i = 0; i < splints.length; i++) {
      const a = time * 3 + i * (2 * Math.PI / 3), x = h.x + Math.cos(a) * 19, y = h.y + Math.sin(a) * 19;
      out.push({ key: cam.flatY(x, y), draw: () => this.stamp(ironCel('marrow', time), x, y, 12 + Math.sin(a * 2) * 3, Math.min(1, splints[i] * 2)) });
    }
    const { mask, leeches, mandibles } = g.relics.alchemy;
    for (const q of mandibles) if (q.phase >= 0) out.push({ key: cam.flatY(q.x, q.y) + 15, draw: () => {
      this.stamp(mandible(cam.angle + q.a, q.phase, true), q.x, q.y, 0, Math.min(1, (0.43 - q.phase) * 8));
    } });
    if (mask) out.push({ key: cam.flatY(mask.x, mask.y) + 9, draw: () => {
      this.stamp(sieve(time, mask.taken), mask.x, mask.y, 28, (mask.taken ? 0.99 : 0.72) * Math.min(1, mask.t * 4));
    } });
    for (const q of leeches) out.push({ key: cam.flatY(q.x, q.y) + 16, draw: () => {
      const dead = q.host.state === 'dead', j = dead ? 0 : q.host.r * 0.76;
      this.stamp(leech(q.t), q.x + Math.cos(cam.angle) * j, q.y - Math.sin(cam.angle) * j, dead ? 3 : q.host.z + 15, Math.min(1, (6 - q.t) * 3));
    } });
    const { lamps, cup, peal, seal, beam, thorns } = g.relics.prayers;
    if (thorns?.store) {
      const n = Math.min(6, Math.ceil(6 * thorns.store / (thorns.store + 2 * thorns.left)));
      out.push({ key: hy + 19, draw: () => this.stamp(prayerCel('briar', time, cam.angle, n), h.x, h.y, h.z + 3) });
    }
    if (seal) {
      const angle = Math.atan2(g.lastIntent.ay - seal.y, g.lastIntent.ax - seal.x);
      out.push({ key: cam.flatY(seal.x, seal.y) + 21, draw: () => this.stamp(prayerCel('finger', time, angle + cam.angle), seal.x, seal.y, 0, Math.min(1, seal.life * 3)) });
    }
    if (beam) {
      const { x, y, a, life, r } = beam, k = life / 0.35;
      const dx = r * Math.cos(a), dy = r * Math.sin(a);
      out.push({ key: cam.flatY(x + dx * 0.5, y + dy * 0.5) + 28, draw: () => {
        this.stick(x, y, 8, x + dx, y + dy, 8, [239, 184, 80], k, k > 0.62 ? 2 : 1);
        this.stick(x, y, 9, x + dx, y + dy, 9, [255, 250, 222], k);
        for (let j = 0; j < r; j += 16) this.stick(x + dx * j / r, y + dy * j / r, 8, x + dx * j / r, y + dy * j / r, 8 + 21 * (1 - k), [252, 227, 166], k);
      } });
    }
    if (cup) {
      const p = cup.carrier ?? h;
      out.push({ key: cam.flatY(p.x, p.y) + 1, draw: () =>
        this.stamp(prayerCel('cup', time, 0, cup.left), p.x, p.y, p.z + (cup.carrier ? (GIANTS[cup.carrier.kind]?.height ?? 36) + 6 : 25), Math.min(1, cup.life * 3), cup.carrier ? 0 : -17) });
    }
    if (peal) for (let i = 0; i < peal.count; i++) {
      const a = 6.283 * i / 5 + 0.37 * peal.life, x = peal.x + Math.cos(a) * peal.r, y = peal.y + Math.sin(a) * peal.r;
      out.push({ key: cam.flatY(x, y), draw: () => {
        this.blob(x, y, 7, 0.22);
        this.stamp(prayerCel('bells', time + i * 0.17), x, y, 40 + 5 * Math.sin(time * 2 + i), 0.9);
      } });
    }
    for (const p of lamps) out.push({ key: cam.flatY(p.x, p.y), draw: () => {
      this.blob(p.x, p.y, 7, 0.38);
      this.stamp(prayerCel('lamp', time), p.x, p.y, 0, Math.min(1, p.life * 2));
    } });
    for (const p of g.relics.horn.ranks) out.push({ key: cam.flatY(p.x, p.y), draw: () => {
      const k = Math.min(1, (0.12 - p.delay) * 9, p.fade * 10);
      this.blob(p.x, p.y, 8, k * 0.27);
      this.stamp(hornFootman(cam.angle + p.a, p.side, p.distance), p.x, p.y, 0, k * (veil(p.x, p.y) ? 0.48 : 0.89));
    } });
    for (const b of g.relics.swords) {
      out.push({ key: cam.flatY(b.x, b.y), draw: () => this.stamp(buriedBlade(cam.angle + b.dir), b.x, b.y, 0, Math.min(0.89, b.life * 2)) });
    }
    const tip = g.relics.sprout;
    if (tip) {
      // 地面を這う細い蔓は、まだ敵を遮らない。最後に槍を突いた瞬間に立ち上がる。
      const { anchor, row } = tip;
      out.push({ key: cam.flatY(anchor.x, anchor.y) - 9, draw: () => {
        const { x, y } = anchor;
        this.stick(x, y, 0, x, y, 12, [45, 28, 17], 1, 4);
        this.stick(x, y, 7, x - 3, y + 2, 15, [180, 123, 65], 1, 2);
        this.stick(x, y, 7, x + 4, y - 3, 13, [125, 41, 27], 1, 3);
        if (!row) return;
        const u = -Math.sin(row.dir), v = Math.cos(row.dir);
        for (let d = -row.half; d < row.half; d += 11) {
          const n = Math.min(row.half, d + 11), a = row.x + u * d, b = row.y + v * d;
          this.stick(a, b, 1, row.x + u * n, row.y + v * n, 1, [59, 37, 16], 0.91, 3);
          this.stick(a, b, 1, a + u * 3 + v * 3, b + v * 3 - u * 3, 5, [199, 162, 84], 0.95, 1.5);
        }
      } });
    }
    for (const w of g.relics.walls) {
      const n = Math.max(1, Math.ceil(2 * w.half / 15));
      for (let i = 0; i < n; i++) {
        const t = w.half * (2 * (i + 0.5) / n - 1), x = w.x - Math.sin(w.dir) * t, y = w.y + Math.cos(w.dir) * t;
        const rise = Math.max(0, Math.min(1, (w.time - Math.abs(t) * 0.0011) * 10 + 0.22, (w.life - w.time) * 5));
        out.push({ key: cam.flatY(x, y), draw: () => {
          this.blob(x, y, 10, 0.35 * rise);
          this.stamp(barrierCel(w.kind, cam.angle + w.dir, i, w.kind === 'bolt' && i === n - 1), x, y, -(1 - rise) * 12, rise * (veil(x, y) ? 0.41 : 1));
        } });
      }
    }
    for (const p of g.patches) {
      if (p.chime?.folded) continue;
      const life = Math.min(1, p.t * 5) * Math.min(1, (p.life - p.t) * 2); if (life <= 0) continue;
      if (p.kind === 'fire' && p.furrow === undefined && !p.molt) {
        const low = !hazardous(p), m = Math.min(low ? 8 : 15, Math.round(p.r * p.r / (low ? 292 : 210)) + 3);
        for (let i = 0; i < m; i++) {
          const a = i * 2.4 + p.id, d = p.r * 0.86 * Math.sqrt((i + 0.5) / m), k = Math.sin(time * 2.2 + i * 1.9);
          if (k < -0.6) continue;
          const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
          if (low && !g.zone.sees(p.x, p.y, x, y)) continue;
          const front = veil(x,y);
          const height = low ? 6 + 3 * k : p.r < 30 ? 9 + 4 * k : (16 + 7 * k) * (1.5 - d / p.r);
          const tip = 5 * Math.round(life * (front ? Math.min(height,low ? 3 : 6) : height) / 5) + 2;
          // 背後の炎でも肩越しの敵の鎧や構えが白く飛ぶ。足元を離れた分だけ、火の芯を戻す。
          const near = underfoot(h, x, y);
          const alpha = (front ? low ? 0.4 : 0.72 : low ? 0.86 : 1) * (1 - near * 0.37);
          out.push({ key: cam.flatY(x, y), draw: () => this.stamp(fireCel(i, Math.floor(time * 11) + i * 2, tip), x, y, 0, alpha, 0, 0, emberGlow(near)) });
        }
      } else if (p.kind === 'smoke') {
        if (p.hit.screen) {
          for (let i=0; i<19; i++) {
            const a=i*2.4+p.id+time*0.08, d=p.r*(i%4 ? 0.93 : 0.57);
            const x=p.x+Math.cos(a)*d, y=p.y+Math.sin(a)*d;
            out.push({ key: cam.flatY(x,y), draw: () => this.stamp(powder(i, time, life), x, y, 0, veil(x,y)?0.16:i%4?0.68:0.33) });
          }
        } else {
          const m = Math.min(28, Math.round((p.r*p.r)/470)+3);
          for (let i=0; i<m; i++) {
            const a=i*2.4+p.id+Math.sin(time*0.3+i)*0.1, d=p.r*0.95*Math.sqrt((i+0.4)/m);
            const x=p.x+Math.cos(a)*d, y=p.y+Math.sin(a)*d;
            out.push({ key: cam.flatY(x,y), draw: () => this.stamp(smokeCel(i, Math.floor(time*3+i*1.7), life), x, y, 0, veil(x,y)?0.14:0.32+0.34*d/p.r) });
          }
        }
      }
      else if (p.kind === 'bell') {
        const q = p.chime;
        if (q && (q.side || p.follow)) {
          const a = shieldFacing(h) + Math.PI * 0.66;
          const x = p.follow && !q.side ? h.x + 24 * Math.cos(a) : p.x;
          const y = p.follow && !q.side ? h.y + 24 * Math.sin(a) : p.y;
          out.push({ key: cam.flatY(x, y), draw: () => {
            if (p.follow && q.side) this.blob(x, y, 8, 0.23);
            this.stamp(riteBell(q.side, !!p.follow, cam.angle + q.a, q.swing), x, y,
              p.follow ? (q.side ? 8 : 17 + h.z) + 1.35 * Math.sin(time * 9) : 1, life * (veil(x, y) ? 0.56 : 1));
          } });
        } else out.push({ key: cam.flatY(p.x, p.y), draw: () => this.stamp(bellCel(cam.angle, q?.swing ?? p.t % p.every), p.x, p.y, 0, q?.faint ? 0.54 : 1) });
      }
    }
  }

  private drawShots(g: Game): void {
    const { cam } = this, time = g.time;
    for (const s of g.shots) {
      const a = Math.atan2(s.vy, s.vx) + cam.angle, p = s.rise && shotPose(s, a, SQ);
      const z = (p?.z ?? s.z) + deckLift(this.bridges, s.x, s.y); this.blob(s.x, s.y, 4, 0.35);
      this.stamp(flyCel(s.look, s.hit.type, p?.angle ?? a, s.t), s.x, s.y, z);
    }
    for (const l of g.lobs) {
      const k = Math.min(1, l.t / l.dur), d = Math.hypot(l.x1 - l.x0, l.y1 - l.y0), z = 14 + Math.sin(k * Math.PI) * (18 + d * 0.22), x = l.x0 + (l.x1 - l.x0) * k, y = l.y0 + (l.y1 - l.y0) * k;
      if (l.look === 'stone' || l.look === 'scree') {
        const height = l.look === 'scree' ? (l.z0 ?? 29) * (1 - k) + k * 3 + (25 + d * 0.09) * 4 * k * (1 - k)
          : 2 + Math.sin(k * Math.PI) * (19 + d * 0.22);
        if (l.look === 'scree') this.blob(x, y, 4.2, 0.2);
        else this.blob(l.x1, l.y1, 5 + 4 * k, 0.16 + 0.22 * k);
        this.stamp(flyCel('stone', 'blunt', Math.atan2(l.y1-l.y0, l.x1-l.x0) + cam.angle, l.t), x, y, height);
        continue;
      }
      if (l.look === 'plunge') {
        // 矢尻を放物線の接線に沿わせて、最後は足元に突き立てる。
        const dz = Math.PI * (44 + d * 0.28) * Math.cos(k * Math.PI) - 12;
        const h = 14 - 12 * k + (44 + d * 0.28) * Math.sin(k * Math.PI);
        const u = 1 / Math.max(1, Math.hypot(d, dz)), a = (l.x1 - l.x0) * u, b = (l.y1 - l.y0) * u, c = dz * u;
        this.blob(x, y, 3, 0.45);
        this.stick(x - a * 22, y - b * 22, h - c * 22, x, y, h, [31, 22, 16], 1, 2);
        this.stick(x - a * 22, y - b * 22, h - c * 22, x, y, h, [164, 106, 57]);
        this.stick(x - a * 4, y - b * 4, h - c * 4, x, y, h, [240, 237, 209], 1);
        this.stick(x - a * 22, y - b * 22, h - c * 22, x - a * 17, y - b * 17, h - c * 17, [235, 219, 167], 1, 2);
        continue;
      }
      this.blob(x, y, 5, 0.35); this.stamp(flyCel(l.look, 'fire', Math.atan2(l.y1 - l.y0, l.x1 - l.x0) + cam.angle, l.t), x, y, z);
    }
    if (g.stuck.length) {
      let aim;
      if (g.family() === 'spear' && g.params.some(p => p?.f.has('warp'))) {
        const p = g.aimPoint(g.lastIntent.ax, g.lastIntent.ay, 340);
        aim = crossing(g, p.x, p.y);
      }
      for (const s of g.stuck) {
        this.stamp(stuckCel(s.dir + cam.angle, s.shadow), s.x, s.y, 0, Math.min(1, s.t));
        if (s === aim) this.stamp(coinCel(1), s.x - Math.cos(s.dir) * 13, s.y - Math.sin(s.dir) * 13, 31 + 2 * Math.sin(time * 6));
      }
    }
  }
  private blob(x: number, y: number, r: number, a: number): void { const t = dotEllipse(r, r / 2), p = this.cam.toScreen(x, y), k = this.cam.zoom, ctx = this.post.scene; ctx.globalAlpha = a; t.draw(ctx, p.x - (t.width / 2) * k, p.y - (t.height / 2) * k, t.width * k, t.height * k); ctx.globalAlpha = 1; }

  /** 構えが物陰や群れに隠れているか（隠れた一打だけ、当たる直前に細い縁で補う）。 */
  private veiled(g: Game, t: { foe: number }): boolean {
    const f = g.foeById(t.foe); if (!f) return true;
    if (this.xray.veiled.has(f)) return true;
    const y = this.cam.flatY(f.x, f.y), s = this.cam.toScreen(f.x, f.y); let n = 0;
    for (const q of g.foesNear(f.x, f.y, 34 + f.r)) if (q !== f && q.state !== 'dead' && this.cam.flatY(q.x, q.y) > y && Math.abs(this.cam.toScreen(q.x, q.y).x - s.x) < 12 * this.cam.zoom && ++n > (f.boss ? 4 : 0)) return true; // 主の体は、二、三体の雑兵では隠れない
    return false;
  }

  // 反射した先は新しい壁に隠れやすい。設置前の点線だけは建物の手前へ。
  private drawRebound(g: Game, q: Pick<Structure, 'x' | 'y' | 'kind' | 'rot'>, px: number, moving?: Structure): void {
    const scene = this.post.scene;
    for (const {from,to,end} of bankPath(g,q,moving)) {
      const branch = end === 'split', dx = to.x-from.x, dy = to.y-from.y, len = Math.hypot(dx,dy);
      if (len < 1) continue;
      const u = dx/len, w = dy/len;
      // 晴れた昼の麦藁や灯の上でも、筋が途切れないよう真下に影を付ける。
      const line = (pts: {x:number; y:number}[], gap: number, color: Color, alpha: number, close = false) => {
        const path = project(this.cam,pts);
        strokePoly(scene, path.map((v,i) => i%2 ? v+px : v), px, 50,29,19,0.92,gap,close);
        strokePoly(scene, path, px, ...color, alpha, gap, close);
      };
      const ink: Color = branch ? [248,218,170] : [255,221,121];
      line([from,to],branch ? 2 : 4,ink,branch ? 0.84 : 0.98);
      if (end === 'bounce') {
        line(circlePts(to.x,to.y,5),0,[255,239,180],1,true);
      } else if (end === 'stop') {
        line([-1,1].map(k => ({ x:to.x-6*k*w, y:to.y+6*k*u })),0,[232,114,79],0.95);
      }
      // 終点が画面の外にあっても、反射後の進む向きを読めるようにする。
      if (len <= 22 || end === 'stop') continue;
      const n = Math.min(len,branch ? 91 : 119), x = from.x+n*u, y = from.y+n*w;
      const size = branch ? 7 : 11;
      line([-1,0,1].map(k => k ? {x:x-size*(u+0.49*k*w), y:y-size*(w-0.49*k*u)} : {x,y}),0,ink,0.97);
    }
  }

  private drawGhostRange(g: Game, q: NonNullable<View['ghost']>, px: number, selected?: Structure): void {
    const reach: Record<string, number> = { tower: 289, spikes: 24, firepot: 121, brazier: 130 };
    if (q.kind === 'holylamp') {
      const scene = this.post.scene;
      for (const lamp of otherLamps(g, selected)) {
        const edge = project(this.cam, circlePts(lamp.x, lamp.y, LAMP_RADIUS));
        strokePoly(scene, edge, px, 125, 194, 244, 0.67, 4);
      }
      const rim = project(this.cam, circlePts(q.x, q.y, LAMP_RADIUS));
      const ink: Color = q.ok ? [252, 246, 214] : [236, 112, 82];
      strokePoly(scene, rim, px, ...ink, 0.87);
    }
    if (q.kind === 'ballista') {
      // 太矢の届く範囲だけを薄く塗る。射線の途中に造った壁の分は欠け、門の幅だけが通る。
      const scene = this.post.scene, outline = [{ x: q.x, y: q.y }];
      for (let i = -90; i <= 90; i++) {
        const a = q.rot + i / 90 * BOLT_ARC, r = boltLane(g, q, a);
        const tip = { x: q.x + r * Math.cos(a), y: q.y + r * Math.sin(a) };
        outline.push(tip);
        if (i % 30 === 0) {
          const blocked = r < BOLT_REACH;
          strokePoly(scene, project(this.cam, [q, tip]), px, 247, 212, 154, i ? 0.42 : 0.9, 5, false);
          if (blocked) strokePoly(scene, project(this.cam, circlePts(tip.x, tip.y, 4)), px, 225, 115, 77, 0.88);
        }
      }
      fillPoly(scene, project(this.cam, outline), px, 252, 221, 161, 0.10);
      strokePoly(scene, project(this.cam, outline), px, 249, 219, 160, 0.76, 4);
    }
    if (reach[q.kind]) strokePoly(this.post.scene, project(this.cam, circlePts(q.x, q.y, reach[q.kind])), px, 230, 220, 190, 0.5, 5);
  }

  // ───── 灯り

  private collectLights(g: Game, view: ReturnType<Camera['viewRect']>, v: View): void {
    const out: LightSource[] = [], z = this.zone, h = g.hero, seen = (x: number, y: number, r: number): boolean => inView(view, x, y, r);
    for (const l of z.lights) if (seen(l.x, l.y, l.r)) { if (g.horde && z.id === 'home' && l.r === 230) out.push({ ...l, r: l.r * (0.6 + 0.4 * (g.horde.hp / g.horde.max)) }); else out.push(l); }
    if (z.id === 'home') for (const b of g.structs) if (b.hp > 0 && seen(b.x, b.y, 200)) {
      if (b.kind === 'brazier') out.push({ x: b.x, y: b.y, r: 190, z: 11, rgb: [1, 0.62, 0.3], k: 1, flicker: 1, fire: true });
      else if (b.kind === 'tower') out.push({ ...watchFire(b), r: 72, rgb: [1, 0.78, 0.46], k: 0.69, flicker: 0.42, fire: true });
      else if (b.kind === 'holylamp') out.push({ x: b.x, y: b.y, r: 150, z: 22, rgb: [1, 0.86, 0.58], k: 0.9, flicker: 0.4, fire: true });
      else if (b.kind === 'firepot') out.push({ x: b.x, y: b.y, r: 90, z: fireHeight(g), rgb: [1, 0.55, 0.25], k: 0.8, flicker: 1, fire: true });
      else if (b.kind === 'smithy') out.push({ x: b.x + 8, y: b.y + 16, r: 150, z: 10, rgb: [1, 0.55, 0.26], k: 0.9, flicker: 0.8, fire: true });
    }
    // 宿場の吊り灯と砦の狼煙は点火時に土地の光源へ加わる。同じ光を二度足さない。
    for (const s of z.spots) if (s.kind === 'post' && g.flags[`post:${s.data}`] === 1 && seen(s.x, s.y, 220)) out.push({ x: s.x, y: s.y, r: 210, z: 16, rgb: [1, 0.68, 0.36], k: 1, flicker: 0.9, fire: true });
    for(const job of g.errands.values()) errandLights(job,out,seen);
    if (z.id === 'cathedral' && !g.flags['slain:firstkeeper']) for (let i = 0; i < 3; i++) {
      if (!g.flags['cathedral/seat' + i] || g.flags['cathedral/spent' + i]) continue;
      const p = z.mark('seat' + i);
      if (seen(p.x, p.y, 143)) out.push({ ...p, r: 148, z: 12, rgb: [1, 0.78, 0.36], k: 1, flicker: 0.65, fire: true });
    }
    const flames = out.length;
    for (const p of g.patches) if (seen(p.x, p.y, 160)) { if (p.kind === 'fire') out.push({ x: p.x, y: p.y, r: p.r * 2 + 40, z: 6, rgb: [1, 0.5, 0.2], k: (p.furrow !== undefined ? 0.33 : hazardous(p) ? 0.74 : 0.38) * Math.min(1, (p.life - p.t) * 1.5), flicker: 1.3, fire: true, person: true }); else if (p.kind === 'holy') out.push({ x: p.x, y: p.y, r: p.r * 1.6 + 20, z: 4, rgb: [1, 0.88, 0.56], k: 0.6, flicker: 0.2, person: true }); }
    let n = 0;
    for (const f of g.foes) if (f.burnT > 0 && f.state !== 'dead' && n < 8 && seen(f.x, f.y, 90)) { n++; out.push({ x: f.x, y: f.y, r: 80, z: 12, rgb: [1, 0.52, 0.22], k: 0.54, flicker: 1.4, fire: true, person: true }); }
    // 炎の絵と当たりは残し、足元に幾つも重なった時だけ照り返しを抑える。
    const limit = 0.68;
    let glare = 0;
    for (let i = flames; i < out.length; i++) {
      const l = out[i];
      if (l.fire) glare += l.k * Math.max(0, 1 - Math.hypot(l.x - h.x, l.y - h.y) / l.r);
    }
    if (glare > limit) for (let i = flames; i < out.length; i++) {
      const l = out[i];
      if (l.fire) {
        const near = Math.min(1, 2 * (1 - Math.hypot(l.x - h.x, l.y - h.y) / l.r));
        if (near > 0) l.k *= 1 - near * (1 - limit / glare);
      }
    }
    n = 0;
    for (const s of g.shots) if ((s.hit.type === 'fire' || s.hit.type === 'holy') && n < 6) { n++; out.push({ x: s.x, y: s.y, r: 80, z: 12, rgb: s.hit.type === 'fire' ? [1, 0.56, 0.24] : [1, 0.88, 0.6], k: 0.7, flicker: 0.5, person: true }); }
    // 主人公は腰に小さな灯を下げている。照らすのは足元と、目の前の相手までで、夜の深さは残す。
    if (!v.scenery && h.dead <= 0) out.push({ x: h.x, y: h.y, r: g.family() === 'rite' ? 210 : 175, z: 14, rgb: [1, 0.76, 0.5], k: 0.85, flicker: 0.5, person: true });
    this.lamps = out;
    const ws = this.wind.strength;
    this.waves = out.map((l, i) => waver(l, v.time, ws, i));
  }

  private lightMap(z: Zone, w: Weather): void {
    const { cam, post, canvas, dk } = this, light = post.target('light', Math.ceil(canvas.width / 2), Math.ceil(canvas.height / 2)), W = light.w, H = light.h, sc = W / canvas.width;
    const a = z.indoor ? CAVE_AIR[z.wall] : ambient(dk, w, this.air.forest, z.snow > 0);
    this.amb = [a[0] * 0.5, a[1] * 0.5, a[2] * 0.5];
    const lit: number[] = [], shade: { v: number[]; w: number }[] = [];
    this.lamps.forEach((l, i) => {
      const wv = this.waves[i], k = (l.pulse ? Math.max(0.35, dk) : dk) * l.k * 0.72 * (0.6 + 0.4 * wv);
      if (k <= 0.01) return;
      // 台上の火籠を地面に投影すると射手を照らせない。高い灯は発光点に寄せる。
      const s = cam.toScreen(l.x, l.y, Math.max(0, l.z - 32) * 0.86), r = l.r * cam.zoom * (1 + (wv - 1) * 0.7) * sc * 1.15, cx = s.x * sc, cy = s.y * sc - l.z * cam.zoom * sc * 0.3;
      if (cx < -r || cy < -r || cx > W + r || cy > H + r) return;
      lit.push(cx, cy, r, 0, ...l.rgb, k);
      shade.push({ v: [s.x, s.y, (l.z + 4) * cam.zoom, r / sc, k * (l.rgb[0] + l.rgb[1] + l.rgb[2])], w: (k * r) / sc });
    });
    const sheenK = dk > 0.25 && !z.indoor ? Math.min(1, (dk - 0.25) / 0.4) * SHEEN[w] * 0.9 * (1 - this.air.forest * 0.5) : 0;
    let sheen: WebGLTexture | null = null;
    if (sheenK > 0.01) {
      const m = cam.matrix().map((q) => q * sc), view = cam.viewRect(120), out = post.target('sheen', W, H), key = `${W}:${m.join(',')}:${this.ground.viewStamp(view)}`;
      if (key !== this.sheenKey) { this.sheenKey = key; this.sheenHas = this.ground.water('s', out, m, view); }
      if (this.sheenHas) sheen = out.tex;
    }
    post.lightMap(light, lit, this.amb.map((q) => Math.round(Math.min(1, q) * 255) / 255), sheen, sheenK);
    shade.sort((p, q) => q.w - p.w);
    this.lit = shade.slice(0, MAX_LIGHTS).flatMap((q) => q.v);
  }

  /** 水の流れの地図。GPU のない環境では作らない。 */
  private flowMap(): WebGLTexture | null {
    if (this.level !== 'high') return null;
    const { cam } = this, W = Math.ceil(this.canvas.width / FLOW_STEP), H = Math.ceil(this.canvas.height / FLOW_STEP), m = cam.matrix().map((v) => v / FLOW_STEP), view = cam.viewRect(120), key = `${W}x${H}:${m.join(',')}:${this.ground.viewStamp(view)}`, flow = this.post.target('flow', W, H);
    if (key !== this.flowKey) { this.flowKey = key; this.flowHas = this.ground.water('f', flow, m, view); }
    return this.flowHas ? flow.tex : null;
  }

  private drawGlows(sc: number): void {
    const { cam, dk } = this, e = this.post.emission;
    if (dk > 0.05) this.lamps.forEach((l, i) => {
      if (l.person || l.soft || cam.buried(l.x, l.y) > l.z + 4) return; // soft：天井の穴や苔の光に炎の玉を描くと、宙に浮いた拾い物に見えた
      const s = cam.toScreen(l.x, l.y, l.z + 4), wv = this.waves[i];
      e.halo(s.x * sc, s.y * sc, cam.zoom * sc * 12 * (1 + (wv - 1) * 1.3), [l.rgb[0] * 255, l.rgb[1] * 240, l.rgb[2] * 220], Math.min(1, dk * wv * 0.8 * l.k), [0, 0, 0], dk * 0.3 * l.k);
    });
  }

  // ───── 漂う物・天気

  private spawnAir(g: Game, v: View, view: ReturnType<Camera['viewRect']>): void {
    if (v.dt <= 0) return;
    const { fx, dk } = this, rate = v.dt * (this.level === 'low' ? 3 : 8);
    for (const l of this.lamps) if (l.fire && Math.random() < rate * (0.3 + dk) * l.k * 0.7) fx.ember(l.x, l.y, l.z + 6, 1);
    for (const f of g.foes) { if (f.state === 'dead' || f.hidden || !inView(view, f.x, f.y)) continue; if (f.burnT > 0 && Math.random() < rate) fx.ember(f.x, f.y, 14 * f.scale, 1, [255, 150, 60], 6 * f.scale); if (f.k > 0 && !f.boss && Math.random() < rate * 0.16) fx.ember(f.x, f.y, 20 * f.scale + f.z, 1, [196, 48, 30], 5 * f.scale); if (f.rank === 3 && Math.random() < rate * 0.8) fx.fume(f.x, f.y, 3, 1, [70, 72, 60], f.r * 1.4); }
    const h = g.hero;
    if (h.buffs && Object.values(h.buffs).some((t) => t > 0) && Math.random() < rate * 0.6) fx.ember(h.x, h.y, 5, 1, [255, 220, 150], 7);
    if (this.air.haze > 0.5 && !this.zone.indoor && Math.random() < v.dt * 20) { const w = this.clouds.windDir; fx.motes.push({ x: view.x0 + Math.random() * (view.x1 - view.x0), y: view.y0 + Math.random() * (view.y1 - view.y0), z: 60 + Math.random() * 60, vx: Math.cos(w) * 26, vy: Math.sin(w) * 26, vz: -8, t: 0, life: 6, s: 1, r: 176, g: 172, b: 166, a: 0.5, glow: 0, grav: 0, drag: 0 }); }
  }

  /** 焚き火と焼け跡の煙。 */
  private drawSmoke(g: Game, v: View, sc: number): void {
    // 画質を下げても、遠くの狼煙が返事をしたかは煙で読み取れるようにする。
    const sparse = this.level === 'low';
    if (sparse && !this.zone.lights.some(l => l.smoke === 'signal')) return;
    const { cam, smoke } = this, o = cam.toScreen(0, 0), q = Math.max(1, Math.round(cam.zoom)) * 2, T = v.time;
    smoke.begin(q, o.x, o.y, this.canvas.width, this.canvas.height);
    const w = Math.cos(this.clouds.windDir + cam.angle) * this.wind.strength * 26;
    for (const l of this.zone.lights) if (l.fire && l.r >= 140) {
      const signal = l.smoke === 'signal';
      if (l.smoke === 'covered' || sparse && !signal) continue;
      const s = cam.toScreen(l.x, l.y, l.z + 14);
      if (s.x < -200 || s.x > this.canvas.width + 200 || s.y < -100 || s.y > this.canvas.height + 300) continue;
      const count = signal ? sparse ? 10 : 15 : 7;
      const h = signal && !v.scenery ? cam.toScreen(g.hero.x, g.hero.y, 22) : null;
      for (let i = 0; i < count; i++) {
        const t = ((T * 0.22 + i / count + l.x * 0.13) % 1 + 1) % 1;
        const drift = w * t * (signal ? 3.7 : 2) + Math.sin(T + i * 2.1) * (signal ? 6 : 3);
        const rise = signal ? 153 : 78, size = signal ? 10 + 21 * t : 4 + 11 * t;
        const x = s.x + drift * cam.zoom, y = s.y - t * rise * cam.zoom;
        // 視点を回して煙の下へ入っても、主人公の手元と足元を隠さない。
        const veil = h && Math.hypot(x - h.x, y - h.y) < (size + 22) * cam.zoom;
        const density = signal ? veil ? 0.091 : sparse ? 0.94 : 0.72 : 0.2;
        const ash = signal ? 114 * t - 16 : 0;
        smoke.splat(x, y, size * cam.zoom, density * Math.sin(t * Math.PI), 92 + ash, 88 + ash, 84 + ash);
      }
    }
    smoke.draw(this.post.scene, this.post.emission, sc);
  }

  private drawWeather(o: Scene_, w: Weather, dt: number): void {
    const W = this.canvas.width, H = this.canvas.height, k = H / VIEW_REF_H, ratio = W / H / (1512 / 860), dk = this.dk, storm = w === 'storm';
    const want = Math.round((w === 'rain' ? 360 : storm ? 640 : 0) * ratio), d = this.drops, px = Math.max(1, Math.round(this.cam.zoom));
    while (d.length < want) d.push({ x: Math.random() * W, y: Math.random() * H });
    d.length = Math.min(d.length, want);
    if (want) {
      const vx = (storm ? -160 : -60) * k, vy = 520 * k, m = 20 * k, steps = Math.max(2, Math.round((vy * 0.025) / px));
      o.fillStyle = `rgba(${Math.round(160 - 10 * dk)},${Math.round(170 - 5 * dk)},${Math.round(186 + 9 * dk)},${((storm ? 0.46 : 0.38) * (1 - 0.15 * dk)).toFixed(3)})`;
      for (const p of d) {
        p.x += vx * dt; p.y += vy * dt;
        if (p.y > H) { p.y = -m - ((p.y - H) % (H + m)); p.x = Math.random() * (W + 200 * k); }
        if (p.x < -m) p.x += W + 2 * m;
        const iy = Math.round(p.y / px);
        for (let j = 0; j < steps; j++) o.fillRect(Math.round((p.x - (j * px * vx) / vy) / px) * px, (iy - j) * px, px, px);
      }
    }
    const f = this.flakes, n = w === 'snow' ? Math.round(260 * ratio) : 0;
    while (f.length < n) f.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random(), t: Math.random() });
    f.length = Math.min(f.length, n);
    if (n) o.fillStyle = `rgba(${Math.round(230 - 40 * dk)},${Math.round(232 - 30 * dk)},${Math.round(236 - 6 * dk)},${(0.8 * (1 - 0.35 * dk)).toFixed(3)})`;
    for (const p of f) { p.t += dt; p.x += (Math.sin(p.t * 1.3 + (p.y * 0.02) / k) * 18 - 10) * dt * k; p.y += 34 * dt * k * (0.6 + (p.t % 1) * 0.6); if (p.y > H) { p.y = -4 * k; p.x = Math.random() * W; } if (p.x < 0) p.x += W; const z = (1.5 + p.s * 1.5) * k; o.fillRect(p.x, p.y, z, z); }
  }

  // ───── 体力の棒と数字

  private drawBars(g: Game, o: Scene_, reading?:number): Block[] {
    return this.bars.draw(g,this.cam,o,this.dpr,reading);
  }
  private text(t: string, x: number, y: number, size: number, color: string, opacity: number): void {
    const o = this.overlay, k = this.dpr;
    o.font = `${Math.round(size * k)}px K12x10, "Noto Sans JP", sans-serif`; o.textAlign = 'center'; o.textBaseline = 'alphabetic';
    o.fillStyle = `rgba(10,8,8,${(opacity * 0.8).toFixed(2)})`; const d = Math.max(1, Math.round(k));
    o.fillText(t, x + d, y + d); o.fillText(t, x - d, y); o.fillText(t, x, y - d);
    o.fillStyle = color; o.fillText(t, x, y);
  }
  private drawNumbers(bars: readonly Block[], reading?: number): void {
    if (!this.fx.numbers) return;
    const { cam, canvas, dpr } = this;
    for (const n of this.fx.damage.labels((x,y,z) => cam.toScreen(x,y,z), canvas.width, canvas.height, dpr, bars, reading)) {
      this.text(n.text, n.x, n.bottom - 2*dpr, n.size, `rgba(${NUM_RGB[n.type] ?? NUM_RGB.cut},${n.opacity.toFixed(2)})`, n.opacity);
    }
  }

  /** 入った区画のまわりの画像を、見せる前に焼いておく（1 回に ms まで）。残りがなければ true。 */
  warm(g: Game, ms: number): boolean {
    if (this.zoneAt !== g.zoneStamp) this.setZone(g);
    const until = performance.now() + ms;
    beginFrame(Infinity); beginBakeFrame(); setSnow(this.zone.snow);
    const view = this.cam.viewRect(200);
    for (const bin of this.bins) for (const q of bin) if (!q.p.hidden && inView(view, q.p.x, q.p.y, q.margin)) { getBaked(q.p.kind as ModelName, q.p.variant, this.cam.angle + (q.p.rot ?? 0), q.p.ruin ?? 0, 1, q.scale); if (performance.now() > until) return false; }
    return true;
  }
}
type Scene_ = Post['scene'];
