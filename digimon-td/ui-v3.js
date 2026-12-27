// Views for the active adventure. This module never writes to a save or advances the engine.
import * as E from './engine-v3.js';
const { SPECIES, BIOMES, ITEMS, TARGETS, MAX_TEAM, WAVES, stat, profileEntry } = E;
const arenaWidth = E.COMBAT.width;
const arenaHeight = E.WALL + E.COMBAT.teamHeight;
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const name = (id) => esc(SPECIES[id]?.name || 'Desconhecido');
const sprite = (id, egg = false) =>
  '<img alt="" src="assets/' +
  (egg ? 'eggs' : 'sprites') +
  '/' +
  esc(id) +
  '.png" onerror="this.onerror=null;this.src=\'assets/placeholder.png\'">';
const signed = (n) => (n > 0 ? '+' + n : String(n));
const slot = (r, a) => r.team.indexOf(a) + 1;
const disabled = (yes) => (yes ? ' disabled' : '');
const amount = (value) =>
  '<span class="money"><span role="img" aria-label="moedas">◈</span> ' + esc(value) + '</span>';
const count = (n, word) => esc(n) + ' ' + word + (Number(n) === 1 ? '' : 's');
const remaining = (n) => (n === 1 ? 'Resta 1' : 'Restam ' + n);
const itemInfo = (item) =>
  [item.attack && '+' + item.attack + ' ATQ', item.def && '+' + item.def + ' DEF']
    .filter(Boolean)
    .join(' · ');
const itemName = (id) => esc(ITEMS[id].name) + ' · ' + itemInfo(ITEMS[id]);
const percent = (n, d) => Math.min(100, Math.max(0, (n * 100) / (d || 1))).toFixed(1) + '%';
const button = (act, label, attrs = '') =>
  '<button data-act="' + act + '" ' + attrs + '>' + label + '</button>';
const hpReading = (a) => Math.ceil(a.hp) + ' / ' + a.maxHp;
function meter(n, d, kind = '') {
  return (
    '<div class="meter ' + kind + '" aria-hidden="true"><i style="width:' + percent(n, d) + '"></i></div>'
  );
}

// Native <dialog> focuses its first control by default. Long inspections must
// start at the title. Replacement and recovery prompts start on a safe action.
export function focusDialog(modal) {
  const cancel = modal.querySelector('[data-act="new-cancel"]');
  const close = modal.querySelector('#closeModal');
  const heading = modal.querySelector('#modalContent :is(h2,h1,h3)');
  const confirmation = modal.querySelector(
    '[data-act="new-confirm"], [data-act="confirm-import"], [data-act="recover-reset"], ' +
    '[data-act="cloud-choose-remote"], [data-act="guest-copy"]',
  );
  if (close) close.hidden = !!cancel;
  if (heading) {
    if (!heading.id) heading.id = 'dialogTitle';
    heading.tabIndex = -1;
    modal.setAttribute('aria-labelledby', heading.id);
  } else modal.removeAttribute('aria-labelledby');
  const first = cancel || (confirmation && close) || heading || close;
  first?.focus({ preventScroll: true });
  modal.scrollTop = 0;
  const content = modal.querySelector('#modalContent');
  if (content) content.scrollTop = 0;
}

const profileGoal = (p) => {
  const goal = E.eggGoal(p);
  return goal.next
    ? `<span>Próximo Digiovo</span><b>${goal.clears} / ${goal.target}</b>
       <small>Complete a Floresta Digital em aventuras diferentes para liberar novos ovos.</small>`
    : '<span>Digiovos</span><b>Todos liberados</b><small>Você já pode encontrar todas as famílias.</small>';
};

function preferences() {
  const options = [
    ['contrast', 'Alto contraste'],
    ['large-text', 'Texto ampliado'],
  ];
  return (
    '<details class="record"><summary>Acessibilidade</summary>' +
    '<p>As alterações valem até recarregar a página.</p><div class="prefs">' +
    options
      .map(
        ([key, title]) =>
          '<label><input type="checkbox" data-pref="' +
          key +
          '"' +
          (document.body.classList.contains(key) ? ' checked' : '') +
          '>' +
          title +
          '</label>',
      )
      .join('') +
    '</div></details>'
  );
}
export function home(r, p) {
  const end = r && ['defeat', 'victory'].includes(r.phase);
  const summary =
    r
      ? '<p class="current">' +
        esc(BIOMES[r.biome].name) +
        ' · Onda ' +
        (r.wave || 1) +
        (r.endless ? ' · Endless' : '') +
        ' · ' +
        ({ egg: 'Escolha do Digiovo', prep: 'Preparação', battle: 'Início da onda', defeat: 'Derrota', victory: 'Vitória' }[r.phase] ||
          '') +
        '</p>'
      : '';
  const lineup = r?.team.length
    ? r.team.slice(0, 3).map((a) => a.species)
    : E.babies.filter((id) => SPECIES[id].starter && p.unlocked.includes(id));
  return `<section class="hero panel home">
    <div class="welcome">
      <small class="kicker">AVENTURA ROGUELITE</small><h1>Mundo Digital</h1>
      <p>Monte sua equipe, enfrente os chefes e descubra novas evoluções.</p>
      ${summary}
      <div class="row">
        ${r ? button('resume', end ? 'Ver resultado' : 'Retomar aventura', 'class="primary"') : ''}
        ${button('new', 'Nova aventura', r && !end ? '' : 'class="primary"')}
        ${button('collection', 'Coleção')}
      </div>
      <div class="welcome-party" aria-hidden="true">${lineup.map((id) => sprite(id)).join('')}</div>
    </div>
    <div class="stats">
      <div><small>Melhor onda</small><b>${p.records.wave}</b></div>
      <div><small>Vitórias</small><b>${p.records.wins}</b></div>
      <div><small>Liberadas</small><b>${p.unlocked.length}<em> / ${Object.keys(SPECIES).length}</em></b></div>
    </div>
    <div class="home-bottom">
      <p class="hint">Os parceiros atacam sozinhos. Abra a coleção sem interromper a aventura. Ao sair para o menu durante o combate, a onda recomeça do início.</p>
      ${preferences()}
    </div>
  </section>`;
}

