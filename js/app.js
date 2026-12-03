// Interfaz del simulador: pasos "Planificación" (subir Excel), "Tu avance", "Ramos" y "Horarios".
import {parseWorkbook} from './parser.js';
import {MALLA,BY_ID,prereqIds,prereqText} from './malla.js';
import {buildOffer,available,enumerate,feasible,recommend,metrics} from './horarios.js';
import {readXlsx} from './xlsx.js';
{
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DN=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'], DS=['Lun','Mar','Mié','Jue','Vie','Sáb'];
const store={get(k,d){try{const v=localStorage.getItem('sim2-'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('sim2-'+k,JSON.stringify(v))}catch(e){}}};
const fmtT=t=>t.slice(0,2)+':'+t.slice(2);
const perName=k=>{const m=String(k).match(/^(\d{4})([1-3])0$/);return m?`${m[1]} · ${m[2]==='1'?'1er':m[2]==='2'?'2do':'3er'} semestre`:k;};

let SETS={};            // periodo → {key,files:[],blocks:[]}
let approved=new Set(store.get('ap',MALLA.filter(r=>r.sem<=2&&r.area!=='x').map(r=>r.id)));
let maxCr=store.get('cr',30), perKey=store.get('per',null), chosen=store.get('sel',null);
let data=null, AV=[], RES=null, view={sort:'free',free:[],gaps:'any',jor:'all',shown:40,selKey:null,variant:0,explore:false,onlyGood:true};
const save=()=>{store.set('ap',[...approved]);store.set('cr',maxCr);store.set('per',perKey);store.set('sel',chosen);};

// las planificaciones subidas se guardan en este navegador para no tener que subirlas en cada visita
const K=['name','nrc','parent','type','label','secN','doc','sheet','secCol','grid','d','start','end','fmt'];
function saveSets(){ store.set('sets',Object.values(SETS).map(s=>({key:s.key,files:s.files,blocks:s.blocks.map(b=>K.map(k=>b[k]))}))); }
function restoreSets(){ for(const s of store.get('sets',[])) SETS[s.key]={key:s.key,files:s.files,blocks:s.blocks.map(a=>Object.fromEntries(K.map((k,i)=>[k,a[i]])))}; }
function addBlocks(key,file,blocks){
  const s=SETS[key]??={key,files:[],blocks:[]}; if(!s.files.includes(file)) s.files.push(file);
  const seen=new Set(s.blocks.map(b=>[b.sheet,b.nrc,b.name,b.d,b.start,b.label].join('|')));
  for(const b of blocks){ const k=[b.sheet,b.nrc,b.name,b.d,b.start,b.label].join('|'); if(!seen.has(k)){ seen.add(k); s.blocks.push(b);} }
}
function pickDefault(){
  const keys=Object.keys(SETS).sort().reverse();
  const linked=keys.find(k=>SETS[k].blocks.some(b=>b.parent));
  return linked||keys[0];
}
function loadPeriod(){
  if(!Object.keys(SETS).length){ data=null; AV=[]; RES=null; return; }
  if(!SETS[perKey]) perKey=pickDefault();
  data=buildOffer(SETS[perKey].blocks);
  AV=available(approved,data.offer);
  const valid=new Set(AV.filter(a=>a.opts.length).map(a=>a.id));
  if(chosen) chosen=chosen.filter(id=>valid.has(id));
  if(!chosen||!chosen.length) chosen=recommend(AV,maxCr);
  RES=null; view={...view,free:[],gaps:'any',jor:'all',shown:40,selKey:null,variant:0,explore:false};
}

// ---------- malla ----------
const stateOf=r=>approved.has(r.id)?'ap':prereqIds(r).every(p=>approved.has(p))?'av':'lock';
function renderMalla(){
  $('#malla').innerHTML=[...Array(11)].map((_,i)=>i+1).map(s=>`<div class="sem"><h3>Semestre ${s}</h3>${MALLA.filter(r=>r.sem===s).map(r=>{const st=stateOf(r);
    return `<button class="card ${r.area} ${st}" data-id="${r.id}" aria-pressed="${st==='ap'}"><small>${esc(r.cod||'—')}</small>${esc(r.nom)}<span class="st">${st==='ap'?'Aprobado':st==='av'?'Disponible':'Bloqueado'}</span><span class="cr">${r.cr} SCT</span></button>`}).join('')}</div>`).join('');
  const crAp=MALLA.filter(r=>approved.has(r.id)).reduce((s,r)=>s+r.cr,0), crT=MALLA.reduce((s,r)=>s+r.cr,0);
  $('#stats').innerHTML=`<div><b class="stat">${approved.size}</b><span>ramos aprobados</span></div><div><b class="stat">${crAp}<small style="font-size:16px;color:var(--mut)"> / ${crT}</small></b><span>créditos SCT</span></div><div><b class="stat">${MALLA.filter(r=>stateOf(r)==='av').length}</b><span>ramos disponibles para tomar</span></div>`;
}
function showInfo(id){
  const r=BY_ID[id]; const pre=new Set(Array.isArray(r.pre)?r.pre:[]); const dep=MALLA.filter(x=>Array.isArray(x.pre)&&x.pre.includes(id)).map(x=>x.id);
  document.querySelectorAll('.card').forEach(c=>{const i=+c.dataset.id;c.classList.toggle('hl-pre',pre.has(i));c.classList.toggle('hl-dep',dep.includes(i));});
  const n=data?.offer[id]?.length||0;
  $('#info').innerHTML=`<b>${esc(r.nom)}</b> · ${r.cr} SCT · Prerrequisitos: ${esc(prereqText(r))}${dep.length?` · Desbloquea: ${esc(dep.map(i=>BY_ID[i].nom).join(', '))}`:''} ${data?` · ${n?`${n} ${n>1?'opciones':'opción'} de inscripción en ${esc(perName(perKey))}`:`No se dicta en ${esc(perName(perKey))}`}`:''}`;
}
const changedAvance=()=>{chosen=null;save();loadPeriod();renderMalla();};
$('#malla').addEventListener('click',e=>{const c=e.target.closest('.card');if(!c)return;const id=+c.dataset.id;approved.has(id)?approved.delete(id):approved.add(id);changedAvance();showInfo(id);});
$('#malla').addEventListener('mouseover',e=>{const c=e.target.closest('.card');if(c)showInfo(+c.dataset.id);});
$('#malla').addEventListener('focusin',e=>{const c=e.target.closest('.card');if(c)showInfo(+c.dataset.id);});
$('#upto').innerHTML+=[...Array(10)].map((_,i)=>`<option value="${i+1}">${i+1}° semestre</option>`).join('');
$('#upto').addEventListener('change',e=>{const v=+e.target.value;if(!v)return;approved=new Set(MALLA.filter(r=>r.sem<=v&&r.area!=='x').map(r=>r.id));e.target.value='';changedAvance();});
$('#clear').addEventListener('click',()=>{approved=new Set();changedAvance();});

// ---------- ramos ----------
function selectedRamos(){ return AV.filter(a=>chosen.includes(a.id)); }
const GATE='<div class="gate"><h3>Primero sube el Excel de planificación</h3><p>Sin el Excel del semestre no sé qué secciones y horarios hay.</p><a class="btn" href="#planificacion" style="display:inline-flex;align-items:center;text-decoration:none">Ir a subir el Excel</a></div>';
function renderRamos(){
  $('#ramosGate').innerHTML=data?'':GATE; $('#ramosBody').hidden=!data; if(!data) return;
  const keys=Object.keys(SETS).sort().reverse();
  $('#per').innerHTML=keys.map(k=>`<option value="${esc(k)}"${k===perKey?' selected':''}>${esc(perName(k))} — ${esc(SETS[k].files.join(', '))}</option>`).join('');
  const linked=SETS[perKey].blocks.some(b=>b.parent);
  $('#perNote').textContent=linked?'Este Excel trae los NRC ligados (cátedra ↔ laboratorio/ayudantía): se respetan tal cual.':'Este Excel no trae el NRC de la cátedra en cada laboratorio: se ligan por número de sección.';
  $('#cr').value=maxCr;$('#crOut').textContent=maxCr;
  const sel=selectedRamos(), cr=sel.reduce((s,r)=>s+r.cr,0);
  $('#ramosList').innerHTML=AV.length?AV.map(r=>{const no=!r.opts.length,on=chosen.includes(r.id);
    return `<label class="ramo${no?' off':''}"><input type="checkbox" data-id="${r.id}"${on?' checked':''}${no?' disabled':''}><div><b>${esc(r.nom)}</b><span class="tag">${r.cr} SCT</span><span class="tag">Sem. ${r.sem}</span>
      <div class="why">${no?'No se dicta en esta planificación':esc(r.why.join(' · ')||'opcional')+` · ${r.opts.length} ${r.opts.length>1?'opciones':'opción'} de inscripción`}</div></div></label>`}).join('')
    :'<div class="empty">No hay ramos disponibles. Revisa tu avance en el paso 2.</div>';
  // contador en vivo
  const e=sel.length?enumerate(sel,{cap:0,nodeLimit:2e6}):{total:0};
  const over=cr>maxCr;
  let html=`<div><span class="big">${e.total.toLocaleString('es-CL')}${e.truncated?'+':''}</span> <span>horario${e.total===1?'':'s'} posible${e.total===1?'':'s'} sin topes</span><div style="font-size:14px;opacity:.8">${sel.length} ramos · ${cr} SCT${over?` · supera tu máximo de ${maxCr} SCT`:''}</div></div>`;
  if(sel.length&&!e.total){
    const fixes=sel.map(r=>({r,ok:feasible(sel.filter(x=>x!==r))})).filter(x=>x.ok);
    html+=`<div class="hint">Estos ramos no calzan juntos.${fixes.length?' Si sacas uno de estos, sí hay horarios: '+fixes.map(x=>`<button data-drop="${x.r.id}">Sacar ${esc(x.r.nom)}</button>`).join(''):' Prueba sacando más de uno.'}</div>`;
  }
  $('#count').innerHTML=html; $('#count').classList.toggle('zero',!!sel.length&&!e.total);
}
$('#ramosList').addEventListener('change',e=>{const id=+e.target.dataset.id;chosen=e.target.checked?[...chosen,id]:chosen.filter(x=>x!==id);RES=null;save();renderRamos();});
$('#count').addEventListener('click',e=>{const b=e.target.closest('[data-drop]');if(!b)return;chosen=chosen.filter(x=>x!==+b.dataset.drop);RES=null;save();renderRamos();});
$('#reco').addEventListener('click',()=>{chosen=recommend(AV,maxCr);RES=null;save();renderRamos();});
$('#cr').addEventListener('input',e=>{maxCr=+e.target.value;$('#crOut').textContent=maxCr;});
$('#cr').addEventListener('change',()=>{save();renderRamos();});
$('#per').addEventListener('change',e=>{perKey=e.target.value;save();loadPeriod();renderRamos();renderMalla();renderLoaded();});

// ---------- horarios: síntesis en 3 capas ----------
// 1) combinaciones con la misma semana (mismos bloques) = una "semana" con variantes de NRC/docente
// 2) se marcan las semanas que son peores en todo que otra (dominadas)
// 3) destacados por objetivo + grupos por día libre; la lista completa queda como último nivel
const tStart=i=>fmtT(data.times[Math.round(i)].slice(0,4)), tEnd=i=>fmtT(data.times[Math.round(i)].slice(5));
const dayList=ds=>{const n=ds.map(d=>DN[d].toLowerCase());return n.length===1?n[0]:n.slice(0,-1).join(', ')+' y '+n[n.length-1];};
const freeLabel=ds=>!ds.length?'Clases los 5 días':(ds.length===1?DN[ds[0]]+' libre':dayList(ds).replace(/^./,c=>c.toUpperCase())+' libres');
const crit=g=>[-g.m.freeDays.length,g.m.gaps,g.m.avgEnd,-g.m.avgStart,g.m.spread];
const better=(a,b)=>a.m.gaps-b.m.gaps||a.m.spread-b.m.spread||a.m.avgEnd-b.m.avgEnd;
const GOALS=[
  ['free','Más días libres',(a,b)=>b.m.freeDays.length-a.m.freeDays.length||better(a,b),g=>g.m.freeDays.length?`Te deja ${g.m.freeDays.length>1?'libres el':'libre el'} ${dayList(g.m.freeDays)}`:'Ningún horario deja un día libre'],
  ['even','Carga más pareja',(a,b)=>a.m.spread-b.m.spread||better(a,b),g=>{const l=g.m.loads.filter(x=>x);return `Entre ${Math.min(...l)} y ${Math.max(...l)} módulos cada día con clases`;}],
  ['gaps','Menos ventanas',(a,b)=>a.m.gaps-b.m.gaps||b.m.freeDays.length-a.m.freeDays.length||a.m.avgEnd-b.m.avgEnd,g=>g.m.gaps?`Solo ${g.m.gaps} módulo${g.m.gaps>1?'s':''} perdido${g.m.gaps>1?'s':''} entre clases`:'Sin horas muertas entre clases'],
  ['early','Sales más temprano',(a,b)=>a.m.avgEnd-b.m.avgEnd||better(a,b),g=>`Terminas en promedio a las ${tEnd(g.m.avgEnd)}`],
  ['late','Entras más tarde',(a,b)=>b.m.avgStart-a.m.avgStart||better(a,b),g=>`Entras en promedio a las ${tStart(g.m.avgStart)}`],
];
function compute(){
  const sel=selectedRamos(); const e=enumerate(sel,{cap:20000});
  const byMask=new Map();
  for(const c of e.combos){ const m=metrics(c,data.times); const k=m.mask.join(',');
    if(!byMask.has(k)) byMask.set(k,{key:k,m,variants:[]}); byMask.get(k).variants.push(c); }
  const groups=[...byMask.values()];
  groups.forEach(g=>{const A=crit(g);g.dom=groups.some(h=>{if(h===g)return false;const B=crit(h);return B.every((q,i)=>q<=A[i])&&B.some((q,i)=>q<A[i]);});});
  const good=groups.filter(g=>!g.dom);
  // destacados (si un mismo horario gana varios objetivos, se muestra una vez con todas sus etiquetas)
  const picks=new Map();
  for(const [k,label,cmp,why] of GOALS){ const g=good.slice().sort(cmp)[0]; if(!g) continue;
    if(!picks.has(g.key)) picks.set(g.key,{g,labels:[],whys:[]}); const p=picks.get(g.key); p.labels.push(label); p.whys.push(why(g)); }
  // grupos por días libres
  const fd=new Map();
  for(const g of groups){ const k=g.m.freeDays.join(','); if(!fd.has(k)) fd.set(k,{days:g.m.freeDays,all:[],combos:0}); const f=fd.get(k); f.all.push(g); f.combos+=g.variants.length; }
  const byFree=[...fd.values()].map(f=>({...f,best:(f.all.filter(g=>!g.dom).length?f.all.filter(g=>!g.dom):f.all).sort(better)[0]}))
    .sort((a,b)=>b.days.length-a.days.length||b.all.length-a.all.length);
  RES={sel,total:e.total,truncated:e.truncated,groups,good,picks:[...picks.values()],byFree};
  view.selKey=(RES.picks[0]?.g||groups[0])?.key; view.variant=0; view.explore=false; view.shown=40; view.free=[];
}
const colorOf=(sel,id)=>`var(--c${sel.findIndex(r=>r.id===id)%8})`;
function mini(g,sel,m0,m1){
  const c=g.variants[0]; let h='';
  for(let m=m0;m<=m1;m++)for(let d=0;d<5;d++){const o=c.find(o=>o.mask[d]&(1<<m));h+=`<i style="background:${o?colorOf(sel,o.id):'transparent'}"></i>`;}
  return `<span class="mini" style="grid-auto-rows:${Math.max(3,Math.round(60/(m1-m0+1)))}px" aria-hidden="true">${h}</span>`;
}
const facts=(g,days=true)=>`${days?(g.m.freeDays.length?freeLabel(g.m.freeDays):'Clases los 5 días')+' · ':''}${g.m.gaps} módulo${g.m.gaps===1?'':'s'} de ventana · de ${tStart(g.m.avgStart)} a ${tEnd(g.m.avgEnd)} en promedio`;
const varNote=g=>g.variants.length>1?`<span class="vn">${g.variants.length} variantes de NRC o docente</span>`:'';
function card(g,title,lines,sel,m0,m1){
  return `<button class="alt" data-key="${g.key}" aria-pressed="${g.key===view.selKey}">${mini(g,sel,m0,m1)}<div><b>${title}</b>${lines.map(l=>`<span>${l}</span>`).join('')}${varNote(g)}</div></button>`;
}
function passes(g,skipFree){
  const m=g.m;
  if(view.onlyGood&&g.dom) return false;
  if(!skipFree&&view.free.some(d=>m.loads[d]>0)) return false;
  if(view.gaps==='0'&&m.gaps>0) return false; if(view.gaps==='2'&&m.gaps>2) return false;
  if(view.jor==='m'&&!m.morning) return false; if(view.jor==='t'&&!m.afternoon) return false;
  return true;
}
const SORTS=Object.fromEntries(GOALS.map(([k,l,cmp])=>[k,[l,cmp]]));
function renderResults(){
  if(!data){$('#results').innerHTML=GATE;return;}
  if(!selectedRamos().length){$('#results').innerHTML='<div class="empty">Elige al menos un ramo en el paso 3.</div>';return;}
  if(!RES) compute();
  const {sel,total,truncated,groups,good,picks,byFree}=RES;
  if(!total){$('#results').innerHTML=`<div class="empty">Con estos ramos no hay ningún horario sin topes. Vuelve al paso 3: ahí te digo cuál sacar.</div>`;return;}
  const allM=groups.flatMap(g=>g.variants[0].flatMap(o=>o.blocks.map(b=>b.m)));const m0=Math.min(...allM),m1=Math.max(...allM);
  const n=x=>x.toLocaleString('es-CL');
  const funnel=`<p class="note" style="margin:6px 0 0">${sel.length} ramos · ${sel.reduce((s,r)=>s+r.cr,0)} SCT · ${esc(perName(perKey))}</p>
   <div class="funnel"><div><b class="stat">${n(total)}${truncated?'+':''}</b><span>combinaciones de NRC sin topes</span></div><i aria-hidden="true">→</i>
   <div><b class="stat">${n(groups.length)}</b><span>semanas distintas (el resto solo cambia NRC o docente)</span></div><i aria-hidden="true">→</i>
   <div class="hot"><b class="stat">${n(good.length)}</b><span>vale la pena mirar (las demás son peores en todo que alguna de estas)</span></div></div>`;
  let left;
  if(!view.explore){
    left=`<h3 class="sub">Destacados</h3><div class="list">${picks.map(p=>card(p.g,esc(p.labels.join(' · ')),[esc(p.whys[0]),esc(facts(p.g,false))],sel,m0,m1)).join('')}</div>
     <h3 class="sub">Según qué día te queda libre</h3><div class="list">${byFree.map(f=>card(f.best,esc(freeLabel(f.days)),[`${n(f.all.length)} semana${f.all.length===1?'':'s'} posible${f.all.length===1?'':'s'} · mostrando la mejor`,esc(facts(f.best,false))],sel,m0,m1)).join('')}</div>
     <button id="explore" style="margin-top:14px;width:100%">Explorar las ${n(groups.length)} semanas con filtros</button>`;
  } else {
    const base=groups.filter(g=>passes(g,true)); const list=base.filter(g=>passes(g,false)).sort(SORTS[view.sort][1]);
    const freeCount=d=>base.filter(g=>!g.m.loads[d]&&view.free.every(f=>!g.m.loads[f])).length;
    left=`<div class="row spread"><h3 class="sub" style="margin:0">Todas las semanas (${n(list.length)})</h3><button id="back">Volver al resumen</button></div>
     <div class="toolbar">
      <div><label for="sort">Ordenar por</label><select id="sort">${Object.entries(SORTS).map(([k,[l]])=>`<option value="${k}"${k===view.sort?' selected':''}>${l}</option>`).join('')}</select></div>
      <div><label>Que quede libre</label><div class="chips" id="fFree">${[0,1,2,3,4].map(d=>`<button data-d="${d}" aria-pressed="${view.free.includes(d)}">${DS[d]}<small>${freeCount(d)}</small></button>`).join('')}</div></div>
      <div><label>Ventanas</label><div class="chips" id="fGaps">${[['any','Da igual'],['2','Máx. 2'],['0','Ninguna']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${view.gaps===v}">${l}</button>`).join('')}</div></div>
      <div><label>Jornada</label><div class="chips" id="fJor">${[['all','Todas'],['m','Solo mañana'],['t','Solo tarde']].map(([v,l])=>`<button data-v="${v}" aria-pressed="${view.jor===v}">${l}</button>`).join('')}</div></div>
      <label class="chk"><input type="checkbox" id="onlyGood"${view.onlyGood?' checked':''}> Ocultar las que son peores en todo</label>
     </div>
     <div class="list">${list.length?list.slice(0,view.shown).map((g,k)=>card(g,`Semana ${k+1}`,[esc(facts(g))],sel,m0,m1)).join(''):'<div class="empty">Ninguna semana cumple esos filtros.</div>'}
     ${list.length>view.shown?`<button id="more">Mostrar ${Math.min(40,list.length-view.shown)} más (de ${n(list.length)})</button>`:''}</div>`;
  }
  const g=groups.find(x=>x.key===view.selKey)||picks[0]?.g||groups[0];
  $('#results').innerHTML=funnel+`<div class="res"><div>${left}</div><div class="detail" id="detail">${detail(g,sel)}</div></div>`;
}
function detail(g,sel){
  if(view.variant>=g.variants.length) view.variant=0;
  const c=g.variants[view.variant];
  const cell={};c.forEach(o=>o.blocks.forEach(b=>cell[b.d+':'+b.m]={o,b}));
  const ms=Object.keys(cell).map(s=>+s.split(':')[1]);const m0=Math.min(...ms),m1=Math.max(...ms);
  const days=[0,1,2,3,4].concat(g.m.sat?[5]:[]);const skip={};let rows='';
  for(let m=m0;m<=m1;m++){rows+=`<tr><td class="t">${fmtT(data.times[m].slice(0,4))}</td>`;
    for(const d of days){if(skip[d+':'+m])continue;const x=cell[d+':'+m];if(!x){rows+='<td></td>';continue;}
      let span=1;while(m+span<=m1){const y=cell[d+':'+(m+span)];if(y&&y.o===x.o&&y.b.label===x.b.label){skip[d+':'+(m+span)]=1;span++;}else break;}
      rows+=`<td rowspan="${span}"><div class="blk" style="background:${colorOf(sel,x.o.id)}"><b>${esc(BY_ID[x.o.id].nom)}</b><i>${esc(x.b.label)}</i></div></td>`;}
    rows+='</tr>';}
  // variantes: qué cambia respecto de la primera
  let vars='';
  if(g.variants.length>1){
    const v0=g.variants[0];
    const diff=v=>v.map((o,i)=>o===v0[i]?null:`${BY_ID[o.id].nom}: ${o.sec}${[...new Set(o.parts.map(p=>p.doc).filter(Boolean))].length?' ('+[...new Set(o.parts.map(p=>p.doc).filter(Boolean))].join(', ')+')':''}`).filter(Boolean).join(' · ');
    vars=`<div class="vars"><h3>Esta misma semana tiene ${g.variants.length} variantes</h3><p class="note" style="margin:2px 0 8px">Mismo horario; cambia la sección, el laboratorio o el docente. Elige con cuál inscribirte.</p>
      <div class="chips" id="vars">${g.variants.slice(0,30).map((v,i)=>`<button data-v="${i}" aria-pressed="${i===view.variant}" title="${esc(i?diff(v):'Variante base')}">Variante ${i+1}</button>`).join('')}</div>
      ${view.variant?`<p class="note" style="margin:8px 0 0">Cambia: ${esc(diff(c))}</p>`:''}</div>`;
  }
  const nrcRows=c.map(o=>`<tr><td data-l="Ramo"><span class="sw" style="background:${colorOf(sel,o.id)}"></span><b>${esc(BY_ID[o.id].nom)}</b></td><td data-l="Sección">${esc(o.sec)}</td>
    <td data-l="NRC">${o.parts.map(p=>`${esc(p.type==='TEO'?'Cátedra':p.type==='LAB'?'Lab':'Ayud.')} ${p.nrc?`<code>${esc(p.nrc)}</code>`:'<span class="note">sin NRC</span>'}${p.inferred?'*':''}`).join('<br>')}</td>
    <td data-l="Docente">${esc([...new Set(o.parts.map(p=>p.doc).filter(Boolean))].join(', ')||'—')}</td></tr>`).join('');
  const inf=c.some(o=>o.parts.some(p=>p.inferred));
  return `<div class="row spread" style="margin-bottom:6px"><h3>${esc(freeLabel(g.m.freeDays))}</h3><button id="copy">Copiar NRC</button></div>
   <p class="note" style="margin:0 0 10px">${esc(facts(g))}${g.dom?' · hay otra semana mejor o igual en todo':''}</p>
   <div class="tt"><table class="grid"><thead><tr><th></th>${days.map(d=>`<th>${DN[d]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
   ${vars}
   <table class="nrc stack"><thead><tr><th>Ramo</th><th>Sección</th><th>NRC a inscribir</th><th>Docente</th></tr></thead><tbody>${nrcRows}</tbody></table>
   ${inf?'<p class="note">* El Excel no indica la cátedra de este laboratorio; lo ligué con la cátedra de su misma sección.</p>':''}`;
}
$('#results').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.classList.contains('alt')){view.selKey=t.dataset.key;view.variant=0;renderResults();if(innerWidth<900)$('#detail').scrollIntoView({behavior:'smooth'});return;}
  if(t.id==='explore'){view.explore=true;view.shown=40;renderResults();return;}
  if(t.id==='back'){view.explore=false;renderResults();return;}
  if(t.id==='more'){view.shown+=40;renderResults();return;}
  const pid=t.parentElement.id;
  if(pid==='vars'){view.variant=+t.dataset.v;$('#detail').innerHTML=detail(RES.groups.find(x=>x.key===view.selKey),RES.sel);return;}
  if(pid==='fFree'){const d=+t.dataset.d;view.free=view.free.includes(d)?view.free.filter(x=>x!==d):[...view.free,d];renderResults();return;}
  if(pid==='fGaps'){view.gaps=t.dataset.v;renderResults();return;}
  if(pid==='fJor'){view.jor=t.dataset.v;renderResults();return;}
  if(t.id==='copy'){
    const g=RES.groups.find(x=>x.key===view.selKey);const c=g.variants[view.variant]||g.variants[0];
    const txt=c.map(o=>`${BY_ID[o.id].nom} (${o.sec}): `+o.parts.map(p=>`${p.type==='TEO'?'Cátedra':p.type==='LAB'?'Lab':'Ayud.'} ${p.nrc||'sin NRC'}`).join(' + ')).join('\n');
    try{await navigator.clipboard.writeText(txt);t.textContent='Copiado';}catch(err){t.textContent='No se pudo copiar';}
    setTimeout(()=>t.textContent='Copiar NRC',1600);
  }
});
$('#results').addEventListener('change',e=>{
  if(e.target.id==='sort'){view.sort=e.target.value;renderResults();}
  if(e.target.id==='onlyGood'){view.onlyGood=e.target.checked;renderResults();}
});

