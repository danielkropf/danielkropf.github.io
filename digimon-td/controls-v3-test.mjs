import assert from 'node:assert/strict';
import { isRepeatedDecision as blocked } from './controls-v3.js';

const tap = { act: 'new', at: 20, x: 30, y: 90, detail: 1 };
const sameSpot = (act, after = 102, detail = 2) => ({ ...tap, act, at: tap.at + after, detail });
const card = { ...tap, act: 'card', card: 'cd', id: '1', left: '3' };
for (const act of ['new-confirm', 'recover-reset', 'confirm-import', 'cloud-choose-remote', 'guest-copy']) {
  assert(blocked(tap, sameSpot(act)), act);
  assert(blocked(tap, sameSpot(act, 250, 1)), 'touch count reset ' + act);
  assert(blocked(null, sameSpot(act, 210, 2)));
  assert(!blocked(tap, sameSpot(act, 520, 1)));
  assert(!blocked(tap, { ...sameSpot(act, 200, 1), x: 100 }));
}
for (const act of ['order', 'buy', 'equip', 'card', 'advance', 'egg', 'reroll', 'endless', 'backup-restore']) {
  const prev = { ...tap, act };
  assert(blocked(prev, sameSpot(act)), act);
  assert(blocked(prev, sameSpot(act, 145, 1)), 'two taps ' + act);
  assert(!blocked(prev, sameSpot(act, 650, 1)));
  assert(!blocked(prev, { ...sameSpot(act), y: 148 }));
}
const second = { ...card, ...sameSpot('card', 262), card: 'attack', left: '2' };
assert(!blocked(card, second), 'different offer, same ally, same location');
assert(!blocked(card, { ...second, id: '2', left: '3', card: 'cd' }), 'different ally');
assert(blocked(card, { ...second, at: 147 }), 'immediate accidental second tap');
assert(blocked(card, { ...second, card: 'cd' }), 'repeated click on same choice');
assert(blocked(card, { ...second, left: '3' }), 'same prompt');
assert(!blocked({ ...tap, act: 'egg', egg: 'botamon' }, { ...sameSpot('egg', 245), egg: 'punimon' }));
assert(blocked({ ...tap, act: 'buy' }, sameSpot('equip', 112)));
assert(!blocked(tap, sameSpot('cycle')));
assert(!blocked(tap, sameSpot('speed')));
assert(!blocked(tap, sameSpot('pause')));
console.log('PASS independent confirmation, accidental repeats, distinct cards, unrestricted targeting');
