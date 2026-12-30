// Instantâneo dos dados de design e dos IDs de arte do projeto.
// Atributos e custos desta bancada podem mudar após os playtests.
const partners = [
  ["botamon","Botamon","botamon",0,0,"area","Acid Bubbles","Fogo e área","#ff934e","Vacina","Fogo",95,17,1.15,200,22,["koromon"]],
  ["koromon","Koromon","botamon",0,1,"area","Foam","Fogo e área","#ff934e","Vacina","Fogo",125,23,1.1,215,23,["agumon"]],
  ["agumon","Agumon","botamon",0,2,"area","Pepper Breath","Fogo e área","#ff934e","Vacina","Fogo",170,36,1.05,240,24,["greymon","darktyrannomon"]],
  ["greymon","Greymon","botamon",0,3,"area","Mega Flame","Fogo e área","#ff934e","Vacina","Fogo",245,57,1.44,270,38,["metalgreymon"]],
  ["metalgreymon","MetalGreymon","botamon",0,4,"area","Giga Destroyer","Fogo e área","#ff934e","Vacina","Fogo",340,84,1.84,300,52,["wargreymon"]],
  ["wargreymon","WarGreymon","botamon",0,5,"area","Terra Force","Fogo e área","#ff934e","Vacina","Fogo",475,126,2.27,340,72,[]],
  ["punimon","Punimon","punimon",1,0,"slow","Bubble Blow","Lentidão e controle","#82dfff","Dados","Gelo",98,12,0.9,220,0.15,["tsunomon"]],
  ["tsunomon","Tsunomon","punimon",1,1,"slow","Bubble Blow","Lentidão e controle","#82dfff","Dados","Gelo",128,20,0.9,230,0.18,["gabumon"]],
  ["gabumon","Gabumon","punimon",1,2,"slow","Blue Blaster","Lentidão e controle","#82dfff","Dados","Gelo",173,31,1,250,0.22,["garurumon","ogremon"]],
  ["garurumon","Garurumon","punimon",1,3,"slow","Fox Fire","Lentidão e controle","#82dfff","Dados","Gelo",248,50,1.09,280,0.3,["weregarurumon"]],
  ["weregarurumon","WereGarurumon","punimon",1,4,"slow","Wolf Claw","Lentidão e controle","#82dfff","Dados","Gelo",343,73,1.23,295,0.35,["metalgarurumon"]],
  ["metalgarurumon","MetalGarurumon","punimon",1,5,"slow","Cocytus Breath","Lentidão e controle","#82dfff","Dados","Gelo",478,110,1.52,330,0.45,[]],
  ["nyokimon","Nyokimon","nyokimon",2,0,"multi","Seed Shot","Cadência alta","#ff9cc6","Dados","Vento",101,10,0.77,210,1,["yokomon"]],
  ["yokomon","Yokomon","nyokimon",2,1,"multi","Bubble Blow","Cadência alta","#ff9cc6","Dados","Vento",131,15,0.65,225,1,["biyomon"]],
  ["biyomon","Biyomon","nyokimon",2,2,"multi","Spiral Twister","Cadência e multialvo","#ff9cc6","Dados","Vento",176,23,1.09,260,2,["birdramon"]],
  ["birdramon","Birdramon","nyokimon",2,3,"multi","Meteor Wing","Cadência e multialvo","#ff9cc6","Dados","Vento",251,37,1.36,290,2,["garudamon"]],
  ["garudamon","Garudamon","nyokimon",2,4,"multi","Wing Blade","Cadência e multialvo","#ff9cc6","Dados","Vento",346,55,1.51,310,3,["phoenixmon"]],
  ["phoenixmon","Phoenixmon","nyokimon",2,5,"multi","Starlight Explosion","Cadência e multialvo","#ff9cc6","Dados","Vento",481,82,2.27,345,3,[]],
  ["pabumon","Pabumon","pabumon",3,0,"chain","Acid Bubbles","Alvo único","#fce271","Vacina","Eletricidade",104,12,1.05,210,1,["motimon"]],
  ["motimon","Motimon","pabumon",3,1,"chain","Bubble Blow","Corrente elétrica","#fce271","Vacina","Eletricidade",134,18,1.05,225,2,["tentomon"]],
  ["tentomon","Tentomon","pabumon",3,2,"chain","Super Shocker","Corrente elétrica","#fce271","Vacina","Eletricidade",179,29,1.15,250,2,["kabuterimon"]],
  ["kabuterimon","Kabuterimon","pabumon",3,3,"chain","Electro Shocker","Corrente elétrica","#fce271","Vacina","Eletricidade",254,46,1.35,260,3,["megakabuterimon"]],
  ["megakabuterimon","MegaKabuterimon","pabumon",3,4,"chain","Horn Buster","Corrente elétrica","#fce271","Vacina","Eletricidade",349,67,1.55,295,4,["herculeskabuterimon"]],
  ["herculeskabuterimon","HerculesKabuterimon","pabumon",3,5,"chain","Giga Blaster","Corrente elétrica","#fce271","Vacina","Eletricidade",484,101,1.8,330,5,[]],
  ["yuramon","Yuramon","yuramon",4,0,"poison","Bubble Blow","Veneno contínuo","#89e8a5","Dados","Natureza",107,11,1.1,195,0.2,["tanemon"]],
  ["tanemon","Tanemon","yuramon",4,1,"poison","Bubble Blow","Veneno contínuo","#89e8a5","Dados","Natureza",137,17,1.08,210,0.3,["palmon"]],
  ["palmon","Palmon","yuramon",4,2,"poison","Poison Ivy","Veneno contínuo","#89e8a5","Dados","Natureza",182,26,1.3,235,0.55,["togemon"]],
  ["togemon","Togemon","yuramon",4,3,"poison","Needle Spray","Veneno contínuo","#89e8a5","Dados","Natureza",257,41,1.45,260,0.65,["lillymon"]],
  ["lillymon","Lillymon","yuramon",4,4,"poison","Flower Cannon","Veneno contínuo","#89e8a5","Dados","Natureza",352,60,1.65,290,0.75,["rosemon"]],
  ["rosemon","Rosemon","yuramon",4,5,"poison","Thorn Whip","Veneno contínuo","#89e8a5","Dados","Natureza",487,91,1.9,320,0.95,[]],
  ["pichimon","Pichimon","pichimon",5,0,"push","Bubble Blow","Repulsão e área","#77caff","Dados","Água",110,14,1.18,200,5,["bukamon"]],
  ["bukamon","Bukamon","pichimon",5,1,"push","Bubble Blow","Repulsão e área","#77caff","Dados","Água",140,21,1.1,215,7,["gomamon"]],
  ["gomamon","Gomamon","pichimon",5,2,"push","Marching Fishes","Repulsão e área","#77caff","Dados","Água",185,32,1.3,240,12,["ikkakumon"]],
  ["ikkakumon","Ikkakumon","pichimon",5,3,"push","Harpoon Torpedo","Repulsão e área","#77caff","Dados","Água",260,51,1.55,265,18,["zudomon"]],
  ["zudomon","Zudomon","pichimon",5,4,"push","Vulcan’s Hammer","Repulsão e área","#77caff","Dados","Água",355,76,1.7,300,24,["vikemon"]],
  ["vikemon","Vikemon","pichimon",5,5,"push","Arctic Blizzard","Repulsão e área","#77caff","Dados","Água",490,113,2.1,330,32,[]],
  ["poyomon","Poyomon","poyomon",6,0,"pierce","Bubble Blow","Alcance e perfuração","#ffe8ab","Vacina","Luz",113,17,1.5,275,1,["tokomon"]],
  ["tokomon","Tokomon","poyomon",6,1,"pierce","Bubble Blow","Alcance e perfuração","#ffe8ab","Vacina","Luz",143,26,1.4,295,1,["patamon"]],
  ["patamon","Patamon","poyomon",6,2,"pierce","Boom Bubble","Alcance e perfuração","#ffe8ab","Vacina","Luz",188,41,1.55,320,1,["angemon"]],
  ["angemon","Angemon","poyomon",6,3,"pierce","Hand of Fate","Alcance e perfuração","#ffe8ab","Vacina","Luz",263,65,1.7,350,2,["magnaangemon"]],
  ["magnaangemon","MagnaAngemon","poyomon",6,4,"pierce","Heaven’s Gate","Alcance e perfuração","#ffe8ab","Vacina","Luz",358,96,2,400,3,["seraphimon"]],
  ["seraphimon","Seraphimon","poyomon",6,5,"pierce","Strike of Seven Stars","Alcance e perfuração","#ffe8ab","Vacina","Luz",493,144,2.3,460,5,[]],
  ["yukimibotamon","YukimiBotamon","yukimibotamon",7,0,"heal","Bubble Blow","Alvo único e cura","#f2caff","Vacina","Luz",116,12,0.88,210,0.08,["nyaromon"]],
  ["nyaromon","Nyaromon","yukimibotamon",7,1,"heal","Bubble Blow","Alvo único e cura","#f2caff","Vacina","Luz",146,18,0.85,225,0.08,["salamon"]],
  ["salamon","Salamon","yukimibotamon",7,2,"heal","Puppy Howling","Alvo único e cura","#f2caff","Vacina","Luz",191,28,0.85,240,0.08,["gatomon"]],
  ["gatomon","Gatomon","yukimibotamon",7,3,"heal","Lightning Paw","Alvo único e cura","#f2caff","Vacina","Luz",266,44,0.72,190,0.12,["angewomon"]],
  ["angewomon","Angewomon","yukimibotamon",7,4,"heal","Celestial Arrow","Alvo único e cura","#f2caff","Vacina","Luz",361,66,1.2,345,0.18,["ophanimon"]],
  ["ophanimon","Ophanimon","yukimibotamon",7,5,"heal","Eden’s Javelin","Alvo único e cura","#f2caff","Vacina","Luz",496,98,1.4,405,0.25,[]],
  ["darktyrannomon","DarkTyrannomon","botamon",0,3,"area","Fire Blast","Fogo e área","#ff934e","Vírus","Fogo",275,63,1.66,270,38,["metalgreymon"]],
  ["ogremon","Ogremon","punimon",1,3,"slow","Pummel Whack","Lentidão e controle","#82dfff","Vírus","Gelo",278,56,1.26,280,0.3,["weregarurumon"]]
];
const specials = [
  ['Sol nascente', 'area', 90, 13, 2.55],
  ['Névoa polar', 'slow', 74, 12, 2.10],
  ['Corte de vento', 'burst', 78, 9, 4.30],
  ['Tempestade', 'chain', 102, 13, 2.65],
  ['Esporos', 'poison', 84, 12, 2.8],
  ['Maré alta', 'push', 96, 14, 2.35],
  ['Raio celeste', 'pierce', 100, 16, 3.10],
  ['Luz vital', 'heal', 108, 9, 1.65],
];
export const FORMS = Object.fromEntries(partners.map(row=>{
  const [id,name,egg,line,stage,kind,skill,role,color,type,element,hp,attack,cd,range,effect,next]=row;
  const [label,mode,cost,charge,power]=specials[line];
  const alternate=id==='ogremon'||id==='darktyrannomon';
  const special={
    name:alternate ? (line ? 'Impacto glacial':'Brasa negra') : label,
    kind:alternate?'burst':mode, cost:cost+stage*2+(alternate?8:0),
    charge:charge+stage, power:alternate?4.6:Math.round(power*(1+.045*stage)*100)/100
  };
  return [id,Object.freeze({id,name,egg,line,stage,kind,skill,role,color,type,element,hp,attack,cd,range,effect,
    next:Object.freeze(next),special:Object.freeze(special)})];
}));
Object.freeze(FORMS);
export const EGGS=Object.freeze(Object.values(FORMS).filter(f=>!f.stage).map(f=>f.id));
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
