// Simulação transitória. O relógio da interface só decide quantos passos
// executar. Todas as recargas e durações da simulação são contadas em ticks.
import { FIELD, HZ, SIZE, TARGETS, clamp, heal, keyed, member, setMax } from './domain.js';
import { capacity, stats } from './stats.js';
import { awardXP } from './progress.js';

const ticks = seconds => Math.max(1, Math.round(HZ * seconds));
const originX = slot => (slot + 0.5) * FIELD.width / SIZE;
const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const within = (e, range) => e.hp > 0 && FIELD.wall - e.y <= range;
const lossColor = '#ff827e', healColor = '#b3e57f', bossColor = '#ffe0a3';
const BASIC_SPEED = 390, SPECIAL_SPEED = 570, SPLASH = 0.6, EXTRA_SHOT = 0.5;
const PULSES = 4, PULSE_GAP = ticks(0.5), PULSE_WARNING = ticks(0.9);

export function createBattle(s, schedule) {
  return {
    run: s.run.id, wave: s.run.wave, elapsed: 0, remaining: schedule.length,
    schedule: schedule.map(e => ({ ...e })), next: 0, enemies: [], projectiles: [], fx: [],
    build: keyed(s.profile.partners, p => stats(s, p)),
    support: keyed(s.profile.partners, () => 0),
  };
}

function current(s, b) {
  return s.phase === 'battle' && b && s.run && b.run === s.run.id && b.wave === s.run.wave;
}

// A posição do parceiro não encurta o alcance na faixa oposta do campo.
// Dentro do alcance, perto e longe comparam as distâncias reais ao atirador.
// Empate conserva a ordem de nascimento. "Rápido" usa a velocidade da espécie.
export function selectTarget(enemies, priority, x, y) {
  if (!Number.isInteger(priority) || priority < 0 || priority >= TARGETS.length) return null;
  let best = null, low = Infinity;
  for (const e of enemies) {
    if (!(e.hp > 0)) continue;
    let score;
    switch (priority) {
      case 0: score = (e.x - x) ** 2 + (e.y - y) ** 2; break;
      case 1: score = -((e.x - x) ** 2 + (e.y - y) ** 2); break;
      case 2: score = -e.hp / e.maxHp; break;
      case 3: score = e.hp / e.maxHp; break;
      case 4: score = -e.hp; break;
      case 5: score = e.hp; break;
      case 6: score = -e.speed; break;
    }
    if (score < low) {
      low = score;
      best = e;
    }
  }
  return best;
}

function feedback(b, point, text, color) {
  b.fx.push({ x: point.x, y: point.y, text, color, ttl: 0.75 });
}

function record(s, p, key, amount) {
  s.run.stats[p.id][key] += amount;
  p.career[key] += amount;
}

function restore(s, b, p, amount) {
  const recovered = heal(s.run, amount);
  if (!recovered) return;
  record(s, p, 'healing', recovered);
  // A equipe recebe a cura. Atribuir seu peso ao próximo abate uma única vez,
  // inclusive quando a cura ocorre durante um intervalo entre nascimentos.
  b.support[p.id] += recovered;
  feedback(b, { x: originX(s.profile.partners.indexOf(p)), y: FIELD.wall }, '+' + recovered, healColor);
}

function defeat(s, b, p, e) {
  b.remaining--;
  s.run.kills++;
  record(s, p, 'kills', 1);
  const team = s.profile.partners;
  const levels = team.map(ally => ally.level);
  for (const ally of team) {
    e.weights[ally.id] += b.support[ally.id];
    b.support[ally.id] = 0;
  }
  if (!awardXP(s, e.xp, e.weights)) throw Error('Crédito de XP inválido');
  if (team.some((ally, i) => ally.level !== levels[i])) {
    b.build = keyed(team, ally => stats(s, ally));
    setMax(s.run, capacity(s));
  }
}

// Uma única carga por ataque básico que acertou. O dano útil rende até
// metade de uma carga adicional, mesmo com vários projéteis e área sobreposta.
function charge(r, volley, dealt) {
  const { id, build: v } = volley;
  volley.damage += dealt;
  const factor = 1 + 0.25 * Math.min(2, volley.damage / v.attack);
  const total = Math.round(1000 * v.special.charge * v.chargeRate * factor);
  const balance = Math.round(r.energy[id] * 1000) + total - volley.charged;
  r.energy[id] = Math.min(v.special.cost, balance / 1000);
  volley.charged = total;
}

