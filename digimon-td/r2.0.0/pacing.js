// Parâmetros provisórios. O estágio depende da experiência e dos KP.
export const CYCLE=Object.freeze({voluntary:6,mandatory:20,minWaves:6,linkAfter:3});
export const ORDER=Object.freeze(['forest','ice','ruins','rift','core']);
export function waveXP(biome,local,major=false) {
  const rank=ORDER.indexOf(biome);
  const base=[22,36,53,73,94][rank];
  return Math.round((base+Math.floor((local-1)/4)*[2,3,4,5,6][rank])*(major?1.35:1));
}

export const countsForCycle=cleared=>Number.isSafeInteger(cleared)&&cleared>=CYCLE.minWaves;
export const mustRebirth=p=>p.cycle>=CYCLE.mandatory;
export function cycleStatus(p) {
  if(mustRebirth(p))return 'Renasça para partir de novo.';
  if(p.cycle===CYCLE.mandatory-1)return 'Renascimento obrigatório após a próxima expedição válida.';
  if(p.cycle>=CYCLE.voluntary)return 'Renascimento obrigatório em '+(CYCLE.mandatory-p.cycle)+' expedições válidas.';
  return 'Renascer após '+CYCLE.voluntary+' expedições válidas.';
}
