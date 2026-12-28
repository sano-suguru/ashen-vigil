import { fieldErrand } from './field';
import { marshErrand } from './marsh';
import { highErrand } from './high';
import { cityErrand } from './city';
import type { Errand, ErrandRule } from './errand';
import type { Game } from '../game';

export function errandRule(g: Game, job: Errand): ErrandRule | undefined {
  switch (job.task.land) {
    case 'field': return fieldErrand(g,job);
    case 'marsh': return marshErrand(g,job);
    case 'high': return highErrand(g,job);
    case 'city': return cityErrand(g,job);
  }
}
