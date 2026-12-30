// H, K3 e barreira M. Reaproveita os desenhos e a projeção 0.3.5 em
// ui/campo.js e ui/combate.js sem trazer o motor ou o estado da versão anterior.
import { FIELD, HZ, nextSpeed, TARGETS } from '../domain.js';
import { FORMS } from '../catalog.js';
import { BIOMES,isMajor } from '../campaign.js';
import { canSpecial } from '../combat.js';
import { activeCard } from './rewards.js';
import { act, asset, bar, btn, esc, fmt, icon, pct, sprite } from './kit.js';

const landmarks = {
  ice: `<path fill="var(--art-ice-shadow)" d="M0 194l9-40 1-78 17-47 13 38-5 63 24-18 8 17-26 57-25 13z"/>
    <path fill="var(--art-ice-light)" d="M10 76l17-47-5 59-7 69zM35 130l24-18-20 50z"/>
    <path fill="var(--art-ice)" d="M22 88l5-59 13 38-5 63-17 48zM39 162l20-50 8 17-26 57z"/>
    <path d="M10 76l12 12 18-21M27 29L10 76m25 54 24-18" fill="none" stroke="var(--art-ice-ray)" stroke-width="2"/>
    <path fill="var(--art-ice-star)" d="M43 31h3v4h4v3h-4v4h-3v-4h-4v-3h4zM15 208h5v5h-5zM50 95h4v4h-4z"/>`,
  ruins: `<path fill="var(--art-ruins)" d="M0 40h13v-7h23v6h11v27H37v99h10v13h7v15H0z"/>
    <path fill="var(--art-ruins-cap)" d="M0 40h13v-7h22v7h9v7H0zM0 68h29v93H0zM0 166h44v7H0zM0 182h51v6H0z"/>
    <path fill="var(--art-ruins-light)" d="M0 73h22v17L12 99v38h10v24H0zM20 94l8 6v20h-7z"/>
    <path fill="none" stroke="var(--art-ruins-trace)" stroke-width="3" d="M0 50h38M0 107h12l13 13v24l-11 11v10M0 176h28"/>
    <path fill="var(--art-ruins-glint)" d="M51 61h5v9h-5zM68 31h3v5h-3zM38 137h4v6h-4z"/>`,
  core: `<path fill="none" stroke="var(--art-core)" stroke-width="3" d="M0 6h19l20 20v49L20 94v86l18 16v21M2 9v42l22 22v81m6-130v20L6 71v77l10 10v47"/>
    <path fill="none" stroke="var(--art-core-track)" stroke-width="2" d="M21 95v23M4 79v46M39 29v18M14 142v34l20 20"/>
    <path fill="var(--art-core-shadow)" stroke="var(--art-core-outline)" stroke-width="2" d="M6 48l19-27 19 27-19 29zM9 152l14-18 15 18-15 19z"/>
    <path fill="var(--art-core-glint)" d="M18 48l7-15 7 15-7 14zm0 104 5-10 4 10-4 10zM51 112h6v6h-6zM46 99h4v4h-4z"/>`,
};
function scenery(biome) {
  const shape = landmarks[biome === 'rift' ? 'core' : biome];
  if (typeof shape !== 'string') return '';
  const detail = `<svg viewBox="0 0 72 220">${shape}</svg>`;
  return `<div class="f-scenery" aria-hidden="true">${detail.repeat(4)}</div>`;
}
const emitter = `<svg class="f-emitter" viewBox="0 0 20 36" fill="none">
  <path d="M1 33L7 5l5-4 5 5-2 26z" fill="var(--ui-deep)" stroke="currentColor" stroke-width="1.5"/>
  <path d="M8 6l4-4 4 4-4 20z" fill="currentColor"/>
  <path d="M1 33h19" stroke="currentColor" stroke-width="2"/>
</svg>`;
function barrier() {
  return `<div class="f-shield" aria-hidden="true">
    <div class="f-energy"><svg width="100%" height="100%">
      <defs><pattern id="v2-hex" patternUnits="userSpaceOnUse" width="36" height="20">
        <path d="M0 0h6l6 10h12l6-10h6M0 20h6l6-10m12 0 6 10h6" fill="none" stroke="currentColor" stroke-width="1"/>
      </pattern></defs><rect width="100%" height="100%" fill="url(#v2-hex)"/>
    </svg></div>${emitter}${emitter}<span class="f-contact" hidden></span><span class="f-guard" hidden></span>
  </div>`;
}

