// Provisional slice balance. The legacy catalog remains shared with v0.2.
import { LINES, ENEMIES, slug } from './data.js';
export const TARGETS = [
  'Inimigo mais próximo',
  'Inimigo mais distante',
  'Maior % HP',
  'Menor % HP',
  'Mais HP',
  'Menos HP',
  'Mais rápido',
];
export const MAX_TEAM = 5,
  CAP = 999,
  WALL = 510,
  OFFER_COUNT = 3,
  RULES_VERSION = 2;
// P09, P14, P18 and P45. Counts and weights remain slice parameters.
export const PROGRESSION = {
  eggInterval: 1,
  eggOrder: ['pabumon', 'yuramon', 'pichimon', 'poyomon', 'yukimibotamon'],
  unlockLevel: 2,
  exceptionExtra: 6,
  exceptionKills: 12,
  maturityThresholds: [0, 2, 4, 7, 11, 16],
  xpUnits: 10,
  sharedUnits: 7,
  hpPerMaturity: 3,
  attackPerMaturity: 2,
  hpPerLevel: 3,
  profileXpBase: 30,
  profileXp: { second: 0.15, damage: 0.02, kill: 2, healing: 0.05, wave: 1, maxWaves: 6 },
  wavesPerCurrency: 2,
  victoryCurrency: 10,
  coinsPerKill: 1,
  coinsPerBoss: 8,
  coinsPerWave: 4,
};
export function contributionXp(ledger, completed) {
  const weights = PROGRESSION.profileXp;
  const waves = Math.min(weights.maxWaves, Math.max(0, (ledger.lastWave ?? completed) - ledger.joinedWave));
  return Math.round(ledger.seconds * weights.second + ledger.damage * weights.damage +
    ledger.kills * weights.kill + ledger.healing * weights.healing + waves * weights.wave);
}
export const COMBAT = {
  width: 360,
  teamHeight: 60,
  spawnInset: 25,
  initialEnemies: 10,
  extraPerWave: 2,
  maxEnemies: 28,
  spawnInterval: 1.48,
  firstSpawn: 0.25,
  scaling: 0.105,
  minCooldown: 0.35,
  cooldownFactor: 0.88,
  inheritedCooldown: 0.97,
  maxRange: 500,
  rangePerCard: 20,
  advantage: 1.12,
  disadvantage: 0.88,
  defenseFactor: 0.3,
  projectileSpeed: 340,
  projectileLife: 2.5,
  multiDamage: 0.48,
  areaDamage: 0.6,
  chainRadius: 55,
  pierceWidth: 20,
  pierceDamage: 0.65,
  slowDuration: 1.5,
  poisonInterval: 0.5,
  poisonTicks: 4,
  armorDuration: 1.5,
  armorFactor: 0.65,
  dashFactor: 1.6,
  drainFactor: 0.4,
  doubleFactor: 0.5,
};
export const allyX = (index) => ((index + 0.5) * COMBAT.width) / MAX_TEAM;
export const START_BIOME = 'forest',
  FINAL_BIOME = 'core',
  ENDLESS_STARTS = ['forest', 'ice', 'ruins'];
// Per-biome normal / bossStats multiply the matching global values.
// flatHp is additive before wave scaling. Range is rounded once at spawn.
export const ENCOUNTERS = {
  normal: { hp: 1, flatHp: 0, speed: 1, damage: 0.9, range: 1, cooldown: 1, xp: 1 },
  boss: { hp: 0.9, flatHp: 50, speed: 0.8, damage: 1.15, range: 1, cooldown: 1, xp: 2 },
};
export const BIOMES = {
  forest: { name: 'Floresta Digital', foes: [0, 1, 2, 3, 4, 5], boss: 8, next: ['ice', 'ruins'] },
  ice: {
    name: 'Glaciar de Dados', foes: [3, 4, 5, 6, 7, 8, 10], boss: 12, next: ['core'],
    bossStats: { speed: 1.1, range: 1.35, cooldown: 0.85, damage: 0.73 },
  },
  ruins: {
    name: 'Ruínas de Firewall', foes: [4, 5, 6, 8, 9, 10, 11], boss: 13, next: ['core'],
    normal: { hp: 0.92, damage: 0.94 },
  },
  core: {
    name: 'Núcleo Corrompido', foes: [6, 7, 8, 9, 10, 11, 12, 14], boss: 15, next: [],
    bossStats: { speed: 1.2, range: 1.9, cooldown: 0.75, damage: 0.57 },
  },
};
export const WAVES = 3,
  FINAL_WAVE = 3 * WAVES,
  RECRUIT = [2, 4, 6, 8],
  TYPES = ['Vacina', 'Vírus', 'Dados'];
