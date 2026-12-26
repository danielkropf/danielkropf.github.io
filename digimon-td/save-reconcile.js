// Provider-independent save reconciliation. No timestamp or mutation-counter
// ordering is trusted: independent devices can have different clocks and runs.
function ordered(value) {
 if(Array.isArray(value)) return value.map(ordered);
 if(value && typeof value==='object') return Object.fromEntries(Object.keys(value).sort().map(k=>[k,ordered(value[k])]));
 return value;
}
export function saveFingerprint(payload) {
 if(!payload) return null;
 const data=JSON.parse(JSON.stringify({profile:payload.profile,run:payload.run??null}));
 if(data.run) delete data.run.rev;
 return JSON.stringify(ordered(data));
}
// baseline is the last confirmed shared save, scoped to the authenticated UID.
export function reconcile(local,remote,baseline=null) {
 const l=saveFingerprint(local),r=saveFingerprint(remote);
 if(!local&&!remote) return 'new';
 if(!remote) return 'upload';
 if(!local) return 'download';
 if(l===r) return 'same';
 if(baseline!==null && l===baseline) return 'download';
 if(baseline!==null && r===baseline) return 'upload';
 return 'choose';
}
export function saveSummary(payload) {
 if(!payload) return {wave:0,phase:'',records:0,species:0};
 return {wave:payload.run?.wave??0,phase:payload.run?.phase??'',records:payload.profile?.records?.runs??0,species:payload.profile?.unlocked?.length??0};
}
