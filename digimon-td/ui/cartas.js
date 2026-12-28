// Uma face visual em contextos distintos. Este módulo só lê o catálogo e a oferta atual.
import * as E from '../engine-v3.js';
import {
  esc, localized, format, duration, showCard, signed, icon, name, sprite, coin,
  pathName, itemInfo, allyLabel, count
} from './base.js?v=0.3.5';

const traits = {
  area: 'Dano em área', slow: 'Lentidão', multi: 'Disparo rápido', chain: 'Descarga elétrica',
  poison: 'Veneno contínuo', push: 'Repulsão em área', pierce: 'Disparo perfurante', heal: 'Ataque e cura',
};
const marks = {
  attack: ['sword', 'power'], def: ['shield', 'distance'], cd: ['forward', 'distance'],
  range: ['aim', 'distance'], hp: ['heart', 'heal'], heal: ['plus', 'heal'],
  talent: ['spark', 'skill'], global: ['lightning', 'power'], navigation: ['mountain', 'skill'],
  veteran: ['star', 'power'], claw: ['star','gear-power'], shield: ['shield', 'distance'],
  core: ['spark','skill'],
};

function faceBody(mark, title, effect, detail, lower) {
  return `<strong class="face-name">${title}</strong>
    <span class="face-art">${icon(mark)}</span>
    <span class="face-main">${effect}</span>
    ${detail ? '<span class="benefit">' + detail + '</span>' : ''}
    ${lower ? '<span class="face-divider">' + lower + '</span>' : ''}`;
}

function affinity(p, s, c) {
  if (!p.seen.includes(s.id)) return '';
  const tendencies = s.next.map(id => [id,E.affinityFor(c,s.id,id)])
    .filter(([,w]) => w)
    .map(([id,w]) => '<b>' + (p.seen.includes(id) ? name(id) : pathName(p,s,id).replace('Caminho ','Caminho&nbsp;')) + '&nbsp;' + signed(w) + '</b>');
  return `<span class="affinity">${tendencies.length ? 'Afinidade ' + tendencies.join(' / ') : 'Sem afinidade'}</span>`;
}

function inheritance(c) {
  if (c.id === 'heal') return 'nenhuma';
  if (c.id === 'navigation') return 'até a bifurcação';
  return c.inherit.replace(/^Mantém /, '');
}

// A divisão silábica é opcional. O nome canônico e o anúncio da confirmação ficam intactos.
function faceTitle(c) {
  return showCard(c)
    .replace('Especialização', 'Especiali&shy;zação')
    .replace('Recuperação', 'Recupe&shy;ração')
    .replace('Resistência', 'Resis&shy;tência')
    .replace('Determinação', 'Determi&shy;nação');
}

// O texto de comparação sempre vem do motor e só existe para um indivíduo da partida.
function power(p, s, c, a) {
  const [glyph, tone] = marks[c.id];
  let preview = c.desc.replace(' nesta forma',''), benefit = '';
  if (a) {
    const raw = E.cardPreview(a,c);
    const potency = c.id === 'talent' && raw.match(/^(.+ → [\d.,%]+) (.+)$/);
    preview = potency ? potency[1] : raw.replace(/^(Alcance|Recarga) /,'');
    if (potency) benefit = potency[2];
    if (c.id === 'hp') benefit = signed(E.CARD_POWER.hp) + ' HP atual';
    if (c.id === 'heal') benefit = 'Até ' + format(E.CARD_POWER.heal * 100) + '% do HP máximo';
    if (c.id === 'cd') benefit = '−' + format((1-E.COMBAT.cooldownFactor)*100) + '% de recarga';
  } else if (c.minLevel) {
    preview = '+' + E.CARD_POWER[c.id] + ' ATQ na aventura';
    benefit = 'Nível ' + c.minLevel + '+';
  } else if (c.id === 'heal') {
    preview = 'Até ' + format(E.CARD_POWER.heal * 100) + '% do HP máximo';
    benefit = 'Com HP em falta';
  }
  if (c.id === 'navigation') preview = 'Escolher o próximo bioma';
  const lower = '<span class="inherit">Herança <b>' + localized(inheritance(c)) + '</b></span>' + affinity(p,s,c);
  return { tone, body: faceBody(glyph, faceTitle(c), localized(preview), localized(benefit), lower) };
}

