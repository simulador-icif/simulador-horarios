// ===== Lector de planificaciones (3 formatos conocidos) =====
// A) "FÍSICA MÉCANICA (20769-20768)"  → NRC 20769 ligado a la cátedra 20768
// B) "ALGEBRA | NRC - 13594 | DOCENTE | TEO-1" → NRC sin vínculo: se liga por número de sección
// C) "NOMBRE | ID: ... | DOCENTE | ... | LAB 1,1" → sin NRC: se liga por número de sección
export const DAYS=['LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];
export const deacc=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'');
export const up=s=>deacc(s).toUpperCase().replace(/\s+/g,' ').trim();

export function parseCell(text){
  const lines=String(text).replace(/ /g,' ').split('\n').map(s=>s.trim()).filter(Boolean);
  if(!lines.length) return null;
  let first=lines[0], nrc='', parent='', fmt='C';
  const a=first.match(/\((\d{4,6})\s*(?:-\s*(\d{4,6}))?\)/);
  let name;
  if(a){ fmt='A'; nrc=a[1]; parent=a[2]||''; name=first.slice(0,a.index); }
  else name=first.split(/\bID\s*:/)[0];
  name=name.replace(/\b\d{4,6}\b/g,'').replace(/^AYUDANT[IÍ]A\s+(DE\s+)?/i,'').trim();
  if(fmt!=='A'){
    const b=lines.find(l=>/^NRC\b/i.test(l));
    if(b){ fmt='B'; const m=b.match(/NRC\s*-?\s*(\d{4,6})/i); nrc=m?m[1]:''; }
  }
  const lastRaw=lines.length>1? lines[lines.length-1] : '';
  const tm=up(lastRaw).match(/^(TEO|AYU|LAB|ONL|TALLER|TAL)\b[\s.\-]*([\d]+)?\s*[,.]?\s*(\d+)?/);
  let type=tm? (tm[1]==='TAL'||tm[1]==='TALLER'?'LAB':tm[1]==='ONL'?'TEO':tm[1]) : 'TEO';
  let label=tm? lastRaw.replace(/\s+/g,' ').replace(/\.$/,'') : type;
  if(/^AYUDANT/i.test(first)){ type='AYU'; label='AYU'; }
  const secN=tm&&tm[2]? tm[2] : '';
  // docente: línea después del NRC/ID, si parece nombre
  let doc='';
  const idx=fmt==='A'? 0 : lines.findIndex(l=>/^NRC\b|\bID\s*:/i.test(l));
  for(let i=Math.max(idx,0)+1;i<lines.length-1;i++){ const l=lines[i];
    if(/^ID\s*:/i.test(l)) continue;
    if(/^(-|REGULAR|ADJUNTO|SALA|PR[A-Z]-|ONLINE|\d)/i.test(l)||!/[A-Za-zÁÉÍÓÚÑ]{3}/.test(l)) continue;
    doc=l; break; }
  return {name,nrc,parent,type,label,secN,doc,fmt};
}

// rows: matriz de strings. Encuentra cada grilla "MÓDULOS" (pueden ir lado a lado o una debajo de otra)
export function parseSheet(title,rows){
  const out=[]; let periodo='';
  rows.forEach((r,ri)=>r.forEach((v,ci)=>{ if(/^PERIODO$/i.test((v||'').trim())){ const p=(r[ci+1]||'').trim(); if(/^\d{6}$/.test(p)) periodo=p; } }));
  rows.forEach((r,ri)=>r.forEach((v,ci)=>{
    if(!/^M[OÓ]DULOS$/i.test((v||'').trim())) return;
    const days={}; for(let c=ci+1;c<r.length;c++){ const d=DAYS.indexOf(up(r[c]||'')); if(d<0) break; days[c]=d; }
    if(!Object.keys(days).length) return;
    let sec='';
    for(let k=ri-1;k>=0&&k>=ri-6;k--){ const t=(rows[k][ci]||'').trim(); if(t){ if(!/^(SEDE|CARRERA|PERIODO)$/i.test(t)){ sec=t; } break; } }
    const sm=sec.match(/SECCI[OÓ]N\s*0*(\d+)/i); const secNo=sm?sm[1]:'';
    for(let k=ri+1;k<rows.length;k++){
      const t=(rows[k][ci]||'').trim(); const m=t.match(/^(\d{4})-(\d{4})$/);
      if(!m){ if(/^M[OÓ]DULOS$|^SECCI|^SEDE$/i.test(t)) break; continue; }
      for(const c in days){ const v=rows[k][c]; if(!v||!String(v).trim()) continue;
        if(/BLOQUE PROTEGIDO/i.test(v)) continue;
        const p=parseCell(v); if(!p||!/[A-Za-zÁÉÍÓÚÑ]{3}/.test(p.name)) continue;
        out.push({...p,sheet:title,secCol:secNo,grid:sec,d:days[c],start:m[1],end:m[2]});
      }
    }
  }));
  return {periodo,blocks:out};
}

export function parseWorkbook(sheets,fileName){
  const byPer={}, orphan=[], cnt={};
  for(const [title,rows] of sheets){
    if(/tech|detalle|c[oó]digo/i.test(title)) continue;
    const {periodo,blocks}=parseSheet(title,rows);
    if(!blocks.length) continue;
    if(!periodo){ orphan.push(...blocks); continue; }
    cnt[periodo]=(cnt[periodo]||0)+blocks.length;
    (byPer[periodo]??=[]).push(...blocks);
  }
  if(orphan.length){ const fm=String(fileName).match(/20\d\d[1-3]0/); const main=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0]||(fm?fm[0]:fileName); (byPer[main]??=[]).push(...orphan); }
  return byPer; // {periodo: blocks[]}
}
