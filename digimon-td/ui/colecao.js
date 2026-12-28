// Progresso permanente e consultas. Paginação e filtro vivem só na interface.
import * as E from '../engine-v3.js';
import {
  esc,
  name,
  localized,
  format,
  signed,
  duration,
  count,
  groupedCount,
  icon,
  marca,
  flag,
  btn,
  book,
  bar,
  hp,
  head,
  metric,
  coin,
  coinLabel,
  scene,
  sprite,
  slot,
  pathName,
  itemOf,
  bossReport,
} from './base.js';
const { SPECIES, BIOMES, profileEntry } = E;
const pageSize = 8;
const filters = [
  ['all', 'Todas'],
  ['seen', 'Descobertas'],
  ['unlocked', 'Liberadas'],
];

function goal(p) {
  const g = E.eggGoal(p);
  return `<div class="goal">
    <div class="egg-secret" aria-hidden="true">${g.next ? '?' : icon('check')}</div>
    <div>${flag(g.next ? 'Próximo Digiovo' : 'Digiovos', 'spark', 'gold')}
      <div class="goal-value">${g.next ? format(g.clears) + ' / ' + format(g.target) : 'Todos liberados'}</div>
      ${bar(g.clears, g.next ? g.target : Math.max(g.clears, 1), 'prize')}
      ${g.next ? '<p class="mini">Conclua a Floresta Digital em aventuras diferentes.</p>' : ''}
    </div></div>`;
}
// Na comparação de saves, a aventura mantém os seus dados de referência.
// Só os valores diferentes do perfil precisam de espaço adicional.
export function collectionChanges(p, other, hasRun) {
  const facts = [
    hasRun &&
      p.unlocked.length !== other.unlocked.length &&
      groupedCount(p.unlocked.length, 'espécie liberada', 'espécies liberadas'),
    p.seen.length !== other.seen.length && groupedCount(p.seen.length, 'descoberta'),
    p.currency !== other.currency && coinLabel(p.currency, 'permanent', groupedCount),
    hasRun && p.records.wins !== other.records.wins && groupedCount(p.records.wins, 'vitória'),
    p.records.wave !== other.records.wave && 'Recorde · Onda&nbsp;' + format(p.records.wave),
    p.records.runs !== other.records.runs && groupedCount(p.records.runs, 'aventura'),
    (p.firstBiomeClears ?? 0) !== (other.firstBiomeClears ?? 0) &&
      'Floresta Digital · ' + groupedCount(p.firstBiomeClears ?? 0, 'conclusão', 'conclusões'),
  ].filter(Boolean);
  const changed = [];
  const ids = new Set([...Object.keys(p.species), ...Object.keys(other.species)]);
  for (const id of ids) {
    if (!p.seen.includes(id) && !p.unlocked.includes(id)) continue;
    const a = profileEntry(p, id),
      b = profileEntry(other, id);
    if (a.level === b.level && a.xp === b.xp && JSON.stringify(a.marks) === JSON.stringify(b.marks)) continue;
    changed.push(
      `<li>${name(id)} · Nível&nbsp;${format(a.level)} · ${format(a.xp)}&nbsp;XP · ${groupedCount(a.marks.length, 'marco')}</li>`,
    );
  }
  const summary = facts.length ? '<span class="mini">' + facts.join(' · ') + '</span>' : '';
  return (
    summary +
    (changed.length
      ? '<details><summary>Progresso por espécie</summary><ul class="mini">' + changed.join('') + '</ul></details>'
      : '')
  );
}

