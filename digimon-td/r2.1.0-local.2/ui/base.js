import {brief,ranked,formation,ruleLabel,OP,dispersal} from '../rules.js';
import { FORMS } from '../catalog.js';
import { HZ, STAGES, TARGETS, member } from '../domain.js';
import { stats, capacity, GLOBAL_TREE } from '../stats.js';
import { MAX_LEVEL, canInvest, needXP, nextCost, paths, spent, talents } from '../progress.js';
import {CYCLE,mustRebirth,cycleStatus} from '../pacing.js';
import {globalLeft,rebirthLock} from '../campaign.js';
import { act, bar, btn, esc, fmt, formName, head, icon, single, sky, pattern, triggers, sprite } from './kit.js';

const available = p => p.points-spent(p);
const trainable = (p,left=available(p)) => talents(p.form).some(t=>canInvest(t,p.talents,left));
const points = n => fmt(n)+(n===1 ? ' ponto' : ' pontos');
const position = (s,p) => s.profile.partners.indexOf(p)+1;
const ready = (s,p) => paths(s,p.id).some(path => path.eligible);
function experience(s,p) {
  const full = p.level===MAX_LEVEL;
  const limit = needXP(p.level,s.profile.rebirths);
  return {
    gauge:bar(full ? limit : p.xp,limit),
    text:full ? 'Nível máximo' : fmt(p.xp)+' / '+fmt(limit)+' XP',
  };
}
function slot(s,p) {
  const xp = experience(s,p), canEvolve = ready(s,p), left = available(p);
  const label = ['Parceiro '+position(s,p),FORMS[p.form].name,'Nível '+p.level,xp.text,
    canEvolve && 'Evolução disponível',
    left && points(left)+' de talento '+(left===1?'livre':'livres')].filter(Boolean);
  return `<button type="button" class="b-slot" ${act('partner',p.id,'summary')} aria-label="${esc(label.join('. '))}">
    <span class="b-figure">${sprite(p.form)}${canEvolve ? `<span class="b-up">${icon('up')}</span>` : ''}</span>
    <span class="b-bio">
      <strong class="b-name">${formName(p.form)}</strong>
      <span class="b-level">Nv. ${fmt(p.level)}</span>
      ${xp.gauge}<span class="b-xp">${xp.text}</span>
      ${trainable(p,left) ? `<span class="b-left">${icon('spark')}${fmt(left)}</span>` : ''}
    </span>
  </button>`;
}

export function base({s}) {
  const profile = s.profile, team = profile.partners;
  const lock = rebirthLock(profile), spare = globalLeft(profile);
  const forced=mustRebirth(profile);
  const embark=forced
    ?btn('rebirth-open','Renascer',{glyph:'redo',cls:'primary b-go',attrs:'aria-describedby="b-rebirth-info"'})
    :btn('start','Iniciar expedição',{glyph:'play',cls:'primary b-go'});
  const anyEvo = team.some(p => ready(s,p));
  const anyPoints = team.some(p => trainable(p));
  const globalReady = GLOBAL_TREE.some(t=>canInvest(t,profile.global,spare));
  const hints = [
    anyEvo && `<span>${icon('up')}Pode evoluir</span>`,
    anyPoints && `<span>${icon('spark')}Pontos de talento</span>`,
  ].filter(Boolean);
  const long = team.some(p => FORMS[p.form].name.length>9);
  return `<main class="v-page b-home">
    <div class="b-land land">${sky}
      ${head('Base','menu',single('save','Salvamento','save')+single('options','Opções','options'))}
    </div>
    <div class="b-roster${long?' b-long':''}" role="group" aria-label="Parceiros">
      ${team.map(p => slot(s,p)).join('')}
    </div>
    <div class="b-command">
      <div class="b-clue mini">${hints.length ? hints.join('') : 'Escolha um parceiro para ver talentos e evoluções.'}</div>
      <div class="b-life">${icon('heart')}<span>HP da equipe</span><strong>${fmt(capacity(s))}</strong></div>
      ${embark}
      ${profile.campaign&&!forced?btn('endless','Modo infinito',{glyph:'mountain',cls:'quiet'}):''}
      <div class="b-twins">
        ${btn('album','Coleção',{glyph:'book'})}
        ${btn('global','Talentos globais'+(globalReady ? ` <span class="gold">+${fmt(spare)}</span>` : ''),{glyph:'team'})}
      </div>
      <div class="b-rebirth${forced?' b-due':''}">
        ${forced?'':btn('rebirth-open','Renascer',{glyph:lock?'lock':'redo',disabled:!!lock,cls:'quiet',attrs:'aria-describedby="b-rebirth-info"'})}
        <div id="b-rebirth-info" class="mini">
          <strong>Ciclo ${profile.rebirths+1} · ${profile.cycle}/${CYCLE.mandatory} válidas</strong>
          <span>${esc(cycleStatus(profile))}</span>
          ${!profile.cycle?'<span>Vença '+CYCLE.minWaves+' ondas para contar.</span>':''}
        </div>
      </div>
    </div>
  </main>`;
}

