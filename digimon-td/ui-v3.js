// Views for the active adventure. This module never writes to a save or advances the engine.
import * as E from './engine-v3.js';
const { SPECIES, BIOMES, ITEMS, TARGETS, MAX_TEAM, WAVES, stat, profileEntry } = E;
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
    r && r.wave
      ? '<p class="current">' +
        esc(BIOMES[r.biome].name) +
        ' · Onda ' +
        r.wave +
        (r.endless ? ' · Endless' : '') +
        ' · ' +
        ({ prep: 'Preparação', battle: 'Início da onda', defeat: 'Derrota', victory: 'Vitória' }[r.phase] ||
          '') +
        '</p>'
      : '';
  return `<section class="hero panel home">
    <small class="kicker">AVENTURA ROGUELITE</small><h1>Mundo Digital</h1>
    <p>Escolha um Digiovo, forme sua equipe e descubra novos caminhos de evolução.</p>
    ${summary || ''}
    <div class="row">${r ? button('resume', end ? 'Ver resultado' : 'Retomar aventura', 'class="primary"') : ''}
      ${button('new', 'Nova aventura', r && !end ? '' : 'class="primary"')}${button('collection', 'Coleção')}</div>
    <div class="chips"><span>Recorde · onda ${p.records.wave}</span><span>Vitórias · ${p.records.wins}</span>
      <span>Espécies · ${p.unlocked.length}/${Object.keys(SPECIES).length}</span></div>
    <p class="hint">Os parceiros atacam sozinhos. Escolha melhorias entre ondas. Se sair no combate, a onda recomeça do início.</p>
    ${preferences()}
  </section>`;
}

