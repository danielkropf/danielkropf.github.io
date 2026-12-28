import * as ui from './ui-v3.js?v=0.3.5';
import * as cloud from './cloud-sync.js';
import { installControls } from './controls-v3.js?v=0.3.5';
import { reconcile, saveFingerprint, saveSummary, restoreKind, sameWrite } from './save-reconcile.js';
import { Run, createProfile, SPECIES, TARGETS, ITEMS, BIOMES, CARDS } from './engine-v3.js';
import { SaveStore, prepareSave, hasProgress } from './save-store.js';
installControls();
document.addEventListener('keydown', ui.moveCard);
const main = document.querySelector('#main'),
  modal = document.querySelector('#modal'),
  modalContent = document.querySelector('#modalContent');
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
let cloudReady = false,
  cloudStatus = 'Desconectado',
  cloudBusy = false,
  pendingConflict = null,
  lastSubmitted = null,
  cloudEpoch = 0;
let profile = createProfile(),
  run = null,
  view = 'menu',
  notice = '',
  lastTime = performance.now(),
  carry = 0,
  frame = 0;
const pauseMenu = document.querySelector('#pauseMenu');
let store,
  guestOffer = null,
  pendingImport = null,
  shownBackups = [],
  shownOriginals = [],
  originalFingerprint = null,
  migrationPending = false,
  conflictError = '',
  localError = '',
  pendingWrites = 0,
  scopeChanged = false;
const statusButton = document.createElement('button');
statusButton.id = 'saveStatus';
statusButton.setAttribute('aria-live', 'polite');
statusButton.hidden = true;
statusButton.className = 'btn compact';
statusButton.setAttribute('aria-haspopup', 'dialog');
statusButton.onclick = () => {
  if (!cloudBusy) saveDialog();
};
main.before(statusButton);