function historyPanel(p) {
  const entries = p.history?.slice(0, 10) || [];
  if (!entries.length) return '<p class="notice">Nenhuma aventura concluída.</p>';
  const title = { victory: 'Vitória', defeat: 'Derrota', abandon: 'Encerrada' };
  const lines = entries
    .map((h) => {
      const route = h.route.map((id) => esc(BIOMES[id]?.name)).join(' → ');
      const outcome = h.endless && h.win ? 'Vitória · Endless · ' + title[h.reason] : title[h.reason];
      const total = Math.max(0, Math.floor(h.seconds));
      const duration = Math.floor(total / 60) + '\u00a0min ' + String(total % 60).padStart(2, '0') + '\u00a0s';
      return (
        '<li><b>' +
        esc(outcome) +
        '</b> · Onda&nbsp;' +
        esc(h.wave) +
        ' · ' +
        groupedCount(h.kills, 'abate') +
        ' · ' +
        duration +
        ' de combate<br><small>' +
        route +
        '</small></li>'
      );
    })
    .join('');
  return '<details class="record" open><summary>Últimas aventuras</summary><ol>' + lines + '</ol></details>';
}
function bonusText(p, id) {
  const { hp, attack, def } = E.permanentBonus(p, id);
  return [hp && '+' + hp + '&nbsp;HP', attack && '+' + attack + '&nbsp;ATQ', def && '+' + def + '&nbsp;DEF']
    .filter(Boolean)
    .join(' · ');
}
export function records(p) {
  return `<h2>Recordes</h2>
    <div class="metrics">${metric('Melhor onda', format(p.records.wave))}${metric('Vitórias', format(p.records.wins))}${metric('Aventuras', format(p.records.runs))}</div>
    <div class="between line">${flag('Moedas permanentes', 'coin', 'gold')}<b>${format(p.currency)}</b></div>
    ${historyPanel(p)}`;
}

const criterion = (text) => esc(text).replace(/^(\d+) abate\(s\)/, (_, n) => count(Number(n), 'abate'));
function knownPaths(p, s, ally = null) {
  if (!p.seen.includes(s.id)) return '<p class="notice">Use esta forma para revelar os caminhos.</p>';
  if (!s.next.length) return '<p class="notice">Forma final.</p>';
  const entries = s.next.map((id) => {
    const title = pathName(p, s, id);
    const free = p.unlocked.includes(id);
    if (!p.seen.includes(id))
      return `<section class="notice"><b>${title}</b><p class="mini">${free ? 'Liberado' : 'Desconhecido'}</p></section>`;
    const info = E.pathInfo(s.id, id);
    const req = ally ? E.evolutionConditions(ally, id) : null;
    const state =
      req && E.eligible(ally, p, id) ? 'Elegível' : free ? (req ? 'Faltam requisitos' : 'Liberado') : 'Bloqueado';
    const criteria = req
      ? req.criteria.map(
          ([key, ok]) =>
            '<li>' +
            (ok ? icon('check') + '<span class="sr-only">Cumprido · </span>' : 'Falta · ') +
            criterion(key) +
            '</li>',
        )
      : info.criteria.map((key) => '<li>' + criterion(key) + '</li>');
    const progress = req
      ? `Maturidade ${ally.maturity}/${req.threshold} · KP ${req.kp}/${req.required} · Afinidade ${signed(ally.affinity[id] || 0)}`
      : `Maturidade mínima ${info.threshold} · ${info.required} KP`;
    return `<section class="notice known"><b>${title}</b><p>${state}</p>
      <p class="mini">${progress}</p><ul class="mini">${criteria.join('')}</ul>
    </section>`;
  });
  return `<div class="detail-paths"><h3>Evoluções</h3><div class="paths">${entries.join('')}</div>
    ${s.next.some((id) => !p.seen.includes(id)) ? '<p class="mini">Requisitos visíveis após a descoberta.</p>' : ''}</div>
    <details><summary>Como evoluir?</summary>
      <p>Ao avançar, o parceiro evolui se atingir a maturidade e os KP de um caminho disponível. Cada condição vale 1 Key Point (KP).</p>
      <p>Entre caminhos elegíveis, vence a maior afinidade. Em empate, valem os KP e depois o sorteio.</p>
      <p>A afinidade zera ao evoluir. A herança dura até o fim da aventura.</p></details>`;
}
function origin(p, s) {
  if (E.DEFAULT_UNLOCKS.includes(s.id)) return 'Desde o início';
  if (!s.stage) return 'Concluir a Floresta Digital em aventuras diferentes';
  if (!p.seen.includes(s.id)) return '';
  const sources = Object.values(SPECIES).filter((from) => from.next.includes(s.id) && p.seen.includes(from.id));
  return sources
    .map((from) => {
      const info = E.pathInfo(from.id, s.id);
      return `${name(from.id)} no nível ${info.unlockLevel} ou ao evoluir dessa forma com maturidade ${info.exceptionMaturity} e ${info.exceptionKills} abates.`;
    })
    .join(' ');
}