// Stable codes from the v1 wire format. Neither the type nor an old queue
// depends on the current position of the row in the shared v0.2 table.
const enemyDefinitions = {
  kuramon: [0, 'Vírus'],
  zurumon: [1, 'Dados'],
  mokumon: [2, 'Vírus'],
  tsumemon: [3, 'Dados'],
  pagumon: [4, 'Vírus'],
  demimeramon: [5, 'Dados'],
  impmon: [6, 'Vacina'],
  demidevimon: [7, 'Dados'],
  blackagumon: [8, 'Vírus'],
  devimon: [9, 'Dados'],
  ogremon: [10, 'Vírus'],
  darktyrannomon: [11, 'Vírus'],
  myotismon: [12, 'Vírus'],
  skullgreymon: [13, 'Dados'],
  ladydevimon: [14, 'Vírus'],
  piedmon: [15, 'Dados'],
  machinedramon: [16, 'Vírus'],
  venommyotismon: [17, 'Dados'],
};
const enemyCodes = new Map(Object.entries(enemyDefinitions).map(([id, [code]]) => [code, id]));
export const enemyIdFor = (code) => enemyCodes.get(code);
export function buildEnemyCatalog(rows) {
  const catalog = {};
  for (const row of rows) {
    const id = slug(row.name);
    if (!Object.hasOwn(enemyDefinitions, id) || Object.hasOwn(catalog, id))
      throw Error('Inimigo sem identificador estável ou repetido: ' + id);
    const [code, type] = enemyDefinitions[id];
    catalog[id] = { ...row, id, code, type, stage: Math.floor(code / 3), skillId: id + '.attack' };
  }
  return catalog;
}
export const ENEMY_CATALOG = buildEnemyCatalog(ENEMIES);
export function encounterStats(enemy, biome, boss, wave) {
  const global = boss ? ENCOUNTERS.boss : ENCOUNTERS.normal;
  const local = (boss ? biome.bossStats : biome.normal) ?? {};
  const factor = (key) => global[key] * (local[key] ?? 1);
  const scale = 1 + wave * COMBAT.scaling;
  const hp = Math.max(1, Math.round((enemy.hp * factor('hp') + global.flatHp + (local.flatHp ?? 0)) * scale));
  return {
    hp,
    maxHp: hp,
    speed: enemy.speed * factor('speed'),
    damage: enemy.damage * scale * factor('damage'),
    range: Math.round(enemy.range * factor('range')),
    cd: enemy.cd * factor('cooldown'),
    xp: Math.round(enemy.xp * factor('xp')),
  };
}
export const REROLL_COST = 8;
export const SHOP_HEAL_FRACTION = 0.35;
export const SERVICES = { heal: 16, route: 18 };
export const ITEMS = {
  claw: { name: 'Garra reforçada', attack: 5, cost: 30 },
  shield: { name: 'Placa protetora', def: 28, cost: 24 },
  core: { name: 'Núcleo ofensivo', attack: 9, cost: 48 },
};

