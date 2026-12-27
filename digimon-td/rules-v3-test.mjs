import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { ENEMIES, LINES, slug } from './data.js';
import {
  Run,
  SPECIES,
  PATHS,
  BIOMES,
  MAX_TEAM,
  ITEMS,
  SERVICES,
  REROLL_COST,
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
  PROGRESSION,
  COMBAT,
  RULES_VERSION,
  ENEMY_CATALOG,
  enemyIdFor,
  buildEnemyCatalog,
  buildSpecies,
  validateCatalog,
  eggGoal,
  eligible,
  permanentBonus,
  profileXpNeeded,
  pathInfo,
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
  assert(!r.endWave(), 'a live enemy or queued spawn must prevent settlement');
  r.enemies = [];
  r.queue = [];
  assert(r.endWave());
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
  const budget = Math.max(100, 6 * REROLL_COST + SERVICES.heal + SERVICES.route);
  r.coins = budget;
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
  assert.equal(r.coins, budget - 6 * REROLL_COST - SERVICES.heal - SERVICES.route);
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
    assert.equal(r.lastWave.bossMove.uses, 1);
    assert.equal(r.lastWave.bossMove.healed > 0, id === 'ice');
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
  r.phase = 'battle';
  r.queue = [];
  assert(r.endWave());
  assert.equal(r.phase, 'victory');
  assert.equal(late.species, 'punimon');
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
  assert.equal(r.phase, 'prep');
  assert(r.finishPrep());
  assert.equal(late.species, 'tsunomon');
  assert.equal(r.wave, 10);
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
  r.phase = 'battle';
  r.queue = [];
  assert(r.endWave());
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

function legacyCopy(r) {
  const data = r.snapshot();
  delete data.rulesVersion;
  delete data.firstBiomeCredited;
  delete data.endlessPrepPending;
  delete data.profile.firstBiomeClears;
  for (const q of data.queue ?? []) delete q.enemyId;
  return data;
}

check('T03 · caso 07: soma em décimos, seed 78 e migração antes e depois de escolher a carta', () => {
  let r = start('botamon', 78);
  for (const upgrade of ['range', 'global', null]) {
    assert(r.finishPrep());
    r = Run.restore(r.snapshot());
    finish(r);
    if (r.eggOffers) assert(r.selectEgg(r.eggOffers.indexOf('botamon')));
    if (upgrade) {
      const o = r.offers[0];
      assert(r.takeCard(o.uid, o.cards.findIndex((c) => c.id === upgrade)));
    }
  }
  const a = r.team[0];
  assert.equal(a.species, 'koromon');
  assert.deepEqual([a.maturity, a.xp, a.pending], [5, 0, 2]);
  assert.deepEqual([a.maxHp, stat(a).attack, stat(a).def], [137, 33, 8]);
  for (const pending of [0, 1]) {
    const old = legacyCopy(r);
    Object.assign(old.team[0], { maturity: 4, xp: 108.99999999999999, pending, maxHp: 134 });
    if (!pending) old.offers = old.offers.filter((o) => o.uid !== a.uid);
    const untouched = structuredClone(old);
    const fixed = Run.restore(old);
    assert.deepEqual(old, untouched);
    const x = fixed.team[0];
    assert.deepEqual([x.maturity, x.xp, x.pending, x.maxHp], [5, 0, pending + 1, 137]);
    assert.equal(fixed.offers.filter((o) => o.uid === a.uid).length, 1);
    if (pending) assert.deepEqual(fixed.offers, old.offers);
    const restored = fixed.snapshot();
    assert.deepEqual(Run.restore(restored).snapshot(), restored);
  }
});

check('T04 · caso 08: resolução simultânea, sorteio por UID, exceção exclusiva do destino escolhido', () => {
  const r = start('pabumon', 3);
  assert(r.add('pabumon'));
  const [a, b] = r.team;
  Object.assign(a, { maturity: 8, formKills: 63 });
  Object.assign(b, { maturity: 6, formKills: 7 });
  assert(eligible(a, r.profile, 'motimon'));
  assert(!eligible(b, r.profile, 'motimon'));
  for (const reverse of [false, true]) {
    const g = Run.restore(r.snapshot());
    if (reverse) assert(g.order(b.uid, -1));
    const arranged = g.team.map((t) => t.uid);
    assert(g.finishPrep());
    assert.deepEqual(g.team.map((t) => t.uid), arranged);
    assert.equal(g.team.find((t) => t.uid === a.uid).species, 'motimon');
    assert.equal(g.team.find((t) => t.uid === b.uid).species, 'pabumon');
    assert.deepEqual(g.newUnlocks, ['motimon']);
    g.queue = [];
    assert(g.endWave());
    assert(g.finishPrep());
    assert.equal(g.team.find((t) => t.uid === b.uid).species, 'motimon');
  }
  for (let seed = 1; seed < 12; seed++) {
    const t = start('botamon', seed);
    assert(t.add('botamon'));
    for (const x of t.team) {
      Object.assign(x, { species: 'agumon', maturity: 9, formKills: 4, hp: 1 });
      assert.equal(evolutionConditions(x, 'greymon').kp, evolutionConditions(x, 'darktyrannomon').kp);
    }
    const other = Run.restore(t.snapshot());
    assert(other.order(other.team[1].uid, -1));
    assert(other.finishPrep() && t.finishPrep());
    assert.deepEqual(t.team.map((x) => x.species), other.team.map((x) => x.species).reverse());
    assert.equal(t.rngState, other.rngState);
  }
  const u = start('punimon');
  const ally = place(u, 'gabumon');
  Object.assign(ally, { maturity: 13, formKills: 12, affinity: { garurumon: 10 } });
  assert(eligible(ally, u.profile, 'ogremon'));
  assert(u.finishPrep());
  assert.equal(ally.species, 'garurumon');
  assert(!u.profile.unlocked.includes('ogremon'));
});

check('T09 · caso 09: o chefe sozinho não encerra a onda e as últimas cartas só voltam no endless', () => {
  const r = start('botamon', 2);
  r.biome = 'core';
  r.wave = 8;
  r.biomeWave = WAVES - 1;
  r.startWave();
  r.queue = [];
  r.spawn({ type: BIOMES.core.boss, boss: true, x: 180 });
  r.spawn({ type: BIOMES.core.foes[0], boss: false, x: 100 });
  const [boss, remaining] = r.enemies;
  const a = r.team[0];
  a.ledger[a.species].seconds = 20;
  r.kill(boss, a);
  assert(!r.endWave());
  assert.equal(r.phase, 'battle');
  assert.equal(r.profile.records.wins, 0);
  const lost = Run.restore(r.snapshot());
  lost.kill({ boss: true, xp: 1, name: boss.name }, lost.team[0]);
  lost.takeDamage(lost.hp);
  assert.equal(lost.profile.records.wins, 0);
  assert(!profileEntry(lost.profile, 'botamon').marks.includes('Vitória'));
  r.kill(remaining, a);
  assert(r.endWave());
  assert.equal(r.phase, 'victory');
  assert.equal(r.profile.records.wins, 1);
  assert.equal(r.profile.currency, 14);
  assert.equal(r.endlessPrepPending, true);
  const win = r.snapshot();
  assert(!r.endWave() && !r.abandon() && !r.settle(true));
  assert.deepEqual(r.snapshot(), win);
  const old = legacyCopy(r);
  old.phase = 'prep';
  old.victory = false;
  old.profile = createProfile();
  delete old.profile.firstBiomeClears;
  delete old.results;
  delete old.currencyCredited;
  delete old.team[0].ledger.botamon.credited;
  const migrated = Run.restore(old);
  assert.equal(migrated.phase, 'victory');
  assert.equal(migrated.profile.currency, 14);
  assert.equal(migrated.profile.records.wins, 1);
  assert.deepEqual(migrated.offers, old.offers);
  const resumed = Run.restore(migrated.snapshot());
  assert(resumed.continueEndless());
  assert.equal(resumed.phase, 'prep');
  assert(!resumed.finishPrep());
  assert(!resumed.continueEndless());
  assert(resumed.takeCard(a.uid, 0));
  const partial = resumed.snapshot();
  const after = Run.restore(partial);
  assert.deepEqual(after.snapshot(), partial);
  next(after);
  assert.equal(after.wave, 10);
  assert(after.abandon());
  assert.equal(after.profile.currency, 14);
  assert.deepEqual(after.results.xp, {});
  assert.equal(after.profile.records.wins, 1);
  const resolved = legacyCopy(r);
  resolved.team[0].pending = 0;
  resolved.offers = [];
  const past = Run.restore(resolved);
  assert(past.continueEndless());
  assert.equal(past.phase, 'battle');
  assert.equal(past.wave, 10);
});

check('T10: objetivo do primeiro bioma, cancelamento, derrota, migração e endless', () => {
  let profile = createProfile();
  const defaults = profile.unlocked.slice();
  for (let seed = 1; seed <= 5; seed++) {
    const first = new Run(profile, seed);
    assert(first.selectEgg(0));
    assert(!first.abandon());
    assert(first.finishPrep());
    finish(first);
    assert(first.abandon());
    profile = first.profile;
    assert.equal(profile.firstBiomeClears, 0);
    assert.deepEqual(profile.unlocked, defaults);
  }
  const early = new Run(profile, 12);
  early.selectEgg(0);
  early.finishPrep();
  early.takeDamage(early.hp);
  assert.equal(eggGoal(early.profile).clears, 0);
  assert.equal(eggGoal(early.profile).next, 'pabumon');
  for (const [i, id] of PROGRESSION.eggOrder.entries()) {
    const game = new Run(profile, 20 + i);
    assert(game.selectEgg(0));
    game.wave = WAVES - 1;
    game.biomeWave = WAVES - 1;
    assert(game.finishPrep());
    assert(!game.endWave());
    assert.equal(eggGoal(game.profile).next, id);
    game.queue = [];
    assert(game.endWave());
    assert.equal(game.lastWave.eggUnlocked, id);
    assert.equal(game.profile.firstBiomeClears, i + 1);
    assert(!game.endWave());
    const saved = Run.restore(game.snapshot());
    assert(saved.abandon());
    assert.equal(saved.profile.firstBiomeClears, i + 1);
    assert.equal(saved.profile.unlocked.filter((x) => x === id).length, 1);
    profile = saved.profile;
  }
  assert.equal(eggGoal(profile).next, null);
  assert.equal(eggGoal(profile).target, null);
  const old = legacyCopy(new Run(profile, 12));
  const resumed = Run.restore(old);
  assert.deepEqual(resumed.profile.unlocked, profile.unlocked);
  assert.equal(resumed.profile.firstBiomeClears, 0);
  assert.equal(eggGoal(resumed.profile).next, null);
  const prior = start();
  prior.wave = 11;
  prior.biomeWave = 2;
  prior.endless = true;
  prior.victory = true;
  prior.startWave();
  prior.queue = [];
  assert(prior.endWave());
  assert.equal(prior.profile.firstBiomeClears, 0);
});

check('Catálogo: IDs, rótulos e caminhos estáveis, versões futuras e dados incoerentes recusados', () => {
  const sorted = (items) => items.toReversed().map((x, id) => ({ ...x, id }));
  assert.deepEqual(buildSpecies(sorted(LINES)), SPECIES);
  assert.deepEqual(buildEnemyCatalog(sorted(ENEMIES)), ENEMY_CATALOG);
  assert.equal(ENEMY_CATALOG.darktyrannomon.type, SPECIES.darktyrannomon.type);
  const opponents = Object.values(BIOMES).flatMap((b) => [...b.foes, b.boss]);
  assert.deepEqual(new Set(opponents.map((c) => ENEMY_CATALOG[enemyIdFor(c)].type)), new Set(TYPES));
  const badBiomes = structuredClone(BIOMES);
  badBiomes.ice.next = ['forest'];
  assert.throws(() => validateCatalog({ biomes: badBiomes }));
  const badPaths = structuredClone(PATHS);
  badPaths.agumon.greymon.required = 99;
  assert.throws(() => validateCatalog({ paths: badPaths }));
  const wrong = structuredClone(SPECIES);
  wrong.agumon.next.push('botamon');
  assert.throws(() => validateCatalog({ species: wrong }));
  assert.throws(() => validateCatalog({ cards: [CARDS[0], ...CARDS] }));
  const game = start();
  const a = game.team[0];
  const info = pathInfo(a.species, 'koromon');
  assert.deepEqual(info.criteria, evolutionConditions(a, 'koromon').criteria.map(([name]) => name));
  assert.equal(info.exceptionMaturity, 8);
  assert.equal(pathInfo(a.species, 'ogremon'), null);
  game.profile.species.botamon = {level: 3, xp: profileXpNeeded(2), marks:['Vitória']};
  assert.deepEqual(permanentBonus(game.profile, 'botamon'), { attack: 3, def: 1, hp: 6 });
  assert(game.finishPrep());
  const data = game.snapshot();
  const previous = Run.restore(legacyCopy(game));
  assert.deepEqual(previous.queue, data.queue);
  assert.throws(() => Run.restore({ ...data, rulesVersion: RULES_VERSION + 1 }));
  data.queue[0].enemyId = 'piedmon';
  assert.throws(() => Run.restore(data));
});

check('Catálogo: destino de laboratório isolado, ordens de leitura e desempate após retomada', () => {
  const original = start();
  const a = place(original, 'agumon');
  a.maturity = 9;
  a.formKills = 4;
  a.hp = 1;
  const snapshot = original.snapshot();
  const draws = (r) => [0, 0.45, 0.51, 0.999].map((roll) => chooseEvolution(r.team[0], r.profile, () => roll));
  const oldDraws = draws(original);
  assert.deepEqual(oldDraws, ['greymon', 'greymon', 'darktyrannomon', 'darktyrannomon']);
  // Exercise a new destination only in memory. No new form is shipped.
  const species = structuredClone(SPECIES);
  const paths = structuredClone(PATHS);
  species.trial = { ...species.greymon, id: 'trial', name: 'Trial', skillId: 'trial.attack', next: [] };
  species.agumon.next = ['trial', ...species.agumon.next.toReversed()];
  paths.trial = {};
  paths.agumon.trial = { ...paths.agumon.greymon, id: 'agumon>trial', drawOrder: 2, weights: { hp: 5 } };
  assert(validateCatalog({ species, paths, cards: CARDS.toReversed() }));
  const duplicate = structuredClone(paths);
  duplicate.agumon.trial.drawOrder = duplicate.agumon.greymon.drawOrder;
  assert.throws(() => validateCatalog({ species, paths: duplicate }), /ordem do sorteio/);
  const originalLinks = SPECIES.agumon.next;
  try {
    SPECIES.agumon.next = species.agumon.next;
    SPECIES.trial = species.trial;
    PATHS.agumon.trial = paths.agumon.trial;
    PATHS.trial = {};
    const restored = Run.restore(structuredClone(snapshot));
    assert.deepEqual(restored.snapshot(), snapshot, 'old preparation with a new locked branch');
    assert.deepEqual(draws(restored), oldDraws);
    const ally = restored.team[0];
    restored.profile.unlocked.push('trial');
    ally.pending = 1;
    restored.offers = [{ uid: ally.uid, cards: [CARDS.find((c) => c.id === 'hp')] }];
    assert(restored.takeCard(ally.uid, 0));
    assert.equal(ally.affinity.trial, 5);
    assert(restored.evolve(ally));
    assert.equal(ally.species, 'trial');
    assert.equal(Run.restore(restored.snapshot()).team[0].species, 'trial');
  } finally {
    SPECIES.agumon.next = originalLinks;
    delete SPECIES.trial;
    delete PATHS.agumon.trial;
    delete PATHS.trial;
  }
  assert(validateCatalog());
});

// P30/P44 playtest hypotheses. Keep these interaction rules explicit until
// the designer chooses the final stacking and support-credit behavior.
function statusPair(id) {
  const r = start(id);
  assert(r.add(id));
  r.startWave();
  r.queue = [];
  r.spawn({ type: BIOMES.core.boss, boss: false, x: 180 });
  const [first, second] = r.team;
  const target = r.enemies[0];
  target.y = 320;
  first.cooldown = second.cooldown = 100;
  first.formUp.talent = 2;
  const ticks = (count) => {
    for (let i = 0; i < count; i++) r.step(1 / 30);
  };
  return { r, first, second, target, ticks };
}

check('T05/T10 · venenos: último atacante, relógio contínuo, dano, abate e perda do autor', () => {
  const { r, first, second, target, ticks } = statusPair('yuramon');
  const pulse = Math.round(COMBAT.poisonInterval * 30);
  r.impact(first, target);
  assert(stat(first).potency > stat(second).potency);
  ticks(pulse - 1);
  const nextPulse = target.poison.next;
  r.impact(second, target);
  assert.deepEqual(target.poison, {
    uid: second.uid, next: nextPulse, ticks: COMBAT.poisonTicks, damage: stat(second).potency,
  });
  const firstDamage = first.ledger.yuramon.damage;
  const secondDamage = second.ledger.yuramon.damage;
  const before = target.hp;
  ticks(1);
  const hit = before - target.hp;
  assert(hit > 0);
  assert.equal(target.poison.ticks, COMBAT.poisonTicks - 1);
  ticks(pulse * COMBAT.poisonTicks);
  assert.equal(target.poison, null);
  assert.equal(before - target.hp, hit * COMBAT.poisonTicks);
  assert.equal(first.ledger.yuramon.damage, firstDamage);
  assert.equal(second.ledger.yuramon.damage - secondDamage, before - target.hp);

  r.impact(second, target);
  r.impact(first, target);
  assert.equal(target.poison.uid, first.uid);
  const afterDirect = target.hp;
  r.takeDamage(first.hp);
  ticks(pulse);
  assert.equal(target.poison, null);
  assert.equal(target.hp, afterDirect, 'veneno sem autor ativo não causa dano nem volta ao dono anterior');

  const finisher = statusPair('yuramon');
  finisher.r.impact(finisher.first, finisher.target);
  finisher.r.impact(finisher.second, finisher.target);
  finisher.target.hp = 1;
  finisher.ticks(pulse);
  assert.equal(finisher.first.ledger.yuramon.kills, 0);
  assert.equal(finisher.second.ledger.yuramon.kills, 1);
  assert.equal(finisher.r.kills, 1);
});

check('T05/T10 · lentidão: vale a mais forte, renovar não soma, baixa e expiração', () => {
  const { r, first, second, target, ticks } = statusPair('punimon');
  const strong = stat(first).effect;
  const weak = stat(second).effect;
  const duration = Math.round(COMBAT.slowDuration * 30);
  assert(strong > weak);
  r.impact(second, target);
  assert.equal(target.slowAmount, weak);
  r.impact(first, target);
  assert.equal(target.slowAmount, strong);
  ticks(10);
  assert(target.slow < COMBAT.slowDuration);
  r.takeDamage(first.hp);
  r.impact(second, target);
  assert.equal(target.slow, COMBAT.slowDuration);
  assert.equal(target.slowAmount, strong);
  const y = target.y;
  ticks(duration - 1);
  assert.equal(target.slowAmount, strong);
  assert(Math.abs(target.y - y - (duration - 1) * target.speed * (1 - strong) / 30) < 1e-8);
  ticks(1);
  assert.equal(target.slowAmount, 0);
  assert.equal(target.slow, 0);
  assert.equal(second.ledger.punimon.healing, 0);
});
