import { ENEMIES } from './data.js';
import {
  TARGETS,
  MAX_TEAM,
  CAP,
  WALL,
  BIOMES,
  WAVES,
  RECRUIT,
  TYPES,
  REROLL_COST,
  SERVICES,
  ITEMS,
  SPECIES,
  babies,
  DEFAULT_UNLOCKS,
  BOSSES,
  CARDS,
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
  currency: 0,
  settled: [],
});
export function validateProfile(p) {
  if (
    !p ||
    p.version !== 1 ||
    !Array.isArray(p.unlocked) ||
    !Array.isArray(p.seen) ||
    !Array.isArray(p.settled) ||
    !p.records ||
    !p.species ||
    !p.unlocked.every((id) => Object.hasOwn(SPECIES, id)) ||
    !p.seen.every((id) => Object.hasOwn(SPECIES, id)) ||
    !['wave', 'wins', 'runs'].every((k) => Number.isFinite(p.records[k]) && p.records[k] >= 0) ||
    !Number.isFinite(p.currency) ||
    !Object.entries(p.species).every(
      ([id, v]) =>
        Object.hasOwn(SPECIES, id) &&
        Number.isFinite(v.xp) &&
        Number.isFinite(v.level) &&
        Array.isArray(v.marks) &&
        v.marks.every((m) => typeof m === 'string'),
    )
  )
    throw Error('Perfil inválido');
  return p;
}
export function profileEntry(p, id) {
  return p.species[id] ?? { xp: 0, level: 1, marks: [] };
}
function mark(run, id, key) {
  const v = (run.profile.species[id] ??= { xp: 0, level: 1, marks: [] });
  if (v.marks.includes(key)) return;
  v.marks.push(key);
  run.newMarks ??= {};
  (run.newMarks[id] ??= []).push(key);
}
export function updateUnlocks(p) {
  for (const s of Object.values(SPECIES)) {
    if (p.unlocked.includes(s.id)) continue;
    if (s.stage === 0 && p.records.runs >= Math.max(1, s.line - 2)) p.unlocked.push(s.id);
    else if (s.id === 'ogremon' && profileEntry(p, 'gabumon').level >= 2) p.unlocked.push(s.id);
    else if (
      s.stage > 0 &&
      Object.values(SPECIES).some((prev) => prev.next.includes(s.id) && profileEntry(p, prev.id).level >= 2)
    )
      p.unlocked.push(s.id);
  }
}
const emptyUp = () => ({ attack: 0, def: 0, cd: 0, range: 0, talent: 0, hp: 0 });
const emptyWave = () => ({ losses: [], boss: null, coins: 0, kills: 0 });
const emptyReport = () => ({ xp: {}, marks: {}, unlocked: [], currency: 0, record: false });

