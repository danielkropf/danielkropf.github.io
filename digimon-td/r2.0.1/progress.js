import { HZ, SIZE, keyed, member } from './domain.js';
import { countsForCycle } from './pacing.js';
import { FORMS } from './catalog.js';

// Hipóteses da bancada. A XP é residual no nível atual. Pontos são o total
// vitalício de cada parceiro, inclusive os já distribuídos na forma ativa.
export const MAX_LEVEL = 100;
const XP = { start:64, linear:17, soften:32, discount:0.48, taper:48, performanceDivisor:5 };
const RESULT = { seconds:600, waves:25, victory:1, maxTime:1, maxWaves:2, perRank:20, contributionAt:12 };
const natural = n => Number.isSafeInteger(n) && n >= 0;

export function needXP(level, rebirths=0) {
  const i = level - 1;
  const base = XP.start + XP.linear*i/(1+i/XP.soften);
  // O primeiro ciclo concede metade do desconto possível. O desconto cai
  // suavemente nos níveis altos, independentemente do estágio da forma.
  const reduction = XP.discount * (rebirths/(rebirths+1)) / (1+i/XP.taper);
  return Math.round(base * (1-reduction));
}

// A cada cinco unidades de XP, uma remunera a contribuição efetiva calculada
// no combate (inclusive suporte). Usar o acumulado evita perder frações ao
// abater muitos alvos pequenos. O resto compartilhado gira entre os cinco.
function splitXP(pool, before, weights) {
  if (weights.every(w => w === weights[0])) {
    return weights.map((_,i) => Math.floor(pool/SIZE) +
      Number((i+SIZE-before%SIZE)%SIZE < pool%SIZE));
  }
  const prior = Math.floor(before / XP.performanceDivisor);
  const bonus = Math.floor((before+pool) / XP.performanceDivisor) - prior;
  const common = pool - bonus;
  const from = (before-prior) % SIZE;
  const total = weights.reduce((a,b) => a+b, 0);
  const grant = weights.map((_,i) => Math.floor(common/SIZE) +
    Number((i-from+SIZE)%SIZE < common%SIZE));
  // Método das maiores sobras. Empates também alternam para não favorecer o
  // primeiro posto. Em ausência de contribuição, a parcela volta à equipe.
  const order = weights.map((w,i) => {
    const exact = bonus * (w/total);
    grant[i] += Math.floor(exact);
    return {i, remainder:exact%1, tie:(i+SIZE-prior%SIZE)%SIZE};
  });
  const missing = pool - grant.reduce((a,b) => a+b, 0);
  order.sort((a,b) => b.remainder-a.remainder || a.tie-b.tie);
  for (let i=0; i<missing; i++) grant[order[i].i]++;
  return grant;
}

export function awardXP(s, pool, weights) {
  const {run:r, profile:{partners,rebirths}} = s;
  if (s.phase !== 'battle' || !r || r.resultPoints || !natural(pool) ||
      !weights || typeof weights !== 'object' || Array.isArray(weights)) return false;
  const scores = partners.map(p => weights[p.id] ?? 0);
  const before = partners.reduce((n,p) => n+r.stats[p.id].xp,0);
  if (!natural(before+pool) || scores.some(v => !Number.isFinite(v) || v<0) ||
      !Number.isFinite(scores.reduce((n,v) => n+v,0))) return false;
  const grant = splitXP(pool, before, scores);
  if (partners.some((p,i) => !natural(p.xp+grant[i]) || !natural(p.points+MAX_LEVEL-p.level))) return false;
  partners.forEach((p,i) => {
    r.stats[p.id].xp += grant[i];
    p.xp += grant[i];
    while (p.level < MAX_LEVEL) {
      const cost = needXP(p.level,rebirths);
      if (p.xp < cost) break;
      p.xp -= cost;
      p.level++;
      p.points++;
    }
    if (p.level === MAX_LEVEL) p.xp = 0;
  });
  return true;
}

