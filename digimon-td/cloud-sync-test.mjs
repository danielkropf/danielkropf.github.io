import assert from 'node:assert/strict';
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
let row=null;globalThis.fetch=async(url,opts={})=>{const u=new URL(url),body=opts.body?JSON.parse(opts.body):null,method=opts.method||'GET';const res=(value,status=200)=>new Response(JSON.stringify(value),{status});
 if(u.pathname.startsWith('/auth/v1/token'))return res({access_token:'test-token',refresh_token:'test-refresh',expires_at:Date.now()/1000+3600,user:{id:'user-A'}});
 assert.equal(opts.headers.Authorization,'Bearer test-token');
 if(method==='GET')return res(row?[row]:[]);
 if(method==='POST'){if(row)return res({message:'duplicate'},409);row={...body};return res([row],201)}
 if(method==='PATCH'){if(!row||u.searchParams.get('revision')!=='eq.'+row.revision)return res([]);row={...row,...body};return res([row])}
 throw Error('Unexpected request');
};
const a=await import('./cloud-sync.js?client=A');a.config.url='https://mock.invalid';a.config.key='test-public';await a.authenticate('test@example.invalid','test-pass');assert.equal(await a.pull(),null);assert.equal(await a.push({profile:{},run:{phase:'prep',wave:2}}),1);
const b=await import('./cloud-sync.js?client=B');b.config.url='https://mock.invalid';b.config.key='test-public';assert.equal((await b.pull()).run.wave,2);
assert.equal(await a.push({profile:{},run:{phase:'battle',wave:3}}),2);
await assert.rejects(b.push({profile:{},run:{phase:'prep',wave:2}}),/Outro dispositivo/);
assert.equal((await b.pull()).run.wave,3);
assert.equal(await b.push({profile:{},run:{phase:'prep',wave:3}}),3);
console.log('PASS mock cloud: synchronized checkpoint, rejected stale writer, resumed revision');
