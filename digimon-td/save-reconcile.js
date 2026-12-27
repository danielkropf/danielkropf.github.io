// Fingerprints compare content. Two clients can have different clocks and mutation counters.
function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])]));
  return value;
}
export function saveFingerprint(payload) {
  if (!payload) return null;
  const run = payload.run ? { ...payload.run } : null;
  if (run) delete run.rev;
  return JSON.stringify(ordered({ profile: payload.profile, run }));
}

// A server echo must confirm the actual write, including the counter and timestamp.
// JSON object key order can change during storage.
export function sameWrite(sent, received) {
  return !!sent && !!received && JSON.stringify(ordered(sent)) === JSON.stringify(ordered(received));
}

// Compare normalized states. An earlier baseline may still name one of the original
// (pre-migration) states. A conversion by itself is not an offline player decision.
export function reconcile(local, remote, baseline = null, originals = {}) {
  if (!local && !remote) return 'new';
  if (!remote) return 'upload';
  if (!local) return 'download';
  const l = saveFingerprint(local), r = saveFingerprint(remote);
  if (l === r) return 'same';
  if (baseline !== null && (l === baseline || originals.local === baseline)) return 'download';
  if (baseline !== null && (r === baseline || originals.remote === baseline)) return 'upload';
  return 'choose';
}

export function restoreKind(current, incoming) {
  if (saveFingerprint(current) === saveFingerprint(incoming)) return 'same';
  const a = current?.run, b = incoming?.run;
  if (!a || !b || a.id !== b.id) return 'different';
  if (b.wave < a.wave) return 'earlier-wave';
  if (b.wave > a.wave && b.rev < a.rev) return 'fork';
  if (b.rev < a.rev) return 'fewer-actions';
  return 'alternative';
}

export function saveSummary(payload) {
  const r = payload?.run;
  return {
    wave: r?.wave ?? 0,
    phase: r?.phase ?? '',
    records: payload?.profile?.records?.runs ?? 0,
    species: payload?.profile?.unlocked?.length ?? 0,
    pending: Array.isArray(r?.team) ? r.team.reduce((n, a) => n + (Number(a?.pending) || 0), 0) : 0,
    coins: r?.coins ?? 0,
    wins: payload?.profile?.records?.wins ?? 0,
  };
}
