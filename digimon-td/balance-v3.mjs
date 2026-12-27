// Seeded player inputs only. The policy never consumes the combat generator.
// node balance-v3.mjs [seeds per batch] [baseline|shop|random|none|shield|core]
import { Run, createProfile, ITEMS, BIOMES, WAVES, TARGETS } from './engine-v3.js';
import assert from 'node:assert/strict';

export const starters = ['botamon', 'punimon', 'nyokimon'];
const policies = ['baseline', 'shop', 'random', 'none', 'shield', 'core'];
export const spreadSeed = (n) => Math.imul(n, 2654435761) >>> 0;
export function routeButton(run, index = 0) {
  const exits = BIOMES[run.biome].next;
  if (run.biomeWave < WAVES || !run.routeChoice || exits.length < 2) return null;
  const route = typeof index === 'string' ? index : exits[index % exits.length];
  assert(exits.includes(route), 'No such route button ' + route);
  return route;
}
export function recommendedCard(a, cards) {
  return Math.max(0, cards.findIndex((c) =>
    (c.id === 'heal' && a.hp / a.maxHp < 0.6) || c.id === 'attack' || c.id === 'global'));
}

// Only observe events. Keep instrumentation out of the serialized game state.
const observations = new WeakMap();
class ObservedRun extends Run {
  spawn(q) {
    super.spawn(q);
    if (!q.boss) return;
    const e = this.enemies.at(-1);
    observations.get(this).push({ biome: this.biome, id: e.enemyId, attacks: 0,
      activated: false, killed: false, entered: this.time });
  }
  bossAction(e, healed) {
    super.bossAction(e, healed);
    observations.get(this).at(-1).activated = true;
  }
  enemyAttack(e) {
    if (e.boss) observations.get(this).at(-1).attacks++;
    super.enemyAttack(e);
  }
  kill(e, owner) {
    if (e.boss && !e.dead) {
      const boss = observations.get(this).at(-1);
      boss.killed = true;
      boss.seconds = +(this.time - boss.entered).toFixed(2);
      boss.remaining = this.enemies.filter((other) => !other.dead && other !== e).length;
    }
    return super.kill(e, owner);
  }
}

