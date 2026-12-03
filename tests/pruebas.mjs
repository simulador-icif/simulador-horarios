// Pruebas automáticas: npm test
// Usan los Excel de la carpeta excel/ (no se suben al repositorio porque traen RUT de docentes).
// Las pruebas de cada Excel conocido se activan según el período que trae el archivo:
//   202520 → V5-Modelo_Planificacion (INFORMÁTICA)   202610 → Horarios_2026   202620 → Planificación_202620
import {readFile, readdir} from 'node:fs/promises';
import {CARRERAS} from '../js/carrera.js';
import {buildOffer, available, enumerate, recommend, metrics, puedeAgregar, nivelActual, bloqueadosPorPrerrequisito} from '../js/horarios.js';
import {readXlsx} from '../js/xlsx.js';
import {parseWorkbook, parseCell} from '../js/parser.js';

const car = CARRERAS[0];
let fallas = 0, ok = 0;
const check = (cond, msg) => { if (cond) ok++; else { fallas++; console.error('  ✗ ' + msg); } };
const titulo = t => console.log('\n' + t);

// ---------------------------------------------------------------- carrera
titulo('Carrera: créditos por semestre y límite');
const esperado = {1: 30, 2: 29, 3: 27, 4: 33, 5: 32, 6: 28, 7: 29, 8: 43, 9: 28, 10: 44, 11: 22};
for (const {sem, total} of car.creditosPorSemestre) check(total === esperado[sem], `S${sem}: ${total} SCT (esperado ${esperado[sem]})`);
const s8 = car.creditosPorSemestre.find(s => s.sem === 8), s10 = car.creditosPorSemestre.find(s => s.sem === 10);
check(s8.paraLimite === 31 && s10.paraLimite === 32, 'S8 y S10 sin prácticas deben quedar en 31 y 32 SCT');
check(car.creditosPorSemestre.every(s => s.paraLimite <= car.limiteDefecto), 'ningún semestre (sin prácticas) supera el límite por defecto');
check(car.maxInscribible === null && car.maxPendiente && car.limiteDefecto === 33, 'el máximo del reglamento queda pendiente y se usa el provisorio (33)');
check(!car.cuentaParaLimite(car.BY_ID[60]) && !car.cuentaParaLimite(car.BY_ID[61]), 'las prácticas no cuentan para el límite');

// ---------------------------------------------------------------- celdas
titulo('Lector: variantes de celda');
const multi = parseCell('COMUNICACIÓN I\n13085 - COMUNICACIÓN EN CONTEXTO\n13086 - COMUNICACIÓN EN CONTEXTO\n13091 - COMUNICACIÓN EN CONTEXTO');
check(multi.length === 3 && multi.every(p => p.alt) && multi.map(p => p.nrc).join() === '13085,13086,13091', 'celda con varios NRC se separa en opciones');
const vacio = parseCell('FISICA MECANICA\nNRC -\nHECTOR ALARCON\nLAB SALUD/ING/ FIS BIOFIS\nLAB 1,2')[0];
check(vacio.nrc === '' && vacio.nrcVacio && vacio.type === 'LAB' && vacio.secN === '1' && vacio.doc === 'HECTOR ALARCON', '"NRC -" vacío se detecta y conserva docente y laboratorio');
const sinLinea = parseCell('ÁLGEBRA\nCAROLA MUÑOZ\nTEO-3')[0];
check(sinLinea.nrc === '' && sinLinea.secN === '3' && sinLinea.doc === 'CAROLA MUÑOZ', 'celda sin línea NRC: se lee sección 3 y docente');
const ligado = parseCell('FÍSICA MÉCANICA ( 20781 - 20780 )\nID: 1\nDOC\nLAB 1,1')[0];
check(ligado.nrc === '20781' && ligado.parent === '20780', 'NRC ligado tolera espacios dentro del paréntesis');
const conId = parseCell('ALGEBRA LINEAL\nID: 267531129\nMARILYN ZAMBRANO VIVAS\nREGULAR\nSALA DE CLASES\nTEO 1')[0];
check(conId.nrc === '' && conId.doc === 'MARILYN ZAMBRANO VIVAS' && conId.secN === '1', 'el ID (RUT del docente) no se confunde con un NRC');
check(parseCell('CALCULO II \nID: -\n-\n-\nTEO 1')[0].doc === '', 'docente "-" queda como no informado');
check(parseCell('CALCULO II \nID: 1\nX Y\nTEO 1')[0].espacios === true, 'espacio al final del nombre se detecta');

