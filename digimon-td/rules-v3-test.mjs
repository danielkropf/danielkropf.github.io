import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ENEMIES, slug } from './data.js';
import {
  Run,
  SPECIES,
  PATHS,
  BIOMES,
  MAX_TEAM,
  ITEMS,
  babies,
  CARDS,
  TYPES,
  matchup,
  createProfile,
  profileEntry,
  affinityFor,
  evolutionConditions,
  chooseEvolution,
  stat,
  xpNeeded,
  CAP,
  cardUseful,
  cardPreview,
  effectDescription,
  bossDescription,
  WAVES,
  WALL,
} from './engine-v3.js';

function start(initial = 'botamon', seed = 1) {
  const p = createProfile();
  if (!p.unlocked.includes(initial)) p.unlocked.push(initial);
  const r = new Run(p, seed);
  r.eggOffers = [initial];
  assert(r.selectEgg(0));
  return r;
}
function place(r, id) {
  const a = r.team[0];
  a.species = id;
  a.forms = [id];
  a.ledger = { [id]: { seconds: 0, damage: 0, kills: 0, healing: 0, joinedWave: 0 } };
  a.hp = a.maxHp = SPECIES[id].hp;
  return a;
}
function finish(r) {
  for (let i = 0; r.phase === 'battle' && i < 8000; i++) r.step(1 / 30);
  assert.notEqual(r.phase, 'battle');
}
function next(r) {
  while (r.eggOffers) assert(r.selectEgg(0));
  while (r.offers.length) assert(r.takeCard(r.offers[0].uid, 0));
  assert(r.finishPrep());
}
function check(name, test) {
  test();
  console.log('PASS', name);
}

check('Catálogo: ativos, grafo alcançável, golpes e biomas', () => {
  const visited = new Set();
  function visit(id) {
    assert(Object.hasOwn(SPECIES, id), id);
    if (visited.has(id)) return;
    visited.add(id);
    const s = SPECIES[id];
    assert(existsSync(new URL('./assets/sprites/' + id + '.png', import.meta.url)));
    assert(s.skill && s.kind && s.element && s.role && s.attack > 0 && s.cd > 0 && s.range > 0);
    for (const destination of s.next) {
      const path = PATHS[id][destination];
      assert(path.threshold > 0 && path.required <= path.criteria.length);
      assert(SPECIES[destination].stage > s.stage);
      visit(destination);
    }
  }
  for (const id of babies) {
    assert(existsSync(new URL('./assets/eggs/' + id + '.png', import.meta.url)));
    visit(id);
  }
  assert.equal(visited.size, Object.keys(SPECIES).length);
  const seen = new Set(['forest']);
  for (const id of seen) {
    const b = BIOMES[id];
    assert(bossDescription(id).includes(ENEMIES[b.boss].name));
    for (const index of [...b.foes, b.boss]) {
      const enemy = ENEMIES[index];
      assert(enemy.cd > 0 && enemy.hp > 0);
      assert(existsSync(new URL('./assets/sprites/' + slug(enemy.name) + '.png', import.meta.url)));
    }
    for (const destination of b.next) seen.add(destination);
  }
  assert.equal(seen.size, Object.keys(BIOMES).length);
});

check('T02/T03: estados independentes, teto e limites úteis', () => {
  const r = start(),
    a = r.team[0];
  assert(r.add(a.species));
  const b = r.team[1];
  a.hp = 1;
  a.affinity.koromon = 3;
  r.gain(a, 10);
  const [x, y] = Run.restore(r.snapshot()).team;
  assert.notEqual(x.hp, y.hp);
  assert.notEqual(x.xp, y.xp);
  assert.deepEqual(y.affinity, {});
  assert.deepEqual(b.formUp, a.formUp);
  a.maturity = CAP - 1;
  r.gain(a, xpNeeded(CAP - 1) + 20);
  r.gain(a, 20);
  assert.equal(a.maturity, CAP);
  assert.equal(a.pending, 1);
  assert.equal(a.xp, 0);
  a.formUp.cd = 100;
  a.formUp.range = 100;
  a.formUp.talent = 100;
  a.hp = a.maxHp;
  assert(r.availableCards(a).every((c) => !['heal', 'range', 'cd', 'talent'].includes(c.id)));
});

