import assert from 'node:assert/strict';
import { routeButton, simulate } from './balance-v3.mjs';
import { WAVES, BIOMES, RULES_VERSION } from './engine-v3.js';

const fork = { biomeWave: WAVES, biome: 'forest', routeChoice: true };
assert.equal(routeButton(fork, 1), BIOMES.forest.next[1]);
assert.equal(routeButton({ ...fork, biomeWave: WAVES - 1 }), null);
assert.equal(routeButton({ ...fork, routeChoice: false }), null);
assert.equal(routeButton({ ...fork, biome: 'ice' }), null);
assert.throws(() => routeButton(fork, 'missing'));
for (const route of ['ice', 'ruins']) {
  const trace = [], replay = [];
  const result = simulate(10, 'botamon', 'baseline', { trace, route, verifyResume: true });
  const other = simulate(10, 'botamon', 'baseline', { trace: replay, route });
  assert.deepEqual(result, other);
  assert.deepEqual(trace, replay);
  assert.equal(result.maps, 1);
  const turn = trace.find((step) => step.from === WAVES);
  assert.equal(turn.rulesVersion, RULES_VERSION);
  assert.equal(turn.button, route);
  assert.equal(turn.destination, route);
  assert(!turn.purchases.includes('route'), 'Seed 10 must use its map card');
  assert(trace.some((s) => s.cards.some(([, id]) => id === 'navigation')));
  assert.equal(trace.filter((s) => s.button).length, 1);
  assert.equal(trace.length, result.wave);
  assert(trace.every((s) => s.queue.length && Number.isInteger(s.rngAfter)));
}
const trace = [];
simulate(2, 'botamon', 'baseline', { trace, route: 'ice', verifyResume: true });
assert(trace.some((t) => t.purchases.includes('route') && t.button === 'ice'));
for (const policy of ['shop', 'shield', 'core', 'random', 'none']) {
  const a = simulate(3, 'nyokimon', policy);
  assert.deepEqual(a, simulate(3, 'nyokimon', policy));
  if (policy === 'none') assert.equal(a.spent, 0);
}
console.log('PASS route selection, map card and purchase, deterministic traces, resume and calibration');
