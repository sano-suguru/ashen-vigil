// 聖都の区画に、専用の小物（cityset）を組で置く。
// 組は、この町で起きた順に決める。門が閉ざされ（外に列と荷が溜まる）→ 夜番をくじで決め（箱と札、名簿）→ 死者を眠らせずに並べ（棺・包まれた者・白布）→
// 祈りだけが残った（灯・蝋・旗）。だから同じ町でも、門の外は荷ばかり、墓所への道は棺ばかりになる。どの部屋にも同じだけ置くことはしない。
import type { Build, SiteDef } from '../site';
import type { Pt } from '../carve';
import { footprint } from '../../../game/footprint';
import { CITYSET as S } from '../../land/cityset';

/** 組の中の一つ：型、部屋の縁に沿った横へのずれ、部屋の中へのずれ、向きのずれ。先頭は、置けなければ組ごとやめる主役。 */
type Piece = readonly [v: number, side: number, inward: number, turn?: number];
/** 点いている物の灯り。 */
const GLOW: Readonly<Record<number, readonly [r: number, z: number]>> = { [S.votives]: [130, 36], [S.sentry]: [120, 40], [S.waxfield]: [80, 6] };
/** 低く、踏んで越えられる物。 */
const FLAT = new Set<number>([S.waxfield, S.wrapped]);
/** 裏がただの壁や板の、背の高い物。表が見える縁にしか置かない。 */
const BACKED = new Set<number>([S.dole, S.confess, S.ledgers, S.psalm, S.sentry]);

// 組の並び。一つの出来事や仕事の跡を、一まとまりで語る。
const TURNED: readonly Piece[] = [[S.baggage, 0, 0], [S.baggage, 74, 14, 0.9], [S.waxfield, 34, 62, 0.4]];
const LEFT: readonly Piece[] = [[S.baggage, 0, 0, 0.3], [S.wrapped, -92, 16, 0.1]];
const ROWS: readonly Piece[] = [[S.wrapped, 0, 0], [S.wrapped, 116, 4, 0.06], [S.banner, -78, -6], [S.waxfield, 50, 66]];
const PILE: readonly Piece[] = [[S.coffins, 0, 0], [S.coffins, 84, 8, 0.25], [S.wrapped, 20, 78, 0.1]];
const LOTS: readonly Piece[] = [[S.lotbox, 0, 18], [S.seekers, -74, -8], [S.queue, 96, 34, 0.35]];
const ALMS: readonly Piece[] = [[S.dole, 0, 0], [S.queue, 30, 74, 0.12], [S.baggage, -108, 22, 0.5]];
const MARCH: readonly Piece[] = [[S.litter, 0, 0, 1.2], [S.banner, -72, -14], [S.banner, 70, -20, 0.2]];
const PRAY: readonly Piece[] = [[S.votives, 0, 0], [S.waxfield, 14, 56, 0.3], [S.basin, 66, 10]];
const FALLEN: readonly Piece[] = [[S.feet, 0, 0], [S.waxfield, 8, 70, 0.2]];
const RECORDS: readonly Piece[] = [[S.ledgers, 0, 0], [S.ledgers, 92, 6, 0.12], [S.seekers, -74, 26]];
const VEST: readonly Piece[] = [[S.confess, 0, 0], [S.censer, 78, 20], [S.votives, -80, 8, -0.2]];
const CENSE: readonly Piece[] = [[S.censer, 0, 0], [S.basin, 66, 0]];
const VERSE: readonly Piece[] = [[S.psalm, 0, 0], [S.votives, 78, 10, 0.25]];
const WEAVE: readonly Piece[] = [[S.loom, 0, 0], [S.loom, 88, 10, 0.2], [S.wrapped, -100, 24]];
const DRY: readonly Piece[] = [[S.sheets, 0, 0], [S.sheets, 12, 72, 0.08]];
const BAKE: readonly Piece[] = [[S.oven, 0, 0], [S.queue, 20, 92, 0.1], [S.oven, 92, 0, 0.1]];
const ARMS: readonly Piece[] = [[S.shields, 0, 0], [S.shields, 122, 10, 0.2], [S.banner, -76, 0]];
const SHORE: readonly Piece[] = [[S.skiff, 0, 0, 0.2], [S.skiff, 30, 70, -0.25], [S.baggage, -110, 20, 0.6]];
const TAN: readonly Piece[] = [[S.vats, 0, 0], [S.vats, 104, 8, 0.7]];
const MINT: readonly Piece[] = [[S.press, 0, 0], [S.press, 90, 6, 0.3], [S.ledgers, -92, -4]];
const SCHOOL: readonly Piece[] = [[S.slates, 0, 0], [S.slates, 4, 62, 0.04], [S.slates, 108, 10, 0.08]];
const NURSE: readonly Piece[] = [[S.cots, 0, 0], [S.cots, 96, 2, 0.03], [S.basin, -72, 24]];
const BELLS: readonly Piece[] = [[S.ropes, 0, 0], [S.bell, 92, 22, 0.4]];
const CRACKED: readonly Piece[] = [[S.bell, 0, 0], [S.votives, -78, 4, -0.2]];
const POST: readonly Piece[] = [[S.sentry, 0, 0], [S.banner, 48, 0]];

