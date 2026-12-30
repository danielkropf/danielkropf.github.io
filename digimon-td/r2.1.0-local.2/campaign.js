import { EGGS } from './catalog.js';
import { emptyMerit, validEggs } from './domain.js';
import { GLOBAL_TREE } from './global.js';
import { ORDER, CYCLE, countsForCycle } from './pacing.js';
import { BIOMES } from './encounters.js';
export { BIOMES, schedule, enemyCount, isMajor } from './encounters.js';

export const EVENTS = {
  signal:{name:'Uma segunda frequência',text:'Da Floresta vem um sinal. Ele aponta para o Glaciar.'},
  defeat:{name:'O eco da queda',text:'Mesmo com a barreira apagada, os cinco sinais voltaram juntos à base.'},
  link:{name:'O elo dos cinco',text:'Os cinco sinais formam um só circuito. O renascimento estará disponível após '+CYCLE.voluntary+' expedições válidas no ciclo.'},
  key:{name:'Duas chaves',text:'Gelo e pedra abriram a Fenda. Mais adiante, o Núcleo responde à energia do renascimento.'},
  dawn:{name:'Primeira aurora',text:'Os novos Digiovos ainda emitem o sinal dos seus parceiros. A árvore coletiva despertou.'},
  ending:{name:'A última transmissão',text:'O Núcleo se estabilizou. Os cinco trouxeram o sinal de volta à base. O modo infinito está disponível na base.'},
};
const add=(list,id)=>{if(list.includes(id))return false;list.push(id);return true;};
export function note(profile,id,events) {
  if (add(profile.story,id)) events.push(id);
}
export function rebirthLock(profile) {
  if(!profile.story.includes('link'))return 'Descubra o elo dos cinco.';
  if(profile.cycle<CYCLE.voluntary)return 'Conclua '+CYCLE.voluntary+' expedições válidas no ciclo.';
  return '';
}
export function biomeLock(profile,id) {
  if(!Object.hasOwn(BIOMES,id))return 'Região desconhecida.';
  if(profile.biomes.includes(id))return '';
  if(id==='core'&&profile.bosses.includes('rift'))return 'Renasça com a equipe para abrir o Núcleo.';
  return 'Vença o chefe de '+BIOMES[ORDER[ORDER.indexOf(id)-1]].name+'.';
}
export function regionsFor(p) {
  const available=['forest'];
  for(let i=1;i<ORDER.length;i++){
    if(!p.bosses.includes(ORDER[i-1])||(ORDER[i]==='core'&&!p.rebirths))break;
    available.push(ORDER[i]);
  }
  return available;
}
export function unlockRegions(profile,unlocked) {
  for(const id of regionsFor(profile))if(add(profile.biomes,id))unlocked.push(id);
}
// O elo também se manifesta após esforço repetido, mesmo em uma equipe
// que ainda não chegou ao Glaciar. O evento só é registrado uma vez.
export function finishTrip(p,r){
  p.trips.push(r.cleared);
  const counted=countsForCycle(r.cleared);
  if(counted)p.cycle++;
  if(p.cycle>=CYCLE.linkAfter)note(p,'link',r.events);
  return counted;
}
// Oito ovos desde a criação. O mapa de desbloqueios fica vazio neste recorte.
export const BOSS_EGGS = Object.fromEntries(ORDER.map(id=>[id,[]]));
export function onBoss(s) {
  const {profile:p,run:r}=s;
  if(r.local!==BIOMES[r.biome].waves)return false;
  add(p.bosses,r.biome);
  for(const id of BOSS_EGGS[r.biome])if(add(p.eggs,id))r.unlocked.push(id);
  if(r.biome==='forest')note(p,'signal',r.events);
  if(r.biome==='ice')note(p,'link',r.events);
  if(['ice','ruins'].every(id=>p.bosses.includes(id)))note(p,'key',r.events);
  if(r.biome==='core'&&!r.endless){p.campaign=true;note(p,'ending',r.events);}
  unlockRegions(p,r.unlocked);
  return true;
}
export function exits(s) {
  const {profile:p,run:r}=s;
  if(!r || r.local!==BIOMES[r.biome].waves)return [];
  // A campanha só avança para a vizinha imediata. O infinito também
  // percorre a sequência, voltando à Floresta ao completar o Núcleo.
  if(r.endless&&r.biome==='core')return ['forest'];
  return BIOMES[r.biome].paths.filter(id=>p.biomes.includes(id));
}

export function openRebirth(s) {
  const p=s.profile;
  if(s.phase!=='base'||rebirthLock(p))return false;
  s.draft={id:p.id+'-r'+(p.rebirths+1),eggs:p.partners.map(a=>a.egg)};
  s.phase='rebirth';return true;
}
export function setEgg(s,pid,egg) {
  if(s.phase!=='rebirth'||!s.profile.eggs.includes(egg)||!EGGS.includes(egg))return false;
  const i=s.profile.partners.findIndex(a=>a.id===pid);
  if(i<0)return false;
  s.draft.eggs[i]=egg;return true;
}
export function cancelRebirth(s) {
  if(s.phase!=='rebirth')return false;
  s.draft=null;s.phase='base';return true;
}
export function rebirth(s,id) {
  const p=s.profile,d=s.draft;
  if(s.phase!=='rebirth'||!d||d.id!==id||id!==p.id+'-r'+(p.rebirths+1)||
    p.ledger.includes(id)||rebirthLock(p)||!validEggs(d.eggs,p.eggs)||!validEggs(d.eggs,EGGS))return false;
  const partners=p.partners.map((a,i)=>{
    const egg=d.eggs[i];
    return {...a,egg,form:egg,level:1,xp:0,talents:{},equipped:0,practice:0,merit:emptyMerit(),history:[...a.history,egg]};
  });
  p.partners=partners;
  for(const egg of d.eggs)add(p.discovered,egg);
  p.rebirths++;
  p.cycle=0;
  const unlocked=[],events=[];
  note(p,'dawn',events);unlockRegions(p,unlocked);
  p.ledger.push(id);
  s.draft=null;
  s.phase='base';
  if(unlocked.length||events.length)s.notice={unlocked,events};
  else delete s.notice;
  return true;
}
export function globalLeft(profile) {
  return profile.rebirths-Object.values(profile.global).reduce((acc,n)=>acc+n,0);
}
export function globalAction(s,id) {
  if(s.phase!=='base'||!s.profile.rebirths)return false;
  const p=s.profile;
  if(id==='refund'){if(!Object.keys(p.global).length)return false;p.global={};return true;}
  const item=GLOBAL_TREE.find(i=>i.id===id);
  if(!item || globalLeft(p)<=0 || item.requires && !p.global[item.requires] || (p.global[id]||0)>=item.max)return false;
  p.global[item.id]=(p.global[item.id]||0)+1;return true;
}