// Stable indices refer to the catalog, not to the subset the player has seen.
function pathName(p, s, id) {
  return 'Caminho ' + (s.next.indexOf(id) + 1) + (p.seen.includes(id) ? ' · ' + name(id) : '');
}
function paths(p, s) {
  if (!p.seen.includes(s.id)) return '';
  if (!s.next.length) return '<small>Forma final</small>';
  return s.next.map((id) =>
    '<small>' + pathName(p, s, id) +
    (p.seen.includes(id) ? '' : p.unlocked.includes(id) ? ' · Liberado' : ' · ?') + '</small>'
  ).join('');
}

function historyPanel(p) {
  const entries = p.history?.slice(0, 10) || [];
  if (!entries.length) return '';
  const title = { victory: 'Vitória', defeat: 'Derrota', abandon: 'Encerrada' };
  const lines = entries
    .map((h) => {
      const route = h.route.map((id) => esc(BIOMES[id]?.name)).join(' → ');
      const outcome = h.endless && h.win ? 'Vitória · Endless · ' + title[h.reason] : title[h.reason];
      const total = Math.max(0, Math.floor(h.seconds));
      const duration = Math.floor(total / 60) + ' min ' + String(total % 60).padStart(2, '0') + ' s';
      return (
        '<li><b>' +
        esc(outcome) +
        '</b> · Onda ' +
        esc(h.wave) +
        ' · ' +
        count(esc(h.kills), 'abate') +
        ' · ' +
        duration +
        ' de combate<br><small>' +
        route +
        '</small></li>'
      );
    })
    .join('');
  return (
    '<details class="record"><summary>Últimas aventuras (' +
    entries.length +
    ')</summary><ol>' +
    lines +
    '</ol></details>'
  );
}
function bonusText(p, id) {
  const { hp, attack, def } = E.permanentBonus(p, id);
  return '+' + hp + ' HP · +' + attack + ' ATQ · +' + def + ' DEF';
}

function knownPaths(p, s, ally = null) {
  if (!p.seen.includes(s.id)) return '<p>Use esta forma para descobrir seus caminhos.</p>';
  if (!s.next.length) return '<p>Forma final.</p>';
  const entries = s.next.map((id) => {
    const title = pathName(p, s, id);
    const free = p.unlocked.includes(id);
    if (!p.seen.includes(id)) {
      const hint = free
        ? 'Liberado. Alcance esta forma para revelar os requisitos.'
        : 'Ainda desconhecido. Avance com esta espécie para descobrir a evolução.';
      return `<section class="event"><strong>${title}</strong><p>${hint}</p></section>`;
    }
    const info = E.pathInfo(s.id, id);
    const req = ally ? E.evolutionConditions(ally, id) : null;
    const state = req && E.eligible(ally, p, id)
      ? 'Elegível'
      : free ? (req ? 'Condições pendentes' : 'Liberado') : 'Bloqueado';
    const criteria = req
      ? req.criteria.map(([key, ok]) => '<li>' + (ok ? 'Cumprido' : 'Falta') + ' · ' + esc(key) + '</li>')
      : info.criteria.map((key) => '<li>' + esc(key) + '</li>');
    const progress = req
      ? `Maturidade ${ally.maturity}/${req.threshold} · KP ${req.kp}/${req.required} · Afinidade ${signed(ally.affinity[id] || 0)}`
      : `Maturidade mínima ${info.threshold} · ${info.required} KP`;
    return `<section class="event">
      <strong>${title}</strong> · ${state}
      <p>${progress}</p><ul>${criteria.join('')}</ul>
    </section>`;
  });
  return `<p>Cada condição cumprida vale um ponto (KP). Com maturidade e KP suficientes, a maior afinidade decide entre as formas elegíveis. Empates vão para quem tem mais KP e depois para sorteio.</p>
    ${entries.join('')}`;
}

function origin(p, s) {
  if (E.DEFAULT_UNLOCKS.includes(s.id)) return 'Disponível desde o início.';
  if (!s.stage) return 'Novos ovos são liberados ao completar a Floresta Digital em aventuras diferentes.';
  if (!p.seen.includes(s.id)) return 'Alcance esta forma para conhecer os requisitos.';
  const sources = Object.values(SPECIES).filter((from) => from.next.includes(s.id) && p.seen.includes(from.id));
  return sources.map((from) => {
    const info = E.pathInfo(from.id, s.id);
    return `${name(from.id)} libera esta forma no nível ${info.unlockLevel}. Durante a aventura, o caminho também pode abrir com maturidade ${info.exceptionMaturity} e ${info.exceptionKills} abates nessa forma, se a evolução for escolhida.`;
  }).join(' ');
}

export function speciesDetails(p, id) {
  if (!Object.hasOwn(SPECIES, id) || (!p.seen.includes(id) && !p.unlocked.includes(id))) return '';
  const s = SPECIES[id];
  const v = profileEntry(p, id);
  const marks = v.marks.map((m) => '<li>' + esc(m) + '</li>').join('');
  const nextXP = E.profileXpNeeded(v.level);
  const card = E.CARDS.find((c) => c.minLevel);
  return `<div class="inspect">${sprite(id)}
      <div><small>${p.seen.includes(id) ? 'Descoberto' : 'Ainda não usado'} · ${p.unlocked.includes(id) ? 'Liberado' : 'Bloqueado'}</small>
      <h2>${name(id)}</h2><p>${esc(s.role)} · ${esc(s.type)}</p></div>
    </div>
    <h3>Nível ${v.level} · ${v.xp} / ${nextXP} XP</h3>
    ${meter(v.xp, nextXP)}
    <p>Faltam ${Math.max(0, nextXP - v.xp)} XP para o próximo nível.</p>
    <div class="event"><strong>Bônus permanente</strong><p>${bonusText(p, id)}</p>
    <small>Os níveis fortalecem a espécie. Cada marco acrescenta 1 de ataque.</small></div>
    ${card ? `<p>A carta ${esc(card.name)} fica disponível no nível ${card.minLevel}.</p>` : ''}
    <h3>Marcos (${v.marks.length})</h3>
    ${marks ? '<ul>' + marks + '</ul>' : '<p>Vença chefes com esta espécie para conquistar marcos.</p>'}
    <h3>Liberação</h3><p>${origin(p, s)}</p>
    <h3>Evoluções</h3>${knownPaths(p, s)}`;
}

