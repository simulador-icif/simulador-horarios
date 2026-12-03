// Arma las opciones inscribibles a partir de los bloques del Excel, prioriza ramos y enumera horarios.
// Todas las funciones reciben la carrera (ver js/carrera.js).

const SEC = s => s ? 'Sección ' + String(s).padStart(2, '0') : '';

// ===== Bloques → opciones inscribibles (cátedra + sus laboratorios/ayudantías ligados) =====
// Devuelve {offer: {idRamo: opciones[]}, times, unmatched, avisos}
export function buildOffer(blocks, car) {
  const times = [...new Set(blocks.map(b => b.start + '-' + b.end))].sort();
  const mIdx = Object.fromEntries(times.map((t, i) => [t, i]));
  const avisos = [], noReconocidos = new Map(), equivalencias = new Map(), tildes = new Map();
  const comps = new Map();
  for (const b of blocks) {
    const {id, via} = car.matchCourse(b.name);
    if (!id) { const n = b.name.trim(); noReconocidos.set(n, (noReconocidos.get(n) || new Set()).add(b.sheet)); continue; }
    const oficial = car.BY_ID[id].nom;
    if (via === 'equivalencia') equivalencias.set(b.name.trim(), {oficial, hojas: (equivalencias.get(b.name.trim())?.hojas || new Set()).add(b.sheet)});
    else if (b.espacios || (/[ÁÉÍÓÚáéíóú]/.test(b.name) && b.name.toUpperCase() !== oficial.toUpperCase()))
      tildes.set(b.espacios ? b.rawName : b.name, {oficial, espacios: b.espacios, hojas: (tildes.get(b.espacios ? b.rawName : b.name)?.hojas || new Set()).add(b.sheet)});
    const secKey = b.secN || b.secCol || '1';
    const unitKey = b.fmt === 'A' ? 'N' + (b.parent || b.nrc) : 'S' + secKey + '|' + b.sheet.replace(/\s*\(.*\)|\s*PLAN.*$/i, '');
    const ck = id + '|' + (b.nrc ? 'N' + b.nrc : unitKey + '|' + b.label);
    if (!comps.has(ck)) comps.set(ck, {id, nrc: b.nrc, parent: b.parent, type: b.type, label: b.alt ? b.sub : b.label, doc: b.doc,
      sheet: b.sheet, seccion: b.seccion, alt: !!b.alt, unit: id + '|' + unitKey, sec: b.secN || b.secCol, blocks: new Map()});
    const c = comps.get(ck); if (!c.doc && b.doc) c.doc = b.doc;
    const m = mIdx[b.start + '-' + b.end];
    c.blocks.set(b.d + ':' + m, {d: b.d, m, start: b.start, end: b.end, type: b.type, label: b.alt ? 'TEO' : b.label});
  }
  // laboratorios/ayudantías sin NRC de cátedra en el Excel: se ligan a la cátedra del mismo ramo y sección
  const all = [...comps.values()];
  const isN = c => c.unit.split('|')[1][0] === 'N';
  for (const c of all) {
    if (!isN(c) || c.parent || c.type === 'TEO') continue;
    const roots = all.filter(r => r.id === c.id && r.sheet === c.sheet && r.type === 'TEO' && !r.parent && isN(r));
    const r = roots.find(r => r.sec === c.sec) || (roots.length === 1 ? roots[0] : null);
    if (r) {
      c.unit = r.unit; c.inferred = true; c.parent = r.nrc;
      avisos.push({nivel: 'corregido', tipo: 'lab-ligado', hoja: c.sheet, seccion: c.seccion, ramo: car.BY_ID[c.id].nom,
        msg: `${c.label} (NRC ${c.nrc}) no indica su cátedra: se ligó a la cátedra ${r.nrc} de su misma sección.`});
    }
  }
  // unidades: componentes obligatorios + grupos donde se elige uno (LAB, AYU, NRC alternativos)
  const units = new Map();
  for (const c of comps.values()) (units.get(c.unit) || units.set(c.unit, []).get(c.unit)).push(c);
  const offer = {};
  for (const [uk, cs] of units) {
    const id = cs[0].id, isA = uk.split('|')[1][0] === 'N';
    let req = [], groups = {};
    if (isA) {
      const root = cs.find(c => !c.parent) || null;
      if (root) req.push(root);
      cs.filter(c => c !== root).forEach(c => (groups[c.type] ??= []).push(c));
    } else {
      cs.forEach(c => { if (c.alt) (groups.ALT ??= []).push(c); else if (c.type === 'TEO') req.push(c); else (groups[c.type] ??= []).push(c); });
    }
    for (const t in groups) if (groups[t].length === 1) { req.push(groups[t][0]); delete groups[t]; }
    let combos = [req];
    for (const t of Object.keys(groups).sort()) combos = combos.flatMap(base => groups[t].map(c => base.concat(c)));
    for (const parts of combos) {
      if (!parts.length) continue;
      const bl = [...new Map(parts.flatMap(p => [...p.blocks.entries()])).values()].sort((a, b) => a.d - b.d || a.m - b.m);
      const mask = [0, 0, 0, 0, 0, 0]; bl.forEach(b => mask[b.d] |= (1 << b.m));
      const root = parts[0];
      (offer[id] ??= []).push({id, sec: SEC(root.sec) || root.seccion || root.sheet, sheet: root.sheet,
        parts: parts.map(p => ({nrc: p.nrc, type: p.type, label: p.label, doc: p.doc, inferred: !!p.inferred, alt: p.alt})),
        linked: parts.some(p => p.parent && !p.inferred), blocks: bl, mask});
    }
  }
  // laboratorios de un mismo ramo en una misma grilla (hoja + sección) con distinta cantidad de módulos
  const labsGrid = new Map();
  for (const c of comps.values()) if (c.type === 'LAB') { const k = c.sheet + '|' + c.seccion + '|' + c.id; (labsGrid.get(k) || labsGrid.set(k, []).get(k)).push(c); }
  for (const labs of labsGrid.values()) if (labs.length > 1 && new Set(labs.map(l => l.blocks.size)).size > 1)
    avisos.push({nivel: 'revisar', tipo: 'labs-incoherentes', hoja: labs[0].sheet, seccion: labs[0].seccion, ramo: car.BY_ID[labs[0].id].nom,
      msg: 'Laboratorios del mismo ramo y sección con distinta cantidad de módulos: ' +
        labs.map(l => `${l.label}${l.nrc ? ' (' + l.nrc + ')' : ''}: ${l.blocks.size}`).join(' · ') + '. Revisa si alguna celda tiene mal el número de laboratorio.'});
  // una ayudantía sola nunca es inscribible
  for (const id in offer) { offer[id] = offer[id].filter(o => !o.parts.every(p => p.type === 'AYU')); if (!offer[id].length) delete offer[id]; }
  // quitar opciones idénticas (mismo horario y mismos NRC)
  for (const id in offer) { const seen = new Set(); offer[id] = offer[id].filter(o => { const k = o.mask.join(',') + '|' + o.parts.map(p => p.nrc || p.label).join(','); if (seen.has(k)) return false; seen.add(k); return true; }); }

  for (const [n, hojas] of noReconocidos) avisos.push({nivel: 'revisar', tipo: 'no-reconocido', hoja: [...hojas].join(', '), ramo: n,
    msg: 'No está en la malla de la carrera y se ignoró. Si equivale a un ramo de la malla (por ejemplo, de otra versión del plan), agrega la equivalencia.'});
  for (const [n, e] of equivalencias) avisos.push({nivel: 'corregido', tipo: 'equivalencia', hoja: [...e.hojas].join(', '), ramo: n,
    msg: `Se reconoció como "${e.oficial}".`});
  for (const [n, e] of tildes) avisos.push({nivel: 'corregido', tipo: 'nombre-normalizado', hoja: [...e.hojas].join(', '), ramo: JSON.stringify(n),
    msg: `${e.espacios ? 'Nombre con espacios de más' : 'Nombre con tildes distintas a la malla'}: se reconoció como "${e.oficial}".`});
  return {offer, times, unmatched: [...noReconocidos.keys()].sort(), avisos};
}