function miniTeam(s,p,tab) {
  return `<nav class="b-switch" aria-label="Trocar de parceiro">
    ${s.profile.partners.map((m,i) => `<button type="button" ${act('partner',m.id,tab)}
      aria-pressed="${m===p}" aria-label="${esc('Parceiro '+(i+1)+', '+FORMS[m.form].name)}">
      ${sprite(m.form)}<span>${i+1}</span></button>`).join('')}
  </nav>`;
}
function portrait(s,p,f) {
  const xp = experience(s,p);
  const values = [['HP',fmt(f.hp)],['ATQ',fmt(f.attack)],['Recarga',fmt(Math.round(f.cd*HZ)/HZ)+' s'],['Alcance',fmt(f.range)]];
  return `<section class="b-character" aria-label="Atributos do parceiro">
    <div class="b-picture">
      ${sprite(p.form)}
      <div class="b-identity">
        <h2>${esc(STAGES[f.stage])}</h2>
        <span class="mini">${esc(f.type)} · ${esc(f.element)}</span>
        <div class="b-xpline"><b>Nível ${fmt(p.level)}</b><span>${xp.text}</span></div>
        ${xp.gauge}
      </div>
    </div>
    <dl class="b-numbers">${values.map(([name,value]) =>
      `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
  </section>`;
}

function summary(p,f) {
  const mode=p.auto?'Automático':'Manual',b=f.basico;
  const strike=(m,i)=>{
    const amount=Math.round(f.attack*m.power);
    const power=m.kind==='heal'?'Até '+fmt(amount)+' HP':(m.forma==='rajada'||m.forma==='estrelas'?fmt(amount)+' total':fmt(amount)+' no alvo');
    const active=i===p.equipped;
    const headline=[m.name,active?'Equipado':'Equipar',fmt(m.cost)+' de energia',power,formation(m),...m.regras.map(r=>ruleLabel(r,false))].join('. ');
    return `<button class="b-equip" type="button" ${act('equip',p.id,i)} aria-pressed="${active}" aria-label="${esc(headline)}">
      <span class="b-equip-top"><strong>${esc(m.name)}</strong><b class="b-price">${icon('lightning')}${fmt(m.cost)}</b></span>
      <span class="b-pattern">${esc(pattern(m))} · ${power}</span>
      <span class="b-impact">${esc(triggers(m))}</span>
      <span class="b-state">${active?icon('check')+'Equipado':'Equipar'}</span>
    </button>`;
  };
  const info=m=>`<div><strong>${esc(m.nome)}</strong> · ${esc(formation(m))}
    ${m.regras.map(r=>'<p>'+esc(ruleLabel(r,false))+'</p>').join('')}
    ${m.uso?'<p class="mint">'+esc(m.uso)+'</p>':''}</div>`;
  return `<section class="b-commands" aria-label="Golpes e controles">
    <div class="b-strike">
      <div>${icon('sword')}<h2>${esc(b.nome)}</h2><span class="b-kind">${esc(pattern(b))}</span></div>
      <p class="mini">${esc([triggers(b),dispersal(f,true)].filter(Boolean).join(' • '))}</p>
      ${btn('target',esc(TARGETS[p.target]),{a:p.id,glyph:'aim',aria:'Mudar alvo. '+TARGETS[p.target]})}
    </div>
    <div class="b-strike">
      <div>${icon('spark')}<h2>Especial</h2>
        ${btn('auto',mode,{a:p.id,cls:'quiet',glyph:p.auto?'redo':'lightning',aria:'Especial '+mode+'. Mudar modo'})}</div>
      <div class="b-pair-picks" role="group" aria-label="Equipar um especial">${f.specials.map(strike).join('')}</div>
    </div>
    <details class="b-more"><summary>Alcance e efeitos</summary>
      <div class="b-legend"><p><strong>Mira sugerida · ${esc(TARGETS[f.alvo])}</strong></p><p>${esc(f.plano)}</p>${info(b)}${f.dispersao?'<p>'+esc(dispersal(f))+'</p>':''}${f.specials.map(info).join('')}
      <p>+${fmt(f.charge*f.chargeRate)} a +${fmt(f.charge*f.chargeRate*1.5)} de energia por ataque básico que acerta.</p></div>
    </details>
  </section>`;
}

function tree(s,nodes,ranks,left,p=null) {
  const personal = !!p;
  const used = personal ? spent(p) : Object.values(ranks).reduce((a,b)=>a+b,0);
  function branch(t) {
    const count = ranks[t.id]||0, price = nextCost(t,count);
    const missing = t.requires && !ranks[t.requires] && nodes.find(n => n.id===t.requires);
    const capped = price===null;
    const blocked = !canInvest(t,ranks,left);
    const excluded=t.excludes&&ranks[t.excludes]&&nodes.find(n=>n.id===t.excludes);
    const reason = capped ? 'Máximo' : excluded ? 'Alternativa a '+excluded.name : missing ? 'Requer '+missing.name :
      left>0 && left<price ? (price-left===1?'Falta ':'Faltam ')+points(price-left) :
      '';
    const description=t.rule?brief(ranked(t.rule,count||1)):t.description;
    const next=t.rule&&!capped&&count?OP[t.rule[2]](ranked(t.rule,count+1)[3]):'';
    const command = personal ? act('invest',p.id,t.id) : act('global-invest',t.id);
    return `<button type="button" class="b-branch${count ? ' b-trained':''}" ${command} ${blocked?'disabled':''}>
      <span class="b-node-name"><strong>${esc(t.name)}</strong><b>${count} / ${t.max}</b></span>
      <span class="b-effect">${esc(description)}</span>
      ${next?'<span class="b-next-rank">Próximo · '+esc(next)+'</span>':''}
      ${!capped ? `<span class="b-cost">${icon(blocked?'lock':'plus')}${points(price)}</span>` : ''}
      ${reason ? `<span class="b-reason">${capped?icon('check'):''}${esc(reason)}</span>` : ''}
    </button>`;
  }
  return `<section class="b-tree" aria-label="Árvore de talentos">
    <div class="b-ledger"><strong>${icon('spark')}${points(left)} ${left===1?'livre':'livres'}</strong>
      ${btn(personal?'refund':'global-refund','Redistribuir',{a:p?.id,glyph:'redo',disabled:!used,cls:'quiet',
        aria:used ? 'Devolver '+points(used)+' para redistribuir' : 'Nenhum ponto investido'})}
    </div>
    ${personal?'<p class="mini">Escolha uma das duas especializações finais.</p>':''}
    <div class="b-branches">${nodes.filter(t=>!t.requires).map(root =>
      `<div class="b-fork">${branch(root)}${nodes.filter(t=>t.requires===root.id).map(branch).join('')}</div>`).join('')}</div>
  </section>`;
}
function requirementText(text) {
  const pair = text.match(/^(.*) (\d+) \/ (\d+)$/);
  return pair ? esc(pair[1])+' <span class="b-pair">'+fmt(+pair[2])+' / '+fmt(+pair[3])+'</span>' : esc(text);
}
function evolution(s,p,f,options) {
  if (!options.length) return `<div class="b-peak">${icon('star')}<h2>Estágio Mega</h2>
    <p>Este parceiro chegou à última forma.</p></div>`;
  return `<section class="b-paths" aria-label="Próximas formas">
    <p class="mini">${options.length>1?'<strong>Dois caminhos.</strong> ':''}Cada condição cumprida vale 1 ponto-chave (KP).</p>
    <div class="b-choices">${options.map((path,i) => {
      const {to,level,criteria,kp,required,eligible} = path;
      const reveal = eligible || s.profile.discovered.includes(to);
      const name = reveal ? formName(to) : 'Forma desconhecida';
      return `<section class="b-choice">
        <div class="b-next">${reveal ? sprite(to) : '<span class="b-unknown" aria-hidden="true">?</span>'}
          <div><h2>${name}</h2><span class="mini">${esc(STAGES[f.stage+1])}</span></div>
        </div>
        <div class="b-gates">
          <span class="${p.level>=level?'mint':''}">Nível mínimo<b>${p.level>=level?icon('check'):''}${level}</b></span>
          <span class="${kp>=required?'mint':''}">KP necessários<b>${kp>=required?icon('check'):''}${required} de ${criteria.length}</b></span>
        </div>
        <ul>${criteria.map(c=>`<li class="${c.met?'mint':'muted'}">${icon(c.met?'check':'plus')}
          <span><span class="sr-only">${c.met?'Cumprido':'Falta'} </span>${requirementText(c.text)}</span></li>`).join('')}</ul>
        ${btn('evolve',eligible?'Evoluir':esc(path.reason),{a:p.id,b:reveal?to:'',disabled:!eligible,
          cls:eligible?'primary':'',glyph:eligible?'up':'lock',
          aria:eligible?'Evoluir para '+FORMS[to].name:path.reason})}
      </section>`;
    }).join('')}</div>
    <p class="mini">A evolução mantém o nível e libera os pontos investidos.</p>
  </section>`;
}
export function partner({s,v}) {
  const p = member(s,v.pid), f = stats(s,p), options = paths(s,p.id);
  const tab = v.tab||'summary';
  const tabs = [['summary','Golpes'],['talents','Talentos'],['evolution','Evolução']];
  const title = position(s,p)+' · '+formName(p.form);
  return `<main class="v-page b-page b-partner"><div class="b-shell">
    ${head(title)}
    <div class="b-sheet">
      <div class="b-profile">${miniTeam(s,p,tab)}${portrait(s,p,f)}</div>
      <div class="b-tools">
        <nav class="b-tabs" aria-label="Ficha">${tabs.map(([id,name])=>{
          const alert = (id==='talents' && trainable(p)) || (id==='evolution' && options.some(t=>t.eligible));
          return btn('tab',name,{a:id,pressed:id===tab,cls:'quiet',glyph:alert?(id==='talents'?'spark':'up'):''});
        }).join('')}</nav>
        ${tab==='talents'?tree(s,talents(p.form),p.talents,available(p),p):
          tab==='evolution'?evolution(s,p,f,options):summary(p,f)}
      </div>
    </div>
  </div></main>`;
}

export function globalTree({s}) {
  const p = s.profile;
  return `<main class="v-page b-page b-global"><div class="b-shell">
    ${head('Talentos globais')}
    <div class="b-wide">
      <div class="b-group" aria-hidden="true">${p.partners.map(a=>sprite(a.form)).join('')}</div>
      <p>Um ponto por renascimento. Os efeitos valem para toda a equipe.</p>
      ${tree(s,GLOBAL_TREE,p.global,globalLeft(p))}
    </div>
  </div></main>`;
}
