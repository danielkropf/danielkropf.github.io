// Presentation only. All progress, encounters, training and saves belong to Kanto.
// Place keys are local constants. No asset URL is derived from an imported name.
(function(G){
'use strict';
// Keep the original paths for the corresponding landscapes in the offline package.
const files={
 pallet:'town','route-1':'meadow',viridian:'city','route-19':'shore',
 'route-23':'alpine',indigo:'league',seafoam:'ice','ember-peak':'volcano',
 'cerulean-depths':'cavern','atlas-pallet':'map','atlas-moon':'map-ridge',
 'atlas-saffron':'map-city','atlas-foam':'map-isles','atlas-league':'map-league'
};
const art=key=>'art/'+(files[key]||key)+'.webp';
const areas=new Map();
// Coordinates are percentages on the local overhead illustration, not distances.
function sector(region,entries){
 for(const [key,x,y,name,hint] of entries){
  areas.set(key,{key,x,y,name,hint,region,image:art(key),map:art('atlas-'+region)});
 }
}
sector('pallet',[
 ['pallet',49,46,'Pallet','Rota 1 ao norte · Rota 21 ao sul'],
 ['route-1',50,25,'Rota 1','Norte até Viridian'],
 ['route-21',50,65,'Rota 21','Norte até a enseada de Pallet']
]);
sector('viridian',[
 ['viridian',56,48,'Viridian','Rota 2 ao norte · Rota 22 a oeste'],
 ['route-22',24,49,'Rota 22','Oeste de Viridian'],
 ['route-2',49,29,'Rota 2','Entrada sul da floresta'],
 ['forest',51,19,'Floresta de Viridian','Norte pela mata'],
 ['gym-earth',70,42,'Ginásio de Viridian','Insígnia da Terra']
]);
sector('pewter',[
 ['forest-exit',46,61,'Rota 2','Norte até Pewter'],
 ['pewter',47,48,'Pewter','Museu no sopé da serra'],
 ['gym-rock',55,52,'Ginásio de Pewter','Campo de pedra']
]);
sector('moon',[
 ['route-3',27,47,'Rota 3','Leste até o Monte Lua'],
 ['moon',51,47,'Monte Lua','Galerias de fósseis'],
 ['route-4',76,51,'Rota 4','Descida para Cerulean']
]);
sector('cerulean',[
 ['cerulean',43,46,'Cerulean','Ponte ao norte · Rota 5 ao sul'],
 ['gym-water',51,45,'Ginásio de Cerulean','Piscina coberta'],
 ['nugget',40,30,'Ponte Nugget','Rota 24 · Norte de Cerulean'],
 ['cape',83,19,'Cabo de Cerulean','Rota 25 · Leste da ponte'],
 ['route-5',47,65,'Rota 5','Sul até a passagem subterrânea'],
 ['cerulean-depths',25,25,'Caverna de Cerulean','Acesso pelo rio da Rota 24']
]);
sector('vermilion',[
 ['route-6',47,29,'Rota 6','Sul até Vermilion'],
 ['vermilion',47,45,'Vermilion','Porto ao sul · Rota 11 a leste'],
 ['liner',52,58,'S.S. Anne','Cais de Vermilion'],
 ['gym-volts',36,48,'Ginásio de Vermilion','Barreira elétrica'],
 ['route-11',77,42,'Rota 11','Leste de Vermilion'],
 ['diglett',84,36,'Caverna Diglett','Entre as rotas 11 e 2']
]);
sector('tunnel',[
 ['route-9',23,30,'Rota 9','Leste até o vale da Rota 10'],
 ['rock-tunnel',46,36,'Túnel de Pedra','Sul até Lavender']
]);
sector('celadon',[
 ['route-7',78,52,'Rota 7','Entre Celadon e Saffron'],
 ['celadon',47,44,'Celadon','Jardins e loja de departamentos'],
 ['gym-garden',38,57,'Ginásio de Celadon','Estufa de Erika'],
 ['hideout',55,62,'Esconderijo Rocket','Subsolo do cassino de Celadon'],
 ['vault-office',55,62,'Escritório de Giovanni','Esconderijo Rocket · B4']
]);
sector('lavender',[
 ['route-8',22,48,'Rota 8','Oeste de Lavender'],
 ['lavender',51,45,'Lavender','Torre ao pé da serra'],
 ['tower',51,41,'Torre Pokémon','Lavender · Andares superiores'],
 ['route-12',64,65,'Rota 12','Sul pelos píeres de pesca'],
 ['route-13',53,70,'Rota 13','Oeste até as cercas da Rota 14']
]);
sector('fuchsia',[
 ['safari',50,25,'Zona Safari','Reserva ao norte de Fuchsia'],
 ['route-17',15,53,'Ciclovia','Rota 17 · Subida ao norte'],
 ['fuchsia',51,53,'Fuchsia','Safari ao norte · Praia ao sul'],
 ['gym-mirage',41,58,'Ginásio de Fuchsia','Paredes invisíveis'],
 ['route-15',84,54,'Rota 15','Leste de Fuchsia']
]);
sector('saffron',[
 ['saffron',47,45,'Saffron','Jardins entre os prédios'],
 ['silph',49,44,'Silph Co.','Centro de Saffron'],
 ['chief-office',49,44,'Diretoria da Silph','Saffron · 11º andar'],
 ['dojo',59,33,'Dojo de Saffron','A oeste do ginásio'],
 ['gym-mind',68,34,'Ginásio de Saffron','Salas de teletransporte']
]);
sector('foam',[
 ['route-19',80,24,'Rota 19','Costa sul de Fuchsia'],
 ['route-20',56,56,'Rota 20','Oeste pelas Ilhas Espuma'],
 ['seafoam',62,50,'Ilhas Espuma','Corredeiras subterrâneas']
]);
sector('cinnabar',[
 ['mansion',37,37,'Mansão Pokémon','Ruínas em Cinnabar'],
 ['cinnabar',48,46,'Cinnabar','Rota 21 ao norte · Rota 20 a leste'],
 ['gym-quiz',57,48,'Ginásio de Cinnabar','Sala de perguntas']
]);
sector('league',[
 ['route-23',38,66,'Rota 23','Norte pelos portões da Liga'],
 ['victory',44,61,'Victory Road','Travessia do maciço'],
 ['indigo',55,47,'Planalto Índigo','Escadaria da Liga'],
 ['lorelei-room',64,36,'Sala de Lorelei','Liga · Primeira sala'],
 ['bruno-room',64,36,'Sala de Bruno','Liga · Segunda sala'],
 ['agatha-room',64,36,'Sala de Agatha','Liga · Terceira sala'],
 ['lance-room',64,36,'Sala de Lance','Liga · Quarta sala'],
 ['champion-room',64,36,'Câmara do Campeão','Planalto Índigo'],
 ['hall',64,36,'Hall da Fama','Planalto Índigo']
]);
sector('plant',[
 ['plant-bank',63,58,'Rota 10','Margem do rio da usina'],
 ['factory',49,48,'Usina de Energia','Rota 10 · Sala das turbinas']
]);
sector('ember',[
 ['ember-trail',54,55,'Trilha do Monte Brasa','Sevii · Norte de One Island'],
 ['ember-peak',47,35,'Monte Brasa','Sevii · Cume adormecido']
]);
sector('faraway',[
 ['faraway-coast',50,63,'Ilha Distante','Desembarque na praia'],
 ['faraway',50,43,'Ilha Distante','Clareira na mata fechada']
]);

// Rows follow CAMPAIGN in content.js. A string covers one segment, an array
// distinguishes individual steps within a combined segment (e.g. routes 24/25).
function route(from,to,boss,segments=[]){return {from,to,boss,segments}}
const trips=[
 route('pallet','pewter','gym-rock',[
  'route-1','route-22','route-22','route-2','forest','forest','forest','forest','forest-exit']),
 route('pewter','cerulean','gym-water',[
  'route-3','route-3','moon','moon','moon','route-4','nugget']),
 route('cerulean','vermilion','gym-volts',[
  ['nugget','cape','cape'],'nugget','route-5','route-6','liner','liner']),
 route('vermilion','celadon','gym-garden',[
  'route-11','diglett','route-9','rock-tunnel','rock-tunnel','route-8']),
 route('celadon','hideout','vault-office',[
  'route-7','hideout','hideout','hideout']),
 route('celadon','fuchsia','gym-mirage',[
  'tower','tower','tower',['route-12','route-13'],'safari','route-17']),
 route('fuchsia','silph','chief-office',[
  'route-15','silph','silph','silph','silph']),
 route('saffron','saffron','gym-mind',['dojo','dojo','saffron']),
 route('saffron','cinnabar','gym-quiz',[
  'route-19','route-20','route-20','mansion','mansion']),
 route('cinnabar','viridian','gym-earth',[
  'route-21','pallet','route-22','route-22']),
 route('viridian','indigo','lorelei-room',[
  'route-23','victory','victory','indigo']),
 route('lorelei-room','bruno-room','bruno-room'),
 route('bruno-room','agatha-room','agatha-room'),
 route('agatha-room','lance-room','lance-room'),
 route('lance-room','champion-room','champion-room'),
 route('hall','seafoam','seafoam',['seafoam']),
 route('seafoam','factory','factory',['factory']),
 route('factory','ember-peak','ember-peak',[['ember-trail','ember-trail','ember-peak']]),
 route('ember-peak','cerulean-depths','cerulean-depths',['cerulean-depths']),
 route('cerulean-depths','faraway','faraway',[['faraway-coast','faraway','faraway','faraway']])
];
function stepKey(trip,event){
 const place=trip.segments[event.segment];
 return Array.isArray(place)?place[event.step]:place;
}
function locate(s){
 const index=s.journey?.index??s.unlocked, trip=trips[index];
 if(!trip)return {...areas.get('hall'),index,scene:'hall'};
 const scene=s.phase;
 const event=s.journey?Kanto.journey(index)[s.journey.pos]:null;
 const challenge=s.battle?.boss||s.pending?.boss;
 const key=challenge?trip.boss:scene==='city'||scene==='starter'?trip.from:
  scene==='boss'||!event?trip.to:stepKey(trip,event);
 return {...areas.get(key),index,scene};
}

// These transfers give context in the field guide. They never add playable
// steps. Their insertion point counts events already completed on this trip.
const byways={
 0:[[3,'viridian','Na cidade, desvie para oeste. Volte pela mesma estrada e siga ao norte.']],
 1:[[11,'cerulean','A ponte fica na saída norte. Volte para a cidade após o duelo.']],
 2:[[4,'cerulean','Retorne pela ponte. A Rota 5 sai pelo sul da cidade.']],
 3:[[4,'cerulean','A outra saída da caverna dá na Rota 2. Retome a viagem em Cerulean.'],
    [10,'lavender','Saia do túnel pela Rota 10. Na cidade, vire a oeste.'],
    [12,'route-7','Passe por baixo de Saffron para chegar a Celadon.']],
 5:[[0,'lavender','Siga a leste pelas rotas 7 e 8 até a cidade da torre.'],
    [7,'fuchsia','As rotas 14 e 15 levam à cidade. A reserva fica ao norte.'],
    [11,'fuchsia','Volte à cidade. A Rota 18 liga o lado oeste à ciclovia.']],
 6:[[2,'saffron','Deixe a costa e retome a viagem na metrópole.']],
 8:[[0,'fuchsia','A travessia começa na praia ao sul de Fuchsia.'],
    [6,'cinnabar','Na ilha, suba até as ruínas no noroeste da cidade.']],
 9:[[5,'route-1','Suba pela trilha de terra até Viridian. O desvio para a Liga fica a oeste.']],
 10:[[0,'route-22','De Viridian, siga a oeste e atravesse o portão.']],
 15:[[0,'route-20','Volte à Rota 20. Desça às grutas entre Fuchsia e Cinnabar.']],
 16:[[0,'plant-bank','Chegue pela Rota 10. Desça o rio contornando a serra até a usina.']],
 17:[[0,'vermilion','Embarque para One Island, em Sevii. Do litoral, suba para o norte.']],
 18:[[0,'nugget','Volte a Kanto. Desça o rio a partir da Rota 24, a noroeste de Cerulean.']]
};
const directions=[
 'Ao norte de Pallet, a trilha curta de terra leva a Viridian. Depois do desvio, atravesse a floresta rumo a Pewter.',
 'Siga a leste pelo sopé da serra. Atravesse o Monte Lua e desça os terraços da Rota 4.',
 'Cruze a ponte ao norte e vire a leste até a casa no cabo. Na volta, a passagem sob Saffron liga as rotas 5 e 6 ao porto.',
 'Explore a caverna a leste do porto. A travessia do Túnel de Pedra começa em outro vale, a leste de Cerulean.',
 'Visite a Rota 7 a leste da cidade. De volta a Celadon, desça do cassino ao escritório no quarto subsolo.',
 'Da torre, siga para o sul pelos píeres. A estrada vira a oeste em direção a Fuchsia. Depois da ciclovia, volte ao ginásio.',
 'A Rota 15 sai de Fuchsia para leste, por dois caminhos em alturas diferentes. Em Saffron, suba até a diretoria da Silph.',
 'O Dojo e o ginásio são vizinhos no nordeste de Saffron. Cruze os jardins entre os edifícios.',
 'A partir da costa sul, vire a oeste entre as ilhas gêmeas. Procure a mansão em Cinnabar.',
 'Navegue para o norte até a enseada de Pallet. Volte ao ginásio de Viridian depois do duelo na Rota 22.',
 'Passe pelos postos de inspeção ao norte e cruze a montanha. A escadaria do Planalto Índigo leva à Liga.',
 'A segunda porta da Liga dá na sala de pedra de Bruno.',
 'Avance pelo interior da Liga até a terceira sala, entre pedras e velas.',
 'O corredor seguinte conduz ao salão vermelho de Lance, último membro da Elite.',
 'Atravesse a última porta para enfrentar o Campeão. O Hall da Fama vem logo depois.',
 'Entre pelas ilhas rochosas. Nas profundezas, as corredeiras passam entre blocos de gelo.',
 'A usina fica isolada na margem do rio. Atravesse as máquinas paradas até a saída.',
 'O vulcão adormecido fica em Sevii. Passe pelas fontes termais e alcance o cume sobre o mar.',
 'Entre na caverna pela margem do rio. Desça pelas galerias até a água escura do subsolo.',
 'A travessia termina numa praia distante. Passe pelos rochedos e siga até a clareira de capim alto.'
];
function itinerary(index){
 const trip=trips[index];
 if(!trip)return null;
 const events=Kanto.journey(index),stops=[];
 function stop(key,type,detail){
  const place=areas.get(key);
  stops.push({...place,type,detail:detail||place.hint});
 }
 stop(trip.from,'Partida');
 for(let pos=0;pos<=events.length;pos++){
  for(const [after,via,text] of byways[index]||[]){
   if(after===pos)stop(via,'Ligação',text);
  }
  if(pos===events.length)break;
  const key=stepKey(trip,events[pos]);
  const last=stops.at(-1);
  if(last.key===key&&last.type==='Trecho')last.end=pos+1;
  else{
   stop(key,'Trecho');
   Object.assign(stops.at(-1),{start:pos+1,end:pos+1});
  }
 }
 if(trip.to!==trip.boss&&stops.at(-1).key!==trip.to)stop(trip.to,'Chegada');
 stop(trip.boss,'Desafio',CAMPAIGN[index].boss+' · Nv. '+CAMPAIGN[index].level);
 return {description:directions[index],stops};
}
function destination(index){
 return areas.get(trips[index]?.to||'hall');
}
G.PJAtlas={locate,itinerary,destination};
})(window);