function failureMessage(error) {
  if (error.name === 'QuotaExceededError')
    return 'Sem espaço no navegador. Exporte as cópias antes de liberar espaço.';
  if (error.name === 'SecurityError') return 'Armazenamento bloqueado pelo navegador.';
  if (/^(Failed to fetch|NetworkError|Load failed)/i.test(error.message)) return 'Falha de conexão. Tente novamente.';
  if (/^Invalid login credentials/i.test(error.message)) return 'E-mail ou senha incorretos.';
  if (/^Email not confirmed/i.test(error.message)) return 'Confirme seu e-mail antes de entrar.';
  if (/^User already registered/i.test(error.message)) return 'Este e-mail já tem conta. Use Entrar.';
  if (error.name === 'SyntaxError') return 'Arquivo ou código inválido.';
  return error.message;
}
function displayStatus() {
  return store?.uid && localError ? 'Aguardando gravação neste aparelho.' : cloudStatus;
}
function syncState() {
  if (displayStatus() === 'Sincronizado') return 'saved';
  if (store.uid) return 'pending';
  return cloudStatus === 'Desconectado' || cloudStatus.startsWith('Confirme') ? 'guest' : 'error';
}
function refreshSyncStatus() {
  const el = document.querySelector('#syncStatus');
  if (el) {
    el.textContent = displayStatus();
    el.parentElement.dataset.state = syncState();
  }
  const msg = localError || (cloud.connected() && (!cloudReady || migrationPending) ? cloudStatus : '') || notice;
  statusButton.textContent = msg;
  statusButton.hidden = !msg;
  // Durante a onda o aviso fica no comando de pausa. O texto completo abre na pausa.
  const pause = main.querySelector('.battle-hud .pause');
  if (pause) {
    pause.toggleAttribute('data-warning',!!msg);
    pause.setAttribute('aria-label', msg ? 'Pausar combate. Aviso de salvamento. ' + msg : 'Pausar combate');
  }
  const alert = pauseMenu.querySelector('[data-save-notice]');
  if (alert) {
    alert.textContent=msg;
    alert.hidden=!msg;
  }
}
function invalidateScope() {
  if (scopeChanged) return;
  scopeChanged = true;
  cloudReady = false;
  cloudEpoch++;
  pendingConflict = guestOffer = pendingImport = null;
  shownBackups = [];
  shownOriginals = [];
  localError = 'Sessão alterada em outra aba. Exporte antes de recarregar.';
  refreshSyncStatus();
  if (modal.open || (view === 'run' && run?.phase==='battle')) staleDialog();
}
function activeScope() {
  if (scopeChanged) return false;
  try {
    if (store.current()) return true;
  } catch {
    // An unreadable store must not authorize another mutation.
  }
  invalidateScope();
  return false;
}
function requireScope() {
  if (!activeScope()) throw Error('Sessão alterada. Recarregue o jogo.');
}
function readBackups() {
  try {
    return store.backups();
  } catch {
    notice = 'Falha ao ler as cópias locais. Arquivos preservados.';
    refreshSyncStatus();
    return [];
  }
}
function baselineKey() {
  return 'digitd-cloud-baseline-v1:' + store.uid;
}
function baseline() {
  return localStorage.getItem(baselineKey());
}
function setBaseline(payload) {
  requireScope();
  const fp = saveFingerprint(payload);
  if (baseline() !== fp) store.put(baselineKey(), fp);
}
function snapshot() {
  const state = run?.snapshot() || null;
  return { profile: state?.profile || profile, run: state, updatedAt: Date.now() };
}
function switchScope() {
  cloudEpoch++;
  cloudReady = migrationPending = scopeChanged = false;
  pendingConflict = guestOffer = pendingImport = originalFingerprint = lastSubmitted = null;
  shownBackups = [];
  shownOriginals = [];
  pendingWrites = 0;
  const uid = cloud.accountId();
  store = new SaveStore(uid, undefined, () => !scopeChanged && cloud.currentSession(uid));
  profile = createProfile();
  run = null;
  carry = 0;
  view = 'menu';
  notice = localError = conflictError = '';
  cloudStatus = store.uid ? 'Aguardando sincronização' : 'Desconectado';
  try {
    const data = store.read();
    if (!store.uid && data && data.owner === undefined)
      notice =
        'Partida antiga sem conta. Confira antes de associar.';
    if (store.uid) {
      const raw = localStorage.getItem('digitd-gdd-v1');
      if (raw) {
        try {
          if (JSON.parse(raw).owner === undefined)
            notice = 'Há uma cópia de visitante. Saia da conta para acessá-la.';
        } catch {}
      }
    }
    if (data) {
      const ready = prepareSave(data);
      if (ready.migrated) {
        originalFingerprint = saveFingerprint(data);
        store.retainOriginal = true;
        notice ||= 'Progresso atualizado. O original será guardado neste aparelho.';
      }
      run = ready.game;
      profile = run?.profile || ready.payload.profile;
    }
  } catch {
    store.blocked = true;
    localError = 'Salvamento ilegível ou incompatível. Original protegido.';
  }
  refreshSyncStatus();
}
function diskMatches(payload) {
  const disk = store.last && JSON.parse(store.last);
  return !!disk && disk.updatedAt === payload.updatedAt && disk.run?.rev === payload.run?.rev &&
    saveFingerprint(disk) === saveFingerprint(payload);
}
function writeLocal(payload) {
  requireScope();
  try {
    if (store.retainOriginal || !diskMatches(payload)) store.write(payload);
    originalFingerprint = null;
    localError = '';
  } catch (error) {
    if (activeScope())
      localError = 'Falha ao salvar. ' + failureMessage(error);
    refreshSyncStatus();
    throw error;
  }
}
async function syncPayload(payload, force = false) {
  if (!cloudReady || store.blocked || !activeScope() || localError || !diskMatches(payload)) return false;
  if (!force && sameWrite(payload, lastSubmitted)) return true;
  lastSubmitted = payload;
  const epoch = cloudEpoch;
  const current = () => epoch === cloudEpoch && activeScope();
  pendingWrites++;
  cloudStatus = 'Salvando na nuvem…';
  refreshSyncStatus();
  try {
    await cloud.push(payload, current);
    if (!current()) return false;
    setBaseline(payload);
    migrationPending = false;
    // A response for an earlier decision must not mark a newer, uncommitted one as saved.
    if (cloudReady && pendingWrites === 1 && !localError && diskMatches(payload)) cloudStatus = 'Sincronizado';
    return true;
  } catch (error) {
    if (current() && cloudReady) {
      cloudStatus = 'Sincronização pendente. ' + failureMessage(error);
      cloudReady = false;
      lastSubmitted = null;
    }
    return false;
  } finally {
    if (epoch === cloudEpoch) {
      pendingWrites--;
      refreshSyncStatus();
    }
  }
}
function persist() {
  if (store.blocked || !activeScope()) return;
  if (run) run.rev++;
  originalFingerprint = null;
  const payload = snapshot();
  profile = payload.profile;
  try {
    writeLocal(payload);
  } catch {
    return;
  }
  refreshSyncStatus();
  syncPayload(payload);
}
// Never install a candidate into the live game until the local write is durable.
function applySave(ready) {
  writeLocal(ready.payload);
  run = ready.game;
  profile = run?.profile || ready.payload.profile;
  carry = 0;
  view = 'menu';
}
const phaseTitle = {
  egg: 'Digiovo', prep: 'Preparação', battle: 'Início da onda', victory: 'Vitória', defeat: 'Derrota',
};
function saveDescription(payload, comparing = false) {
  const s = saveSummary(payload);
  const choices = ui.groupedCount(s.pending, 'carta pendente', 'cartas pendentes');
  if (!s.phase) return 'Coleção · ' + ui.groupedCount(s.species, 'espécie liberada', 'espécies liberadas') +
    ' · ' + ui.groupedCount(s.wins, 'vitória');
  const where = s.phase === 'battle' ? 'Início da onda\u00a0' + s.wave
    : [s.wave && 'Onda\u00a0' + s.wave, phaseTitle[s.phase]].filter(Boolean).join(' · ');
  const balance = ui.groupedCount(s.coins, 'moeda');
  if (comparing) return where + '\n' + choices + ' · ' + balance;
  return [where, s.pending && choices, balance].filter(Boolean).join(' · ');
}
function versionPanel(title, payload, other, action = '') {
  const { run: r, profile: p } = payload;
  const details = saveDescription(payload, true).split('\n');
  // The in-memory snapshot has a new timestamp. Only show a confirmed date.
  let source = payload;
  if (title === 'Neste aparelho') {
    try {
      const stored = JSON.parse(store.last);
      source = stored && saveFingerprint(stored) === saveFingerprint(payload) ? stored : null;
    } catch { source = null; }
  }
  const date = source?.updatedAt;
  if (Number.isFinite(date) && date > 0 && date <= 8.64e15)
    details.push(new Date(date).toLocaleString('pt-BR'));
  else details.push('Horário indisponível');
  if (r) {
    details.push([
      BIOMES[r.biome].name, r.endless && 'Endless', r.routeChoice && 'Mapa ativo',
      r.id !== other.run?.id && 'Semente ' + r.seed,
      ui.compactList(r.inventory.map((id) => ITEMS[id].name)),
    ].filter(Boolean).join(' · '));
    for (const [i, a] of r.team.entries()) {
      const cards = r.offers.find((o) => o.uid === a.uid)?.cards;
      const upgrades = a.cardHistory.map((id) => id === 'range' ? 'Alcance' : CARDS.find((c) => c.id === id)?.name);
      details.push([
        (i + 1) + '.\u00a0' + SPECIES[a.species].name, Math.ceil(a.hp) + '/' + a.maxHp + '\u00a0HP',
        'Mira · ' + ui.priority(a).replace(' % HP', '\u00a0%\u00a0HP'), a.equipment && ITEMS[a.equipment].name,
        upgrades.length && 'Cartas usadas · ' + ui.compactList(upgrades),
        cards && 'Oferta · ' + cards.map((c) => c.id === 'range' ? 'Alcance' : c.name).join(', '),
      ].filter(Boolean).join(' · '));
    }
    if (r.eggOffers) details.push('Digiovos · ' + r.eggOffers.map((id) => SPECIES[id].name).join(', '));
  }
  const changes = ui.collectionChanges(p, other.profile, !!r);
  return '<article class="notice version-panel"><h3>' + esc(title) + '</h3><p>' +
    details.map(esc).join('<br>').replaceAll(' · ', '&nbsp;· ') + '</p>' + changes + action + '</article>';
}
function recoveryDialog() {
  openDialog(
    '<h2>Recuperar salvamento</h2><p role="alert">' +
      esc(localError) +
      '</p><p>Ao reiniciar, o original fica guardado neste navegador.</p>' +
      btn('Exportar original', 'recover-export') +
      btn('Reiniciar…', 'recover-reset') +
      (cloud.connected() ? btn('Sair da conta', 'cloud-logout') : ''),
  );
}
function downloadRaw(raw, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function downloadSave(payload, filename = 'DigiTD-save.json') {
  downloadRaw(JSON.stringify(payload), filename);
}
function staleDialog() {
  openDialog(
    '<h2>Sessão alterada em outra aba</h2><p role="alert">Exporte esta cópia antes de recarregar.</p>' +
      btn('Exportar cópia', store.blocked ? 'recover-export' : 'export'),
  );
}
function originalsPanel() {
  const prefix = store.key + ':recovery:';
  const sourceNames = {
    legacy: 'Versão anterior', local: 'Aparelho antes da atualização',
    cloud: 'Nuvem antes da atualização', import: 'Antes da conversão',
  };
  shownOriginals = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) shownOriginals.push(key);
    }
  } catch {
    return '<p role="alert">Falha ao consultar os originais.</p>';
  }
  if (!shownOriginals.length) return '';
  return '<details><summary id="preservedSummary">Originais neste navegador (' + shownOriginals.length +
    ')</summary>' +
    shownOriginals.sort().map((key, i) => {
      const source = key.slice(prefix.length).split('-')[0];
      const name = Object.hasOwn(sourceNames, source) ? sourceNames[source] : 'Antes do reinício';
      return btn('Exportar ' + (i + 1) + ' · ' + name, 'recovery-file', 'data-index="' + i + '"');
    }).join('') + '</details>';
}
function saveDialog() {
  pendingImport = null;
  if (scopeChanged) return staleDialog();
  if (store.blocked) {
    recoveryDialog();
    return;
  }
  if (!activeScope()) return staleDialog();
  if (pendingConflict) {
    conflictDialog();
    return;
  }
  if (guestOffer) {
    offerGuest();
    return;
  }
  const value = JSON.stringify(snapshot());
  shownBackups = readBackups();
  const account = cloud.enabled()
    ? '<section class="account stack"><div class="notice account-state" data-state="' + syncState() + '">' +
      '<p class="sync" id="syncStatus" role="status">' + esc(displayStatus()) + '</p>' +
      (cloud.connected()
        ? '<p class="mini wait-sync">Troque de aparelho só após “Sincronizado”.</p>'
        : '<p class="mini">Conta e visitante têm salvamentos separados.</p>') + '</div>' +
      (cloud.connected()
        ? btn('Sincronizar agora', 'cloud-load') + btn('Sair da conta', 'cloud-logout')
        : '<label>E-mail<input id="cloudEmail" type="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false"></label>' +
          '<label>Senha<input id="cloudPassword" type="password" autocomplete="current-password"></label>' +
          btn('Entrar', 'cloud-login') +
          btn('Criar conta', 'cloud-signup')) +
      '</section>'
    : '<p class="notice">Salvamento só neste navegador. Exporte para guardar uma cópia.</p>';
  openDialog(
    '<h2>Salvamento</h2>' +
      (run?.phase === 'battle' ? '<p class="notice mini">Ao trocar de aparelho ou sincronizar, a onda recomeça.</p>' : '') +
      (localError ? '<p role="alert">' + esc(localError) + '</p>' :
        notice ? '<p role="status">' + esc(notice) + '</p>' : '') +
      (!localError && notice ? btn('Entendi', 'dismiss-notice') : '') +
      (localError ? btn('Tentar salvar', 'retry-save') : '') +
      account +
      '<div class="file-actions stack">' +
      btn('Exportar arquivo', 'export') +
      '<label class="file-picker"><span class="btn quiet">Importar JSON</span><input id="importFile" type="file" accept="application/json,.json"></label></div>' +
      originalsPanel() +
      (shownBackups.length
        ? '<h3>Cópias de segurança</h3>' +
          shownBackups
            .map((b, i) => {
              const attr = 'data-index="' + i + '"';
              const ally = b.payload.run?.team?.[0];
              const target = ally && TARGETS[ally.target] ? ' · ' + (SPECIES[ally.species]?.name || 'Alvo') + ' · ' + TARGETS[ally.target] : '';
              const date = Number.isFinite(b.date) ? new Date(b.date).toLocaleString('pt-BR') : '';
              return '<article class="panel"><h4>' + (i + 1) + '. ' + esc(b.label) +
                '</h4><p>' + esc(date) + '<br>' + esc(saveDescription(b.payload) + target) + '</p>' +
                btn('Comparar', 'backup-restore', attr + ' aria-label="Comparar e restaurar cópia ' +
                  (i + 1) + '"') +
                btn('Exportar', 'backup-export', attr + ' aria-label="Exportar cópia ' + (i + 1) + '"') +
                '</article>';
            })
            .join('')
        : '') +
      '<details class="save-code"><summary>Código de salvamento</summary>' +
      '<div class="stack"><textarea id="saveText" rows="3" aria-label="Código de salvamento" spellcheck="false">' +
      esc(value) + '</textarea>' + btn('Importar código', 'import') + '</div></details>',
    store.uid ? 'Conta' : 'Visitante', 'save',
  );
}

