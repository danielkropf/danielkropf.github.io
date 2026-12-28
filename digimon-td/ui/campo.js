// Combate e preparação compartilham terreno, postos, barreira e vida da fila.
import { MAX_TEAM, TARGETS } from '../engine-v3.js';
import { allyLabel, bar, count, esc, hpReading, icon, sprite } from './base.js?v=0.3.5';

const targets = ['Perto', 'Longe', '↑ %HP', '↓ %HP', '↑ HP', '↓ HP', 'Rápido'];
const compact = ['Pto.', 'Lng.', '↑ %', '↓ %', '↑ HP', '↓ HP', 'Ráp.'];
export function targetLabel(r, a) {
  return 'Mudar alvo do ' + allyLabel(r, a) + '. Atual · ' + TARGETS[a.target];
}
export function targetText(a) {
  return `<span class="field-full">${targets[a.target]}</span><span class="field-short">${compact[a.target]}</span>`;
}
function position(r, a, prep, selectedUid) {
  const pending = prep && a.pending > 0;
  const act = !prep ? 'cycle' : pending ? 'select-offer' : 'details';
  const label = !prep
    ? targetLabel(r, a)
    : pending
      ? 'Ver ' + count(a.pending, 'carta') + ' do ' + allyLabel(r, a)
      : 'Dados do ' + allyLabel(r, a) + '. Alvo · ' + TARGETS[a.target];
  const attrs = pending
    ? `aria-pressed="${a.uid === selectedUid}"`
    : prep ? 'aria-haspopup="dialog" data-source="line"' : '';
  const caption = pending
    ? `<span class="field-full">${count(a.pending, 'carta')}</span>
       <span class="field-short"><i aria-hidden="true"></i>${a.pending}</span>`
    : targetText(a);
  return `<button type="button" class="field-unit${prep ? '' : ' aim ally-aim'}" data-act="${act}"
    data-id="${a.uid}" ${attrs} aria-label="${label}" title="${label}">
    ${sprite(a.species)}<span class="field-caption" aria-hidden="true">${caption}</span>
  </button>`;
}

// As margens têm elementos próprios. A pista permanece livre para o jogo.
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
  const shape = landmarks[biome];
  if (typeof shape !== 'string') return '';
  const detail = `<svg viewBox="0 0 72 220">${shape}</svg>`;
  return `<div class="field-scenery" aria-hidden="true">${detail.repeat(4)}</div>`;
}
const emitter = `<svg class="field-emitter" viewBox="0 0 20 36" fill="none">
  <path d="M1 33L7 5l5-4 5 5-2 26z" fill="var(--ui-deep)" stroke="currentColor" stroke-width="1.5"/>
  <path d="M8 6l4-4 4 4-4 20z" fill="currentColor"/>
  <path d="M1 33h19" stroke="currentColor" stroke-width="2"/>
</svg>`;
function barrier() {
  return `<div class="field-shield" aria-hidden="true">
    <div class="field-energy"><svg width="100%" height="100%">
      <defs><pattern id="field-hex" patternUnits="userSpaceOnUse" width="36" height="20">
        <path d="M0 0h6l6 10h12l6-10h6M0 20h6l6-10m12 0 6 10h6" fill="none" stroke="currentColor" stroke-width="1"/>
      </pattern></defs><rect width="100%" height="100%" fill="url(#field-hex)"/>
    </svg></div>${emitter}${emitter}
  </div>`;
}
export function equipeCampo(r, prep = false, selectedUid = null) {
  if (!r.team.length) return '';
  return `<div class="field-team">${scenery(r.biome)}${barrier()}
    <section id="allyList" class="field-row" aria-label="${prep ? 'Equipe' : 'Mira por parceiro'}"
      style="--field-slots:${MAX_TEAM}">
      ${r.team.map((a) => position(r, a, prep, selectedUid)).join('')}
      ${!prep && r.wave === 1 && r.team.length === 1 && !r.profile.records.runs
        ? '<p class="mini field-hint">Toque no parceiro para mudar o alvo.</p>' : ''}
    </section>
    <div class="team-health"><span class="sr-only">HP da equipe </span>${icon('heart')}
      ${bar(r.hp, r.maxHp)}<b id="totalValue">${hpReading(r)}</b>
    </div>
  </div>`;
}