const families = {
  botamon: { line: 0, kind: 'area', cooldown: 0.874, element: 'Fogo', type: 'Vacina', starter: true },
  punimon: { line: 1, kind: 'slow', cooldown: 0.95, element: 'Gelo', type: 'Dados', starter: true },
  nyokimon: { line: 2, kind: 'multi', cooldown: 1.512, element: 'Vento', type: 'Dados', starter: true },
  pabumon: { line: 3, kind: 'chain', element: 'Eletricidade', type: 'Vacina' },
  yuramon: { line: 4, kind: 'poison', element: 'Natureza', type: 'Dados', role: 'Veneno contínuo' },
  pichimon: { line: 5, kind: 'push', element: 'Água', type: 'Dados' },
  poyomon: { line: 6, kind: 'pierce', element: 'Luz', type: 'Vacina' },
  yukimibotamon: { line: 7, kind: 'heal', element: 'Luz', type: 'Vacina', role: 'Alvo único e cura' },
};
export const babies = Object.keys(families);
export function buildSpecies(lines) {
  const byId = new Map(lines.map((line) => [slug(line.forms[0]), line]));
  const species = {};
  if (byId.size !== lines.length || byId.size !== babies.length) throw Error('Famílias inválidas');
  for (const familyId of babies) {
    const l = byId.get(familyId),
      family = families[familyId];
    if (!l || !['skills', 'cd', 'range', 'effect'].every((field) => l[field].length === l.forms.length))
      throw Error('Família incompleta: ' + familyId);
    l.forms.forEach((name, stage) => {
      const id = slug(name);
      if (!id || Object.hasOwn(species, id)) throw Error('Espécie inválida ou repetida: ' + id);
      species[id] = {
        id,
        name,
        familyId,
        stage,
        skillId: id + '.attack',
        skill: l.skills[stage],
        role: l.role,
        color: l.color,
        ...family,
        hp: [95, 125, 170, 245, 340, 475][stage] + family.line * 3,
        attack: Math.round([15, 23, 36, 57, 84, 126][stage] * l.mult),
        def: 3 + stage * 3 + (family.line % 3),
        cd: l.cd[stage] * (stage >= 2 ? (family.cooldown ?? 1) : 1),
        range: l.range[stage],
        effect: l.effect[stage],
        next: stage < l.forms.length - 1 ? [slug(l.forms[stage + 1])] : [],
      };
    });
  }
  for (const [id, name, from, template, skill] of [
    ['darktyrannomon', 'DarkTyrannomon', 'agumon', 'greymon', 'Fire Blast'],
    ['ogremon', 'Ogremon', 'gabumon', 'garurumon', 'Pummel Whack'],
  ]) {
    const original = species[template];
    species[id] = {
      ...original,
      id,
      name,
      skillId: id + '.attack',
      skill,
      type: 'Vírus',
      hp: original.hp + 30,
      attack: original.attack + 6,
      def: original.def + 2,
      cd: original.cd * 1.15,
      next: [...original.next],
    };
    species[from].next.push(id);
  }
  return species;
}
export const SPECIES = buildSpecies(LINES);
export const DEFAULT_UNLOCKS = Object.values(SPECIES)
  .filter((s) => s.starter && s.stage <= 3 && s.type !== 'Vírus')
  .map((s) => s.id);
DEFAULT_UNLOCKS.push('darktyrannomon'); // one available branch for testing, Ogremon starts locked

