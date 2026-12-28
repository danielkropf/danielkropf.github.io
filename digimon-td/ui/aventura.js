// Entrada, preparação e loja usam o campo de batalha e as mesmas posições.
// O estado de navegação é efêmero. Uma nova onda ou uma cópia restaurada
// não pode herdar a escolha que o jogador estava consultando.
import * as E from '../engine-v3.js';
import {
  esc, name, format, count, compactList, icon, flag, btn, square, disabled, coin,
  sprite, itemName, bossReport, pending, inspect, identity, hpReading, allyLabel,
  priority, boss, options, book,
} from './base.js?v=0.3.5';
import { equipeCampo } from './campo.js?v=0.3.5';
import { fan, confirmation, missingCoins } from './cartas.js?v=0.3.5';
const { BIOMES, ITEMS, TARGETS, MAX_TEAM, WAVES, stat } = E;

const views = new WeakMap();
function state(r) {
  let selection = views.get(r);
  if (selection?.wave !== r.wave) {
    selection = {wave:r.wave, section:'decisions', uid:null, eggs:false};
    views.set(r, selection);
  }
  return selection;
}
export function selectOffer(r, uid) {
  if (r.phase !== 'prep' || !r.team.some(a=>a.uid===uid && a.pending)) return;
  Object.assign(state(r),{uid, eggs:false, section:'decisions'});
}
export function openSection(r, dest) {
  if (r?.phase !== 'prep' || !['partners','decisions','shop','eggs'].includes(dest)) return false;
  if ((dest==='shop' && !r.shop) || (dest==='eggs' && !r.eggOffers)) return false;
  const view = state(r);
  if (dest==='eggs') view.eggs = true;
  view.section = dest==='eggs' ? 'decisions' : dest;
  return true;
}
const target = (dest, title, glyph, style='quiet compact') =>
  btn('jump',title,glyph,style,`data-jump="${dest}"`);
const returnButton = () => square('jump','Voltar à preparação','back','data-jump="decisions"','quiet');
const lineupButton = () => target('partners','Fila e itens','team');
const shopButton = () => target('shop','Loja','coin');
export function prepMenu(r) {
  return `<h2>Preparação</h2><div class="prep-links">
    ${lineupButton()}${r.shop ? shopButton() : ''}${book()}
    ${btn('save','Salvar','save','quiet','id="save" aria-label="Salvamento" aria-haspopup="dialog"')}
    ${btn('settings','Opções','options','quiet')}${btn('menu','Menu','home','quiet','id="home"')}
    </div>${waveReport(r)}
    ${btn('close-panel','Voltar','back','primary')}`;
}
function hud(r, title, hint='', initial=false) {
  const left = initial ? square('menu','Menu','back','id="home"','quiet')
    : btn('prep-menu','','pause','pause','aria-label="Pausa e opções" aria-haspopup="dialog"');
  const right = initial ? options()
    : btn('speed',r.speed+'×','forward','speed',`aria-label="Velocidade atual ${r.speed}×. Mudar velocidade"`);
  return `<header class="field-hud battle-controls">${left}<div class="mission">
    <h1 tabindex="-1"><span class="region">${title}</span></h1>
    <div class="field-summary">${hint || coin(r.coins)}</div></div>${right}</header>`;
}