export class Run {
  constructor(profile = createProfile(), seed = Date.now() >>> 0) {
    this.profile = clone(profile);
    this.seed = seed >>> 0;
    this.rngState = this.seed;
    this.id = 'run-' + this.seed.toString(36) + '-' + Date.now().toString(36);
    this.team = [];
    this.fallen = [];
    this.inventory = [];
    this.coins = 0;
    this.wave = 0;
    this.biome = 'forest';
    this.biomeWave = 0;
    this.route = ['forest'];
    this.endless = false;
    this.victory = false;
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
    if (previous.length) {
      const fresh = rest.filter((x) => !previous.includes(x.id ?? x));
      if (!fresh.length) return null;
      const guaranteed = this.pick(fresh);
      rest.splice(rest.indexOf(guaranteed), 1);
      out.push(guaranteed);
    }
    while (out.length < 3 && rest.length) out.push(rest.splice(Math.floor(this.rand() * rest.length), 1)[0]);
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
    const s = SPECIES[id],
      v = profileEntry(this.profile, id),
      permanent = Math.max(0, v.level - 1);
    const hp = s.hp + permanent * 3;
    const a = {
      uid: this.nextId++,
      species: id,
      maturity: 1,
      xp: 0,
      maxHp: hp,
      hp,
      perm: { attack: permanent + v.marks.length, def: Math.floor(permanent / 2) },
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
    if (!this.eggOffers?.[i] || !['egg', 'prep'].includes(this.phase)) return false;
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
    if (this.phase !== 'prep') return false;
    let i = this.team.findIndex((a) => a.uid === uid),
      j = i + dir;
    if (i < 0 || j < 0 || j >= this.team.length) return false;
    [this.team[i], this.team[j]] = [this.team[j], this.team[i]];
    return true;
  }
  cycle(uid) {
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
    a.xp += xp;
    while (a.maturity < CAP && a.xp >= xpNeeded(a.maturity)) {
      a.xp -= xpNeeded(a.maturity);
      a.maturity++;
      a.pending++;
      a.maxHp += 3;
    }
    if (a.maturity === CAP) a.xp = 0;
  }
  kill(e, owner) {
    if (e.dead) return;
    e.dead = true;
    this.kills++;
    const award = e.boss ? 8 : 1;
    this.coins += award;
    this.lastWave ??= emptyWave();
    this.lastWave.coins += award;
    this.lastWave.kills++;
    for (const a of this.team) this.gain(a, e.xp * 0.7);
    if (owner?.alive) {
      this.gain(owner, e.xp * 0.3);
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
        ? Math.max(1, Math.round(rest * matchup(type, SPECIES[a.species].type) - stat(a).def * 0.3))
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
  strike(a, e, power = 1, base = stat(a).attack) {
    if (!e || e.dead) return;
    const sp = SPECIES[a.species];
    const shield = e.armor > 0 ? 0.65 : 1;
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
      e.armor = 1.5;
      this.feedback(e, 'Couraça');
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
        x: 36 + this.team.indexOf(a) * 72,
        y: WALL + 24,
        ttl: 2.5,
        secondary: i > 0,
      });
    }
  }
  impact(a, e, secondary = false) {
    const sp = SPECIES[a.species],
      s = stat(a),
      n = s.effect;
    this.strike(a, e, secondary ? 0.55 : 1);
    const nearby = (target, r) =>
      target !== e && !target.dead && Math.hypot(target.x - e.x, target.y - e.y) <= r;
    switch (sp.kind) {
      case 'area':
      case 'push':
        for (const target of this.enemies) if (nearby(target, n)) this.strike(a, target, 0.6);
        if (sp.kind === 'push' && !e.dead) e.y = Math.max(0, e.y - n);
        break;
      case 'slow':
        if (!e.dead) {
          e.slow = 1.5;
          e.slowAmount = Math.max(n, e.slowAmount || 0);
        }
        break;
      case 'chain': {
        const chain = this.enemies.filter((t) => nearby(t, 55)).slice(0, n - 1);
        for (const target of chain) this.strike(a, target, 0.6);
        break;
      }
      case 'poison':
        if (!e.dead) {
          const next = e.poison?.next ?? 0.5;
          e.poison = { uid: a.uid, next, ticks: 4, damage: s.potency };
        }
        break;
      case 'pierce': {
        const behind = this.enemies.filter(
          (t) => !t.dead && t !== e && t.y <= e.y && Math.abs(t.x - e.x) <= 20 && WALL - t.y <= s.range,
        );
        behind.sort((l, r) => r.y - l.y || l.id - r.id);
        for (const target of behind.slice(0, n)) this.strike(a, target, 0.65);
        break;
      }
      case 'heal': {
        const low = this.team.reduce((x, y) => (x.hp / x.maxHp <= y.hp / y.maxHp ? x : y));
        const h = Math.min(low.maxHp - low.hp, s.potency);
        low.hp += h;
        a.ledger[a.species].healing += h;
        if (h) this.feedback({ x: 36 + this.team.indexOf(low) * 72, y: 520 }, '+' + h, '#85e6bf');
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
    if (this.phase !== 'prep') return false;
    const a = this.team.find((x) => x.uid === uid);
    const offered = this.offers.find((o) => o.uid === uid)?.cards[i];
    const c = CARDS.find((x) => x.id === offered?.id);
    if (!a || !c || !a.pending) return false;
    if (!cardUseful(a, c, this)) {
      this.refreshOffers();
      return false;
    }
    switch (c.id) {
      case 'heal':
        a.hp = Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * 0.25));
        break;
      case 'global':
        a.bonus.attack += 2;
        break;
      case 'veteran':
        a.bonus.attack += 5;
        break;
      case 'navigation':
        this.routeChoice = true;
        break;
      default:
        a.formUp[c.id]++;
        a.cardHistory.push(c.id);
        if (c.id === 'hp') {
          a.maxHp += 15;
          a.hp += 15;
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
    const id = chooseEvolution(a, this.profile, () => this.rand());
    if (!id) return false;
    if (!this.profile.unlocked.includes(id)) {
      this.profile.unlocked.push(id);
      (this.newUnlocks ??= []).push(id);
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
    a.ledger[id] ??= { seconds: 0, damage: 0, kills: 0, healing: 0, joinedWave: this.wave };
    this.discover(id);
    const v = profileEntry(this.profile, id);
    a.perm = { attack: Math.max(0, v.level - 1) + v.marks.length, def: Math.floor((v.level - 1) / 2) };
    a.maxHp = SPECIES[id].hp + 3 * (a.maturity - 1) + a.bonus.hp + Math.max(0, v.level - 1) * 3;
    a.hp = clamp(oldHp, 1, a.maxHp);
    this.history.push(prev.name + ' → ' + SPECIES[id].name);
    return true;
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
    if (!this.shop || this.phase !== 'prep') return false;
    if (id === 'heal') return this.coins >= SERVICES.heal && this.team.some((a) => a.hp < a.maxHp);
    if (id === 'route')
      return this.coins >= SERVICES.route && !this.routeChoice && BIOMES[this.biome].next.length > 1;
    return Object.hasOwn(ITEMS, id) && this.coins >= ITEMS[id].cost;
  }
  buy(id) {
    if (!this.canBuy(id)) return false;
    this.coins -= SERVICES[id] ?? ITEMS[id].cost;
    if (id === 'heal') {
      for (const a of this.team) a.hp = Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * 0.35));
    } else if (id === 'route') this.routeChoice = true;
    else this.inventory.push(id);
    if (id === 'heal' || id === 'route') this.refreshOffers();
    return true;
  }
  equip(uid, index) {
    if (this.phase !== 'prep') return false;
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
    // Capture participants before the post-boss evolution. A replacement has no active seconds.
    const final = this.biomeWave >= WAVES && !BIOMES[this.biome].next.length && !this.endless;
    if (final) {
      for (const a of this.team)
        for (const id of a.forms) if (a.ledger[id]?.seconds > 0) mark(this, id, 'Vitória');
    }
    for (const a of this.team) this.evolve(a);
    if (final) {
      this.victory = true;
      this.phase = 'victory';
      this.settle(true);
      return true;
    }
    if (this.biomeWave >= WAVES) {
      const next = BIOMES[this.biome].next;
      if (this.endless && !next.length) this.biome = this.pick(['forest', 'ice', 'ruins']);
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
    this.nextSpawn = 0.25;
    this.queue = [];
    const d = BIOMES[this.biome],
      n = 10 + Math.min(18, this.wave * 2);
    const poolSize = Math.min(d.foes.length, 2 + this.biomeWave + Math.floor(this.wave / 3));
    for (let i = 0; i < n; i++) {
      const type = d.foes[Math.floor(this.rand() * poolSize)];
      this.queue.push({ type, boss: false, x: 25 + this.rand() * 310 });
    }
    if (this.biomeWave === WAVES) this.queue.push({ type: d.boss, boss: true, x: 180 });
    this.total = this.queue.length;
    this.spawnInterval = 1.48;
    for (const a of this.team) a.cooldown = 0;
    this.checkpoint = this.snapshot(false);
  }
  spawn(q) {
    const d = ENEMIES[q.type],
      scale = 1 + this.wave * 0.105;
    const hp = Math.round((q.boss ? d.hp * 0.9 + 50 : d.hp) * scale);
    this.enemies.push({
      ...d,
      pattern: q.boss ? BOSSES[this.biome].kind : null,
      id: this.nextId++,
      hp,
      maxHp: hp,
      boss: q.boss,
      damage: d.damage * scale * (q.boss ? 1.15 : 0.9),
      speed: d.speed * (q.boss ? 0.8 : 1),
      xp: d.xp * (q.boss ? 2 : 1),
      type: TYPES[1 + (q.type % 2)],
      x: q.x,
      baseX: q.x,
      y: 5,
      age: 0,
      cooldown: d.cd,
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
      speed *= 1.6;
      if (!e.triggered) {
        e.triggered = true;
        this.feedback(e, 'Arrancada');
      }
    }
    e.y = Math.min(WALL - e.range, e.y + speed * dt);
    const frequency =
      { straight: 0, heavy: 0, lane: 0, quickzig: 4, flutter: 5, diagonal: 0.4, swoop: 0.7 }[e.move] ??
      1 + e.stage * 0.3;
    e.x = clamp(e.baseX + Math.sin(e.age * frequency) * Math.min(28, 8 + (e.id % 17)), 12, 348);
  }
  enemyAttack(e) {
    e.cooldown = e.cd;
    const before = this.hp;
    this.takeDamage(e.damage, e.type);
    if (e.pattern === 'drain') {
      const h = Math.min(e.maxHp - e.hp, Math.ceil((before - this.hp) * 0.4));
      e.hp += h;
      if (h) this.feedback(e, 'Dreno +' + h);
    }
    if (e.pattern === 'double') {
      e.combo = !e.combo;
      if (!e.combo && this.team.length) {
        this.feedback(e, 'Golpe duplo');
        this.takeDamage(e.damage * 0.5, e.type);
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
      if (dist <= 340 * dt + 6) {
        this.impact(a, e, p.secondary);
        p.ttl = 0;
      } else {
        p.x += (dx / dist) * 340 * dt;
        p.y += (dy / dist) * 340 * dt;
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
          e.poison.next += 0.5;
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
    this.phase = 'prep';
    this.shop = this.biomeWave === WAVES;
    this.coins += 4;
    (this.lastWave ??= emptyWave()).coins += 4;
    this.offers = this.team.filter((a) => a.pending).map((a) => ({ uid: a.uid, cards: this.drawCards(a) }));
    if (RECRUIT.includes(this.wave) && this.team.length + this.replacements < MAX_TEAM) this.normalEggs++;
    this.replacements = Math.min(this.replacements, MAX_TEAM - this.team.length);
    this.offerEggs();
    this.checkpoint = null;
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
    report.currency = Math.max(0, Math.floor(completed / 2) - (this.currencyCredited || 0)) + (win ? 10 : 0);
    this.profile.currency += report.currency;
    this.currencyCredited = Math.floor(completed / 2);
    for (const a of [...this.fallen, ...this.team]) {
      for (const [id, l] of Object.entries(a.ledger)) {
        if (!l.seconds) continue;
        const waves = Math.min(6, Math.max(0, (l.lastWave ?? completed) - l.joinedWave));
        const xp = Math.round(l.seconds * 0.15 + l.damage * 0.02 + l.kills * 2 + l.healing * 0.05 + waves);
        const delta = Math.max(0, xp - (l.credited || 0));
        if (!delta) continue;
        l.credited = xp;
        const v = (this.profile.species[id] ??= { xp: 0, level: 1, marks: [] });
        v.xp += delta;
        v.level = 1 + Math.floor(Math.sqrt(v.xp / 30));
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
    this.biome = this.pick(['forest', 'ice', 'ruins']);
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
      !Array.isArray(data.fallen) ||
      !data.team.every(
        (a) =>
          Object.hasOwn(SPECIES, a.species) &&
          ['uid', 'maturity', 'xp', 'maxHp', 'hp', 'pending', 'target', 'cooldown'].every((k) =>
            Number.isFinite(a[k]),
          ) &&
          a.target >= 0 &&
          a.target < TARGETS.length &&
          a.hp >= 0 &&
          a.maxHp > 0 &&
          a.hp <= a.maxHp &&
          (!a.equipment || Object.hasOwn(ITEMS, a.equipment)),
      ) ||
      (data.eggOffers && !data.eggOffers.every((id) => babies.includes(id)))
    )
      throw Error('Salvamento inválido');
    validateProfile(data.profile);
    const g = Object.create(Run.prototype);
    Object.assign(g, clone(data));
    delete g.schema;
    g.checkpoint = g.phase === 'battle' ? clone(data) : null;
    g.paused = false;
    return g;
  }
}