const compact = ['Perto', 'Longe', '↑ %', '↓ %', '↑ HP', '↓ HP', 'Ráp.'];
const tiny = ['Pto.', 'Lng.', '↑ %', '↓ %', '↑ HP', '↓ HP', 'Ráp.'];
const hpText = r => fmt(r.hp) + ' / ' + fmt(r.maxHp);
const speedText = speed => 'Velocidade ' + speed + '×. Mudar para ' + nextSpeed(speed) + '×';
const targetText = (p, i) => `Mudar alvo do ${FORMS[p.form].name}, posto ${i + 1}. Atual ${TARGETS[p.target]}`;
const leftText = total => fmt(total) + (total === 1 ? ' inimigo restante' : ' inimigos restantes');

function hud({ s, game, v }) {
  const r = s.run;
  const fighting = s.phase === 'battle';
  const crossing=!fighting&&r.paths.length>0;
  const region=crossing?r.paths[0]:r.biome;
  const area=BIOMES[region],local=crossing?1:r.local+Number(!fighting);
  const phaseName=local===area.waves?'Chefe':isMajor(region,local)?'Minichefe':'Onda';
  const label=(r.endless?'∞ ':'')+(crossing?'Nova região':(fighting?phaseName:'Próxima')+' '+local+'/'+area.waves);
  const status = fighting ? `<span class="f-foes">${icon('sword')}
    <span class="f-left" role="img" aria-label="${leftText(game.battle.remaining)}">${fmt(game.battle.remaining)}</span>
  </span>` : '';
  return `<header class="f-hud">
    ${btn('pause', '', { glyph:'pause', cls:'f-pause', aria:'Pausar', attrs:'aria-haspopup="dialog"' })}
    <div class="f-mission">
      <h1>${label}</h1>
      <div class="f-summary"><span>${esc(area.name)}${crossing?' · '+area.waves+' ondas':''}</span>${status}</div>
    </div>
    ${btn('speed', `<span>${v.speed}×</span>`, { glyph:'forward', cls:'f-speed', aria:speedText(v.speed) })}
  </header>`;
}

function position(s, p, i) {
  if (s.phase !== 'battle') {
    const offer = s.run.offer;
    const chosen = offer?.choices[offer.selected ?? 1];
    const active = chosen && (!chosen.pid || chosen.pid === p.id);
    return `<div class="f-post f-rest${active ? ' f-selected' : ''}">
      ${sprite(p.form)}
      <span class="f-caption">${active ? icon('check') : ''}${i + 1}
      <span class="sr-only">${esc(FORMS[p.form].name)}${active ? ', recebe o efeito em destaque' : ''}</span></span>
    </div>`;
  }
  const timed=activeCard(s,p);
  const note=timed?'. Nesta onda, '+timed.name:'';
  const title = esc(targetText(p, i)+note);
  const charge = `<span class="f-charge">${icon('lightning')}${bar(s.run.energy[p.id], FORMS[p.form].specials[p.equipped].cost, 'special')}</span>`;
  return `<div class="f-post">
    <button type="button" class="f-aim" ${act('target', p.id)} data-note="${esc(note)}" aria-label="${title}" title="${title}">
      ${sprite(p.form)}
      <span class="f-cue" hidden aria-hidden="true"></span>
      ${timed?'<span class="f-tactic" aria-hidden="true">'+icon(timed.glyph)+'</span>':''}
      <span class="f-caption" aria-hidden="true"><span class="f-full">${compact[p.target]}</span><span class="f-short">${tiny[p.target]}</span></span>
    </button>
    <div class="f-auto" role="img" ${p.auto ? '' : 'hidden'}>${charge}<span class="f-auto-label">Auto</span></div>
    <button class="f-special" type="button" ${act('special', p.id)} aria-keyshortcuts="${i + 1}" ${p.auto ? 'hidden' : ''} disabled>
      ${charge}<span class="f-fire"></span>
    </button>
  </div>`;
}