export function simulate(seed, starter, policy = 'baseline', options = {}) {
  const { team = 'first', aim = 0, route, trace, profile = createProfile() } = options;
  assert(policies.includes(policy) && ['first', 'repeat', 'rotate'].includes(team));
  assert(Number.isInteger(aim) && TARGETS[aim]);
  const g = new ObservedRun(profile, seed);
  const bosses = [];
  observations.set(g, bosses);
  let rolls = seed;
  const randomIndex = (length) => {
    rolls = (Math.imul(rolls, 1103515245) + 12345) >>> 0;
    return Math.floor((rolls / 2 ** 32) * length);
  };
  let recruits = 0, misses = 0, ticks = 0, cards = 0, spent = 0, maps = 0;
  const recruit = () => {
    const desired = recruits && team === 'first' ? null : team === 'rotate'
      ? starters[(starters.indexOf(starter) + recruits) % starters.length] : starter;
    let index = g.eggOffers.indexOf(desired);
    if (index < 0) {
      assert(recruits, 'Starter not offered');
      // Additional unlocked babies can displace one member of a planned team.
      if (desired) misses++;
      index = policy === 'random' ? randomIndex(g.eggOffers.length) : 0;
    }
    assert(g.selectEgg(index));
    const a = g.team.at(-1);
    for (let i = 0; i < aim; ++i) assert(g.cycle(a.uid));
    recruits++;
    return a.species;
  };
  const first = recruit();
  while (!['victory', 'defeat'].includes(g.phase)) {
    if (g.phase === 'battle') {
      while (g.phase === 'battle') {
        g.step(1 / 30);
        assert(++ticks < 60000, 'Battle failed to end');
      }
      continue;
    }
    assert.equal(g.phase, 'prep');
    const turn = trace && { from: g.wave, rngBefore: g.rngState, eggs: g.wave ? [] : [first],
      cards: [], purchases: [], rulesVersion: g.rulesVersion };
    while (g.eggOffers) {
      const egg = recruit();
      turn?.eggs.push(egg);
    }
    for (const a of g.team) {
      while (a.pending) {
        const offer = g.offers.find((x) => x.uid === a.uid);
        const i = policy === 'random' ? randomIndex(offer.cards.length) : recommendedCard(a, offer.cards);
        turn?.cards.push([a.uid, offer.cards[i].id]);
        assert(g.takeCard(a.uid, i));
        cards++;
      }
    }
    const budget = g.coins;
    if (policy !== 'none' && g.shop && g.hp / g.maxHp < 0.8 && g.buy('heal')) turn?.purchases.push('heal');
    const exits = BIOMES[g.biome].next;
    if (route && g.biomeWave === WAVES && exits.length > 1 && !g.routeChoice) {
      assert(g.buy('route'), 'Route unavailable for paired trial');
      turn?.purchases.push('route');
    }
    const item = policy === 'shop' ? 'claw' : policy;
    if (Object.hasOwn(ITEMS, item) && g.shop) {
      for (const a of g.team) {
        if (a.equipment || !g.canBuy(item)) continue;
        assert(g.buy(item));
        assert(g.equip(a.uid, g.inventory.lastIndexOf(item)));
        turn?.purchases.push([item, a.uid]);
      }
    }
    spent += budget - g.coins;
    const selection = routeButton(g, route ?? (policy === 'random' && exits.length > 1
      && g.routeChoice && g.biomeWave === WAVES ? randomIndex(exits.length) : seed));
    if (selection) maps++;
    if (turn) {
      turn.rngAtAdvance = g.rngState;
      turn.button = selection;
    }
    const restored = options.verifyResume && Run.restore(g.snapshot());
    assert(g.finishPrep(selection));
    if (restored) {
      assert(restored.finishPrep(selection));
      assert.deepEqual(restored.snapshot(), g.snapshot(), 'Resume changed the route or the next wave');
    }
    if (selection) assert.equal(g.biome, selection);
    if (turn) trace.push({ ...turn, wave: g.wave, destination: g.biome, rngAfter: g.rngState,
      queue: g.queue.map((e) => [e.type, e.x]), team: g.team.map((a) => [a.uid, a.species, a.hp, a.target]) });
  }
  return {
    win: g.victory, wave: g.wave, route: g.route[1], maps, ticks, cards, bosses, misses, spent,
    reserved: g.phase === 'victory' ? g.team.reduce((n, a) => n + a.pending, 0) : 0,
    falls: g.fallen.length, coins: g.coins, evolutions: g.history.length, rng: g.rngState,
  };
}

export function batch(n, mode) {
  assert(Number.isInteger(n) && n > 0 && n <= 10000);
  const rows = [];
  for (const starter of starters) {
    for (const group of ['linear', 'spread']) {
      const sims = Array.from({ length: n }, (_, i) =>
        simulate(group === 'linear' ? i + 1 : spreadSeed(i + 1), starter, mode));
      const wins = sims.filter((s) => s.win), losses = sims.filter((s) => !s.win);
      const avg = (field) => wins.length ? wins.reduce((sum, w) => sum + w[field], 0) / wins.length : 0;
      rows.push({
        mode, starter, group, n, wins: wins.length, maps: sims.filter((s) => s.maps).length,
        falls: sims.reduce((sum, s) => sum + s.falls, 0), 'win sec': +(avg('ticks') / 30).toFixed(2),
        'win cards': +avg('cards').toFixed(2), 'reserved': +avg('reserved').toFixed(2),
        'win evolutions': +avg('evolutions').toFixed(2), 'win coins': +avg('coins').toFixed(2),
        lossWaves: Object.entries(Object.groupBy(losses, (s) => s.wave))
          .map(([k, v]) => k + '×' + v.length).join(' '),
      });
    }
  }
  return rows;
}
if (import.meta.main) console.table(batch(Number(process.argv[2] || 100), process.argv[3] || 'baseline'));
