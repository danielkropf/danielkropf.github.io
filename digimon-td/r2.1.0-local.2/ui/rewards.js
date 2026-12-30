import {CYCLE,cycleStatus} from '../pacing.js';
import { FORMS } from '../catalog.js';
import { BIOMES, EVENTS } from '../campaign.js';
import { describeCard } from '../cards.js';
import { member } from '../domain.js';
import { act, btn, esc, fmt, formName, icon, sprite } from './kit.js';

const art = {
  impact:'sword', force:'sword', brawl:'sword',
  rush:'forward', tempo:'forward', double:'forward',
  scope:'aim', lens:'aim', nova:'spark', ripple:'spark',
  dynamo:'lightning', relay:'lightning', current:'lightning', signal:'lightning',
  pulse:'star', surge:'star', chorus:'star', resonance:'star',
  repair:'plus', restore:'plus',
  bolt:'forward', salvo:'sword', ambush:'aim',
  amplify:'spark', wind:'forward', barrage:'sword', finish:'aim',
  overload:'spark', rally:'team',
};

// O campo reutiliza o símbolo da carta escolhida. Uma única aquisição
// acontece por intervalo. O histórico não é relido a cada quadro.
export function activeCard(s,p) {
  const last=s.run?.cards.at(-1);
  if(s.phase!=='battle'||!last||last.wave+1!==s.run.wave||(last.pid&&last.pid!==p.id))return null;
  const d=describeCard(s,last);
  return d?.once||d?.burst?{name:d.name,glyph:d.glyph||art[last.card]||'spark'}:null;
}

// Mesma face no leque e na galeria. Só o leque envolve a face num botão.
// Não embutir valores de exemplo aqui. A leitura vem do motor de cartas.
export function face(card, data, recipient = '') {
  const glyph=data.glyph||art[card]||'spark';
  return `<strong class="r-title">${esc(data.name)}</strong>
    <span class="r-sigil r-${glyph==='team'?'group-icon':glyph}">${icon(glyph)}</span>
    <span class="r-value">${data.benefit.split(' · ').map(part => `<span>${esc(part)}</span>`).join('')}</span>
    ${data.burst ? `<span class="r-burst">${esc(data.burst)} · 1 onda</span>` : ''}
    ${data.cost ? `<span class="r-cost"><b>Custo</b> ${esc(data.cost)}</span>` : ''}
    ${recipient}
    <span class="r-duration${data.once ? ' r-once' : ''}">${esc(data.detail)}</span>`;
}

function recipient(s,p) {
  if (!p) return `<span class="r-to">${icon('team')}<b>Equipe</b></span>`;
  const pos = s.profile.partners.indexOf(p) + 1;
  return `<span class="r-to">${sprite(p.form)}<b>${pos} · ${formName(p.form)}</b></span>`;
}

function teamLine(team) {
  return `<div class="r-team" aria-hidden="true">${team.map(p => sprite(p.form)).join('')}</div>`;
}

function choice(s,index,side) {
  const current = s.run.offer, item = current.choices[index];
  const d = describeCard(s,item), p = member(s,item.pid);
  const target = p ? 'Parceiro ' + (s.profile.partners.indexOf(p)+1) + ', ' + FORMS[p.form].name : 'Toda a equipe';
  const label = [d.name, target, d.benefit, d.burst && d.burst+' por uma onda', d.cost && 'Contrapartida, ' + d.cost, d.detail].filter(Boolean).join('. ');
  return `<button type="button" class="r-face r-${side}" ${act('select',current.id,index)}
    aria-label="${esc(label)}" aria-pressed="${current.selected === index}">
    ${face(item.card,d,recipient(s,p))}
  </button>`;
}