// A simulação e a verificação do recibo de resultado usam o mesmo cálculo.
export function resultPoints(r,won,team,stats) {
  if(!countsForCycle(r.cleared))return keyed(team,()=>0);
  const time = Math.min(RESULT.maxTime, Math.floor(r.ticks/(HZ*RESULT.seconds)));
  const progress = Math.min(RESULT.maxWaves, Math.floor(r.cleared/RESULT.waves));
  // Começar longe e cair de imediato não deve render o prêmio de uma região vencida.
  const difficulty = Math.min(Math.floor(r.cleared/RESULT.perRank),Math.max(0,r.highest-1));
  const base = 1 + time + progress + difficulty + (won ? RESULT.victory : 0);
  // Dano e cura efetivos contam. O bônus individual é pequeno, não depende
  // do último golpe e não exclui ninguém do prêmio de participação.
  const score = keyed(team, p => stats[p.id].damage + stats[p.id].healing);
  const total = Object.values(score).reduce((a,b) => a+b,0);
  return keyed(team, p => base + Number(r.cleared >= RESULT.contributionAt && total > 0 && score[p.id]*SIZE >= total));
}

export function maxResultPoints(rank) {
  return 1 + RESULT.maxTime + RESULT.maxWaves + Math.max(0,rank-1) + RESULT.victory + 1;
}

export function awardResult(s, won, ended=false) {
  const r = s.run;
  const between=ended && s.phase==='offer' && r?.offer && r.cleared===r.wave && won===false;
  if ((s.phase !== 'battle' && !between) || !r || r.resultPoints || typeof won !== 'boolean') return false;
  const team = s.profile.partners;
  const points = resultPoints(r,won,team,r.stats);
  if (team.some(p => !natural(p.points+points[p.id]))) return false;
  for (const p of team) p.points += points[p.id];
  r.resultPoints = points;
  return {...points};
}

// Cada árvore tem dois ramos. O primeiro melhora o ataque característico da
// forma. O segundo oferece outra função, mesmo entre formas da mesma linha.
// Uma graduação no nó anterior basta para abrir o seguinte.
const TRAITS = {
  force: ['Garras', '+8% de ATQ', (v,n) => v.attack *= 1+0.08*n],
  rhythm:['Ritmo', '−6% de recarga básica', (v,n) => v.cd *= 1-0.06*n],
  range: ['Mira', '+16 de alcance', (v,n) => v.range += 16*n],
  heart: ['Vigor', '+9% de HP', (v,n) => v.hp *= 1+0.09*n],
  spark: ['Fôlego', '+10% de energia gerada', (v,n) => v.chargeRate *= 1+0.1*n],
  power: ['Potência', '+10% de poder especial', (v,n) => v.special.power *= 1+0.1*n],
  area:  ['Labareda', '+25 de raio de explosão', v => v.radius += 25],
  slow:  ['Geada', '+10 pontos percentuais de lentidão', v => v.effect += 0.1],
  multi: ['Dispersão', '+1 alvo com 50% do ATQ', v => v.effect++],
  chain: ['Condução', '+1 alvo na corrente', v => v.effect++],
  poison:['Seiva', '+30% do ATQ como veneno', v => v.effect += 0.3],
  push:  ['Ressaca', '+10 de repulsão', v => v.effect += 10],
  pierce:['Travessia', 'Perfura +1 inimigo', v => v.effect++],
  heal:  ['Alento', '+35% de cura especial', v => v.special.power *= 1.35],
  volley:['Disparo duplo', '+1 tiro com 50% do ATQ e +12% de recarga', v => {v.shots++; v.cd *= 1.12;}],
  blast: ['Onda de choque', '+36 de raio no ataque básico', v => v.radius += 36],
  guard: ['Fortaleza', '+24% de HP', v => v.hp *= 1.24],
  surge: ['Descarga', '+30% de poder especial', v => v.special.power *= 1.3],
  fuel:  ['Corrente viva', '+30% de energia gerada', v => v.chargeRate *= 1.3],
  scout: ['Vigia', '+54 de alcance', v => v.range += 54],
};