function hit(s, b, p, e, amount, volley) {
  if (e.hp <= 0 || amount <= 0) return;
  if (volley) {
    const v=volley.build;
    amount*=e.hp*2>e.maxHp ? (v.opener??1) : (v.finisher??1);
  }
  const dealt = Math.min(e.hp, Math.max(1, Math.round(amount)));
  e.hp -= dealt;
  e.weights[p.id] += dealt;
  record(s, p, 'damage', dealt);
  if (volley && !volley.special) charge(s.run, volley, dealt);
  feedback(b, e, String(dealt), b.build[p.id].color);
  if (e.hp === 0) defeat(s, b, p, e);
}

function projectile(b, volley, x, target, extra = false) {
  const { id, build: v, special } = volley;
  const power = special ? v.special.power : (extra ? EXTRA_SHOT : 1) * (v.basic??1);
  b.projectiles.push({
    owner: id, target: target.id, x, y: FIELD.origin, color: v.color, special,
    volley, extra, damage: Math.max(1, Math.round(v.attack * power)),
  });
}

function basic(s, b, p, x) {
  const v = b.build[p.id];
  const available = b.enemies.filter(e => within(e, v.range));
  if (!available.length) return;
  const volley = { id: p.id, build: v, special: false, damage: 0, charged: 0 };
  // Multialvo nativo distribui os tiros. Projéteis de carta/talento também
  // funcionam contra um chefe sozinho, sem repetir o efeito do tiro principal.
  const native = v.kind === 'multi' ? Math.min(available.length, v.effect) : 1;
  const count = native + v.shots - 1;
  let first;
  for (let i = 0; i < count; i++) {
    const target = selectTarget(available, p.target, x, FIELD.origin) || first;
    first ??= target;
    if (available.length) available.splice(available.indexOf(target), 1);
    projectile(b, volley, x, target, i > 0);
  }
  s.run.cooldown[p.id] = ticks(v.cd);
  s.run.stats[p.id].shots += count;
}

function specialTarget(s, b, p) {
  const v = b.build[p.id], r = s.run;
  if (r.energy[p.id] < v.special.cost) return null;
  if (v.special.kind === 'heal') return r.hp < r.maxHp ? r : null;
  let candidates = b.enemies.filter(e => within(e, v.range));
  if (p.auto) {
    // Evitar gastar todos os especiais no mesmo inimigo que já vai cair
    // com os impactos diretos em voo. O comando manual preserva a mira.
    candidates = candidates.filter(e => {
      let pending = 0;
      for (const shot of b.projectiles) if (shot.target === e.id) pending += shot.damage;
      return pending < e.hp;
    });
  }
  return selectTarget(candidates, p.target, originX(s.profile.partners.indexOf(p)), FIELD.origin);
}

export function canSpecial(s, b, pid) {
  if (!current(s, b) || s.run.hp <= 0 || b.remaining <= 0) return false;
  const p = member(s, pid);
  return !!p && !p.auto && !!specialTarget(s, b, p);
}

function cast(s, b, p, target) {
  const v = b.build[p.id];
  s.run.energy[p.id] -= v.special.cost;
  record(s, p, 'specials', 1);
  if (v.special.kind === 'heal') restore(s, b, p, v.attack * v.special.power);
  else projectile(b, { id: p.id, build: v, special: true }, originX(s.profile.partners.indexOf(p)), target);
}

export function fireSpecial(s, b, pid) {
  if (!canSpecial(s, b, pid)) return false;
  const p = member(s, pid);
  cast(s, b, p, specialTarget(s, b, p));
  return true;
}

function control(p, e, kind, v, special) {
  if (!e.hp) return;
  if (kind === 'push') {
    const distance = Math.min(e.y, v.effect * (special ? 2 : 1));
    e.y -= distance;
    e.windup = 0;
    e.weights[p.id] += 0.4 * distance;
  } else if (kind === 'slow') {
    const fraction = Math.min(0.8, v.effect + (special ? 0.3 : 0));
    if (fraction < e.slowAmount) return;
    e.slowOwner = p.id;
    e.slowAmount = fraction;
    e.slow = ticks(special ? 2.5 : 1.5);
  } else if (kind === 'poison') {
    // Cada aplicação mantém seu autor e orçamento de dano. Renovar não
    // cancela o próximo pulso nem transfere o crédito entre dois parceiros.
    const power = special ? v.special.power : 1;
    e.poisons.push({
      id: p.id, remaining: Math.round(v.attack * v.effect * power),
      next: PULSE_GAP, pulses: PULSES,
    });
  }
}

