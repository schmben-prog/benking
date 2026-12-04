/* benking – minimal offline .xlsx reader (ZIP + SpreadsheetML via DecompressionStream, no dependencies). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BenkingXLSX = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  async function inflate(data) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([data]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  function readU16(b, o) { return b[o] | (b[o + 1] << 8); }
  function readU32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  // Returns Map filename -> Uint8Array
  async function unzip(buffer) {
    const bytes = new Uint8Array(buffer);
    // find End Of Central Directory
    let eocd = -1;
    for (let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 65536; i--) {
      if (readU32(bytes, i) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Keine gültige ZIP-Datei (EOCD fehlt)');
    const count = readU16(bytes, eocd + 10);
    let offset = readU32(bytes, eocd + 16);
    const files = new Map();
    for (let i = 0; i < count; i++) {
      if (readU32(bytes, offset) !== 0x02014b50) break;
      const method = readU16(bytes, offset + 10);
      const compSize = readU32(bytes, offset + 20);
      const nameLen = readU16(bytes, offset + 28);
      const extraLen = readU16(bytes, offset + 30);
      const commentLen = readU16(bytes, offset + 32);
      const localOff = readU32(bytes, offset + 42);
      const name = new TextDecoder('utf-8').decode(bytes.subarray(offset + 46, offset + 46 + nameLen));
      // local header
      const lNameLen = readU16(bytes, localOff + 26);
      const lExtraLen = readU16(bytes, localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const raw = bytes.subarray(dataStart, dataStart + compSize);
      let content;
      if (method === 0) content = raw;
      else if (method === 8) content = await inflate(raw);
      else throw new Error('Nicht unterstützte ZIP-Kompression: ' + method);
      files.set(name, content);
      offset += 46 + nameLen + extraLen + commentLen;
    }
    return files;
  }

  function xmlText(xml, tag) {
    const m = xml.match(new RegExp('<' + tag + '(\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>'));
    return m ? m[2] : null;
  }

  function decodeEntities(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
      .replace(/&amp;/g, '&');
  }

  function parseSharedStrings(xml) {
    const strings = [];
    const re = /<si>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = re.exec(xml))) {
      const parts = m[1].match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
      strings.push(parts.map(p => decodeEntities(p.replace(/<\/?t[^>]*>/g, ''))).join(''));
    }
    return strings;
  }

  function colToIndex(ref) {
    let n = 0;
    for (const ch of ref) {
      if (ch >= 'A' && ch <= 'Z') n = n * 26 + (ch.charCodeAt(0) - 64);
      else break;
    }
    return n - 1;
  }

  function parseSheet(xml, shared) {
    const rows = [];
    const rowRe = /<row[^>]*>([\s\S]*?)<\/row>/g;
    let rm;
    while ((rm = rowRe.exec(xml))) {
      const cells = [];
      const cellRe = /<c\s([^>]*)>([\s\S]*?)<\/c>|<c\s([^>]*)\/>/g;
      let cm;
      while ((cm = cellRe.exec(rm[1]))) {
        const attrs = cm[1] || cm[3] || '';
        const body = cm[2] || '';
        const ref = (attrs.match(/r="([A-Z]+)\d+"/) || [])[1] || 'A';
        const idx = colToIndex(ref);
        const type = (attrs.match(/t="([^"]+)"/) || [])[1] || 'n';
        const vMatch = body.match(/<v>([\s\S]*?)<\/v>/);
        const isMatch = body.match(/<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/);
        let val = '';
        if (type === 's' && vMatch) val = shared[+vMatch[1]] ?? '';
        else if (type === 'inlineStr' && isMatch) val = decodeEntities(isMatch[1]);
        else if (type === 'str' && vMatch) val = decodeEntities(vMatch[1]);
        else if (type === 'b' && vMatch) val = vMatch[1] === '1' ? 'WAHR' : 'FALSCH';
        else if (vMatch) val = vMatch[1];
        while (cells.length <= idx) cells.push('');
        cells[idx] = val;
      }
      if (cells.some(c => String(c).trim() !== '')) rows.push(cells);
    }
    return rows;
  }

  // buffer: ArrayBuffer of .xlsx -> array of rows (array of string cells) of the first sheet
  async function readXLSX(buffer) {
    const files = await unzip(buffer);
    const sharedXml = files.get('xl/sharedStrings.xml');
    const shared = sharedXml ? parseSharedStrings(new TextDecoder('utf-8').decode(sharedXml)) : [];
    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wb = files.get('xl/workbook.xml');
    if (wb) {
      const wbXml = new TextDecoder('utf-8').decode(wb);
      const relMatch = wbXml.match(/<sheet[^>]*r:id="([^"]+)"/);
      if (relMatch) {
        const relsXml = files.get('xl/_rels/workbook.xml.rels');
        if (relsXml) {
          const rels = new TextDecoder('utf-8').decode(relsXml);
          const rel = rels.match(new RegExp('<Relationship[^>]*Id="' + relMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*Target="([^"]+)"'))
            || rels.match(new RegExp('<Relationship[^>]*Target="([^"]+)"[^>]*Id="' + relMatch[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"'));
          if (rel) {
            let t = rel[1];
            if (!t.startsWith('xl/')) t = 'xl/' + t.replace(/^\//, '');
            if (files.get(t)) sheetPath = t;
          }
        }
      }
    }
    const sheetXml = files.get(sheetPath);
    if (!sheetXml) throw new Error('Kein Arbeitsblatt gefunden');
    return parseSheet(new TextDecoder('utf-8').decode(sheetXml), shared);
  }

  return { readXLSX, unzip };
});
