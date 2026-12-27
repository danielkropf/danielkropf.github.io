import * as ui from './ui-v3.js';
import * as cloud from './cloud-sync.js';
import { reconcile, saveFingerprint, saveSummary } from './save-reconcile.js';
import { Run, createProfile } from './engine-v3.js';
const main = document.querySelector('#main'),
  modal = document.querySelector('#modal'),
  modalContent = document.querySelector('#modalContent');
import { SaveStore, validateSave, hasProgress } from './save-store.js';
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

function refreshSyncStatus() {
  const el = document.querySelector('#syncStatus');
  if (el) el.textContent = cloudStatus;
  const msg = localError || (cloud.connected() && !cloudReady ? cloudStatus : '') || notice;
  statusButton.textContent = msg;
  statusButton.hidden = !msg;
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
function backup(payload, label) {
  store.backup(payload, label);
}
function baselineKey() {
  return 'digitd-cloud-baseline-v1:' + store.uid;
}
function baseline() {
  try {
    return localStorage.getItem(baselineKey());
  } catch {
    return null;
  }
}
function setBaseline(payload) {
  try {
    localStorage.setItem(baselineKey(), saveFingerprint(payload));
  } catch {
    notice =
      'Não foi possível registrar a última sincronização. Confira as cópias antes de trocar de aparelho.';
  }
}
function snapshot() {
  const state = run?.snapshot() || null;
  return { profile: state?.profile || profile, run: state, updatedAt: Date.now() };
}
function switchScope() {
  cloudEpoch++;
  cloudReady = false;
  pendingConflict = guestOffer = null;
  lastSubmitted = null;
  pendingWrites = 0;
  store = new SaveStore(cloud.accountId());
  profile = createProfile();
  run = null;
  carry = 0;
  view = 'menu';
  notice = localError = '';
  scopeChanged = false;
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
      run = data.run ? restoreRun(data.run) : null;
      profile = run?.profile || data.profile;
    }
  } catch {
    store.blocked = true;
    localError = 'Salvamento ilegível ou incompatível. Original protegido. Abrir recuperação.';
  }
  refreshSyncStatus();
}
function syncPayload(payload, force = false) {
  if (!cloudReady || scopeChanged || store.blocked || store.uid !== cloud.accountId())
    return Promise.resolve(false);
  const fp = saveFingerprint(payload);
  if (!force && fp === lastSubmitted) return Promise.resolve(true);
  lastSubmitted = fp;
  const epoch = cloudEpoch;
  pendingWrites++;
  cloudStatus = 'Salvando na nuvem…';
  refreshSyncStatus();
  return cloud
    .push(payload)
    .then(() => {
      if (epoch !== cloudEpoch) return false;
      setBaseline(payload);
      if (cloudReady) cloudStatus = pendingWrites > 1 ? 'Salvando na nuvem…' : 'Sincronizado';
      return true;
    })
    .catch((e) => {
      if (epoch === cloudEpoch && cloudReady) {
        cloudStatus = 'Sincronização pendente. ' + e.message + ' Use Sincronizar agora.';
        cloudReady = false;
        lastSubmitted = null;
      }
      return false;
    })
    .finally(() => {
      if (epoch === cloudEpoch) {
        pendingWrites--;
        refreshSyncStatus();
      }
    });
}
function persist() {
  if (store.blocked || scopeChanged) return snapshot();
  if (run) run.rev++;
  const payload = snapshot();
  profile = payload.profile;
  try {
    store.write(payload);
    localError = '';
  } catch (e) {
    localError = 'Falha ao salvar neste navegador. ' + e.message + ' Exporte antes de sair.';
    refreshSyncStatus();
    return payload;
  }
  refreshSyncStatus();
  syncPayload(payload);
  return payload;
}
function restoreRun(raw) {
  const restored = Run.restore(raw);
  if (restored.phase === 'prep') restored.refreshOffers();
  return restored;
}
function applySave(payload) {
  validateSave(payload);
  const candidate = payload.run ? restoreRun(payload.run) : null;
  store.write(payload);
  run = candidate;
  profile = candidate?.profile || payload.profile;
  carry = 0;
  view = 'menu';
  localError = '';
}
function saveDescription(payload) {
  const s = saveSummary(payload);
  return 'Onda ' + s.wave + ' · ' + s.species + ' espécies liberadas · ' + s.records + ' aventuras';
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
function saveDialog() {
  if (store.blocked) {
    recoveryDialog();
    return;
  }
  if (scopeChanged) {
    openDialog(
      '<h2>Sessão alterada em outra aba</h2><p>Exporte esta cópia antes de recarregar.</p>' +
        btn('Exportar arquivo', 'export'),
    );
    return;
  }
  if (pendingConflict) {
    conflictDialog(pendingConflict.local, pendingConflict.remote);
    return;
  }
  if (guestOffer) {
    offerGuest();
    return;
  }
  const value = JSON.stringify(snapshot()),
    backups = readBackups();
  const account = cloud.enabled()
    ? '<section class="panel"><h3>Conta e sincronização</h3><p id="syncStatus">' +
      esc(cloudStatus) +
      '</p>' +
      (cloud.connected()
        ? btn('Sincronizar agora', 'cloud-load') + btn('Sair da conta', 'cloud-logout')
        : '<p>Você está jogando como visitante. A conta tem um espaço separado.</p><input id="cloudEmail" type="email" aria-label="E-mail" placeholder="E-mail" autocomplete="email"><input id="cloudPassword" type="password" aria-label="Senha" placeholder="Senha" autocomplete="current-password">' +
          btn('Entrar', 'cloud-login') +
          btn('Criar conta', 'cloud-signup')) +
      '</section>'
    : '';
  const recovered = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(store.key + ':recovery:')) recovered.push(k);
    }
  } catch {}
  openDialog(
    '<h2>Salvamento</h2><p>As decisões ficam neste aparelho. Aguarde “Sincronizado” antes de trocar de dispositivo.</p><p role="status">' +
      esc(localError || notice) +
      '</p>' +
      (notice ? btn('Entendi', 'dismiss-notice') : '') +
      (localError ? btn('Tentar salvar novamente', 'retry-save') : '') +
      account +
      '<div class="row">' +
      btn('Exportar arquivo', 'export') +
      '<label>Importar arquivo<input id="importFile" type="file" accept="application/json,.json"></label></div>' +
      (backups.length
        ? '<h3>Cópias de segurança</h3>' +
          backups
            .map((b, i) =>
              btn(
                esc(b.label) + ' · ' + esc(saveDescription(b.payload)),
                'backup-export',
                'data-index="' + i + '"',
              ),
            )
            .join('')
        : '') +
      recovered
        .map((k, i) =>
          btn('Exportar original preservado ' + (i + 1), 'recovery-file', 'data-key="' + esc(k) + '"'),
        )
        .join('') +
      '<textarea id="saveText" aria-label="Código de salvamento">' +
      esc(value) +
      '</textarea>' +
      btn('Importar código', 'import'),
  );
}

