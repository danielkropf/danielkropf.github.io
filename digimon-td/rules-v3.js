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
  WALL = 510;
export const BIOMES = {
  forest: { name: 'Floresta Digital', foes: [0, 1, 2, 3, 4, 5], boss: 8, next: ['ice', 'ruins'] },
  ice: { name: 'Glaciar de Dados', foes: [3, 4, 5, 6, 7, 8, 10], boss: 12, next: ['core'] },
  ruins: { name: 'Ruínas de Firewall', foes: [4, 5, 6, 8, 9, 10, 11], boss: 13, next: ['core'] },
  core: { name: 'Núcleo Corrompido', foes: [6, 7, 8, 9, 10, 11, 12, 14], boss: 15, next: [] },
};
export const WAVES = 3,
  RECRUIT = [2, 4, 6, 8],
  TYPES = ['Vacina', 'Vírus', 'Dados'];
export const REROLL_COST = 8;
export const SERVICES = { heal: 12, route: 18 };
export const ITEMS = {
  claw: { name: 'Garra reforçada', attack: 9, cost: 20 },
  shield: { name: 'Placa protetora', def: 5, cost: 20 },
  core: { name: 'Núcleo ofensivo', attack: 15, cost: 36 },
};

const families = {
  botamon: { kind: 'area', cooldown: 0.95, element: 'Fogo', type: 'Vacina' },
  punimon: { kind: 'slow', element: 'Gelo', type: 'Dados' },
  nyokimon: { kind: 'multi', cooldown: 1.35, element: 'Vento', type: 'Dados' },
  pabumon: { kind: 'chain', element: 'Eletricidade', type: 'Vacina' },
  yuramon: { kind: 'poison', element: 'Natureza', type: 'Dados', role: 'Veneno contínuo' },
  pichimon: { kind: 'push', element: 'Água', type: 'Dados' },
  poyomon: { kind: 'pierce', element: 'Luz', type: 'Vacina' },
  yukimibotamon: { kind: 'heal', element: 'Luz', type: 'Vacina', role: 'Alvo único e cura' },
};
export const SPECIES = {};
for (const l of LINES)
  l.forms.forEach((name, stage) => {
    const id = slug(name),
      family = families[slug(l.forms[0])];
    SPECIES[id] = {
      id,
      name,
      line: l.id,
      stage,
      skill: l.skills[stage],
      role: l.role,
      color: l.color,
      ...family,
      hp: [95, 125, 170, 245, 340, 475][stage] + l.id * 3,
      attack: Math.round([15, 23, 36, 57, 84, 126][stage] * l.mult),
      def: 3 + stage * 3 + (l.id % 3),
      cd: l.cd[stage] * (stage >= 2 ? (family.cooldown ?? 1) : 1),
      range: l.range[stage],
      effect: l.effect[stage],
      next: stage < l.forms.length - 1 ? [slug(l.forms[stage + 1])] : [],
    };
  });
for (const [id, name, line, from, stage, skill] of [
  ['darktyrannomon', 'DarkTyrannomon', 0, 'agumon', 3, 'Fire Blast'],
  ['ogremon', 'Ogremon', 1, 'gabumon', 3, 'Pummel Whack'],
]) {
  const original = SPECIES[slug(LINES[line].forms[stage])];
  SPECIES[id] = {
    ...original,
    id,
    name,
    skill,
    type: 'Vírus',
    hp: original.hp + 30,
    attack: original.attack + 6,
    def: original.def + 2,
    cd: original.cd * 1.15,
    next: [slug(LINES[line].forms[stage + 1])],
  };
  SPECIES[from].next.push(id);
}
export const babies = LINES.map((l) => slug(l.forms[0]));
export const DEFAULT_UNLOCKS = Object.values(SPECIES)
  .filter((s) => s.line < 3 && s.stage <= 3 && s.type !== 'Vírus')
  .map((s) => s.id);
DEFAULT_UNLOCKS.push('darktyrannomon'); // one available branch for testing, Ogremon starts locked

