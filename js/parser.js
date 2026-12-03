// Lector de planificaciones de horario.
// Cada hoja tiene una o más grillas con este formato (escrito a mano, así que se tolera ruido):
//   SEDE | CARRERA | PERIODO | SECCION NN   (etiqueta en una columna, valor en la siguiente)
//   MÓDULOS | LUNES | MARTES | ...           (encabezado de la grilla)
//   0800-0840 | celda | celda | ...           (un módulo por fila)
// Formatos de celda conocidos:
//   A) "FÍSICA MECÁNICA (20769-20768) / ... / LAB 1,1"  NRC 20769 ligado a la cátedra 20768
//   B) "ÁLGEBRA / NRC - 13594 / DOCENTE / ... / TEO-1"   NRC sin vínculo: se liga por sección
//      "COMUNICACIÓN I / 13085 - COMUNICACIÓN EN CONTEXTO / 13086 - ..."  varios NRC alternativos
//   C) "ÁLGEBRA LINEAL / ID: 267531129 / DOCENTE / ... / TEO 1"  sin NRC (el ID es del docente)
// parseWorkbook devuelve {periodos: {periodo: bloques[]}, avisos: []}.
// Cada aviso: {nivel: 'corregido'|'revisar', tipo, hoja, seccion, celda, ramo, msg}