// An edge controls its own gates and affinity. No positional interpretation at runtime.
const offense = { attack: 3, def: -1, cd: 1, talent: 2 };
const defense = { attack: -1, def: 3, cd: 1, talent: 2, range: 2, hp: 2 };
const branches = {
  agumon: {
    greymon: { required: 2, criteria: ['attack', 'kills', 'vigor', 'extra', 'talent'], weights: offense },
    darktyrannomon: { drawOrder: 1, required: 2, criteria: ['defense', 'kills', 'extra', 'hp', 'range'], weights: defense },
  },
  gabumon: {
    garurumon: { required: 2, criteria: ['attack', 'kills', 'extra', 'tempo', 'talent'], weights: offense },
    ogremon: { drawOrder: 1, required: 2, criteria: ['defense', 'vigor', 'extra', 'range', 'hp'], weights: defense },
  },
};
export const PATHS = {};
for (const s of Object.values(SPECIES)) {
  PATHS[s.id] = {};
  for (const id of s.next) {
    const stage = SPECIES[id].stage;
    PATHS[s.id][id] = {
      id: s.id + '>' + id,
      drawOrder: 0,
      threshold: PROGRESSION.maturityThresholds[stage],
      required: stage <= 2 ? 1 : 2,
      criteria: ['extra', 'kills', 'vigor', 'attack', 'defense'],
      weights: offense,
      ...branches[s.id]?.[id],
    };
  }
}
export function affinityFor(card, speciesId, destinationId) {
  return PATHS[speciesId]?.[destinationId]?.weights[card.id] ?? 0;
}
function conditionTests(a, id, threshold, catalog = SPECIES) {
  const u = a.formUp ?? {},
    b = a.bonus ?? {},
    kills = Math.max(1, catalog[id].stage);
  return {
    extra: ['Maturidade ' + (threshold + 1), a.maturity > threshold],
    kills: [kills + ' abate(s) nesta forma', a.formKills >= kills],
    vigor: ['HP de 35% ou mais', a.hp >= a.maxHp * 0.35],
    attack: ['Ataque melhorado', u.attack > 0 || b.attack > 0],
    defense: ['Defesa melhorada', u.def > 0 || b.def > 0],
    hp: ['HP melhorado por carta', u.hp > 0 || b.hp > 0],
    tempo: ['Recarga melhorada', u.cd > 0 || b.cd > 0],
    range: ['Alcance melhorado', u.range > 0 || b.range > 0],
    talent: ['Especialização nesta forma', u.talent > 0],
  };
}
export function pathInfo(from, id) {
  const edge = PATHS[from]?.[id];
  if (!edge?.criteria) return null;
  const { threshold, required } = edge;
  const labels = conditionTests({}, id, threshold);
  return {
    threshold,
    required,
    criteria: edge.criteria.map((key) => labels[key][0]),
    exceptionMaturity: threshold + PROGRESSION.exceptionExtra,
    exceptionKills: PROGRESSION.exceptionKills,
    unlockLevel: PROGRESSION.unlockLevel,
  };
}
export function evolutionConditions(a, id) {
  const edge = PATHS[a.species]?.[id];
  if (!edge?.criteria) return { threshold: Infinity, required: 1, criteria: [], kp: 0 };
  const { threshold, required } = edge,
    tests = conditionTests(a, id, threshold);
  const criteria = edge.criteria.map((key) => tests[key]);
  return { threshold, required, criteria, kp: criteria.filter((x) => x[1]).length };
}
export function eligible(a, p, id) {
  const c = evolutionConditions(a, id);
  return (
    (p.unlocked.includes(id) ||
      (a.maturity >= c.threshold + PROGRESSION.exceptionExtra && a.formKills >= PROGRESSION.exceptionKills)) &&
    a.maturity >= c.threshold &&
    c.kp >= c.required
  );
}
export function chooseEvolution(a, p, rand) {
  let candidates = SPECIES[a.species].next
    .filter((id) => eligible(a, p, id))
    .map((id) => ({ id, aff: a.affinity[id] || 0, kp: evolutionConditions(a, id).kp }));
  // Keep each interval of the same uniform roll attached to the same path
  // after a catalog reorder. This is not a priority or a probability weight.
  const edges = PATHS[a.species];
  candidates.sort((l, r) => r.aff - l.aff || r.kp - l.kp || edges[l.id].drawOrder - edges[r.id].drawOrder);
  if (!candidates.length) return null;
  candidates = candidates.filter((c) => c.aff === candidates[0].aff && c.kp === candidates[0].kp);
  return candidates[Math.floor(rand() * candidates.length)].id;
}

// Increase the cost of later levels, keeping the first waves and gates approachable.
export const xpNeeded = (m) => 30 + Math.floor(14 * m ** 1.25 + 5 * Math.max(0, m - 5) ** 2);
export const profileXpNeeded = (level) => PROGRESSION.profileXpBase * level ** 2;
export const matchup = (a, b) =>
  a === b ? 1 : (TYPES.indexOf(a) + 1) % TYPES.length === TYPES.indexOf(b) ? COMBAT.advantage : COMBAT.disadvantage;
