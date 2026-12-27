import {
  TARGETS,
  MAX_TEAM,
  CAP,
  WALL,
  BIOMES,
  WAVES,
  RECRUIT,
  RULES_VERSION,
  OFFER_COUNT,
  PROGRESSION,
  contributionXp,
  COMBAT,
  allyX,
  START_BIOME,
  FINAL_BIOME,
  FINAL_WAVE,
  ENDLESS_STARTS,
  ENEMY_CATALOG,
  enemyIdFor,
  encounterStats,
  REROLL_COST,
  SERVICES,
  SHOP_HEAL_FRACTION,
  ITEMS,
  SPECIES,
  babies,
  DEFAULT_UNLOCKS,
  BOSSES,
  CARDS,
  CARD_POWER,
  affinityFor,
  chooseEvolution,
  xpNeeded,
  matchup,
  stat,
  cardUseful,
} from './rules-v3.js';
export * from './rules-v3.js';

const clone = (o) => JSON.parse(JSON.stringify(o)),
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const createProfile = () => ({
  version: 1,
  unlocked: [...new Set(DEFAULT_UNLOCKS)],
  seen: [],
  species: {},
  records: { wave: 0, wins: 0, runs: 0 },
  firstBiomeClears: 0,
  currency: 0,
  settled: [],
});
export function validateProfile(p) {
  if (
    !p ||
    p.version !== 1 ||
    !Array.isArray(p.unlocked) ||
    babies.filter((id) => p.unlocked.includes(id)).length < OFFER_COUNT ||
    !Array.isArray(p.seen) ||
    !Array.isArray(p.settled) ||
    !p.records ||
    !p.species ||
    (p.firstBiomeClears !== undefined &&
      (!Number.isSafeInteger(p.firstBiomeClears) || p.firstBiomeClears < 0)) ||
    !p.unlocked.every((id) => Object.hasOwn(SPECIES, id)) ||
    !p.seen.every((id) => Object.hasOwn(SPECIES, id)) ||
    !['wave', 'wins', 'runs'].every((k) => Number.isFinite(p.records[k]) && p.records[k] >= 0) ||
    !Number.isSafeInteger(p.currency) || p.currency < 0 ||
    !Object.entries(p.species).every(
      ([id, v]) =>
        Object.hasOwn(SPECIES, id) &&
        Number.isFinite(v.xp) && v.xp >= 0 &&
        Number.isSafeInteger(v.level) && v.level > 0 &&
        Array.isArray(v.marks) &&
        v.marks.every((m) => typeof m === 'string'),
    )
  )
    throw Error('Perfil inválido');
  return p;
}
export function migrateProfile(profile) {
  const copy = clone(validateProfile(profile));
  // Earlier records counted starts and defeats. They cannot establish how
  // often the first biome was cleared. Existing unlocks remain authoritative.
  copy.firstBiomeClears ??= 0;
  return copy;
}
export function profileEntry(p, id) {
  return p.species[id] ?? { xp: 0, level: 1, marks: [] };
}
export function permanentBonus(profile, id) {
  const v = profileEntry(profile, id);
  const levels = Math.max(0, v.level - 1);
  return { attack: levels + v.marks.length, def: Math.floor(levels / 2), hp: levels * PROGRESSION.hpPerLevel };
}
export function eggGoal(profile) {
  const clears = profile.firstBiomeClears ?? 0;
  const next = PROGRESSION.eggOrder.find((id) => !profile.unlocked.includes(id)) ?? null;
  const interval = PROGRESSION.eggInterval;
  return { clears, next, interval, target: next ? (Math.floor(clears / interval) + 1) * interval : null };
}
function creditFirstBiome(run) {
  if (run.firstBiomeCredited || run.endless || run.victory) return;
  const { next, clears, target } = eggGoal(run.profile);
  run.firstBiomeCredited = true;
  run.profile.firstBiomeClears = clears + 1;
  if (next && run.profile.firstBiomeClears >= target) {
    run.profile.unlocked.push(next);
    (run.newUnlocks ??= []).push(next);
    if (run.wave === WAVES) (run.lastWave ??= emptyWave()).eggUnlocked = next;
  }
}
function mark(run, id, key) {
  const v = (run.profile.species[id] ??= { xp: 0, level: 1, marks: [] });
  if (v.marks.includes(key)) return;
  v.marks.push(key);
  run.newMarks ??= {};
  (run.newMarks[id] ??= []).push(key);
}
export function updateUnlocks(p) {
  for (const source of Object.values(SPECIES)) {
    if (profileEntry(p, source.id).level < PROGRESSION.unlockLevel) continue;
    for (const id of source.next) if (!p.unlocked.includes(id)) p.unlocked.push(id);
  }
}
const emptyUp = () => ({ attack: 0, def: 0, cd: 0, range: 0, talent: 0, hp: 0 });
const emptyWave = () => ({ losses: [], boss: null, coins: 0, kills: 0 });
const emptyReport = () => ({ xp: {}, marks: {}, unlocked: [], currency: 0, record: false });