function paths(p, s) {
  if (!p.seen.includes(s.id)) return '';
  if (!s.next.length) return '<small>Forma final</small>';
  return (
    '<small>Evoluções · ' +
    s.next
      .map((id) => (p.seen.includes(id) ? name(id) : p.unlocked.includes(id) ? 'Caminho liberado' : '?'))
      .join(' / ') +
    '</small>'
  );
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
export function collection(p) {
  const status = (s) => (p.seen.includes(s.id) ? 0 : p.unlocked.includes(s.id) ? 1 : 2);
  const tiles = Object.values(SPECIES)
    .sort((a, b) => status(a) - status(b))
    .map((s) => {
      const seen = p.seen.includes(s.id),
        free = p.unlocked.includes(s.id),
        v = profileEntry(p, s.id);
      if (!seen && !free)
        return '<article class="card locked"><b aria-hidden="true">?</b><small>Espécie desconhecida</small></article>';
      const marks = v.marks.map((m) => '<li>' + esc(m) + '</li>').join('');
      return `<article class="card species">${sprite(s.id)}<strong>${name(s.id)}</strong>
      <small>${seen ? 'Descoberto' : 'Ainda não usado'} · ${free ? 'Liberado' : 'Bloqueado'}</small>
      <small>Nível ${v.level} · ${v.xp} XP</small>${paths(p, s)}
      ${marks ? '<details><summary>Marcos (' + v.marks.length + ')</summary><ul>' + marks + '</ul></details>' : '<small>Sem marcos</small>'}</article>`;
    })
    .join('');
  return `<section class="panel"><div class="title-row"><h1>Coleção</h1>${button('menu', 'Voltar')}</div>
    <p>Os níveis e marcos fortalecem a espécie nas próximas aventuras. A maturidade de cada parceiro recomeça ao nascer.</p>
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
          'class="card" data-index="' + i + '"',
        ),
      )
      .join('') +
    '</div>'
  );
}
export function team(r, prep) {
  const parts = r.team.map((a, i) => {
    const attr = 'data-id="' + a.uid + '"',
      stats = stat(a),
      label = 'parceiro ' + (i + 1) + ', ' + name(a.species);
    const actions =
      button('cycle', 'Mira', attr + ' aria-label="Mudar mira do ' + label + '"') +
      button('details', 'Dados', attr + ' aria-label="Dados do ' + label + '"') +
      (prep
        ? button('order', '↑', attr + ' data-dir="-1" aria-label="Adiantar ' + label + '"' + disabled(!i)) +
          button(
            'order',
            '↓',
            attr + ' data-dir="1" aria-label="Recuar ' + label + '"' + disabled(i === r.team.length - 1),
          )
        : '');
    const inventory = prep
      ? '<div class="gear"><small>' +
        (a.equipment ? itemName(a.equipment) : 'Sem equipamento') +
        '</small>' +
        (a.equipment
          ? button(
              'equip',
              'Retirar',
              attr + ' data-index="-1" aria-label="Retirar equipamento do ' + label + '"',
            )
          : '') +
        (r.inventory.length
          ? '<select data-equip="' +
            a.uid +
            '" aria-label="Equipar ' +
            label +
            '"><option value="">Equipar item</option>' +
            r.inventory.map((id, j) => '<option value="' + j + '">' + itemName(id) + '</option>').join('') +
            '</select>'
          : '') +
        '</div>'
      : '';
    return `<article class="ally" data-uid="${a.uid}">
      <div class="portrait">${sprite(a.species)}<b>${i + 1}</b></div>
      <div><strong class="name">${name(a.species)}</strong>
        <small><span data-maturity>Maturidade ${a.maturity}</span> · <span data-hp>${hpReading(a)} HP</span></small>
        ${meter(a.hp, a.maxHp)}${
          prep
            ? '<small>ATQ ' + stats.attack + ' · DEF ' + stats.def + '</small>'
            : '<small data-cool>Recarga · ' + stats.cd.toFixed(2) + ' s</small>' + meter(1, 1, 'cool')
        }
        <small class="priority" data-priority>${esc(TARGETS[a.target])}</small></div>
      <div class="actionrow">${actions}</div>${inventory}</article>`;
  });
  for (let i = r.team.length; i < MAX_TEAM; i++)
    parts.push('<div class="empty-slot">' + (i + 1) + ' · Livre</div>');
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
  const known = s.next.filter((id) => p.seen.includes(id) || p.unlocked.includes(id));
  const options = known
    .map((id) => {
      if (!p.seen.includes(id)) return '<div class="event">Caminho liberado · requisitos a descobrir</div>';
      const req = E.evolutionConditions(a, id);
      const criteria = req.criteria
        .map(([key, ok]) => '<li>' + (ok ? 'Cumprido' : 'Falta') + ' · ' + esc(key) + '</li>')
        .join('');
      return `<div class="event"><strong>${name(id)}</strong> · ${E.eligible(a, p, id) ? 'Elegível' : p.unlocked.includes(id) ? 'Condições pendentes' : 'Bloqueada'}
      <br>Maturidade ${a.maturity}/${req.threshold} · KP ${req.kp}/${req.required} · Afinidade ${signed(a.affinity[id] || 0)}
      <ul>${criteria}</ul></div>`;
    })
    .join('');
  return `<div class="inspect">${sprite(a.species)}<div><small>Posição ${slot(r, a)} · Espécie nível ${level}</small>
    <h2>${name(a.species)}</h2><p>${esc(s.skill)} · ${esc(s.element)} · ${esc(s.type)}</p></div></div>
    <p>${esc(E.effectDescription(a))}</p>
    <div class="chips"><span>HP ${hpReading(a)}</span><span>ATQ ${v.attack}</span><span>DEF ${v.def}</span>
    <span>Recarga ${v.cd.toFixed(2)} s</span><span>Alcance ${v.range}</span></div>
    <p>Mira · ${esc(TARGETS[a.target])}</p><p>Maturidade ${a.maturity} · ${
      a.maturity >= E.CAP ? 'Limite atingido' : Math.floor(a.xp) + ' / ' + E.xpNeeded(a.maturity) + ' XP'
    }</p>
    <h3>Evoluções</h3>${s.next.length ? '<p>Cada condição cumprida vale 1 KP. Entre caminhos elegíveis, vence a maior afinidade. Em empate valem os KP e, por fim, o sorteio.</p>' : '<p>Forma final.</p>'}
    ${options}${known.length < s.next.length ? '<p>Há caminhos ainda desconhecidos.</p>' : ''}`;
}

export function intro(eggList) {
  return `<section class="panel hero"><small class="kicker">NOVA AVENTURA</small>
    <h1>Escolha seu primeiro Digiovo</h1>
    <p>Escolha um entre três. Você poderá recrutar até ${MAX_TEAM} parceiros e repetir espécies.</p>${eggList}</section>`;
}
function reroll(r, a) {
  return button(
    'reroll',
    'Trocar opções · ' + amount(E.REROLL_COST),
    (a ? 'data-id="' + a.uid + '"' : '') + disabled(!r.canReroll(a?.uid ?? null)),
  );
}
function offers(r) {
  // Keep the queue stable as the engine draws new cards for the same individual.
  return r.team
    .map((a) => {
      const offer = r.offers.find((o) => o.uid === a.uid);
      if (!offer) return '';
      const choices = offer.cards
        .map((c, i) => {
          const tendencies = SPECIES[a.species].next
            .map((id, j) => {
              const w = E.affinityFor(c, a.species, id);
              if (!w) return '';
              const title = r.profile.seen.includes(id) ? name(id) : 'Caminho ' + (j + 1);
              return title + ' ' + signed(w);
            })
            .filter(Boolean)
            .join(' · ');
          const preview = E.cardPreview(a, c);
          const body = `<strong>${esc(c.name)}</strong><span>${esc(preview)}</span>
        ${preview !== c.desc && c.id !== 'talent' ? '<small>' + esc(c.desc) + '</small>' : ''}
        <small class="bonus">Herança · ${esc(c.inherit)}</small>
        ${tendencies ? '<small>Afinidade · ' + tendencies + '</small>' : ''}`;
          return button('card', body, 'class="card" data-id="' + a.uid + '" data-index="' + i + '"');
        })
        .join('');
      return `<article class="panel offer" data-offer="${a.uid}">
      <div class="row"><h3>${slot(r, a)} · ${name(a.species)} <small>×${a.pending}</small></h3>${reroll(r, a)}</div>
      <div class="choices">${choices}</div></article>`;
    })
    .join('');
}
function shop(r, next) {
  if (!r.shop) return '';
  const options = Object.entries(ITEMS).map(([id, item]) => [id, item.name, itemInfo(item), item.cost]);
  options.push(['heal', 'Curar equipe', 'Até 35% do HP de cada aliado', E.SERVICES.heal]);
  if (next.length > 1)
    options.push([
      'route',
      'Escolher rota',
      r.routeChoice ? 'Escolha já liberada' : 'Decida o próximo destino',
      E.SERVICES.route,
    ]);
  return `<section class="panel shop"><h2>Loja do bioma · ${amount(r.coins)}</h2>
    <p>Equipe os itens em Parceiros. Na derrota de um aliado, o equipamento volta ao inventário.</p>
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
export function preparation(r, teamList, eggList) {
  const next = r.biomeWave >= WAVES ? BIOMES[r.biome].next : [];
  const pending = r.team.reduce((n, a) => n + a.pending, 0);
  const blocked = !!(r.eggOffers || pending);
  const last = r.lastWave,
    final = r.shop && !next.length && !r.endless;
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
        final
          ? 'Concluir aventura'
          : next.length > 1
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
        '</p>'
      : '';
  const losses = last?.losses?.length
    ? '<p class="danger">Baixas · ' +
      last.losses.map(name).join(', ') +
      '. Cada reposição começa na maturidade 1.</p>'
    : '';
  const recruits = r.eggOffers
    ? `<section class="panel"><div class="row">
    <h2>${r.replacements ? 'Reposição de aliado' : 'Novo aliado'}</h2>${reroll(r)}</div>
    <p>Reposições · ${r.replacements} / Recrutamentos normais · ${r.normalEggs}</p>
    ${
      r.profile.unlocked.filter((id) => SPECIES[id].stage === 0).length <= r.eggOffers.length
        ? '<p>Todos os ovos disponíveis já estão aqui.</p>'
        : ''
    }${eggList}</section>`
    : '';
  const boss =
    r.biomeWave === WAVES - 1
      ? '<p class="event">Próximo chefe · ' + esc(E.bossDescription(r.biome)) + '</p>'
      : '';
  return `<div class="prep-grid"><div class="prep-main">
    <section class="panel"><h1>Preparação</h1>${wave}${losses}
      ${pending ? '<p><b>' + pending + ' ' + (pending === 1 ? 'melhoria pendente' : 'melhorias pendentes') + '</b> · Escolha uma carta por maturidade ganha. A evolução acontece ao avançar.</p>' : ''}
      ${pending && r.profile.records.runs === 0 ? '<p>Abra Dados para ver os requisitos. A afinidade favorece um caminho elegível. A herança fica até o fim da aventura.</p>' : ''}
      ${!r.wave ? '<p>A equipe ataca sozinha. Toque em Mira para mudar o alvo de um parceiro. O primeiro da fila recebe o dano e o excesso passa ao próximo.</p>' : ''}
      ${boss}</section>
    ${recruits}${offers(r)}${shop(r, next)}
    <section class="panel advance"><h2>${final ? 'Conclusão' : next.length ? 'Próximo bioma' : 'Próxima onda'}</h2>
      ${next.length > 1 && !route ? '<p>' + next.map((id) => esc(BIOMES[id].name)).join(' ou ') + '</p>' : ''}
      ${blocked ? '<p>Conclua as escolhas pendentes para avançar.</p>' : ''}
      <div class="row">${advance}</div></section>
    </div><aside class="panel"><h2>Parceiros</h2>
    <p>O dano segue a fila. Mudar a ordem não altera o alcance. O HP não se recupera entre ondas.</p>
    ${teamList}<p>Inventário · ${r.inventory.map(itemName).join(', ') || 'Vazio'}</p></aside></div>`;
}

export function results(r) {
  const won = r.phase === 'victory',
    v = r.results,
    p = r.profile;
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
  return `<section class="hero panel"><small class="kicker">${r.endless ? 'ENDLESS' : 'AVENTURA'}</small>
    <h1>${won ? 'Aventura concluída!' : 'A equipe foi derrotada'}</h1>
    <p>${r.route.map((id) => esc(BIOMES[id].name)).join(' → ')}</p>
    <div class="chips"><span>Onda ${r.wave}</span><span>${count(r.kills, 'abate')}</span>
    <span>${v?.record ? 'Novo recorde' : 'Recorde'} · onda ${p.records.wave}</span></div>
    <div class="row">${won ? button('endless', 'Continuar endless', 'class="primary"') : ''}
      ${button('collection', 'Coleção')}${button('menu', 'Voltar ao menu')}</div>
    ${
      v
        ? `<h2>Progresso permanente</h2>
      <p>Moedas permanentes · +${esc(v.currency)} · Total ${p.currency}</p>
      ${v.unlocked.length ? '<p>Novas liberações · ' + v.unlocked.map(name).join(', ') + '</p>' : ''}
      ${gains ? '<ul class="results">' + gains + '</ul>' : ''}`
        : '<p>Consulte sua coleção para ver o progresso.</p>'
    }</section>`;
}
export function battle(r, teamList) {
  return `<div class="layout">
    <section class="panel info-panel"><h2>Combate automático</h2>
      <div class="row">${button('pause', r.paused ? 'Continuar' : 'Pausar')}${button('speed', 'Velocidade ' + r.speed + '×')}</div>
      <p id="battleStatus">${remaining(r.queue.length + r.enemies.length)}</p>
      <small>Toque no parceiro ou em Mira para mudar o alvo.</small>
      ${r.biomeWave === WAVES ? '<small class="boss">' + esc(E.bossDescription(r.biome)) + '</small>' : ''}
      ${button('menu', 'Salvar e sair')}</section>
    <div class="field ${esc(r.biome)}"><canvas id="arena" width="360" height="570" aria-label="Combate automático. Use os botões de mira da equipe."></canvas></div>
    <section class="panel team-panel"><h2>Ordem de dano</h2>
      <div class="ally-list" id="allyList">${teamList}</div>
    </section></div>`;
}

// Keep keyboard focus across deliberate view redraws. During the battle the HUD
// updates existing text and meters, replacing only the roster after a loss.
let intent, previous, flashTimer, arenaNodes;
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest('#main [data-act]');
    intent = b ? { ...b.dataset, label: b.querySelector('strong')?.textContent || b.textContent } : null;
  },
  true,
);
document.addEventListener(
  'change',
  (e) => {
    if (e.target.matches('#main [data-pref]'))
      document.body.classList.toggle(e.target.dataset.pref, e.target.checked);
    if (e.target.matches('[data-equip]')) intent = { act: 'equip', equip: e.target.dataset.equip };
  },
  true,
);