// ---------------------------------------------------------------- Excel
const dir = new URL('../excel/', import.meta.url);
const files = (await readdir(dir)).filter(f => /\.xlsx$/i.test(f) && !f.startsWith('~$')).sort();
if (!files.length) { console.error('\nCopia los Excel de planificación en la carpeta excel/ para correr las pruebas de archivos.'); process.exit(1); }
const vistos = new Set();
for (const f of files) {
  const buf = await readFile(new URL(f, dir));
  const {periodos, avisos} = parseWorkbook(await readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), f, {carreraExcel: car.carreraExcel});
  for (const [per, blocks] of Object.entries(periodos)) {
    vistos.add(per);
    titulo(`Excel ${f} (período ${per})`);
    const {offer, times, avisos: av2} = buildOffer(blocks, car);
    const todos = [...avisos, ...av2];
    const has = (tipo, pred = () => true) => todos.some(a => a.tipo === tipo && pred(a));
    const sinNrc = blocks.filter(b => !b.nrc).length;

    // reglas generales
    check(has('hoja-ignorada', a => /Tech/.test(a.hoja)), 'las hojas de otra carrera (Tech) se ignoran y se avisa');
    check(!blocks.some(b => /tech|detalle/i.test(b.sheet)), 'ningún bloque viene de hojas de otra carrera');
    check(todos.every(a => ['corregido', 'revisar'].includes(a.nivel) && a.msg), 'todas las advertencias tienen nivel y mensaje');
    for (const [id, opts] of Object.entries(offer)) for (const o of opts) {
      const n = t => o.parts.filter(p => p.type === t).length;
      const tag = `${car.BY_ID[id].nom} · ${o.sec} · ${o.parts.map(p => p.type + ' ' + (p.nrc || p.label)).join(' + ')}`;
      if (opts.some(x => x.parts.some(p => p.type === 'TEO'))) check(n('TEO') >= 1, `opción sin cátedra: ${tag}`);
      check(n('LAB') <= 1 && n('AYU') <= 1, `más de un lab o ayudantía: ${tag}`);
      check(!o.parts.every(p => p.type === 'AYU'), `ayudantía sola: ${tag}`);
      const teo = o.parts.find(p => p.type === 'TEO' && p.nrc);
      for (const p of o.parts) if (p.type !== 'TEO' && p.nrc && teo && blocks.some(b => b.nrc === p.nrc && b.parent))
        check(blocks.some(b => b.nrc === p.nrc && b.parent === teo.nrc), `NRC ${p.nrc} no cuelga de la cátedra ${teo.nrc}: ${tag}`);
    }
    // ayudantía obligatoria
    for (const [id, opts] of Object.entries(offer)) {
      const porCat = {}; for (const o of opts) { const t = o.parts.find(p => p.type === 'TEO'); if (t) (porCat[t.nrc || o.sec] ??= []).push(o); }
      for (const [cat, os] of Object.entries(porCat)) if (os.some(o => o.parts.some(p => p.type === 'AYU')))
        check(os.every(o => o.parts.some(p => p.type === 'AYU')), `${car.BY_ID[id].nom}: la cátedra ${cat} tiene opciones sin ayudantía`);
    }
    if (sinNrc) check(has('sin-nrc') || has('nrc-vacio'), 'los bloques sin NRC generan advertencia');
    check(!blocks.some(b => !b.doc && !b.alt) || has('sin-docente'), 'los docentes vacíos generan advertencia');
    for (const n of ['ARQUITECTURA DE COMPUTADORES', 'ANÁLISIS DE ALGORITMOS', 'AUDITORÍA DE SISTEMAS', 'ADMIN. Y DIREC. PROY. INFOR.', 'DCHO EMPRESA Y AMBIENTAL (A+S)'])
      if (blocks.some(b => b.name === n)) check(has('no-reconocido', a => a.ramo === n && a.nivel === 'revisar'), `"${n}" queda marcado para revisar`);

    // casos de cada Excel conocido
    if (per === '202620') {
      check(blocks.length === 443 && sinNrc === 443, `202620: 443 bloques sin NRC (hay ${blocks.length}, sin NRC ${sinNrc})`);
      const pv = todos.filter(a => a.tipo === 'periodo-vacio');
      check(['NIVEL 10', 'NIVEL 50', 'NIVEL 110'].every(h => pv.some(a => a.hoja === h)), '202620: PERIODO vacío detectado en todas las hojas NIVEL');
      check(has('labs-incoherentes', a => a.hoja === 'NIVEL 30' && a.seccion === 'Sección 01' && a.ramo === 'Física Mecánica'), '202620: labs incoherentes en Física Mecánica, NIVEL 30 Sección 01');
      check(has('labs-incoherentes', a => a.hoja === 'NIVEL 70' && a.seccion === 'Sección 01'), '202620: labs incoherentes en NIVEL 70 Sección 01');
      check(has('nombre-normalizado', a => /CALCULO II/.test(a.ramo)), '202620: "CALCULO II " con espacio se normaliza y se avisa');
      check(has('equivalencia', a => /FUNDAMENTO DE ESTRUCTURA DE DATOS/.test(a.ramo)), '202620: "FUNDAMENTO DE ESTRUCTURA DE DATOS" se reconoce por equivalencia');
    }
    if (per === '202520') {
      const pv = todos.filter(a => a.tipo === 'periodo-vacio');
      check(pv.some(a => a.hoja === 'NIVEL 40' && a.seccion === 'Sección 05') && pv.some(a => a.hoja === 'NIVEL 60' && a.seccion === 'Sección 04'), 'V5: PERIODO vacío en NIVEL 40 Sección 05 y NIVEL 60 Sección 04');
      check(has('nrc-vacio', a => a.hoja === 'ALTERNOS' && /FISICA/.test(a.ramo)), 'V5: "NRC -" vacío en Física Mecánica (ALTERNOS)');
      check(has('sin-nrc', a => /ÁLGEBRA/.test(a.ramo)) && has('sin-nrc', a => /CALCULO I/.test(a.ramo)), 'V5: celdas sin línea NRC (Álgebra, Cálculo I) se avisan');
      for (const [ramo, id, nrcs] of [['COMUNICACIÓN I', 10, ['13085', '13086', '13087', '13091']], ['ÉTICA', 51, ['13064', '13065', '13055']], ['RESPONSABILIDAD SOCIAL', 57, ['25689', '13079', '13080']]]) {
        check(has('multi-nrc', a => a.ramo === ramo), `V5: ${ramo} con varios NRC se avisa`);
        const ofr = new Set((offer[id] || []).flatMap(o => o.parts.map(p => p.nrc)));
        check(nrcs.every(n => ofr.has(n)), `V5: cada NRC de ${ramo} es una opción inscribible (${nrcs.join(', ')})`);
      }
    }
    if (per === '202610') {
      check(sinNrc === 0, `Horarios_2026: todos los bloques traen NRC (sin NRC: ${sinNrc})`);
      for (const h of ['NIVEL 30', 'NIVEL 20 (alternos)'])
        check(has('dia-repetido', a => a.hoja === h && a.seccion === 'Sección 03' && /LUNES/.test(a.msg)), `Horarios_2026: LUNES repetido en ${h} Sección 03`);
      check(has('dia-repetido', a => a.hoja === 'NIVEL 30' && /22329/.test(a.msg) && /20781/.test(a.msg)), 'Horarios_2026: se avisa el tope de Comunicación y Argumentación (22329) con Física Mecánica (20781)');
      check(blocks.some(b => b.sheet === 'NIVEL 30' && b.nrc === '22329'), 'Horarios_2026: los bloques de la columna repetida no se descartan');
      check(has('nombre-normalizado', a => /FÍSICA MÉCANICA/.test(a.ramo)), 'Horarios_2026: "FÍSICA MÉCANICA" se normaliza');
    }

    // estudiantes de ejemplo: límite, orden y topes
    for (const hasta of [0, 1, 2, 3, 5, 7]) {
      const ap = new Set(car.MALLA.filter(r => r.sem <= hasta && !car.esPractica(r)).map(r => r.id));
      const avl = available(ap, offer, car);
      const ORD = {atrasado: 0, actual: 1, adelantar: 2};
      check(avl.every((r, i) => !i || ORD[avl[i - 1].cat] <= ORD[r.cat]), `sem. ${hasta}: actuales antes que adelantar`);
      const sel = avl.filter(a => recommend(avl, car.limiteDefecto, car).includes(a.id));
      check(car.creditosLimite(sel) <= car.limiteDefecto, `sem. ${hasta}: la recomendación respeta el límite (${car.creditosLimite(sel)} SCT)`);
      const ex = avl.find(r => r.opts.length && car.cuentaParaLimite(r) && !sel.includes(r) && car.creditosLimite(sel) + r.cr > car.limiteDefecto);
      if (ex) check(!puedeAgregar(ex, sel, car.limiteDefecto, car).ok && /superarías el límite/.test(puedeAgregar(ex, sel, car.limiteDefecto, car).motivo), `sem. ${hasta}: ${ex.nom} queda bloqueado por créditos`);
      const nd = avl.find(r => !r.opts.length);
      if (nd) check(puedeAgregar(nd, [], 99, car).motivo === 'No se dicta en esta planificación', `sem. ${hasta}: ramo no dictado tiene su propio motivo`);
      const {combos, total} = enumerate(sel, {cap: 5000});
      for (const c of combos) {
        const v = new Set(); let tope = false;
        for (const o of c) for (const b of o.blocks) { const k = b.d + ':' + b.m; if (v.has(k)) tope = true; v.add(k); }
        check(!tope, `tope de horario con aprobados hasta sem. ${hasta}`);
        const m = metrics(c, times);
        check(m.freeDays.every(d => !c.some(o => o.blocks.some(b => b.d === d))), `día libre mal calculado (sem. ${hasta})`);
      }
      console.log(`  aprobado hasta sem. ${hasta}: semestre actual ${nivelActual(ap, car)} · ${sel.length} ramos recomendados (${car.creditosLimite(sel)} SCT) → ${total} horarios sin topes`);
    }
  }
}

// ---------------------------------------------------------------- semestre actual y prerrequisitos
titulo('Semestre actual y ramos bloqueados');
const debeCalc2 = new Set(car.MALLA.filter(r => r.sem <= 5 && ![12, 17, 22].includes(r.id) && !car.esPractica(r)).map(r => r.id));
check(nivelActual(debeCalc2, car) === 3, 'el semestre actual es el del ramo más atrasado (Cálculo II → 3)');
const avC = available(debeCalc2, {}, car);
check(avC.find(r => r.id === 12)?.cat === 'atrasado', 'Cálculo II aparece como atrasado si ya aprobó ramos de semestres posteriores');
check(bloqueadosPorPrerrequisito(debeCalc2, car).some(r => r.id === 17 && r.faltan.includes('Cálculo II')), 'Cálculo III aparece bloqueado por faltar Cálculo II');

console.log(`\nPeríodos probados: ${[...vistos].sort().join(', ')}`);
for (const p of ['202520', '202610', '202620']) if (!vistos.has(p)) console.log(`  (falta el Excel del período ${p} en excel/: sus pruebas específicas no se corrieron)`);
console.log(`\n${ok} comprobaciones correctas, ${fallas} fallas`);
process.exit(fallas ? 1 : 0);
