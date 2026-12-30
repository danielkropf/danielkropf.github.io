// Cada talento coletivo tem um efeito próprio e um limite. A curva de XP
// pertence à progressão e não usa estes modificadores.
export const GLOBAL_TREE = [
  {id:'vital', name:'Raízes', description:'+12% de HP da equipe', requires:null,max:2, effect:0.12},
  {id:'pulse', name:'Pulso', description:'+14% de energia recebida', requires:null,max:2, effect:0.14},
  {id:'spark', name:'Centelha', description:'+20% de poder especial', requires:'pulse',max:2, effect:0.2},
  {id:'claw', name:'Instinto', description:'+12% de ataque', requires:'vital',max:2, effect:0.12},
];
export function applyGlobal(profile,v) {
  const g=profile.global;
  const factor=i=>1+(g[GLOBAL_TREE[i].id]||0)*GLOBAL_TREE[i].effect;
  return {...v,hp:Math.round(v.hp*factor(0)),attack:Math.round(v.attack*factor(3)),
    chargeRate:v.chargeRate*factor(1),special:{...v.special,power:v.special.power*factor(2)}};
}
