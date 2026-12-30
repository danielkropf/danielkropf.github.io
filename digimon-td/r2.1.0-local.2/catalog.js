import {SPECIES} from './dados/elenco.js';
import {STARTERS} from './domain.js';

// As chaves são IDs de material fornecido. Nome de exibição e slug do livro
// têm domínios próprios. Nunca resolver o personagem pelo texto traduzido.
function freezeTree(value){
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.values(value).forEach(freezeTree);
    Object.freeze(value);
  }
  return value;
}
export const FORMS=Object.freeze(Object.fromEntries(SPECIES.map(row=>{
  const {id,basico,especiais,tipo,elemento,papel,charge}=row;
  const specials=especiais.map((m,i)=>({
    ...m,id:id+'-s'+i,name:m.nome,kind:m.forma==='cura'?'heal':m.forma,
    power:m.poder,cost:m.custo,charge
  }));
  return [id,freezeTree({...row,type:tipo,element:elemento,role:papel,kind:basico.forma,
    skill:basico.nome,specials,special:specials[0]})];
})));
export const EGGS=Object.freeze(Object.values(FORMS).filter(f=>!f.stage).map(f=>f.id));
if(STARTERS.some(id=>!EGGS.includes(id)))throw Error('Digiovo indisponível');
const enemies=[
  ["kuramon","Kuramon",12,48,4,1.15,10,6,"straight","Glare Eye",0],
  ["zurumon","Zurumon",18,32,5,1.5,12,7,"zig","Poison Bubbles",0],
  ["mokumon","Mokumon",10,57,3,0.9,8,5,"sine","Smoke",0],
  ["tsumemon","Tsumemon",24,64,6,0.85,10,9,"stop","Nail Scratch",1],
  ["pagumon","Pagumon",34,40,7,1.15,14,11,"bounce","Poison Bubbles",1],
  ["demimeramon","DemiMeramon",28,47,10,1.6,18,10,"step","Small Flame Shot",1],
  ["impmon","Impmon",48,57,10,0.95,20,15,"quickzig","Badaboom",2],
  ["demidevimon","DemiDevimon",42,69,8,0.7,18,14,"flutter","Demi Dart",2],
  ["blackagumon","BlackAgumon",74,40,15,1.45,25,19,"heavy","Pepper Breath",2],
  ["devimon","Devimon",120,52,21,1.3,42,30,"diagonal","Touch of Evil",3],
  ["ogremon","Ogremon",160,39,29,1.8,18,37,"stomp","Pummel Whack",3],
  ["darktyrannomon","DarkTyrannomon",190,33,34,2.2,30,42,"accelerate","Fire Blast",3],
  ["myotismon","Myotismon",255,45,30,1.5,115,65,"ranger","Crimson Lightning",4],
  ["skullgreymon","SkullGreymon",410,28,48,2.7,32,90,"bonewalk","Bone Crush",4],
  ["ladydevimon","LadyDevimon",230,66,25,1.05,45,59,"swoop","Darkness Wave",4],
  ["piedmon","Piedmon",650,55,60,1.8,48,150,"lane","Trump Sword",5],
  ["machinedramon","Machinedramon",1100,25,90,3.4,120,225,"tank","Giga Cannon",5],
  ["venommyotismon","VenomMyotismon",880,36,80,2.65,30,190,"rush","Venom Infusion",5]
];
export const ENEMIES = Object.freeze(Object.fromEntries(enemies.map(([type,name,hp,speed,damage,cd,range,xp,move,skill,stage]) =>
  [type, Object.freeze({type,name,hp,speed,damage,cd,range,xp,move,skill,stage})])));