export function collection(p, inRun = false) {
  const status = (s) => (p.seen.includes(s.id) ? 0 : p.unlocked.includes(s.id) ? 1 : 2);
  const tiles = Object.values(SPECIES)
    .sort((a, b) => status(a) - status(b))
    .map((s) => {
      const seen = p.seen.includes(s.id),
        free = p.unlocked.includes(s.id),
        v = profileEntry(p, s.id);
      if (!seen && !free)
        return '<article class="card locked"><b aria-hidden="true">?</b><small>Espécie desconhecida</small></article>';
      return `<article class="card species">${sprite(s.id)}<strong>${name(s.id)}</strong>
      <small>${seen ? 'Descoberto' : 'Ainda não usado'} · ${free ? 'Liberado' : 'Bloqueado'}</small>
      <small>Nível ${v.level} · ${v.xp} XP · ${count(v.marks.length, 'marco')}</small>
      ${paths(p, s)}
      ${button('species', 'Ver ficha', 'data-id="' + esc(s.id) + '" aria-haspopup="dialog" aria-label="Ver ficha de ' + name(s.id) + '"')}</article>`;
    })
    .join('');
  return `<section class="panel collection-head">
    <div class="title-row"><h1>Coleção</h1>
      ${inRun ? button('back-to-run', 'Voltar à aventura', 'class="primary"') : button('menu', 'Voltar')}</div>
    ${inRun ? '<p>A aventura está suspensa. Volte para continuar do mesmo ponto.</p>' : ''}
    <div class="goal">${profileGoal(p)}</div>
    <p>O nível e os marcos da espécie ficam na coleção. A maturidade de cada parceiro recomeça ao nascer.</p>
    <div class="chips"><span>${count(p.seen.length, 'descoberta')}</span><span>${count(p.unlocked.length, 'liberada')}</span>
    <span>${count(p.records.runs, 'aventura')}</span><span>${count(p.records.wins, 'vitória')}</span>
    <span>Recorde · onda ${p.records.wave}</span><span>Moedas permanentes · ${p.currency}</span></div>
    ${historyPanel(p)}</section><div class="grid-collection">${tiles}</div>`;
}

export function eggs(r) {
  return (
    '<div class="choices eggs">' +
    r.eggOffers
      .map((id, i) =>
        button(
          'egg',
          sprite(id, true) +
            '<strong>' +
            name(id) +
            '</strong><small>' +
            esc(SPECIES[id].role) +
            '</small><b>Escolher</b>',
          'class="card" data-egg="' + esc(id) + '" data-index="' + i + '"',
        ),
      )
      .join('') +
    '</div>'
  );
}
const shortTargets = ['Perto', 'Longe', '↑ %HP', '↓ %HP', '↑ HP', '↓ HP', 'Rápido'];
const allyLabel = (r, a) => 'parceiro ' + slot(r, a) + ', ' + name(a.species);
const dataAttrs = (r, a) =>
  `data-id="${a.uid}" aria-haspopup="dialog" aria-label="Dados do ${allyLabel(r, a)}"`;
const itemOf = (a) => a.equipment ? itemName(a.equipment) : 'Sem equipamento';

function battleAlly(r, a, i) {
  const pos = i + 1;
  const priority = esc(TARGETS[a.target]);
  const aim = `<b>${pos}</b><span class="target-short" aria-hidden="true">${shortTargets[a.target]}</span>
    <span class="target-full" data-priority>${priority}</span>`;
  const attrs = `class="ally-aim" data-id="${a.uid}" aria-label="Mudar mira do ${allyLabel(r, a)}. Atual · ${priority}"`;
  const body = `<span class="name">${name(a.species)}</span>
    <small><span data-hp>${hpReading(a)} HP</span> · <span data-maturity>Mat. ${a.maturity}</span></small>
    ${meter(a.hp, a.maxHp)}
    <small data-cool>Recarga · ${stat(a).cd.toFixed(2)} s</small>${meter(1, 1, 'cool')}`;
  return `<article class="ally" style="--slot:${pos}" data-uid="${a.uid}">
    ${button('cycle', aim, attrs)}
    <div class="ally-data">
      <div class="portrait">${sprite(a.species)}<b>${pos}</b></div>
      <div class="readings">${body}</div>
      ${button('details', 'Dados', dataAttrs(r, a))}
    </div>
  </article>`;
}

function prepAlly(r, a, i) {
  const attr = 'data-id="' + a.uid + '"',
    stats = stat(a),
    label = allyLabel(r, a);
  const actions =
    button('cycle', 'Mira', attr + ' aria-label="Mudar mira do ' + label + '"') +
    button('details', 'Dados', dataAttrs(r, a)) +
    button('order', '↑', attr + ' data-dir="-1" aria-label="Adiantar ' + label + '"' + disabled(!i)) +
    button(
      'order', '↓', attr + ' data-dir="1" aria-label="Recuar ' + label + '"' + disabled(i === r.team.length - 1),
    );
  const remove = a.equipment
    ? button('equip', 'Retirar', attr + ' data-index="-1" aria-label="Retirar equipamento do ' + label + '"')
    : '';
  const select = r.inventory.length
    ? `<select data-equip="${a.uid}" aria-label="Equipar ${label}">
         <option value="">${a.equipment ? 'Trocar equipamento' : 'Equipar item'}</option>
         ${r.inventory.map((id, j) => '<option value="' + j + '">' + itemName(id) + '</option>').join('')}
       </select>`
    : '';
  return `<article class="ally" data-uid="${a.uid}">
    <div class="portrait">${sprite(a.species)}<b>${i + 1}</b></div>
    <div><strong class="name" tabindex="-1">${name(a.species)}</strong>
      <small><span data-maturity>Maturidade ${a.maturity}</span> · <span data-hp>${hpReading(a)} HP</span></small>
      ${meter(a.hp, a.maxHp)}
      <small>ATQ ${stats.attack} · DEF ${stats.def}</small>
      <small class="priority" data-priority>${esc(TARGETS[a.target])}</small>
    </div>
    <div class="actionrow">${actions}</div>
    <div class="gear"><small>${itemOf(a)}</small>${remove}${select}</div>
    <small class="ally-feedback" data-feedback></small>
  </article>`;
}

