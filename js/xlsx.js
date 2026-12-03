// Lector mínimo de archivos .xlsx, sin librerías externas.
// Funciona igual en el navegador y en Node 18+ (usa DecompressionStream).
// Devuelve [[nombreHoja, filas]] donde filas es una matriz de strings.

const ENT = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'"};
const unescapeXml = s => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m));
const attrs = s => Object.fromEntries([...s.matchAll(/([\w:]+)="([^"]*)"/g)].map(m => [m[1], unescapeXml(m[2])]));
const texts = s => [...s.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1])).join('');

async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf), td = new TextDecoder();
  let eo = buf.byteLength - 22;
  while (eo >= 0 && dv.getUint32(eo, true) !== 0x06054b50) eo--;
  if (eo < 0) throw new Error('no parece un archivo .xlsx');
  const n = dv.getUint16(eo + 10, true);
  let p = dv.getUint32(eo + 16, true);
  const entries = {};
  for (let i = 0; i < n; i++) {
    const meth = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const lo = dv.getUint32(p + 42, true);
    entries[td.decode(u8.subarray(p + 46, p + 46 + nl))] = {meth, cs, lo};
    p += 46 + nl + el + cl;
  }
  return async name => {
    const f = entries[name]; if (!f) return null;
    const ln = dv.getUint16(f.lo + 26, true), le = dv.getUint16(f.lo + 28, true);
    const raw = u8.subarray(f.lo + 30 + ln + le, f.lo + 30 + ln + le + f.cs);
    if (f.meth === 0) return td.decode(raw);
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  };
}

export async function readXlsx(buf) {
  const read = await unzip(buf);
  const ss = await read('xl/sharedStrings.xml');
  const strings = ss ? [...ss.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => texts(m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, ''))) : [];
  const wb = await read('xl/workbook.xml'), rels = await read('xl/_rels/workbook.xml.rels');
  const target = Object.fromEntries([...rels.matchAll(/<Relationship\b([^>]*)\/?>/g)].map(m => { const a = attrs(m[1]); return [a.Id, a.Target]; }));
  const out = [];
  for (const m of wb.matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    let path = target[a['r:id']]; if (!path) continue;
    path = path.startsWith('/') ? path.slice(1) : 'xl/' + path.replace(/^\.\//, '');
    const xml = await read(path); if (!xml) continue;
    const rows = [];
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ca = attrs(c[1]), ref = (ca.r || '').match(/^([A-Z]+)(\d+)$/); if (!ref) continue;
      const col = [...ref[1]].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1, row = +ref[2] - 1;
      const body = c[2] || '', v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let val = '';
      if (ca.t === 's') val = strings[+v] ?? '';
      else if (ca.t === 'inlineStr') val = texts(body);
      else if (v != null) val = unescapeXml(v);
      (rows[row] ??= [])[col] = val;
    }
    out.push([a.name, Array.from(rows, r => Array.from(r || [], x => x ?? ''))]);
  }
  return out;
}