// Consultar possibilidades não executa sorteio, não abre ofertas nem cria comandos de consumo.
export function catalogCard(p, s, card) {
  const {tone,body} = power(p,s,card,null);
  return `<article class="digi-card face power-face catalog-power ${tone}">${body}</article>`;
}

function option(kind, i, attrs, cls, body) {
  return `<button type="button" data-act="preview" data-kind="${kind}" data-index="${i}" ${attrs}
    class="digi-card face pick ${cls}" aria-pressed="false">${body}</button>`;
}
function eggs(r) {
  return r.eggOffers.map((id,i) => {
    const s = E.SPECIES[id];
    const attack = s.attack + E.permanentBonus(r.profile,id).attack;
    const body = `<span class="egg-art">${sprite(id,true)}</span>
      <strong class="face-name">${name(id)}</strong><span class="face-main">${esc(traits[s.kind] || s.skill)}</span>
      <span class="cadence-value">ATQ&nbsp;${format(attack)} · ${duration(s.cd)}</span>`;
    return option('egg',i,`data-egg="${esc(id)}"`,'egg-pick',body);
  });
}
function upgrades(r, a) {
  const offer = r.offers.find(o=>o.uid===a.uid);
  return offer.cards.map((c,i) => {
    const canonical = E.CARDS.find(k=>k.id===c.id);
    const {tone,body} = power(r.profile,E.SPECIES[a.species],canonical,a);
    const attrs = `data-id="${a.uid}" data-card="${esc(c.id)}" data-left="${a.pending}"`;
    return option('card',i,attrs,'power-face '+tone,
      '<span class="sr-only">Para o ' + allyLabel(r,a) + '. </span>' + body);
  });
}

export function missingCoins(value) {
  return (value === 1 ? 'Falta ' : 'Faltam ') + count(value,'moeda');
}

function gear(r) {
  return Object.entries(E.ITEMS).map(([id,item],i) => {
    const [glyph,tone] = marks[id];
    const owned = r.inventory.filter(x=>x===id).length + r.team.filter(a=>a.equipment===id).length;
    const info = id === 'shield' ? 'Na frente, cerca de −' + Math.round(item.def*E.COMBAT.defenseFactor) + ' de dano por golpe' : '';
    const lower = coin(item.cost) + (owned ? '<span>Você tem ' + owned + '</span>' : '');
    return option('buy',i,`data-item="${id}"`,'gear-face '+tone,
      faceBody(glyph,esc(item.name),itemInfo(item),info,lower));
  });
}

export function fan(r, kind, a = null) {
  const items = kind === 'egg' ? eggs(r) : kind === 'card' ? upgrades(r,a) : gear(r);
  const center = kind === 'egg' ? Math.floor(items.length/2) : 0;
  const title = {egg:'Digiovos',card:'Melhorias',buy:'Equipamentos'}[kind];
  // A ordem do motor e o índice original ficam intactos quando muda o destaque.
  return `<div class="fan fan-${kind}" role="group" aria-label="${title}">
    ${items.map((item,i) => {
      const place = (i-center+items.length)%items.length;
      const side = !place ? 'data-center' : place===1 ? 'data-right' : 'data-left-slot';
      return item.replace('<button ', '<button ' + side + ' ');
    }).join('')}
  </div>`;
}

// A seleção não faz parte do Run. Ao remontar uma tela, a nova confirmação
// nunca herda o destino da anterior. Até uma oferta na mesma posição pode ter mudado.
const previews = new WeakMap();
function identify(r, pick) {
  const { kind, id, card, egg, item, left, index } = pick.dataset;
  if (!r) return;
  const rev = r.rev, phase = r.phase;
  const common = { r, rev, phase, kind };
  if (kind === 'egg' && (phase === 'egg' || phase === 'prep') && r.eggOffers?.[index] === egg &&
      r.team.length < E.MAX_TEAM) {
    return { ...common, index, egg, label: E.SPECIES[egg].name };
  }
  if (phase !== 'prep') return;
  if (kind === 'card') {
    const a = r.team.find(a=>a.uid===+id);
    const c = r.offers.find(o=>o.uid===+id)?.cards[index];
    if (a?.pending && +left===a.pending && c?.id===card && r.availableCards(a).some(k=>k.id===card))
      return { ...common, id, index, left, card, label:showCard(E.CARDS.find(k=>k.id===card)) };
  } else if (kind === 'buy' && r.shop) {
    const price = E.ITEMS[item]?.cost ?? E.SERVICES[item];
    const label = E.ITEMS[item]?.name ?? { heal:'Curar equipe', route:'Mapa digital' }[item];
    if (price != null && label) return { ...common, item, price, label, money:r.coins };
  }
}

