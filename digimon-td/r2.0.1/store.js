import {clone,SCHEMA} from './domain.js';
import {validate} from './validate.js';

// Uma transação compara a versão do dispositivo e troca o slot inteiro.
// IndexedDB serializa as transações readwrite, inclusive entre duas janelas.
export const SLOT='digitd-v2-local.2';
export const EXPORT='digitd/cycles.1';
// Uma viagem com as novas cartas não pode ser retomada com atributos
// antigos. Na base e em viagens anteriores a cópia preserva o formato.
const exportType=s=>s?.run?.deck===2 ? EXPORT+'/deck.2' : EXPORT;
export class Conflict extends Error {
  constructor(latest) {
    super('A partida foi atualizada em outra janela.');
    this.name='Conflict';
    this.latest=latest;
  }
}
export function decode(input) {
  if(typeof input!=='string'||input.length>4*1024*1024)throw Error('Arquivo grande ou inválido.');
  let data;
  try {data=JSON.parse(input);}catch{throw Error('Arquivo incompleto.');}
  if(data?.type!==exportType(data?.state) || data?.state?.schema!==SCHEMA)throw Error('Escolha uma cópia do DigiTD 2.0.');
  return validate(data.state);
}
export function encode(snapshot) {
  return JSON.stringify({type:exportType(snapshot),state:validate(snapshot)});
}
export function readRecord(record) {
  if(record==null)return null;
  if(!Number.isSafeInteger(record.rev)||record.rev<1||!Number.isSafeInteger(record.savedAt)||
    typeof record.head!=='string'||record.head.length<8)throw Error('Revisão inválida.');
  return {...record,state:validate(record.state)};
}

export function transition(current,expected,state) {
  // Uma falha de armazenamento pode acontecer entre a leitura e a escrita.
  // Verificar o registro ainda dentro da transação antes de trocar a reserva.
  readRecord(current);
  if(current?.rev===Number.MAX_SAFE_INTEGER)throw Error('Limite de revisões atingido.');
  if((current?.head??null)!==expected)throw new Conflict(clone(current??null));
  return {rev:(current?.rev??0)+1, head:crypto.randomUUID(), savedAt:Date.now(),state:validate(clone(state))};
}

export async function openVault(factory=globalThis.indexedDB, slot=SLOT) {
  if(!factory)throw Error('Armazenamento indisponível.');
  const db=await new Promise((resolve,reject)=>{
    const req=factory.open(slot,1);
    req.onupgradeneeded=()=>req.result.createObjectStore('guest');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Feche outra janela e tente de novo.'));
  });
  db.onversionchange=()=>db.close();
  function unit(mode,handler) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('guest',mode);
      const table=tx.objectStore('guest');
      let value,problem;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(problem||tx.error||Error('Não foi possível salvar.'));
      handler(table,(out)=>{value=out;},(e)=>{problem=e;tx.abort();});
    });
  }
  return {
    async load(slotName='current'){
      return unit('readonly',(table,accept,fail)=>{
        const req=table.get(slotName);
        req.onsuccess=()=>{try{accept(readRecord(req.result));}catch(err){fail(err);}};
      });
    },
    async commit(head,snapshot){
      const frozen=validate(clone(snapshot));
      return unit('readwrite',(table,accept,fail)=>{
        const req=table.get('current');
        req.onsuccess=()=>{
          try{
            const prev=req.result;
            const entry=transition(prev,head,frozen);
            if(prev)table.put(prev,'previous');
            table.put(entry,'current');
            accept(entry);
          }catch(err){fail(err);}
        };
      });
    },
    // Verificar a revisão na mesma transação que remove as três cópias.
    // Nunca apagar um perfil salvo por outra aba desde a confirmação.
    async erase(head){
      if(!head)throw Error('Sem revisão para apagar.');
      return unit('readwrite',(table,accept,fail)=>{
        const req=table.get('current');
        req.onsuccess=()=>{
          try {
            const current=readRecord(req.result);
            if(current?.head!==head)throw new Conflict(current);
            for(const key of ['current','previous','damaged'])table.delete(key);
            accept(true);
          }catch(err){fail(err);}
        };
      });
    },
    // Recuperação explícita de um slot ilegível. Nunca substituir um bom
    // checkpoint só porque uma segunda aba encontrou dados ruins antes.
    async recover(){
      return unit('readwrite',(table,accept,fail)=>{
        const req=table.get('current');
        req.onsuccess=()=>{
          let damaged=false;
          try{readRecord(req.result);}catch{damaged=true;}
          if(!damaged)return fail(Error('A partida já foi recuperada. Reabra a página.'));
          const other=table.get('previous');
          other.onsuccess=()=>{
            try{
              const backup=readRecord(other.result);
              if(!backup)throw Error('Sem cópia de recuperação.');
              const entry=transition(backup,backup.head,backup.state);
              table.put(req.result,'damaged');table.put(entry,'current');accept(entry);
            }catch(err){fail(err);}
          };
        };
      });
    },
    close:()=>db.close()
  };
}