// ---------- planificación: subir y procesar Excel ----------
function summary(key){
  const s=SETS[key], d=buildOffer(s.blocks), ids=Object.keys(d.offer);
  return {ramos:ids.length,opciones:Object.values(d.offer).flat().length,linked:s.blocks.some(b=>b.parent),unmatched:d.unmatched};
}
function renderLoaded(msgs=[]){
  const keys=Object.keys(SETS).sort().reverse();
  const cards=keys.map(k=>{const s=summary(k);
    return `<div class="lcard"><h3>${esc(perName(k))}${k===perKey?' <span class="tag">en uso</span>':''}</h3><p class="file">${esc(SETS[k].files.join(', '))}</p><ul>
      <li><b>${s.ramos}</b> ramos de tu malla con <b>${s.opciones}</b> opciones de inscripción</li>
      <li>${s.linked?'<span class="ok">NRC ligados</span>: cada laboratorio y ayudantía va con su cátedra':'<span class="warn">Sin NRC ligados</span>: cátedra, laboratorio y ayudantía se unen por número de sección'}</li>
      ${s.unmatched.length?`<li>Se ignoraron ${s.unmatched.length} ramo${s.unmatched.length>1?'s':''} que no están en la malla: ${esc(s.unmatched.join(', '))}</li>`:''}
    </ul></div>`;}).join('');
  $('#loadStatus').innerHTML=msgs.map(m=>`<div class="msg${m.err?' err':''}">${esc(m.text)}</div>`).join('')+(cards?`<div class="loaded">${cards}</div>`:'');
  $('#goAvance').hidden=$('#reset').hidden=!keys.length;
  $('#src').textContent=keys.length?`Planificación en uso: ${perName(perKey)} (${SETS[perKey].files.join(', ')}).`:'Todavía no has subido una planificación.';
}
async function handleFiles(files){
  files=[...files]; if(!files.length) return;
  $('#loadStatus').innerHTML=`<div class="msg">Leyendo ${files.length>1?files.length+' archivos':esc(files[0].name)}…</div>`;
  const msgs=[]; let last=null;
  for(const f of files){
    if(!/\.xlsx$/i.test(f.name)){ msgs.push({err:1,text:`${f.name}: no es un archivo .xlsx. Si lo tienes en .xls o en Google Sheets, guárdalo como Excel (.xlsx).`}); continue; }
    try{
      const byPer=parseWorkbook(await readXlsx(await f.arrayBuffer()),f.name);
      const keys=Object.keys(byPer);
      if(!keys.length) throw new Error('no encontré grillas de horario (una fila con MÓDULOS y los días de la semana).');
      let useful=0;
      for(const k of keys){ if(Object.keys(buildOffer(byPer[k]).offer).length){ addBlocks(k,f.name,byPer[k]); if(!last||k>last) last=k; useful++; } }
      if(!useful) throw new Error('no encontré ramos de Ingeniería Civil Informática en este archivo.');
      msgs.push({text:`${f.name}: listo (${keys.map(perName).join(', ')}).`});
    }catch(err){ msgs.push({err:1,text:`${f.name}: no se pudo procesar, ${err.message}`}); }
  }
  if(last){ perKey=last; chosen=null; save(); saveSets(); loadPeriod(); renderMalla(); }
  renderLoaded(msgs);
}
$('#xlsx').addEventListener('change',e=>{handleFiles(e.target.files);e.target.value='';});
const drop=$('#drop');
['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.add('over');}));
['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.remove('over');}));
drop.addEventListener('drop',e=>handleFiles(e.dataTransfer.files));
$('#reset').addEventListener('click',()=>{SETS={};perKey=null;chosen=null;save();saveSets();loadPeriod();renderMalla();renderLoaded([{text:'Se borraron las planificaciones de este navegador.'}]);});

// ---------- navegación ----------
const VIEWS=['planificacion','malla','ramos','horarios'];
function route(){
  const h=location.hash.slice(1);
  const v=VIEWS.includes(h)?h:(data?'malla':'planificacion');
  document.querySelectorAll('section[data-view]').forEach(s=>s.classList.toggle('on',s.dataset.view===v));
  document.querySelectorAll('nav.steps a').forEach(a=>a.toggleAttribute('aria-current',a.hash==='#'+v));
  if(v==='ramos')renderRamos(); if(v==='horarios')renderResults();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b){location.hash=b.dataset.go;scrollTo(0,0);}});
addEventListener('hashchange',()=>{route();scrollTo(0,0);});
restoreSets(); loadPeriod(); renderMalla(); renderLoaded(); route();
}
