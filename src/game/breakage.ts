// 倒れた後には型が変わる。折る直前の姿で、残骸から飛ぶ物と聞こえる音を決める。
import type { Prop } from '../world/zone';
import { FIELDHOLD as F } from '../world/land/fieldhold';
import { MARSHHOLD as M } from '../world/land/marshhold';
import { HIGHHOLD as H } from '../world/land/highhold';
import { CITYHOLD as C } from '../world/land/cityhold';

export type Material = 'timber' | 'iron' | 'swords' | 'stone' | 'soil' | 'bone' | 'wax' | 'egg' | 'pot' | 'glass'
  | 'raft' | 'bell' | 'quill' | 'silk' | 'rope' | 'skin' | 'vat';

const BY_KIND: Record<string, Partial<Record<number,Material>>> = {
  fieldhold:{
    [F.GRILLE]:'iron', [F.BLADEWALL]:'swords', [F.PARAPET]:'stone',
    [F.CHAINPOST]:'iron', [F.CAGE]:'iron', [F.LOAD]:'rope', [F.WINDER]:'rope', [F.WINDLASS]:'rope',
    [F.SWORDRACK]:'swords', [F.EARTHPIER]:'soil', [F.ASHLARS]:'stone',
  },
  marshhold:{
    [M.pier]:'stone', [M.belfry]:'bell', [M.raft]:'raft', [M.cairn]:'stone',
    [M.screen]:'stone', [M.stand]:'wax', [M.lectern]:'quill', [M.mooring]:'rope',
    [M.clutch]:'egg', [M.jar]:'pot', [M.vat]:'vat', [M.rushlight]:'wax',
  },
  highhold:{
    [H.RIB]:'bone', [H.BUNDLE]:'bone', [H.LENS]:'glass', [H.CANDLES]:'wax',
    [H.SHARD]:'stone', [H.SCREEN]:'silk', [H.DRUM]:'skin',
  },
  cityhold:{
    [C.pier]:'stone', [C.tally]:'stone', [C.names]:'stone', [C.shelf]:'bone',
    [C.helm]:'iron', [C.sword]:'swords', [C.lamp]:'wax',
  },
};
export const debrisOf = (p: Prop): Material => BY_KIND[p.kind]?.[p.variant] ?? 'timber';