function openDialog(html, tag = '', glyph = 'info') {
  modalContent.innerHTML = html;
  ui.prepareDialog(modal, tag, glyph);
  ui.bindDetails(modal);
}
function busy(value) {
  cloudBusy = value;
  modal.setAttribute('aria-busy',String(value));
  if(value) modal.dataset.pending = 'Aguarde…';
  else delete modal.dataset.pending;
}
function canPlay() {
  if (cloudBusy) return false;
  if (store.blocked || !activeScope() || pendingConflict || guestOffer || pendingImport) {
    saveDialog();
    return false;
  }
  return true;
}

const visualActions = {
  'cloud-login':['save','primary'], 'cloud-signup':['plus','quiet'], 'cloud-load':['redo','primary'],
  'guest-copy':['save',''], 'cloud-choose-local':['save',''], 'cloud-choose-remote':['save',''],
  'cloud-logout':['back','quiet'], 'retry-save':['redo','primary'], 'recover-reset':['warning','quiet'],
  'recover-apply':['warning','destructive'], 'logout-apply':['warning','destructive'],
  'cancel-import':['back','primary'], 'confirm-import':['warning','destructive'],
  'backup-restore':['redo',''], 'recover-export':['save','primary'], 'export':['save',''],
};
function btn(label, action, args = '', extra = '') {
  const [symbol,cls] = visualActions[action] || ['',''];
  return ui.btn(action, label, symbol, cls, args + ' ' + extra);
}

