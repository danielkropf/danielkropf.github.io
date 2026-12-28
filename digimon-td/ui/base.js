// Peças de apresentação. Somente rótulos internos e HTML criado aqui são confiáveis.
// IDs, textos de cartas e dados provenientes de um arquivo passam por esc().
import * as E from '../engine-v3.js';

export const { icon, marca, desenhar } = DigiArt;
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const seconds = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const format = (value) => decimal.format(value);
export const duration = (n) => seconds.format(n) + '\u00a0s';
export const localized = (text) => esc(text).replace(/(\d)\.(\d)/g, '$1,$2');
export const count = (n, word, plural = word + 's') => format(n) + ' ' + (n === 1 ? word : plural);
// Juntar uma quantidade à unidade apenas quando ela aparece em texto que pode quebrar.
export const groupedCount = (...args) => count(...args).replace(' ', '\u00a0');
// Só reunir nomes consecutivos. A sequência diferencia escolhas de duas partidas.
export function compactList(labels) {
  const parts = [];
  for (let i = 0; i < labels.length; ) {
    const label = labels[i];
    let end = i + 1;
    while (end < labels.length && labels[end] === label) end++;
    parts.push(end - i > 1 ? label + '\u00a0×' + format(end - i) : label);
    i = end;
  }
  return parts.join(', ');
}
export const signed = (n) => (n > 0 ? '+' : '') + format(n);
export const name = (id) => esc(E.SPECIES[id]?.name || 'Desconhecido').replace(/([a-z])([A-Z])/g, '$1<wbr>$2');
export const plain = (id) => esc(E.SPECIES[id]?.name || 'Desconhecido');
export const sprite = (id, egg = false) => {
  const kind = egg ? 'eggs' : 'sprites';
  return `<img class="art ${kind}" alt="" draggable="false" src="assets/${kind}/${esc(id)}.png">`;
};
document.addEventListener(
  'error',
  (e) => {
    const el = e.target;
    if (el.matches?.('img.art') && !el.src.endsWith('/placeholder.png')) el.src = 'assets/placeholder.png';
  },
  true,
);
export const showCard = (card) => (card.id === 'range' ? 'Alcance' : esc(card.name));
export const slot = (r, a) => r.team.indexOf(a) + 1;
export const disabled = (yes) => (yes ? ' disabled' : '');
export const btn = (act, label, glyph = '', cls = '', attrs = '') =>
  `<button type="button" data-act="${act}" class="btn ${cls}" ${attrs}>${icon(glyph)}${label ? '<span>' + label + '</span>' : ''}</button>`;
export const square = (act, label, symbol, attrs = '', cls = '') =>
  btn(act, '', symbol, 'square ' + cls, `aria-label="${label}" title="${label}" ${attrs}`);
export const flag = (text, glyph = '', cls = '') => `<span class="flag ${cls}">${icon(glyph)}${text}</span>`;
export const metric = (label, value) => `<div class="metric"><strong>${value}</strong><span>${label}</span></div>`;
export const number = (n) => `<span class="slot"><span class="sr-only">Posição </span>${n}</span>`;
export const percent = (n, d) => Math.min(100, Math.max(0, (n * 100) / (d || 1))).toFixed(1) + '%';
export const bar = (n, d, kind = 'life') =>
  `<span class="meter ${kind}" aria-hidden="true"><span style="--valor:${percent(n, d)}"></span></span>`;
export const hpReading = (a) => format(Math.ceil(a.hp)) + ' / ' + format(a.maxHp);
export const hp = (a, id = '') =>
  `<span class="hp">${icon('heart')}<b ${id}>${hpReading(a)}</b><span class="sr-only"> HP</span></span>`;
export const coinLabel = (n, kind, render = count) =>
  kind === 'permanent'
    ? render(n, 'moeda permanente', 'moedas permanentes')
    : render(n, 'moeda da aventura', 'moedas da aventura');
export const coin = (n, kind) =>
  `<span class="coins money" data-value="${n}" aria-label="${coinLabel(n, kind)}" role="img">${icon('coin')}<span>${format(n)}</span></span>`;
export const sky = '<canvas class="sky" data-sky aria-hidden="true"></canvas>';
export const scene = (body, extra = '') =>
  `<div class="world ${extra}">${sky}<div class="page">${body}</div></div>`;
export const head = (title, tag, actions = '', back = 'menu', label = 'Voltar ao menu') =>
  `<header class="scene-head">${square(back, label, 'back', back === 'menu' ? 'id="home"' : '')}
    <div>${tag ? flag(tag) : ''}<h1>${title}</h1></div>
    ${actions ? '<div class="row end">' + actions + '</div>' : ''}
  </header>`;
export const options = () =>
  square('settings', 'Acessibilidade e opções', 'options', 'aria-haspopup="dialog"', 'quiet');
export const save = (short = false) =>
  btn(
    'save',
    short ? 'Local' : 'Salvamento',
    'save',
    'quiet',
    'id="save" aria-label="Salvamento" aria-haspopup="dialog"',
  );
export const book = () => btn('collection', 'Coleção', 'book', '', 'id="collection"');
export const tools = () => `<nav class="tools" aria-label="Consultar">${book()}${save()}${options()}</nav>`;
// O texto compacto mantém distintas as prioridades por valor e por porcentagem.
const priorities = E.TARGETS.map((target) => target.replace('Inimigo mais ', 'Mais '));
export const priority = (a) => priorities[a.target];
export const allyLabel = (r, a) => 'parceiro ' + slot(r, a) + ', ' + plain(a.species);
export function inspect(r, a, source = '') {
  const attrs = `data-id="${a.uid}" data-source="${source}" aria-haspopup="dialog"`;
  const label = 'Dados do ' + allyLabel(r, a);
  return ['line', 'team', 'queue'].includes(source)
    ? square('details', label, 'info', attrs)
    : btn('details', 'Dados', '', 'compact', attrs + ' aria-label="' + label + '"');
}
export const identity = (r, a, extra = '', caption = '', compactMaturity = false) =>
  `<div class="portrait">${sprite(a.species)}${number(slot(r, a))}</div>
   <div class="identity"><strong class="name" tabindex="-1">${name(a.species)}</strong>
     <span class="mini vitals"><span data-maturity>${compactMaturity ? 'M' : 'Mat. '}${a.maturity}</span><span data-hp>${hpReading(a)} HP</span></span>
     ${bar(a.hp, a.maxHp)}${caption}</div>${extra}`;
export const itemInfo = (item) =>
  [item.attack && '+' + item.attack + ' ATQ', item.def && '+' + item.def + ' DEF'].filter(Boolean).join(' · ');
export const itemName = (id) => esc(E.ITEMS[id].name) + ' · ' + itemInfo(E.ITEMS[id]);
export const itemOf = (a) => (a.equipment ? itemName(a.equipment) : 'Sem equipamento');
export const pathName = (p, s, id) =>
  'Caminho ' + (s.next.indexOf(id) + 1) + (p.seen.includes(id) ? ' · ' + name(id) : '');
export const bossReport = (r) => {
  const move = r.lastWave?.bossMove;
  if (!move) return '';
  return (
    E.BOSSES[r.biome].action +
    (move.uses > 1 ? ' ×' + move.uses : '') +
    (move.healed ? ' · +' + format(move.healed) + ' HP do chefe' : '')
  );
};
export const boss = (r) => E.ENEMY_CATALOG[E.enemyIdFor(E.BIOMES[r.biome].boss)];
export const pending = (r) => r.team.reduce((total, a) => total + a.pending, 0);
