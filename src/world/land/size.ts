// 土地の小物の、モデルのマス一つの大きさ。
// 形は細部が読めるよう大きめに彫り、手で使う道具はここで人の背丈（主人公はおよそ 19 マス × 2.5）に合わせて縮める。
// 道具が人より大きいと、人と拾い物より先に目に入ってしまう。
import { REMNANT as R } from './remnantset';
import { FIELDSET as F } from './fieldset';
import { MARSHSET as M } from './marshset';
import { CITYSET as S, WICKET_SCALE, WICKET_FRAMES } from './cityset';
import { HIGHSET as H } from './highset';

const FULL = 2.5;
const SIZE: Readonly<Record<string, Readonly<Record<number, number>>>> = {
  remnantset: {
    [R.harvest]: 1.87, [R.strand]: 1.98, [R.leeward]: 1.95, [R.bier]: 1.86,
    [R.boltDoor]: 1.82, [R.peephole]: 1.82, [R.slip]: 1.82, [R.openDoor]: 1.82,
    [R.joined]: 1.81, [R.divided]: 1.81,
    [R.roast]: 1.75, [R.carved]: 1.75, [R.platter]: 1.15, [R.hatchway]: 1.83, [R.accepting]: 1.83,
    [R.lots]: 1.75, [R.exposed]: 1.75, [R.underbed]: 1.89,
    [R.tie]: 1.89, [R.frayed]: 1.89, [R.bent]: 1.89, [R.released]: 1.89, [R.switchpole]: 2.05,
    [R.permit]: 1.89, [R.unfolded]: 1.89,
    [R.halter]: 1.74, [R.loose]: 1.74, [R.shielded]: 1.74, [R.unlocked]: 1.74, [R.thirst]: 1.74, [R.freed]: 1.74,
    [R.wages]: 1.86, [R.paid]: 1.86, [R.plugs]: 1.75, [R.empty]: 1.75, [R.tablet]: 1.78, [R.rubbing]: 1.78,
    [R.seam]: 1.67, [R.chipped]: 1.67, [R.cleft]: 1.67, [R.dugout]: 1.67,
    [R.grate]: 1.63, [R.unchained]: 1.63, [R.caught]: 1.63,
    [R.oiltap]: 1.58, [R.emptyvat]: 1.58, [R.bait]: 1.77, [R.hide]: 1.77,
    [R.saltbag]: 1.72, [R.spill]: 1.72, [R.laden]: 1.04, [R.leaking]: 1.04, [R.dregs]: 1.04, [R.weighed]: 1.82,
    [R.urn]: 1.86, [R.namedurn]: 1.86, [R.scraped]: 1.86, [R.shards]: 1.86,
    [R.firepit]: 1.84, [R.hotPit]: 1.84,
    [R.blanks]: 1.91, [R.cavity]: 1.91, [R.counter]: 1.85,
    [R.taut]: 1.41, [R.splitpin]: 1.41,
    [R.innLamp]: 1.78, [R.darkLamp]: 1.78,
    [R.crowBell]: 1.58, [R.houndBell]: 1.58, [R.eweBell]: 1.58, [R.wolfBell]: 1.58,
    [R.crowRung]: 1.58, [R.houndRung]: 1.58, [R.eweRung]: 1.58, [R.wolfRung]: 1.58,
    [R.defaced]: 1.94, [R.codex]: 1.74, [R.sealed]: 1.74,
    [R.carriage]: 1.75, [R.silent]: 1.75, [R.carriage1]: 1.75, [R.silent1]: 1.75, [R.carriage2]: 1.75, [R.silent2]: 1.75,
    [R.shelter]: 1.96, [R.bellows]: 1.79, [R.ashcart]: 1.87, [R.fired]: 1.87,
    [R.punt]: 1.42, [R.capstan]: 1.65, [R.fishnet]: 1.57, [R.barepost]: 1.57,
    [R.barn]: 1.94, [R.brokenBarn]: 1.94, [R.scorpion]: 1.77, [R.unstrung]: 1.77, [R.quarrel]: 1,
    [R.picker]: 1.97, [R.nailed]: 2.35, [R.balance]: 1.82, [R.sorting]: 1.96, [R.collars]: 2.03, [R.yoke]: 1.81, [R.comb]: 1.93,
    [R.eel]: 1.84, [R.boots]: 1.63, [R.kennel]: 1.9, [R.salt]: 1.9, [R.taper]: 1.86, [R.pelts]: 1.94,
    [R.keys]: 1.67, [R.folded]: 1.91, [R.bread]: 1.72, [R.clappers]: 1.96, [R.lasts]: 1.6, [R.compass]: 1.94,
    [R.scroll]: 1.94, [R.physic]: 1.84, [R.drained]: 1.84, [R.die]: 2.13, [R.slate]: 1.95, [R.boiler]: 1.9, [R.cradle]: 1.82,
    [R.grindstone]: 1.78, [R.crossbar]: 1.97, [R.shroud]: 1.72, [R.shoeing]: 1.76, [R.lift]: 2.06, [R.hatch]: 2.23, [R.trough]: 1.97,
    [R.spigot]: 1.93, [R.pail]: 2.01, [R.roll]: 1.69, [R.calendar]: 1.9, [R.leash]: 1.78, [R.screen]: 1.94, [R.bolt]: 1.85, [R.bare]: 1.78, [R.greatblade]: 1.78,
  },
  fieldset: { [F.spoils]: 1.78, [F.cell]: 1.68, [F.joiner]: 1.73, [F.scarecrow]: 1.6, [F.sheaves]: 1.75, [F.hayrack]: 2.1, [F.threshing]: 2.2, [F.skeps]: 2.1, [F.wax]: 2.1, [F.thorns]: 2.1, [F.straw]: 2.1, [F.burntHives]: 2.1, [F.shields]: 1.9, [F.spikes]: 2.1, [F.horsebones]: 2.1, [F.plough]: 2, [F.pavises]: 1.8, [F.gabions]: 1.9, [F.wargrave]: 1.6, [F.manger]: 1.8, [F.slabtomb]: 2.1, [F.tun]: 2.1, [F.skullcrates]: 1.9, [F.wellsweep]: 2.2, [F.cidermill]: 2.2 },
  marshset: {
    [M.creel]: 1.66, [M.beached]: 1.66, [M.drained]: 1.66, [M.cutSnare]: 2, [M.sprung]: 2, [M.wire]: 2,
    [M.waxChain]: 1.84, [M.melted]: 1.84,
    [M.lockhouse]: 2.25, [M.skiff]: 1.62,
    [M.brine]: 1.8, [M.dry]: 1.8, [M.valve]: 1.76, [M.sluiced]: 1.76,
    [M.eelpots]: 1.8, [M.reeds]: 1.8, [M.duckboard]: 2.1, [M.signpost]: 2, [M.mushlog]: 1.9, [M.bogstakes]: 2, [M.nets]: 2, [M.peat]: 1.9, [M.lamppole]: 2.1, [M.saltpan]: 1.8, [M.snare]: 2, [M.waxstump]: 1.7, [M.boatcoffin]: 2.1, [M.saltcasks]: 1.8 },
  cityset: Object.fromEntries(Array.from({ length: WICKET_FRAMES }, (_, i) => [S.wicket + i, WICKET_SCALE])),
  highset: {
    [H.toolcart]: 1.72, [H.shoring]: 1.82, [H.fallen]: 1.82, [H.testBell]: 1.89, [H.clapper]: 1.88,
    [H.bread]: 1.76, [H.eaten]: 1.76, [H.ration]: 1.76, [H.burnt]: 1.76,
    [H.tomb]: 1.74, [H.waiting]: 1.74, [H.epitaph]: 1.74, [H.jar]: 1.79, [H.broken]: 1.79,
    [H.cairn]: 2.1, [H.oresled]: 2, [H.winch]: 2.1, [H.braked]: 2.1, [H.bloomery]: 2.2, [H.bellmould]: 2.1, [H.windwall]: 2.1, [H.ramskulls]: 2.1, [H.pitprops]: 2, [H.oretub]: 1.7, [H.bellows]: 1.9, [H.ashcart]: 2, [H.urnsteps]: 1.9, [H.armillary]: 1.7, [H.lyejars]: 1.7, [H.giantbone]: 2.3 },
};
export const landSize = (kind: string, v: number): number => SIZE[kind]?.[v] ?? FULL;