// Form and immediate bonuses. Inheritance is defined separately on each card.
export const CARD_POWER = { attack: 5, def: 2, hp: 15, heal: 0.25, global: 2, veteran: 5 };
export const CARDS = [
  {
    id: 'attack',
    name: 'Força',
    desc: '+' + CARD_POWER.attack + ' ataque nesta forma',
    inherit: '+3 ataque',
    add: { attack: 3 },
    aff: [3, -1],
  },
  {
    id: 'def',
    name: 'Resistência',
    desc: '+' + CARD_POWER.def + ' defesa nesta forma',
    inherit: '+1 defesa',
    add: { def: 1 },
    aff: [-1, 3],
  },
  {
    id: 'cd',
    name: 'Ritmo',
    desc: '−' + Math.round((1 - COMBAT.cooldownFactor) * 100) + '% recarga nesta forma',
    inherit: '−' + Math.round((1 - COMBAT.inheritedCooldown) * 100) + '% recarga',
    add: { cd: 1 },
    aff: [1, 1],
  },
  {
    id: 'range',
    name: 'Mira',
    desc: '+' + COMBAT.rangePerCard + ' alcance nesta forma',
    inherit: '+8 alcance',
    add: { range: 8 },
    aff: [0, 2],
  },
  {
    id: 'talent',
    name: 'Especialização',
    desc: 'Melhora o efeito do golpe',
    inherit: '+2 ataque, +1 defesa',
    add: { attack: 2, def: 1 },
    aff: [2, 2],
  },
  {
    id: 'hp',
    name: 'Fôlego',
    desc: '+' + CARD_POWER.hp + ' HP máximo e atual',
    inherit: '+10 HP máximo',
    add: { hp: 10 },
    aff: [0, 2],
  },
  {
    id: 'heal',
    name: 'Recuperação',
    desc: 'Cura ' + CARD_POWER.heal * 100 + '% do HP máximo',
    inherit: 'Efeito imediato; sem bônus',
    add: {},
    aff: [0, 0],
    global: true,
  },
  {
    id: 'global',
    name: 'Determinação',
    desc: '+' + CARD_POWER.global + ' ataque nesta e futuras formas',
    inherit: 'Mantém +' + CARD_POWER.global + ' ataque',
    add: {},
    aff: [0, 0],
    global: true,
  },
  {
    id: 'navigation',
    name: 'Mapa digital',
    desc: 'Escolhe o caminho na próxima bifurcação',
    inherit: 'Benefício da run',
    add: {},
    aff: [0, 0],
    global: true,
  },
  {
    id: 'veteran',
    name: 'Experiência acumulada',
    desc: '+' + CARD_POWER.veteran + ' ataque permanente na run (nível da espécie 2+)',
    inherit: 'Mantém +' + CARD_POWER.veteran + ' ataque',
    add: {},
    aff: [0, 0],
    global: true,
    minLevel: 2,
  },
];
const limits = { multi: 5, chain: 6, pierce: 7, slow: 0.75, area: 145, push: 60, poison: 2, heal: 0.55 };
function strength(s, talent) {
  const value = ['multi', 'chain', 'pierce'].includes(s.kind)
    ? s.effect + talent
    : s.kind === 'heal'
      ? Math.max(0.06, s.effect) * (1 + 0.22 * talent)
      : s.effect * (1 + 0.22 * talent);
  return Math.min(limits[s.kind], value);
}
export function stat(a) {
  const s = SPECIES[a.species],
    u = a.formUp,
    b = a.bonus,
    e = ITEMS[a.equipment] ?? {};
  const attack = s.attack + PROGRESSION.attackPerMaturity * (a.maturity - 1) +
    b.attack + u.attack * CARD_POWER.attack + (e.attack || 0) + a.perm.attack;
  const effect = strength(s, u.talent);
  // For integer powers each talent must add at least 1, even when equipment
  // is transferred. A rounding plateau would otherwise invalidate a pending offer.
  let potency;
  if (s.kind === 'poison' || s.kind === 'heal') {
    const basePower = s.kind === 'poison' ? attack / 2 : attack;
    potency = Math.max(
      Math.ceil(basePower * effect),
      Math.ceil(basePower * strength(s, 0)) + Math.min(10, u.talent),
    );
  }
  return {
    hp: a.maxHp,
    attack,
    def: s.def + Math.floor((a.maturity - 1) / 2) + b.def + u.def * CARD_POWER.def + (e.def || 0) + a.perm.def,
    cd: Math.max(COMBAT.minCooldown, s.cd * COMBAT.cooldownFactor ** u.cd * COMBAT.inheritedCooldown ** b.cd),
    range: Math.min(COMBAT.maxRange, s.range + u.range * COMBAT.rangePerCard + b.range),
    effect,
    potency,
    color: s.color,
  };
}
export function effectInfo(a) {
  const sp = SPECIES[a.species],
    s = stat(a),
    n = s.effect;
  switch (sp.kind) {
    case 'slow':
      return ['Lentidão', Math.round(100 * n) + '%', 'por ' + secondsLabel(COMBAT.slowDuration)];
    case 'multi':
      return ['Disparos', n, 'em alvos distintos na saída, podendo convergir ao perder o alvo'];
    case 'chain':
      return ['Alvos', n, 'em corrente'];
    case 'pierce':
      return ['Perfuração', n, 'atrás do alvo'];
    case 'push':
      return ['Repulsão', +n.toFixed(1), 'com dano em área'];
    case 'area':
      return ['Raio', +n.toFixed(1), 'com ' + Math.round(COMBAT.areaDamage * 100) + '% de dano secundário'];
    case 'poison':
      return ['Veneno', s.potency, 'por pulso, a cada ' + secondsLabel(COMBAT.poisonInterval) +
        ' por ' + secondsLabel(COMBAT.poisonInterval * COMBAT.poisonTicks) + ', antes de defesa e tipo'];
    case 'heal':
      return ['Cura', s.potency, 'HP ao aliado com menor % de vida'];
  }
}
const secondsLabel = (value) => String(value).replace('.', ',') + ' s';
export function effectDescription(a) {
  return effectInfo(a).join(' ');
}
export function cardPreview(a, c) {
  const s = stat(a);
  const future = { ...a, formUp: { ...a.formUp, [c.id]: a.formUp[c.id] + 1 } };
  const after = stat(future);
  switch (c.id) {
    case 'talent': {
      const [label, before, unit] = effectInfo(a);
      return label + ' ' + before + ' → ' + effectInfo(future)[1] + ' ' + unit;
    }
    case 'attack':
    case 'global':
    case 'veteran':
      return 'ATQ ' + s.attack + ' → ' + (s.attack + CARD_POWER[c.id]);
    case 'def':
      return 'DEF ' + s.def + ' → ' + after.def;
    case 'cd':
      return 'Recarga ' + s.cd.toFixed(2) + ' → ' + after.cd.toFixed(2) + ' s';
    case 'range':
      return 'Alcance ' + s.range + ' → ' + after.range;
    case 'hp':
      return 'HP máximo ' + a.maxHp + ' → ' + (a.maxHp + CARD_POWER.hp);
    case 'heal':
      return 'HP ' + a.hp + ' → ' + Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * CARD_POWER.heal));
    default:
      return c.desc;
  }
}
export function cardUseful(a, c, run) {
  if (c.id === 'navigation') return !run.routeChoice && BIOMES[run.biome].next.length > 1;
  if (c.id === 'heal') return a.hp < a.maxHp;
  if (c.id === 'range') return stat(a).range + COMBAT.rangePerCard <= COMBAT.maxRange;
  if (c.id === 'cd') return stat(a).cd * COMBAT.cooldownFactor >= COMBAT.minCooldown;
  if (c.id === 'talent') {
    const s = SPECIES[a.species];
    if (['poison', 'heal'].includes(s.kind))
      return a.formUp.talent < 10 && strength(s, 0) * (1 + 0.22 * (a.formUp.talent + 1)) <= limits[s.kind];
    const value = effectInfo(a)[1];
    return value !== effectInfo({ ...a, formUp: { ...a.formUp, talent: a.formUp.talent + 1 } })[1];
  }
  return true;
}

