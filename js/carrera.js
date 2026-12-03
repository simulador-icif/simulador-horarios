// Registro de carreras y utilidades sobre su malla.
// Cada carrera vive en js/carreras/<id>.js; para sumar una nueva, impórtala y agrégala a CARRERAS.
import icinfUA from './carreras/icinf-ua.js';

export const deacc = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
// Normaliza un nombre de ramo: sin tildes, mayúsculas, sin "(EV. CICLO)", sin puntos ni espacios de más.
export const keyName = s => deacc(s).toUpperCase().replace(/\(EV\.? ?CICLO\)/g, '').replace(/[.()]/g, ' ').replace(/\s+/g, ' ').trim();

export function crearCarrera(def) {
  const MALLA = def.malla.map(([id, cod, nom, sem, cr, pre, area]) => ({id, cod, nom, sem, cr, pre, area}));
  const BY_ID = Object.fromEntries(MALLA.map(r => [r.id, r]));

  const prereqIds = r => {
    if (Array.isArray(r.pre)) return r.pre;
    const o = []; for (let i = r.pre.desde; i <= r.pre.hasta; i++) if (BY_ID[i]) o.push(i); return o;
  };
  const prereqText = r => Array.isArray(r.pre)
    ? (r.pre.length ? r.pre.map(i => BY_ID[i].nom).join(', ') : 'Sin prerrequisitos')
    : `Todos los ramos del 1 al ${r.pre.hasta} de la malla`;

  // cuántos ramos dependen (directa o indirectamente) de cada ramo
  const DESC = (() => {
    const kids = {}; MALLA.forEach(r => prereqIds(r).forEach(p => (kids[p] ??= []).push(r.id)));
    const memo = {};
    const walk = id => { if (memo[id]) return memo[id]; const s = new Set(); (kids[id] || []).forEach(k => { s.add(k); walk(k).forEach(x => s.add(x)); }); return memo[id] = s; };
    return Object.fromEntries(MALLA.map(r => [r.id, walk(r.id).size]));
  })();

  const esPractica = r => r.area === 'x';
  const cuentaParaLimite = r => def.practicasCuentanParaLimite || !esPractica(r);
  const creditosLimite = ramos => ramos.reduce((s, r) => s + (cuentaParaLimite(r) ? r.cr : 0), 0);

  const semestres = [...new Set(MALLA.map(r => r.sem))].sort((a, b) => a - b);
  const creditosPorSemestre = semestres.map(sem => {
    const rs = MALLA.filter(r => r.sem === sem);
    return {sem, total: rs.reduce((s, r) => s + r.cr, 0), paraLimite: creditosLimite(rs)};
  });

  const ALIAS = def.equivalencias || {};
  // devuelve {id, via}: via = 'malla' si el nombre coincide con la malla, 'equivalencia' si se usó la tabla de equivalencias
  const matchCourse = name => {
    const n = keyName(name);
    const hit = MALLA.find(r => keyName(r.nom) === n);
    if (hit) return {id: hit.id, via: 'malla'};
    if (ALIAS[n]) return {id: ALIAS[n], via: 'equivalencia'};
    return {id: 0, via: null};
  };

  return {
    id: def.id, nombre: def.nombre, universidad: def.universidad, carreraExcel: def.carreraExcel,
    MALLA, BY_ID, DESC, prereqIds, prereqText, matchCourse, semestres, creditosPorSemestre,
    esPractica, cuentaParaLimite, creditosLimite,
    maxInscribible: def.maxInscribible, maxProvisorio: def.maxProvisorio,
    maxPendiente: def.maxInscribible == null,
    limiteDefecto: def.maxInscribible ?? def.maxProvisorio,
    practicasCuentanParaLimite: !!def.practicasCuentanParaLimite,
  };
}

export const CARRERAS = [icinfUA].map(crearCarrera);
export const carreraPorId = id => CARRERAS.find(c => c.id === id) || CARRERAS[0];
