import assert from 'node:assert/strict';
import {
  Run,
  SPECIES,
  TARGETS,
  MAX_TEAM,
  WAVES,
  BIOMES,
  ITEMS,
  SERVICES,
  REROLL_COST,
  chooseEvolution,
  createProfile,
  profileEntry,
  xpNeeded,
  stat,
} from './engine-v3.js';
let passes = 0;
function check(name, fn) {
  fn();
  passes++;
  console.log('PASS', name);
}
function start(seed = 1) {
  let g = new Run(createProfile(), seed);
  assert.equal(g.eggOffers.length, 3);
  g.selectEgg(g.eggOffers.indexOf('botamon'));
  return g;
}
function picks(g) {
  while (g.eggOffers) assert(g.selectEgg(0));
  for (const a of g.team) {
    while (a.pending) {
      let o = g.offers.find((x) => x.uid === a.uid);
      assert(o);
      let i = o.cards.findIndex(
        (x) => (x.id === 'heal' && a.hp / a.maxHp < 0.6) || x.id === 'attack' || x.id === 'global',
      );
      assert(g.takeCard(a.uid, Math.max(0, i)));
    }
  }
}
function finishClearedWave(g) {
  g.phase = 'battle';
  g.queue = [];
  assert(g.endWave());
}
check('T01/T02 choice, duplicates, capacity, independent state', () => {
  let g = start();
  assert.equal(g.team.length, 1);
  for (let i = 1; i < 5; i++) assert(g.add('botamon'));
  assert(!g.add('botamon'));
  g.team[0].hp = 2;
  assert(g.team[1].hp > 2);
  assert.equal(new Set(g.team.map((a) => a.uid)).size, 5);
});
check('T03 three maturity increments => three cards and fixed HP max gain, no heal', () => {
  let g = start(),
    a = g.team[0];
  let initial = a.maxHp;
  g.gain(a, xpNeeded(1) + xpNeeded(2) + xpNeeded(3));
  assert.equal(a.pending, 3);
  assert.equal(a.maturity, 4);
  assert.equal(a.maxHp, initial + 9);
  assert.equal(a.hp, initial);
  finishClearedWave(g);
  let j = 0;
  while (a.pending) {
    assert(g.takeCard(a.uid, 0));
    j++;
  }
  assert.equal(j, 3);
});
check('T04 evolution affinity > KP, locked C, conversion exactly once, next-wave checkpoint', () => {
  let g = start(5),
    a = g.team[0];
  a.species = 'agumon';
  a.maturity = 9;
  a.formKills = 4;
  a.affinity = { greymon: 2, darktyrannomon: 1 };
  a.formUp.attack = 1;
  a.cardHistory = ['attack'];
  assert.equal(
    chooseEvolution(a, g.profile, () => 0),
    'greymon',
  );
  a.affinity.darktyrannomon += 3;
  assert.equal(
    chooseEvolution(a, g.profile, () => 0),
    'darktyrannomon',
  );
  g.profile.unlocked = g.profile.unlocked.filter((x) => x !== 'darktyrannomon');
  a.affinity.darktyrannomon = 99;
  assert.equal(
    chooseEvolution(a, g.profile, () => 0),
    'greymon',
  );
  g.profile.unlocked.push('darktyrannomon');
  a.affinity.darktyrannomon = 4;
  assert(g.evolve(a));
  assert.equal(a.species, 'darktyrannomon');
  assert.equal(a.bonus.attack, 3);
  assert.deepEqual(a.affinity, {});
  assert.equal(a.cardHistory.length, 0);
  g.startWave();
  let snap = g.snapshot();
  g.step(10);
  let r = Run.restore(g.snapshot());
  assert.equal(r.team[0].species, 'darktyrannomon');
  assert.equal(r.team[0].bonus.attack, 3);
  assert.deepEqual(r.queue, snap.queue);
  assert.equal(r.time, 0);
});
check('T05 all target modes: HP raw and percentage distinct plus distance/speed', () => {
  let g = start(),
    a = g.team[0];
  g.enemies = [
    { id: 1, y: 490, hp: 80, maxHp: 400, speed: 8 },
    { id: 2, y: 450, hp: 40, maxHp: 50, speed: 10 },
    { id: 3, y: 0, hp: 10000, maxHp: 10000, speed: 999 },
  ];
  const expected = [1, 2, 2, 1, 1, 2, 2];
  for (let i = 0; i < 7; i++) {
    a.target = i;
    assert.equal(g.targets(a)[0].id, expected[i]);
  }
});
check(
  'T06/T07 damage spill, permanent loss, equipment return, replacement does not spend regular recruitment',
  () => {
    let g = start();
    g.add('punimon');
    g.team[0].hp = 10;
    g.team[0].equipment = 'claw';
    g.team[1].hp = 100;
    g.takeDamage(100);
    assert.equal(g.team.length, 1);
    assert.equal(g.team[0].hp, 10);
    assert.deepEqual(g.inventory, ['claw']);
    assert.equal(g.replacements, 1);
    g.wave = 2;
    finishClearedWave(g);
    assert.equal(g.normalEggs, 1);
    g.selectEgg(0);
    assert.equal(g.replacements, 0);
    assert.equal(g.normalEggs, 1);
    g.selectEgg(0);
    assert.equal(g.team.length, 3);
    assert.equal(g.normalEggs, 0);
    g.takeDamage(10000);
    assert.equal(g.phase, 'defeat');
  },
);
check('T08 shop buy, transfer, reroll and no duplicate inventory', () => {
  let g = start();
  g.add('punimon');
  g.coins = 100;
  g.shop = true;
  assert(g.buy('claw'));
  const afterClaw = 100 - ITEMS.claw.cost;
  assert.equal(g.coins, afterClaw);
  assert(g.equip(g.team[0].uid, 0));
  assert(g.equip(g.team[0].uid, -1));
  assert(g.equip(g.team[1].uid, 0));
  assert.equal(g.inventory.length, 0);
  g.eggOffers = g.drawEggs();
  assert(!g.reroll());
  assert.equal(g.coins, afterClaw);
  g.profile.unlocked.push('pabumon');
  assert(g.reroll());
  assert.equal(g.coins, afterClaw - REROLL_COST);
  g.team[0].hp = 1;
  assert(g.buy('heal'));
  assert(g.team[0].hp > 1);
  assert.equal(g.coins, afterClaw - REROLL_COST - SERVICES.heal);
});
check('T09 route choice unlocked, no dynamic scaling, bounded path', () => {
  let g = start();
  g.biomeWave = WAVES;
  g.shop = true;
  g.coins = 50;
  assert(g.buy('route'));
  assert.equal(g.coins, 50 - SERVICES.route);
  assert(g.finishPrep('ice'));
  assert.equal(g.biome, 'ice');
  assert.equal(g.biomeWave, 1);
  assert.equal(g.routeChoice, false);
});
check('T10 defeat keeps XP and only traversed forms gain milestones', () => {
  let g = start(),
    a = g.team[0];
  a.forms = ['botamon', 'koromon'];
  a.species = 'koromon';
  a.ledger.koromon = { seconds: 100, damage: 1000, kills: 15, healing: 0, joinedWave: 1 };
  let e = { name: 'Boss', xp: 3, boss: true };
  g.kill(e, a);
  g.takeDamage(10000);
  assert.equal(g.profile.records.wins, 0);
  assert(profileEntry(g.profile, 'botamon').marks.includes('Chefe: Boss'));
  assert(profileEntry(g.profile, 'koromon').marks.includes('Chefe: Boss'));
  assert.equal(profileEntry(g.profile, 'agumon').marks.length, 0);
  assert(profileEntry(g.profile, 'koromon').xp > 0);
});
check('T11/T12 deterministic wave restart, preserve before wave and mid-prep choices', () => {
  let g = start(55);
  g.finishPrep();
  let snap = g.snapshot();
  let a = Run.restore(snap),
    b = Run.restore(snap);
  for (let t = 0; t < 3000 && a.phase === 'battle' && b.phase === 'battle'; t++) {
    a.step(1 / 30);
    b.step(1 / 30);
  }
  assert.deepEqual(a.snapshot(), b.snapshot());
  let c = Run.restore(g.snapshot());
  assert.equal(c.time, 0);
  assert.deepEqual(c.queue, snap.queue);
  g.team[0].hp = 1;
  assert.equal(Run.restore(g.snapshot()).team[0].hp, snap.team[0].hp);
});
let wins = 0,
  losses = 0;
