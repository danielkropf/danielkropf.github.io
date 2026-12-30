// Contrato v2. O jogo mantém estado JSON nas fronteiras de onda e decisão.
// Uma entidade permanente nunca é o índice do posto nem a espécie.
export const SPEEDS=Object.freeze([1,2,4,8]);
export function nextSpeed(current) {
  return SPEEDS[(SPEEDS.indexOf(current)+1)%SPEEDS.length];
}
export const BUILD = '2.1.0-local.2';
// A versão do sorteio acompanha a viagem. Uma oferta já vista nunca muda na recarga.
export const DECK = 4;
export const validDeck = id => id===3 || id===DECK;
export const SCHEMA = 'digitd/classicos/1';
export const SIZE = 5;
export const HZ = 30;
export const FIELD = Object.freeze({ width:360, wall:510, origin:536, height:570 });
export const TARGETS = ['Inimigo mais próximo','Inimigo mais distante','Maior % HP','Menor % HP','Mais HP bruto','Menos HP bruto','Maior velocidade base'];
export const SHORT_TARGETS = ['Perto','Longe','Maior %','Menor %','Mais HP','Menos HP','Rápido'];
export const STAGES = ['Bebê I','Bebê II','Rookie','Champion','Ultimate','Mega'];
export const STARTERS = Object.freeze(["botamon","punimon","nyokimon","pabumon","yuramon","pichimon","poyomon","yukimibotamon"]);
export const clamp = (value, min, max) => Math.max(min,Math.min(max,value));
export const clone = object => JSON.parse(JSON.stringify(object));
export const member = (s,id) => s.profile.partners.find(a => a.id===id);
export const keyed = (list,make) => Object.fromEntries(list.map(a=>[a.id,make(a)]));
export const unique = list => [...new Set(list)];
export function random(seed, label='') {
  let n=seed>>>0;
  for (const char of label) n=Math.imul(n ^ char.charCodeAt(0),16777619)>>>0;
  return () => {
    n=(n+0x6d2b79f5)>>>0;
    let x=Math.imul(n^(n>>>15),1|n);
    x^=x+Math.imul(x^(x>>>7),61|x);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}
export const emptyMerit=()=>({waves:0,impact:0,kills:0,specials:0});
export function validEggs(eggs,pool) {
  return Array.isArray(eggs) && eggs.length===SIZE &&
    Array.from(eggs).every(e=>typeof e==='string' && pool.includes(e));
}
export function createState(eggs, id=crypto.randomUUID()) {
  if (!validEggs(eggs,STARTERS) || !/^[a-z0-9-]{1,64}$/i.test(id)) throw Error('Equipe inválida');
  const rand=random(101,id);
  const partners=eggs.map(egg=>({
    id:'p-'+[1,2].map(()=>Math.floor(rand()*4294967296).toString(36)).join('-'),
    egg, form:egg, level:1, xp:0, points:0, talents:{}, equipped:0, practice:0, target:0, auto:true,
    merit:emptyMerit(),career:{damage:0,healing:0,kills:0,specials:0,waves:0}, history:[egg],
  }));
  if (unique(partners.map(p=>p.id)).length!==SIZE) throw Error('Identidade inválida');
  return {schema:SCHEMA,phase:'base',profile:{
    id, partners, eggs:[...STARTERS], discovered:unique(eggs), biomes:['forest'],
    bosses:[], story:[], rebirths:0, cycle:0, trips:[], global:{}, serial:0, campaign:false, ledger:[],
  },run:null, result:null, draft:null};
}
export function makeRun(profile,biome,seed,endless=false) {
  const start=keyed(profile.partners,p=>({level:p.level,xp:p.xp,points:p.points,equipped:p.equipped}));
  return {
    id:profile.id+'-e'+(++profile.serial), seed:seed>>>0, endless,
    deck:DECK, biome, route:[biome], wave:1, local:1, cleared:0, ticks:0, kills:0, hp:0, maxHp:0,
    energy:keyed(profile.partners,()=>0), cooldown:keyed(profile.partners,()=>0),
    stats:keyed(profile.partners,()=>({damage:0,healing:0,kills:0,specials:0,xp:0,shots:0})),
    cards:[],offer:null, paths:[], start, unlocked:[], events:[], highest:0
  };
}
// Alterar a capacidade nunca cura o dano anterior.
export function setMax(run,value) {
  if(!Number.isSafeInteger(value)||value<1) throw Error('Capacidade inválida');
  const deficit=run.maxHp-run.hp;
  run.hp=clamp(value-deficit,0,value);
  run.maxHp=value;
}
export function heal(run,amount) {
  if(run.hp<=0 || !(amount>0))return 0;
  const healed=Math.min(run.maxHp-run.hp,Math.round(amount));
  run.hp+=healed;
  return healed;
}
