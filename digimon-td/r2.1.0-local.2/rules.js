// Vocabulário comum do combate, das fichas e do validador de conteúdo.
// Constantes temporais em segundos. A simulação converte em passos só na fronteira.
export const WINDOWS = Object.freeze({
  near:130,far:180,pack:95,mark:2.4,slow:1.6,guard:4,stunLock:1.4,
  delay:0.2,pulse:0.5,pulses:4,echoRadius:76,arc:90,channel:36,
});
export const EFFECT_LIMITS=Object.freeze({resposta:135,dano:145,repete:160,veneno:155,freio:60,empurra:80,marca:35,
  escudo:65,enfraquece:65,reflexo:100,drena:90,cura:160,prende:96,onda:124,raioX:136,salta:111,flanco:140,colhe:100});
export const FORMATION = Object.freeze({
  alvo:'Alvo único',area:'Círculo',linha:'Coluna',faixa:'Faixa',corrente:'Corrente',
  leque:'Leque',rajada:'Rajada',estrelas:'Distribuído',cura:'Cura',
});
export const WHEN=Object.freeze({
  sempre:'',par:'A cada 2',terceiro:'A cada 3',inicio:'2 primeiros',perto:'Perto',longe:'Longe',
  cheio:'Alvo ≥70%',ferido:'Alvo ≤50%',final:'Alvo ≤30%',lider:'No líder',rapido:'Em velozes',
  solo:'Alvo só',duelo:'Só ou líder',grupo:'Com vizinho',ameaca:'Ao atacar a base',crise:'Equipe ≤60%',intacto:'Equipe ≥80%',
  marcado:'Na marca',lento:'Sob freio',aflito:'Com dano contínuo',alterado:'Com efeito',
});
export const OP=Object.freeze({
  resposta:n=>'Revide '+n+'% ATQ',dano:n=>'Dano +'+n+'%',repete:n=>'Eco '+n+'%',veneno:n=>'Corrosão '+n+'%',marca:n=>'Aliados +'+n+'%',
  freio:n=>'Lentidão '+n+'%',prende:n=>'Trava '+decimal(n/100)+' s',empurra:n=>'Recua '+n,
  enfraquece:n=>'Golpe inimigo −'+n+'%',reflexo:n=>'Devolve '+n+'%',cura:n=>'Cura '+n+'% ATQ',
  escudo:n=>'Protege '+n+'%',onda:n=>'Onda '+n+'%',raioX:n=>'Perfura '+n+'%',salta:n=>'2 saltos · '+n+'%',
  flanco:n=>'Flanco '+n+'%',drena:n=>'Drena '+n+'%',colhe:n=>'Colhe +'+n+'%',
});
export const COST_LABEL = Object.freeze({
  alcance:n=>'Alcance −'+n, cadencia:n=>'Recarga +'+n+'%', carga:n=>'Carga −'+n+'% da base',
  basico:n=>'Básico −'+n+'%',especial:n=>'Especial −'+n+'%',
});
export const NATIVE=Object.freeze({
  perto:'até 130 da barreira',longe:'a partir de 180 da barreira',grupo:'se a vítima tiver vizinho a até 95',solo:'se a vítima não tiver vizinho a até 95',duelo:'alvo isolado ou chefe, inclusive minichefe',
  ameaca:'em posição de ataque',rapido:'velocidade de 50 ou mais',lider:'chefe ou minichefe',
  lento:'sob lentidão ou trava',alterado:'com efeito negativo',marcado:'com marca ativa',aflito:'com dano periódico',
  inicio:'dois primeiros básicos da onda',par:'cada segundo básico da onda',terceiro:'cada terceiro básico da onda',
  cheio:'contra alvos com 70% de HP ou mais',ferido:'contra alvos com até metade do HP',final:'contra alvos com até 30% de HP',
  crise:'equipe com até 60% de vida',intacto:'equipe com pelo menos 80% de vida',sempre:'em todo acerto',
});
export const explainEffect=Object.freeze({
  resposta:n=>'A barreira revida com '+n+'% do ATQ contra o próximo agressor em até 4 s',
  dano:n=>'Dano direto +'+n+'% na salva',
  repete:n=>'Repete '+n+'% no mesmo alvo após 0,2 s',
  veneno:n=>'Aplica '+n+'% em quatro pulsos ao longo de 2 s',
  marca:n=>'Outros parceiros causam +'+n+'% de dano direto por 2,4 s',
  freio:n=>'Retarda o avanço em '+n+'% por 1,6 s',
  prende:n=>'Suspende movimento e ataque por '+decimal(n/100)+' s',
  empurra:n=>'Afasta '+n+' da barreira',
  enfraquece:n=>'Reduz o próximo ataque em '+n+'% por até 4 s',
  reflexo:n=>'Devolve '+n+'% e evita '+decimal(n/2)+'% do próximo ataque em até 4 s',
  cura:n=>'Recupera '+n+'% do ATQ como HP coletivo',
  escudo:n=>'Reduz o próximo dano à barreira em '+n+'% por até 4 s',
  onda:n=>'Espalha '+n+'% para até 3 vizinhos em raio 76',
  raioX:n=>'Atinge até 3 atrás com '+n+'% numa coluna de largura 72',
  salta:n=>'Salta duas vezes por até 90 com '+n+'% por vizinho',
  flanco:n=>'Fere o inimigo mais afastado do alvo em alcance por '+n+'%',
  drena:n=>'Recupera '+n+'% do dano direto útil no alvo como HP',
  colhe:n=>'Antecipa os pulsos anteriores deste parceiro com +'+n+'% de dano',
});
export const decimal=n=>String(Math.round(n*100)/100).replace('.',',');
export const channel=c=>c==='b'?'Básico':'Especial';
export const fee=tax=>tax ? COST_LABEL[tax[0]](tax[1]) : '';
export const brief=([c,w,k,n],show=true)=>[show?channel(c):'',WHEN[w],OP[k](n)].filter(Boolean).join(' · ');
export const ruleLabel=([c,w,k,n],show=true)=>[show?channel(c):'',explainEffect[k](n),w==='sempre'?'':NATIVE[w]].filter(Boolean).join(' · ');
export function formation(m){
  const p=m.forma;
  if(p==='cura'||p==='alvo')return FORMATION[p];
  if(p==='rajada')return m.n+' pulsos no alvo';
  if(p==='estrelas')return m.n+' pulsos em rodízio';
  const range=({area:'raio '+m.raio,linha:'largura '+2*m.raio,faixa:'altura '+2*m.raio,corrente:'salto '+m.raio})[p];
  return [FORMATION[p]+' · até '+m.n,range,m.eco+'% nos demais'].filter(Boolean).join(' · ');
}
// O valor mostrado e o aplicado vêm do mesmo grau. A primeira graduação
// introduz o efeito e as demais reforçam essa condição, sem novos gatilhos.
export function ranked(rule,rank) {
  const [slot,test,op,value]=rule;
  return [slot,test,op,Math.round(value*(1+.25*(rank-1)))];
}
export function dispersal(f,short=false){
  if(!f.dispersao)return '';
  const {taxa,raio}=f.dispersao;
  return short?'Pólen '+taxa+'%':'Na queda, '+taxa+'% da corrosão restante deste parceiro passa ao vizinho mais próximo em raio '+raio+', até 1× ATQ. Não salta de novo.';
}
export const trainingCost=[
  {root:1,leaf:2,advanced:[3]}, {root:1,leaf:3,advanced:[5]},
  {root:2,leaf:5,advanced:[8,16]}, {root:4,leaf:10,advanced:[18,38]},
  {root:7,leaf:18,advanced:[36,85]}, {root:12,leaf:30,advanced:[65,145]},
];