export function team(r, prep) {
  const parts = r.team.map((a, i) => (prep ? prepAlly : battleAlly)(r, a, i));
  for (let i = r.team.length; i < MAX_TEAM; i++) {
    parts.push(`<div class="empty-slot" style="--slot:${i + 1}">${i + 1} · Livre</div>`);
  }
  return parts.join('');
}

export function hud(r) {
  return `<div class="hud"><div><small>${esc(BIOMES[r.biome].name)}</small>
    <h2>${r.endless ? 'Endless · ' : ''}Onda ${r.wave || 1} · ${r.biomeWave || 1}/${WAVES}</h2></div>
    <div class="health"><small>HP da equipe</small><strong id="totalValue">${hpReading(r)}</strong>
      ${meter(r.hp, r.maxHp, 'total')}</div>${amount(r.coins)}</div>`;
}
export function details(r, a) {
  const p = r.profile,
    s = SPECIES[a.species],
    v = stat(a),
    level = profileEntry(p, a.species).level;
  const xp = Number(a.xp.toFixed(1)).toLocaleString('pt-BR');
  return `<div class="inspect">${sprite(a.species)}<div>
    <small>Espécie nível ${level}</small><h2>${slot(r, a)} · ${name(a.species)}</h2>
    <p>${esc(s.skill)} · ${esc(s.element)} · ${esc(s.type)}</p></div></div>
    <p>${esc(E.effectDescription(a))}</p>
    <div class="chips"><span>HP ${hpReading(a)}</span><span>ATQ ${v.attack}</span><span>DEF ${v.def}</span>
    <span>Recarga ${v.cd.toFixed(2)} s</span><span>Alcance ${v.range}</span></div>
    <p>${a.equipment ? 'Equipamento · ' + itemOf(a) : itemOf(a)}<br>Mira · ${esc(TARGETS[a.target])}</p>
    <p>Maturidade ${a.maturity} · ${
      a.maturity >= E.CAP ? 'Limite atingido' : xp + ' / ' + E.xpNeeded(a.maturity) + ' XP'
    }</p>
    <h3>Evoluções</h3>${knownPaths(p, s, a)}
    <h3>Trajetória</h3><p>${a.forms.map(name).join(' → ')}</p>
    <details><summary>Como funcionam os tipos?</summary>
      <p>Vacina tem vantagem sobre Vírus, Vírus sobre Dados e Dados sobre Vacina. O elemento do golpe é informativo.</p></details>`;
}

export function intro(eggList) {
  return `<section class="panel hero"><small class="kicker">NOVA AVENTURA</small>
    <h1>Escolha seu primeiro Digiovo</h1>
    <p>Escolha um entre três. Você poderá recrutar até ${MAX_TEAM} parceiros e repetir espécies.</p>${eggList}</section>`;
}
function reroll(r, a) {
  const label = 'Trocar opções ' + (a ? 'do ' + allyLabel(r, a) : 'de Digiovos') + ' por ' + E.REROLL_COST + ' moedas';
  return button(
    'reroll',
    'Trocar opções · ' + amount(E.REROLL_COST),
    (a ? 'data-id="' + a.uid + '" ' : '') + 'aria-label="' + label + '"' + disabled(!r.canReroll(a?.uid ?? null)),
  );
}

function offers(r) {
  return r.team.map((a) => {
    const offer = r.offers.find((o) => o.uid === a.uid);
    if (!offer) return '';
    const title = slot(r, a) + ' · ' + name(a.species);
    const choices = offer.cards.map((c, i) => {
      const s = SPECIES[a.species];
      const tendencies = s.next.map((id) => {
        const w = E.affinityFor(c, a.species, id);
        return w ? pathName(r.profile, s, id) + ' ' + signed(w) : '';
      }).filter(Boolean).join(' / ');
      const preview = E.cardPreview(a, c);
      const extra = preview !== c.desc && c.id !== 'talent';
      const body = `<span class="sr-only">${title} · </span>
        <strong>${esc(c.name)}</strong><span class="gain">${esc(preview)}</span>
        ${extra ? '<small>' + esc(c.desc) + '</small>' : ''}
        <small class="bonus">Herança · ${esc(c.inherit)}</small>
        ${tendencies ? '<small class="tendency">Afinidade · ' + tendencies + '</small>' : ''}`;
      const attrs = `class="card" data-id="${a.uid}" data-index="${i}" data-card="${esc(c.id)}" data-left="${a.pending}"`;
      return button('card', body, attrs);
    }).join('');
    return `<article class="panel offer" data-offer="${a.uid}" aria-labelledby="offer-${a.uid}">
      <div class="offer-title">
        ${sprite(a.species)}
        <div><h3 id="offer-${a.uid}" tabindex="-1">${title}</h3>
          <small>Mat. ${a.maturity} · ${hpReading(a)} HP</small></div>
        ${button('details', 'Dados', dataAttrs(r, a) + ' data-source="offer"')}
      </div>
      <div class="row"><b>${count(a.pending, 'escolha')}</b>${reroll(r, a)}</div>
      ${a.equipment ? '<small>' + itemOf(a) + '</small>' : ''}
      <small data-feedback>${a.equipment ? '' : itemOf(a)}</small>
      <div class="choices">${choices}</div></article>`;
  }).join('');
}

