export const W=360,H=640,WALL=500,ALLY_Y=530,BASE_HP=450;
export const STAGES=['Bebê I','Bebê II','Criança','Adulto','Perfeito','Mega'];
export const LEVELS=[2,4,7,11,16];
export const slug=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const lines=[
['Botamon Koromon Agumon Greymon MetalGreymon WarGreymon','Acid Bubbles|Foam|Pepper Breath|Mega Flame|Giga Destroyer|Terra Force','Fogo e área','#ff934e',1,[1.15,1.1,1.2,1.65,2.1,2.6],[200,215,240,270,300,340],[12,16,24,38,52,72]],
['Punimon Tsunomon Gabumon Garurumon WereGarurumon MetalGarurumon','Bubble Blow|Bubble Blow|Blue Blaster|Fox Fire|Wolf Claw|Cocytus Breath','Lentidão e controle','#82dfff',.87,[.9,.9,1.05,1.15,1.3,1.6],[220,230,250,280,295,330],[.15,.18,.22,.3,.35,.45]],
['Nyokimon Yokomon Biyomon Birdramon Garudamon Phoenixmon','Seed Shot|Bubble Blow|Spiral Twister|Meteor Wing|Wing Blade|Starlight Explosion','Cadência e multialvo','#ff9cc6',.65,[.68,.65,.72,.9,1,1.5],[210,225,260,290,310,345],[1,1,2,2,3,3]],
['Pabumon Motimon Tentomon Kabuterimon MegaKabuterimon HerculesKabuterimon','Acid Bubbles|Bubble Blow|Super Shocker|Electro Shocker|Horn Buster|Giga Blaster','Corrente elétrica','#fce271',.8,[1.05,1.05,1.15,1.35,1.55,1.8],[210,225,250,260,295,330],[1,2,2,3,4,5]],
['Yuramon Tanemon Palmon Togemon Lillymon Rosemon','Bubble Blow|Bubble Blow|Poison Ivy|Needle Spray|Flower Cannon|Thorn Whip','Veneno e controle','#89e8a5',.72,[1.1,1.08,1.3,1.45,1.65,1.9],[195,210,235,260,290,320],[.2,.3,.55,.65,.75,.95]],
['Pichimon Bukamon Gomamon Ikkakumon Zudomon Vikemon',"Bubble Blow|Bubble Blow|Marching Fishes|Harpoon Torpedo|Vulcan’s Hammer|Arctic Blizzard",'Repulsão e área','#77caff',.9,[1.18,1.1,1.3,1.55,1.7,2.1],[200,215,240,265,300,330],[5,7,12,18,24,32]],
['Poyomon Tokomon Patamon Angemon MagnaAngemon Seraphimon',"Bubble Blow|Bubble Blow|Boom Bubble|Hand of Fate|Heaven’s Gate|Strike of Seven Stars",'Alcance e perfuração','#ffe8ab',1.14,[1.5,1.4,1.55,1.7,2,2.3],[275,295,320,350,400,460],[1,1,1,2,3,5]],
['YukimiBotamon Nyaromon Salamon Gatomon Angewomon Ophanimon','Bubble Blow|Bubble Blow|Puppy Howling|Lightning Paw|Celestial Arrow|Eden’s Javelin','Alvo único e vulnerabilidade','#f2caff',.78,[.88,.85,.85,.72,1.2,1.4],[210,225,240,190,345,405],[0,0,.08,.12,.18,.25]]
];
export const LINES=lines.map(([forms,skills,role,color,mult,cd,range,effect],id)=>({id,forms:forms.split(' '),skills:skills.split('|'),role,color,mult,cd,range,effect}));
const raw=[
['Kuramon',12,0,48,4,1.15,10,6,'straight','Glare Eye'],['Zurumon',18,.08,32,5,1.5,12,7,'zig','Poison Bubbles'],['Mokumon',10,0,57,3,.9,8,5,'sine','Smoke'],
['Tsumemon',24,.05,64,6,.85,10,9,'stop','Nail Scratch'],['Pagumon',34,.1,40,7,1.15,14,11,'bounce','Poison Bubbles'],['DemiMeramon',28,.03,47,10,1.6,18,10,'step','Small Flame Shot'],
['Impmon',48,.08,57,10,.95,20,15,'quickzig','Badaboom'],['DemiDevimon',42,.02,69,8,.7,18,14,'flutter','Demi Dart'],['BlackAgumon',74,.18,40,15,1.45,25,19,'heavy','Pepper Breath'],
['Devimon',120,.14,52,21,1.3,42,30,'diagonal','Touch of Evil'],['Ogremon',160,.25,39,29,1.8,18,37,'stomp','Pummel Whack'],['DarkTyrannomon',190,.23,33,34,2.2,30,42,'accelerate','Fire Blast'],
['Myotismon',255,.2,45,30,1.5,115,65,'ranger','Crimson Lightning'],['SkullGreymon',410,.34,28,48,2.7,32,90,'bonewalk','Bone Crush'],['LadyDevimon',230,.12,66,25,1.05,45,59,'swoop','Darkness Wave'],
['Piedmon',650,.23,55,60,1.8,48,150,'lane','Trump Sword'],['Machinedramon',1100,.42,25,90,3.4,120,225,'tank','Giga Cannon'],['VenomMyotismon',880,.34,36,80,2.65,30,190,'rush','Venom Infusion']
];
export const ENEMIES=raw.map(([name,hp,def,speed,damage,cd,range,xp,move,skill],id)=>({id,name,hp,def,speed,damage,cd,range,xp,move,skill,stage:Math.floor(id/3)}));
export function stats(a){
const l=LINES[a.line],s=a.stage,u=a.up;
return {damage:[16,34,60,115,220,410][s]*l.mult*(1+.035*(a.level-1))*1.18**u.damage,cd:Math.max(.32,l.cd[s]*.88**u.cd),range:Math.min(500,l.range[s]*1.1**u.range),effect:l.effect[s]*(1+.2*u.talent),color:l.color,name:l.forms[s],skill:l.skills[s]};
}
export const REQUIRED_XP=l=>18+8*(l-1);