// The wire format stays in points. Convert to integer tenths before
// accumulation, comparison and subtraction, including at old save boundaries.
function gainUnits(a, units) {
  const scale = PROGRESSION.xpUnits;
  let balance = Math.round(a.xp * scale) + units;
  if (!Number.isSafeInteger(balance) || units < 0) throw Error('XP inválida');
  while (a.maturity < CAP) {
    const cost = xpNeeded(a.maturity) * scale;
    if (balance < cost) break;
    balance -= cost;
    a.maturity++;
    a.pending++;
    a.maxHp += PROGRESSION.hpPerMaturity;
  }
  a.xp = a.maturity === CAP ? 0 : balance / scale;
}

function isFinalPreparation(run) {
  return run.phase === 'prep' && run.wave === FINAL_WAVE && run.biome === FINAL_BIOME &&
    run.biomeWave === WAVES && !run.endless && !run.victory;
}

function awardVictory(run) {
  // Only a cleared wave enters preparation. The boss can die before a regular
  // enemy, and a player can lose after that kill. Capture survivors now, while
  // replacements and post-victory evolutions have not changed the roster.
  for (const a of run.team)
    for (const id of a.forms) if (a.ledger[id]?.seconds > 0) mark(run, id, 'Vitória');
  run.victory = true;
  run.phase = 'victory';
  run.endlessPrepPending = true;
  if (!run.settle(true)) throw Error('Vitória já contabilizada');
}

function migrateRun(g) {
  g.rulesVersion = RULES_VERSION;
  g.profile.firstBiomeClears ??= 0;
  g.endlessPrepPending = false;
  const settled = g.victory || g.endless || g.phase === 'defeat';
  const cleared = g.wave > WAVES || (g.wave === WAVES && g.phase === 'prep');
  g.firstBiomeCredited = !!(cleared && settled);
  if (cleared && !settled) creditFirstBiome(g);
  for (const q of g.queue ?? []) q.enemyId = enemyIdFor(q.type);
  // Preserve existing choices. A correction can create a missing offer in a
  // partly resolved preparation. In a checkpoint it is due after that battle.
  for (const a of g.team) {
    const pending = a.pending;
    gainUnits(a, 0);
    if (g.phase === 'prep' && !pending && a.pending) g.offers.push({ uid: a.uid, cards: g.drawCards(a) });
  }
  for (const a of g.fallen)
    a.xp = Math.round(a.xp * PROGRESSION.xpUnits) / PROGRESSION.xpUnits;
  if (isFinalPreparation(g)) awardVictory(g);
}

function resolveEvolutions(run) {
  // Freeze all choices before unlocking anything. Stable UID order also keeps
  // each tie-break draw attached to the same individual after a queue swap.
  const decisions = [...run.team]
    .sort((left, right) => left.uid - right.uid)
    .map((a) => [a, chooseEvolution(a, run.profile, () => run.rand())]);
  for (const [a, id] of decisions) applyEvolution(run, a, id);
}

function applyEvolution(run, a, id) {
  if (!id) return false;
  if (!run.profile.unlocked.includes(id)) {
    run.profile.unlocked.push(id);
    (run.newUnlocks ??= []).push(id);
  }
  const prev = SPECIES[a.species],
    oldHp = a.hp;
  for (const key of a.cardHistory) {
    const card = CARDS.find((c) => c.id === key);
    for (const [k, v] of Object.entries(card.add)) a.bonus[k] += v;
  }
  a.formUp = emptyUp();
  a.cardHistory = [];
  a.affinity = {};
  a.species = id;
  a.formKills = 0;
  a.forms.push(id);
  a.ledger[id] ??= { seconds: 0, damage: 0, kills: 0, healing: 0, joinedWave: run.wave };
  run.discover(id);
  const permanent = permanentBonus(run.profile, id);
  a.perm = { attack: permanent.attack, def: permanent.def };
  a.maxHp = SPECIES[id].hp + PROGRESSION.hpPerMaturity * (a.maturity - 1) + a.bonus.hp + permanent.hp;
  a.hp = clamp(oldHp, 1, a.maxHp);
  run.history.push(prev.name + ' → ' + SPECIES[id].name);
  return true;
}

export class Run {
  constructor(profile = createProfile(), seed = Date.now() >>> 0) {
    this.profile = migrateProfile(profile);
    this.rulesVersion = RULES_VERSION;
    this.seed = seed >>> 0;
    this.rngState = this.seed;
    this.id = 'run-' + this.seed.toString(36) + '-' + Date.now().toString(36);
    this.team = [];
    this.fallen = [];
    this.inventory = [];
    this.coins = 0;
    this.wave = 0;
    this.biome = START_BIOME;
    this.biomeWave = 0;
    this.route = [START_BIOME];
    this.endless = false;
    this.victory = false;
    this.firstBiomeCredited = false;
    this.endlessPrepPending = false;
    this.kills = 0;
    this.phase = 'egg';
    this.offers = [];
    this.replacements = 0;
    this.normalEggs = 0;
    this.routeChoice = false;
    this.shop = false;
    this.history = [];
    this.nextId = 1;
    this.speed = 1;
    this.paused = false;
    this.time = 0;
    this.enemies = [];
    this.projectiles = [];
    this.fx = [];
    this.eggOffers = this.drawEggs();
    this.checkpoint = null;
    this.rev = 0;
    this.lastWave = emptyWave();
    this.elapsedSeconds = 0;
    this.newMarks = {};
    this.newUnlocks = [];
  }
  rand() {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }
  pick(xs) {
    return xs[Math.floor(this.rand() * xs.length)];
  }