function shop(r, next) {
  if (!r.shop) return '';
  const options = Object.entries(ITEMS).map(([id, item]) => {
    const reduction = id === 'shield'
      ? ' · Na frente, cerca de ' + Math.round(item.def * E.COMBAT.defenseFactor) + ' a menos por golpe'
      : '';
    return [id, item.name, itemInfo(item) + reduction, item.cost];
  });
  const recovery = Math.round(100 * E.SHOP_HEAL_FRACTION);
  options.push(['heal', 'Curar equipe', 'Até ' + recovery + '% do HP de cada aliado', E.SERVICES.heal]);
  if (next.length > 1)
    options.push([
      'route',
      'Escolher rota',
      r.routeChoice ? 'Escolha já liberada' : 'Decida o próximo destino',
      E.SERVICES.route,
    ]);
  return `<section class="panel shop"><h2 tabindex="-1">Loja do bioma · ${amount(r.coins)}</h2>
    <p>Equipe os itens em Parceiros. Na derrota de um aliado, o equipamento volta ao inventário.</p>
    <small data-feedback>Inventário · ${r.inventory.length || 'Vazio'}</small>
    <div class="choices">${options
      .map(([id, title, effect, cost]) =>
        button(
          'buy',
          '<strong>' + esc(title) + '</strong><small>' + esc(effect) + '</small>' + amount(cost),
          'class="card" data-item="' + id + '"' + disabled(!r.canBuy(id)),
        ),
      )
      .join('')}</div></section>`;
}
function bossReport(r) {
  const move = r.lastWave?.bossMove;
  if (!move) return '';
  return E.BOSSES[r.biome].action + (move.uses > 1 ? ' ×' + move.uses : '') +
    (move.healed ? ' · +' + move.healed + ' HP do chefe' : '');
}

export function preparation(r, teamList, eggList) {
  const next = r.biomeWave >= WAVES ? BIOMES[r.biome].next : [];
  const pending = r.team.reduce((n, a) => n + a.pending, 0);
  const blocked = !!(r.eggOffers || pending);
  const last = r.lastWave;
  const postVictory = r.endless && r.victory && r.wave === E.FINAL_WAVE;
  const route = next.length > 1 && r.routeChoice;
  const advance = route
    ? next
        .map((id) =>
          button(
            'advance',
            esc(BIOMES[id].name),
            'data-route="' + id + '" class="primary"' + disabled(blocked),
          ),
        )
        .join('')
    : button(
        'advance',
        next.length > 1
            ? 'Sortear e avançar'
            : next.length
              ? 'Ir para ' + esc(BIOMES[next[0]].name)
              : 'Iniciar onda ' + (r.wave + 1),
        'class="primary"' + disabled(blocked),
      );
  const wave =
    last && r.wave
      ? '<p>' +
        count(last.kills, 'abate') +
        ' · +' +
        amount(last.coins) +
        (last.boss ? ' · Chefe vencido · ' + esc(last.boss) : '') +
        (last.bossMove ? ' · ' + esc(bossReport(r)) : '') +
        '</p>'
      : '';
  const losses = last?.losses?.length
    ? '<p class="danger">Baixas · ' +
      last.losses.map(name).join(', ') +
      '. Cada reposição começa na maturidade 1.</p>'
    : '';
  const recruits = r.eggOffers
    ? `<section class="panel"><div class="row">
    <h2 tabindex="-1">${r.replacements ? 'Reposição de aliado' : 'Novo aliado'}</h2>${reroll(r)}</div>
    <p>Reposições · ${r.replacements} / Recrutamentos normais · ${r.normalEggs}</p>
    ${
      r.profile.unlocked.filter((id) => SPECIES[id].stage === 0).length <= r.eggOffers.length
        ? '<p>Todos os ovos disponíveis já estão aqui.</p>'
        : ''
    }<small data-feedback></small>${eggList}</section>`
    : '';
  const boss =
    r.biomeWave === WAVES - 1
      ? '<p class="event">Próximo chefe · ' + esc(E.bossDescription(r.biome)) + '</p>'
      : '';
  const unlocked = last?.eggUnlocked
    ? `<p class="gain-note">Digiovo liberado · ${name(last.eggUnlocked)}. Você completou a Floresta Digital!</p>`
    : '';
  const first = r.profile.records.runs === 0;
  const tutorial = !r.wave
    ? '<p>Os parceiros atacam sozinhos. Toque em Mira para mudar o alvo. O primeiro recebe o dano e o excesso passa ao próximo.</p>'
    : first && pending && r.wave === 1
      ? '<p>Abra Dados para ver os caminhos. Afinidade favorece uma evolução elegível. A herança fica até o fim da aventura.</p>'
      : '';
  return `<div class="prep-grid"><div class="prep-main">
    <section class="panel prep-summary">
      <div class="title-row"><h1 tabindex="-1">${postVictory ? 'Preparar endless' : 'Preparação'}</h1>
        <button class="jump-team" data-jump="partners">Parceiros ↓</button></div>
      ${postVictory ? '<p>Sua vitória já conta. Use a loja e as cartas reservadas antes de continuar.</p>' : ''}
      ${wave}${losses}${unlocked}
      ${pending ? `<p><b>${pending} ${pending === 1 ? 'melhoria pendente' : 'melhorias pendentes'}</b> · Uma carta por maturidade ganha. A evolução acontece ao avançar.</p>` : ''}
      ${tutorial}${boss}<small data-feedback></small></section>
    ${recruits}${offers(r)}${shop(r, next)}
    <section class="panel advance"><h2 tabindex="-1">${next.length ? 'Próximo bioma' : 'Próxima onda'}</h2>
      ${next.length > 1 && !route ? '<p>' + next.map((id) => esc(BIOMES[id].name)).join(' ou ') + '</p>' : ''}
      ${blocked ? '<p>Conclua as escolhas pendentes para avançar.</p>' : ''}
      <small data-feedback></small>
      <div class="row">${advance}</div></section>
    </div>
    <aside class="panel" id="partners">
      <div class="title-row"><h2 tabindex="-1">Parceiros</h2>
        <button class="jump-team" data-jump="decisions">${blocked ? 'Escolhas ↑' : 'Avançar ↑'}</button></div>
      <p>Use as setas para definir a ordem do dano. A posição não altera o alcance. O HP não se recupera entre ondas.</p>
      ${teamList}<p>Inventário · ${r.inventory.map(itemName).join(', ') || 'Vazio'}</p>
    </aside></div>`;
}

