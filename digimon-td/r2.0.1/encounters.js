import { ENEMIES } from './catalog.js';
import { HZ, random, clamp } from './domain.js';
import { waveXP } from './pacing.js';

// Parâmetros de playtest, independentes da força, forma e nível da equipe.
// Cada região traz corredores, uma linha mais resistente e escoltas novas.
// O último marco é o chefe. Os demais são batalhas com um miniboss.
export const BIOMES = {
  forest: {
    name:'Floresta Digital', rank:1, waves:20, paths:['ice'], boss:'devimon', pattern:'dash',
    description:'Bandos em investida. O chefe acelera ao cruzar o campo.',
    marks:[5,10,14,20], leaders:['pagumon','demimeramon','blackagumon'],
    foes:['kuramon','zurumon','mokumon','tsumemon','pagumon','demimeramon','impmon'],
    count:[11,38], span:[11,19], health:[16,138], damage:[1,2.1], bossHp:945,
  },
  ice: {
    name:'Glaciar', rank:2, waves:25, paths:['ruins'], boss:'ladydevimon', pattern:'double',
    description:'Bandos velozes. A cada dois ataques, o chefe dá um golpe extra de meia força.',
    marks:[4,10,15,21,25], leaders:['impmon','demidevimon','devimon','ogremon'],
    foes:['tsumemon','pagumon','demidevimon','impmon','demimeramon','blackagumon','devimon'],
    count:[36,48], span:[18,23], health:[145,830], damage:[1.9,2.5], bossHp:5100,
  },
  ruins: {
    name:'Ruínas Antigas', rank:3, waves:28, paths:['rift'], boss:'myotismon', pattern:'drain',
    description:'Tropas pesadas com escolta. O chefe drena a barreira.',
    marks:[5,9,14,19,23,28], leaders:['ogremon','blackagumon','devimon','darktyrannomon','skullgreymon'],
    foes:['impmon','ogremon','blackagumon','devimon','darktyrannomon','demidevimon','skullgreymon'],
    count:[42,52], span:[21,26], health:[930,2750], damage:[2,3.5], bossHp:19500,
  },
  rift: {
    name:'Fenda Digital', rank:4, waves:30, paths:['core'], boss:'piedmon', pattern:'double',
    description:'Elites e flancos alternados. A cada dois ataques, o chefe dá um golpe extra de meia força.',
    marks:[4,10,16,21,25,30], leaders:['ladydevimon','myotismon','skullgreymon','devimon','venommyotismon'],
    foes:['devimon','darktyrannomon','ladydevimon','ogremon','myotismon','skullgreymon','venommyotismon'],
    count:[48,55], span:[23,28], health:[2140,4090], damage:[2.15,2.92], bossHp:32000,
  },
  core: {
    name:'Núcleo', rank:5, waves:35, paths:[], boss:'machinedramon', pattern:'pulse',
    description:'Fogo à distância. O chefe emite um pulso ao avançar.',
    marks:[6,11,15,20,26,30,35], leaders:['myotismon','ladydevimon','venommyotismon','skullgreymon','devimon','piedmon'],
    foes:['ladydevimon','myotismon','devimon','skullgreymon','darktyrannomon','piedmon','venommyotismon'],
    count:[50,65], span:[26,33], health:[4150,6160], damage:[2.22,3.05], bossHp:56500,
  },
};

const mix = ([a,b],t) => a+(b-a)*t;
const phase = (biome,n) => (n-1)/(biome.waves-1);
export function isMajor(id,local) {
  return BIOMES[id].marks.includes(local);
}
export function enemyCount(id,local) {
  const region=BIOMES[id];
  return Math.round(mix(region.count,phase(region,local))) + Number(isMajor(id,local));
}

// Em cada bloco de ondas o jogador pode comparar uma frente aberta, uma
// cunha compacta para atacar em área e um cerco em que os velozes alcançam
// os pesados. Há espaço entre os grupos, mas não uma espera pela segunda leva.
const formations = [
  {size:3, spacing:0.75, step:84, flank:false},
  {size:4, spacing:0.45, step:38, flank:true},
  {size:5, spacing:0.34, step:54, flank:false},
  {size:4, spacing:0.42, step:83, flank:true},
];

export function schedule(r) {
  const area=BIOMES[r.biome], t=phase(area,r.local);
  const rand=random(r.seed,'wave/'+r.wave+'/'+r.biome+'/'+r.local);
  const n=enemyCount(r.biome,r.local), mark=area.marks.indexOf(r.local);
  const last=r.local===area.waves, major=mark>=0;
  const lead=major ? Math.floor(n*0.62) : -1;
  const finalType=last ? area.boss : area.leaders[mark];
  const depth=Math.min(area.foes.length,3+Math.floor(5*t));
  const intensity=r.endless ? 1.75+r.wave*0.16 : 1;
  const span=mix(area.span,t)+(major ? 1.5 : 0);
  const start=area.rank===1&&r.local===1 ? 0 : (r.local+area.rank+Math.floor(rand()*3))%formations.length;
  const initialSide=rand()<0.5 ? 1 : -1;
  const rows=[];
  let time=0, weight=0;
  for(let group=0;rows.length<n;group++){
    const f=formations[(start+group)%formations.length];
    const center=180+(f.flank ? initialSide*(group%2?-1:1)*65 : 0);
    const count=Math.min(f.size,n-rows.length);
    const mirror=rand()<0.5 ? 1 : -1;
    for(let slot=0;slot<count;slot++){
      const i=rows.length,boss=i===lead;
      // Uma escolta rápida alcança o líder durante a travessia.
      const escort=major && i>lead && i<=lead+3;
      const pick=slot===0 && group%2===1 ? 1 :
        (slot===count-1 && count>2) || escort ? 2 : Math.floor(rand()*depth);
      const type=boss ? finalType : area.foes[pick], e=ENEMIES[type];
      const x=boss ? 180 : clamp(Math.round(center+(slot-(count-1)/2)*mirror*f.step+rand()*18-9),20,340);
      const mass=boss ? 0 : Math.pow(e.hp,0.72);
      weight+=mass;
      rows.push({...e,id:r.wave+'-'+i,x,tick:time,boss,pattern:boss?area.pattern:null,mass});
      time+=slot<count-1 ? f.spacing*(0.9+rand()*0.2) : 1.32+rand()*0.28;
    }
  }
  const duration=rows.at(-1).tick;
  // Dividir a XP da onda mesmo quando o orçamento é menor que a quantidade de
  // alvos. O líder tem duas partes e as frações passam ao próximo inimigo.
  const xp=waveXP(r.biome,r.local,major), shares=n+Number(major);
  const hp=mix(area.health,t)*(n-Number(major));
  const leaderHp=last ? area.bossHp : mix(area.health,t)*4;
  let share=0;
  for(const row of rows){
    row.tick=Math.round((0.35+span*row.tick/duration)*HZ);
    row.hp=Math.round((row.boss ? leaderHp : hp*row.mass/weight)*intensity);
    row.damage=Math.max(1,Math.round(row.damage*mix(area.damage,t)*(row.boss?1.25:1)*
      (r.endless?1.7+r.wave*0.09:1)));
    const next=share+(row.boss?2:1);
    row.xp=Math.floor(xp*next/shares)-Math.floor(xp*share/shares);
    share=next;
    if(row.boss)row.speed=Math.max(36,row.speed);
    delete row.mass;
  }
  return rows;
}