export function confirmation(kind) {
  const label = { egg:'Escolha um ovo', card:'Escolha uma carta', buy:'Escolha um item' }[kind];
  return `<button type="button" data-act="${kind}" class="btn primary confirm-choice" disabled
      aria-label="${label}"><span>${label}</span></button>`;
}

function rotate(fan, pick) {
  const options = Array.from(fan.querySelectorAll('.pick'));
  const current = options.find(b=>b.hasAttribute('data-center'));
  if (current === pick) return;
  const direction = pick.hasAttribute('data-left-slot') ? 'data-left-slot' : 'data-right';
  current.removeAttribute('data-center');
  current.setAttribute(direction,'');
  pick.removeAttribute(direction);
  pick.setAttribute('data-center','');
}

function purchaseReason(r, choice) {
  if (choice.item === 'heal' && r.team.every(a=>a.hp>=a.maxHp)) return 'HP cheio';
  if (choice.item === 'route' && r.routeChoice) return 'Mapa ativo';
  if (choice.money < choice.price) return missingCoins(choice.price-choice.money);
  return 'Indisponível';
}

export function preview(r, pick) {
  const choice = identify(r,pick);
  const group = pick.closest('[data-choice]');
  const confirm = group?.querySelector('.confirm-choice');
  if (!choice || !confirm || choice.kind!==confirm.dataset.act) return false;
  const fan = group.querySelector('.fan');
  if (fan.contains(pick)) rotate(fan,pick);
  for (const b of group.querySelectorAll('[data-act=preview]'))
    b.setAttribute('aria-pressed', String(b===pick));
  fan.classList.toggle('service-selected',!fan.contains(pick));
  const buy = choice.kind === 'buy';
  const blocked = buy && !r.canBuy(choice.item);
  const reason = blocked ? purchaseReason(r,choice) : '';
  const label = buy
    ? 'Comprar ' + choice.label + ' por ' + count(choice.price,'moeda')
    : 'Confirmar ' + choice.label + (choice.kind==='card' ? ' para o ' + allyLabel(r,r.team.find(a=>a.uid===+choice.id)) : '');
  for (const k of ['id','index','left','egg','card','item']) {
    if (choice[k] != null) confirm.dataset[k] = choice[k];
  }
  confirm.dataset.label = choice.label;
  confirm.disabled = blocked;
  confirm.setAttribute('aria-label',label+(reason ? '. '+reason : ''));
  confirm.title = confirm.getAttribute('aria-label');
  confirm.innerHTML = buy
    ? (reason ? esc(reason) : '<span>Comprar ' + coin(choice.price) + '</span>')
    : icon('check');
  previews.set(confirm,{choice,pick});
  return true;
}

export function consumePreview(r, confirm) {
  const saved = previews.get(confirm);
  previews.delete(confirm);
  if (!saved || !saved.pick.isConnected || saved.pick.getAttribute('aria-pressed')!=='true') return false;
  const now = identify(r,saved.pick);
  if (!now || now.kind!==confirm.dataset.act || (now.kind==='buy' && !r.canBuy(now.item))) return false;
  if (Object.keys(saved.choice).some(k=>now[k]!==saved.choice[k])) return false;
  return ['id','index','left','egg','card','item'].every(k=>now[k]===confirm.dataset[k]);
}

// Setas percorrem as opções na ordem em que aparecem. O jogador confirma
// com outro controle, inclusive se mantiver Enter ou Espaço pressionado.
export function moveCard(e) {
  const b = e.target.closest('.fan .pick');
  if (!b || e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
  const key = e.key;
  if (!['ArrowRight','ArrowLeft','Home','End'].includes(key)) return;
  e.preventDefault();
  const fan = b.closest('.fan');
  const options = ['[data-left-slot]','[data-center]','[data-right]'].map(k=>fan.querySelector(k)).filter(Boolean);
  const i = options.indexOf(b);
  const next = key==='End' ? options.at(-1) : key==='Home' ? options[0]
    : options[(i+(key==='ArrowRight'?1:-1)+options.length)%options.length];
  next.focus({ preventScroll:true });
  next.scrollIntoView({ block:'nearest', inline:'nearest' });
}