export function results(r) {
  const won = r.phase === 'victory',
    v = r.results,
    p = r.profile;
  const reserved = r.team.reduce((total, a) => total + a.pending, 0);
  const ids = v ? [...new Set([...Object.keys(v.xp), ...Object.keys(v.marks)])] : [];
  const gains = ids
    .filter((id) => v.xp[id] || v.marks[id]?.length)
    .map(
      (id) =>
        '<li><b>' +
        name(id) +
        '</b> · +' +
        (v.xp[id] || 0) +
        ' XP · Nível ' +
        profileEntry(p, id).level +
        (v.marks[id]?.length ? '<br>Novos marcos · ' + v.marks[id].map(esc).join(', ') : '') +
        '</li>',
    )
    .join('');
  return `<section class="hero panel result"><small class="kicker">${r.endless ? 'ENDLESS' : 'AVENTURA'}</small>
    <h1>${won ? 'Aventura concluída!' : 'A equipe foi derrotada'}</h1>
    <p>${r.route.map((id) => esc(BIOMES[id].name)).join(' → ')}</p>
    <div class="chips"><span>Onda ${r.wave}</span><span>${count(r.kills, 'abate')}</span>
    <span>${v?.record ? 'Novo recorde' : 'Recorde'} · onda ${p.records.wave}</span></div>
    ${r.lastWave?.bossMove ? '<p>' + esc(E.bossLabel(r.biome) + ' · ' + bossReport(r)) + '</p>' : ''}
    ${won && r.endlessPrepPending
      ? `<p class="event">Vitória registrada. ${reserved ? count(reserved, 'escolha') + ' e a loja ficam disponíveis' : 'A loja fica disponível'} se você continuar no endless.</p>`
      : ''}
    ${!won && r.endless && r.victory ? '<p>A vitória na aventura está preservada.</p>' : ''}
    <div class="row">${won ? button('endless', 'Continuar endless', 'class="primary"') : ''}
      ${button('collection', 'Coleção')}${button('menu', 'Voltar ao menu')}</div>
    ${
      v
        ? `<h2>Progresso permanente</h2>
      <p>Moedas permanentes · +${esc(v.currency)} · Total ${p.currency}</p>
      <p>O XP considera o tempo em combate, o avanço e a contribuição de cada forma ativa.</p>
      <div class="goal">${profileGoal(p)}</div>
      ${v.unlocked.length ? '<p>Novas liberações · ' + v.unlocked.map(name).join(', ') + '</p>' : ''}
      ${gains ? '<ul class="results">' + gains + '</ul>' : ''}`
        : '<p>Consulte sua coleção para ver o progresso.</p>'
    }</section>`;
}
export function battle(r, teamList) {
  const tip = r.biomeWave === WAVES
    ? E.bossDescription(r.biome)
    : 'Toque no parceiro na arena para mirar. Dados e Coleção pausam. Menu reinicia a onda.';
  return `<div class="layout">
    <section class="panel info-panel" aria-label="Ritmo do combate">
      <h2>Combate automático</h2>
      <div class="row">
        ${button('pause', r.paused ? 'Continuar' : 'Pausar', `aria-pressed="${r.paused}"`)}
        ${button('speed', 'Velocidade ' + r.speed + '×')}
        <span id="battleStatus">${remaining(r.queue.length + r.enemies.length)}</span>
      </div>
      <small id="gameEvent" class="battle-note">${esc(tip)}</small>
      <div class="battle-help">
        <p>O primeiro parceiro absorve o dano. O excesso passa ao próximo.</p>
        ${r.biomeWave === WAVES ? '<p>Dados e Coleção pausam. Menu reinicia a onda.</p>' : ''}
        ${button('menu', 'Salvar e sair')}
      </div>
    </section>
    <div class="field ${esc(r.biome)}"><canvas id="arena" width="${arenaWidth}" height="${arenaHeight}" aria-label="Combate automático. Use os botões de mira da equipe."></canvas></div>
    <section class="panel team-panel">
      <h2 id="aimTitle" tabindex="-1">Mira por parceiro</h2>
      <div class="ally-list" id="allyList" aria-labelledby="aimTitle" style="--slots:${MAX_TEAM}">${teamList}</div>
    </section></div>`;
}

// A disappeared choice must not send focus to a purchase, another card or
// the start of the next wave. Focus its section or the next heading instead.
let intent, previous, flashTimer, arenaNodes, stopMeasuring;
document.addEventListener('click', (e) => {
  if (e.defaultPrevented) return;
  const b = e.target.closest('#main [data-act]');
  intent = b ? {
    ...b.dataset,
    label: b.querySelector('strong')?.textContent || b.textContent,
    owner: b.closest('.offer')?.querySelector('h3')?.textContent,
  } : null;
  const jump = e.target.closest('[data-jump]');
  if (jump) {
    const target = jump.dataset.jump === 'partners'
      ? document.querySelector('#partners h2')
      : document.querySelector('.prep-main .panel:has(.eggs) h2, .offer h3, .advance h2');
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start' });
  }
}, true);
document.addEventListener('change', (e) => {
  if (e.target.matches('#main [data-pref]'))
    document.body.classList.toggle(e.target.dataset.pref, e.target.checked);
  if (e.target.matches('[data-equip]')) intent = { act: 'equip', equip: e.target.dataset.equip };
}, true);