function flash(message) {
  if (!message) return;
  let node = document.querySelector('#gameEvent');
  if (!node) {
    node = document.createElement('div');
    node.id = 'gameEvent';
    node.setAttribute('role', 'status');
    document.body.append(node);
  }
  const field = document.getElementById('arena');
  if (field) {
    const bounds = field.getBoundingClientRect();
    node.style.setProperty(
      '--flash-y',
      Math.max(10, Math.min(window.innerHeight * 0.48, bounds.top + 8)) + 'px',
    );
  }
  node.textContent = message;
  node.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    node.hidden = true;
  }, 3600);
}

function nextFocus(root, action) {
  if (!action) return null;
  if (action.equip)
    return root.querySelector(
      'select[data-equip="' + action.equip + '"], .ally[data-uid="' + action.equip + '"] button',
    );
  const controls = [...root.querySelectorAll('[data-act]:not(:disabled)')];
  return (
    controls.find((b) => Object.entries(b.dataset).every(([k, v]) => action[k] === v)) ||
    controls.find((b) => b.dataset.act === action.act && b.dataset.id === action.id) ||
    controls.find((b) => ['egg', 'card', 'advance'].includes(b.dataset.act))
  );
}

function eventMessage(r, act) {
  if (!r || !previous || r.id !== previous.id) return '';
  const evolutions = r.history.slice(previous.evolutions);
  if (evolutions.length) return evolutions.join(' · ');
  if (!act) return '';
  if (act.act === 'cycle') {
    const a = r.team.find((a) => a.uid === Number(act.id));
    if (a) return slot(r, a) + ' · ' + SPECIES[a.species].name + ' · ' + TARGETS[a.target];
  }
  if (act.act === 'card') return act.label + ' · melhoria aplicada';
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

export function mount(main, html, screen, r = null) {
  const same = previous?.phase === screen && previous?.id === r?.id;
  const focused = main.contains(document.activeElement);
  const message = eventMessage(r, intent);
  const keepScroll = same && (intent?.act === 'order' || intent?.act === 'equip' || intent?.act === 'buy');
  const y = window.scrollY;
  main.className = 'view-' + screen;
  main.innerHTML = html;
  arenaNodes = null;
  if (!same) {
    window.scrollTo(0, 0);
    const heading = main.querySelector('h1,h2');
    if (heading && focused) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    const old = document.querySelector('#gameEvent');
    if (old) old.hidden = true;
  } else if (intent) {
    const next = nextFocus(main, intent);
    if (next && focused) next.focus({ preventScroll: true });
    if (keepScroll) window.scrollTo(0, y);
    if (next && (focused || ['egg', 'card'].includes(intent.act))) next.scrollIntoView({ block: 'nearest' });
  }
  previous = { id: r?.id, phase: screen, evolutions: r?.history.length, coins: r?.coins, hp: r?.hp };
  intent = null;
  flash(message);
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
      coins: document.querySelector('.hud .money'),
    };
  }
  const n = arenaNodes;
  if (n.allies.length !== r.team.length) {
    const focus = n.list.contains(document.activeElement) ? document.activeElement.dataset : null;
    const lost = r.fallen.slice(r.team.length - n.allies.length);
    n.list.innerHTML = team(r, false);
    n.allies = indexTeam(n.list);
    if (focus) nextFocus(n.list, focus)?.focus({ preventScroll: true });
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
    text(row.maturity, 'Maturidade ' + a.maturity);
    text(row.target, TARGETS[a.target]);
    text(row.cooldown, a.cooldown > 0 ? 'Recarga · ' + a.cooldown.toFixed(1) + ' s' : 'Golpe pronto');
    row.hpBar.style.width = percent(a.hp, a.maxHp);
    row.cooldownBar.style.width = percent(cd - a.cooldown, cd);
  });
}
export function renderArena(r, image) {
  const c = document.querySelector('#arena');
  if (!c) return;
  if (!c.onclick)
    c.onclick = (e) => {
      const b = c.getBoundingClientRect(),
        y = ((e.clientY - b.top) * 570) / b.height;
      if (y <= 500) return;
      const a = r.team[Math.floor(((e.clientX - b.left) * MAX_TEAM) / b.width)];
      if (a && r.cycle(a.uid)) {
        updateBattle(r);
        flash(slot(r, a) + ' · ' + SPECIES[a.species].name + ' · ' + TARGETS[a.target]);
      }
    };
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 360, 570);
  ctx.fillStyle = '#0b1a28ce';
  ctx.fillRect(0, 510, 360, 60);
  ctx.fillStyle = '#8ae4cc';
  ctx.fillRect(0, 509, 360, 1);
  for (const e of r.enemies) {
    const sz = e.boss ? 65 : 38;
    image(ctx, e.name.toLowerCase().replace(/[^a-z0-9]/g, ''), e.x, e.y, sz);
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
    const x = ((i + 0.5) * 360) / MAX_TEAM;
    image(ctx, a.species, x, 535, 48);
    ctx.fillStyle = '#081721';
    ctx.fillRect(x - 26, 558, 52, 6);
    ctx.fillStyle = '#81ecaf';
    ctx.fillRect(x - 26, 558, (52 * a.hp) / a.maxHp, 6);
    ctx.fillStyle = '#10202b';
    ctx.fillRect(x - 34, 511, 16, 18);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui';
    ctx.fillText('' + (i + 1), x - 30, 525);
  });
}