  // On a paid redraw, guarantee one genuinely new option. Only then consume RNG.
  drawThree(pool, previous = []) {
    const rest = [...pool],
      out = [];
    if (new Set(rest.map((x) => x.id ?? x)).size < OFFER_COUNT)
      throw Error('Opções insuficientes para o sorteio');
    if (previous.length) {
      const fresh = rest.filter((x) => !previous.includes(x.id ?? x));
      if (!fresh.length) return null;
      const guaranteed = this.pick(fresh);
      rest.splice(rest.indexOf(guaranteed), 1);
      out.push(guaranteed);
    }
    while (out.length < OFFER_COUNT && rest.length)
      out.push(rest.splice(Math.floor(this.rand() * rest.length), 1)[0]);
    if (previous.length) {
      const i = Math.floor(this.rand() * out.length);
      [out[0], out[i]] = [out[i], out[0]];
    }
    return out;
  }
  availableEggs() {
    return babies.filter((id) => this.profile.unlocked.includes(id));
  }
  drawEggs() {
    return this.drawThree(this.availableEggs());
  }
  add(id) {
    if (this.team.length >= MAX_TEAM || !this.availableEggs().includes(id)) return false;
    const permanent = permanentBonus(this.profile, id);
    const hp = SPECIES[id].hp + permanent.hp;
    const a = {
      uid: this.nextId++,
      species: id,
      maturity: 1,
      xp: 0,
      maxHp: hp,
      hp,
      perm: { attack: permanent.attack, def: permanent.def },
      bonus: emptyUp(),
      formUp: emptyUp(),
      cardHistory: [],
      affinity: {},
      pending: 0,
      target: 0,
      cooldown: 0,
      equipment: null,
      formKills: 0,
      forms: [id],
      alive: true,
      ledger: { [id]: { seconds: 0, damage: 0, kills: 0, healing: 0, joinedWave: this.wave } },
    };
    this.team.push(a);
    this.discover(id);
    return true;
  }
  discover(id) {
    if (!this.profile.seen.includes(id)) this.profile.seen.push(id);
  }
  selectEgg(i) {
    if (!Number.isInteger(i) || !this.eggOffers?.[i] || !['egg', 'prep'].includes(this.phase)) return false;
    if (this.phase === 'prep' && this.replacements + this.normalEggs < 1) return false;
    if (!this.add(this.eggOffers[i])) return false;
    if (this.phase === 'egg') this.phase = 'prep';
    else if (this.replacements > 0) this.replacements--;
    else this.normalEggs = Math.max(0, this.normalEggs - 1);
    this.offerEggs();
    return true;
  }
  offerEggs() {
    const pending = this.replacements + this.normalEggs;
    this.eggOffers = pending > 0 && this.team.length < MAX_TEAM ? this.drawEggs() : null;
  }
  order(uid, dir) {
    if (this.phase !== 'prep' || (dir !== -1 && dir !== 1)) return false;
    let i = this.team.findIndex((a) => a.uid === uid),
      j = i + dir;
    if (i < 0 || j < 0 || j >= this.team.length) return false;
    [this.team[i], this.team[j]] = [this.team[j], this.team[i]];
    return true;
  }
  cycle(uid) {
    if (!['prep', 'battle'].includes(this.phase)) return false;
    const a = this.team.find((a) => a.uid === uid);
    if (!a) return false;
    a.target = (a.target + 1) % TARGETS.length;
    return true;
  }
  get hp() {
    return this.team.reduce((s, a) => s + a.hp, 0);
  }
  get maxHp() {
    return this.team.reduce((s, a) => s + a.maxHp, 0);
  }
  gain(a, xp) {
    if (!a.alive || a.maturity >= CAP) return;
    gainUnits(a, Math.round(xp * PROGRESSION.xpUnits));
  }
  kill(e, owner) {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    const award = e.boss ? PROGRESSION.coinsPerBoss : PROGRESSION.coinsPerKill;
    this.coins += award;
    this.lastWave ??= emptyWave();
    this.lastWave.coins += award;
    this.lastWave.kills++;
    for (const a of this.team)
      gainUnits(a, e.xp * (a === owner ? PROGRESSION.xpUnits : PROGRESSION.sharedUnits));
    if (owner?.alive) {
      owner.formKills++;
      owner.ledger[owner.species].kills++;
    }
    if (e.boss) {
      this.lastWave.boss = e.name;
      for (const a of this.team) for (const id of a.forms) mark(this, id, 'Chefe: ' + e.name);
    }
  }
  takeDamage(raw, type = null) {
    let rest = raw;
    while (rest > 0 && this.team.length) {
      const a = this.team[0];
      // Only the first target applies mitigation. Overflow is already final damage.
      const cap = type
        ? Math.max(1, Math.round(rest * matchup(type, SPECIES[a.species].type) - stat(a).def * COMBAT.defenseFactor))
        : rest;
      const hit = Math.min(a.hp, cap);
      a.hp -= hit;
      rest = cap - hit;
      type = null;
      if (a.hp <= 0) {
        a.alive = false;
        if (a.equipment) this.inventory.push(a.equipment);
        a.equipment = null;
        this.fallen.push(a);
        (this.lastWave ??= emptyWave()).losses.push(a.species);
        this.team.shift();
        this.replacements++;
      }
    }
    if (!this.team.length) {
      this.phase = 'defeat';
      this.settle(false);
    }
  }
  targets(a) {
    const { range } = stat(a);
    const rank = [
      (e) => -e.y,
      (e) => e.y,
      (e) => -e.hp / e.maxHp,
      (e) => e.hp / e.maxHp,
      (e) => -e.hp,
      (e) => e.hp,
      (e) => -e.speed,
    ][a.target];
    return this.enemies
      .filter((e) => !e.dead && WALL - e.y <= range)
      .sort((x, y) => rank(x) - rank(y) || x.id - y.id);
  }
  feedback(e, text, color = '#ffdb79') {
    this.fx.push({ x: e.x, y: e.y, text, color, ttl: 0.75 });
  }
  bossAction(e, healed = 0) {
    const wave = (this.lastWave ??= emptyWave());
    const move = (wave.bossMove ??= { uses: 0, healed: 0 });
    move.uses++;
    move.healed += healed;
    this.feedback(e, BOSSES[this.biome].action + (healed ? ' +' + healed : ''));
  }
  strike(a, e, power = 1, base = stat(a).attack) {
    if (!e || e.dead) return;
    const sp = SPECIES[a.species];
    const shield = e.armor > 0 ? COMBAT.armorFactor : 1;
    const dealt = Math.min(
      e.hp,
      Math.max(1, Math.round(base * power * matchup(sp.type, e.type) * (1 - e.def) * shield)),
    );
    e.hp -= dealt;
    a.ledger[a.species].damage += dealt;
    this.feedback(e, String(dealt), sp.color);
    if (e.hp <= 0) this.kill(e, a);
    else if (e.pattern === 'armor' && !e.triggered && e.hp <= e.maxHp / 2) {
      e.triggered = true;
      e.armor = COMBAT.armorDuration;
      this.bossAction(e);
    }
  }
  fire(a) {
    const targets = this.targets(a);
    if (!targets.length) return;
    const sp = SPECIES[a.species],
      s = stat(a);
    a.cooldown = s.cd;
    const count = sp.kind === 'multi' ? s.effect : 1;
    for (const [i, enemy] of targets.slice(0, count).entries()) {
      this.projectiles.push({
        owner: a.uid,
        target: enemy.id,
        x: allyX(this.team.indexOf(a)),
        y: WALL + 24,
        ttl: COMBAT.projectileLife,
        secondary: i > 0,
      });
    }
  }
  impact(a, e, secondary = false) {
    const sp = SPECIES[a.species],
      s = stat(a),
      n = s.effect;
    this.strike(a, e, secondary ? COMBAT.multiDamage : 1);
    const nearby = (target, r) =>
      target !== e && !target.dead && Math.hypot(target.x - e.x, target.y - e.y) <= r;
    switch (sp.kind) {
      case 'area':
      case 'push':
        for (const target of this.enemies) if (nearby(target, n)) this.strike(a, target, COMBAT.areaDamage);
        if (sp.kind === 'push' && !e.dead) e.y = Math.max(0, e.y - n);
        break;
      case 'slow':
        if (!e.dead) {
          e.slow = COMBAT.slowDuration;
          e.slowAmount = Math.max(n, e.slowAmount || 0);
        }
        break;
      case 'chain': {
        const chain = this.enemies.filter((t) => nearby(t, COMBAT.chainRadius)).slice(0, n - 1);
        for (const target of chain) this.strike(a, target, COMBAT.areaDamage);
        break;
      }
      case 'poison':
        if (!e.dead) {
          // Refresh duration and attacker without delaying the next pulse.
          const next = e.poison?.next ?? COMBAT.poisonInterval;
          e.poison = { uid: a.uid, next, ticks: COMBAT.poisonTicks, damage: s.potency };
        }
        break;
      case 'pierce': {
        const behind = this.enemies.filter(
          (t) => !t.dead && t !== e && t.y <= e.y && Math.abs(t.x - e.x) <= COMBAT.pierceWidth && WALL - t.y <= s.range,
        );
        behind.sort((l, r) => r.y - l.y || l.id - r.id);
        for (const target of behind.slice(0, n)) this.strike(a, target, COMBAT.pierceDamage);
        break;
      }
      case 'heal': {
        const low = this.team.reduce((x, y) => (x.hp / x.maxHp <= y.hp / y.maxHp ? x : y));
        const h = Math.min(low.maxHp - low.hp, s.potency);
        low.hp += h;
        a.ledger[a.species].healing += h;
        if (h) this.feedback({ x: allyX(this.team.indexOf(low)), y: WALL + 10 }, '+' + h, '#85e6bf');
        break;
      }
    }
  }
  availableCards(a) {
    const level = profileEntry(this.profile, a.species).level;
    return CARDS.filter((c) => (!c.minLevel || level >= c.minLevel) && cardUseful(a, c, this));
  }
  drawCards(a) {
    return clone(this.drawThree(this.availableCards(a)));
  }
  refreshOffers() {
    // A shop heal or a shared route unlock can invalidate another ally's offer.
    // Keep every still-useful choice in place, including after restoring a save.
    for (const o of this.offers) {
      const a = this.team.find((x) => x.uid === o.uid);
      const pool = this.availableCards(a);
      for (const [i, c] of o.cards.entries()) {
        if (!pool.some((k) => k.id === c.id)) {
          const valid = pool.filter((x) => !o.cards.some((d) => d.id === x.id));
          if (valid.length) o.cards[i] = clone(this.pick(valid));
        }
      }
    }
  }
  takeCard(uid, i) {
    if (this.phase !== 'prep' || !Number.isInteger(i) || i < 0 || i >= OFFER_COUNT) return false;
    const a = this.team.find((x) => x.uid === uid);
    const offered = this.offers.find((o) => o.uid === uid)?.cards[i];
    const c = CARDS.find((x) => x.id === offered?.id);
    if (!a || !c || !a.pending) return false;
    if (!this.availableCards(a).includes(c)) {
      this.refreshOffers();
      return false;
    }
    switch (c.id) {
      case 'heal':
        a.hp = Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * CARD_POWER.heal));
        break;
      case 'global':
      case 'veteran':
        a.bonus.attack += CARD_POWER[c.id];
        break;
      case 'navigation':
        this.routeChoice = true;
        break;
      default:
        a.formUp[c.id]++;
        a.cardHistory.push(c.id);
        if (c.id === 'hp') {
          a.maxHp += CARD_POWER.hp;
          a.hp += CARD_POWER.hp;
        }
    }
    for (const id of SPECIES[a.species].next)
      a.affinity[id] = (a.affinity[id] || 0) + affinityFor(c, a.species, id);
    a.pending--;
    this.offers = this.offers.filter((o) => o.uid !== uid);
    if (a.pending) this.offers.push({ uid, cards: this.drawCards(a) });
    if (c.id === 'navigation') this.refreshOffers();
    return true;
  }
  evolve(a) {
    if (this.phase !== 'prep' || a.pending || !this.team.includes(a)) return false;
    const id = chooseEvolution(a, this.profile, () => this.rand());
    return applyEvolution(this, a, id);
  }
  canReroll(uid = null) {
    if (this.phase !== 'prep' || this.coins < REROLL_COST) return false;
    if (uid === null)
      return !!this.eggOffers && this.availableEggs().some((id) => !this.eggOffers.includes(id));
    const offer = this.offers.find((o) => o.uid === uid),
      a = this.team.find((x) => x.uid === uid);
    return !!(
      a?.pending &&
      offer &&
      this.availableCards(a).some((c) => !offer.cards.some((x) => x.id === c.id))
    );
  }
  reroll(uid = null) {
    if (!this.canReroll(uid)) return false;
    if (uid === null) this.eggOffers = this.drawThree(this.availableEggs(), this.eggOffers);
    else {
      const offer = this.offers.find((o) => o.uid === uid);
      const a = this.team.find((x) => x.uid === uid);
      offer.cards = clone(
        this.drawThree(
          this.availableCards(a),
          offer.cards.map((c) => c.id),
        ),
      );
    }
    this.coins -= REROLL_COST;
    return true;
  }
  canBuy(id) {
    if (!this.shop || this.phase !== 'prep' || typeof id !== 'string') return false;
    if (id === 'heal') return this.coins >= SERVICES.heal && this.team.some((a) => a.hp < a.maxHp);
    if (id === 'route')
      return this.coins >= SERVICES.route && !this.routeChoice && BIOMES[this.biome].next.length > 1;
    return Object.hasOwn(ITEMS, id) && this.coins >= ITEMS[id].cost;
  }
  buy(id) {
    if (!this.canBuy(id)) return false;
    this.coins -= SERVICES[id] ?? ITEMS[id].cost;
    if (id === 'heal') {
      for (const a of this.team)
        a.hp = Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * SHOP_HEAL_FRACTION));
    } else if (id === 'route') this.routeChoice = true;
    else this.inventory.push(id);
    if (id === 'heal' || id === 'route') this.refreshOffers();
    return true;
  }
  equip(uid, index) {
    if (this.phase !== 'prep' || !Number.isInteger(index)) return false;
    const a = this.team.find((a) => a.uid === uid);
    if (!a) return false;
    if (index === -1) {
      if (!a.equipment) return false;
      this.inventory.push(a.equipment);
      a.equipment = null;
      return true;
    }
    if (!this.inventory[index]) return false;
    const [item] = this.inventory.splice(index, 1);
    if (a.equipment) this.inventory.push(a.equipment);
    a.equipment = item;
    return true;
  }
  finishPrep(route = null) {
    if (this.phase !== 'prep' || this.team.some((a) => a.pending) || this.eggOffers) return false;
    resolveEvolutions(this);
    if (this.biomeWave >= WAVES) {
      const next = BIOMES[this.biome].next;
      if (this.endless && !next.length) this.biome = this.pick(ENDLESS_STARTS);
      else if (next.length) this.biome = this.routeChoice && next.includes(route) ? route : this.pick(next);
      this.route.push(this.biome);
      this.biomeWave = 0;
      this.routeChoice = false;
    }
    this.startWave();
    return true;
  }
  startWave() {
    this.phase = 'battle';
    this.wave++;
    this.biomeWave++;
    this.shop = false;
    this.offers = [];
    this.enemies = [];
    this.projectiles = [];
    this.fx = [];
    this.time = 0;
    this.lastWave = emptyWave();
    this.nextSpawn = COMBAT.firstSpawn;
    this.queue = [];
    const d = BIOMES[this.biome],
      n = Math.min(COMBAT.maxEnemies, COMBAT.initialEnemies + this.wave * COMBAT.extraPerWave);
    const poolSize = Math.min(d.foes.length, 2 + this.biomeWave + Math.floor(this.wave / 3));
    for (let i = 0; i < n; i++) {
      const type = d.foes[Math.floor(this.rand() * poolSize)];
      this.queue.push({
        type,
        enemyId: enemyIdFor(type),
        boss: false,
        x: COMBAT.spawnInset + this.rand() * (COMBAT.width - 2 * COMBAT.spawnInset),
      });
    }
    if (this.biomeWave === WAVES)
      this.queue.push({ type: d.boss, enemyId: enemyIdFor(d.boss), boss: true, x: COMBAT.width / 2 });
    this.total = this.queue.length;
    this.spawnInterval = COMBAT.spawnInterval;
    for (const a of this.team) a.cooldown = 0;
    this.checkpoint = this.snapshot(false);
  }
  spawn(q) {
    const enemyId = enemyIdFor(q.type);
    if (!enemyId || (q.enemyId !== undefined && enemyId !== q.enemyId)) throw Error('Inimigo inválido');
    const d = ENEMY_CATALOG[enemyId];
    const stats = encounterStats(d, BIOMES[this.biome], q.boss, this.wave);
    this.enemies.push({
      ...d,
      ...stats,
      pattern: q.boss ? BOSSES[this.biome].kind : null,
      id: this.nextId++,
      boss: q.boss,
      enemyId,
      x: q.x,
      baseX: q.x,
      y: 5,
      age: 0,
      cooldown: stats.cd,
      slow: 0,
      dead: false,
    });
  }
  moveEnemy(e, dt) {
    let speed = e.speed * (1 - (e.slowAmount || 0));
    switch (e.move) {
      case 'stop':
        if (e.age % 1.3 > 0.9) speed = 0;
        break;
      case 'step':
      case 'stomp':
        speed *= e.age % 1 > 0.7 ? 0.4 : 1.2;
        break;
      case 'accelerate':
        speed *= Math.min(1.2, 0.8 + e.age * 0.04);
        break;
      case 'bounce':
        speed *= 1 + 0.2 * Math.sin(e.age * 5);
        break;
    }
    if (e.pattern === 'dash' && e.y >= WALL / 2) {
      speed *= COMBAT.dashFactor;
      if (!e.triggered) {
        e.triggered = true;
        this.bossAction(e);
      }
    }
    e.y = Math.min(WALL - e.range, e.y + speed * dt);
    const frequency =
      { straight: 0, heavy: 0, lane: 0, quickzig: 4, flutter: 5, diagonal: 0.4, swoop: 0.7 }[e.move] ??
      1 + e.stage * 0.3;
    e.x = clamp(e.baseX + Math.sin(e.age * frequency) * Math.min(28, 8 + (e.id % 17)), 12, COMBAT.width - 12);
  }
  enemyAttack(e) {
    e.cooldown = e.cd;
    const before = this.hp;
    this.takeDamage(e.damage, e.type);
    if (e.pattern === 'drain') {
      const h = Math.min(e.maxHp - e.hp, Math.ceil((before - this.hp) * COMBAT.drainFactor));
      e.hp += h;
      if (h) this.bossAction(e, h);
    }
    if (e.pattern === 'double') {
      e.combo = !e.combo;
      if (!e.combo && this.team.length) {
        this.bossAction(e);
        this.takeDamage(e.damage * COMBAT.doubleFactor, e.type);
      }
    }
  }
  step(dt) {
    if (this.phase !== 'battle' || this.paused) return;
    this.time += dt;
    this.elapsedSeconds = (this.elapsedSeconds ?? 0) + dt;
    this.nextSpawn -= dt;
    if (this.nextSpawn <= 0 && this.queue.length) {
      this.spawn(this.queue.shift());
      this.nextSpawn += this.spawnInterval;
    }
    for (const a of this.team) {
      const ledger = a.ledger[a.species];
      ledger.seconds += dt;
      ledger.lastWave = this.wave;
      a.cooldown -= dt;
      if (a.cooldown <= 0) this.fire(a);
    }
    for (const p of this.projectiles) {
      p.ttl -= dt;
      if (p.ttl <= 0) continue;
      const a = this.team.find((a) => a.uid === p.owner);
      if (!a) {
        p.ttl = 0;
        continue;
      }
      let e = this.enemies.find((e) => e.id === p.target && !e.dead);
      if (!e) {
        e = this.targets(a)[0];
        if (!e) {
          p.ttl = 0;
          continue;
        }
        p.target = e.id;
      }
      const dx = e.x - p.x,
        dy = e.y - p.y,
        dist = Math.hypot(dx, dy);
      if (dist <= COMBAT.projectileSpeed * dt + 6) {
        this.impact(a, e, p.secondary);
        p.ttl = 0;
      } else {
        p.x += (dx / dist) * COMBAT.projectileSpeed * dt;
        p.y += (dy / dist) * COMBAT.projectileSpeed * dt;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.ttl > 0);
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.age += dt;
      if (e.armor > 0) e.armor -= dt;
      if (e.poison) {
        const a = this.team.find((a) => a.uid === e.poison.uid);
        e.poison.next -= dt;
        if (a && e.poison.next <= 1e-8) {
          this.strike(a, e, 1, e.poison.damage);
          e.poison.next += COMBAT.poisonInterval;
          e.poison.ticks--;
        }
        if (!a || !e.poison.ticks) e.poison = null;
        if (e.dead) continue;
      }
      e.slow = Math.max(0, e.slow - dt);
      if (e.slow === 0) e.slowAmount = 0;
      if (WALL - e.y > e.range) this.moveEnemy(e, dt);
      else {
        e.cooldown -= dt;
        if (e.cooldown <= 0) this.enemyAttack(e);
        if (this.phase === 'defeat') return;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    for (const f of this.fx) {
      f.ttl -= dt;
      f.y -= dt * 20;
    }
    this.fx = this.fx.filter((f) => f.ttl > 0);
    if (!this.queue.length && !this.enemies.length) this.endWave();
  }
  endWave() {
    if (this.phase !== 'battle' || !this.team.length || this.queue.length || this.enemies.some((e) => !e.dead))
      return false;
    this.phase = 'prep';
    this.shop = this.biomeWave === WAVES;
    this.coins += PROGRESSION.coinsPerWave;
    (this.lastWave ??= emptyWave()).coins += PROGRESSION.coinsPerWave;
    if (this.wave === WAVES && this.biome === START_BIOME && this.biomeWave === WAVES)
      creditFirstBiome(this);
    this.offers = this.team.filter((a) => a.pending).map((a) => ({ uid: a.uid, cards: this.drawCards(a) }));
    if (RECRUIT.includes(this.wave) && this.team.length + this.replacements < MAX_TEAM) this.normalEggs++;
    this.replacements = Math.min(this.replacements, MAX_TEAM - this.team.length);
    this.offerEggs();
    this.checkpoint = null;
    if (isFinalPreparation(this)) awardVictory(this);
    return true;
  }
  abandon() {
    if (this.phase === 'battle' && this.checkpoint) {
      const initial = Run.restore(this.snapshot());
      // Discard the unfinished wave just like a normal checkpoint reload.
      initial.settle(false, initial.wave - 1, 'abandon');
      this.profile = initial.profile;
      this.results = initial.results;
      return !!this.results;
    }
    if (this.phase !== 'prep') return false;
    return this.settle(false, this.wave, 'abandon');
  }
  settle(win, completed = this.wave, reason = win ? 'victory' : 'defeat') {
    if (win !== (this.phase === 'victory')) return false;
    if (completed < 1 && this.phase !== 'defeat') return false;
    const key = this.id + (win ? ':win' : ':end');
    if (this.profile.settled.includes(key)) return false;
    const first = !this.profile.settled.some((x) => x.startsWith(this.id + ':'));
    this.profile.settled.push(key);
    const report = emptyReport(),
      records = this.profile.records;
    if (first) records.runs++;
    if (win) records.wins++;
    report.record = completed > records.wave;
    records.wave = Math.max(records.wave, completed);
    const earned = Math.floor(completed / PROGRESSION.wavesPerCurrency);
    report.currency = Math.max(0, earned - (this.currencyCredited || 0)) +
      (win ? PROGRESSION.victoryCurrency : 0);
    this.profile.currency += report.currency;
    this.currencyCredited = earned;
    for (const a of [...this.fallen, ...this.team]) {
      for (const [id, l] of Object.entries(a.ledger)) {
        if (!l.seconds) continue;
        const xp = contributionXp(l, completed);
        const delta = Math.max(0, xp - (l.credited || 0));
        if (!delta) continue;
        l.credited = xp;
        const v = (this.profile.species[id] ??= { xp: 0, level: 1, marks: [] });
        v.xp += delta;
        v.level = 1 + Math.floor(Math.sqrt(v.xp / PROGRESSION.profileXpBase));
        report.xp[id] = (report.xp[id] || 0) + delta;
      }
    }
    const previous = this.profile.unlocked.length;
    updateUnlocks(this.profile);
    report.unlocked = [...(this.newUnlocks ?? []), ...this.profile.unlocked.slice(previous)];
    report.marks = this.newMarks ?? {};
    this.newUnlocks = [];
    this.newMarks = {};
    this.results = report;
    const entry = {
      id: this.id,
      wave: completed,
      win: this.victory || win,
      endless: this.endless,
      route: [...this.route],
      kills: this.kills,
      seconds: Math.round(this.elapsedSeconds ?? 0),
      reason,
    };
    // Discard the destination selected for an abandoned wave not yet played.
    if (reason === 'abandon' && this.phase === 'battle' && this.biomeWave === 1) entry.route.pop();
    this.profile.history = [entry, ...(this.profile.history ?? []).filter((x) => x.id !== this.id)].slice(
      0,
      10,
    );
    return true;
  }
  continueEndless() {
    if (this.phase !== 'victory') return false;
    this.endless = true;
    delete this.results;
    if (this.endlessPrepPending) {
      this.endlessPrepPending = false;
      this.phase = 'prep';
      return true;
    }
    // Victories recorded by 0.3.1–0.3.2 have already applied the final upgrades.
    this.biome = this.pick(ENDLESS_STARTS);
    this.biomeWave = 0;
    this.route.push(this.biome);
    this.startWave();
    return true;
  }
  snapshot(useCheckpoint = true) {
    if (useCheckpoint && this.phase === 'battle' && this.checkpoint)
      return clone({ ...this.checkpoint, rev: this.rev, speed: this.speed });
    const { checkpoint, projectiles, fx, ...rest } = this;
    return clone({ ...rest, projectiles: [], fx: [], schema: 1 });
  }
  static restore(data) {
    if (
      !data ||
      data.schema !== 1 ||
      (data.rulesVersion !== undefined && data.rulesVersion !== 1 && data.rulesVersion !== RULES_VERSION) ||
      !Array.isArray(data.team) ||
      data.team.length > MAX_TEAM ||
      !Object.hasOwn(BIOMES, data.biome) ||
      !['egg', 'prep', 'battle', 'victory', 'defeat'].includes(data.phase) ||
      ![
        'wave',
        'biomeWave',
        'coins',
        'kills',
        'rev',
        'rngState',
        'nextId',
        'replacements',
        'normalEggs',
      ].every((k) => Number.isFinite(data[k]) && data[k] >= 0) ||
      !Array.isArray(data.route) ||
      !data.route.every((id) => Object.hasOwn(BIOMES, id)) ||
      !Array.isArray(data.inventory) ||
      !data.inventory.every((id) => Object.hasOwn(ITEMS, id)) ||
      !Array.isArray(data.offers) ||
      data.offers.length > MAX_TEAM ||
      !data.offers.every((o) => Array.isArray(o.cards) && o.cards.length > 0 && o.cards.length <= OFFER_COUNT) ||
      !Array.isArray(data.fallen) ||
      !data.team.every(
        (a) =>
          Object.hasOwn(SPECIES, a.species) &&
          ['uid', 'maturity', 'xp', 'maxHp', 'hp', 'pending', 'target', 'cooldown'].every((k) =>
            Number.isFinite(a[k]),
          ) &&
          a.target >= 0 &&
          Number.isInteger(a.target) &&
          a.target < TARGETS.length &&
          Number.isInteger(a.maturity) && a.maturity >= 1 && a.maturity <= CAP &&
          Number.isInteger(a.pending) && a.pending >= 0 && a.pending <= CAP &&
          a.xp >= 0 &&
          a.hp >= 0 &&
          a.maxHp > 0 &&
          a.hp <= a.maxHp &&
          (!a.equipment || Object.hasOwn(ITEMS, a.equipment)),
      ) ||
      (data.eggOffers && (!Array.isArray(data.eggOffers) || !data.eggOffers.length ||
        data.eggOffers.length > OFFER_COUNT || new Set(data.eggOffers).size !== data.eggOffers.length ||
        !data.eggOffers.every((id) => babies.includes(id)))) ||
      (data.queue !== undefined && (!Array.isArray(data.queue) || data.queue.length > COMBAT.maxEnemies + 1 ||
        !data.queue.every((q) => enemyIdFor(q.type) &&
          (q.enemyId === undefined ? data.rulesVersion !== RULES_VERSION : enemyIdFor(q.type) === q.enemyId)))) ||
      (data.rulesVersion === RULES_VERSION &&
        (typeof data.firstBiomeCredited !== 'boolean' || typeof data.endlessPrepPending !== 'boolean'))
    )
      throw Error('Salvamento inválido');
    validateProfile(data.profile);
    if (Object.keys(data).some((key) => key in Run.prototype)) throw Error('Campo de partida inválido');
    const g = Object.create(Run.prototype);
    Object.assign(g, clone(data));
    delete g.schema;
    if (g.rulesVersion !== RULES_VERSION) migrateRun(g);
    g.paused = false;
    g.checkpoint = g.phase === 'battle' ? g.snapshot(false) : null;
    return g;
  }
}