function flash(message, node = document.querySelector('#gameEvent')) {
  if (!message) return;
  document.querySelector('#gameAnnouncement').textContent = message;
  if (!node) return;
  if (node.id !== 'gameEvent') node.id = 'gameEvent';
  const battle = node.classList.contains('battle-note');
  if (battle && !node.dataset.tip) node.dataset.tip = node.textContent;
  node.textContent = message;
  node.classList.add('gain-note');
  clearTimeout(flashTimer);
  if (battle) {
    flashTimer = setTimeout(() => {
      node.textContent = node.dataset.tip;
      node.classList.remove('gain-note');
    }, 3600);
  }
}

function nextFocus(root, action) {
  if (!action) return null;
  const uid = action.equip || action.id;
  const partner = uid && root.querySelector('.ally[data-uid="' + uid + '"]');
  if (action.act === 'equip')
    return partner?.querySelector('[data-equip]') || partner?.querySelector('.name');
  if (action.act === 'card' || action.act === 'egg') {
    const same = action.act === 'card' ? root.querySelector('.offer[data-offer="' + uid + '"] h3') : null;
    return same || root.querySelector('.panel:has(.eggs) h2, .offer h3, .shop h2, .advance h2');
  }
  const controls = root.querySelectorAll('[data-act]:not(:disabled)');
  for (const button of controls) {
    if (Object.entries(button.dataset).every(([key, value]) => action[key] === value))
      return button;
  }
  if (action.act === 'buy') return root.querySelector('.shop h2');
  if (action.act === 'order') return partner?.querySelector('.name');
  if (action.act === 'reroll')
    return root.querySelector(uid ? '.offer[data-offer="' + uid + '"] h3' : '.panel:has(.eggs) h2');
  return null;
}

function feedbackSlot(root, next, act) {
  if (!act) return null;
  const panel = next?.closest('.ally, .panel');
  return root.querySelector('.battle-note') || panel?.querySelector('[data-feedback]') ||
    root.querySelector('.prep-summary [data-feedback]');
}

function eventMessage(r, act) {
  if (!r || !previous || r.id !== previous.id) return '';
  const evolutions = r.history.slice(previous.evolutions);
  if (evolutions.length > 1) return evolutions.length + ' evoluções · Confira a trajetória em Dados.';
  if (evolutions.length) return evolutions[0];
  if (!act) return '';
  if (act.act === 'cycle') {
    const a = r.team.find((a) => a.uid === Number(act.id));
    if (a) return slot(r, a) + ' · ' + SPECIES[a.species].name + ' · ' + TARGETS[a.target];
  }
  if (act.act === 'card') return (act.owner ? act.owner + ' recebeu ' : 'Carta · ') + act.label;
  if (act.act === 'egg') return act.label + ' entrou na equipe';
  if (act.act === 'reroll') return 'Novas opções · −' + (previous.coins - r.coins) + ' moedas';
  if (act.act === 'buy') {
    const effect = act.item === 'heal' ? 'Cura · +' + Math.ceil(r.hp - previous.hp) + ' HP' : act.label;
    return effect + ' · −' + (previous.coins - r.coins) + ' moedas';
  }
  if (act.act === 'order') return 'Ordem de dano atualizada';
  if (act.act === 'equip') return act.equip ? 'Item equipado' : 'Item devolvido ao inventário';
  return '';
}

// Account for the actual toolbar and text height, including the large-text
// preference. Reserve the full row of five live targets below the mobile arena.
function fitBattle(main) {
  const field = main.querySelector('.field');
  const list = main.querySelector('#allyList');
  const measure = () => {
    if (!field.isConnected) return;
    // When a short desktop window cannot fit the full fifth row, lift every
    // target into a single row at the top of the roster.
    const top = field.getBoundingClientRect().top + window.scrollY;
    const below = list.getBoundingClientRect().top >= field.getBoundingClientRect().bottom;
    if (below) list.classList.add('compact-aims');
    else {
      list.classList.remove('compact-aims');
      const last = [...list.querySelectorAll('.ally-aim')].at(-1);
      if (last && last.getBoundingClientRect().bottom + window.scrollY > window.innerHeight - 8)
        list.classList.add('compact-aims');
    }
    const reserve = below
      ? list.getBoundingClientRect().top - field.getBoundingClientRect().bottom +
        (list.querySelector('.ally-aim')?.offsetHeight || 44)
      : 0;
    const available = Math.max(140, window.innerHeight - top - reserve - 12);
    const width = Math.floor(available * (arenaWidth / arenaHeight));
    main.style.setProperty('--arena-max', width + 'px');
  };
  measure();
  const observer = new ResizeObserver(measure);
  for (const node of document.querySelectorAll('header, #saveStatus, .hud, .info-panel, .team-panel'))
    observer.observe(node);
  window.addEventListener('resize', measure);
  stopMeasuring = () => {
    observer.disconnect();
    window.removeEventListener('resize', measure);
    stopMeasuring = null;
  };
}