export const BOSSES = {
  forest: { kind: 'dash', action: 'Arrancada', desc: 'Acelera na metade do campo.' },
  ice: { kind: 'drain', action: 'Dreno', desc: 'Recupera HP ao atacar à distância.' },
  ruins: { kind: 'armor', action: 'Couraça', desc: 'Ganha proteção ao perder metade do HP.' },
  core: { kind: 'double', action: 'Golpe duplo', desc: 'Alterna golpes simples e duplos.' },
};
export function bossLabel(id) {
  const foe = ENEMY_CATALOG[enemyIdFor(BIOMES[id].boss)];
  return foe.name + ' · ' + foe.type;
}
export function bossDescription(id) {
  return bossLabel(id) + ' · ' + BOSSES[id].desc;
}

// Fail at catalog initialization, before a run or a saved choice can be
// affected by missing content. The legacy application does not import this module.
export function validateCatalog({
  species = SPECIES,
  paths = PATHS,
  enemies = ENEMY_CATALOG,
  biomes = BIOMES,
  cards = CARDS,
} = {}) {
  const check = (ok, label) => {
    if (!ok) throw Error('Catálogo inválido: ' + label);
  };
  const positive = (n) => Number.isFinite(n) && n > 0;
  const distinct = (ids) => new Set(ids).size === ids.length;
  const cardIds = cards.map((c) => c.id);
  check(cardIds.length >= OFFER_COUNT && distinct(cardIds), 'cartas');
  const costs = [REROLL_COST, ...Object.values(SERVICES), ...Object.values(ITEMS).map((item) => item.cost)];
  check(costs.every((n) => Number.isSafeInteger(n) && n > 0), 'preços');
  check(babies.filter((id) => DEFAULT_UNLOCKS.includes(id)).length >= OFFER_COUNT, 'ovos iniciais');
  check(Number.isSafeInteger(PROGRESSION.eggInterval) && PROGRESSION.eggInterval > 0, 'intervalo de ovos');
  const eggs = babies.filter((id) => !DEFAULT_UNLOCKS.includes(id));
  check(
    eggs.length === PROGRESSION.eggOrder.length && eggs.every((id) => PROGRESSION.eggOrder.includes(id)),
    'metas de ovos',
  );
  const visited = new Set();
  function visit(id) {
    if (visited.has(id)) return;
    const form = species[id];
    check(form?.id === id && form.skillId && Object.hasOwn(limits, form.kind), id);
    check(TYPES.includes(form.type) && [form.hp, form.attack, form.cd, form.range].every(positive), id);
    check(form.range <= COMBAT.maxRange && distinct(form.next), id);
    check(Number.isInteger(form.stage) && form.stage >= 0 && Number.isFinite(form.def) && form.def >= 0, id);
    check(Number.isFinite(form.effect) && form.effect >= 0, id);
    check(distinct(form.next.map((dest) => paths[id]?.[dest]?.drawOrder)), 'ordem do sorteio de ' + id);
    visited.add(id);
    for (const destination of form.next) {
      const edge = paths[id]?.[destination];
      const label = id + '>' + destination;
      check(species[destination]?.stage > form.stage && edge?.id === label, label);
      check(Number.isSafeInteger(edge.drawOrder) && edge.drawOrder >= 0, label);
      check(Number.isInteger(edge.threshold) && edge.threshold > 0 && edge.threshold <= CAP, label);
      check(Number.isInteger(edge.required) && edge.required > 0 && edge.required <= edge.criteria.length, label);
      const tests = conditionTests({}, destination, edge.threshold, species);
      check(distinct(edge.criteria) && edge.criteria.every((k) => Object.hasOwn(tests, k)), label);
      check(Object.entries(edge.weights).every(([k, n]) => cardIds.includes(k) && Number.isFinite(n)), label);
      visit(destination);
    }
  }
  babies.forEach(visit);
  check(visited.size === Object.keys(species).length, 'espécie sem caminho');
  const reachable = new Set();
  function visitBiome(id, path) {
    const biome = biomes[id];
    check(!path.includes(id) && biome?.foes.length && BOSSES[id]?.kind, id);
    check(
      id === FINAL_BIOME ? !biome.next.length && (path.length + 1) * WAVES === FINAL_WAVE : biome.next.length,
      id,
    );
    reachable.add(id);
    for (const code of [...biome.foes, biome.boss]) {
      const foe = enemies[enemyIdFor(code)];
      check(foe?.code === code && TYPES.includes(foe.type), id + ' / inimigo ' + code);
      check(!species[foe.id] || species[foe.id].type === foe.type, foe.id);
      const stats = encounterStats(foe, biome, code === biome.boss, 1);
      check([stats.hp, stats.damage, stats.speed, stats.range, stats.cd, stats.xp].every(positive), foe.id);
      check(stats.range < WALL, foe.id);
    }
    for (const next of biome.next) visitBiome(next, [...path, id]);
  }
  visitBiome(START_BIOME, []);
  check(
    reachable.size === Object.keys(biomes).length && ENDLESS_STARTS.every((id) => reachable.has(id)),
    'rotas',
  );
  return true;
}
validateCatalog();