// H e K3 usam a mesma malha. Somente o centro e as ações dos postos mudam.
export function field(ctx, overlay = '') {
  const { s } = ctx;
  const r = s.run;
  const rest = s.phase !== 'battle';
  const manual = !rest && s.profile.partners.some(p => !p.auto);
  const content = rest ? `<div class="f-overlay">${overlay}</div>`
    : `<section class="f-play"><canvas class="f-canvas" role="img" aria-label="Combate automático. Toque no parceiro para mudar a mira."></canvas></section>`;
  return `<main class="f-world f-${esc(r.biome)}${rest ? ' f-break' : ''}${manual ? ' f-manual' : ''}">
    ${scenery(r.biome)}
    ${hud(ctx)}
    ${content}
    <div class="f-team">
      ${barrier()}
      <section class="f-row" aria-label="${rest ? 'Equipe' : 'Miras e especiais'}">
        ${s.profile.partners.map((p, i) => position(s, p, i)).join('')}
      </section>
      <div class="f-health">${icon('heart')}${bar(r.hp, r.maxHp, 'life')}
        <span class="sr-only">HP da equipe</span><b>${hpText(r)}</b>
      </div>
    </div>
  </main>`;
}

let ui = null;
export function disposeField() {
  ui?.observer?.disconnect();
  ui = null;
}

function bind(world, ctx) {
  const find = q => world.querySelector(q);
  const canvas = find('.f-canvas');
  const view = ui = {
    world, canvas, state: ctx, speed: find('.f-speed'), status: find('.f-left'),
    health: find('.f-health b'), life: find('.f-health .v-bar i'), contact: find('.f-contact'), guard:find('.f-guard'),
    reduced: matchMedia('(prefers-reduced-motion: reduce)'),
    rows: Array.from(world.querySelectorAll('.f-aim'), aim => {
      const slot = aim.parentElement;
      return {
        aim,cue:slot.querySelector('.f-cue'), full: aim.querySelector('.f-full'), short: aim.querySelector('.f-short'),
        auto: slot.querySelector('.f-auto'), special: slot.querySelector('.f-special'),
        bars: slot.querySelectorAll('.v-bar i'), label: slot.querySelector('.f-fire'),
      };
    }),
  };
  if (!canvas) return;
  view.ctx = canvas.getContext('2d');
  view.colors = readTheme();
  const resize = () => {
    if (ui !== view) return;
    const { width, height, left, right, top, bottom } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3000000 / (width * height)));
    canvas.width = Math.max(1, Math.round(right * dpr) - Math.round(left * dpr));
    canvas.height = Math.max(1, Math.round(bottom * dpr) - Math.round(top * dpr));
    view.ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    view.projection = project(width, height);
    renderArena();
  };
  view.observer = new ResizeObserver(resize);
  view.observer.observe(canvas);
  resize();
}

function updateSlot(ctx, row, i) {
  const { s, game } = ctx;
  const p = s.profile.partners[i];
  if (row.target !== p.target) {
    row.target = p.target;
    row.full.textContent = compact[p.target];
    row.short.textContent = tiny[p.target];
    row.aim.title = row.aim.ariaLabel = targetText(p, i)+row.aim.dataset.note;
  }
  const last=game.battle.signals[p.id];
  const visible=last&&game.battle.elapsed-last.tick<Math.round(HZ*1.05*ctx.v.speed);
  if(row.last!==last || row.shown!==visible){
    row.last=last;row.shown=visible;
    row.cue.hidden=!visible;
    if(visible){row.cue.textContent=last.short;row.cue.title=last.label;}
  }
  const energy = s.run.energy[p.id];
  const { special } = game.battle.build[p.id];
  const ready = !p.auto && canSpecial(s, game.battle, p.id);
  const full = energy >= special.cost;
  const blocked = full && !ready && !p.auto;
  const reason = special.kind === 'heal' ? 'HP cheio' : 'Sem alvo';
  if (row.energy === energy && row.canFire === ready && row.isAuto === p.auto) return;
  row.energy = energy;
  row.canFire = ready;
  row.isAuto = p.auto;
  row.auto.hidden = !p.auto;
  row.special.hidden = p.auto;
  const status = `${special.name}, posto ${i + 1}. Energia ${fmt(energy)} de ${fmt(special.cost)}`;
  const mode = p.auto ? 'Especial automático' : 'Usar especial';
  const description = `${mode} ${status}${blocked ? '. ' + reason : ''}`;
  row.auto.title = row.auto.ariaLabel = description;
  row.special.ariaLabel = description;
  row.special.title = description + '. Tecla ' + (i + 1);
  row.label.textContent = ready ? 'Usar' : blocked ? reason : Math.floor(energy / special.cost * 100) + '%';
  if (row.special === document.activeElement && !ready) row.aim.focus({ preventScroll: true });
  row.special.disabled = !ready;
  for (const meter of row.bars) meter.style.width = pct(energy, special.cost);
}

