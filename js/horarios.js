import {MALLA,DESC,prereqIds,matchCourse} from './malla.js';

// ===== Bloques → opciones inscribibles (cátedra + sus laboratorios/ayudantías ligados) =====
export function buildOffer(blocks){
  const times=[...new Set(blocks.map(b=>b.start+'-'+b.end))].sort();
  const mIdx=Object.fromEntries(times.map((t,i)=>[t,i]));
  const unmatched=new Set();
  // 1) componentes: un NRC (o etiqueta si no hay NRC) con sus bloques
  const comps=new Map();
  for(const b of blocks){
    const id=matchCourse(b.name); if(!id){ unmatched.add(b.name.trim()); continue; }
    const unitKey = b.fmt==='A' ? 'N'+(b.parent||b.nrc) : 'S'+(b.secN||b.secCol||'1')+'|'+b.sheet.replace(/\s*\(.*\)|\s*PLAN.*$/i,'');
    const ck = id+'|'+(b.nrc? 'N'+b.nrc : unitKey+'|'+b.label);
    if(!comps.has(ck)) comps.set(ck,{id,nrc:b.nrc,parent:b.parent,type:b.type,label:b.label,doc:b.doc,sheet:b.sheet,
      unit:id+'|'+unitKey, sec:b.secN||b.secCol, blocks:new Map()});
    const c=comps.get(ck); if(!c.doc&&b.doc) c.doc=b.doc;
    c.blocks.set(b.d+':'+mIdx[b.start+'-'+b.end],{d:b.d,m:mIdx[b.start+'-'+b.end],start:b.start,end:b.end,type:b.type,label:b.label});
  }
  // 1b) laboratorios/ayudantías sin NRC padre en el Excel: se ligan a la cátedra del mismo ramo y sección
  const all=[...comps.values()];
  for(const c of all){
    if(c.unit.split('|')[1][0]!=='N'||c.parent||c.type==='TEO') continue;
    const roots=all.filter(r=>r.id===c.id&&r.sheet===c.sheet&&r.type==='TEO'&&!r.parent&&r.unit.split('|')[1][0]==='N');
    const r=roots.find(r=>r.sec===c.sec)||(roots.length===1?roots[0]:null);
    if(r){ c.unit=r.unit; c.inferred=true; c.parent=r.nrc; }
  }
  // 2) unidades: componentes obligatorios + grupos donde se elige uno (LAB, AYU)
  const units=new Map();
  for(const c of comps.values()){ (units.get(c.unit)||units.set(c.unit,[]).get(c.unit)).push(c); }
  const offer={};
  for(const [uk,cs] of units){
    const id=cs[0].id;
    const isA=uk.split('|')[1][0]==='N';
    let req=[], groups={};
    if(isA){
      const root=cs.find(c=>!c.parent)||null;
      if(root) req.push(root);
      cs.filter(c=>c!==root).forEach(c=>(groups[c.type]??=[]).push(c));
    } else {
      cs.forEach(c=>{ if(c.type==='TEO') req.push(c); else (groups[c.type]??=[]).push(c); });
    }
    // un grupo con un solo componente es obligatorio
    for(const t in groups) if(groups[t].length===1){ req.push(groups[t][0]); delete groups[t]; }
    let combos=[req];
    for(const t of Object.keys(groups).sort()) combos=combos.flatMap(base=>groups[t].map(c=>base.concat(c)));
    for(const parts of combos){
      if(!parts.length) continue;
      const bl=[...new Map(parts.flatMap(p=>[...p.blocks.entries()])).values()].sort((a,b)=>a.d-b.d||a.m-b.m);
      const mask=[0,0,0,0,0,0]; bl.forEach(b=>mask[b.d]|=(1<<b.m));
      const root=parts[0];
      const sec=root.sec? 'Sección '+String(root.sec).padStart(2,'0') : root.sheet;
      (offer[id]??=[]).push({id,sec,sheet:root.sheet,
        parts:parts.map(p=>({nrc:p.nrc,type:p.type,label:p.label,doc:p.doc,inferred:!!p.inferred})),
        linked:parts.some(p=>p.parent&&!p.inferred), blocks:bl,mask});
    }
  }
  // una ayudantía sola nunca es inscribible
  for(const id in offer){ offer[id]=offer[id].filter(o=>!o.parts.every(p=>p.type==='AYU')); if(!offer[id].length) delete offer[id]; }
  // quitar opciones idénticas (mismo horario y mismos NRC)
  for(const id in offer){ const seen=new Set(); offer[id]=offer[id].filter(o=>{const k=o.mask.join(',')+'|'+o.parts.map(p=>p.nrc||p.label).join(','); if(seen.has(k))return false; seen.add(k); return true;}); }
  return {offer,times,unmatched:[...unmatched].sort()};
}