// Do Bebê I ao Mega. Trocamos as combinações ao mudar de espécie, mantendo o
// tipo do golpe básico e o custo em energia do especial definidos no catálogo.
const ROOTS = [
  ['force','heart'], ['rhythm','spark'], ['range','power'],
  ['rhythm','heart'], ['range','spark'], ['force','power'],
];
const BRANCHES = {
  area:   ['fuel', 'guard', 'volley', 'scout', 'surge', 'volley'],
  slow:   ['scout','blast', 'fuel', 'surge', 'guard', 'blast'],
  multi:  ['surge','scout', 'blast', 'fuel', 'guard', 'volley'],
  chain:  ['scout','surge', 'guard', 'volley', 'blast', 'fuel'],
  poison: ['volley','guard','blast', 'fuel', 'surge', 'scout'],
  push:   ['blast','scout', 'fuel', 'volley', 'guard', 'blast'],
  pierce: ['surge','guard', 'blast', 'scout', 'volley', 'fuel'],
  heal:   ['fuel', 'guard', 'volley', 'scout', 'blast', 'fuel'],
};
const ALTERNATES = {darktyrannomon:'surge', ogremon:'volley'};
// Os três primeiros graus mantêm custo e efeito. Os avançados disputam
// o mesmo orçamento dos dois ramos. Evoluir continua devolvendo tudo.
const COSTS = [
  {root:1, leaf:2, advanced:[3]},
  {root:1, leaf:3, advanced:[5]},
  {root:2, leaf:5, advanced:[8,16]},
  {root:4, leaf:10,advanced:[18,38]},
  {root:7, leaf:18,advanced:[36,85]},
  {root:12,leaf:30,advanced:[65,145]},
];

function makeTree(f) {
  const alt = ALTERNATES[f.id];
  const [a,b] = alt ? ['force','spark'] : ROOTS[f.stage];
  const {root,leaf,advanced} = COSTS[f.stage];
  const node = (key, parent=null) => {
    const [name,description] = TRAITS[key];
    const prices = Object.freeze(parent ? [leaf] : [root,root,root,...advanced]);
    return Object.freeze({id:f.id+'-'+key,name,description,prices,
      cost:prices[0],max:prices.length,requires:parent?.id ?? null});
  };
  const basic = node(a), support = node(b);
  return Object.freeze([basic, node(f.kind,basic), support, node(alt || BRANCHES[f.kind][f.stage],support)]);
}
const TREES = new Map(Object.values(FORMS).map(f => [f.id,makeTree(f)]));
export const talents = formId => TREES.get(formId) ?? [];
// Nós coletivos têm custo unitário. A mesma consulta alimenta o botão,
// seu motivo de bloqueio, o aviso de investimento e o débito individual.
export function nextCost(node,rank=0) {
  if (!natural(rank) || rank>=node.max) return null;
  return node.prices ? node.prices[rank] : 1;
}
export function canInvest(node,ranks,left) {
  const cost = nextCost(node,ranks[node.id]);
  return cost!==null && left>=cost && (!node.requires || !!ranks[node.requires]);
}
export function spent(p) {
  let total = 0;
  for (const t of talents(p.form)) {
    const rank = p.talents[t.id] ?? 0;
    if (!natural(rank) || rank>t.max) return Infinity;
    for (let i=0; i<rank; i++) total += nextCost(t,i);
  }
  return total;
}

export function validBuild(p) {
  if (!p || !TREES.has(p.form) || !natural(p.points) || !p.talents ||
      typeof p.talents !== 'object' || Object.getPrototypeOf(p.talents)!==Object.prototype) return false;
  const tree = talents(p.form);
  for (const [id,rank] of Object.entries(p.talents)) {
    const node = tree.find(t => t.id===id);
    if (!node || !Number.isInteger(rank) || rank<1 || rank>node.max ||
        (node.requires && !p.talents[node.requires])) return false;
  }
  return spent(p) <= p.points;
}

export function invest(s, id, nodeId) {
  const p = member(s,id);
  if (s.phase!=='base' || !validBuild(p)) return false;
  const t = talents(p.form).find(t => t.id===nodeId);
  if (!t || !canInvest(t,p.talents,p.points-spent(p))) return false;
  p.talents[t.id] = (p.talents[t.id]||0)+1;
  return true;
}

export function refund(s, id) {
  const p = member(s,id);
  if (s.phase!=='base' || !validBuild(p) || !spent(p)) return false;
  p.talents = {};
  return true;
}

export function baseStats(profile, p) {
  const f = FORMS[p.form], levels = p.level-1;
  const v = {...f, special:{...f.special}, next:[...f.next], shots:1, radius:0, chargeRate:1,
    hp:f.hp+(3+f.stage)*levels, attack:f.attack+Math.round((1+f.stage/10)*levels)};
  for (const node of talents(p.form)) {
    const n = p.talents[node.id];
    if (n) TRAITS[node.id.slice(f.id.length+1)][2](v,n);
  }
  v.attack = Math.round(v.attack);
  v.hp = Math.round(v.hp);
  return v;
}