let returnToRun = null;
function leaveRun() {
  returnToRun = null;
  const saved = snapshot();
  if (run?.phase === 'battle') run = Run.restore(saved.run);
  profile = run?.profile || saved.profile;
  carry = 0;
}
function showMenu() {
  returnToRun = null;
  view = 'menu';
  ui.mount(main, ui.home(run, profile, !!store.uid), 'menu');
}
function startNew() {
  if (localError) {
    saveDialog();
    return;
  }
  if (run && run.phase !== 'defeat') {
    const progress = run.victory
      ? 'A vitória fica registrada. Você perde a continuação no endless.'
      : run.wave > (run.phase === 'battle' ? 1 : 0)
        ? 'XP e marcos das ondas concluídas serão mantidos.'
        : 'Sem ondas concluídas, não há recompensas.';
    openDialog(
      '<h2>Começar outra aventura?</h2>' +
      '<div class="notice danger"><b>Você perderá a equipe e as escolhas pendentes.</b></div>' +
      '<p>' + progress + '</p><div class="dialog-actions">' +
      ui.btn('new-cancel','Manter a atual','back','primary') +
      ui.btn('new-confirm','Encerrar e começar outra','warning','destructive',
        'data-run="' + esc(run.id) + '" data-rev="' + run.rev + '"') +
      '</div>', [phaseTitle[run.phase], run.wave && 'Onda\u00a0' + run.wave].filter(Boolean).join(' · '), 'warning',
    );
    return;
  }
  run = new Run(profile);
  view = 'run';
  persist();
  render();
}

function collection() {
  if (view === 'collection') return;
  returnToRun = view === 'run' && run ? {
    run, y: window.scrollY, prepMenu: run.phase==='prep' && modal.open,
  } : null;
  if (modal.open) {
    modal.close();
    modalContent.replaceChildren();
  }
  view = 'collection';
  ui.mount(main, ui.collection(run?.profile || profile, returnToRun?.run.phase), 'collection');
  ui.bindCollection(main, run?.profile || profile);
}
function render() {
  if (view !== 'run' || !run) return;
  const r = run;
  let html;
  switch (r.phase) {
    case 'egg': html=ui.intro(r); break;
    case 'defeat':
    case 'victory': html=ui.results(r); break;
    case 'battle': html=ui.battle(r); break;
    case 'prep': html=ui.preparation(r); break;
    default: return;
  }
  ui.mount(main, html, r.phase, r);
  if (r.phase === 'battle') {
    draw();
    ui.updateBattle(r);
    if (r.paused) {
      pauseMenu.innerHTML=ui.pause(r);
      pauseMenu.showModal();
      pauseMenu.scrollTop=0;
    }
    refreshSyncStatus();
  }
}
function info(uid, fromTeam) {
  const a=run.team.find(a=>a.uid===uid);
  if (a) openDialog(ui.details(run,a) + (fromTeam ? ui.btn('team-data','Voltar à equipe','back','quiet') : ''));
}
function conflictDialog() {
  const { local, remote } = pendingConflict;
  const controls = btn('Exportar do aparelho', 'cloud-export-local') +
    btn('Exportar da nuvem', 'cloud-export-remote') + btn('Sair da conta sem substituir', 'cloud-logout');
  openDialog(
    '<h2>Qual versão manter?</h2>' +
    (conflictError ? '<p role="alert">' + esc(conflictError) + '</p>' + controls : '') +
    '<p>A versão escolhida substitui a outra. As duas ficam nas cópias de segurança.</p>' +
    versionPanel('Neste aparelho', local, remote, btn('Usar a do aparelho', 'cloud-choose-local')) +
    versionPanel('Na nuvem', remote, local, btn('Usar a da nuvem', 'cloud-choose-remote')) +
    ui.btn('close-panel','Voltar sem substituir','back','primary') +
    (conflictError ? '' : controls),
  );
}

