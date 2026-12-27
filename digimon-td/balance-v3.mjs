// Repeatable calibration only. No storage or network.
// node balance-v3.mjs [seeds per batch] [baseline|shop|random]
import { Run, createProfile, ITEMS } from './engine-v3.js';
import assert from 'node:assert/strict';

const n = Number(process.argv[2] || 100);
const mode = process.argv[3] || 'baseline';
assert(Number.isInteger(n) && n > 0 && n <= 10000);
assert(['baseline', 'shop', 'random'].includes(mode));
export function simulate(seed, starter, policy = 'baseline') {
  const g = new Run(createProfile(), seed);
  let rolls = seed;
  const randomIndex = (length) => {
    rolls = (Math.imul(rolls, 1103515245) + 12345) >>> 0;
    return Math.floor((rolls / 2 ** 32) * length);
  };
  g.selectEgg(g.eggOffers.indexOf(starter));
  let ticks = 0,
    cards = 0;
  while (!['victory', 'defeat'].includes(g.phase)) {
    if (g.phase === 'battle') {
      g.step(1 / 30);
      assert(++ticks < 60000, 'Battle failed to end');
      continue;
    }
    while (g.eggOffers) assert(g.selectEgg(policy === 'random' ? randomIndex(3) : 0));
    for (const a of g.team) {
      while (a.pending) {
        const offer = g.offers.find((x) => x.uid === a.uid);
        const i =
          policy === 'random'
            ? randomIndex(offer.cards.length)
            : offer.cards.findIndex(
                (x) => (x.id === 'heal' && a.hp / a.maxHp < 0.6) || x.id === 'attack' || x.id === 'global',
              );
        assert(g.takeCard(a.uid, Math.max(0, i)));
        cards++;
      }
    }
    if (g.shop && g.hp / g.maxHp < 0.8) g.buy('heal');
    if (policy === 'shop' && g.shop)
      for (const a of g.team) {
        if (a.equipment || g.coins < ITEMS.claw.cost) continue;
        assert(g.buy('claw'));
        assert(g.equip(a.uid, g.inventory.lastIndexOf('claw')));
      }
    assert(g.finishPrep());
  }
  return {
    win: g.victory,
    wave: g.wave,
    route: g.route[1],
    ticks,
    cards,
    falls: g.fallen.length,
    coins: g.coins,
    evolutions: g.history.length,
  };
}
const rows = [];
for (const starter of ['botamon', 'punimon', 'nyokimon']) {
  for (const batch of ['linear', 'spread']) {
    const sims = Array.from({ length: n }, (_, i) =>
      simulate(batch === 'linear' ? i + 1 : Math.imul(i + 1, 2654435761) >>> 0, starter, mode),
    );
    const wins = sims.filter((s) => s.win),
      losses = sims.filter((s) => !s.win);
    const avg = (field) => (wins.length ? wins.reduce((sum, w) => sum + w[field], 0) / wins.length : 0);
    rows.push({
      mode,
      starter,
      batch,
      n,
      wins: wins.length,
      falls: sims.reduce((sum, s) => sum + s.falls, 0),
      'win sec': +(avg('ticks') / 30).toFixed(2),
      'win cards': +avg('cards').toFixed(2),
      'win evolutions': +avg('evolutions').toFixed(2),
      'win coins': +avg('coins').toFixed(2),
      lossWaves: Object.entries(Object.groupBy(losses, (s) => s.wave))
        .map(([k, v]) => k + '×' + v.length)
        .join(' '),
    });
  }
}
console.table(rows);