function reroll(r,a) {
  const cost = E.REROLL_COST;
  const can = r.canReroll(a?.uid ?? null);
  const blocked = !a && r.availableEggs().every(id=>r.eggOffers.includes(id));
  const reason = can ? '' : blocked ? 'Sem outros Digiovos' : r.coins<cost ? missingCoins(cost-r.coins) : 'Sem outras opções';
  const label = 'Trocar opções ' + (a ? 'do '+allyLabel(r,a) : 'de Digiovos') + ' por '+ count(cost,'moeda');
  return `<div class="redraw">
    ${btn('reroll',coin(cost),'redo','quiet compact',
      (a ? 'data-id="'+a.uid+'" ' : '')+'aria-label="'+label+'" title="'+label+'"'+disabled(!can)+(can?'':' aria-describedby="noReroll"'))}
    ${reason ? '<span id="noReroll">'+reason+'</span>' : ''}
  </div>`;
}
function choices(r,a=null) {
  const kind = a ? 'card' : 'egg';
  const label = a ? 'Melhoria do ' + allyLabel(r,a) : 'Escolha de Digiovo';
  return `<div class="deck deck-${kind}" data-choice="${kind}" role="group" aria-label="${label}">
    ${fan(r,kind,a)}<div class="choice-controls">
      ${r.phase==='prep'?reroll(r,a):''}${confirmation(kind)}
    </div></div>`;
}
export function intro(r) {
  const slots = Array.from({length:MAX_TEAM},(_,i)=>'<span>'+(i===0?icon('plus'):'')+'</span>').join('');
  return `<div class="field-world prep-field entry-egg ${esc(r.biome)}">
    ${hud(r,'Escolha seu Digiovo','Primeiro parceiro',true)}
    <div class="field-content egg-selection">${choices(r)}</div>
    <div class="vacancies" style="--slots:${MAX_TEAM}" aria-hidden="true">${slots}</div>
  </div>`;
}
function featured(r,a) {
  return `<div class="spotlight" data-offer="${a.uid}">
    <button type="button" class="focus-art" data-act="details" data-id="${a.uid}" data-source="offer"
      aria-haspopup="dialog" aria-label="Dados do ${allyLabel(r,a)}">${sprite(a.species)}</button>
    <div class="partner-caption">
      <h2 tabindex="-1">${name(a.species)}</h2>
      <div class="partner-stats"><span><span class="sr-only">Maturidade </span>M${a.maturity}</span>
        <span>${icon('heart')}${hpReading(a)} HP</span></div>
      ${a.pending ? '<b>'+count(a.pending,'carta pendente','cartas pendentes')+'</b>' : ''}
    </div></div>`;
}
function shortcuts(r, onEgg) {
  return `<nav class="field-shortcuts" aria-label="Ações de preparação">
    ${lineupButton()}
    ${!onEgg && r.eggOffers ? target('eggs',r.replacements?'Reposição':'Reforço','plus') : ''}
    ${r.shop ? shopButton() : ''}
  </nav>`;
}
function playArea(r,active) {
  if (active) return `<section id="decisions" class="field-content prep-decisions offer">
    ${shortcuts(r,false)}${featured(r,active)}${choices(r,active)}
  </section>`;
  if (r.eggOffers) return `<section id="decisions" class="field-content prep-decisions recruitment">
    ${shortcuts(r,true)}
    <div class="recruit-heading"><h2 tabindex="-1">${r.replacements?'Reposição':'Reforço'}</h2>
      ${r.lastWave?.losses?.length && r.replacements ? '<span>Baixas · '+r.lastWave.losses.map(name).join(', ')+'</span>' : ''}
      <span>${count(r.replacements+r.normalEggs,'Digiovo')}</span></div>
    ${choices(r)}
  </section>`;
  return ready(r);
}
function aim(r, a) {
  const current = esc(TARGETS[a.target]);
  return btn(
    'cycle',
    esc(priority(a)),
    'aim',
    'compact priority',
    `data-id="${a.uid}" aria-label="Mudar alvo do ${allyLabel(r, a)}. Atual · ${current}"`,
  );
}