check('T04: KP distintos, sorteio, afinidade, requisitos e terceiro destino independente', () => {
  const r = start(),
    a = place(r, 'agumon');
  a.maturity = 9;
  a.formKills = 4;
  a.formUp.attack = 1;
  assert(evolutionConditions(a, 'greymon').kp > evolutionConditions(a, 'darktyrannomon').kp);
  assert.equal(
    chooseEvolution(a, r.profile, () => 0.999),
    'greymon',
  );
  a.hp = 1;
  a.formUp.attack = 0;
  assert.equal(evolutionConditions(a, 'greymon').kp, evolutionConditions(a, 'darktyrannomon').kp);
  assert.equal(
    chooseEvolution(a, r.profile, () => 0),
    'greymon',
  );
  assert.equal(
    chooseEvolution(a, r.profile, () => 0.999),
    'darktyrannomon',
  );
  a.affinity.darktyrannomon = 100;
  a.formKills = 0;
  a.maturity = 7;
  assert.equal(
    chooseEvolution(a, r.profile, () => 0),
    null,
  );
  a.formKills = 4;
  a.maturity = 6;
  a.hp = a.maxHp;
  assert.equal(
    chooseEvolution(a, r.profile, () => 0),
    null,
  );
  a.maturity = 9;
  PATHS.agumon.ogremon = { ...PATHS.agumon.greymon, weights: { attack: -7 } };
  SPECIES.agumon.next.push('ogremon');
  try {
    a.pending = 1;
    r.offers = [{ uid: a.uid, cards: [CARDS.find((c) => c.id === 'attack')] }];
    assert(r.takeCard(a.uid, 0));
    assert.equal(a.affinity.greymon, 3);
    assert.equal(a.affinity.darktyrannomon, 99);
    assert.equal(a.affinity.ogremon, -7);
  } finally {
    SPECIES.agumon.next.pop();
    delete PATHS.agumon.ogremon;
  }
});

check('T04/T08: herança única, slot preservado, duas evoluções e carta de nível', () => {
  const r = start(),
    a = r.team[0];
  a.maturity = 8;
  a.equipment = 'claw';
  a.bonus.attack = 2;
  a.formUp.attack = 1;
  a.cardHistory = ['attack'];
  assert(r.evolve(a));
  assert.equal(a.bonus.attack, 5);
  assert(r.evolve(a));
  assert.equal(a.bonus.attack, 5);
  const b = Run.restore(r.snapshot()).team[0];
  assert.equal(b.equipment, 'claw');
  assert.equal(b.species, 'agumon');
  assert(!r.availableCards(a).some((c) => c.id === 'veteran'));
  r.profile.species.agumon = { level: 2, xp: 30, marks: [] };
  assert(r.availableCards(a).some((c) => c.id === 'veteran'));
});

check('T05/T06: redirecionamento, alvo ao alcance, defesa única e ordem', () => {
  const r = start();
  assert(r.add('punimon'));
  const [a, b] = r.team;
  r.spawn({ type: 0, boss: false, x: 30 });
  r.spawn({ type: 0, boss: false, x: 30 });
  for (const e of r.enemies) e.y = 495;
  const ids = r.targets(a).map((e) => e.id);
  assert(r.order(b.uid, -1));
  assert.deepEqual(
    ids,
    r.targets(a).map((e) => e.id),
  );
  r.phase = 'battle';
  r.queue = [];
  r.nextSpawn = 1;
  r.fire(a);
  b.cooldown = 100;
  r.enemies[0].dead = true;
  r.step(1 / 30);
  assert.equal(r.projectiles[0].target, ids[1]);
  b.hp = 10;
  a.hp = a.maxHp = 150;
  r.takeDamage(100);
  assert.equal(a.hp, 60);
  assert.equal(r.fallen[0], b);
  for (const [i, x] of TYPES.entries())
    for (const [j, y] of TYPES.entries())
      assert.equal(matchup(x, y), i === j ? 1 : (i + 1) % 3 === j ? 1.12 : 0.88);
});

check('T06/T07: ataque recorrente, três perdas, ovos extra e reposição sem cura', () => {
  const r = start();
  r.startWave();
  r.team[0].cooldown = 99;
  r.nextSpawn = 99;
  r.spawn({ type: 0, boss: false, x: 100 });
  const e = r.enemies[0];
  e.y = WALL - e.range;
  const hp = r.hp;
  for (let i = 0; i < 40; i++) r.step(1 / 30);
  assert(r.hp < hp);
  const after = r.hp;
  for (let i = 0; i < 40; i++) r.step(1 / 30);
  assert(r.hp < after);
  assert.equal(e.y, WALL - e.range);
  for (let i = 1; i < 4; i++) assert(r.add('botamon'));
  r.team[1].equipment = 'shield';
  r.takeDamage(r.hp - r.team[3].maxHp + 15);
  r.wave = 4;
  r.endWave();
  assert.equal(r.replacements, 3);
  assert.equal(r.normalEggs, 1);
  const left = r.hp;
  while (r.eggOffers) assert(r.selectEgg(0));
  assert.equal(r.team.length, MAX_TEAM);
  assert.equal(r.team[0].hp, left);
  assert(r.team.slice(1).every((a) => a.maturity === 1));
  assert.deepEqual(r.inventory, ['shield']);
});

