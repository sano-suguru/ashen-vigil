import { smith, herbalist, lookout, priest } from './home';
import { tobias, tollboy, widow, broker } from './field';
import { vera, cook, foreman } from './high';
import { nun, waiting, warder } from './city';
import { nils, sinker, eelwife } from './marsh';
import type { Person } from './person';

export const SURVIVORS: Record<string, Person> = {
  smith, herbalist, lookout, priest,
  tobias: tobias(false), deserter: tobias(true), tollboy, widow, broker,
  vera: vera(false), miner: vera(true), cook, foreman,
  nils: nils(false), ferry: nils(true), sinker, eelwife,
  waif: waiting(false), child: waiting(true), warder, nun,
};

export { gesture } from './person';