export function mount(main, html, screen, r = null) {
  const same = previous?.phase === screen && previous?.id === r?.id;
  const focused = main.contains(document.activeElement);
  const message = eventMessage(r, intent);
  const y = window.scrollY;
  stopMeasuring?.();
  clearTimeout(flashTimer);
  main.className = 'view-' + screen;
  main.innerHTML = html;
  arenaNodes = null;
  const next = same ? nextFocus(main, intent) : null;
  flash(message, feedbackSlot(main, next, intent));
  if (screen === 'battle') fitBattle(main);
  if (!same) {
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1') || main.querySelector('h2');
    if (heading && (focused || screen === 'victory' || screen === 'defeat')) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  } else if (intent && next) {
    if (focused) next.focus({ preventScroll: true });
    window.scrollTo(0, y);
    if (focused || ['egg', 'card'].includes(intent.act)) {
      const panel = next.closest('.offer');
      if (panel && panel.offsetHeight <= innerHeight) panel.scrollIntoView({ block: 'nearest' });
      else next.scrollIntoView({ block: 'nearest' });
    }
  }
  previous = { id: r?.id, phase: screen, evolutions: r?.history.length, coins: r?.coins, hp: r?.hp };
  intent = null;
}
function text(node, value) {
  if (node.textContent !== value) node.textContent = value;
}
function indexTeam(list) {
  return [...list.querySelectorAll('.ally')].map((root) => ({
    uid: Number(root.dataset.uid),
    hp: root.querySelector('[data-hp]'),
    hpBar: root.querySelector('.meter i'),
    maturity: root.querySelector('[data-maturity]'),
    target: root.querySelector('[data-priority]'),
    short: root.querySelector('.target-short'),
    control: root.querySelector('.ally-aim'),
    cooldown: root.querySelector('[data-cool]'),
    cooldownBar: root.querySelector('.cool i'),
  }));
}
export function updateBattle(r) {
  if (!arenaNodes) {
    const list = document.querySelector('#allyList');
    if (!list) return;
    arenaNodes = {
      list,
      allies: indexTeam(list),
      total: document.querySelector('#totalValue'),
      bar: document.querySelector('.health .meter i'),
      status: document.querySelector('#battleStatus'),
      bossUses: r.lastWave?.bossMove?.uses ?? 0,
      coins: document.querySelector('.hud .money'),
    };
  }
  const n = arenaNodes;
  if (r.lastWave?.bossMove?.uses > n.bossUses) {
    n.bossUses = r.lastWave.bossMove.uses;
    flash(E.bossLabel(r.biome) + ' · ' + bossReport(r));
  }
  if (n.allies.length !== r.team.length) {
    const focus = n.list.contains(document.activeElement) ? document.activeElement.dataset : null;
    const lost = r.fallen.slice(r.team.length - n.allies.length);
    n.list.innerHTML = team(r, false);
    n.allies = indexTeam(n.list);
    if (focus) (nextFocus(n.list, focus) || document.querySelector('#aimTitle'))?.focus({ preventScroll: true });
    flash('Baixa · ' + lost.map((a) => SPECIES[a.species].name).join(', '));
  }
  text(n.total, hpReading(r));
  n.bar.style.width = percent(r.hp, r.maxHp);
  text(n.status, remaining(r.queue.length + r.enemies.length));
  if (n.coins.dataset.value !== String(r.coins)) {
    n.coins.dataset.value = r.coins;
    n.coins.innerHTML = '<span role="img" aria-label="moedas">◈</span> ' + r.coins + '';
  }
  n.allies.forEach((row, i) => {
    const a = r.team[i],
      cd = stat(a).cd;
    text(row.hp, hpReading(a) + ' HP');
    text(row.maturity, 'Mat. ' + a.maturity);
    if (row.target.textContent !== TARGETS[a.target]) {
      text(row.target, TARGETS[a.target]);
      text(row.short, shortTargets[a.target]);
      row.control.setAttribute('aria-label', 'Mudar mira do ' + allyLabel(r, a) + '. Atual · ' + TARGETS[a.target]);
    }
    text(row.cooldown, a.cooldown > 0 ? 'Recarga · ' + a.cooldown.toFixed(1) + ' s' : 'Golpe pronto');
    row.hpBar.style.width = percent(a.hp, a.maxHp);
    row.cooldownBar.style.width = percent(cd - a.cooldown, cd);
  });
}
export function renderArena(r, image, canPlay = () => true) {
  const c = document.querySelector('#arena');
  if (!c) return;
  if (!c.onclick)
    c.onclick = (e) => {
      if (!canPlay() || document.querySelector('dialog[open]')) return;
      const b = c.getBoundingClientRect(),
        y = ((e.clientY - b.top) * arenaHeight) / b.height;
      if (y <= E.WALL - 10) return;
      const a = r.team[Math.floor(((e.clientX - b.left) * MAX_TEAM) / b.width)];
      if (a && r.cycle(a.uid)) {
        updateBattle(r);
        flash(slot(r, a) + ' · ' + SPECIES[a.species].name + ' · ' + TARGETS[a.target]);
      }
    };
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, arenaWidth, arenaHeight);
  ctx.fillStyle = '#0b1a28ce';
  ctx.fillRect(0, E.WALL, arenaWidth, E.COMBAT.teamHeight);
  ctx.fillStyle = '#8ae4cc';
  ctx.fillRect(0, E.WALL - 1, arenaWidth, 1);
  for (const e of r.enemies) {
    const sz = e.boss ? 65 : 38;
    image(ctx, e.enemyId, e.x, e.y, sz);
    ctx.fillStyle = '#0b1920';
    ctx.fillRect(e.x - sz / 2, e.y + sz / 2, sz, 5);
    ctx.fillStyle = e.boss ? '#ffcc76' : '#fa9d87';
    ctx.fillRect(e.x - sz / 2, e.y + sz / 2, (sz * e.hp) / e.maxHp, 5);
    if (e.boss) {
      ctx.fillStyle = '#281710';
      ctx.fillRect(e.x - 24, e.y + sz / 2 + 5, 48, 17);
      ctx.fillStyle = '#ffcc76';
      ctx.font = 'bold 12px system-ui';
      ctx.fillText('CHEFE', e.x - 19, e.y + sz / 2 + 18);
    }
  }
  for (const p of r.projectiles) {
    ctx.fillStyle = '#fffaca';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of r.fx) {
    ctx.font = 'bold 14px system-ui';
    ctx.strokeStyle = '#081721';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  r.team.forEach((a, i) => {
    const x = E.allyX(i);
    const slotWidth = arenaWidth / MAX_TEAM;
    const barWidth = Math.min(52, slotWidth - 4);
    const barY = arenaHeight - 12;
    const badgeX = x - slotWidth / 2 + 2;
    image(ctx, a.species, x, E.WALL + 25, Math.min(48, barWidth));
    ctx.fillStyle = '#081721';
    ctx.fillRect(x - barWidth / 2, barY, barWidth, 6);
    ctx.fillStyle = '#81ecaf';
    ctx.fillRect(x - barWidth / 2, barY, (barWidth * a.hp) / a.maxHp, 6);
    ctx.fillStyle = '#10202b';
    ctx.fillRect(badgeX, E.WALL + 1, 16, 18);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui';
    ctx.fillText('' + (i + 1), badgeX + 4, E.WALL + 15);
  });
}
