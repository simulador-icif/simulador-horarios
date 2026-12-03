// Pruebas automáticas: npm test
// Revisan que las reglas de inscripción se cumplan con los Excel de planificación.
// Usa los Excel de la carpeta excel/ (no se suben al repositorio porque traen RUT de docentes).
import {readFile, readdir} from 'node:fs/promises';
import {MALLA, BY_ID} from '../js/malla.js';
import {buildOffer, available, enumerate, recommend, metrics} from '../js/horarios.js';
import {readXlsx} from '../js/xlsx.js';
import {parseWorkbook} from '../js/parser.js';

const dir = new URL('../excel/', import.meta.url);
const files = (await readdir(dir)).filter(f => /\.xlsx$/i.test(f) && !f.startsWith('~$')).sort();
if (!files.length) { console.error('Copia al menos un Excel de planificación en la carpeta excel/ para correr las pruebas.'); process.exit(1); }
const sets = [];
for (const f of files) {
  const buf = await readFile(new URL(f, dir));
  const byPer = parseWorkbook(await readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), f);
  for (const [key, blocks] of Object.entries(byPer)) sets.push({key, files: [f], blocks});
}
let fallas = 0, ok = 0;
const check = (cond, msg) => { if (cond) ok++; else { fallas++; console.error('  ✗ ' + msg); } };

for (const s of sets) {
  console.log(`\nPeríodo ${s.key} (${s.files.join(', ')})`);
  const {offer, times} = buildOffer(s.blocks);

  for (const [id, opts] of Object.entries(offer)) {
    const nom = BY_ID[id].nom;
    const conCatedra = opts.some(o => o.parts.some(p => p.type === 'TEO'));
    for (const o of opts) {
      const n = t => o.parts.filter(p => p.type === t).length;
      const tag = `${nom} · ${o.sec} · ${o.parts.map(p => p.type + ' ' + (p.nrc || p.label)).join(' + ')}`;
      // 1. si el ramo tiene cátedra, ninguna opción se inscribe sin ella
      check(!conCatedra || n('TEO') >= 1, `opción sin cátedra: ${tag}`);
      // 2. a lo más un laboratorio y una ayudantía por opción
      check(n('LAB') <= 1 && n('AYU') <= 1, `más de un lab o ayudantía: ${tag}`);
      // 3. NRC ligados: cada lab/ayudantía apunta a la cátedra de su misma opción
      const teo = o.parts.find(p => p.type === 'TEO' && p.nrc);
      for (const p of o.parts) if (p.type !== 'TEO' && p.nrc && teo && s.blocks.some(b => b.nrc === p.nrc && b.parent))
        check(s.blocks.some(b => b.nrc === p.nrc && b.parent === teo.nrc), `NRC ${p.nrc} no cuelga de la cátedra ${teo.nrc}: ${tag}`);
      // 4. una ayudantía nunca va sola
      check(!o.parts.every(p => p.type === 'AYU'), `ayudantía sola: ${tag}`);
    }
    // 5. ayudantía obligatoria: si una cátedra tiene ayudantía, todas sus opciones la incluyen
    const porCatedra = {};
    for (const o of opts) { const t = o.parts.find(p => p.type === 'TEO'); if (t) (porCatedra[t.nrc || o.sec] ??= []).push(o); }
    for (const [cat, os] of Object.entries(porCatedra)) {
      const tiene = os.some(o => o.parts.some(p => p.type === 'AYU'));
      check(!tiene || os.every(o => o.parts.some(p => p.type === 'AYU')), `${nom}: la cátedra ${cat} tiene opciones sin ayudantía`);
    }
  }

  // 6. estudiantes de ejemplo: todos los horarios generados son sin topes y las métricas cuadran
  for (const hasta of [0, 1, 2, 3, 5, 7]) {
    const ap = new Set(MALLA.filter(r => r.sem <= hasta && r.area !== 'x').map(r => r.id));
    const av = available(ap, offer);
    const sel = av.filter(a => recommend(av, 30).includes(a.id));
    const {combos, total} = enumerate(sel, {cap: 5000});
    for (const c of combos) {
      const vistos = new Set(); let tope = false;
      for (const o of c) for (const b of o.blocks) { const k = b.d + ':' + b.m; if (vistos.has(k)) tope = true; vistos.add(k); }
      check(!tope, `tope de horario con aprobados hasta sem. ${hasta}`);
      const m = metrics(c, times);
      check(m.freeDays.every(d => !c.some(o => o.blocks.some(b => b.d === d))), `día libre mal calculado (sem. ${hasta})`);
    }
    console.log(`  aprobado hasta sem. ${hasta}: ${sel.length} ramos recomendados → ${total} horarios sin topes`);
  }
}
console.log(`\n${ok} comprobaciones correctas, ${fallas} fallas`);
process.exit(fallas ? 1 : 0);
