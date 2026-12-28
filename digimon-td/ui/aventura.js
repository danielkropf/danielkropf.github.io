// Preparação e entrada. Identidade = uid, a posição apenas indica a ordem do dano.
import * as E from '../engine-v3.js';
import {
  esc,
  name,
  localized,
  format,
  duration,
  showCard,
  signed,
  count,
  compactList,
  icon,
  flag,
  btn,
  square,
  disabled,
  bar,
  hp,
  number,
  head,
  coin,
  scene,
  sprite,
  slot,
  pathName,
  itemInfo,
  itemName,
  bossReport,
  pending,
  inspect,
  identity,
  hpReading,
  allyLabel,
  priority,
  boss,
  options,
  tools,
} from './base.js';
const { SPECIES, BIOMES, ITEMS, TARGETS, MAX_TEAM, WAVES, stat } = E;

const eggStyles = {
  area: ['flame', 'spark', 'Dano em área'],
  slow: ['frost', 'aim', 'Lentidão'],
  multi: ['nature', 'lightning', 'Disparo rápido'],
  chain: ['flame', 'lightning', 'Descarga elétrica'],
  poison: ['nature', 'spark', 'Veneno contínuo'],
  push: ['frost', 'forward', 'Repulsão em área'],
  pierce: ['flame', 'sword', 'Disparo perfurante'],
  heal: ['nature', 'plus', 'Ataque e cura'],
};
function eggs(r) {
  return `<div class="eggs" role="group" aria-label="Escolha um entre ${r.eggOffers.length} parceiros">
    ${r.eggOffers
      .map((id, i) => {
        const s = SPECIES[id];
        const [tone, glyph, desc] = eggStyles[s.kind] || ['nature', 'spark', s.skill];
        const attack = s.attack + E.permanentBonus(r.profile, id).attack;
        return `<button type="button" class="card option egg ${tone}" data-act="egg" data-egg="${esc(id)}" data-index="${i}">
        <span class="sr-only">Escolher </span>
        <span class="egg-stage">${sprite(id, true)}<span class="plinth"></span></span>
        <span class="egg-info"><strong>${name(id)}</strong>
          <span class="trait">${icon(glyph)}${esc(desc)}</span>
          <span class="mini">ATQ ${format(attack)} a cada <span class="timing">${duration(s.cd)}</span></span>
        </span><span class="take">${icon('play')}</span>
      </button>`;
      })
      .join('')}</div>`;
}
export function intro(r) {
  return scene(`${head('Escolha um Digiovo', '', options())}${eggs(r)}`, 'egg-world');
}

