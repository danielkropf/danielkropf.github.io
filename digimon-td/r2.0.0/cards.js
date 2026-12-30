import { FIELD, HZ, SIZE, heal, member, random } from './domain.js';
import { FORMS } from './catalog.js';
import { applyGlobal } from './global.js';
import { baseStats } from './progress.js';

// Hipóteses da bancada. A cadência pertence à campanha. As cartas guardam
// só o ID, o destinatário e a onda, nunca uma segunda cópia dos atributos.
const deck = [
  { id:'impact', name:'Impacto', attack:0.21 },
  { id:'tempo', name:'Agilidade', cd:-0.14 },
  { id:'lens', name:'Lente', range:40 },
  { id:'current', name:'Corrente', energy:0.35 },
  { id:'pulse', name:'Pulso', power:0.50 },
  { id:'ripple', name:'Ondulação', radius:38 },
  { id:'signal', name:'Sintonia', team:true, energy:0.08 },
  { id:'chorus', name:'Coro', team:true, flatPower:0.25 },
  { id:'repair', name:'Reparo', team:true, heal:0.15 },
  { id:'double', name:'Tiro duplo', large:true, shots:1 },
  { id:'nova', name:'Supernova', large:true, radius:72, cd:0.15 },
  { id:'brawl', name:'Corpo a corpo', large:true, attack:0.70, range:-40 },
  { id:'scope', name:'Precisão', large:true, range:72, attack:0.24 },
  { id:'rush', name:'Rajada', large:true, cd:-0.25, energy:-0.17 },
  { id:'surge', name:'Sobrecarga', large:true, power:1.2 },
  { id:'dynamo', name:'Dínamo', large:true, energy:0.60 },
  { id:'force', name:'Força bruta', large:true, attack:0.40 },
  { id:'relay', name:'Rede elétrica', large:true, team:true, energy:0.23 },
  { id:'resonance', name:'Ressonância', large:true, team:true, flatPower:0.75 },
  { id:'restore', name:'Restauração', large:true, team:true, heal:0.35 },
];
const catalog = new Map(deck.map(d => [d.id,d]));
export function cardTier(id) {
  const d = catalog.get(id);
  return d ? (d.large ? 'major' : 'minor') : null;
}
const indexOK = n => Number.isInteger(n) && n >= 0 && n < 3;
const ticks = seconds => Math.round(seconds * HZ);
const number = value => String(Math.round(value * 100) / 100).replace('.',',');
const rawStats = (s,p) => applyGlobal(s.profile,baseStats(s.profile,p));
const healing = (r,d) => Math.min(r.maxHp - r.hp, Math.ceil(r.maxHp * d.heal));

// A primeira melhoria conserva o impacto integral. Ganhos sobrepostos na
// mesma estatística diminuem segundo o bônus já ativo, sem cortar uma carta
// anterior. Todas as comparações usam a base atual da forma com talentos.
// Valores de teste para expedições de 138 ondas. Os limites se referem ao
// parceiro já treinado. Aquisições expiram somente no fim da expedição.
const limits = {recharge:0.75, energy:0.61, falloff:8};
const scaled = (value, base, gain) => base * gain / (1 + limits.falloff * (value / base - 1));
function effective(d,groups) {
  if (!d.flatPower || !groups) return d;
  const minimum = d.large ? 0.20 : 0.10;
  return {...d, flatPower:Math.max(minimum, Math.round(100*d.flatPower/(1+groups))/100)};
}
function apply(v, base, d) {
  if (d.attack) v.attack += Math.max(1,Math.round(scaled(v.attack,base.attack,d.attack)));
  if (d.range) v.range += d.range;
  if (d.radius) v.radius += d.radius;
  if (d.shots) v.shots += d.shots;
  if (d.cd) v.cd = Math.round(ticks(v.cd) * (1 + d.cd)) / HZ;
  if (d.energy) v.chargeRate += d.energy;
  if (d.power) v.special.power += Math.max(0.1, scaled(v.special.power,base.special.power,d.power));
  if (d.flatPower) v.special.power += d.flatPower;
}

function beforeWave(s,p,base,limit) {
  const v = { ...base, special:{ ...base.special } };
  let groups = 0;
  for (const {card,pid,wave} of s.run?.cards ?? []) {
    if (wave >= limit) break;
    if (pid !== null && pid !== p.id) continue;
    const d = catalog.get(card);
    apply(v,base,effective(d,groups));
    if (d.flatPower) groups++;
  }
  return v;
}

export function cardStats(s,p,base) {
  return beforeWave(s,p,base,Infinity);
}

