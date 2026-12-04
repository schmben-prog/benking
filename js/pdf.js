/* benking – minimal offline PDF text extractor (no dependencies).
   Handles FlateDecode content streams, Tj/TJ/'/" operators, WinAnsi + ToUnicode CMaps. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BenkingPDF = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function trimStreamEnd(data) {
    let end = data.length;
    while (end > 0 && (data[end - 1] === 10 || data[end - 1] === 13 || data[end - 1] === 32)) end--;
    return data.subarray(0, end);
  }

  async function inflate(data) {
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([trimStreamEnd(data)]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // WinAnsi (CP1252) byte -> char for 0x80..0x9F and general mapping
  const WINANSI_EXTRA = {
    0x80: '€', 0x82: '‚', 0x83: 'ƒ', 0x84: '„', 0x85: '…', 0x86: '†', 0x87: '‡',
    0x88: 'ˆ', 0x89: '‰', 0x8A: 'Š', 0x8B: '‹', 0x8C: 'Œ', 0x8E: 'Ž', 0x91: '‘',
    0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—', 0x98: '˜',
    0x99: '™', 0x9A: 'š', 0x9B: '›', 0x9C: 'œ', 0x9E: 'ž', 0x9F: 'Ÿ'
  };

  function winAnsiDecode(bytes) {
    let out = '';
    for (const b of bytes) {
      if (b < 0x80) out += String.fromCharCode(b);
      else if (b >= 0xA0) out += String.fromCharCode(b);
      else out += WINANSI_EXTRA[b] || String.fromCharCode(b);
    }
    return out;
  }

  function latin1Decode(bytes) {
    let out = '';
    for (const b of bytes) out += String.fromCharCode(b);
    return out;
  }

  // Parse a ToUnicode CMap (bfchar / bfrange)
  function parseToUnicode(cmapBytes) {
    const text = latin1Decode(cmapBytes);
    const map = {};
    const bfchar = text.match(/beginbfchar([\s\S]*?)endbfchar/);
    if (bfchar) {
      const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let m;
      while ((m = re.exec(bfchar[1]))) {
        const code = parseInt(m[1], 16);
        const hex = m[2];
        let s = '';
        for (let i = 0; i + 1 < hex.length + 1; i += 2) s += String.fromCodePoint(parseInt(hex.substr(i, 2), 16));
        map[code] = s;
      }
    }
    const bfrange = text.match(/beginbfrange([\s\S]*?)endbfrange/);
    if (bfrange) {
      const re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let m;
      while ((m = re.exec(bfrange[1]))) {
        const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16), start = parseInt(m[3], 16);
        for (let c = lo; c <= hi && c - lo < 65536; c++) map[c] = String.fromCodePoint(start + (c - lo));
      }
    }
    return map;
  }

  function findObjects(buf) {
    // returns array of {num, body} for "N G obj ... endobj"
    const text = latin1Decode(buf);
    const objects = [];
    const re = /(\d+)\s+(\d+)\s+obj([\s\S]*?)endobj/g;
    let m;
    while ((m = re.exec(text))) {
      objects.push({ num: +m[1], body: m[3], offset: m.index });
    }
    return { objects, text };
  }

  function extractStreamData(body, buf, absStart) {
    const sIdx = body.indexOf('stream');
    if (sIdx < 0) return null;
    let start = sIdx + 6;
    if (body[start] === '\r' && body[start + 1] === '\n') start += 2;
    else if (body[start] === '\n') start += 1;
    const eIdx = body.lastIndexOf('endstream');
    if (eIdx < 0) return null;
    return buf.subarray(absStart + start, absStart + eIdx);
  }

  // Tokenize a content stream and reconstruct text per text-showing operator
  function extractTextFromContent(data, fontMap) {
    // fontMap: fontResourceName -> decode function
    const s = latin1Decode(data);
    let out = '';
    let currentFont = null;
    let i = 0;
    const n = s.length;
    function readString() {
      // s[i] === '(' ; returns decoded raw byte string
      let depth = 1, j = i + 1, raw = '';
      while (j < n && depth > 0) {
        const c = s[j];
        if (c === '\\') {
          const nx = s[j + 1];
          if (nx === 'n') raw += '\n';
          else if (nx === 'r') raw += '\r';
          else if (nx === 't') raw += '\t';
          else if (nx >= '0' && nx <= '7') {
            let oct = nx; j++;
            while (j < n && s[j] >= '0' && s[j] <= '7' && oct.length < 3) { oct += s[j]; j++; }
            raw += String.fromCharCode(parseInt(oct, 8) & 0xFF);
            j--; // adjust
          } else raw += nx;
          j += 2;
        } else if (c === '(') { depth++; raw += c; j++; }
        else if (c === ')') { depth--; if (depth > 0) raw += c; j++; }
        else { raw += c; j++; }
      }
      i = j;
      return raw;
    }
    function readHexString() {
      const j = s.indexOf('>', i);
      const hex = s.slice(i + 1, j).replace(/[^0-9A-Fa-f]/g, '');
      i = j + 1;
      let raw = '';
      for (let k = 0; k + 1 < hex.length + 1; k += 2) raw += String.fromCharCode(parseInt(hex.substr(k, 2), 16));
      return raw;
    }
    function readName() {
      const j = i + 1;
      let k = j;
      while (k < n && !/[\s\[\]<>\/()]/g.test(s[k])) k++;
      const name = s.slice(j, k);
      i = k;
      return name;
    }
    function skipWs() { while (i < n && /\s/.test(s[i])) i++; }
    while (i < n) {
      const c = s[i];
      if (c === '(') { const raw = readString(); out += decodeWith(fontMap[currentFont], raw); }
      else if (c === '<') { const raw = readHexString(); out += decodeWith(fontMap[currentFont], raw); }
      else if (c === '/') { i++; const name = readName(); if (s.slice(i, i + 2) === 'Tf') { currentFont = name; } }
      else if (c === 'T' && s[i + 1] === '*') { out += '\n'; i += 2; }
      else if ((c === 'T' && s[i + 1] === 'd') || (c === 'T' && s[i + 1] === 'D')) {
        // line move: crude newline if vertical component negative and significant
        const m = s.slice(i).match(/^T[dD]\s+([-\d.]+)\s+([-\d.]+)/);
        if (m && Math.abs(parseFloat(m[2])) > 2) out += '\n';
        i += 2;
      }
      else if (c === 'T' && s[i + 1] === 'J') {
        // TJ array handled when we hit '['
        i += 2;
      }
      else if (c === '[') {
        // TJ array: strings and kerning numbers
        i++;
        let arrText = '';
        while (i < n && s[i] !== ']') {
          skipWs();
          if (s[i] === '(') { const raw = readString(); arrText += decodeWith(fontMap[currentFont], raw); }
          else if (s[i] === '<') { const raw = readHexString(); arrText += decodeWith(fontMap[currentFont], raw); }
          else if (s[i] === '-' && /[\d.]/.test(s[i + 1] || '')) {
            const m = s.slice(i).match(/^-?[\d.]+/);
            const kern = parseFloat(m[0]);
            if (kern < -100) arrText += ' ';
            i += m[0].length;
          } else i++;
        }
        if (s[i] === ']') i++;
        out += arrText;
      }
      else if ((c === "'") || (c === '"')) { out += '\n'; i++; if (c === '"') i++; }
      else i++;
    }
    return out;
  }

  function decodeWith(decoder, raw) {
    if (!decoder) return winAnsiDecode(toBytes(raw));
    return decoder(toBytes(raw));
  }

  function toBytes(str) {
    const b = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) b[i] = str.charCodeAt(i) & 0xFF;
    return b;
  }

  async function extractText(buffer) {
    const buf = new Uint8Array(buffer);
    const { objects, text } = findObjects(buf);
    for (const o of objects) {
      const idx = text.indexOf('obj', o.offset);
      o._absStart = idx + 3;
    }
    // Build font decoders: find font objects with /ToUnicode or /Encoding
    const fontDecoders = {}; // objNum -> decode fn
    const toUnicodeByFont = {};
    for (const o of objects) {
      if (o.body.includes('/ToUnicode')) {
        const ref = o.body.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
        if (ref) toUnicodeByFont[o.num] = +ref[1];
      }
    }
    // decode ToUnicode streams
    const unicodeMaps = {};
    for (const o of objects) {
      if (toUnicodeByFont[o.num] !== undefined) continue;
      if (o.body.includes('/FlateDecode') && o.body.length < 200000) {
        try {
          const data = extractStreamData(o.body, buf, o._absStart);
          if (data) {
            const dec = await inflate(data);
            if (latin1Decode(dec).includes('beginbfchar') || latin1Decode(dec).includes('beginbfrange')) {
              unicodeMaps[o.num] = parseToUnicode(dec);
            }
          }
        } catch (e) { /* ignore */ }
      }
    }
    // map font resource names (e.g. /F1) in page content to decoders via font objects
    const fontNameToObj = {};
    for (const o of objects) {
      const bm = o.body.match(/\/BaseFont\s*\/([A-Za-z0-9+\-]+)/);
      const tu = o.body.match(/\/ToUnicode\s+(\d+)\s+\d+\s+R/);
      const enc = o.body.match(/\/Encoding\s*\/([A-Za-z0-9]+)/);
      let decoder = null;
      if (tu && unicodeMaps[+tu[1]]) {
        const map = unicodeMaps[+tu[1]];
        decoder = (bytes) => {
          let out = '';
          for (const b of bytes) out += map[b] || winAnsiDecode([b]);
          return out;
        };
      } else if (!enc || /WinAnsi|CP1252|Standard/i.test(enc[1])) {
        decoder = winAnsiDecode;
      } else {
        decoder = winAnsiDecode; // best effort
      }
      // find resource name: look in other objects for /Font << /F1 12 0 R >>
      fontDecoders[o.num] = decoder;
    }
    // Build resource name -> objNum from any object containing /Font << ... /Name N 0 R ... >>
    const resRe = /\/([A-Za-z0-9]+)\s+(\d+)\s+\d+\s+R/g;
    for (const o of objects) {
      if (o.body.includes('/Font')) {
        let m;
        while ((m = resRe.exec(o.body))) {
          if (fontDecoders[+m[2]]) fontNameToObj[m[1]] = +m[2];
        }
      }
    }
    const fontMap = {};
    for (const name of Object.keys(fontNameToObj)) {
      fontMap[name] = fontDecoders[fontNameToObj[name]];
    }
    // Extract text from all FlateDecode (or uncompressed) streams that look like content streams
    let fullText = '';
    for (const o of objects) {
      if (!o.body.includes('stream')) continue;
      const isContent = /\/FlateDecode/.test(o.body) || (!/\/FontFile|\/Image|\/Metadata|\/XObject/.test(o.body) && o.body.length < 500000);
      if (!isContent) continue;
      let data = extractStreamData(o.body, buf, o._absStart);
      if (!data) continue;
      if (/\/FlateDecode/.test(o.body)) {
        try { data = await inflate(data); } catch (e) { continue; }
      }
      const s = latin1Decode(data);
      if (!/BT|Tj|TJ/.test(s)) continue;
      fullText += extractTextFromContent(data, fontMap) + '\n';
    }
    // normalize
    return fullText
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return { extractText };
});