check('T08: reroll útil garantido, seleção obsoleta e compra duplicada', () => {
  const r = start(),
    a = r.team[0];
  r.coins = 100;
  r.shop = true;
  r.eggOffers = r.drawEggs();
  const original = r.snapshot();
  assert(!r.reroll());
  assert(!r.buy('heal'));
  assert.deepEqual(r.snapshot(), original);
  r.profile.unlocked.push('pabumon');
  for (let i = 0; i < 5; i++) {
    const old = r.eggOffers;
    assert(r.reroll());
    assert(r.eggOffers.some((id) => !old.includes(id)));
  }
  a.hp--;
  a.pending = 1;
  r.offers = [{ uid: a.uid, cards: CARDS.filter((c) => ['navigation', 'heal', 'attack'].includes(c.id)) }];
  assert(r.buy('heal'));
  assert(r.buy('route'));
  assert(!r.buy('route'));
  const offer = r.offers[0];
  assert(offer.cards.every((c) => !['navigation', 'heal'].includes(c.id)));
  const old = offer.cards.map((c) => c.id);
  assert(r.reroll(a.uid));
  assert(offer.cards.some((c) => !old.includes(c.id)));
  assert.equal(r.coins, 22);
  r.coins = 0;
  assert(!r.reroll(a.uid));
});

check('Golpes: as 50 formas oferecem cartas aplicáveis, com benefício real', () => {
  for (const id of Object.keys(SPECIES)) {
    for (const c of CARDS) {
      const r = start(),
        a = place(r, id);
      a.hp--;
      r.profile.species[id] = { level: 2, xp: 30, marks: [] };
      if (!cardUseful(a, c, r)) continue;
      assert(cardPreview(a, c));
      const before = stat(a),
        effect = effectDescription(a);
      for (const dest of SPECIES[id].next) assert(Number.isFinite(affinityFor(c, id, dest)));
      a.pending = 1;
      r.offers = [{ uid: a.uid, cards: [c] }];
      assert(r.takeCard(a.uid, 0));
      const after = stat(a);
      if (c.id === 'heal') assert.equal(a.hp, a.maxHp);
      else if (c.id === 'navigation') assert(r.routeChoice);
      else if (c.id === 'talent') assert.notEqual(effectDescription(a), effect, id);
      else if (c.id === 'cd') assert(after.cd < before.cd);
      else {
        const k = c.global ? 'attack' : c.id;
        assert(after[k] > before[k], id + ' ' + c.id);
      }
    }
  }
});

check('Golpes: lentidão, veneno, cura, perfuração, área, repulsão, multialvo e corrente', () => {
  function probe(id, talent = 0) {
    const r = start(),
      a = place(r, id);
    a.formUp.talent = talent;
    a.hp = 1;
    for (let i = 0; i < 4; i++) {
      r.spawn({ type: 15, boss: false, x: 100 });
      r.enemies[i].y = 485 - i * 3;
    }
    const [e, s] = r.enemies;
    r.fire(a);
    r.impact(a, e);
    return {
      slow: e.slowAmount,
      poison: e.poison?.damage,
      heal: a.hp - 1,
      hit: s.hp < s.maxHp,
      shots: r.projectiles.length,
      displaced: e.y < 485,
      affected: r.enemies.filter((n) => n.hp < n.maxHp).length,
    };
  }
  for (const [id, prop] of [
    ['punimon', 'slow'],
    ['yuramon', 'poison'],
    ['salamon', 'heal'],
    ['poyomon', 'affected'],
    ['pabumon', 'affected'],
    ['nyokimon', 'shots'],
  ])
    assert(probe(id, 1)[prop] > probe(id)[prop], id);
  assert(probe('botamon').hit);
  assert(probe('pichimon').displaced);
});

check('T09: escala independente do poder e quatro comportamentos de chefes', () => {
  const g = start(),
    h = start();
  h.team[0].bonus.attack = 500;
  for (const r of [g, h]) {
    r.wave = 6;
    r.startWave();
    r.spawn(r.queue[0]);
  }
  assert.deepEqual(g.queue, h.queue);
  assert.deepEqual(g.enemies, h.enemies);
  for (const [id, b] of Object.entries(BIOMES)) {
    const r = start();
    r.biome = id;
    r.spawn({ type: b.boss, boss: true, x: 180 });
    const e = r.enemies[0],
      a = r.team[0];
    a.hp = a.maxHp = 10000;
    if (id === 'forest') {
      e.y = 300;
      r.moveEnemy(e, 0.5);
      assert(e.y > 300 + e.speed * 0.5);
    }
    if (id === 'ice') {
      e.hp = 1;
      r.enemyAttack(e);
      assert(e.hp > 1);
    }
    if (id === 'ruins') {
      e.hp = Math.floor(e.maxHp / 2);
      r.strike(a, e);
      assert(e.armor > 0);
    }
    if (id === 'core') {
      const before = a.hp;
      r.enemyAttack(e);
      const after = a.hp;
      r.enemyAttack(e);
      assert(after - a.hp > before - after);
    }
  }
});

