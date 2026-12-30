import {FORMS} from '../catalog.js';
import {brief,FORMATION} from '../rules.js';
import {clamp} from '../domain.js';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const specialMode=kind=>kind==='heal'?'Cura da equipe':FORMATION[kind];
export const pattern=m=>m.forma==='rajada'?m.n+' pulsos no alvo':m.forma==='estrelas'?m.n+' pulsos em rodízio':
  FORMATION[m.forma]+(m.n>1?' · até '+m.n:'');
export const triggers=m=>m.regras.map(r=>brief(r,false)).join(' • ');
export const icon=name=>DigiArt.icon(name);
export const sky='<canvas class="v-sky" data-sky aria-hidden="true"></canvas>';
export const logo=()=>DigiArt.marca();
const number=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});
export const fmt=n=>number.format(n);
export const pct=(value,max)=>clamp(max?100*value/max:0,0,100).toFixed(2)+'%';
export const formName=id=>esc(FORMS[id]?.name||'???').replace(/([a-z])([A-Z])/g,'$1<wbr>$2');
export const asset=(id,egg=false)=>'assets/'+(egg?'eggs':'sprites')+'/'+id+'.png';
export const sprite=(id,egg=false,cls='')=>`<img alt="" draggable="false" class="art ${esc(cls)}" src="${esc(asset(id,egg))}">`;
export const act=(action,a='',b='')=>`data-act="${esc(action)}" data-a="${esc(a)}" data-b="${esc(b)}"`;
export function btn(action,label,{a='',b='',glyph='',cls='',aria='',disabled=false,pressed,attrs=''}={}) {
  return `<button type="button" class="btn ${esc(cls)}" ${act(action,a,b)}${aria?' aria-label="'+esc(aria)+'"':''}${disabled?' disabled':''}${pressed!==undefined?' aria-pressed="'+!!pressed+'"':''} ${attrs}>${icon(glyph)}${label}</button>`;
}
export const single=(action,aria,glyph,a='',b='')=>btn(action,'',{a,b,glyph,aria,cls:'v-icon'});
export const bar=(v,max,kind='xp')=>`<span class="v-bar ${esc(kind)}" aria-hidden="true"><i style="width:${pct(v,max)}"></i></span>`;
export const head=(title,back='back',extra='')=>`<header class="v-head">${single(back,'Voltar','back')}<h1>${title}</h1><div class="row">${extra}</div></header>`;
