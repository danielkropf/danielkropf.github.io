import {HZ,TARGETS,member} from '../domain.js';
import {FORMS} from '../catalog.js';
import {BIOMES,EVENTS} from '../campaign.js';
import {CYCLE,countsForCycle} from '../pacing.js';
import {describeCard} from '../cards.js';
import {stats} from '../stats.js';
import {btn,esc,fmt,formName,icon,single,specialMode,sprite} from './kit.js';
import {checkpoint} from './entry.js';

const pair=(...contents)=>'<div class="d-pair">'+contents.join('')+'</div>';
const primary=(action,label,glyph='')=>btn(action,label,{cls:'primary',glyph});
const confirm=(label,cls='primary')=>pair(btn('dismiss','Cancelar'),btn('approve',label,{cls}));
const actions=(...contents)=>'<div class="dialog-actions">'+contents.join('')+'</div>';
const feature=(id,text,egg=false)=>'<div class="d-feature">'+sprite(id,egg)+'<strong>'+text+'</strong></div>';
const label=(s,p)=>fmt(s.profile.partners.indexOf(p)+1)+' · '+formName(p.form);
const date=ms=>esc(new Date(ms).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}));
function summary(s,at) {
  const levels=s.profile.partners.map(p=>p.level);
  const lo=Math.min(...levels),hi=Math.max(...levels);
  return `<p class="d-summary">${esc(checkpoint(s))} · Nv. ${lo===hi?lo:lo+'–'+hi}
    · Ciclo ${fmt(s.profile.rebirths+1)}${at?'<br>'+date(at):''}</p>`;
}
function party(s,battle) {
  return '<div class="d-party">'+s.profile.partners.map(p=>{
    const f=stats(s,p),last=battle?.signals[p.id];
    return `<section class="d-member">
      ${sprite(p.form)}
      <div><strong>${label(s,p)} · Nv. ${fmt(p.level)}</strong>
        <p class="mini">${esc(f.special.name)} · ${fmt(Math.floor(s.run.energy[p.id]))}/${fmt(f.special.cost)}</p>
        ${last?'<p class="mini mint">'+esc(last.label)+'</p>':''}
      </div>
      ${pair(btn('target',esc(TARGETS[p.target]),{a:p.id,glyph:'aim',aria:'Mudar alvo, '+TARGETS[p.target]}),
        btn('auto',p.auto?'Automático':'Manual',{a:p.id,glyph:'lightning',aria:'Especial '+(p.auto?'automático':'manual')}))}
    </section>`;
  }).join('')+'</div>'+(battle?'<p class="mini">Ⅱ Trava · ◆ Marca · ● Corrosão · ↓ Lentidão · ↩ Reflexo ou revide · − Fraqueza</p>':'');
}
function compare(s) {
  return '<div class="d-lines">'+s.run.offer.choices.map(c=>{
    const p=member(s,c.pid),d=describeCard(s,c);
    return `<section>
      <h3>${esc(d.name)} · ${p?label(s,p):'Equipe'}</h3>
      <p>${esc(d.info||d.benefit)}${d.burst?' · '+esc(d.burst)+' por uma onda':''}</p>
      ${d.cost?'<p class="d-alert">'+esc(d.cost)+'</p>':''}
      <p class="mini">${esc(d.detail)}${d.tip?' · '+esc(d.tip):''}</p>
    </section>`;
  }).join('')+'</div>';
}
function upgrades(s) {
  return '<div class="d-lines">'+s.run.cards.slice().reverse().map(c=>{
    const p=member(s,c.pid);
    const d=describeCard(s,c);
    const active=s.phase==='battle'&&s.run.wave===c.wave+1;
    const timing=d.once||d.burst
      ? ' · '+(d.burst?esc(d.burst)+' · ':'')+(active?'<b class="d-active-card">Ativa agora</b>':'Só na onda '+fmt(c.wave+1)) : '';
    return `<section><h3>${esc(d.name)} · ${p?label(s,p):'Equipe'}</h3>
      <p class="d-summary">Onda ${fmt(c.wave)} · ${d.detail==='Cura imediata'?'Cura já aplicada':esc(d.info||d.benefit)}${timing}
        ${d.cost?'<span class="d-alert"> · '+esc(d.cost)+'</span>':''}</p></section>`;
  }).join('')+'</div>';
}
function options(prefs) {
  return actions(...Object.entries({text:'Texto maior',contrast:'Alto contraste',reduced:'Reduzir movimento'}).map(([id,text])=>
    btn('pref',`<span>${text}</span><strong>${prefs[id]?'Sim':'Não'}</strong>`,{a:id,pressed:prefs[id],cls:'d-mode'})));
}
function events({events,unlocked}) {
  return events.map(id=>`<section><h3>${esc(EVENTS[id].name)}</h3><p>${esc(EVENTS[id].text)}</p></section>`).join('')+
    unlocked.map(id=>BIOMES[id]?'<p>Bioma liberado · '+esc(BIOMES[id].name)+'</p>':
      feature(id,'Digiovo liberado · '+formName(id),true)).join('');
}
function evolutionPreview(s,p,next) {
  const from=stats(s,p);
  const to=stats(s,{...p,form:next,talents:{},equipped:0});
  const cd=f=>Math.round(f.cd*HZ)/HZ;
  const rows=[
    ['HP',from.hp,to.hp],['ATQ',from.attack,to.attack],
    ['Alcance',from.range,to.range],['Recarga',cd(from),cd(to),' s'],
  ];
  if(from.basico.forma==='area'&&to.basico.forma==='area')rows.push(['Raio',from.basico.raio,to.basico.raio]);
  const metrics=rows.map(([name,a,b,suffix=''])=>{
    const loss=name==='Recarga'?b>a:b<a;
    const tone=a===b?'':loss?'d-alert':'mint';
    return '<div><dt>'+name+'</dt><dd>'+fmt(a)+' → <b class="'+tone+'">'+fmt(b)+suffix+'</b></dd></div>';
  }).join('');
  const special=to.special;
  return feature(next,label(s,p)+' → '+formName(next))+
    '<dl class="d-compare">'+metrics+'</dl>'+
    '<p class="d-summary"><strong>'+esc(special.name)+'</strong> · '+esc(specialMode(special.kind))+' · '+fmt(special.cost)+' de energia</p>'+
    '<p>Nível '+fmt(p.level)+' mantido · '+fmt(p.points)+(p.points===1?' ponto livre':' pontos livres')+'<br>Primeiro especial equipado. Só regride ao renascer.</p>';
}
function checkpointNote(s) {
  return s?.phase==='battle'?'<p class="d-summary">Ao reabrir, a onda '+fmt(s.run.local)+' de '+esc(BIOMES[s.run.biome].name)+' recomeça.</p>':'';
}
const download=()=>btn('export','Exportar cópia',{glyph:'save'});
function content({s,prefs,storage,game},d) {
  const {kind,a,b}=d;
  switch(kind) {
    case 'options':return ['Opções',options(prefs)+
      (s&&storage&&!storage.failure?btn('erase','Apagar progresso local',{cls:'d-erase',attrs:'aria-haspopup="dialog"'}):'')];
    case 'erase':return ['Apagar progresso local?',
      '<p id="erase-warning">Você perderá a equipe, a coleção, a expedição e todo o progresso do DigiTD neste navegador.</p>'+
      '<p class="d-summary">A cópia de recuperação será apagada. As opções e a velocidade voltarão ao padrão.</p>'+
      '<p class="d-alert"><strong>Não é possível desfazer.</strong></p>'+
      confirm('Apagar progresso','destructive')];
    case 'team':return ['Mira e especiais',party(s,game?.battle)];
    case 'compare':return ['Comparar cartas',compare(s)];
    case 'cards':return ['Cartas da expedição',upgrades(s)];
    case 'save':return ['Salvamento',`${s?summary(s,storage?.record?.savedAt):''}
      ${storage?'<p>Perfil local deste navegador. Para mudar de dispositivo, transfira uma cópia.</p>':
        '<p class="d-alert">Sem gravação automática. Exporte uma cópia antes de fechar.</p>'}
      ${checkpointNote(s)}
      ${actions(s?download():'',btn('import','Importar cópia',{glyph:'redo'}))}`];
    case 'import':return ['Importar perfil?',summary(d.data)+(s?'<p>Esta cópia substituirá a equipe local e a expedição atual.</p>':'')+confirm('Importar')];
    case 'error':return ['Não foi possível abrir',`<p>${esc(d.message)}</p>`+primary('dismiss','Voltar')];
    case 'memory':return ['Sem gravação local','<p>O navegador não liberou um perfil gravável. Para manter o progresso, exporte uma cópia antes de fechar.</p>'+primary('dismiss','Entendi')];
    case 'recover':return ['Recuperar perfil?',`<p>O último salvamento não pôde ser lido. Cópia anterior disponível.</p>
      ${summary(d.prev.state,d.prev.savedAt)}${actions(primary('use-latest','Recuperar cópia'),btn('offline','Jogar sem gravar'))}`,true];
    case 'conflict':return ['Outra janela salvou',`<div><h3>Perfil salvo</h3>${summary(d.latest.state,d.latest.savedAt)}</div>
      <div><h3>Nesta janela</h3>${summary(s)}</div><p class="d-summary">Exporte esta janela para guardar as duas versões.</p>
      ${actions(primary('use-latest','Usar perfil salvo'),download(),btn('overwrite','Manter esta janela'))}`,true];
    case 'overwrite':return ['Substituir perfil salvo?','<p>O progresso da outra janela será substituído pelo desta janela.</p>'+confirm('Substituir','destructive')];
    case 'write-error':return ['Gravação interrompida','<p>Preserve seu progresso com uma cópia.</p>'+
      actions(download(),primary('retry','Tentar de novo'),btn('offline','Continuar sem gravar')),true];
    case 'end-trip': {
      const n=s.run.cleared,counts=countsForCycle(n);
      const xp=Object.values(s.run.stats).reduce((total,p)=>total+p.xp,0);
      const cycle=counts?(s.profile.cycle+1===CYCLE.mandatory?'Renasça antes da próxima expedição.':'Conta para o renascimento.'):
        'Não conta para o renascimento.';
      return ['Encerrar expedição?',
        '<p>'+(xp?'Você mantém '+fmt(xp)+' XP e volta à base':'Você volta à base')+' sem bônus de vitória.</p>'+
        '<p>'+fmt(n)+(n===1?' onda vencida. ':' ondas vencidas. ')+cycle+'</p>'+
        '<p class="d-alert">Esta expedição não poderá ser retomada.</p>'+confirm('Encerrar','destructive')];
    }
    case 'exit':return ['Voltar ao menu?',checkpointNote(s)+confirm('Ir ao menu')];
    case 'refund':return ['Redistribuir pontos?',feature(member(s,a).form,label(s,member(s,a)))+
      '<p>Todos os pontos deste parceiro ficarão livres.</p>'+confirm('Redistribuir')];
    case 'global-refund':return ['Redistribuir talentos globais?','<p>Todos os pontos globais ficarão livres.</p>'+confirm('Redistribuir')];
    case 'evolve':return ['Evoluir?',evolutionPreview(s,member(s,a),b)+confirm('Evoluir')];
    case 'rebirth':return ['Renascer juntos?','<p>Os cinco voltam ao nível 1 com os Digiovos escolhidos. O ciclo e os KP recomeçam. Os pontos investidos ficam livres.</p>'+
      '<p>A equipe mantém história, coleção, biomas e talentos globais. Esta decisão é permanente.</p>'+confirm('Renascer')];
    case 'notice':return ['Na base',events(s.notice)+primary('dismiss','Continuar')];
    default:throw Error('Diálogo inválido');
  }
}
function pause(s) {
  const r=s.run,region=BIOMES[r.biome];
  const step=region.name+' · '+r.local+'/'+region.waves+' · Onda geral '+fmt(r.wave);
  const last=s.profile.cycle===CYCLE.mandatory-1&&countsForCycle(r.cleared);
  const detail=last?'Ao voltar à base, renasça para partir de novo.':
    r.paths.length?BIOMES[r.paths[0]].name+' · '+BIOMES[r.paths[0]].description:region.description;
  const item=(name,label,glyph,aria=label)=>btn(name,'<span>'+label+'</span>',{glyph,aria});
  return `<section class="d-pause">
    <header>${icon('pause')}<h2 tabindex="-1" id="dialog-title">Em pausa</h2><p>${step}</p></header>
    ${primary('resume','Retomar','play')}
    <div class="d-shortcuts">
      ${item('team','Equipe','team','Equipe, mira e especiais')}
      ${item('album','Coleção','book')}
      ${item('save','Salvar','save','Salvamento')}
      ${item('options','Opções','options')}
    </div>
    <div class="d-leave">
      ${s.run.cards.length?btn('cards','Cartas',{glyph:'list',aria:'Cartas da expedição'}):''}
      ${btn('menu','Menu',{glyph:'home',aria:'Menu inicial'})}
    </div>
    <p>${esc(detail)}</p>
    ${s.phase==='battle'?'<p>Voltar ao menu reinicia a onda.</p>':''}
    ${btn('end-trip','Encerrar expedição',{cls:'d-end',attrs:'aria-haspopup="dialog"'})}
  </section>`;
}
export function dialog(ctx,d) {
  if(d.kind==='pause')return pause(ctx.s);
  const [title,body,required]=content(ctx,d);
  return `<div class="dialog-inner"><header><h2 tabindex="-1" id="dialog-title">${title}</h2>
    ${required?'':single('dismiss',d.parent?'Voltar':'Fechar',d.parent?'back':'close')}</header>
    ${body}${d.message&&d.kind!=='error'?'<p class="d-alert" role="alert">'+esc(d.message)+'</p>':''}
    </div>`;
}