export function updateField(ctx) {
  if (!ui?.world.isConnected) {
    disposeField();
    const world = document.querySelector('.f-world');
    if (!world) return;
    bind(world, ctx);
  }
  const { game, s, v, prefs } = ctx;
  const n = ui, b = game.battle, r = s.run;
  n.state = ctx;
  if (n.speedValue !== v.speed) {
    n.speedValue = v.speed;
    n.speed.querySelector('span').textContent = v.speed + '×';
    n.speed.ariaLabel = speedText(v.speed);
  }
  if (n.hp !== r.hp || n.maxHp !== r.maxHp) {
    n.hp = r.hp;
    n.maxHp = r.maxHp;
    n.health.textContent = hpText(r);
    n.life.style.width = pct(r.hp, r.maxHp);
  }
  if (!b || !n.canvas) return;
  if (n.contrast !== prefs.contrast || n.large !== prefs.text) {
    n.contrast = prefs.contrast;
    n.large = prefs.text;
    n.colors = readTheme();
  }
  if (n.count !== b.remaining) {
    n.count = b.remaining;
    n.status.textContent = fmt(b.remaining);
    n.status.ariaLabel = leftText(b.remaining);
  }
  const guardText=[b.guard?'−'+b.guard.value+'%':'',b.counter?'↩ '+b.counter.value:''].filter(Boolean).join(' ');
  if(n.guard&&n.guardValue!==guardText){
    n.guardValue=guardText;n.guard.hidden=!guardText;n.guard.textContent=guardText;
  }
  const hit = b.lastHit;
  n.contact.hidden = !hit || b.elapsed - hit.tick > 0.25 * HZ * v.speed;
  if (hit && hit !== n.hit) {
    n.hit = hit;
    n.contact.style.setProperty('--hit-x', pct(hit.x, FIELD.width));
  }
  n.world.classList.toggle('f-manual', s.profile.partners.some(p => !p.auto));
  n.rows.forEach((row, i) => updateSlot(ctx, row, i));
  renderArena();
}
function readTheme() {
  const style = getComputedStyle(document.documentElement);
  const read = (key) => style.getPropertyValue('--ui-' + key).trim();
  return {
    dark: read('dark'), hp: read('loss'), boss: read('boss'), focus: read('focus'),
    support: read('life'), info: read('info'), gold: read('gold'), text: read('ink'),
    font: style.getPropertyValue('--font-display').trim(),
    size: parseFloat(style.fontSize),
  };
}

const images = new Map();
const outlined = new WeakMap();
// Recortar a luz de contorno pelo alfa do sprite uma vez por imagem e tema.
// Preserva as cores da arte e evita filtros e sombras no ciclo de combate.
function enemyArt(img, ink) {
  const cached = outlined.get(img);
  if (cached?.ink === ink) return cached.sprite;
  const create = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    return canvas.getContext('2d');
  };
  const mask = create(),
    art = create();
  const ratio = 120 / Math.max(img.naturalWidth, img.naturalHeight);
  const w = img.naturalWidth * ratio,
    h = img.naturalHeight * ratio;
  const paint = (ctx) => ctx.drawImage(img, 64 - w / 2, 64 - h / 2, w, h);
  paint(mask);
  mask.globalCompositeOperation = 'source-in';
  mask.fillStyle = ink;
  mask.fillRect(0, 0, 128, 128);
  art.globalAlpha = 0.6;
  for (const [x, y] of [
    [0, 3],
    [3, 0],
    [0, -3],
    [-3, 0],
  ])
    art.drawImage(mask.canvas, x, y);
  art.globalAlpha = 1;
  paint(art);
  const sprite = art.canvas;
  outlined.set(img, { sprite, ink });
  return sprite;
}

// Converter apenas para a exibição. O mesmo espaço de coordenadas serve
// para inimigos, projéteis e retornos visuais, sem esticar as ilustrações.
function project(width, height) {
  const size = Math.max(24, Math.min(96, width * .155, height * .132));
  const top = size * .64;
  const travel = Math.max(1, height - top - size * .53 - 5);
  return {
    width, height, size, points: new WeakMap(),
    x: (value) => width * value / FIELD.width,
    y: (value) => top + value * travel / FIELD.wall,
  };
}
function drawSprite(ctx, id, x, y, size, color) {
  let img = images.get(id);
  if (!img) {
    img = new Image();
    img.onload = () => {
      if (ui?.state.game.paused) renderArena();
    };
    img.onerror = () => {
      img.onerror = null;
      img.src = 'assets/placeholder.png';
    };
    img.src = asset(id);
    images.set(id, img);
  }
  if (img.complete && img.naturalWidth) {
    const side = (size * 128) / 120;
    ctx.drawImage(enemyArt(img, ui.colors.text), x - side / 2, y - side / 2, side, side);
  } else {
    ctx.fillStyle = color;
    ctx.fillRect(x - 7, y - 7, 14, 14);
  }
}
const bound = (value, min, max) => Math.max(min, Math.min(value, max));