function prepAlly(r, a, i) {
  const attr = `data-id="${a.uid}"`,
    stats = stat(a),
    label = allyLabel(r, a);
  const remove = a.equipment
    ? btn(
        'equip',
        'Retirar',
        '',
        'compact',
        attr + ' data-index="-1" aria-label="Retirar equipamento do ' + label + '"',
      )
    : '';
  const select = r.inventory.length
    ? `<label class="item-select">
        <select data-equip="${a.uid}" aria-label="Equipar ${label}">
          <option value="">${a.equipment ? 'Trocar item' : 'Equipar'}</option>
          ${r.inventory.map((id, j) => '<option value="' + j + '">' + itemName(id) + '</option>').join('')}
        </select></label>`
    : '';
  return `<article class="ally panel stack" data-uid="${a.uid}">
    <div class="row overview">${identity(r, a, inspect(r, a, 'line'), `<span class="mini">ATQ ${stats.attack} · DEF ${stats.def}</span>`)}</div>
    <div class="order row">
      ${r.team.length > 1 ? square('order', 'Adiantar ' + label, 'up', attr + ' data-dir="-1"' + disabled(!i)) + square('order', 'Recuar ' + label, 'up', attr + ' data-dir="1"' + disabled(i === r.team.length - 1)) : ''}
      ${aim(r, a)}
    </div>
    ${a.equipment || select ? `<div class="gear">${a.equipment ? '<span class="mini">' + itemName(a.equipment) + '</span>' : ''}${remove}${select}</div>` : ''}
  </article>`;
}

function lineup(r) {
  return `<section id="partners" class="stack line-section" aria-labelledby="teamTitle">
    <div class="between">
      <h2 id="teamTitle" tabindex="-1">Fila e itens</h2>
      ${returnButton()}
    </div>
    ${r.team.length > 1 ? '<p class="mini">A posição 1 recebe o dano. O excesso passa ao próximo.</p>' : ''}
    <div class="formation">${r.team.map((a, i) => prepAlly(r, a, i)).join('')}</div>
    ${r.inventory.length ? '<p class="mini">Inventário · ' + compactList(r.inventory.map((id) => esc(ITEMS[id].name))) + '</p>' : ''}
    ${r.team.some((a) => a.equipment) || r.inventory.length ? '<p class="mini">Se o parceiro cair, o item volta ao inventário.</p>' : ''}
    <div class="team-actions">${r.shop ? shopButton() : ''}${target('decisions','Voltar à preparação','back')}</div>
  </section>`;
}

function waveReport(r) {
  const last = r.lastWave;
  if (!r.wave) return '';
  const losses = last?.losses?.length
    ? `<div class="notice danger">${flag('Baixas', 'warning', 'red')}${last.losses.map(name).join(', ')}</div>`
    : '';
  const gain = last?.eggUnlocked
    ? `<div class="notice success">${flag('Digiovo liberado', 'star')}${name(last.eggUnlocked)}</div>`
    : '';
  return `<div class="wave-log">
    ${
      last
        ? `<div class="row"><h2 class="flag" tabindex="-1">${icon('check')} Onda ${r.wave} concluída</h2><span class="mini">${count(last.kills, 'abate')}</span>
      <span class="row gold">+ ${coin(last.coins)}</span></div>`
        : ''
    }
    ${last?.boss ? `<p class="mini">${esc(last.boss)} derrotado ${last.bossMove ? '· ' + esc(bossReport(r)) : ''}</p>` : ''}
    ${losses}${gain}
  </div>`;
}