check('T14 10 full seeded simulation runs incl. victory, defeat, endless', () => {
  for (let seed = 1; seed <= 10; seed++) {
    let g = start(seed);
    let ticks = 0;
    while (!['victory', 'defeat'].includes(g.phase) && ticks < 100000) {
      if (g.phase === 'prep') {
        picks(g);
        if (g.shop && g.coins >= SERVICES.heal && g.hp / g.maxHp < 0.8) g.buy('heal');
        const branches = BIOMES[g.biome].next;
        const route = g.routeChoice && g.biomeWave === WAVES ? branches[seed % branches.length] : null;
        assert(g.finishPrep(route));
      } else {
        g.step(1 / 30);
        ticks++;
      }
    }
    assert(['victory', 'defeat'].includes(g.phase));
    if (g.phase === 'victory') {
      wins++;
      assert.equal(g.profile.records.wins, 1);
      assert.equal(g.endlessPrepPending, true);
      const original = g.snapshot();
      g = Run.restore(original);
      assert.deepEqual(g.snapshot(), original);
      assert(g.continueEndless());
      assert.equal(g.phase, 'prep');
      assert.deepEqual(g.offers, original.offers);
      assert(g.endless);
      assert(!g.continueEndless());
      picks(g);
      assert(g.finishPrep());
      assert.equal(g.phase, 'battle');
      assert.equal(g.wave, 10);
      assert.equal(g.profile.records.wins, 1);
    } else {
      losses++;
      assert.equal(g.profile.records.wins, 0);
    }
  }
  assert(wins > 0 && losses > 0);
});
console.log(passes + ' suites passed, ' + wins + ' victories, ' + losses + ' defeats');
