// T11/T12: deterministic browser-independent regressions. In-memory storage only.
import assert from 'node:assert/strict';
import { Run, createProfile, xpNeeded, ITEMS } from './engine-v3.js';
import { slot, SaveStore, validateSave, prepareSave } from './save-store.js';
import { saveFingerprint } from './save-reconcile.js';

function memory() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw Error('QuotaExceededError');
      data.set(key, String(value));
    },
    removeItem: (key) => data.delete(key),
  };
}
function start(seed = 7) {
  const g = new Run(createProfile(), seed);
  assert(g.selectEgg(g.eggOffers.indexOf('botamon')));
  return g;
}
function payload(g) {
  const run = g.snapshot();
  return { profile: structuredClone(run.profile), run };
}
function reopen(g) {
  const storage = memory();
  const save = payload(g);
  new SaveStore('a', storage).write(save);
  const disk = new SaveStore('a', storage).read();
  assert.deepEqual(disk.run, save.run);
  return Run.restore(disk.run);
}

// Legacy 0.3.1 envelope without owner/format, with a positional affinity pair.
const old = start();
old.wave = old.biomeWave = 1;
old.gain(old.team[0], xpNeeded(1) + xpNeeded(2));
old.team[0].hp = old.team[0].maxHp;
old.phase = 'battle';
old.queue = [];
old.endWave();
old.offers[0].cards = [
  {
    id: 'attack',
    name: 'Força',
    desc: '+5 ataque nesta forma',
    inherit: '+3 ataque',
    add: { attack: 3 },
    aff: [3, -1],
  },
  {
    id: 'def',
    name: 'Resistência',
    desc: '+2 defesa nesta forma',
    inherit: '+1 defesa',
    add: { def: 1 },
    aff: [-1, 3],
  },
  {
    id: 'heal',
    name: 'Recuperação',
    desc: 'Cura 25% do HP máximo',
    inherit: 'Efeito imediato; sem bônus',
    add: {},
    aff: [0, 0],
    global: true,
  },
];
const legacy = payload(old);
delete legacy.run.lastWave;
delete legacy.run.rulesVersion;
delete legacy.run.firstBiomeCredited;
delete legacy.run.endlessPrepPending;
delete legacy.run.profile.firstBiomeClears;
delete legacy.profile.firstBiomeClears;
const storage = memory();
const raw = JSON.stringify(legacy);
storage.setItem(slot(null), raw);
const guest = new SaveStore(null, storage);
const resumed = guest.read();
assert.deepEqual(resumed, legacy);
assert.equal(storage.getItem(slot(null)), raw, 'legacy read should be lossless');
guest.write(resumed);
const migrated = guest.read();
assert.equal(migrated.format, 2);
assert.equal(saveFingerprint(migrated), saveFingerprint(legacy));
assert.equal(new SaveStore('a', storage).read(), null, 'no implicit adoption');
const prep = Run.restore(migrated.run);
prep.refreshOffers();
assert.deepEqual(prep.offers[0].cards.slice(0, 2), old.offers[0].cards.slice(0, 2));
assert.notEqual(prep.offers[0].cards[2].id, 'heal', 'replace obsolete full-HP heal only');
const checked = prep.snapshot();
prep.refreshOffers();
assert.deepEqual(prep.snapshot(), checked, 'loading a second time may not reroll offers');
assert(prep.takeCard(prep.team[0].uid, 0));
assert.equal(prep.team[0].formUp.attack, 1);
assert.equal(prep.team[0].pending, 1);
assert.equal(prep.offers.length, 1);
assert.deepEqual(reopen(prep).snapshot(), prep.snapshot(), 'leave one individual choice pending');
console.log('PASS T11 legacy guest migration, prior card and pending preparation');

// A migration that creates one missing level-up must be idempotent. If the
// browser cannot save the recovery copy, the old source must remain readable.
const partial = structuredClone(legacy);
partial.run.team[0].xp = xpNeeded(partial.run.team[0].maturity) - 1e-12;
const migratedPartial = prepareSave(partial);
assert(migratedPartial.migrated);
assert.equal(migratedPartial.payload.run.team[0].pending, partial.run.team[0].pending + 1);
assert.equal(migratedPartial.payload.run.offers.length, 1);
assert.deepEqual(prepareSave(migratedPartial.payload).payload, migratedPartial.payload);
const protectedMemory = memory();
const prior = JSON.stringify({ ...partial, format: 2, owner: 'a' });
protectedMemory.setItem(slot('a'), prior);
const updating = new SaveStore('a', protectedMemory);
updating.read();
protectedMemory.full = true;
assert.throws(() => updating.write(migratedPartial.payload));
assert.equal(protectedMemory.getItem(updating.key), prior);
protectedMemory.full = false;
updating.write(migratedPartial.payload);
assert.equal(protectedMemory.getItem(updating.key + ':recovery:local'), prior);
const silent = memory();
silent.setItem = () => {};
const unconfirmed = new SaveStore('a', silent);
assert.throws(() => unconfirmed.write(migratedPartial.payload), /confirmou/);
assert.throws(() => unconfirmed.backup(migratedPartial.payload, 'teste'), /confirmou/);
assert.equal(unconfirmed.last, null);
console.log('PASS T11 XP migration, original preserved under quota and silent writes rejected');