// An edge controls its own gates and affinity. No positional interpretation at runtime.
const offense = { attack: 3, def: -1, cd: 1, talent: 2 };
const defense = { attack: -1, def: 3, cd: 1, talent: 2, range: 2, hp: 2 };
const branches = {
  agumon: {
    greymon: { required: 2, criteria: ['attack', 'kills', 'vigor', 'extra', 'talent'], weights: offense },
    darktyrannomon: { required: 2, criteria: ['defense', 'kills', 'extra', 'hp', 'range'], weights: defense },
  },
  gabumon: {
    garurumon: { required: 2, criteria: ['attack', 'kills', 'extra', 'tempo', 'talent'], weights: offense },
    ogremon: { required: 2, criteria: ['defense', 'vigor', 'extra', 'range', 'hp'], weights: defense },
  },
};
export const PATHS = {};
for (const s of Object.values(SPECIES)) {
  PATHS[s.id] = {};
  for (const id of s.next) {
    const stage = SPECIES[id].stage;
    PATHS[s.id][id] = {
      threshold: [0, 2, 4, 7, 11, 16][stage],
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
export function evolutionConditions(a, id) {
  const edge = PATHS[a.species]?.[id];
  if (!edge) return { threshold: Infinity, required: 1, criteria: [], kp: 0 };
  const { threshold, required } = edge,
    u = a.formUp,
    b = a.bonus,
    kills = Math.max(1, SPECIES[id].stage);
  const tests = {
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
  const criteria = edge.criteria.map((key) => tests[key]);
  return { threshold, required, criteria, kp: criteria.filter((x) => x[1]).length };
}
export function eligible(a, p, id) {
  const c = evolutionConditions(a, id);
  return (
    (p.unlocked.includes(id) || (a.maturity >= c.threshold + 6 && a.formKills >= 12)) &&
    a.maturity >= c.threshold &&
    c.kp >= c.required
  );
}
export function chooseEvolution(a, p, rand) {
  let candidates = SPECIES[a.species].next
    .filter((id) => eligible(a, p, id))
    .map((id) => ({ id, aff: a.affinity[id] || 0, kp: evolutionConditions(a, id).kp }));
  candidates.sort((a, b) => b.aff - a.aff || b.kp - a.kp);
  if (!candidates.length) return null;
  candidates = candidates.filter((c) => c.aff === candidates[0].aff && c.kp === candidates[0].kp);
  return candidates[Math.floor(rand() * candidates.length)].id;
}

// Increase the cost of later levels, keeping the first waves and gates approachable.
export const xpNeeded = (m) => 30 + Math.floor(14 * m ** 1.25 + 5 * Math.max(0, m - 5) ** 2);
export const matchup = (a, b) =>
  a === b ? 1 : (TYPES.indexOf(a) + 1) % 3 === TYPES.indexOf(b) ? 1.12 : 0.88;
export const CARDS = [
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
    id: 'cd',
    name: 'Ritmo',
    desc: '−12% recarga nesta forma',
    inherit: '−3% recarga',
    add: { cd: 1 },
    aff: [1, 1],
  },
  {
    id: 'range',
    name: 'Mira',
    desc: '+20 alcance nesta forma',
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
    desc: '+15 HP máximo e atual',
    inherit: '+10 HP máximo',
    add: { hp: 10 },
    aff: [0, 2],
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
  {
    id: 'global',
    name: 'Determinação',
    desc: '+2 ataque nesta e futuras formas',
    inherit: 'Mantém +2 ataque',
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
    desc: '+5 ataque permanente na run (nível da espécie 2+)',
    inherit: 'Mantém +5 ataque',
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
  const attack = s.attack + 2 * (a.maturity - 1) + b.attack + u.attack * 5 + (e.attack || 0) + a.perm.attack;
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
    def: s.def + Math.floor((a.maturity - 1) / 2) + b.def + u.def * 2 + (e.def || 0) + a.perm.def,
    cd: Math.max(0.35, s.cd * 0.88 ** u.cd * 0.97 ** b.cd),
    range: Math.min(500, s.range + u.range * 20 + b.range),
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
      return ['Lentidão', Math.round(100 * n) + '%', 'por 1,5 s'];
    case 'multi':
      return ['Disparos', n, 'em alvos diferentes'];
    case 'chain':
      return ['Alvos', n, 'em corrente'];
    case 'pierce':
      return ['Perfuração', n, 'atrás do alvo'];
    case 'push':
      return ['Repulsão', +n.toFixed(1), 'com dano em área'];
    case 'area':
      return ['Raio', +n.toFixed(1), 'com 60% de dano secundário'];
    case 'poison':
      return ['Veneno', s.potency, 'por pulso, a cada 0,5 s por 2 s, antes de defesa e tipo'];
    case 'heal':
      return ['Cura', s.potency, 'HP ao aliado com menor % de vida'];
  }
}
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
      return 'ATQ ' + s.attack + ' → ' + (s.attack + (c.id === 'global' ? 2 : 5));
    case 'def':
      return 'DEF ' + s.def + ' → ' + after.def;
    case 'cd':
      return 'Recarga ' + s.cd.toFixed(2) + ' → ' + after.cd.toFixed(2) + ' s';
    case 'range':
      return 'Alcance ' + s.range + ' → ' + after.range;
    case 'hp':
      return 'HP máximo ' + a.maxHp + ' → ' + (a.maxHp + 15);
    case 'heal':
      return 'HP ' + a.hp + ' → ' + Math.min(a.maxHp, a.hp + Math.ceil(a.maxHp * 0.25));
    default:
      return c.desc;
  }
}
export function cardUseful(a, c, run) {
  if (c.id === 'navigation') return !run.routeChoice && BIOMES[run.biome].next.length > 1;
  if (c.id === 'heal') return a.hp < a.maxHp;
  if (c.id === 'range') return stat(a).range <= 480;
  if (c.id === 'cd') return stat(a).cd * 0.88 >= 0.35;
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
  forest: { kind: 'dash', desc: 'Arranca em direção à equipe na metade do campo.' },
  ice: { kind: 'drain', desc: 'Recupera parte do dano causado pelos golpes à distância.' },
  ruins: { kind: 'armor', desc: 'Ganha uma couraça temporária ao perder metade do HP.' },
  core: { kind: 'double', desc: 'Intercala ataques simples e duplos.' },
};
export function bossDescription(id) {
  const biome = BIOMES[id];
  return ENEMIES[biome.boss].name + ' · ' + BOSSES[id].desc;
}