// Vínculo com a forma atual: apenas um passo do grafo é consultável. Cada
// caminho tem alternativas, inclusive para quem guarda o especial no manual.
// Uma onda vencida vale no máximo uma marca por critério, ainda que
// contenha muitos inimigos. Totais históricos seguem separados por ID.
export function recordWave(s,opening) {
  const team=s.profile.partners;
  const rows=team.map(p=>{
    const prev=opening[p.id],now=s.run.stats[p.id];
    return {impact:now.damage-prev.damage+now.healing-prev.healing,kills:now.kills-prev.kills,specials:now.specials-prev.specials};
  });
  const teamImpact=rows.reduce((sum,x)=>sum+x.impact,0);
  team.forEach((p,i)=>{
    const m=p.merit,v=rows[i];
    p.career.waves++;
    m.waves++;
    if(v.impact>0&&v.impact*10>=teamImpact)m.impact++;
    if(v.kills>0)m.kills++;
    if(v.specials>0)m.specials++;
  });
}
const GATES = [
  null,
  {level:2,required:1,waves:8,impact:6},
  {level:3,required:3,waves:46,impact:22,specials:21},
  {level:8,required:3,waves:118,impact:104,specials:98,bosses:2},
  {level:22,required:3,waves:307,impact:270,specials:252,bosses:3},
  {level:38,required:3,waves:645,impact:558,specials:536,bosses:4},
];
const SIDE_GATES = {
  darktyrannomon:{level:8,required:3,waves:132,kills:114,specials:106,bosses:2},
  ogremon:{level:8,required:3,waves:130,kills:118,specials:102,bosses:2},
};
// A consulta do álbum usa a mesma regra da base, sem inventar um parceiro,
// histórico ou progresso quando a forma não está na equipe.
function requirements(formId,to,p,profile) {
  const f = FORMS[to], side = SIDE_GATES[to], g = side || GATES[f.stage];
  const {level,required} = g;
  const talent = talents(formId)[side ? 3 : f.stage<3 ? 0 : 1];
  const c = p?.merit;
  const milestone = (name,goal,value) => p
    ? {text:name+' '+Math.floor(value)+' / '+goal, met:value>=goal}
    : name+' '+goal;
  const learn = 'Aprender '+talent.name;
  const criteria = [
    milestone('Ondas vencidas',g.waves,c?.waves),
    side ? milestone('Ondas com abate',g.kills,c?.kills)
      : milestone('Ondas com ≥10% do dano + cura',g.impact,c?.impact),
    p ? {text:learn,met:!!p.talents[talent.id]} : learn,
  ];
  if (g.specials) criteria.push(milestone('Ondas com especial',g.specials,c?.specials));
  if (g.bosses) criteria.push(milestone('Chefes distintos',g.bosses,profile?.bosses.length));
  return {level,required,criteria};
}

export function pathRequirements(formId,to) {
  if (!TREES.has(formId) || !FORMS[formId].next.includes(to)) return null;
  return requirements(formId,to);
}

export function paths(s, id) {
  const p = member(s,id);
  if (!p || !TREES.has(p.form)) return [];
  return FORMS[p.form].next.map(to => {
    const {level,required,criteria} = requirements(p.form,to,p,s.profile);
    const kp = criteria.filter(c => c.met).length;
    const missing = [];
    if (s.phase!=='base') missing.push('Volte à base');
    if (p.level<level) missing.push('Nível '+p.level+' / '+level);
    if (kp<required) missing.push(kp+' / '+required+' KP');
    return {to,level,kp,required,criteria,eligible:!missing.length,reason:missing.join(' · ')};
  });
}

export function evolve(s, id, to) {
  const p = member(s,id);
  if (s.phase!=='base' || !validBuild(p) ||
      !paths(s,id).some(path => path.to===to && path.eligible)) return false;
  p.form = to;
  p.talents = {};
  p.history.push(to);
  if (!s.profile.discovered.includes(to)) s.profile.discovered.push(to);
  return true;
}
