import { HZ, SIZE, keyed, member } from './domain.js';
import { countsForCycle } from './pacing.js';
import {trainingCost,ranked,brief} from './rules.js';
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

// A raiz concede graus do mesmo comportamento. As especializações são
// alternativas reversíveis. A outra raiz permanece disponível.
function makeTree(f) {
  const {root,leaf,advanced}=trainingCost[f.stage];
  const key=i=>f.id+'-n'+i;
  return Object.freeze(f.talentos.map(([name,rule],i)=>{
    const cap=i%2===1;
    const prices=Object.freeze(cap?[leaf]:[root,root,root,...advanced]);
    return Object.freeze({id:key(i),name,rule,description:brief(rule),prices,
      cost:prices[0],max:prices.length,requires:cap?key(i-1):null,excludes:cap?key(i===1?3:1):null});
  }));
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
  return cost!==null && left>=cost && (!node.excludes||!ranks[node.excludes]) && (!node.requires || !!ranks[node.requires]);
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
        (node.excludes && p.talents[node.excludes]) || (node.requires && !p.talents[node.requires])) return false;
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

export function baseStats(profile,p) {
  const f=FORMS[p.form],levels=p.level-1;
  const special=f.specials[p.equipped];
  if(!special)throw Error('Especial incompatível com a forma');
  const v={...f,special:{...special},mods:[],shots:1,radius:0,chargeRate:1,
    hp:f.hp+(3+f.stage)*levels,attack:f.attack+Math.round((1+f.stage/10)*levels)};
  for(const t of talents(p.form)){
    const n=p.talents[t.id];
    if(n)v.mods.push({from:t.id,label:t.name,rule:ranked(t.rule,n)});
  }
  return v;
}

// Uma prova específica oferece a mesma marca do talento. Nunca é obrigatória,
// nunca vale em dobro e só conta uma vez por onda vencida na forma atual.
export const PRACTICE={
  botamon:'grupo',koromon:'perto',agumon:'cheio',greymon:'grupo',metalgreymon:'lider',
  punimon:'rapido',tsunomon:'perto',gabumon:'alterado',garurumon:'lento',weregarurumon:'ferido',
  nyokimon:'rapido',yokomon:'grupo',biyomon:'longe',birdramon:'grupo',garudamon:'ferido',
  pabumon:'perto',motimon:'grupo',tentomon:'alterado',kabuterimon:'grupo',megakabuterimon:'lider',
  yuramon:'perto',tanemon:'lento',palmon:'aflito',togemon:'perto',lillymon:'aflito',
  pichimon:'rapido',bukamon:'perto',gomamon:'grupo',ikkakumon:'longe',zudomon:'ameaca',
  poyomon:'longe',tokomon:'perto',patamon:'longe',angemon:'ferido',magnaangemon:'final',
  yukimibotamon:'perto',nyaromon:'grupo',salamon:'rapido',gatomon:'ameaca',angewomon:'marcado'
};
export const PRACTICE_GOAL=[4,12,24,38,60];
export function taskOf(f){
  const goal=PRACTICE_GOAL[f.stage];
  if(!goal)return null;
  const tag=PRACTICE[f.id];
  const focus={
    grupo:'um alvo com vizinho a até 95',perto:'um alvo a até 130 da barreira',longe:'um alvo a 180 ou mais da barreira',
    lider:'um chefe ou minichefe',ferido:'um alvo com até 50% de HP',cheio:'um alvo com 70% de HP ou mais',
    final:'um alvo com até 30% de HP',rapido:'um alvo de velocidade 50 ou mais',
    alterado:'um alvo sob efeito negativo',lento:'um alvo lento ou travado',aflito:'um alvo com corrosão',
    ameaca:'um alvo em posição de ataque',marcado:'um alvo marcado',
  };
  return {tag,goal,description:'Acertar '+focus[tag]+' com o básico'};
}

// Vínculo com a forma atual: apenas um passo do grafo é consultável. Cada
// caminho tem alternativas, inclusive para quem guarda o especial no manual.
// Uma onda vencida vale no máximo uma marca por critério, ainda que
// contenha muitos inimigos. Totais históricos seguem separados por ID.
export function recordWave(s,opening,practice={}) {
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
    if(practice[p.id])p.practice++;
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
// A consulta do álbum usa a mesma regra da base, sem inventar um parceiro,
// histórico ou progresso quando a forma não está na equipe.
function requirements(formId,to,p,profile) {
  const f = FORMS[to], g = GATES[f.stage];
  const {level,required} = g;
  const source=FORMS[formId],talent=talents(formId)[source.kp],task=taskOf(source);
  const c = p?.merit;
  const milestone = (name,goal,value) => p
    ? {text:name+' '+Math.floor(value)+' / '+goal, met:value>=goal}
    : name+' '+goal;
  const learn = 'Aprender '+talent.name+' ou '+task.description.replace(/^A/,'a')+' em '+task.goal+' ondas'+(p?' ('+Math.min(p.practice,task.goal)+'/'+task.goal+')':'');
  const criteria = [
    milestone('Ondas vencidas',g.waves,c?.waves),
    milestone('Ondas com ≥10% do dano + cura',g.impact,c?.impact),
    p ? {text:learn,met:!!p.talents[talent.id]||p.practice>=task.goal} : learn,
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
  p.equipped=0;p.practice=0;
  p.talents = {};
  p.history.push(to);
  if (!s.profile.discovered.includes(to)) s.profile.discovered.push(to);
  return true;
}