function ready(r) {
  const next = r.biomeWave >= WAVES ? BIOMES[r.biome].next : [];
  const route = next.length>1 && r.routeChoice;
  const upcoming = r.biomeWave===WAVES-1;
  const first = r.wave === 0;
  const a = r.team[0];
  const summary = first
    ? featured(r,a) + aim(r,a) + (!r.profile.records.runs ?
      '<p class="field-tip">Ataque automático. Em combate, toque no parceiro para mudar o alvo. O HP não se recupera sozinho. A 0 HP, o parceiro cai.</p>' : '')
    : waveReport(r);
  const alert = upcoming
    ? `<div class="next-boss">${sprite(boss(r).id)}<div><b>${esc(boss(r).name)}</b>
      <p>${esc(E.BOSSES[r.biome].desc)}</p></div></div>`
    : next.length>1 && !route
      ? '<p class="field-tip">' + next.map(id=>esc(BIOMES[id].name)).join(' ou ') + ' · Sorteio</p>'
      : '';
  const action = route
    ? next.map(id=>btn('advance',esc(BIOMES[id].name),'mountain','primary',`data-route="${id}"`)).join('')
    : btn('advance',next.length>1 ? 'Sortear e avançar' : next.length
      ? 'Ir para '+esc(BIOMES[next[0]].name) : 'Iniciar onda '+(r.wave+1),'play','primary');
  return `<section id="decisions" class="field-content ready ${first?'first-prep':''}">
    <div class="report">${summary}${alert}
      ${!first && !r.profile.records.runs && r.wave===1 ? '<p class="field-tip">Parceiros aptos evoluem ao avançar.</p>':''}
    </div>
    <div class="ready-actions">
      <div class="ready-options">${lineupButton()}${r.shop ? shopButton() : ''}</div>
      <div class="advance" role="group" aria-label="${route?'Escolha a rota':'Avançar'}">${action}</div>
    </div>
  </section>`;
}

function service(r,id,title,detail) {
  const cost = E.SERVICES[id];
  const status = id==='route' && r.routeChoice ? 'Mapa ativo' :
    id==='heal' && r.team.every(a=>a.hp===a.maxHp) ? 'HP cheio' : '';
  return `<button type="button" data-act="preview" data-kind="buy" data-item="${id}"
    class="digi-card trade-service" aria-pressed="false" ${disabled(!!status)}>
    <strong>${icon(id==='heal'?'plus':'mountain')}${title}</strong><span>${status || detail}</span>${coin(cost)}
  </button>`;
}
function shop(r) {
  const amount = r.team.reduce((total,a)=>total+Math.min(a.maxHp-a.hp,Math.ceil(a.maxHp*E.SHOP_HEAL_FRACTION)),0);
  const next = BIOMES[r.biome].next;
  const effect = '+'+format(amount)+' HP · até '+format(E.SHOP_HEAL_FRACTION*100)+'% por parceiro';
  return `<section id="shop" class="field-content shop" data-choice="buy" aria-label="Loja">
    <div class="trading-post" aria-hidden="true"><span></span></div>
    <div class="trade-stock"><h2 tabindex="-1">Equipamentos</h2>${fan(r,'buy')}</div>
    <div class="trade-service-list">
      <h2>Serviços</h2><div>
        ${service(r,'heal','Curar equipe',effect)}
        ${next.length>1 ? service(r,'route','Mapa digital','Escolher a rota') : ''}
      </div>
    </div>
    <div class="checkout">
      ${square('jump','Fila e itens','team','data-jump="partners"','quiet')}
      ${confirmation('buy')}
      ${square('jump','Voltar à preparação','play','data-jump="decisions"','quiet')}
    </div>
  </section>`;
}
export function preparation(r) {
  const view = state(r);
  if (!r.eggOffers) view.eggs = false;
  const shopOpen = r.shop && view.section==='shop';
  const teamOpen = view.section==='partners';
  const active = view.eggs || shopOpen ? null :
    r.team.find(a=>a.uid===view.uid && a.pending) || r.team.find(a=>a.pending);
  if (active) view.uid=active.uid;
  const label = shopOpen?'Loja':'Próxima onda '+(r.wave+1);
  const team = equipeCampo(r,true,active?.uid);
  if (teamOpen) return `<div class="field-world prep-field team-view ${esc(r.biome)}">${lineup(r)}</div>`;
  return `<div class="field-world prep-field ${esc(r.biome)} ${shopOpen?'trade-open':''}">
    ${hud(r,label)}${shopOpen?shop(r):playArea(r,active)}
    ${shopOpen?'<div class="trading-team" inert aria-hidden="true">'+team+'</div>':team}
  </div>`;
}