function offerGuest() {
  openDialog(
    '<h2>Conta sem aventura</h2>' +
      (conflictError ? '<p role="alert">' + esc(conflictError) + '</p>' : '') +
      '<p>Copie a partida de visitante só se for sua. O original ficará separado.</p><p>' +
      esc(saveDescription(guestOffer.payload)) +
      '</p>' +
      btn('Copiar para a conta', 'guest-copy') +
      btn('Começar do zero', 'guest-skip') +
      btn('Sair da conta', 'cloud-logout'),
  );
}
// All decisions use the same durable-local-first commit, including explicit
// conflict choices and a retry after quota failure. Do not upload a conversion
// merely because the player opened the game.
async function finishSync(payload, upload, converted = false) {
  requireScope();
  writeLocal(payload);
  cloudReady = true;
  if (upload) {
    if (!(await syncPayload(payload, true))) throw Error(cloudStatus);
  } else {
    setBaseline(payload);
    migrationPending = converted;
    lastSubmitted = converted ? null : payload;
    cloudStatus = converted
      ? 'Original da nuvem preservado. Jogue ou sincronize para enviar a atualização.'
      : 'Sincronizado';
  }
  requireScope();
  if (modal.open) modal.close();
  refreshSyncStatus();
  leaveRun();
  showMenu();
}
function syncFailed(error) {
  if (scopeChanged) return staleDialog();
  cloudReady = false;
  lastSubmitted = null;
  const message = failureMessage(error);
  cloudStatus = message.startsWith('Sincronização pendente') ? message : 'Sincronização pendente. ' + message;
  conflictError = cloudStatus;
  refreshSyncStatus();
  saveDialog();
}
async function chooseGuest(copy) {
  if (!guestOffer || cloudBusy || !activeScope()) return;
  busy(true);
  try {
    if (localStorage.getItem('digitd-gdd-v1') !== guestOffer.source) {
      invalidateScope();
      return;
    }
    if (copy) applySave(guestOffer);
    guestOffer = null;
    await finishSync(snapshot(), true);
  } catch (error) {
    syncFailed(error);
  } finally {
    busy(false);
  }
}
async function chooseCloud(localChoice) {
  if (!pendingConflict || cloudBusy || !activeScope()) return;
  busy(true);
  const { local, remote, converted } = pendingConflict;
  try {
    store.backupVersions([
      { payload: local, label: 'Neste aparelho antes da escolha' },
      { payload: remote, label: 'Na nuvem antes da escolha' },
    ]);
    if (localChoice) writeLocal(local);
    else applySave(prepareSave(remote));
    pendingConflict = null;
    await finishSync(localChoice ? local : remote, localChoice, !localChoice && converted);
  } catch (error) {
    syncFailed(error);
  } finally {
    busy(false);
  }
}
async function cloudLoad(manual = false) {
  if (cloudBusy || !store.uid || store.blocked || !activeScope()) return;
  busy(true);
  cloudReady = false;
  pendingConflict = guestOffer = pendingImport = null;
  lastSubmitted = null;
  conflictError = '';
  const epoch = cloudEpoch;
  try {
    cloudStatus = 'Consultando nuvem…';
    openDialog('<h2>Comparando salvamentos…</h2>');
    const raw = await cloud.pull();
    if (epoch !== cloudEpoch || !activeScope()) return;
    const ready = raw ? prepareSave(raw) : null;
    if (ready?.migrated) store.preserve(JSON.stringify(raw), 'cloud');
    const remote = ready?.payload ?? null;
    const local = snapshot();
    const decision = reconcile(hasProgress(local) ? local : null, remote, baseline(), {
      local: originalFingerprint, remote: ready?.migrated ? saveFingerprint(raw) : null,
    });
    if (decision === 'choose') {
      cloudStatus = 'Escolha qual salvamento manter.';
      pendingConflict = { local, remote, converted: ready.migrated };
      conflictDialog();
      return;
    }
    if (decision === 'new') {
      try {
        const guestStore = new SaveStore(null);
        const guest = guestStore.read();
        if (hasProgress(guest)) {
          guestOffer = { ...prepareSave(guest), source: guestStore.last };
          cloudStatus = 'Escolha como começar nesta conta.';
          offerGuest();
          return;
        }
      } catch {
        notice = 'Arquivo de visitante protegido. Saia da conta para recuperá-lo.';
      }
    }
    if (decision === 'download') {
      store.backup(local, 'Progresso local anterior');
      applySave(ready);
    }
    const useRemote = decision === 'download' || decision === 'same';
    if (decision === 'same' && remote.run?.rev !== local.run?.rev) applySave(ready);
    const upload = !useRemote || (manual && ready.migrated);
    await finishSync(useRemote ? remote : local, upload, useRemote && ready.migrated);
  } catch (error) {
    if (epoch === cloudEpoch) syncFailed(error);
  } finally {
    busy(false);
    refreshSyncStatus();
  }
}
async function cloudAuth(signup) {
  if (cloudBusy || !activeScope()) return;
  try {
    const email = document.querySelector('#cloudEmail').value.trim(),
      password = document.querySelector('#cloudPassword').value;
    if (!email || password.length < 6) throw Error('Informe o e-mail e uma senha de 6 ou mais caracteres.');
    if (localError) throw Error('Exporte ou recupere a partida antes de trocar de conta.');
    busy(true);
    const result = await cloud.authenticate(email, password, signup, activeScope);
    if (scopeChanged) return;
    if (result.confirmation) {
      cloudStatus = 'Confirme o e-mail pelo link recebido e entre.';
      saveDialog();
      return;
    }
    switchScope();
    showMenu();
    busy(false);
    if (store.blocked) recoveryDialog();
    else await cloudLoad();
  } catch (error) {
    cloudStatus = failureMessage(error);
    saveDialog();
  } finally {
    busy(false);
  }
}
async function signOut(confirmed = false) {
  if (cloudBusy || !activeScope()) return;
  if (localError && !store.blocked) {
    try {
      writeLocal(snapshot());
    } catch {
      if (!confirmed) {
        openDialog('<h2>Sair sem salvar?</h2><p role="alert">Exporte o progresso antes de sair.</p>' +
          btn('Ficar na conta','cancel-import') + btn('Exportar arquivo','export') +
          btn('Já exportei, sair da conta','logout-apply'));
        return;
      }
    }
  }
  if (!activeScope()) return;
  busy(true);
  cloudReady = false;
  cloudEpoch++;
  try {
    await cloud.logout();
    if (scopeChanged) return;
    switchScope();
    showMenu();
    saveDialog();
  } catch (error) {
    localError = failureMessage(error);
    refreshSyncStatus();
  } finally {
    busy(false);
  }
}
function importFailed(error) {
  pendingImport = null;
  if (!activeScope()) return staleDialog();
  openDialog('<h2>Não foi possível importar</h2><p role="alert">' + esc(failureMessage(error)) +
    '</p><p>Progresso atual mantido.</p>' + btn('Voltar', 'cancel-import') +
    btn('Exportar versão atual', 'export'));
}
function checkBackup(backup) {
  if (backup && !store.backups().some((item) => sameWrite(item, backup)))
    throw Error('A lista de cópias mudou. Escolha novamente.');
}
function commitImport(restore) {
  requireScope();
  if (!restore || restore.store !== store || saveFingerprint(snapshot()) !== saveFingerprint(restore.current))
    throw Error('A partida mudou. Reabra o arquivo.');
  const { current, ready, source } = restore;
  checkBackup(restore.backup);
  if (ready.migrated) store.preserve(source, 'import');
  if (hasProgress(current)) {
    store.backupVersions([
      { payload: current, label: 'Antes da restauração' },
      { payload: ready.payload, label: 'Versão importada' },
    ]);
  }
  applySave(ready);
  pendingImport = null;
  notice = 'Versão restaurada neste aparelho.';
  refreshSyncStatus();
  syncPayload(ready.payload);
  modal.close();
  showMenu();
}
function loadSave(text, backup = null) {
  if (!canPlay()) return;
  try {
    checkBackup(backup);
    const ready = prepareSave(JSON.parse(text)), current = snapshot();
    const restore = { current, ready, store, source: text, backup };
    const kind = restoreKind(current, ready.payload);
    if (kind === 'same') {
      notice = 'Esta versão já está no aparelho.';
      refreshSyncStatus();
      saveDialog();
      return;
    }
    if (!hasProgress(current)) {
      commitImport(restore);
      return;
    }
    pendingImport = restore;
    const warning = {
      'earlier-wave': 'Você voltará a uma onda anterior.',
      'fewer-actions': 'Esta versão tem menos ações e pode ser mais antiga.',
      fork: 'São caminhos diferentes. A cópia avançou mais ondas com menos ações.',
      alternative: 'Mesma aventura, decisões diferentes.',
      different: 'Outra aventura ou coleção.',
    }[kind];
    openDialog(
      '<h2>Restaurar esta versão?</h2><p role="alert">' + esc(warning) +
        '</p><p>A aventura e a coleção serão substituídas. As duas versões ficam nas cópias de segurança.' +
        (store.uid ? ' A versão restaurada vai para a nuvem na próxima sincronização.' : '') + '</p>' +
        versionPanel('Neste aparelho', current, ready.payload) +
        versionPanel(backup ? 'Cópia de segurança' : 'Versão importada', ready.payload, current) +
        '<label class="toggle"><input type="checkbox" id="confirmRestore"> Substituir meu progresso atual</label>' +
        btn('Manter versão atual', 'cancel-import') +
        btn('Restaurar e substituir', 'confirm-import', '', 'disabled'),
    );
  } catch (error) {
    importFailed(error);
  }
}
function handleStorageAction(b) {
  switch (b.dataset.act) {
    case 'cancel-import':
      saveDialog();
      break;
    case 'confirm-import':
      if (!pendingImport || !document.querySelector('#confirmRestore')?.checked) break;
      try {
        commitImport(pendingImport);
      } catch (error) {
        importFailed(error);
      }
      break;
    case 'dismiss-notice':
      notice = '';
      refreshSyncStatus();
      saveDialog();
      break;
    case 'retry-save':
      try {
        const current = snapshot();
        writeLocal(current);
        refreshSyncStatus();
        if (store.uid && !cloudReady) {
          cloudLoad(true);
          break;
        }
        syncPayload(current);
      } catch {
        // writeLocal keeps the in-memory state available for export.
      }
      saveDialog();
      break;
    case 'guest-copy':
      chooseGuest(true);
      break;
    case 'guest-skip':
      chooseGuest(false);
      break;
    case 'cloud-logout':
      signOut();
      break;
    case 'recover-export':
      downloadRaw(store.last ?? '', 'DigiTD-original.json');
      break;
    case 'recovery-file': {
      const key = shownOriginals[+b.dataset.index];
      if (!key?.startsWith(store.key + ':recovery:')) break;
      const raw = localStorage.getItem(key);
      if (raw !== null) downloadRaw(raw, 'DigiTD-original.json');
      else {
        notice = 'Original indisponível neste navegador.';
        saveDialog();
      }
      break;
    }
    case 'logout-apply':
      if (modal.open && modal.contains(b)) signOut(true);
      break;
    case 'recover-reset':
      if (!store.blocked) break;
      openDialog('<h2>Reiniciar o progresso local?</h2><p class="notice danger">O original ficará guardado neste navegador.</p>' +
        btn('Cancelar','cancel-import') + btn('Guardar e reiniciar','recover-apply'));
      break;
    case 'recover-apply':
      if (store.blocked && modal.open && modal.contains(b)) {
        try {
          requireScope();
          store.quarantine();
          switchScope();
          modal.close();
          showMenu();
          if (store.uid) cloudLoad();
        } catch (error) {
          localError = failureMessage(error);
          refreshSyncStatus();
          recoveryDialog();
        }
      }
      break;
    case 'export':
      downloadSave(snapshot());
      break;
    default:
      return false;
  }
  return true;
}
window.addEventListener('storage', (event) => {
  if (event.storageArea && event.storageArea !== localStorage) return;
  if (event.key === 'digitd-cloud-session-v1') {
    if (cloud.currentSession(store.uid, event.newValue)) return;
  } else if (event.key !== null && event.key !== store.key &&
    !(guestOffer && event.key === 'digitd-gdd-v1')) return;
  invalidateScope();
});
window.addEventListener('online', () => {
  if (store.uid && !cloudReady && !modal.open && view === 'menu' && !pendingConflict && !guestOffer)
    cloudLoad();
});
modal.addEventListener('cancel', (e) => {
  if (cloudBusy) e.preventDefault();
});
modal.addEventListener('close', () => {
  if (!modal.open) {
    pendingImport = null;
    modalContent.replaceChildren();
    modal.removeAttribute('aria-labelledby');
  }
});