function statusStep(s, b, e) {
  for (const dot of e.poisons) {
    if (--dot.next > 0) continue;
    const amount = Math.ceil(dot.remaining / dot.pulses);
    dot.remaining -= amount;
    dot.pulses--;
    dot.next = PULSE_GAP;
    hit(s, b, member(s, dot.id), e, amount);
    if (!e.hp) return;
  }
  if (e.poisons.length) e.poisons = e.poisons.filter(dot => dot.remaining > 0);
}

function impact(s, b, shot, e) {
  const { volley, damage, special } = shot;
  const { build: v } = volley;
  const p = member(s, shot.owner);
  if (shot.extra) return hit(s, b, p, e, damage, volley);
  const kind = special ? v.special.kind : v.kind;
  if (kind === 'heal') restore(s, b, p, Math.ceil(v.attack * v.effect));
  hit(s, b, p, e, damage, volley);

  const native = kind === 'area' || kind === 'push' ? v.effect : 0;
  const nova = ['area', 'slow', 'push', 'poison'].includes(kind);
  const radius = special ? (nova ? 70 + native : 0) : native + v.radius;
  if (radius > 0) {
    for (const other of b.enemies) {
      if (other === e || !other.hp || distance2(e, other) > radius ** 2) continue;
      hit(s, b, p, other, damage * (special ? SPLASH : v.splash??SPLASH), volley);
      if (special) control(p, other, kind, v, true);
    }
  }
  control(p, e, kind, v, special);

  if (kind === 'chain') {
    const visited = new Set([e]);
    let origin = e;
    const radius = special ? 110 : 60;
    const count = v.effect + (special ? 3 : 0);
    while (visited.size < count) {
      const nearby = b.enemies.filter(t => !visited.has(t) && distance2(t, origin) <= radius ** 2);
      const next = selectTarget(nearby, 0, origin.x, origin.y);
      if (!next) break;
      hit(s, b, p, next, damage * SPLASH, volley);
      visited.add(next);
      origin = next;
    }
  } else if (kind === 'pierce') {
    const width = special ? 42 : 20;
    const count = v.effect + (special ? 3 : 0);
    const behind = b.enemies.filter(t => t !== e && within(t, v.range) &&
      t.y <= e.y && Math.abs(t.x - e.x) <= width);
    behind.sort((a, b) => b.y - a.y);
    for (const next of behind.slice(0, count)) hit(s, b, p, next, damage * 0.65, volley);
  }
}

function follow(s, b, shot) {
  let target = b.enemies.find(t => t.id === shot.target && t.hp > 0);
  if (!target) {
    const slot = s.profile.partners.findIndex(p => p.id === shot.owner);
    const candidates = b.enemies.filter(t => within(t, shot.volley.build.range));
    target = selectTarget(candidates, s.profile.partners[slot].target, originX(slot), FIELD.origin);
    if (!target) return false;
    shot.target = target.id;
  }
  const distance = Math.sqrt(distance2(shot, target));
  const delta = (shot.special ? SPECIAL_SPEED : BASIC_SPEED) * (shot.volley.build.flight??1) / HZ;
  if (distance <= delta) {
    impact(s, b, shot, target);
    return false;
  }
  shot.x += (target.x - shot.x) * delta / distance;
  shot.y += (target.y - shot.y) * delta / distance;
  return true;
}

function spawn(s, b) {
  while (b.next < b.schedule.length && b.schedule[b.next].tick <= b.elapsed) {
    const entry = b.schedule[b.next++];
    b.enemies.push({
      ...entry, maxHp: entry.hp, baseX: entry.x, y: 5, age: 0,
      swing: 8 + b.next % 17, cooldown: ticks(entry.cd), attacks: 0, windup: 0,
      slow: 0, slowAmount: 0, poisons: [], triggered: false, pulse: 0,
      weights: keyed(s.profile.partners, () => 0),
    });
  }
}

// Oscilação parabólica em ticks. Os mesmos pontos da curva são visitados
// em todo dispositivo, sem depender de relógio, quadros ou trigonometria.
function oscillate(age, period) {
  const t = 2 * ((age + period * 0.5) % period) / period - 1;
  return 4 * t * (1 - Math.abs(t));
}

const periods = {
  zig: 3.8, sine: 4.7, quickzig: 1.6, flutter: 1.25, diagonal: 15,
  bounce: 2.2, swoop: 8.5, ranger: 3.4, bonewalk: 3,
};

