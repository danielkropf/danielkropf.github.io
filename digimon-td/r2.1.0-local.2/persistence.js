import {Conflict,openVault,readRecord} from './store.js';

// A fila recebe uma cópia fechada do começo da onda ou da tela de decisão.
// Depois de conflito, nenhuma mutação enfileirada pode passar por cima dele.
export class Persistence {
  constructor(onError,open=openVault) {
    this.open=open;
    this.onError=onError;
    this.vault=null;
    this.record=null;
    this.failure=null;
    this.pending=0;
    this.erasing=false;
    this.idle=Promise.resolve();
  }
  async init() {
    try {
      this.vault=await this.open();
      this.record=await this.vault.load();
      return this.record?.state;
    } catch {
      if(this.vault) {
        try {
          const prev=await this.vault.load('previous');
          if(prev)this.failure={type:'recover',prev};
        } catch { /* Nenhuma cópia íntegra para oferecer. */ }
      }
      if(!this.failure)this.offline();
      return null;
    }
  }
  offline() {
    this.vault?.close();
    this.vault=null;
    this.record=null;
    this.failure=null;
  }
  interrupt(error) {
    let failure={type:'error'};
    if(error instanceof Conflict) {
      try {
        const latest=readRecord(error.latest);
        failure=latest?{type:'conflict',latest}:{type:'erased'};
      } catch { /* Preservar um slot ilegível. */ }
    }
    this.failure=failure;
    this.onError(failure);
  }
  // Fechar a fila a novas mutações e esperar inclusive a última gravação
  // iniciada antes de abrir Opções. Só esquecer a revisão após o commit.
  async erase() {
    if(this.erasing||!this.vault||this.failure)return false;
    this.erasing=true;
    this.pending++;
    try {
      await this.idle;
      if(!this.record||this.failure)return false;
      await this.vault.erase(this.record.head);
      this.record=null;
      return true;
    } catch(error) {
      if(!(error instanceof Conflict))throw error;
      this.interrupt(error);
      return false;
    } finally {
      this.pending--;
      this.erasing=false;
    }
  }
  write(snapshot) {
    if(!this.vault||this.failure||this.erasing)return;
    this.pending++;
    this.idle=this.idle.then(async()=>{
      try {
        if(!this.failure) this.record=await this.vault.commit(this.record?.head??null,snapshot);
      } catch(error) {
        this.interrupt(error);
      } finally {this.pending--;}
    });
  }
  async useLatest() {
    await this.idle;
    const record=this.failure?.type==='recover'?await this.vault.recover():await this.vault.load();
    if(!record)throw Error('Ainda não há uma cópia válida.');
    this.record=record;
    this.failure=null;
    return record.state;
  }
  async retry(snapshot) {
    await this.idle;
    if(!this.vault||!this.failure)return false;
    if(this.failure.type==='conflict')this.record=this.failure.latest;
    else if(this.failure.type!=='error')return false;
    this.failure=null;
    this.write(snapshot);
    await this.idle;
    return !this.failure;
  }
}