/** 部屋ごとの組。toward は、どの隣の部屋の側へ寄せるか（なければ、道から最も離れた奥まった縁）。 */
type Scene = readonly [set: readonly Piece[], toward?: string, k?: number];
const PLACES: Readonly<Record<string, Readonly<Record<string, readonly Scene[]>>>> = {
  city: {
    // 荷は門に近いほど溜まる。諦めた者は、来た道の端で横になった。
    in: [[LEFT]], outer: [[TURNED, 'gate'], [TURNED, 'gate'], [LOTS, 'gate', 0.6], [ROWS, 'in'], [LEFT]], breach: [[TURNED, 'outer'], [FALLEN]], gate: [[POST, 'outer', 0.72], [POST, 'market', 0.72]],
    market: [[LOTS, 'fountain'], [MARCH, 'fountain'], [VERSE], [LEFT, 'gate']], canal: [[SHORE], [LEFT, 'breach']], weavers: [[WEAVE], [DRY, 'market'], [WEAVE]], bakers: [[BAKE], [LOTS, 'market']], knights: [[ARMS], [ARMS, 'bridge'], [FALLEN]],
    ward: [[LOTS], [PRAY]], fountain: [[PRAY, 'tocathedral'], [MARCH, 'tocathedral'], [FALLEN], [CENSE, 'bridge']], alms: [[ALMS], [LEFT, 'fountain'], [ROWS]],
    tocrypt: [[PILE], [ROWS, 'weavers']], bridge: [[MARCH, 'tocathedral'], [POST, 'knights']], tocathedral: [[PRAY], [CENSE]], cisternway: [[SHORE]],
    // 寄り道の口には、奥で何をしていた所かの物を一つ。
    tanway: [[TAN]], nameway: [[RECORDS]], hospway: [[NURSE]], bellway: [[CRACKED]], mintway: [[MINT]], schoolway: [[SCHOOL]], washway: [[DRY]], coffinway: [[PILE]],
  },
  crypt: { stair: [[LOTS]], west: [[PILE], [ROWS]], east: [[ROWS]], relic0: [[FALLEN], [PRAY]], relic1: [[VEST]], relic2: [[PRAY]], ossu: [[ROWS], [PILE]], wells: [[CENSE], [PRAY]], choir: [[VERSE], [CENSE]], door: [[PRAY]] },
  cathedral: {
    in: [[POST, 'steps'], [LEFT]], steps: [[PRAY, 'nave'], [MARCH, 'nave'], [LOTS, 'cloister'], [LEFT, 'in']], cloister: [[ROWS], [FALLEN]], sacristy: [[VEST], [MARCH]], library: [[RECORDS], [RECORDS], [VERSE]],
    almonry: [[ALMS], [PILE]], bells: [[BELLS], [CRACKED]], garden: [[FALLEN], [PILE], [CENSE]], choir: [[VERSE]],
  },
  cistern: { a: [[SHORE], [CENSE]], b: [[PRAY], [LEFT]], c: [[ROWS], [CENSE]], d: [[LEFT], [FALLEN]], e: [[PRAY], [SHORE]] },
  cryptmid: { a: [[LOTS]], c: [[LOTS], [RECORDS]], b: [[RECORDS]], d: [[PILE]], e: [[LOTS]], f: [[ROWS]], y: [[RECORDS]] },
  cryptdeep: { a: [[ROWS]], c: [[VERSE]], d: [[PILE], [ROWS]], f: [[RECORDS]], h: [[VERSE], [RECORDS]], y: [[PRAY]] },
  tannery: { a: [[LEFT]], b: [[TAN]], c: [[TAN], [TAN]], d: [[TAN], [ROWS]], e: [[DRY]], z: [[TAN]] },
  namestore: { a: [[RECORDS]], c: [[RECORDS], [RECORDS]], b: [[LOTS]], e: [[RECORDS]], y: [[VERSE]], z: [[RECORDS], [LOTS]] },
  hospice: { a: [[ALMS]], b: [[NURSE]], c: [[NURSE], [NURSE], [DRY]], d: [[NURSE], [PILE]], e: [[ROWS], [ROWS]], y: [[PRAY]], z: [[NURSE], [VEST]] },
  underbells: { a: [[BELLS]], c: [[BELLS], [CRACKED]], d: [[CRACKED]], e: [[BELLS]], y: [[PRAY]], z: [[CRACKED], [BELLS]] },
  mint: { a: [[POST]], c: [[MINT], [MINT]], b: [[RECORDS]], e: [[MINT]], f: [[RECORDS]], h: [[POST]], z: [[MINT]] },
  schoolhouse: { a: [[SCHOOL]], c: [[SCHOOL], [SCHOOL]], b: [[LEFT]], d: [[SCHOOL]], f: [[RECORDS]], h: [[ROWS]], y: [[VERSE]], z: [[SCHOOL], [LOTS]] },
  laundry: { a: [[DRY]], c: [[DRY], [DRY], [WEAVE]], b: [[TAN]], d: [[DRY]], e: [[ROWS]], f: [[DRY], [ROWS]], y: [[PRAY]], z: [[DRY]] },
  coffinshop: { a: [[PILE]], b: [[PILE]], c: [[PILE], [PILE]], d: [[LOTS]], e: [[PILE], [ROWS]], f: [[PILE]], h: [[ROWS]], y: [[VEST]], z: [[PILE], [MARCH]] },
};