const cardStyle = {
  attack: ['sword', 'power'],
  def: ['shield', 'distance'],
  cd: ['forward', 'distance'],
  range: ['aim', 'distance'],
  hp: ['heart', 'heal'],
  heal: ['plus', 'heal'],
  talent: ['spark', 'skill'],
  global: ['lightning', 'power'],
  navigation: ['mountain', 'skill'],
  veteran: ['star', 'power'],
};
function upgrade(r, a, c, i) {
  const s = SPECIES[a.species],
    [glyph, tone] = cardStyle[c.id] || ['spark', 'skill'];
  const weights = s.next.map((id) => [id, E.affinityFor(c, a.species, id)]).filter(([, w]) => w);
  const tendencies = weights.map(([id, w]) => pathName(r.profile, s, id) + ' ' + signed(w)).join(' / ');
  const raw = E.cardPreview(a, c);
  const parts = c.id === 'talent' && raw.match(/^(.+ → [\d.,%]+) (.+)$/);
  const preview =
    c.id === 'navigation'
      ? 'Escolha o próximo bioma'
      : c.id === 'range'
        ? raw.replace(/^Alcance /, '')
        : parts
          ? parts[1]
          : raw;
  // Explicitar só o que os valores antes e depois não representam.
  const benefit = parts
    ? parts[2]
    : c.id === 'hp'
      ? signed(E.CARD_POWER.hp) + ' HP atual'
      : c.id === 'heal'
        ? 'Até ' + format(E.CARD_POWER.heal * 100) + '% do HP máximo'
        : c.id === 'cd'
          ? '−' + format((1 - E.COMBAT.cooldownFactor) * 100) + '% de recarga'
          : '';
  const after = c.id === 'heal' ? 'nenhuma' : c.id === 'navigation' ? 'até a bifurcação' : c.inherit;
  return `<button type="button" class="card upgrade ${tone}" data-act="card" data-id="${a.uid}"
      data-index="${i}" data-card="${esc(c.id)}" data-left="${a.pending}">
    <span class="sr-only">Escolher para ${allyLabel(r, a)}. </span>
    <span class="upgrade-head"><span class="glyph">${icon(glyph)}</span><strong>${showCard(c)}</strong></span>
    <span class="effect">${localized(preview)}</span>
    ${benefit ? '<span class="benefit">' + localized(benefit) + '</span>' : ''}
    <span class="inherit">${icon('spark')}<span>Herança <b>${localized(after)}</b></span></span>
    <span class="affinity">${icon(weights.length ? 'up' : 'info')}<span>${tendencies ? 'Afinidade · ' + tendencies : 'Sem afinidade'}</span></span>
  </button>`;
}
const missingCoins = (n) => (n === 1 ? 'Falta ' : 'Faltam ') + count(n, 'moeda');
function reroll(r, a) {
  const label =
    'Trocar opções ' + (a ? 'do ' + allyLabel(r, a) : 'de Digiovos') + ' por ' + count(E.REROLL_COST, 'moeda');
  const available = r.canReroll(a?.uid ?? null);
  return btn(
    'reroll',
    'Trocar ' + coin(E.REROLL_COST),
    'redo',
    'quiet compact',
    (a ? 'data-id="' + a.uid + '" ' : '') + 'aria-label="' + label + '"' + disabled(!available),
  );
}
function rerollHint(r, a) {
  if (r.canReroll(a?.uid ?? null)) return '';
  const empty = !a && r.availableEggs().every((id) => r.eggOffers.includes(id));
  return (
    '<p class="mini">' +
    (empty
      ? 'Sem outros Digiovos'
      : r.coins < E.REROLL_COST
        ? missingCoins(E.REROLL_COST - r.coins)
        : 'Sem outras opções') +
    '</p>'
  );
}
function offer(r, a) {
  const choices = r.offers.find((o) => o.uid === a.uid).cards;
  return `<article class="offer prep-stage" data-offer="${a.uid}" aria-labelledby="offer-${a.uid}">
    <div class="focus-partner">
      <div class="hero-art">${sprite(a.species)}</div>
      <div class="identity">
        <h2 class="row" id="offer-${a.uid}" tabindex="-1">${number(slot(r, a))}<span>${name(a.species)}</span></h2>
        <span class="mini vitals"><span>Mat. ${a.maturity}</span><span>${hpReading(a)} HP</span></span>${bar(a.hp, a.maxHp)}
      </div>${inspect(r, a, 'offer')}
    </div>
    <div class="instructions">
      <h3>${a.pending > 1 ? count(a.pending, 'carta restante', 'cartas restantes') : 'Escolha uma carta'}</h3>
      ${reroll(r, a)}
    </div>
    <div class="offers">${choices.map((c, i) => upgrade(r, a, c, i)).join('')}</div>
    ${rerollHint(r, a)}
    ${r.wave === 1 && !r.profile.records.runs ? '<p class="mini note">Cada ponto de maturidade dá uma carta. A afinidade favorece um caminho. Ao evoluir, a herança fica e a afinidade zera.</p>' : ''}
  </article>`;
}
function recruit(r) {
  const replacement = r.replacements > 0;
  const amount = replacement ? r.replacements : r.normalEggs;
  return `<section class="prep-stage recruitment" id="recruits">
    <div class="instructions"><h2 tabindex="-1">${replacement ? 'Reposição' : 'Reforço'}${amount > 1 ? ' · ' + count(amount, 'Digiovo') : ''}</h2>${reroll(r)}</div>
    ${
      replacement
        ? '<p class="mini">Maturidade 1' +
          (r.normalEggs ? ' · ' + count(r.normalEggs, 'reforço em seguida', 'reforços em seguida') : '') +
          '</p>'
        : r.wave === E.RECRUIT[0] && !r.profile.records.runs
          ? '<p class="mini">Parceiros da mesma espécie evoluem separadamente.</p>'
          : ''
    }
    ${eggs(r)}${rerollHint(r)}
  </section>`;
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

function firstPartner(r, mission) {
  const a = r.team[0],
    stats = stat(a);
  return scene(
    `<div id="decisions">${head(mission, '', coin(r.coins))}</div>
    <section class="prep-stage first-prep" id="partners">
      <div class="ally first-ally" data-uid="${a.uid}">
        <div class="hero-art">${sprite(a.species)}</div>
        <div class="stack">
          <div class="between"><h2 tabindex="-1">${name(a.species)}</h2>${inspect(r, a, 'start')}</div>
          <div>${hp(a)}${bar(a.hp, a.maxHp)}</div>
          <p class="mini">Mat. ${a.maturity} · ATQ ${format(stats.attack)} · DEF ${format(stats.def)}</p>
          ${aim(r, a)}
        </div>
      </div>
      ${
        !r.profile.records.runs
          ? `<div class="notice">
        <p>O ataque é automático. Use a mira para mudar o alvo.</p>
        <p>Sem cura automática entre ondas. Com <span class="unit">0 HP</span>, o parceiro sai da aventura.</p>
      </div>`
          : ''
      }
      ${advance(r, [])}
    </section>${tools()}`,
    'prep-world starting',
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

const target = (where, text, symbol, style = 'quiet') =>
  btn('jump', text, symbol, style, 'data-jump="' + where + '"');

function queue(r, current) {
  return `<aside class="prep-list panel stack" aria-label="Equipe e próximas escolhas">
    <div class="between"><h2>Equipe ${r.team.length}/${MAX_TEAM}</h2>${hp(r)}</div>
    <div class="queue">${r.team
      .map((a) => {
        const chosen = a.uid === current;
        const action = a.pending
          ? btn(
              'select-offer',
              count(a.pending, 'carta'),
              chosen ? 'check' : '',
              'compact',
              `data-id="${a.uid}" aria-pressed="${chosen}" aria-label="Ver ${count(a.pending, 'carta')} do ${allyLabel(r, a)}"`,
            )
          : inspect(r, a, 'queue');
        return `<article class="partner" data-clamp>${identity(r, a, action)}</article>`;
      })
      .join('')}</div>
    <div class="queue-links">
      ${target('partners', 'Fila e itens', 'team')}
      ${r.shop && current && r.eggOffers ? target('shop', 'Loja', 'coin') : ''}
      ${r.eggOffers && current ? target('recruits', r.replacements ? 'Reposição' : 'Reforço', 'plus') : ''}
    </div>
  </aside>`;
}

function lineup(r) {
  return `<section id="partners" class="stack line-section" aria-labelledby="teamTitle">
    <div class="between">
      <h2 id="teamTitle" tabindex="-1">Fila e itens</h2>
      ${target('decisions', 'Preparação', 'up', 'compact')}
    </div>
    ${r.team.length > 1 ? '<p class="mini">A posição 1 recebe o dano. O excesso passa ao próximo.</p>' : ''}
    <div class="formation">${r.team.map((a, i) => prepAlly(r, a, i)).join('')}</div>
    ${r.inventory.length ? '<p class="mini">Inventário · ' + compactList(r.inventory.map((id) => esc(ITEMS[id].name))) + '</p>' : ''}
    ${r.team.some((a) => a.equipment) || r.inventory.length ? '<p class="mini">Se o parceiro cair, o item volta ao inventário.</p>' : ''}
    ${tools()}
  </section>`;
}

const itemStyle = {
  claw: ['sword', 'gold'],
  shield: ['shield', 'blue'],
  core: ['lightning', 'violet'],
  heal: ['plus', 'mint'],
  route: ['mountain', 'gold'],
};
function storeItem(r, id, title, effect, cost) {
  const [glyph, tone] = itemStyle[id] || ['star', 'gold'];
  const owned = r.inventory.filter((x) => x === id).length + r.team.filter((a) => a.equipment === id).length;
  const blocked = !r.canBuy(id);
  const status =
    id === 'route' && r.routeChoice
      ? 'Mapa ativo'
      : id === 'heal' && r.team.every((a) => a.hp >= a.maxHp)
        ? 'HP cheio'
        : r.coins < cost
          ? missingCoins(cost - r.coins)
          : '';
  return `<button type="button" class="option store-item ${tone}" data-act="buy" data-item="${id}" ${disabled(blocked)}>
    <span class="sr-only">Comprar </span>
    <span class="glyph">${icon(glyph)}</span>
    <span class="product"><strong>${esc(title)}</strong><span class="mini">${effect}</span>
      ${owned ? '<span class="mini mint">Você tem ' + owned + '</span>' : ''}
      ${status ? '<span class="mini gold">' + status + '</span>' : ''}</span>${coin(cost)}</button>`;
}
function shop(r, next) {
  if (!r.shop) return '';
  const sale = Object.entries(ITEMS).map(([id, item]) =>
    storeItem(
      r,
      id,
      item.name,
      itemInfo(item) +
        (id === 'shield'
          ? ' · Na frente, cerca de −' + Math.round(item.def * E.COMBAT.defenseFactor) + ' de dano por golpe'
          : ''),
      item.cost,
    ),
  );
  const amount = r.team.reduce(
    (sum, a) => sum + Math.min(a.maxHp - a.hp, Math.ceil(a.maxHp * E.SHOP_HEAL_FRACTION)),
    0,
  );
  sale.push(
    storeItem(
      r,
      'heal',
      'Curar equipe',
      (amount ? '+' + format(amount) + '&nbsp;HP no total · até ' : 'Até ') +
        Math.round(100 * E.SHOP_HEAL_FRACTION) +
        '% por parceiro',
      E.SERVICES.heal,
    ),
  );
  if (next.length > 1)
    sale.push(storeItem(r, 'route', 'Mapa digital', 'Escolha o próximo bioma', E.SERVICES.route));
  return `<section class="shop stack" id="shop" aria-label="Loja">
    <div class="scene-head">${square('jump', 'Voltar à preparação', 'back', 'data-jump="decisions"')}
      <div><h2 tabindex="-1">Loja</h2></div>${coin(r.coins)}
    </div>
    <div class="shop-layout">
      <div class="shop-list">${sale.join('')}</div>
      <aside class="panel shop-map stack">
        ${r.inventory.length ? '<p class="mini">Inventário · ' + compactList(r.inventory.map((id) => esc(ITEMS[id].name))) + '</p>' : ''}
        ${
          next.length
            ? `<div class="route-map">${flag('Próximo bioma', 'mountain')}
          <h3>${next.map((id) => esc(BIOMES[id].name)).join(' <span>ou</span> ')}</h3></div>`
            : ''
        }
        ${next.length > 1 ? `<p class="mini">${r.routeChoice ? 'Destino à sua escolha' : 'Sem mapa, o destino é sorteado.'}</p>` : ''}
        ${target('partners', 'Fila e itens', 'team', '')}
      </aside>
    </div>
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

function advance(r, next, solo = false) {
  const left = pending(r),
    blocked = !!(r.eggOffers || left);
  const remaining = [r.eggOffers && count(r.replacements + r.normalEggs, 'Digiovo'), left && count(left, 'carta')]
    .filter(Boolean)
    .join(' e ');
  const route = next.length > 1 && r.routeChoice;
  const controls = route
    ? next
        .map((id) =>
          btn(
            'advance',
            esc(BIOMES[id].name),
            'mountain',
            'primary',
            'data-route="' + id + '"' + disabled(blocked),
          ),
        )
        .join('')
    : btn(
        'advance',
        next.length > 1
          ? 'Sortear e avançar'
          : next.length
            ? 'Ir para ' + esc(BIOMES[next[0]].name)
            : 'Iniciar onda ' + (r.wave + 1),
        'play',
        'primary',
        disabled(blocked),
      );
  const upcoming = r.biomeWave === WAVES - 1;
  const summary = upcoming
    ? `${sprite(boss(r).id)}<div>${flag('Próximo chefe', '', 'gold')}<b>${esc(boss(r).name)}</b>
        <p class="mini">${esc(E.BOSSES[r.biome].desc)}</p></div>`
    : next.length > 1 && !route
      ? `<div>${flag('Sorteio', 'mountain')}<b>${next.map((id) => esc(BIOMES[id].name)).join(' ou ')}</b></div>`
      : route
        ? flag('Escolha a rota', 'mountain')
        : '';
  return `<div class="prep-footer">
    ${summary ? '<div class="wave-summary">' + summary + '</div>' : ''}
    <section class="advance" aria-label="${route ? 'Escolha a rota' : 'Avançar'}">
      ${blocked ? '<p class="mini">Falta escolher ' + remaining + '.</p>' : ''}
      ${solo ? target('partners', 'Fila e itens', 'team', 'compact') : ''}
      ${r.shop ? target('shop', 'Loja', 'coin', 'compact') : ''}
      ${controls}
    </section></div>`;
}

// Guardar o UID em exibição, sem gravar preferências nem trocar o estado dos sorteios.
let selection = null;
export function selectOffer(r, uid) {
  if (r.team.some((a) => a.uid === uid && a.pending)) selection = { game: r, uid };
}
export function preparation(r) {
  const next = r.biomeWave >= WAVES ? BIOMES[r.biome].next : [];
  const mission = esc(BIOMES[r.biome].name) + (r.endless ? ' · Endless' : '');
  const active =
    (selection?.game === r && r.team.find((a) => a.uid === selection.uid && a.pending)) ||
    r.team.find((a) => a.pending);
  selection = active ? { game: r, uid: active.uid } : null;
  if (
    !r.wave &&
    r.team.length === 1 &&
    !active &&
    !r.eggOffers &&
    !r.shop &&
    !r.inventory.length &&
    !r.team[0].equipment
  )
    return firstPartner(r, mission);
  // Na primeira escolha individual o retrato acima das cartas já identifica a equipe inteira.
  const solo = active && r.team.length === 1 && !r.eggOffers;
  const focus = active
    ? offer(r, active)
    : r.eggOffers
      ? recruit(r)
      : `<section class="prep-stage ready">${waveReport(r)}
          ${r.wave === 1 && !r.profile.records.runs ? '<p class="mini note">Parceiros aptos evoluem ao avançar.</p>' : ''}
        </section>`;
  return scene(
    `<div id="decisions">${head('Preparação', mission + (r.wave && (active || r.eggOffers) ? ' · Onda&nbsp;' + r.wave + '<span class="sr-only"> concluída</span>' : ''), coin(r.coins))}</div>
    <div class="prep-grid">
      ${!active && !r.eggOffers ? '<div class="prep-stage run-ready">' + focus + advance(r, next) + '</div>' : focus}
      ${solo ? '' : queue(r, active?.uid)}
    </div>
    ${r.eggOffers && active ? recruit(r) : ''}
    ${active || r.eggOffers ? advance(r, next, solo) : ''}
    ${active || r.eggOffers ? waveReport(r) : ''}
    ${shop(r, next)}
    ${lineup(r)}`,
    solo ? 'prep-world solo' : 'prep-world',
  );
}
