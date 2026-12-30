import { baseStats } from './progress.js';
import { cardStats } from './cards.js';

import { applyGlobal } from './global.js';
export {GLOBAL_TREE} from './global.js';
export function stats(s,p) {
  const raw=applyGlobal(s.profile,baseStats(s.profile,p));
  return s.run ? cardStats(s,p,raw) : raw;
}
export function capacity(s) {
  return s.profile.partners.reduce((n,p)=>n+stats(s,p).hp,0);
}