/** 見る人のいる向き（カメラは回らない）。窓口や石板は、こちらを向く縁を選ぶと、背中で視界を塞がず、表が見える。 */
const VIEWER = (Math.PI * 3) / 8;

/** 物の占める四角が、通り道・触れる物・主の間・ほかの物から離れているか。 */
function room(b: Build, v: number, p: Pt, rot: number): boolean {
  const f = footprint(`cityset:${v}`); if (!f) return false;
  const hw = (f.w * f.s) / 2, hd = (f.d * f.s) / 2, c = Math.cos(rot), s = Math.sin(rot), gap = FLAT.has(v) ? 30 : 40;
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) {
    const u = (i / 2) * hw, w = j * hd, x = p.x + u * c - w * s, y = p.y + u * s + w * c;
    if (!b.z.fits(x, y, 5) || b.nearRoad(x, y, gap) || b.z.spots.some((q) => Math.hypot(q.x - x, q.y - y) < 40) || b.z.pots.some((q) => Math.hypot(q.x - x, q.y - y) < 12)) return false;
  }
  return !b.clear.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r) && !b.z.props.some((q) => q.low !== true && Math.hypot(q.x - p.x, q.y - p.y) < Math.min(hw, hd) + 8);
}
/** 組を、部屋の縁の、寄せたい向きに一番近い所へ、部屋の中を向けて置く。置けた数を返す。 */
function scene(b: Build, id: string, [set, toward, k0]: Scene, taken: number[]): number {
  const s = b.stage(id), roads = [...b.links.keys()].flatMap((l) => { const [p, q] = l.split('>'); return p === id ? [b.dir(id, q)] : q === id ? [b.dir(id, p)] : []; });
  const off = (p: number, q: number): number => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q))), want = toward ? b.dir(id, toward) : null, a0 = b.rng.range(0, 6.283);
  // 寄せる先がなければ、道から最も離れた向きから順に試す。同じ部屋の組どうしは、背中合わせに重ねない。
  const score = (a: number): number => 0.55 * (1 + Math.cos(a - VIEWER)) + (want === null ? -Math.min(...roads.map((q) => off(a, q)), 3.2) : off(a, want)) + taken.reduce((n, q) => n + Math.max(0, 0.9 - off(a, q)) * 2, 0), turns = Array.from({ length: 40 }, (_, i) => a0 + (i / 40) * 6.283).filter((a) => !BACKED.has(set[0][0]) || Math.cos(a - VIEWER) < 0.25).sort((p, q) => score(p) - score(q));
  for (const k of k0 ? [k0, 0.8, 0.5] : s.r < 190 ? [0.84, 0.72, 0.58, 0.46] : [0.84, 0.72, 0.58]) for (const a of turns) {
    // 横のずれは部屋の縁に沿わせる（まっすぐ並べると、端の物が壁に入って消える）。
    const at = ([, side, inward, turn = 0]: Piece): Pt & { rot: number } => { const d = s.r * k - inward, t = a + side / (s.r * k); return { x: s.x + Math.cos(t) * d, y: s.y + Math.sin(t) * d, rot: t + Math.PI / 2 + turn }; }, first = at(set[0]);
    if (!room(b, set[0][0], first, first.rot)) continue;
    let done = 0;
    for (const p of set) {
      const q = at(p), rot = q.rot + b.rng.range(-0.07, 0.07), x = q.x + (done ? b.rng.range(-5, 5) : 0), y = q.y + (done ? b.rng.range(-5, 5) : 0);
      if (!room(b, p[0], { x, y }, rot)) continue;
      b.put('cityset', p[0], x, y, rot); done++;
      const g = GLOW[p[0]]; if (g) b.light(x, y, g[0], g[1], [1, 0.72, 0.42], { k: 0.7 });
    }
    taken.push(a); return done;
  }
  return 0;
}

export function city(b: Build, def: SiteDef): void {
  for (const [id, scenes] of Object.entries(PLACES[def.id] ?? {})) { const taken: number[] = []; for (const s of scenes) scene(b, id, s, taken); }
}