export function offer({s}) {
  const o = s.run.offer;
  const center = o.selected ?? 1, p = member(s,o.choices[center].pid);
  const name = p ? (s.profile.partners.indexOf(p)+1) + ' · ' + formName(p.form) : 'Toda a equipe';
  const tier = s.run.paths.length ? 'Chefe vencido' : o.large ? 'Carta de minichefe' : 'Melhoria';
  const ready = o.selected !== null;
  const label = ready ? 'Confirmar ' + describeCard(s,o.choices[center]).name + ' e avançar' : 'Escolha uma entre três cartas para confirmar';
  return `<section class="r-offer${o.large ? ' r-major' : ''}" aria-label="${tier}">
    <div class="r-body">
      <div class="r-focus">
        ${p ? sprite(p.form,false,'r-hero') : teamLine(s.profile.partners)}
        <h2>${name}</h2>
        <div>${p ? 'Nível ' + fmt(p.level) + ' · ' : ''}<strong>${tier}</strong></div>
      </div>
      <div class="r-fan" role="group" aria-label="Escolha uma carta">
        ${choice(s,(center+2)%3,'left')}
        ${choice(s,center,'middle')}
        ${choice(s,(center+1)%3,'right')}
      </div>
    </div>
    <div class="r-actions">
    ${btn('compare','',{glyph:'book',cls:'v-icon',aria:'Comparar as três cartas',attrs:'aria-haspopup="dialog" title="Comparar cartas"'})}
    ${btn('claim',ready ? 'Confirmar' : 'Escolha 1 de 3',{
      a:o.id,cls:'primary r-claim',disabled:!ready,glyph:ready ? 'check' : '',aria:label,
    })}
    </div>
  </section>`;
}

function gains(data, i) {
  const level = data.before === data.level ? fmt(data.level) : fmt(data.before) + ' → ' + fmt(data.level);
  const title = data.points === 1 ? 'ponto de talento' : 'pontos de talento';
  const points = data.points ? `<span>+${fmt(data.points)} ${title}</span>` : '';
  return `<li class="r-gain">
    ${sprite(data.form)}
    <div><strong>${i+1} · ${formName(data.form)}</strong><span>Nível ${level}</span></div>
    <div><strong>+${fmt(data.xp)} XP</strong>${points}</div>
  </li>`;
}

function unlocks(ids) {
  if (!ids.length) return '';
  return `<section class="r-unlocks" aria-label="Novos desbloqueios">
    ${ids.map(id => BIOMES[id] ?
      `<div>${icon('mountain')}<span>Bioma liberado <strong>${esc(BIOMES[id].name)}</strong></span></div>` :
      `<div>${sprite(id,true)}<span>Novo Digiovo <strong>${formName(id)}</strong></span></div>`
    ).join('')}
  </section>`;
}

export function result({s}) {
  const r = s.result;
  const xp = r.gains.reduce((total,p) => total + p.xp,0);
  const blocked=r.won&&!r.ending;
  const title = r.ended ? 'Expedição encerrada' : r.ending ? 'Campanha concluída!' : blocked ? 'Fenda vencida!' : 'Fim da expedição';
  const status = r.ended ? (r.endless?'Infinito':'Saída voluntária') : r.endless ? 'Derrota no infinito' : r.won ? '' : 'Derrota';
  const region = BIOMES[r.route.at(-1)];
  return `<main class="v-page r-result ${r.ended ? 'r-ended' : r.won ? 'r-win' : 'r-loss'}">
    <div class="r-wrap">
      <header class="r-outcome">
        ${icon(r.ended ? 'home' : r.won ? 'trophy' : 'shield')}
        <h1>${title}</h1>
        ${status?'<p>'+status+' · '+esc(region.name)+' '+r.local+'/'+region.waves+'</p>':''}
        ${blocked?'<p>Renasça na base para abrir o Núcleo.</p>':''}
        ${teamLine(r.gains)}
      </header>
      <div class="r-summary">
        <div><b>${fmt(r.cleared)}</b><span>Ondas vencidas</span></div>
        <div><b>${fmt(r.kills)}</b><span>Abates</span></div>
        <div><b>+${fmt(xp)}</b><span>XP</span></div>
      </div>
      <section class="r-progress">
        <h2>Progresso dos parceiros</h2>
        <ol>${r.gains.map(gains).join('')}</ol>
      </section>
      <div class="r-news">
        <section class="r-event">
          <h2>Ciclo ${s.profile.rebirths+1} · ${s.profile.cycle}/${CYCLE.mandatory} válidas</h2>
          <p>${r.counted?esc(cycleStatus(s.profile)):'Vença '+CYCLE.minWaves+' ondas para contar.'}</p>
        </section>
        ${unlocks(r.unlocked)}
        ${r.events.map(id => `<section class="r-event">
          <h2>${esc(EVENTS[id].name)}</h2><p>${esc(EVENTS[id].text)}</p>
        </section>`).join('')}
      </div>
      ${btn('return','Voltar à base',{glyph:'home',a:r.id,cls:'primary r-return'})}
    </div>
  </main>`;
}
