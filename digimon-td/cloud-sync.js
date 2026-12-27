// Separate game project only. Browser client with publishable key only.
import { sameWrite } from './save-reconcile.js';
export const config = {
  url: 'https://aipqdgxaugqxwsprrviy.supabase.co',
  key: 'sb_publishable_fOmIcSC-RsIbQsMqe2DhCw_56kjxin_',
};
export const enabled = () => Boolean(config.url && config.key);
const SESSION = 'digitd-cloud-session-v1';
let session;
try {
  session = JSON.parse(localStorage.getItem(SESSION) || 'null');
} catch {}
let revision = null,
  userId = session?.user?.id || null,
  chain = Promise.resolve(),
  conflict = false,
  sessionEpoch = 0;
// A fresh sign-in always gets a new local identifier, even for the same user.
// Token refresh preserves this identifier so that it does not invalidate a live tab.
export function currentSession(uid = userId, raw = undefined) {
  try {
    const saved = JSON.parse((raw === undefined ? localStorage.getItem(SESSION) : raw) || 'null');
    return uid === userId && uid === (saved?.user?.id || null) &&
      saved?.localSession === session?.localSession;
  } catch {
    return false;
  }
}
function assertCurrent(epoch = sessionEpoch) {
  if (epoch !== sessionEpoch || !currentSession()) throw Error('Sessão alterada. Recarregue o jogo.');
}
function remember(s, localSession) {
  if (!s?.user?.id || !s.access_token) throw Error('Resposta de conta inválida.');
  assertCurrent();
  const next = { ...s, localSession, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + s.expires_in };
  const raw = JSON.stringify(next);
  localStorage.setItem(SESSION, raw);
  if (localStorage.getItem(SESSION) !== raw) throw Error('Não foi possível confirmar a sessão neste navegador.');
  session = next;
  userId = s.user.id;
}
async function call(path, { method = 'GET', body, token, prefer } = {}) {
  if (!enabled()) throw Error('Banco do DigiTD ainda não configurado.');
  const headers = { apikey: config.key, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (prefer) headers.Prefer = prefer;
  const response = await fetch(config.url + path, {
    signal: AbortSignal.timeout(15000),
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!response.ok)
    throw Error(data?.msg || data?.message || 'Falha de sincronização (' + response.status + ')');
  return data;
}
async function access() {
  const epoch = sessionEpoch;
  assertCurrent(epoch);
  if (!session || !userId) throw Error('Entre na conta para sincronizar.');
  // Another tab may have renewed this same session.
  session = JSON.parse(localStorage.getItem(SESSION));
  if (!session.expires_at || session.expires_at < Date.now() / 1000 + 60) {
    const s = await call('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token },
    });
    assertCurrent(epoch);
    if (s.user?.id !== userId) throw Error('Sessão diferente da conta ativa.');
    remember(s, session.localSession);
  }
  return session.access_token;
}
export const accountId = () => session?.user?.id || null;
export function connected() {
  return Boolean(session && enabled());
}
export async function authenticate(email, password, signup = false, stillCurrent = () => true) {
  await chain.catch(() => {});
  assertCurrent();
  if (!stillCurrent()) throw Error('Partida alterada em outra aba.');
  const epoch = ++sessionEpoch;
  const s = await call(signup ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', {
    method: 'POST', body: { email, password },
  });
  assertCurrent(epoch);
  if (signup && !s.access_token) return { confirmation: true };
  if (!stillCurrent()) throw Error('Partida alterada em outra aba.');
  remember(s, crypto.randomUUID());
  revision = null;
  conflict = false;
  return { confirmation: false };
}
export async function pull() {
  const epoch = sessionEpoch;
  await chain.catch(() => {});
  assertCurrent(epoch);
  const token = await access();
  assertCurrent(epoch);
  const rows = await call(
    '/rest/v1/digitd_save?select=revision,payload&user_id=eq.' +
      encodeURIComponent(userId || session.user.id),
    { token },
  );
  assertCurrent(epoch);
  if (
    !Array.isArray(rows) ||
    rows.length > 1 ||
    (rows.length && (!Number.isSafeInteger(rows[0]?.revision) || rows[0].revision < 1 || !rows[0].payload))
  )
    throw Error('Resposta de sincronização incompleta.');
  revision = rows[0]?.revision ?? 0;
  conflict = false;
  return rows[0]?.payload ?? null;
}
export function push(payload, stillCurrent = () => true) {
  const snapshot = JSON.parse(JSON.stringify(payload)),
    epoch = sessionEpoch;
  const pending = chain
    .catch(() => {})
    .then(async () => {
      if (epoch !== sessionEpoch || !session || !stillCurrent()) throw Error('Conta ou partida alterada.');
      if (conflict || revision === null) throw Error('Carregue a versão da nuvem antes de gravar.');
      const token = await access(),
        uid = session.user.id,
        expected = revision;
      assertCurrent(epoch);
      if (!stillCurrent()) throw Error('A sessão desta aba foi alterada.');
      let row;
      try {
        if (expected === 0)
          row = await call('/rest/v1/digitd_save', {
            method: 'POST',
            body: { user_id: uid, revision: 1, payload: snapshot },
            token,
            prefer: 'return=representation',
          });
        else
          row = await call(
            '/rest/v1/digitd_save?user_id=eq.' + encodeURIComponent(uid) + '&revision=eq.' + expected,
            {
              method: 'PATCH',
              body: { revision: expected + 1, payload: snapshot },
              token,
              prefer: 'return=representation',
            },
          );
      } catch (e) {
        conflict = true;
        throw e;
      }
      assertCurrent(epoch);
      if (!row?.length) {
        conflict = true;
        throw Error('Outro dispositivo atualizou este perfil. Carregue a cópia da nuvem antes de continuar.');
      }
      if (!Array.isArray(row) || row.length !== 1 || row[0]?.revision !== expected + 1 ||
        row[0].user_id !== uid || !sameWrite(snapshot, row[0].payload)) {
        conflict = true;
        throw Error('Não foi possível confirmar esta revisão.');
      }
      revision = row[0].revision;
      return revision;
    });
  chain = pending;
  return pending;
}
export async function logout() {
  await chain.catch(() => {});
  assertCurrent();
  const epoch = ++sessionEpoch;
  if (session && enabled())
    try {
      await call('/auth/v1/logout?scope=local', { method: 'POST', token: await access() });
    } catch {}
  assertCurrent(epoch);
  localStorage.removeItem(SESSION);
  if (localStorage.getItem(SESSION) !== null) throw Error('A sessão mudou em outra aba.');
  session = null;
  userId = null;
  revision = null;
  conflict = false;
}