export function speciesDetails(p, id) {
  if (!Object.hasOwn(SPECIES, id) || (!p.seen.includes(id) && !p.unlocked.includes(id))) return '';
  const s = SPECIES[id];
  const v = profileEntry(p, id);
  const marks = v.marks.map((m) => '<li>' + esc(m) + '</li>').join('');
  const nextXP = E.profileXpNeeded(v.level);
  const card = E.CARDS.find((c) => c.minLevel);
  const source = origin(p, s),
    bonus = bonusText(p, id);
  return `<h2>${name(id)}</h2><div class="hero-line inspect">${sprite(id)}
      <div><small>${p.seen.includes(id) ? 'Descoberta' : 'Sem uso'} · ${p.unlocked.includes(id) ? 'Liberada' : 'Bloqueada'}</small>
      <p>${esc(s.role)} · ${esc(s.type)}</p></div>
    </div>
    <h3 class="row between"><span>Nível&nbsp;${v.level}</span><span>${format(v.xp)} / ${format(nextXP)}&nbsp;XP</span></h3>
    ${bar(v.xp, nextXP, 'xp')}
    ${bonus ? '<div class="notice success"><strong>Bônus permanente</strong><p>' + bonus + '</p></div>' : ''}
    ${card ? `<p>Carta · ${esc(card.name)} · Nível ${card.minLevel}+</p>` : ''}
    <h3>Marcos (${v.marks.length})</h3>
    ${marks ? '<ul>' + marks + '</ul>' : '<p>Vença chefes com esta espécie.</p>'}
    <p class="mini">+1 ATQ por marco</p>
    ${source ? '<p>Liberação · ' + source + '</p>' : ''}
    ${knownPaths(p, s)}`;
}

export function details(r, a) {
  const p = r.profile,
    s = SPECIES[a.species],
    v = E.stat(a);
  const xp = E.xpNeeded(a.maturity),
    maxed = a.maturity >= E.CAP;
  return `<h2>${slot(r, a)} · ${name(a.species)}</h2>
    <div class="hero-line">${sprite(a.species)}<div>
      ${flag('Espécie · Nível&nbsp;' + profileEntry(p, a.species).level)}
      <h3>${esc(s.skill)}</h3><p class="mini">${esc(s.element)} · ${esc(s.type)} · ${localized(E.effectDescription(a))}</p>
    </div></div>
    <div class="detail-life">
      <div class="between"><strong>HP</strong>${hp(a)}</div>${bar(a.hp, a.maxHp)}
      <div class="between"><strong>Maturidade ${a.maturity}</strong>
        <span class="mini">${maxed ? 'Limite atingido' : format(a.xp) + ' / ' + xp + ' XP'}</span>
      </div>${bar(maxed ? 1 : a.xp, maxed ? 1 : xp, 'xp')}
    </div>
    <div class="traits">${metric('Ataque', format(v.attack))}${metric('Defesa', format(v.def))}${metric('Alcance', format(v.range))}${metric('Recarga', duration(v.cd))}</div>
    <p class="mini row">${icon('aim')}<span>Alvo · ${esc(E.TARGETS[a.target])}</span>${a.equipment ? '<span>· ' + itemOf(a) + '</span>' : ''}</p>
    ${r.phase === 'battle' ? `<p class="mini blue">${a.cooldown > 0 ? 'Próximo golpe em ' + duration(a.cooldown) : 'Golpe pronto'}</p>${bar(v.cd - a.cooldown, v.cd, 'charge')}` : ''}
    ${knownPaths(p, s, a)}
    ${a.forms.length > 1 ? '<p class="mini">' + a.forms.map(name).join(' → ') + '</p>' : ''}
    <details><summary>HP, tipos e progresso</summary>
      <p>HP são pontos de vida. O dano segue a fila. Não há cura automática entre ondas.</p>
      <p>Vacina tem vantagem sobre Vírus, Vírus sobre Dados e Dados sobre Vacina. O elemento não altera o dano.</p>
      <p>A maturidade dura uma aventura. O nível da espécie é permanente.</p>
    </details>`;
}