document.addEventListener('change', (e) => {
  if (cloudBusy || store.blocked || !activeScope()) return;
  if (e.target.id === 'confirmRestore' && pendingImport) {
    modalContent.querySelector('[data-act=confirm-import]').disabled = !e.target.checked;
    return;
  }
  if (pendingConflict || guestOffer || pendingImport) return;
  if (e.target.matches('[data-equip]') && e.target.value !== '') {
    if (run.equip(+e.target.dataset.equip, +e.target.value)) {
      persist();
      render();
    }
  }
  if (e.target.id === 'importFile') {
    const f = e.target.files[0], active = store, input = e.target;
    const live = () => active === store && modal.open && input.isConnected &&
      input.files[0] === f && !cloudBusy && activeScope();
    if (f) f.text().then((t) => {
      if (live()) loadSave(t);
    }).catch((error) => {
      if (live()) importFailed(error);
    });
  }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || !b.isConnected || b.disabled) return;
  const action = b.dataset.act;
  if (cloudBusy || modal.contains(b) !== modal.open) return;
  if (!modal.open && pauseMenu.open && !pauseMenu.contains(b)) return;
  if (action === 'close-panel') {
    modal.close();
    return;
  }
  if (action === 'save') {
    saveDialog();
    return;
  }
  // A stale tab is read-only. Only its in-memory export remains available.
  if (!activeScope()) {
    if (b.dataset.act === 'export' || b.dataset.act === 'recover-export') handleStorageAction(b);
    else staleDialog();
    return;
  }
  if (handleStorageAction(b)) return;
  if (store.blocked) {
    recoveryDialog();
    return;
  }
  if (pendingImport || ((pendingConflict || guestOffer) && !b.dataset.act.startsWith('cloud-'))) {
    saveDialog();
    return;
  }
  const { act, id, index, dir, item, route } = b.dataset;
  if (['egg','card','buy'].includes(act) && (view!=='run' || !ui.consumePreview(run,b))) {
    render();
    return;
  }
  let changed = false;
  switch (act) {
    case 'settings':
      openDialog(ui.settings());
      return;
    case 'team-data':
      if (run?.phase === 'battle') openDialog(ui.showTeam(run),'Combate em pausa','team');
      return;
    case 'records':
      openDialog(ui.records(run?.profile || profile));
      return;
    case 'preview':
      if (view!=='run' || !ui.preview(run,b)) return;
      ui.announce(b.closest('[data-choice]').querySelector('.confirm-choice').getAttribute('aria-label'));
      return;
    case 'prep-menu':
      if (view==='run' && run?.phase==='prep') openDialog(ui.prepMenu(run));
      return;
    case 'select-offer':
      ui.selectOffer(run,+id);
      render();
      return;
    case 'jump':
      if (view==='run' && ui.openSection(run,b.dataset.jump)) {
        if (modal.open) modal.close();
        render();
        const heading = main.querySelector('#teamTitle, #shop h2, #decisions h2') || main.querySelector('.field-hud h1');
        heading?.focus({preventScroll:true});
        window.scrollTo({top:0,behavior:'instant'});
      }
      return;
    case 'cloud-login':
      cloudAuth(false);
      return;
    case 'cloud-signup':
      cloudAuth(true);
      return;
    case 'cloud-load':
      cloudLoad(true);
      return;
    case 'cloud-choose-local':
      chooseCloud(true);
      return;
    case 'cloud-choose-remote':
      chooseCloud(false);
      return;
    case 'cloud-export-local':
      if (pendingConflict) downloadSave(pendingConflict.local, 'DigiTD-local.json');
      return;
    case 'cloud-export-remote':
      if (pendingConflict) downloadSave(pendingConflict.remote, 'DigiTD-nuvem.json');
      return;
    case 'backup-restore':
    case 'backup-export': {
      const backup = shownBackups[+index];
      if (!backup) return;
      if (act === 'backup-restore') loadSave(JSON.stringify(backup.payload), backup);
      else downloadSave(backup.payload, 'DigiTD-backup.json');
      return;
    }
    case 'new':
      startNew();
      return;
    case 'new-cancel':
      modal.close();
      return;
    case 'new-confirm':
      if (!modal.open || !modal.contains(b) || !run || b.dataset.run !== run.id ||
          b.dataset.rev !== String(run.rev) || run.phase === 'defeat') return;
      if (localError) return saveDialog();
      if (run.phase !== 'victory') run.abandon();
      profile = run.profile;
      run = null;
      modal.close();
      startNew();
      return;
    case 'menu': {
      if (modal.open) modal.close();
      const fromBook = view === 'collection';
      leaveRun();
      showMenu();
      if (fromBook) main.querySelector('#collection')?.focus({preventScroll:true});
      return;
    }
    case 'collection':
      collection();
      return;
    case 'back-to-run':
      if (view === 'collection' && returnToRun?.run === run && run) {
        const { y, prepMenu } = returnToRun;
        returnToRun = null;
        view = 'run';
        render();
        window.scrollTo({ top: y, behavior: 'instant' });
        if (prepMenu) {
          main.querySelector('[data-act=prep-menu]')?.focus({ preventScroll: true });
          openDialog(ui.prepMenu(run));
        }
        const surface = prepMenu ? modal : run.paused ? pauseMenu : main;
        const destination = surface.querySelector('#collection');
        destination?.focus({ preventScroll: true });
        const bounds = destination?.getBoundingClientRect();
        if (bounds && (bounds.top < 0 || bounds.bottom > innerHeight))
          destination.scrollIntoView({block:'nearest',behavior:'instant'});
      }
      return;
    case 'species': {
      if (view !== 'collection') return;
      const html = ui.speciesDetails(run?.profile || profile, id);
      if (html) openDialog(html);
      return;
    }
    case 'resume':
      view = 'run';
      render();
      return;
    case 'details':
      info(+id, b.dataset.source==='team');
      return;
    case 'egg':
      changed = run.selectEgg(+index);
      break;
    case 'order':
      changed = run.order(+id, +dir);
      break;
    case 'cycle':
      changed = run.cycle(+id);
      if (changed && run.phase === 'battle') {
        ui.updateBattle(run,+id);
        return;
      }
      break;
    case 'card':
      changed = run.takeCard(+id, +index);
      break;
    case 'reroll':
      changed = run.reroll(id ? +id : null);
      break;
    case 'equip':
      changed = run.equip(+id, +index);
      break;
    case 'buy':
      changed = run.buy(item);
      break;
    case 'advance':
      changed = run.finishPrep(route);
      break;
    case 'endless':
      changed = run.continueEndless();
      break;
    case 'pause':
      run.paused = !run.paused;
      render();
      if (!run.paused) main.querySelector('[data-act=pause]')?.focus({ preventScroll: true });
      return;
    case 'speed':
      run.speed = run.speed === 1 ? 2 : run.speed === 2 ? 4 : 1;
      persist();
      if (run.phase==='battle') ui.updateBattle(run);
      else render();
      return;
    case 'import':
      loadSave(document.querySelector('#saveText').value);
      return;
  }
  if (changed) {
    if (run.phase !== 'battle' || act === 'advance' || act === 'endless') persist();
    render();
  }
});