export const deacc = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
export const up = s => deacc(s ?? '').toUpperCase().replace(/[ \s]+/g, ' ').trim();
const DAY_RE = [/^LUN/, /^MAR/, /^MIE/, /^JUE/, /^VIE/, /^SAB/];
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const dayOf = v => DAY_RE.findIndex(re => re.test(up(v)));
const colName = c => { let s = ''; c++; while (c) { const m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; };
const cellRef = (r, c) => colName(c) + (r + 1);
const pad = (h, m) => String(h).padStart(2, '0') + m;
// "0800-0840", "08:00 - 08:40", "8.00–8.40" → ["0800","0840"]
export function parseModulo(v) {
  const m = up(v).match(/^(\d{1,2})[:.]?(\d{2})\s*[-–A]\s*(\d{1,2})[:.]?(\d{2})$/);
  return m ? [pad(m[1], m[2]), pad(m[3], m[4])] : null;
}
const NOT_DOC = /^(-+|REGULAR|ADJUNTO|SALA\b|LAB\b|LABORATORIO|PR[A-Z]-|ONLINE|AUDITORIO|\d)/i;

export function parseCell(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').map(s => s.replace(/ /g, ' ').trim()).filter(Boolean);
  if (!lines.length) return null;
  const first = lines[0];
  // nombre tal como venía en la celda, para avisar espacios de más
  const rawFirst = String(text).replace(/\r/g, '').split('\n').find(s => s.trim()).replace(/ /g, ' ');
  const rawName = rawFirst.split(/\(\s*\d{4,6}|\bID\s*:/i)[0];
  const espacios = /^\s|\S\s{2,}\S/.test(rawName) || (/\(\s*\d/.test(rawFirst) ? /\s{2,}$/.test(rawName) : /\S\s+$/.test(rawName));
  let nrc = '', parent = '', fmt = 'C', name, nrcVacio = false;
  const a = first.match(/\(\s*(\d{4,6})\s*(?:-\s*(\d{4,6})\s*)?\)/);
  if (a) { fmt = 'A'; nrc = a[1]; parent = a[2] || ''; name = first.slice(0, a.index); }
  else name = first.split(/\bID\s*:/i)[0];
  name = name.replace(/\b\d{4,6}\b/g, '').replace(/^AYUDANT[IÍ]A\s+(DE\s+)?/i, '').replace(/\s+/g, ' ').trim();

  // varios NRC alternativos: líneas "13085 - COMUNICACIÓN EN CONTEXTO"
  const alts = lines.slice(1).map(l => l.match(/^(\d{4,6})\s*[-–:]\s*(.+)$/)).filter(Boolean).map(m => ({nrc: m[1], sub: m[2].trim()}));
  if (fmt !== 'A') {
    const b = lines.find(l => /^NRC\b/i.test(l));
    if (b) { fmt = 'B'; const m = b.match(/NRC\s*[-:]?\s*(\d{4,6})/i); nrc = m ? m[1] : ''; nrcVacio = !m; }
    else if (alts.length) fmt = 'B';
  }
  const lastRaw = lines.length > 1 ? lines[lines.length - 1] : '';
  const tm = up(lastRaw).match(/^(TEO|AYU|LAB|ONL|TALLER|TAL)\b[\s.\-]*(\d+)?\s*[,.]?\s*(\d+)?/);
  let type = tm ? (/^TAL/.test(tm[1]) ? 'LAB' : tm[1] === 'ONL' ? 'TEO' : tm[1]) : 'TEO';
  let label = tm ? lastRaw.replace(/\s+/g, ' ').replace(/\.$/, '') : type;
  if (/^AYUDANT/i.test(first)) { type = 'AYU'; label = 'AYU'; }
  const secN = tm && tm[2] ? String(+tm[2]) : '';
  // docente: primera línea con aspecto de nombre después del NRC / ID
  let doc = '';
  if (!alts.length) {
    const idx = fmt === 'A' ? 0 : lines.findIndex(l => /^NRC\b|\bID\s*:/i.test(l));
    for (let i = Math.max(idx, 0) + 1; i < lines.length - (tm ? 1 : 0); i++) {
      const l = lines[i];
      if (/^ID\s*:/i.test(l) || NOT_DOC.test(l) || !/[A-Za-zÁÉÍÓÚÑ]{3}/.test(l)) continue;
      doc = l; break;
    }
  }
  const base = {name, rawName: rawName.replace(/\b\d{4,6}\b/g, ''), nrc, parent, type, label, secN, doc, fmt, nrcVacio, espacios};
  if (alts.length && !nrc) return alts.map(x => ({...base, nrc: x.nrc, sub: x.sub, alt: true, nAlt: alts.length}));
  return [base];
}

function parseSheet(title, rows, opts) {
  const blocks = [], avisos = [], grids = [];
  const at = (r, c) => (rows[r]?.[c] ?? '');
  rows.forEach((row, ri) => row.forEach((v, ci) => {
    if (!/^M[OÓ]DULOS?$/i.test(String(v).trim())) return;
    // días del encabezado (se detiene en la primera celda que no es un día)
    const dayCols = [];
    for (let c = ci + 1; c < row.length; c++) { const d = dayOf(row[c]); if (d < 0) break; dayCols.push([c, d]); }
    if (!dayCols.length) return;
    // etiquetas sobre la grilla, en la misma columna: SECCION, PERIODO, CARRERA, SEDE
    const g = {hoja: title, seccion: '', secNo: '', periodo: '', carrera: '', fila: ri};
    for (let k = ri - 1; k >= 0 && k >= ri - 6; k--) {
      const t = String(at(k, ci)).trim(), u = up(t), val = String(at(k, ci + 1)).trim();
      if (!t) continue;
      if (parseModulo(t) || /^M[OÓ]DULOS?$/i.test(t)) break;
      if (/^PERIODO$/.test(u)) g.periodo = /^\d{6}$/.test(val) ? val : (g.periodo || '');
      else if (/^CARRERA$/.test(u)) g.carrera = val;
      else if (/^SEDE$/.test(u)) {}
      else if (!g.seccion) {
        const sm = u.match(/^SECCI?ON\s*0*(\d+)/);
        g.seccion = sm ? 'Sección ' + sm[1].padStart(2, '0') : t; g.secNo = sm ? String(+sm[1]) : '';
      }
    }
    if (!g.seccion) g.seccion = 'Grilla en ' + cellRef(ri, ci);
    if (opts.carreraExcel && g.carrera && !opts.carreraExcel.test(g.carrera)) {
      avisos.push({nivel: 'corregido', tipo: 'otra-carrera', hoja: title, seccion: g.seccion, celda: cellRef(ri, ci), msg: `Grilla de otra carrera ("${g.carrera}"): se ignoró.`});
      return;
    }
    // día repetido en el encabezado
    const seen = {};
    for (const [c, d] of dayCols) (seen[d] ??= []).push(c);
    const dupDays = Object.entries(seen).filter(([, cs]) => cs.length > 1);
    // módulos
    const filas = [];
    for (let k = ri + 1; k < rows.length; k++) {
      const t = String(at(k, ci)).trim();
      if (/^M[OÓ]DULOS?$|^SECCI|^SEDE$|^PERIODO$|^CARRERA$/i.test(t)) break;
      const mod = parseModulo(t); if (mod) filas.push([k, mod]);
    }
    const gb = [];
    for (const [k, [start, end]] of filas) for (const [c, d] of dayCols) {
      const v = at(k, c); if (!String(v).trim() || /BLOQUE PROTEGIDO/i.test(v)) continue;
      const ps = parseCell(v); if (!ps) continue;
      for (const p of ps) {
        if (!/[A-Za-zÁÉÍÓÚÑ]{3}/.test(p.name)) continue;
        gb.push({...p, sheet: title, seccion: g.seccion, secCol: g.secNo, grid: g.seccion, celda: cellRef(k, c), col: c, d, start, end, periodo: g.periodo});
      }
    }
    for (const [d, cs] of dupDays) {
      const cols = cs.map(colName).join(' y ');
      // ¿qué ramos topan entre las columnas repetidas?
      const topes = new Map();
      for (const [k, [start]] of filas) {
        const en = cs.map(c => gb.find(b => b.col === c && b.start === start)).filter(Boolean);
        if (en.length > 1) { const key = en.map(b => `${b.name}${b.nrc ? ' (' + b.nrc + ')' : ''}`).join(' con ');
          const t = topes.get(key) || {desde: start, hasta: start}; t.hasta = filas.find(f => f[1][0] === start)[1][1]; topes.set(key, t); }
      }
      const det = [...topes].map(([k, t]) => `${k} de ${t.desde.slice(0, 2)}:${t.desde.slice(2)} a ${t.hasta.slice(0, 2)}:${t.hasta.slice(2)}`).join('; ');
      avisos.push({nivel: 'revisar', tipo: 'dia-repetido', hoja: title, seccion: g.seccion, celda: cs.map(c => cellRef(ri, c)).join(', '),
        msg: `El encabezado repite ${DIAS[d].toUpperCase()} en las columnas ${cols}. Se dejaron ambas columnas como ${DIAS[d]}${det ? `, pero quedan topando: ${det}` : ''}. Revisa qué día corresponde a la segunda columna.`});
    }
    grids.push({...g, celda: cellRef(ri, ci), bloques: gb});
    blocks.push(...gb);
  }));
  return {blocks, avisos, grids};
}

const CARRERA_AJENA = /tech|detalle|c[oó]digo/i;
export function parseWorkbook(sheets, fileName = '', opts = {}) {
  const avisos = [], grids = [];
  for (const [title, rows] of sheets) {
    if (CARRERA_AJENA.test(title)) { avisos.push({nivel: 'corregido', tipo: 'hoja-ignorada', hoja: title, msg: 'Hoja de otra carrera o de referencia: se ignoró.'}); continue; }
    const r = parseSheet(title, rows, opts);
    avisos.push(...r.avisos); grids.push(...r.grids);
  }
  // período: el de cada grilla; si falta, el más común del archivo o el del nombre del archivo
  const cnt = {}; grids.forEach(g => { if (g.periodo) cnt[g.periodo] = (cnt[g.periodo] || 0) + g.bloques.length; });
  const comun = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  const deNombre = (String(fileName).match(/20\d\d[1-3]0/) || [])[0];
  const periodos = {};
  for (const g of grids) {
    let per = g.periodo;
    if (!per) {
      per = comun || deNombre || fileName || 'sin período';
      avisos.push({nivel: 'corregido', tipo: 'periodo-vacio', hoja: g.hoja, seccion: g.seccion, celda: g.celda,
        msg: g.bloques.length
          ? `PERIODO vacío: se usó ${per} (${comun ? 'deducido del resto del archivo' : deNombre ? 'deducido del nombre del archivo' : 'sin datos para deducirlo'}).`
          : 'PERIODO vacío en una sección sin horarios: no afecta.'});
    }
    g.bloques.forEach(b => b.periodo = per);
    if (g.bloques.length) (periodos[per] ??= []).push(...g.bloques);
  }
  // NRC y docentes faltantes, agrupados por hoja + sección
  const porSeccion = (pred) => {
    const m = new Map();
    for (const g of grids) for (const b of g.bloques) if (pred(b)) {
      const k = g.hoja + '|' + g.seccion; if (!m.has(k)) m.set(k, {hoja: g.hoja, seccion: g.seccion, ramos: new Map()});
      const r = m.get(k).ramos; r.set(b.name, (r.get(b.name) || []).concat(b.celda));
    }
    return [...m.values()];
  };
  for (const s of porSeccion(b => b.nrcVacio)) for (const [ramo, celdas] of s.ramos)
    avisos.push({nivel: 'revisar', tipo: 'nrc-vacio', hoja: s.hoja, seccion: s.seccion, celda: celdas.join(', '), ramo,
      msg: 'La celda dice "NRC -" pero no trae el número. Se ligó por número de sección.'});
  for (const s of porSeccion(b => !b.nrc && !b.nrcVacio))
    avisos.push({nivel: 'revisar', tipo: 'sin-nrc', hoja: s.hoja, seccion: s.seccion, ramo: [...s.ramos.keys()].join(', '),
      celda: [...s.ramos.values()].flat().length + ' celdas',
      msg: 'NRC no informado en el Excel. Cátedra, laboratorio y ayudantía se ligaron por número de sección.'});
  for (const s of porSeccion(b => !b.doc && !b.alt))
    avisos.push({nivel: 'revisar', tipo: 'sin-docente', hoja: s.hoja, seccion: s.seccion, ramo: [...s.ramos.keys()].join(', '),
      celda: [...s.ramos.values()].flat().length + ' celdas', msg: 'Docente no informado (celda vacía o "-").'});
  // electivos con varios NRC en una celda
  const multi = new Map();
  for (const g of grids) for (const b of g.bloques) if (b.alt) {
    const k = g.hoja + '|' + g.seccion + '|' + b.name; if (!multi.has(k)) multi.set(k, {hoja: g.hoja, seccion: g.seccion, ramo: b.name, nrcs: new Set(), celda: b.celda});
    multi.get(k).nrcs.add(b.nrc);
  }
  for (const m of multi.values()) avisos.push({nivel: 'corregido', tipo: 'multi-nrc', hoja: m.hoja, seccion: m.seccion, celda: m.celda, ramo: m.ramo,
    msg: `La celda trae ${m.nrcs.size} NRC (${[...m.nrcs].join(', ')}): se separaron en ${m.nrcs.size} opciones de inscripción.`});
  return {periodos, avisos};
}