function advance(b, e) {
  let speed = e.speed;
  switch (e.move) {
    case 'stop': if (e.age % ticks(1.3) >= ticks(0.9)) speed = 0; break;
    case 'step':
    case 'stomp': speed *= e.age % HZ > ticks(0.7) ? 0.4 : 1.2; break;
    case 'accelerate': speed *= Math.min(1.2, 0.8 + 0.04 * e.age / HZ); break;
    case 'bounce': speed *= 1 + 0.2 * oscillate(e.age, ticks(1.25)); break;
    case 'rush': if (e.y > FIELD.wall / 2) speed *= 1.2; break;
  }
  if (e.pattern === 'dash' && e.triggered) speed *= 1.6;
  const limit = FIELD.wall - e.range;
  const unimpeded = Math.min(limit, e.y + speed / HZ);
  e.y = Math.min(limit, e.y + speed * (1 - e.slowAmount) / HZ);
  if (e.slow) e.weights[e.slowOwner] += 0.4 * (unimpeded - e.y);
  const period = periods[e.move];
  if (period) e.x = clamp(e.baseX + e.swing * oscillate(e.age, ticks(period)), 18, FIELD.width - 18);
  if (e.triggered || e.y < FIELD.wall / 2) return;
  if (e.pattern === 'dash' || e.pattern === 'pulse') {
    e.triggered = true;
    if (e.pattern === 'pulse') e.pulse = PULSE_WARNING;
    feedback(b, e, e.pulse ? 'Pulso' : 'Arrancada', bossColor);
  }
}

function damageBarrier(s, b, e, amount) {
  const dealt = Math.min(s.run.hp, Math.max(1, Math.round(amount)));
  s.run.hp -= dealt;
  b.lastHit = { tick: b.elapsed, x: e.x, damage: dealt };
  feedback(b, { x: e.x, y: FIELD.wall }, '−' + dealt, lossColor);
  return dealt;
}

function attack(s, b, e) {
  e.cooldown = ticks(e.cd);
  e.attacks++;
  const dealt = damageBarrier(s, b, e, e.damage);
  if (s.run.hp === 0) return;
  if (e.pattern === 'drain') {
    const recovered = Math.min(e.maxHp - e.hp, Math.ceil(dealt * 0.4));
    e.hp += recovered;
    if (recovered) feedback(b, e, '+' + recovered, bossColor);
  } else if (e.pattern === 'double' && e.attacks % 2 === 0) {
    feedback(b, e, 'Duplo', bossColor);
    damageBarrier(s, b, e, e.damage * 0.5);
  }
}

function enemyTurn(s, b, e) {
  e.age++;
  statusStep(s, b, e);
  if (!e.hp) return;
  if (e.pulse && --e.pulse === 0) {
    damageBarrier(s, b, e, e.damage * 0.6);
    if (!s.run.hp) return;
  }
  if (e.y < FIELD.wall - e.range) advance(b, e);
  else if (--e.cooldown <= 0) attack(s, b, e);
  if (e.slow && --e.slow === 0) e.slowAmount = 0;
  const warning = ticks(e.boss ? 0.9 : 0.45);
  e.windup = e.y >= FIELD.wall - e.range && e.cooldown <= warning ? e.cooldown : 0;
}

// Ordem fixa nos empates de tempo: nascimento, ação dos parceiros, impacto,
// veneno e ação inimiga. Um golpe fatal interrompe a simulação no mesmo tick.
export function step(s, b) {
  if (!current(s, b)) return null;
  const r = s.run;
  if (!r.hp) return 'lost';
  if (!b.remaining) return 'won';
  for (const f of b.fx) {
    f.ttl -= 1 / HZ;
    f.y -= 20 / HZ;
  }
  b.fx = b.fx.filter(f => f.ttl > 0);
  spawn(s, b);
  b.elapsed++;
  r.ticks++;
  for (const [slot, p] of s.profile.partners.entries()) {
    if (r.cooldown[p.id] > 0) r.cooldown[p.id]--;
    if (p.auto) {
      const target = specialTarget(s, b, p);
      if (target) cast(s, b, p, target);
    }
    if (!r.cooldown[p.id]) basic(s, b, p, originX(slot));
  }
  b.projectiles = b.projectiles.filter(shot => follow(s, b, shot));
  for (const e of b.enemies) {
    if (e.hp) enemyTurn(s, b, e);
    if (!r.hp) break;
  }
  b.enemies = b.enemies.filter(e => e.hp > 0);
  if (!r.hp) return 'lost';
  if (!b.remaining) {
    b.projectiles.length = 0;
    return 'won';
  }
  return null;
}