// ===== Prioridad =====
export function available(approved,offer){
  const pend=MALLA.filter(r=>!approved.has(r.id));
  const nivel=pend.length? Math.min(...pend.map(r=>r.sem)) : 11;
  return pend.filter(r=>prereqIds(r).every(p=>approved.has(p))).map(r=>{
    const why=[];
    if(r.sem<nivel) why.push(`atrasado (sem. ${r.sem})`); else if(r.sem===nivel) why.push(`de tu nivel (sem. ${r.sem})`);
    if(DESC[r.id]>0) why.push(`desbloquea ${DESC[r.id]} ramo${DESC[r.id]>1?'s':''}`);
    return {...r,prio:Math.round(DESC[r.id]*2+(12-r.sem)*3+(r.sem<=nivel?10:0)),why,opts:offer[r.id]||[]};
  }).sort((a,b)=>b.prio-a.prio||a.sem-b.sem);
}

// ===== Enumerar TODAS las combinaciones sin tope =====
export function enumerate(ramos,{cap=20000,nodeLimit=3e6,existsOnly=false}={}){
  const list=ramos.slice().sort((a,b)=>a.opts.length-b.opts.length);
  const mask=[0,0,0,0,0,0], pick=[], out=[]; let total=0,nodes=0,stop=false;
  const rec=i=>{
    if(stop) return;
    if(++nodes>nodeLimit){ stop=true; return; }
    if(i===list.length){ total++; if(out.length<cap) out.push(pick.slice()); if(existsOnly) stop=true; return; }
    for(const o of list[i].opts){
      let ok=true; for(let d=0;d<6;d++) if(o.mask[d]&mask[d]){ok=false;break;}
      if(!ok) continue;
      for(let d=0;d<6;d++) mask[d]|=o.mask[d]; pick.push(o);
      rec(i+1);
      pick.pop(); for(let d=0;d<6;d++) mask[d]&=~o.mask[d];
      if(stop) return;
    }
  };
  if(list.length) rec(0);
  return {combos:out,total,truncated:stop&&!existsOnly};
}
export const feasible=ramos=>enumerate(ramos,{existsOnly:true,nodeLimit:4e5}).total>0;

// selección recomendada: por prioridad, mientras quepa en créditos y exista al menos un horario sin tope
export function recommend(av,maxCr,excluded=new Set()){
  const sel=[]; let cr=0;
  const pend=av.length? Math.min(...av.map(r=>r.sem)) : 1;
  for(const r of av){ if(!r.opts.length||excluded.has(r.id)||cr+r.cr>maxCr||r.sem>pend+3) continue;
    if(feasible(sel.concat(r))){ sel.push(r); cr+=r.cr; } }
  return sel.map(r=>r.id);
}

// métricas de un horario
export function metrics(combo,times){
  const mask=[0,0,0,0,0,0]; combo.forEach(o=>o.mask.forEach((v,d)=>mask[d]|=v));
  const per=[0,1,2,3,4].map(d=>{ let n=0,first=-1,last=-1; for(let i=0;i<times.length;i++) if(mask[d]&(1<<i)){ n++; if(first<0) first=i; last=i; } return {n,first,last}; });
  const used=per.filter(p=>p.n);
  const gaps=used.reduce((s,p)=>s+(p.last-p.first+1-p.n),0);
  const loads=per.map(p=>p.n), avg=loads.reduce((a,b)=>a+b,0)/5;
  const spread=Math.sqrt(loads.reduce((s,x)=>s+(x-avg)**2,0)/5);
  const startMin=used.length? Math.min(...used.map(p=>p.first)) : 0;
  const endMax=used.length? Math.max(...used.map(p=>p.last)) : 0;
  const avgStart=used.length? used.reduce((s,p)=>s+p.first,0)/used.length : 0;
  const avgEnd=used.length? used.reduce((s,p)=>s+p.last,0)/used.length : 0;
  const morning=combo.every(o=>o.blocks.every(b=>+b.start<1300)), afternoon=combo.every(o=>o.blocks.every(b=>+b.start>=1230));
  const sat=!!mask[5];
  return {mask,loads,freeDays:[0,1,2,3,4].filter(d=>!loads[d]),days:used.length,gaps,spread,startMin,endMax,avgStart,avgEnd,morning,afternoon,sat};
}