// Separar silhuetas muito próximas só no eixo lateral. A profundidade da
// ameaça, a ordem, o alcance e as coordenadas do motor permanecem intactos.
function layoutEnemies(r, v, barHeight) {
  const points = [];
  for (const e of r.enemies) {
    const size = e.boss ? v.size * 1.25 : v.size;
    const radius = size / 2;
    const x = bound(v.x(e.x), radius + 1, v.width - radius - 1);
    const y = bound(v.y(e.y), radius, v.height - radius - barHeight - 1);
    const point = { e, x, y, size, left: Math.max(radius, x - radius), right: Math.min(v.width - radius, x + radius) };
    points.push(point);
    v.points.set(e, point);
  }
  // Uma segunda passagem acomoda grupos de três ou mais. O desvio de cada
  // sprite permanece limitado a meia largura, inclusive junto às bordas.
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      for (let j = i + 1; j < points.length; j++) {
        const b = points[j];
        const distance = (a.size + b.size) * .51;
        const dx = a.x - b.x, dy = a.y - b.y;
        if (dx * dx + dy * dy >= distance * distance) continue;
        const gap = Math.sqrt(distance * distance - dy * dy) - Math.abs(dx);
        const d = Math.sign(dx || -1) * gap * .5;
        a.x = bound(a.x + d, a.left, a.right);
        b.x = bound(b.x - d, b.left, b.right);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return points;
}

function renderArena() {
  if (!ui?.projection) return;
  const { ctx, colors: c, projection: v, state } = ui;
  const r = state.game.battle;
  if (!r) return;
  const reduced = ui.reduced.matches || state.prefs.reduced;
  ctx.clearRect(0, 0, v.width, v.height);
  const occupied = [];
  const barHeight = bound(v.size * .08, 3, 7);
  const points = layoutEnemies(r, v, barHeight);
  for (const { e, x, y, size } of points) {
    const bottom = y + size / 2;
    ctx.fillStyle = c.dark;
    ctx.globalAlpha = .65;
    ctx.beginPath();
    ctx.ellipse(x, bottom - size * .07, size * .37, size * .075, 0, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
    drawSprite(ctx, e.type, x, y, size, e.boss ? c.boss : c.hp);
    occupied.push({ x, y: bottom + barHeight / 2, w: size * .8, h: barHeight, e });
  }
  for (const p of r.projectiles) {
    const target = points.find(({ e }) => e.id === p.target);
    const y = v.y(p.y);
    let x = v.x(p.x);
    if (target) {
      const origin = v.x(target.e.x);
      const near = bound(1 - Math.hypot(origin - x, target.y - y) / (v.size * 2), 0, 1);
      x += (target.x - origin) * near;
    }
    ctx.save();
    ctx.translate(x, y);
    if (target) ctx.rotate(Math.atan2(target.x - x, y - target.y));
    const scale = bound(v.size / 54, .7, 1.6);
    const strength = p.special ? 1.55 : p.extra ? 0.8 : 1;
    ctx.scale(scale * strength, scale * strength);
    ctx.fillStyle = p.special ? p.color : p.extra ? c.info : c.gold;
    if (!reduced) {
      ctx.globalAlpha = .42;
      ctx.fillRect(-3, 3, 6, 14);
      ctx.globalAlpha = .22;
      ctx.fillRect(-2, 17, 4, 7);
      ctx.globalAlpha = 1;
    }
    ctx.fillRect(-4, -4, 8, 8);
    ctx.fillStyle = c.focus;
    ctx.fillRect(-2, -2, 4, 4);
    if (p.special) {
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-6, -6, 12, 12);
    }
    ctx.restore();
  }
  // Manter as barras na frente das ilustrações, inclusive em grupos densos.
  const bars = occupied.length;
  for (let i = 0; i < bars; i++) {
    const { x, y, w, h, e } = occupied[i];
    const left = x - w / 2, top = y - h / 2;
    ctx.fillStyle = c.dark;
    ctx.fillRect(left - 1, top - 1, w + 2, h + 2);
    ctx.fillStyle = e.boss ? c.boss : c.hp;
    ctx.fillRect(left, top, w * Math.max(0, e.hp) / e.maxHp, h);
    if (e.windup || e.pulse) {
      // Aviso simples de ataque, estável inclusive com movimento reduzido.
      const cx = bound(x + w * .44, 8, v.width - 8);
      const cy = bound(top - h * 2, 9, v.height - 9);
      ctx.fillStyle = c.dark;
      ctx.fillRect(cx - 7, cy - 9, 14, 18);
      ctx.fillStyle = c.focus;
      ctx.fillRect(cx - 2, cy - 7, 4, 8);
      ctx.fillRect(cx - 2, cy + 3, 4, 4);
      occupied.push({ x: cx, y: cy, w: 14, h: 18 });
    }
    // Um sinal por inimigo. O símbolo reforça a cor e nunca cobre a vida.
    const status=e.stun?['Ⅱ',c.info]:e.mark?['◆',c.gold]:e.poisons.length?['●',c.support]:
      e.slow?['↓',c.info]:e.mirror?['↩',c.gold]:e.weak?['−',c.info]:null;
    if(status){
      const box=bound(Math.round(v.size*.25),12,19);
      const sx=bound(left,box/2+1,v.width-box/2-1),sy=bound(top-box*.6-2,box/2,v.height-box/2);
      ctx.save();ctx.fillStyle=c.dark;ctx.fillRect(sx-box/2,sy-box/2,box,box);
      ctx.fillStyle=status[1];ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='900 '+(box-1)+'px system-ui';ctx.fillText(status[0],sx,sy,box-1);ctx.restore();
      occupied.push({x:sx,y:sy,w:box,h:box});
    }
    if (e.boss) {
      const px = Math.max(.75 * c.size, Math.round(v.size * .2));
      ctx.font = '800 ' + px + 'px ' + c.font;
      const width = ctx.measureText('CHEFE').width + 8;
      const center = bound(x, width / 2, v.width - width / 2);
      const y0 = top + h + 2 + px + 5 > v.height ? top - w * 1.6 - px : top + h + 2;
      ctx.fillStyle = c.dark;
      ctx.fillRect(center - width / 2, y0, width, px + 5);
      ctx.fillStyle = c.boss;
      ctx.textAlign = 'center';
      ctx.fillText('CHEFE', center, y0 + px);
      occupied.push({ x: center, y: y0 + (px + 5) / 2, w: width, h: px + 5 });
    }
  }
  if (r.fx.length) drawFeedback(ctx, r.fx, occupied, c, v, reduced);
}

// As barras e o título do chefe ficam livres. Habilidades e cura têm prioridade
// sobre os números de dano. A simulação nunca depende do espaço disponível.
function drawFeedback(ctx, events, occupied, colors, v, reduced) {
  const size = Math.max(colors.size * .9, v.size * .28);
  ctx.font = '800 ' + size + 'px ' + colors.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = colors.dark;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  const isDamage = (f) => /^\d+$/.test(f.text);
  const messages = events.filter((f) => !isDamage(f));
  if (!reduced) messages.push(...events.filter(isDamage));
  const max = Math.max(1, v.width - 12);
  for (const f of messages) {
    const w = Math.min(max, ctx.measureText(f.text).width) + 6,
      h = size + 5;
    const x = bound(v.x(f.x), w / 2, v.width - w / 2);
    const origin = bound(v.y(f.y) - v.size * .6, h / 2 + 3, v.height - h / 2 - 3);
    const shifts = isDamage(f) ? [0, -1, 1, -2, 2] : [0, -1, 1, -2, 2, -3, 3, -4, 4];
    for (const shift of shifts) {
      const y = origin + shift * h;
      if (y < h / 2 || y > v.height - h / 2) continue;
      if (occupied.some((box) => Math.abs(x - box.x) * 2 < w + box.w && Math.abs(y - box.y) * 2 < h + box.h))
        continue;
      occupied.push({ x, y, w, h });
      ctx.strokeText(f.text, x, y, max);
      ctx.fillStyle = f.text.startsWith('+') ? colors.support : f.text.startsWith('−') ? colors.hp : colors.gold;
      ctx.fillText(f.text, x, y, max);
      break;
    }
  }
  ctx.textBaseline = 'alphabetic';
}