pauseMenu.addEventListener('cancel',event=>{
  event.preventDefault();
  pauseMenu.querySelector('[data-act=pause]')?.click();
});
document.addEventListener('keydown',event=>{
  if(event.repeat || event.defaultPrevented || event.isComposing) return;
  if (event.key==='Escape' && view==='run' && run?.phase==='prep' && !modal.open) {
    event.preventDefault();
    main.querySelector('#shop [data-jump=decisions], #partners [data-jump=decisions], [data-act=prep-menu]')?.click();
  } else if(event.key==='Escape' && view==='run' && run?.phase==='battle' && !modal.open && !pauseMenu.open) {
    event.preventDefault();
    main.querySelector('[data-act=pause]')?.click();
  } else if(event.key==='Enter' && modal.open && event.target.matches('#cloudEmail,#cloudPassword')){
    event.preventDefault();
    modal.querySelector('[data-act=cloud-login]')?.click();
  }
});
function draw() {
  ui.renderArena(run);
}
function loop(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (
    view === 'run' &&
    run?.phase === 'battle' &&
    !run.paused &&
    !modal.open &&
    !pendingConflict &&
    !guestOffer &&
    !scopeChanged
  ) {
    carry += dt * run.speed;
    while (carry >= 1 / 30 && run.phase === 'battle') {
      run.step(1 / 30);
      ui.observeBattleStep(run);
      carry -= 1 / 30;
    }
    if (run.phase !== 'battle') {
      persist();
      render();
      carry = 0;
    } else {
      draw();
      if (++frame % 6 === 0) ui.updateBattle(run);
    }
  }
  requestAnimationFrame(loop);
}

switchScope();
showMenu();
if (cloud.connected() && !store.blocked) cloudLoad();
requestAnimationFrame(loop);