check('T10: cancelamento sem prêmio e histórico limitado', () => {
  let profile = createProfile();
  for (let i = 1; i < 6; i++) {
    const r = new Run(profile, i);
    assert(!r.abandon());
    assert(!r.settle(false));
    r.selectEgg(0);
    assert(!r.abandon());
    r.finishPrep();
    r.step(1 / 30);
    assert(!r.abandon());
    profile = r.profile;
  }
  assert.equal(profile.records.runs, 0);
  assert.deepEqual(profile.unlocked, createProfile().unlocked);
  for (let i = 1; i <= 11; i++) {
    const r = new Run(profile, i);
    r.selectEgg(0);
    r.finishPrep();
    finish(r);
    assert.equal(r.phase, 'prep');
    const kills = r.kills;
    next(r);
    for (let j = 0; j < 200; j++) r.step(1 / 30);
    assert(r.abandon());
    assert.equal(r.profile.history[0].kills, kills);
    assert.equal(r.profile.history[0].wave, 1);
    assert.equal(r.profile.history[0].reason, 'abandon');
    profile = r.profile;
  }
  assert.equal(profile.history.length, 10);
  assert.equal(profile.records.runs, 11);
});

check('T10: marcos por trajetória, recruta tardio, bônus independente e endless sem duplicação', () => {
  const r = start(),
    a = place(r, 'agumon');
  a.maturity = 8;
  a.affinity.greymon = 5;
  a.ledger.agumon.seconds = 28;
  a.ledger.agumon.damage = 70;
  assert(r.evolve(a));
  assert.equal(a.species, 'greymon');
  a.ledger.greymon.seconds = 45;
  r.wave = 9;
  r.biome = 'core';
  r.biomeWave = WAVES;
  r.kill({ dead: false, boss: true, name: 'Chefe', xp: 0 }, a);
  assert(r.add('punimon'));
  const late = r.team[1];
  late.ledger.punimon.seconds = 2;
  late.ledger.punimon.healing = 10;
  late.maturity = 2;
  assert(r.finishPrep());
  assert.equal(late.species, 'tsunomon');
  assert(!profileEntry(r.profile, 'tsunomon').xp);
  assert(!profileEntry(r.profile, 'tsunomon').marks.length);
  assert(profileEntry(r.profile, 'punimon').xp > 0);
  for (const sid of ['agumon', 'greymon'])
    assert.deepEqual(r.results.marks[sid], ['Chefe: Chefe', 'Vitória']);
  assert(!r.results.marks.darktyrannomon);
  const full = structuredClone(r.profile);
  assert(!r.settle(true));
  assert.deepEqual(full, r.profile);
  assert(r.continueEndless());
  r.takeDamage(1e6);
  assert.equal(r.profile.records.runs, 1);
  assert.equal(r.profile.records.wins, 1);
  assert.equal(r.profile.history.length, 1);
  assert.equal(r.profile.history[0].win, true);
  assert.equal(r.profile.history[0].endless, true);
  assert.equal(r.profile.history[0].reason, 'defeat');
  assert.equal(r.profile.currency, full.currency + 1);
  assert(!r.settle(false));
  const p = createProfile();
  p.species.botamon = { level: 1, xp: 0, marks: ['Vitória'] };
  const fresh = new Run(p, 1);
  fresh.add('botamon');
  assert.equal(stat(fresh.team[0]).attack, stat(start().team[0]).attack + 1);
});

check('T11/T12: preparação e 1×, 2×, 4× terminam com o mesmo resultado', () => {
  const r = start();
  r.gain(r.team[0], 1000);
  r.endWave();
  assert(r.takeCard(r.team[0].uid, 0));
  const base = r.snapshot();
  assert.deepEqual(Run.restore(base).snapshot(), base);
  function play(speed) {
    const g = Run.restore(base);
    let carry = 0,
      frames = 0;
    while (!['victory', 'defeat'].includes(g.phase)) {
      if (g.phase === 'prep') {
        next(g);
        carry = 0;
      }
      assert(++frames < 100000);
      carry += speed / 60;
      while (carry >= 1 / 30 && g.phase === 'battle') {
        g.step(1 / 30);
        carry -= 1 / 30;
      }
    }
    return g.snapshot();
  }
  const result = play(1);
  assert.deepEqual(play(2), result);
  assert.deepEqual(play(4), result);
});