function eligible(d,v,base=v) {
  // Sem pagar por um ganho cortado. A mira deve alcançar até os adversários
  // de ataque à distância. Evitar que extremos do endless criem cartas vazias.
  if (d.range && (v.range + d.range < 150 || v.range + d.range > FIELD.wall)) return false;
  if (d.cd) {
    const before = ticks(v.cd), after = Math.round(before * (1 + d.cd));
    if (after === before || after < Math.max(ticks(0.30),Math.round(ticks(base.cd)*limits.recharge)) || after > ticks(3.5)) return false;
  }
  if (d.radius && v.radius + d.radius > 150) return false;
  if (d.shots && v.shots > base.shots) return false;
  if (d.energy && (v.chargeRate + d.energy > Math.min(3.2,base.chargeRate+limits.energy) || v.chargeRate + d.energy < 0.65)) return false;
  return true;
}

function shuffle(items, rand) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i+1));
    [items[i],items[j]] = [items[j],items[i]];
  }
  return items;
}

// Reconstituir os limites em ordem detecta históricos duplicados ou efeitos
// incompatíveis até quando a partida salva já saiu da tela de escolha.
function readTeam(s) {
  const r = s.run, partners = s.profile?.partners;
  if (!Array.isArray(r.cards) || !Array.isArray(partners) || partners.length !== SIZE ||
      !Number.isSafeInteger(r.wave) || r.wave < 1 || r.cards.length > r.wave || !s.profile.global) return null;
  const team = new Map();
  for (const p of partners) {
    if (!p || typeof p.id !== 'string' || !p.id || team.has(p.id) ||
        !Object.hasOwn(FORMS,p.form) || !p.talents) return null;
    const base = rawStats(s,p);
    team.set(p.id,{pid:p.id,total:0,base,v:{...base,special:{...base.special}}});
  }
  let last = 0, groups = 0;
  for (const entry of r.cards) {
    if (!entry || Object.keys(entry).length !== 3) return null;
    const {card,pid,wave} = entry, d = catalog.get(card);
    if (!d || (d.team ? pid !== null : !team.has(pid)) ||
        !Number.isSafeInteger(wave) || wave <= last || wave > r.wave) return null;
    if (pid) team.get(pid).total++;
    for (const t of d.team ? team.values() : [team.get(pid)]) {
      if (!eligible(d,t.v,t.base)) return null;
      apply(t.v,t.base,effective(d,groups));
    }
    if (d.flatPower) groups++;
    last = wave;
  }
  return [...team.values()];
}

// Um embaralhamento por par de ofertas do mesmo porte. A segunda começa na
// quarta carta. O alvo é sorteado antes do efeito, sem consultar dano ou nível.
export function buildOffer(s, large = false) {
  const r = s?.run;
  if (!r || typeof large !== 'boolean' || !Number.isSafeInteger(r.hp) || !Number.isSafeInteger(r.maxHp) ||
      r.hp <= 0 || r.hp > r.maxHp) return null;
  const team = readTeam(s);
  if (!team || r.cards.at(-1)?.wave === r.wave) return null;
  const label = 'cards/' + r.biome + '/' + r.wave + '/' + Number(large);
  const rand = random(r.seed,label);
  const tier = deck.filter(d => !!d.large === large);
  const history = r.cards.filter(c => !!catalog.get(c.card).large === large);
  const bag = random(r.seed, 'deck/' + Number(large) + '/' + Math.floor(history.length / 2));
  const effects = shuffle(tier.filter(d => !d.team), bag);
  if (history.length % 2) effects.push(...effects.splice(0,3));
  for (const t of team) {
    const recent = r.cards.at(-1)?.pid === t.pid;
    t.score = rand() + t.total * 0.35 + (recent ? 1 : 0);
  }
  team.sort((a,b) => a.score - b.score);

  const choices = [];
  const collective = shuffle(tier.filter(d => d.team && (d.heal ?
    healing(r,d) >= r.maxHp * d.heal / 4 : team.every(t => eligible(d,t.v,t.base)))),rand);
  const rescue = r.hp <= r.maxHp * 0.35 && !catalog.get(r.cards.at(-1)?.card)?.heal;
  const aid = rescue && collective.find(d => d.heal);
  const previous = history.at(-1)?.card;
  const group = aid || collective.find(d => d.id !== previous) || collective[0];
  const personal = aid || rand() < 0.35 ? 2 : 3;
  // Garantir primeiro uma mudança de raio, alcance, cadência ou quantidade
  // de tiros se ela couber no parceiro sorteado. A posição final é aleatória.
  for (const t of team) {
    const pool = effects.filter(d => eligible(d,t.v,t.base) && !choices.some(c => c.card === d.id));
    const d = (!choices.length && pool.find(d => d.id !== previous && (d.radius || d.range > 0 || d.cd || d.shots))) ||
      pool.find(d => d.id !== previous) || pool[0];
    if (d) choices.push({card:d.id,pid:t.pid});
    if (choices.length === personal) break;
  }
  // ATQ e potência têm retornos decrescentes sem chegar a zero. Restam dois
  // efeitos pessoais e um coletivo após saturar alcance, área e energia.
  if (choices.length < 3) choices.push({card:group.id,pid:null});
  shuffle(choices, rand);
  const id = r.id + '-' + r.wave + (large ? '-g-' : '-p-') + r.biome + '-' + r.seed;
  return {id, large, choices, selected:null};
}