// ===== Ramos disponibles y prioridad =====
// nivel = semestre actual del estudiante = semestre de su ramo pendiente más atrasado.
// cat: 'atrasado' (de su semestre actual, pero ya aprobó ramos de semestres posteriores),
//      'actual' (de su semestre actual) o 'adelantar' (de semestres siguientes).
export function nivelActual(approved, car) {
  const pend = car.MALLA.filter(r => !approved.has(r.id) && !car.esPractica(r));
  return pend.length ? Math.min(...pend.map(r => r.sem)) : Math.max(...car.semestres);
}
export function available(approved, offer, car) {
  const nivel = nivelActual(approved, car);
  const maxAp = Math.max(0, ...car.MALLA.filter(r => approved.has(r.id)).map(r => r.sem));
  const ORD = {atrasado: 0, actual: 1, adelantar: 2};
  return car.MALLA.filter(r => !approved.has(r.id) && car.prereqIds(r).every(p => approved.has(p))).map(r => {
    const cat = r.sem <= nivel ? (r.sem < maxAp ? 'atrasado' : 'actual') : 'adelantar';
    const why = [];
    if (car.DESC[r.id] > 0) why.push(`desbloquea ${car.DESC[r.id]} ramo${car.DESC[r.id] > 1 ? 's' : ''}`);
    if (!car.cuentaParaLimite(r)) why.push('no cuenta para el límite de créditos');
    return {...r, cat, nivel, prio: car.DESC[r.id] * 2 - (r.sem - nivel) * 5, why, opts: offer[r.id] || []};
  }).sort((a, b) => ORD[a.cat] - ORD[b.cat] || a.sem - b.sem || b.prio - a.prio);
}
// ramos pendientes hasta el semestre siguiente al actual que todavía no se pueden tomar por prerrequisitos
export function bloqueadosPorPrerrequisito(approved, car) {
  const nivel = nivelActual(approved, car);
  return car.MALLA.filter(r => !approved.has(r.id) && r.sem <= nivel + 1 && !car.esPractica(r))
    .map(r => ({...r, faltan: car.prereqIds(r).filter(p => !approved.has(p)).map(p => car.BY_ID[p].nom)}))
    .filter(r => r.faltan.length);
}
// ¿se puede agregar este ramo sin pasar el límite? devuelve {ok, motivo}
export function puedeAgregar(ramo, seleccion, limite, car) {
  if (!ramo.opts.length) return {ok: false, motivo: 'No se dicta en esta planificación'};
  if (!car.cuentaParaLimite(ramo)) return {ok: true};
  const usados = car.creditosLimite(seleccion.filter(r => r.id !== ramo.id));
  if (usados + ramo.cr > limite) return {ok: false, motivo: `Puedes rendirlo, pero superarías el límite de créditos (${usados + ramo.cr}/${limite} SCT)`};
  return {ok: true};
}
// selección recomendada: en orden (atrasados, actuales, adelantar), sin pasar el límite y sin topes inevitables
export function recommend(av, limite, car, excluded = new Set()) {
  const nivel = av[0]?.nivel ?? 1;
  const sel = [];
  for (const r of av) {
    if (excluded.has(r.id) || r.sem > nivel + 3) continue;
    if (!puedeAgregar(r, sel, limite, car).ok) continue;
    if (feasible(sel.concat(r))) sel.push(r);
  }
  return sel.map(r => r.id);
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
