// Separate game project only. Browser client with publishable key only.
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
function remember(s) {
  if (!s?.user?.id || !s.access_token) throw Error('Resposta de conta inválida.');
  localStorage.setItem(SESSION, JSON.stringify(s));
  session = s;
  userId = s.user.id;
}
function assertOwner(uid) {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(SESSION) || 'null');
  } catch {}
  if (!uid || saved?.user?.id !== uid) throw Error('Sessão alterada. Recarregue o jogo.');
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
  assertOwner(userId);
  if (!session) throw Error('Entre na conta para sincronizar.');
  if (!session.expires_at || session.expires_at < Date.now() / 1000 + 60) {
    const s = await call('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token },
    });
    assertOwner(userId);
    if (s.user?.id !== userId) throw Error('Sessão diferente da conta ativa.');
    remember({ ...s, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + s.expires_in });
  }
  return session.access_token;
}
export const accountId = () => session?.user?.id || null;
export function connected() {
  return Boolean(session && enabled());
}
export async function authenticate(email, password, signup = false) {
  await chain.catch(() => {});
  sessionEpoch++;
  if (signup) {
    let s = await call('/auth/v1/signup', { method: 'POST', body: { email, password } });
    if (!s.access_token) return { confirmation: true };
    remember({ ...s, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + s.expires_in });
  } else {
    let s = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    remember({ ...s, expires_at: s.expires_at || Math.floor(Date.now() / 1000) + s.expires_in });
  }
  revision = null;
  conflict = false;
  return { confirmation: false };
}
export async function pull() {
  await chain.catch(() => {});
  let token = await access();
  const rows = await call(
    '/rest/v1/digitd_save?select=revision,payload&user_id=eq.' +
      encodeURIComponent(userId || session.user.id),
    { token },
  );
  if (
    !Array.isArray(rows) ||
    rows.length > 1 ||
    (rows.length && (!Number.isSafeInteger(rows[0].revision) || !rows[0].payload))
  )
    throw Error('Resposta de sincronização incompleta.');
  revision = rows[0]?.revision ?? 0;
  conflict = false;
  return rows[0]?.payload ?? null;
}
export function push(payload) {
  const snapshot = JSON.parse(JSON.stringify(payload)),
    epoch = sessionEpoch;
  const pending = chain
    .catch(() => {})
    .then(async () => {
      if (epoch !== sessionEpoch || !session) throw Error('Conta alterada.');
      if (conflict || revision === null) throw Error('Carregue a versão da nuvem antes de gravar.');
      const token = await access(),
        uid = session.user.id,
        expected = revision;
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
      if (!row?.length) {
        conflict = true;
        throw Error('Outro dispositivo atualizou este perfil. Carregue a cópia da nuvem antes de continuar.');
      }
      if (row[0].revision !== expected + 1) {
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
  sessionEpoch++;
  if (session && enabled())
    try {
      await call('/auth/v1/logout?scope=local', { method: 'POST', token: await access() });
    } catch {}
  assertOwner(userId);
  localStorage.removeItem(SESSION);
  session = null;
  userId = null;
  revision = null;
  conflict = false;
}