export function validCards(s) {
  const r = s?.run;
  if (r === null) return s.phase !== 'offer';
  if (!r) return false;
  const offer = r.offer;
  if (s.phase !== 'offer') return offer === null && !!readTeam(s);
  if (!offer || Object.keys(offer).length !== 4 || typeof offer.large !== 'boolean' ||
      !Array.isArray(offer.choices) || offer.choices.length !== 3 ||
      !(offer.selected === null || indexOK(offer.selected))) return false;
  const expected = buildOffer(s,offer.large);
  if (!expected || expected.id !== offer.id) return false;
  return expected.choices.every(({card,pid},i) => {
    const actual = offer.choices[i];
    return !!actual && Object.keys(actual).length === 2 && actual.card === card && actual.pid === pid;
  });
}

function current(s, id) {
  return s?.phase === 'offer' && s.run?.offer?.id === id && validCards(s);
}
export function selectCard(s,offerId,index) {
  if (!indexOK(index) || !current(s,offerId)) return false;
  s.run.offer.selected = index;
  return true;
}
export function claimCard(s,offerId) {
  if (!current(s,offerId)) return false;
  const r = s.run, offer = r.offer;
  if (!indexOK(offer.selected)) return false;
  const {card,pid} = offer.choices[offer.selected], d = catalog.get(card);
  if (d.heal && !heal(r,healing(r,d))) return false;
  r.cards.push({card,pid,wave:r.wave});
  r.offer = null;
  return true;
}

// A mesma transformação alimenta o combate, o leque e a galeria. Custos
// ficam em campo separado para não depender da cor, inclusive com zoom.
function describe(d, v, base) {
  const gain = [], loss = [];
  if (d.team) {
    if (d.flatPower) gain.push('Especial +' + number(d.flatPower) + '× ATQ');
    if (d.energy) gain.push('Energia +' + number(d.energy * 100) + '% da base');
  } else {
    const next = { ...v, special:{ ...v.special } };
    apply(next,base,d);
    const change = (label,a,b,unit = '') => label + ' ' + number(a) + ' → ' + number(b) + unit;
    if (d.attack) gain.push(change('ATQ',v.attack,next.attack));
    if (d.range) (d.range > 0 ? gain : loss).push(change('Alcance',v.range,next.range));
    if (d.cd) (d.cd < 0 ? gain : loss).push(change('Recarga',ticks(v.cd)/HZ,next.cd,' s'));
    if (d.power) {
      const special = x => Math.round(x.attack * x.special.power);
      const heal = v.special.kind === 'heal';
      gain.push(change(heal?'Cura especial':'Especial',special(v),special(next),heal?' HP':''));
    }
    if (d.energy) (d.energy > 0 ? gain : loss).push(change('Ganho de energia',v.chargeRate,next.chargeRate,'×'));
    if (d.radius) {
      const radius = v.radius + (['area','push'].includes(v.kind) ? v.effect : 0);
      gain.push(radius ? change('Raio',radius,radius+d.radius) : '60% do ATQ em raio ' + d.radius);
    }
    if (d.shots) gain.push('+1 tiro com 50% do ATQ');
  }
  return {name:d.name, benefit:gain.join(' · '), cost:loss.join(' · '), detail:'Nesta expedição'};
}

export function describeCard(s,choice) {
  const d = catalog.get(choice?.card);
  const p = d && member(s,choice.pid);
  if (!d || (d.team ? choice.pid !== null : !p)) return null;
  if (d.heal) return {
    name:d.name, benefit:choice.wave ? 'Cura já aplicada' : 'Recupera ' + healing(s.run,d) + ' HP',
    cost:'', detail:'Cura imediata'
  };
  const base = p && rawStats(s,p);
  // A pausa consulta uma carta já aplicada. Mostrar a contribuição dela no
  // nível atual, sem simular o ganho de uma segunda cópia.
  const limit = choice.wave ?? Infinity;
  const groups = d.flatPower ? (s.run?.cards ?? []).filter(c => c.wave < limit && catalog.get(c.card)?.flatPower).length : 0;
  return describe(effective(d,groups),p && beforeWave(s,p,base,limit),base);
}

// A coleção mostra atributos da forma sem investimentos e sem efeitos em
// curso. Só o álbum, que conhece os desbloqueios, escolhe a forma consultada.
export function cardGallery(formId) {
  if (!Object.hasOwn(FORMS,formId)) return [];
  const base = {...FORMS[formId], shots:1, radius:0, chargeRate:1};
  return deck.filter(d => !d.team && eligible(d,base)).map(d => ({
    card:d.id, large:!!d.large, ...describe(d,base,base),
  }));
}