function tile(p, s) {
  const seen = p.seen.includes(s.id),
    free = p.unlocked.includes(s.id);
  if (!seen && !free)
    return '<div class="unknown"><strong aria-hidden="true">?</strong><span class="sr-only">Desconhecida</span></div>';
  const v = profileEntry(p, s.id);
  return `<button class="option species ${seen ? 'seen' : ''}" type="button" data-act="species"
    data-id="${esc(s.id)}" aria-haspopup="dialog">
    <span class="mon-stage">${sprite(s.id)}</span>
    <strong>${name(s.id)}</strong>
    <span class="species-info">${icon(seen ? 'star' : 'check')}${seen ? 'Descoberta' : 'Liberada'}</span>
    ${seen ? `<span class="sr-only">${free ? 'Liberada' : 'Bloqueada'}</span>` : ''}
    ${seen ? `<span class="mini">Nível ${v.level}${v.marks.length ? ' · ' + count(v.marks.length, 'marco') : ''}</span>` : ''}
  </button>`;
}
export function shelf(p, filter = 'all', page = 0) {
  const status = (s) => (p.seen.includes(s.id) ? 0 : p.unlocked.includes(s.id) ? 1 : 2);
  const list = Object.values(SPECIES)
    .filter((s) => filter === 'all' || p[filter].includes(s.id))
    .sort((a, b) => status(a) - status(b));
  const pages = Math.max(1, Math.ceil(list.length / pageSize));
  const group = list.slice(page * pageSize, (page + 1) * pageSize);
  const nav = (next, title, sym) =>
    btn('page', title, sym, 'compact', `data-page="${next}" ${next < 0 || next >= pages ? 'disabled' : ''}`);
  return `<div class="shelf-head"><div class="filters" role="group" aria-label="Filtrar formas">
      ${filters
        .map(([id, label]) =>
          btn(
            'filter',
            label,
            filter === id ? 'check' : '',
            'compact',
            `data-filter="${id}" aria-pressed="${filter === id}"`,
          ),
        )
        .join('')}
      </div><span class="mini" role="status">${count(list.length, 'forma')}${group.some((s) => status(s) === 2) ? ' · ? Desconhecida' : ''}</span></div>
    <div class="shelf" tabindex="-1" aria-label="Página ${page + 1} de ${pages}" role="group">
      ${group.length ? group.map((s) => tile(p, s)).join('') : '<p class="notice">Escolha seu primeiro Digiovo.</p>'}
    </div>
    ${
      pages > 1
        ? `<div class="pagination">${nav(page - 1, 'Anterior', 'back')}
      <b aria-live="polite">${page + 1} / ${pages}</b>${nav(page + 1, 'Próxima', 'play')}</div>`
        : ''
    }`;
}
export function collection(p, inRun) {
  const context = inRun === 'battle' ? 'Combate em pausa' : '';
  const total = Object.keys(SPECIES).length;
  return scene(
    `${head(
      'Coleção',
      context,
      coin(p.currency, 'permanent'),
      inRun ? 'back-to-run' : 'menu',
      inRun ? 'Voltar à aventura' : 'Voltar ao menu',
    )}
    <div class="album">
      <aside class="panel stack">
        <div class="between"><h2>Liberadas</h2>${flag(p.unlocked.length + ' / ' + total, 'book')}</div>
        ${bar(p.unlocked.length, total)}
        <p class="mini">${count(p.seen.length, 'descoberta')}</p>
        ${goal(p)}
        ${btn('records', 'Recordes', 'trophy', 'quiet', 'aria-haspopup="dialog"')}
      </aside>
      <section id="prateleira" aria-label="Formas da coleção">${shelf(p)}</section>
    </div>`,
    'album-world',
  );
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
        '&nbsp;XP · Nível&nbsp;' +
        profileEntry(p, id).level +
        (v.marks[id]?.length ? '<br>Novos marcos · ' + v.marks[id].map(esc).join(', ') : '') +
        '</li>',
    )
    .join('');
  const lineup = (won ? r.team.slice(0, 3) : r.fallen.slice(-1)).map((a) => sprite(a.species)).join('');
  const xp = Object.values(v?.xp || {}).reduce((sum, n) => sum + n, 0);
  const reward = xp
    ? '+' + format(xp) + '&nbsp;XP' + (ids.length === 1 ? ' para ' + name(ids[0]) : ' na coleção')
    : '';
  const next =
    won && r.endlessPrepPending
      ? 'Endless · Loja' + (reserved ? ' e ' + count(reserved, 'carta') : '')
      : r.endless && r.victory && !won
        ? 'Vitória da aventura mantida.'
        : '';
  const more = v
    ? `<div class="stack progress-log">
    <p>Moedas permanentes · ${format(p.currency)}</p>
    ${goal(p)}${gains ? '<ul class="results">' + gains + '</ul>' : ''}
    ${btn('records', 'Recordes', 'trophy', 'quiet', 'aria-haspopup="dialog"')}
  </div>`
    : '';
  return scene(
    `<div class="result ${won ? 'win' : 'lost'}">
    <div class="result-art" aria-hidden="true">
      <div class="result-brand">${marca()}</div><div class="result-team">${lineup}</div>
    </div>
    <div class="result-info">
      ${flag((r.endless ? 'Endless · ' : '') + 'Onda ' + r.wave + (v?.record ? ' · Novo recorde' : ''), won ? 'trophy' : 'shield', won ? 'gold' : 'red')}
      <h1>${won ? 'Vitória!' : 'Derrota'}</h1>
      <p>${r.route.map((id) => esc(BIOMES[id].name)).join(' → ')}</p>
      ${r.lastWave?.bossMove ? '<p class="mini">' + esc(E.bossLabel(r.biome) + ' · ' + bossReport(r)) + '</p>' : ''}
      <div class="result-stats">
        <span>${icon('sword')}${count(r.kills, 'abate')}</span>
        ${!v?.record ? '<span>' + icon('trophy') + 'Recorde · Onda ' + format(p.records.wave) + '</span>' : ''}
        ${v?.currency ? '<span>' + icon('coin') + '+' + coinLabel(v.currency, 'permanent', groupedCount) + '</span>' : ''}
      </div>
      ${
        reward || v?.unlocked.length
          ? `<div class="result-loot">${icon('star')}<div>${reward ? '<b>' + reward + '</b>' : ''}
        ${v?.unlocked.length ? '<p class="mini">Liberações · ' + v.unlocked.map(name).join(', ') + '</p>' : ''}</div></div>`
          : ''
      }
      ${next ? '<p class="mini">' + next + '</p>' : ''}
      <div class="result-actions">
        ${won ? btn('endless', 'Continuar no endless', 'play', 'primary') : btn('new', 'Nova aventura', 'play', 'primary')}
        ${book()}${btn('menu', 'Menu', 'home', 'quiet', 'id="home"')}
      </div>
      ${more ? '<details><summary>Progresso permanente</summary>' + more + '</details>' : ''}
    </div>
  </div>`,
    'finish-world ' + (won ? '' : 'over'),
  );
}