const tab1 = new SaveStore('a', storage);
const tab2 = new SaveStore('a', storage);
assert.equal(tab1.read(), null);
assert.equal(tab2.read(), null);
tab1.write(payload(prep));
assert.throws(() => tab2.write(legacy));
assert.deepEqual(tab1.read().run, prep.snapshot());
storage.setItem(slot('b'), storage.getItem(slot('a')));
assert.throws(() => new SaveStore('b', storage).read(), 'owner mismatch');
const corrupt = new SaveStore('broken', storage);
storage.setItem(corrupt.key, '{"invalid":');
assert.throws(() => corrupt.read());
assert.throws(() => corrupt.write(legacy));
storage.full = true;
assert.throws(() => corrupt.quarantine());
assert.equal(storage.getItem(corrupt.key), '{"invalid":');
storage.full = false;
corrupt.quarantine();
assert.equal(storage.getItem(corrupt.key), null);
assert([...storage.data.values()].includes('{"invalid":'));
console.log('PASS T11 stale local tab, owner mismatch, recovery under full quota');

const game = start();
assert(game.add('punimon'));
const uid = game.team[1].uid;
game.coins = 90;
game.shop = true;
assert(game.buy('claw') && game.buy('shield'));
assert(game.equip(uid, 0));
game.team[1].hp -= 7;
assert(game.order(uid, -1));
assert(game.cycle(uid));
assert(game.finishPrep());
const initial = payload(game);
validateSave(initial);
for (let i = 0; i < 250; i++) game.step(1 / 30);
assert(game.time > 0 && game.queue.length < initial.run.queue.length);
assert(game.cycle(uid));
const replay = reopen(game);
assert.deepEqual(replay.snapshot(), initial.run);
assert.equal(replay.time, 0);
assert.equal(replay.team[0].uid, uid);
assert.equal(replay.team[0].equipment, 'claw');
assert.deepEqual(replay.inventory, ['shield']);
assert.equal(replay.coins, 90 - ITEMS.claw.cost - ITEMS.shield.cost);
console.log('PASS T11 mid-wave exit restores purchases, inventory, order, HP, targeting and queue');

const invalid = {
  'unknown schema': (s) => s.run.schema++,
  'future rules': (s) => s.run.rulesVersion++,
  'inconsistent enemy identity': (s) => (s.run.queue[0].enemyId = 'missing'),
  'unknown envelope': (s) => (s.format = 999),
  'profile mismatch': (s) => s.profile.currency++,
  'empty queue': (s) => (s.run.queue = []),
  'unknown enemy': (s) => (s.run.queue[0].type = 9999),
  'active enemy in initial checkpoint': (s) => (s.run.enemies = [{}]),
  'zero HP in live team': (s) => (s.run.team[0].hp = 0),
  'dead member in live team': (s) => (s.run.team[0].alive = false),
  'missing kill count': (s) => delete s.run.team[0].formKills,
  'fractional priority': (s) => (s.run.team[0].target = 2.5),
  'duplicate UID': (s) => (s.run.team[1].uid = s.run.team[0].uid),
  'missing ledger': (s) => delete s.run.team[0].ledger,
  'invalid speed': (s) => (s.run.speed = 0),
  'egg formatted as list': (s) => (s.run.lastWave.eggUnlocked = ['pabumon']),
  'grown form as egg': (s) => (s.run.lastWave.eggUnlocked = 'agumon'),
  'invalid boss count': (s) => (s.run.lastWave.bossMove = { uses: 0, healed: 1 }),
};
for (const [name, mutate] of Object.entries(invalid)) {
  const candidate = structuredClone(initial);
  mutate(candidate);
  assert.throws(() => validateSave(candidate), name);
}
console.log('PASS T11 malformed checkpoints rejected:', Object.keys(invalid).length);

// Model a 60 Hz refresh loop, grouping fixed ticks at 1/2/4x. Compare entire
// post-wave snapshots, including RNG, HP, offers, permanent XP and rewards.
function simulate(entry, speed) {
  let g = Run.restore(entry);
  const states = [];
  let frames = 0;
  g.speed = speed;
  while (g.phase === 'prep') {
    while (g.eggOffers) assert(g.selectEgg(0));
    while (g.offers.length) assert(g.takeCard(g.offers[0].uid, 0));
    if (g.shop && g.canBuy('heal')) assert(g.buy('heal'));
    assert(g.finishPrep());
    let carry = 0;
    while (g.phase === 'battle') {
      assert(++frames < 100000, 'wave failed to finish');
      carry += g.speed / 60;
      while (carry >= 1 / 30 && g.phase === 'battle') {
        g.step(1 / 30);
        carry -= 1 / 30;
      }
    }
    g = reopen(g);
    const state = g.snapshot();
    delete state.speed;
    states.push(state);
  }
  assert(['defeat', 'victory'].includes(g.phase));
  const before = payload(g);
  g.settle(g.phase === 'victory');
  assert.deepEqual(payload(g), before, 'restored result may not credit rewards again');
  return { states, frames };
}
for (let seed = 1; seed <= 12; seed++) {
  const entry = start(seed).snapshot();
  const normal = simulate(entry, 1);
  for (const speed of [2, 4]) {
    const fast = simulate(entry, speed);
    assert.deepEqual(fast.states, normal.states, 'different logical result at ' + speed + '× seed ' + seed);
    assert(fast.frames < normal.frames);
  }
}
console.log('PASS T12 12 seeds at 1/2/4x, equal logical states after each wave, no double settlement');