function openDialog(html) {
  modalContent.innerHTML = html;
  if (!modal.open) modal.showModal();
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
function leaveRun() {
  const saved = snapshot();
  if (run?.phase === 'battle') run = Run.restore(saved.run);
  profile = run?.profile || saved.profile;
  carry = 0;
}
function showMenu() {
  view = 'menu';
  ui.mount(main, ui.home(run, profile), 'menu');
}
function startNew() {
  if (localError) {
    saveDialog();
    return;
  }
  if (run && !['defeat', 'victory'].includes(run.phase)) {
    openDialog(
      '<h2>Substituir aventura?</h2><p>Só as ondas concluídas contam para o progresso ao encerrar. Sair antes de vencer a primeira onda não rende recompensas.</p>' +
        btn('Encerrar e começar', 'new-confirm', '', 'class="primary"'),
    );
    return;
  }
  run = new Run(profile);
  view = 'run';
  persist();
  render();
}
function collection() {
  view = 'collection';
  ui.mount(main, ui.collection(profile), 'collection');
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
function conflictDialog(local, remote) {
  pendingConflict = { local, remote };
  openDialog(
    '<h2>Dois salvamentos diferentes</h2><p>Você tem progresso diferente neste aparelho e na nuvem. Escolha qual continuar. A outra versão ficará numa cópia de segurança exportável neste aparelho.</p><article class="panel"><h3>Neste aparelho</h3><p>' +
      esc(saveDescription(local)) +
      '</p>' +
      btn('Continuar com este aparelho', 'cloud-choose-local', '', 'class="primary"') +
      '</article><article class="panel"><h3>Na nuvem</h3><p>' +
      esc(saveDescription(remote)) +
      '</p>' +
      btn('Continuar com a nuvem', 'cloud-choose-remote', '', 'class="primary"') +
      '</article>' +
      btn('Exportar as duas cópias', 'cloud-export-both'),
  );
}
function offerGuest() {
  openDialog(
    '<h2>Conta sem aventura</h2><p>Existe uma partida de visitante neste navegador. Copie apenas se ela for sua. A versão de visitante ficará separada.</p><p>' +
      esc(saveDescription(guestOffer)) +
      '</p>' +
      btn('Copiar visitante para esta conta', 'guest-copy') +
      btn('Começar com conta vazia', 'guest-skip'),
  );
}
async function finishSync(payload, upload) {
  if (scopeChanged) throw Error('Conta alterada em outra aba.');
  cloudReady = true;
  if (upload) {
    lastSubmitted = null;
    if (!(await syncPayload(payload, true))) throw Error(cloudStatus);
  } else {
    setBaseline(payload);
    lastSubmitted = saveFingerprint(payload);
    cloudStatus = 'Sincronizado';
  }
  if (modal.open) modal.close();
  refreshSyncStatus();
  showMenu();
}
function syncFailed(error) {
  cloudReady = false;
  lastSubmitted = null;
  cloudStatus = 'Sincronização pendente. ' + error.message;
  refreshSyncStatus();
  saveDialog();
}
async function chooseGuest(copy) {
  if (!guestOffer || cloudBusy) return;
  cloudBusy = true;
  try {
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
  if (!pendingConflict || cloudBusy) return;
  cloudBusy = true;
  const { remote } = pendingConflict;
  try {
    const current = snapshot();
    backup(current, 'Progresso deste aparelho antes da conciliação');
    backup(remote, 'Progresso da nuvem antes da conciliação');
    pendingConflict = null;
    if (!localChoice) applySave(remote);
    await finishSync(localChoice ? current : remote, localChoice);
  } catch (error) {
    syncFailed(error);
  } finally {
    cloudBusy = false;
  }
}
async function cloudLoad() {
  if (cloudBusy || !store.uid || store.blocked || scopeChanged) return;
  cloudBusy = true;
  cloudReady = false;
  pendingConflict = guestOffer = null;
  lastSubmitted = null;
  const epoch = ++cloudEpoch;
  pendingWrites = 0;
  try {
    cloudStatus = 'Consultando nuvem…';
    openDialog('<h2>Sincronização</h2><p>Conferindo seu progresso local e na nuvem…</p>');
    const remote = await cloud.pull();
    if (epoch !== cloudEpoch || scopeChanged) return;
    if (remote) validateSave(remote);
    const local = snapshot(),
      meaningful = hasProgress(local) ? local : null;
    const decision = reconcile(meaningful, remote, baseline());
    if (decision === 'choose') {
      cloudStatus = 'Escolha necessária entre dois salvamentos';
      conflictDialog(local, remote);
      return;
    }
    if (decision === 'new') {
      let guest;
      try {
        guest = new SaveStore(null).read();
      } catch {
        notice = 'Arquivo de visitante protegido. Saia da conta para recuperá-lo.';
      }
      if (hasProgress(guest)) {
        guestOffer = guest;
        cloudStatus = 'Escolha como começar nesta conta.';
        offerGuest();
        return;
      }
    }
    if (decision === 'download') {
      backup(local, 'Progresso local anterior');
      applySave(remote);
    }
    if (decision === 'upload' && localError) {
      store.write(local);
      localError = '';
    }
    await finishSync(decision === 'download' ? remote : local, ['new', 'upload'].includes(decision));
  } catch (error) {
    if (epoch === cloudEpoch) syncFailed(error);
  } finally {
    cloudBusy = false;
    refreshSyncStatus();
  }
}
async function cloudAuth(signup) {
  if (cloudBusy) return;
  try {
    const email = document.querySelector('#cloudEmail').value.trim(),
      password = document.querySelector('#cloudPassword').value;
    if (!email || password.length < 6) throw Error('Informe e-mail e senha com pelo menos 6 caracteres.');
    if (localError) throw Error('Exporte ou recupere o progresso local antes de trocar de conta.');
    cloudBusy = true;
    const result = await cloud.authenticate(email, password, signup);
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
    cloudStatus = error.message;
    saveDialog();
  } finally {
    cloudBusy = false;
  }
}
async function signOut() {
  if (cloudBusy) return;
  if (localError && !store.blocked && !confirm('Houve falha ao salvar. Sair mesmo assim?')) return;
  cloudBusy = true;
  cloudReady = false;
  cloudEpoch++;
  try {
    await cloud.logout();
    switchScope();
    showMenu();
    saveDialog();
  } catch (error) {
    localError = error.message;
    refreshSyncStatus();
  } finally {
    cloudBusy = false;
  }
}
function loadSave(text) {
  try {
    const d = validateSave(JSON.parse(text));
    if (run && d.run && d.run.id === run.id && (d.run.wave < run.wave || d.run.rev < run.rev))
      throw Error('Este arquivo é mais antigo que a aventura local.');
    if (
      hasProgress(snapshot()) &&
      saveFingerprint(snapshot()) !== saveFingerprint(d) &&
      !confirm('Importar e substituir o progresso atual? Uma cópia ficará neste navegador.')
    )
      return;
    backup(snapshot(), 'Progresso anterior à importação');
    applySave(d);
    persist();
    modal.close();
    showMenu();
  } catch (error) {
    openDialog('<h2>Não foi possível importar</h2><p>' + esc(error.message) + '</p>');
  }
}
function handleStorageAction(b) {
  switch (b.dataset.act) {
    case 'dismiss-notice':
      notice = '';
      refreshSyncStatus();
      saveDialog();
      break;
    case 'retry-save':
      persist();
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
    case 'recovery-file':
      if (b.dataset.key.startsWith(store.key + ':recovery:'))
        downloadRaw(localStorage.getItem(b.dataset.key), 'DigiTD-original.json');
      break;
    case 'recover-reset':
      if (confirm('Guardar o arquivo original e reiniciar este espaço?')) {
        try {
          store.quarantine();
          switchScope();
          modal.close();
          showMenu();
          if (store.uid) cloudLoad();
        } catch (error) {
          localError = error.message;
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
  if (event.key === 'digitd-cloud-session-v1') {
    let uid = null;
    try {
      uid = JSON.parse(event.newValue)?.user?.id ?? null;
    } catch {}
    if (uid === store.uid) return;
  } else if (event.key !== null && event.key !== store.key) return;
  scopeChanged = true;
  cloudReady = false;
  cloudEpoch++;
  localError = 'Sessão ou progresso alterado em outra aba. Exporte sua cópia e recarregue.';
  refreshSyncStatus();
});
window.addEventListener('online', () => {
  if (store.uid && !cloudReady && !modal.open && view === 'menu' && !pendingConflict && !guestOffer)
    cloudLoad();
});
modal.addEventListener('cancel', (e) => {
  if (cloudBusy) e.preventDefault();
});

document.addEventListener('change', (e) => {
  if (cloudBusy || store.blocked || scopeChanged) return;
  if (e.target.matches('[data-equip]') && e.target.value !== '') {
    run.equip(+e.target.dataset.equip, +e.target.value);
    persist();
    render();
  }
  if (e.target.id === 'importFile') {
    const f = e.target.files[0];
    if (f) {
      const active = store;
      f.text().then((t) => {
        if (active === store && !cloudBusy && !scopeChanged) loadSave(t);
      });
    }
  }
});
document.addEventListener('click', (e) => {
  let b = e.target.closest('[data-act]');
  if (!b || !b.isConnected || cloudBusy) return;
  if (e.detail > 1 && ['buy', 'card', 'reroll', 'egg'].includes(b.dataset.act)) return;
  if (handleStorageAction(b)) return;
  if (scopeChanged) {
    saveDialog();
    return;
  }
  if (store.blocked) {
    recoveryDialog();
    return;
  }
  if ((pendingConflict || guestOffer) && !b.dataset.act.startsWith('cloud-')) {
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
      cloudLoad();
      return;
    case 'cloud-choose-local':
      chooseCloud(true);
      return;
    case 'cloud-choose-remote':
      chooseCloud(false);
      return;
    case 'cloud-export-both':
      if (pendingConflict) {
        downloadSave(snapshot(), 'DigiTD-local.json');
        downloadSave(pendingConflict.remote, 'DigiTD-nuvem.json');
      }
      return;
    case 'backup-export': {
      const b = readBackups()[+index];
      if (b) downloadSave(b.payload, 'DigiTD-backup.json');
      return;
    }
    case 'new':
      startNew();
      return;
    case 'new-confirm':
      if (run && !['victory', 'defeat'].includes(run.phase)) run.abandon();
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
      leaveRun();
      collection();
      return;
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
  leaveRun();
  showMenu();
};
document.querySelector('#collection').onclick = () => {
  leaveRun();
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
  ui.renderArena(run, drawImage);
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
