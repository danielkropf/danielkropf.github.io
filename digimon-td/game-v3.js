import * as ui from './ui-v3.js';
import * as cloud from './cloud-sync.js';
import { installControls } from './controls-v3.js';
import { reconcile, saveFingerprint, saveSummary, restoreKind, sameWrite } from './save-reconcile.js';
import { Run, createProfile, SPECIES, TARGETS, ITEMS, BIOMES, CARDS } from './engine-v3.js';
import { SaveStore, prepareSave, hasProgress } from './save-store.js';
installControls();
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
  frame = 0,
  images = new Map();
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
statusButton.onclick = () => {
  if (!cloudBusy) saveDialog();
};
main.before(statusButton);

function failureMessage(error) {
  if (error.name === 'QuotaExceededError')
    return 'Sem espaço neste navegador. Exporte as cópias e libere espaço antes de tentar outra vez.';
  if (error.name === 'SecurityError') return 'O navegador bloqueou o acesso ao armazenamento.';
  if (error.name === 'SyntaxError') return 'Arquivo ou código inválido.';
  return error.message;
}
function displayStatus() {
  return store?.uid && localError ? 'Aguardando gravação neste aparelho.' : cloudStatus;
}
function refreshSyncStatus() {
  const el = document.querySelector('#syncStatus');
  if (el) el.textContent = displayStatus();
  const msg = localError || (cloud.connected() && (!cloudReady || migrationPending) ? cloudStatus : '') || notice;
  statusButton.textContent = msg;
  statusButton.hidden = !msg;
}
function invalidateScope() {
  if (scopeChanged) return;
  scopeChanged = true;
  cloudReady = false;
  cloudEpoch++;
  pendingConflict = guestOffer = pendingImport = null;
  shownBackups = [];
  shownOriginals = [];
  localError = 'Sessão ou progresso alterado em outra aba. Exporte sua cópia e recarregue.';
  refreshSyncStatus();
  if (modal.open) staleDialog();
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
    notice = 'Falha ao ler cópias locais. Os arquivos foram preservados.';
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
        'Progresso antigo deste navegador, sem conta identificada. Confira a partida antes de associá-la.';
    if (store.uid) {
      const raw = localStorage.getItem('digitd-gdd-v1');
      if (raw) {
        try {
          if (JSON.parse(raw).owner === undefined)
            notice = 'Há uma cópia anterior separada. Saia da conta para consultá-la como visitante.';
        } catch {}
      }
    }
    if (data) {
      const ready = prepareSave(data);
      if (ready.migrated) {
        originalFingerprint = saveFingerprint(data);
        store.retainOriginal = true;
        notice ||= 'Progresso atualizado para esta versão. O original será preservado neste aparelho.';
      }
      run = ready.game;
      profile = run?.profile || ready.payload.profile;
    }
  } catch {
    store.blocked = true;
    localError = 'Salvamento ilegível ou incompatível. Original protegido. Abrir recuperação.';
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
      localError = 'Falha ao salvar neste navegador. ' + failureMessage(error);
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
      cloudStatus = 'Sincronização pendente. ' + failureMessage(error) + ' Use Sincronizar agora.';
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
  egg: 'Escolha do ovo', prep: 'Preparação', battle: 'Início da onda', victory: 'Vitória', defeat: 'Derrota',
};
function saveDescription(payload) {
  const s = saveSummary(payload);
  const choices = s.pending === 1 ? '1 melhoria pendente' : s.pending + ' melhorias pendentes';
  const wins = s.wins === 1 ? '1 vitória' : s.wins + ' vitórias';
  if (!s.phase) return 'Coleção · ' + s.species + ' espécies liberadas · ' + wins;
  return ['Onda ' + s.wave, phaseTitle[s.phase], choices, s.coins === 1 ? '1 moeda' : s.coins + ' moedas'].join(' · ');
}
function versionPanel(title, payload, other, action = '') {
  const { run: r, profile: p } = payload;
  const details = [saveDescription(payload)];
  if (r) {
    details.push([
      BIOMES[r.biome].name, r.endless && 'Endless', r.routeChoice && 'Mapa ativo',
      r.id !== other.run?.id && 'Semente ' + r.seed,
      r.inventory.map((id) => ITEMS[id].name).join(', '),
    ].filter(Boolean).join(' · '));
    for (const [i, a] of r.team.entries()) {
      const cards = r.offers.find((o) => o.uid === a.uid)?.cards;
      const upgrades = a.cardHistory.map((id) => CARDS.find((c) => c.id === id)?.name);
      details.push([
        (i + 1) + '. ' + SPECIES[a.species].name, Math.ceil(a.hp) + '/' + a.maxHp + ' HP',
        'Mira · ' + TARGETS[a.target], a.equipment && ITEMS[a.equipment].name,
        upgrades.length && 'Melhorias · ' + upgrades.join(', '),
        cards && 'Oferta · ' + cards.map((c) => c.name).join(', '),
      ].filter(Boolean).join(' · '));
    }
    if (r.eggOffers) details.push('Digiovos · ' + r.eggOffers.map((id) => SPECIES[id].name).join(', '));
  }
  if (saveFingerprint({ profile: p }) !== saveFingerprint({ profile: other.profile })) {
    const xp = Object.values(p.species).reduce((total, e) => total + e.xp, 0);
    details.push('Coleção · ' + p.unlocked.length + ' espécies liberadas · ' + xp + ' XP · Recorde na onda ' +
      p.records.wave + ' · Vitórias ' + p.records.wins);
  }
  return '<article class="panel"><h3>' + esc(title) + '</h3><p>' +
    details.map(esc).join('<br>') + '</p>' + action + '</article>';
}
function recoveryDialog() {
  openDialog(
    '<h2>Recuperar salvamento</h2><p>' +
      esc(localError) +
      '</p><p>Exporte o arquivo para análise. Reiniciar guarda o original neste navegador antes de liberar o espaço de jogo.</p>' +
      btn('Exportar original', 'recover-export') +
      btn('Guardar e reiniciar', 'recover-reset') +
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
      btn('Exportar arquivo', store.blocked ? 'recover-export' : 'export'),
  );
}
function originalsPanel() {
  const prefix = store.key + ':recovery:';
  const sourceNames = {
    legacy: 'da versão anterior', local: 'do aparelho antes da atualização',
    cloud: 'da nuvem antes da atualização', import: 'do arquivo antes da conversão',
  };
  shownOriginals = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) shownOriginals.push(key);
    }
  } catch {
    return '<p role="alert">Não foi possível consultar os originais preservados.</p>';
  }
  if (!shownOriginals.length) return '';
  return '<details><summary id="preservedSummary">Originais preservados (' + shownOriginals.length +
    ')</summary><p>Estas cópias permanecem neste navegador. Exporte para guardar em outro local.</p>' +
    shownOriginals.sort().map((key, i) => {
      const source = key.slice(prefix.length).split('-')[0];
      const name = Object.hasOwn(sourceNames, source) ? sourceNames[source] : 'anterior ao reinício';
      return btn('Exportar original ' + (i + 1) + ' · ' + name, 'recovery-file', 'data-index="' + i + '"');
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
    ? '<section class="panel"><h3>Conta e sincronização</h3><p id="syncStatus" role="status">' +
      esc(displayStatus()) +
      '</p>' +
      (cloud.connected()
        ? btn('Sincronizar agora', 'cloud-load') + btn('Sair da conta', 'cloud-logout')
        : '<p>Você está jogando como visitante. A conta tem um espaço separado.</p><input id="cloudEmail" type="email" aria-label="E-mail" placeholder="E-mail" autocomplete="email"><input id="cloudPassword" type="password" aria-label="Senha" placeholder="Senha" autocomplete="current-password">' +
          btn('Entrar', 'cloud-login') +
          btn('Criar conta', 'cloud-signup')) +
      '</section>'
    : '';
  openDialog(
    '<h2>Salvamento</h2><p>As decisões ficam neste aparelho. Aguarde “Sincronizado” antes de trocar de dispositivo.</p>' +
      (localError ? '<p role="alert">' : '<p role="status">') +
      esc(localError || notice) +
      '</p>' +
      (notice ? btn('Entendi', 'dismiss-notice') : '') +
      (localError ? btn('Tentar salvar novamente', 'retry-save') : '') +
      account +
      '<div class="row">' +
      btn('Exportar arquivo', 'export') +
      '<label>Importar arquivo<input id="importFile" type="file" accept="application/json,.json"></label></div>' +
      originalsPanel() +
      (shownBackups.length
        ? '<h3>Cópias de segurança</h3>' +
          shownBackups
            .map((b, i) => {
              const attr = 'data-index="' + i + '"';
              const ally = b.payload.run?.team?.[0];
              const target = ally && TARGETS[ally.target] ? ' · Mira · ' + TARGETS[ally.target] : '';
              const date = Number.isFinite(b.date) ? new Date(b.date).toLocaleString('pt-BR') : '';
              return '<article class="panel"><h4>' + (i + 1) + '. ' + esc(b.label) +
                '</h4><p>' + esc(date) + '<br>' + esc(saveDescription(b.payload) + target) + '</p>' +
                btn('Comparar e restaurar', 'backup-restore', attr + ' aria-label="Comparar e restaurar cópia ' +
                  (i + 1) + '"') +
                btn('Exportar', 'backup-export', attr + ' aria-label="Exportar cópia ' + (i + 1) + '"') +
                '</article>';
            })
            .join('')
        : '') +
      '<textarea id="saveText" aria-label="Código de salvamento">' +
      esc(value) +
      '</textarea>' +
      btn('Importar código', 'import'),
  );
}

function openDialog(html) {
  modalContent.innerHTML = html;
  if (!modal.open) modal.showModal();
  ui.focusDialog(modal);
}
function canPlay() {
  if (cloudBusy) return false;
  if (store.blocked || !activeScope() || pendingConflict || guestOffer || pendingImport) {
    saveDialog();
    return false;
  }
  return true;
}
function btn(label, action, args = '', extra = '') {
  return '<button data-act="' + action + '" ' + args + ' ' + extra + '>' + label + '</button>';
}

function teamHTML(prep = false) {
  return ui.team(run, prep);
}
function eggsHTML() {
  return ui.eggs(run);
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
  ui.mount(main, ui.home(run, profile), 'menu');
}
function startNew() {
  if (localError) {
    saveDialog();
    return;
  }
  if (run && run.phase !== 'defeat') {
    const progress = run.victory
      ? 'A vitória já foi registrada. Você perderá a continuação no endless.'
      : run.wave > (run.phase === 'battle' ? 1 : 0)
        ? 'Você manterá a XP e os marcos conquistados nas ondas concluídas.'
        : 'Você ainda não concluiu uma onda. Encerrar agora não dá recompensas.';
    openDialog(
      '<h2>Substituir aventura?</h2><p>' + progress +
        ' A equipe atual será descartada.</p><div class="confirm-actions">' +
        btn('Manter aventura', 'new-cancel', '', 'class="primary"') +
        btn('Encerrar e começar', 'new-confirm',
          'data-run="' + esc(run.id) + '" data-rev="' + run.rev + '"', 'class="danger-action"') +
        '</div>',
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
  returnToRun = view === 'run' && run ? { run, y: window.scrollY } : null;
  view = 'collection';
  ui.mount(main, ui.collection(run?.profile || profile, !!returnToRun), 'collection');
}
function top() {
  return ui.hud(run);
}
function render() {
  if (view !== 'run' || !run) return;
  const r = run;
  let html;
  switch (r.phase) {
    case 'egg':
      html = ui.intro(eggsHTML());
      break;
    case 'defeat':
    case 'victory':
      html = ui.results(r);
      break;
    case 'battle':
      html = top() + ui.battle(r, teamHTML());
      break;
    case 'prep':
      html = top() + ui.preparation(r, teamHTML(true), r.eggOffers ? eggsHTML() : '');
      break;
    default:
      return;
  }
  ui.mount(main, html, r.phase, r);
  if (r.phase === 'battle') {
    draw();
    ui.updateBattle(r);
  }
}
function info(uid) {
  const a = run.team.find((a) => a.uid === uid);
  if (a) openDialog(ui.details(run, a));
}
function conflictDialog() {
  const { local, remote } = pendingConflict;
  // Use one click per download. Browsers may suppress a second automatic file.
  const controls = btn('Exportar deste aparelho', 'cloud-export-local') +
    btn('Exportar da nuvem', 'cloud-export-remote') +
    btn('Sair da conta sem substituir', 'cloud-logout');
  openDialog(
    '<h2>Dois salvamentos diferentes</h2>' +
      (conflictError ? '<p role="alert">' + esc(conflictError) + '</p>' + controls : '') +
      '<p>Escolha a versão que deseja continuar. O jogo guardará as duas antes da troca.</p>' +
      versionPanel('Neste aparelho', local, remote,
        btn('Continuar com este aparelho', 'cloud-choose-local', '', 'class="primary"')) +
      versionPanel('Na nuvem', remote, local,
        btn('Continuar com a nuvem', 'cloud-choose-remote', '', 'class="primary"')) +
      (conflictError ? '' : controls),
  );
}
function offerGuest() {
  openDialog(
    '<h2>Conta sem aventura</h2>' +
      (conflictError ? '<p role="alert">' + esc(conflictError) + '</p>' : '') +
      '<p>Existe uma partida de visitante neste navegador. Copie apenas se ela for sua. A versão de visitante ficará separada.</p><p>' +
      esc(saveDescription(guestOffer.payload)) +
      '</p>' +
      btn('Copiar visitante para esta conta', 'guest-copy') +
      btn('Começar com conta vazia', 'guest-skip') +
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
      ? 'Versão atualizada neste aparelho. Original da nuvem preservado. Use Sincronizar agora ou jogue para enviar.'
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
  cloudBusy = true;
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
    cloudBusy = false;
  }
}
async function chooseCloud(localChoice) {
  if (!pendingConflict || cloudBusy || !activeScope()) return;
  cloudBusy = true;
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
    cloudBusy = false;
  }
}
async function cloudLoad(manual = false) {
  if (cloudBusy || !store.uid || store.blocked || !activeScope()) return;
  cloudBusy = true;
  cloudReady = false;
  pendingConflict = guestOffer = pendingImport = null;
  lastSubmitted = null;
  conflictError = '';
  const epoch = cloudEpoch;
  try {
    cloudStatus = 'Consultando nuvem…';
    openDialog('<h2>Sincronização</h2><p>Conferindo seu progresso local e na nuvem…</p>');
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
      cloudStatus = 'Escolha necessária entre dois salvamentos';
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
    cloudBusy = false;
    refreshSyncStatus();
  }
}
async function cloudAuth(signup) {
  if (cloudBusy || !activeScope()) return;
  try {
    const email = document.querySelector('#cloudEmail').value.trim(),
      password = document.querySelector('#cloudPassword').value;
    if (!email || password.length < 6) throw Error('Informe e-mail e senha com pelo menos 6 caracteres.');
    if (localError) throw Error('Exporte ou recupere o progresso local antes de trocar de conta.');
    cloudBusy = true;
    const result = await cloud.authenticate(email, password, signup, activeScope);
    if (scopeChanged) return;
    if (result.confirmation) {
      cloudStatus = 'Confirme seu e-mail pelo link recebido, volte e entre.';
      saveDialog();
      return;
    }
    switchScope();
    showMenu();
    cloudBusy = false;
    if (store.blocked) recoveryDialog();
    else await cloudLoad();
  } catch (error) {
    cloudStatus = failureMessage(error);
    saveDialog();
  } finally {
    cloudBusy = false;
  }
}
async function signOut() {
  if (cloudBusy || !activeScope()) return;
  if (localError && !store.blocked) {
    try {
      writeLocal(snapshot());
    } catch {
      if (!confirm('A cópia ainda não foi salva. Se já a exportou, deseja sair mesmo assim?')) return;
    }
  }
  if (!activeScope()) return;
  cloudBusy = true;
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
    cloudBusy = false;
  }
}
function importFailed(error) {
  pendingImport = null;
  if (!activeScope()) return staleDialog();
  openDialog('<h2>Não foi possível importar</h2><p role="alert">' + esc(failureMessage(error)) +
    '</p><p>O progresso atual foi mantido.</p>' + btn('Voltar ao salvamento', 'cancel-import') +
    btn('Exportar arquivo atual', 'export'));
}
function checkBackup(backup) {
  if (backup && !store.backups().some((item) => sameWrite(item, backup)))
    throw Error('A lista de cópias foi atualizada. Volte ao salvamento e escolha novamente.');
}
function commitImport(restore) {
  requireScope();
  if (!restore || restore.store !== store || saveFingerprint(snapshot()) !== saveFingerprint(restore.current))
    throw Error('A partida mudou. Abra o arquivo novamente para comparar.');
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
      notice = 'Essa versão já está neste aparelho.';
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
      'earlier-wave': 'O arquivo está em uma onda anterior. Restaurá-lo voltará a esse ponto.',
      'fewer-actions': 'O arquivo registra menos ações nesta aventura e pode ser anterior à partida atual.',
      fork: 'O arquivo está em uma onda mais avançada, mas tem menos ações. São caminhos diferentes.',
      alternative: 'Este arquivo contém outras decisões para a mesma aventura.',
      different: 'O arquivo contém outra aventura ou coleção.',
    }[kind];
    openDialog(
      '<h2>Restaurar esta versão?</h2><p role="alert">' + esc(warning) +
        '</p><p>A restauração troca a aventura e a coleção. As duas versões ficarão nas cópias de segurança.' +
        (store.uid ? ' A nova versão também será usada na próxima sincronização.' : '') + '</p>' +
        versionPanel('Neste aparelho', current, ready.payload) +
        versionPanel('Do arquivo ou código', ready.payload, current) +
        '<label><input type="checkbox" id="confirmRestore"> Quero substituir o progresso atual por esta versão.</label>' +
        btn('Manter progresso atual', 'cancel-import') +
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
        notice = 'Este original não está mais disponível no navegador.';
        saveDialog();
      }
      break;
    }
    case 'recover-reset':
      if (confirm('Guardar o arquivo original e reiniciar este espaço?')) {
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
  if (!modal.open) pendingImport = null;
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
  // A stale tab is read-only. Only its in-memory export remains available.
  if (!activeScope()) {
    if (b.dataset.act === 'export' || b.dataset.act === 'recover-export') handleStorageAction(b);
    else staleDialog();
    return;
  }
  if (cloudBusy) return;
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
  let changed = false;
  switch (act) {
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
    case 'menu':
      leaveRun();
      showMenu();
      return;
    case 'collection':
      collection();
      return;
    case 'back-to-run':
      if (view === 'collection' && returnToRun?.run === run && run) {
        const { y } = returnToRun;
        returnToRun = null;
        view = 'run';
        render();
        window.scrollTo({ top: y, behavior: 'instant' });
        document.querySelector('#collection').focus({ preventScroll: true });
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
      info(+id);
      return;
    case 'egg':
      changed = run.selectEgg(+index);
      break;
    case 'order':
      changed = run.order(+id, +dir);
      break;
    case 'cycle':
      changed = run.cycle(+id);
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
      return;
    case 'speed':
      run.speed = run.speed === 1 ? 2 : run.speed === 2 ? 4 : 1;
      persist();
      render();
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
document.querySelector('#home').onclick = () => {
  if (modal.open || !canPlay()) return;
  leaveRun();
  showMenu();
};
document.querySelector('#collection').onclick = () => {
  if (modal.open || !canPlay()) return;
  collection();
};
document.querySelector('#save').onclick = () => {
  if (!cloudBusy) saveDialog();
};
document.querySelector('#closeModal').onclick = () => {
  if (!cloudBusy) modal.close();
};
function drawImage(ctx, id, x, y, size) {
  let im = images.get(id);
  if (!im) {
    im = new Image();
    im.src = 'assets/sprites/' + id + '.png';
    images.set(id, im);
    im.onload = () => {
      if (view === 'run' && run?.phase === 'battle' && run.paused) draw();
    };
  }
  if (im.complete && im.naturalWidth) ctx.drawImage(im, x - size / 2, y - size / 2, size, size);
  else {
    ctx.fillStyle = '#89d9bd';
    ctx.fillRect(x - 10, y - 10, 20, 20);
  }
}
function draw() {
  ui.renderArena(run, drawImage, canPlay);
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
