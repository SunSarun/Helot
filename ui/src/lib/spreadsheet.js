// Spreadsheet files for Export and Import, written and read in the browser without extra packages.
// An Excel workbook (.xlsx) is a zip package of XML parts; CSV is plain text.

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
const MAX_PART_BYTES = 64 * 1024 * 1024;
const MAX_COLUMNS = 200;
const MAX_CELL = 32767;
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DAY_MS = 86400000;
const EPOCH_1900 = Date.UTC(1899, 11, 30);
const EPOCH_1904 = Date.UTC(1904, 0, 1);

// A file the person needs to change before it can be read; the message is shown as is.
export class SpreadsheetError extends Error {}

// ---- Writing --------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i += 1) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

async function deflate(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function zip(parts, type) {
  const encoder = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const part of parts) {
    const name = encoder.encode(part.name);
    const raw = encoder.encode(part.data);
    const packed = await deflate(raw);
    const method = packed && packed.length < raw.length ? 8 : 0;
    const body = method ? packed : raw;
    const crc = crc32(raw);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(8, method, true);
    local.setUint16(10, time, true);
    local.setUint16(12, day, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, raw.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(local, name, body);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    entry.setUint16(6, 20, true);
    entry.setUint16(10, method, true);
    entry.setUint16(12, time, true);
    entry.setUint16(14, day, true);
    entry.setUint32(16, crc, true);
    entry.setUint32(20, body.length, true);
    entry.setUint32(24, raw.length, true);
    entry.setUint16(28, name.length, true);
    entry.setUint32(42, offset, true);
    central.push(entry, name);
    offset += 30 + name.length + body.length;
  }
  const size = central.reduce((total, part) => total + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, parts.length, true);
  end.setUint16(10, parts.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type });
}

const INVALID_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

function xmlText(value) {
  return String(value).replace(INVALID_XML, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function columnName(index) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

// A date key (YYYY-MM-DD) as an Excel day number, or null.
function excelDay(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || '');
  return match ? (Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) - EPOCH_1900) / DAY_MS : null;
}

// Cell styles in styles.xml: 0 normal, 1 header, 2 date, 3 money, 4 text.
const STYLE = { date: 2, money: 3, text: 4 };

function cellXml(ref, value, type) {
  if (value == null || value === '') return '';
  if (type === 'number' || type === 'money') {
    const number = typeof value === 'number' ? value : Number(value);
    if (Number.isFinite(number)) return `<c r="${ref}"${type === 'money' ? ' s="3"' : ''}><v>${number}</v></c>`;
  }
  if (type === 'date') {
    const day = excelDay(value);
    if (day != null) return `<c r="${ref}" s="2"><v>${day}</v></c>`;
  }
  const text = String(value).slice(0, MAX_CELL);
  return `<c r="${ref}" t="inlineStr" s="${STYLE.text}"><is><t xml:space="preserve">${xmlText(text)}</t></is></c>`;
}

function sheetXml({ columns, rows }) {
  const last = columnName(columns.length - 1);
  const range = `A1:${last}${rows.length + 1}`;
  const header = columns.map((column, index) =>
    `<c r="${columnName(index)}1" t="inlineStr" s="1"><is><t xml:space="preserve">${xmlText(column.header)}</t></is></c>`).join('');
  const body = rows.map((row, rowIndex) => {
    const number = rowIndex + 2;
    const cells = columns.map((column, index) => cellXml(`${columnName(index)}${number}`, row[index], column.type)).join('');
    return `<row r="${number}">${cells}</row>`;
  }).join('');
  // Column formats also apply to cells typed in later, so a phone number keeps its leading zero.
  const widths = columns.map((column, index) => {
    const style = { text: STYLE.text, date: STYLE.date, money: STYLE.money }[column.type || 'text'];
    return `<col min="${index + 1}" max="${index + 1}" width="${column.width || 18}"${style ? ` style="${style}"` : ''} customWidth="1"/>`;
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<worksheet xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">`
    + `<dimension ref="${range}"/>`
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + `<cols>${widths}</cols>`
    + `<sheetData><row r="1">${header}</row>${body}</sheetData>`
    + `<autoFilter ref="${range}"/>`
    + '</worksheet>';
}

const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  + `<styleSheet xmlns="${MAIN_NS}">`
  + '<numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="#,##0.00"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="5">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '</cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';

function sheetName(name, index) {
  const clean = String(name || '').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return clean || `Sheet${index + 1}`;
}

// sheets: [{ name, columns: [{ header, type: text|number|money|date, width }], rows: [[cell, ...], ...] }]
export async function xlsxBlob(sheets) {
  const names = sheets.map((sheet, index) => sheetName(sheet.name, index));
  const workbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<workbook xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">`
    + '<bookViews><workbookView/></bookViews>'
    + `<sheets>${names.map((name, index) => `<sheet name="${xmlText(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets>`
    + `<definedNames>${sheets.map((sheet, index) => {
      const quoted = `'${names[index].replaceAll("'", "''")}'`;
      const range = `$A$1:$${columnName(sheet.columns.length - 1)}$${sheet.rows.length + 1}`;
      return `<definedName name="_xlnm._FilterDatabase" localSheetId="${index}" hidden="1">${xmlText(`${quoted}!${range}`)}</definedName>`;
    }).join('')}</definedNames>`
    + '</workbook>';
  const relations = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<Relationships xmlns="${PACKAGE_REL_NS}">`
    + sheets.map((sheet, index) => `<Relationship Id="rId${index + 1}" Type="${REL_NS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${sheets.length + 1}" Type="${REL_NS}/styles" Target="styles.xml"/>`
    + '</Relationships>';
  const types = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
    + sheets.map((sheet, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
    + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    + '</Types>';
  const root = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  return zip([
    { name: '[Content_Types].xml', data: types },
    { name: '_rels/.rels', data: root },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: relations },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((sheet, index) => ({ name: `xl/worksheets/sheet${index + 1}.xml`, data: sheetXml(sheet) })),
  ], XLSX_TYPE);
}

function csvCell(value, type) {
  if (value == null) return '';
  if ((type === 'number' || type === 'money') && typeof value === 'number') return type === 'money' ? value.toFixed(2) : String(value);
  let text = String(value);
  // A cell starting like a formula is kept as text, so a spreadsheet never runs it.
  if (/^[=+\-@]/.test(text.trimStart()) || /^[\t\r]/.test(text)) text = `'${text}`;
  return /[",;\r\n\t]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

// One sheet as CSV. The byte order mark lets Excel read Khmer and Chinese text.
export function csvBlob({ columns, rows }) {
  const lines = [columns.map((column) => csvCell(column.header, 'text')).join(',')];
  for (const row of rows) lines.push(columns.map((column, index) => csvCell(row[index], column.type)).join(','));
  return new Blob([`\uFEFF${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' });
}

export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Reading --------------------------------------------------------------------------------

const UNREADABLE = 'This file could not be read. Save it again as an Excel workbook (.xlsx) or CSV, then import it.';

function zipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new SpreadsheetError(UNREADABLE);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const entries = new Map();
  for (let index = 0; index < count; index += 1) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) throw new SpreadsheetError(UNREADABLE);
    const nameLength = view.getUint16(at + 28, true);
    const name = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength));
    entries.set(name.replace(/^\/+/, ''), {
      method: view.getUint16(at + 10, true),
      packed: view.getUint32(at + 20, true),
      size: view.getUint32(at + 24, true),
      offset: view.getUint32(at + 42, true),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return { view, entries };
}

async function inflate(bytes, view, entry) {
  if (entry.size > MAX_PART_BYTES) throw new SpreadsheetError('This file is too large to import. Split it into smaller files.');
  const { offset } = entry;
  if (offset + 30 > bytes.length || view.getUint32(offset, true) !== 0x04034b50) throw new SpreadsheetError(UNREADABLE);
  const start = offset + 30 + view.getUint16(offset + 26, true) + view.getUint16(offset + 28, true);
  const data = bytes.subarray(start, start + entry.packed);
  if (entry.method === 0) return data;
  if (entry.method !== 8) throw new SpreadsheetError(UNREADABLE);
  if (typeof DecompressionStream === 'undefined') {
    throw new SpreadsheetError('This browser cannot open Excel files. Save the sheet as CSV and import that instead.');
  }
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const pieces = [];
  let total = 0;
  for (;;) {
    let step;
    try {
      step = await reader.read();
    } catch {
      throw new SpreadsheetError(UNREADABLE);
    }
    if (step.done) break;
    total += step.value.length;
    if (total > MAX_PART_BYTES) {
      reader.cancel();
      throw new SpreadsheetError('This file is too large to import. Split it into smaller files.');
    }
    pieces.push(step.value);
  }
  const out = new Uint8Array(total);
  let position = 0;
  for (const piece of pieces) {
    out.set(piece, position);
    position += piece.length;
  }
  return out;
}

function parseXml(text) {
  // Workbooks never need a document type; refusing one rules out entity tricks.
  if (/<!DOCTYPE/i.test(text)) throw new SpreadsheetError(UNREADABLE);
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new SpreadsheetError(UNREADABLE);
  return doc;
}

const elements = (node, name) => (node ? [...node.getElementsByTagNameNS('*', name)] : []);
const child = (node, name) => (node ? [...node.children].find((item) => item.localName === name) : undefined);
// Text of a string item, without phonetic hints.
const runText = (node) => elements(node, 't').filter((item) => item.parentNode?.localName !== 'rPh').map((item) => item.textContent).join('');

function resolvePath(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').filter(Boolean);
  for (const piece of target.split('/')) {
    if (piece === '..') parts.pop();
    else if (piece && piece !== '.') parts.push(piece);
  }
  return parts.join('/');
}

function relationships(doc) {
  return new Map(elements(doc, 'Relationship').map((item) => [item.getAttribute('Id'), item]));
}

const DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

function isDateCode(code) {
  const plain = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '').replace(/[_*]./g, '');
  return !/^general$/i.test(plain.trim()) && /[dmyhs]/i.test(plain);
}

function dateStyles(doc) {
  if (!doc) return new Set();
  const custom = new Map(elements(doc, 'numFmt').map((item) => [Number(item.getAttribute('numFmtId')), item.getAttribute('formatCode') || '']));
  const formats = elements(child(doc.documentElement, 'cellXfs'), 'xf');
  const dated = new Set();
  formats.forEach((format, index) => {
    const id = Number(format.getAttribute('numFmtId') || 0);
    if (DATE_FORMATS.has(id) || (custom.has(id) && isDateCode(custom.get(id)))) dated.add(index);
  });
  return dated;
}

function dayKey(serial, date1904) {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
  const time = (date1904 ? EPOCH_1904 : EPOCH_1900) + Math.floor(serial + 1e-7) * DAY_MS;
  return new Date(time).toISOString().slice(0, 10);
}

function numberText(value) {
  const number = Number(value);
  return Number.isFinite(number) ? String(Number(number.toPrecision(15))) : value;
}

function columnIndex(ref) {
  const letters = /^([A-Z]+)/i.exec(ref || '')?.[1]?.toUpperCase();
  if (!letters) return -1;
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

async function readXlsx(bytes) {
  const { view, entries } = zipEntries(bytes);
  const decoder = new TextDecoder();
  const part = async (name) => {
    const entry = entries.get(name);
    return entry ? parseXml(decoder.decode(await inflate(bytes, view, entry))) : null;
  };
  const root = await part('_rels/.rels');
  const office = root && elements(root, 'Relationship').find((item) => /\/officeDocument$/.test(item.getAttribute('Type') || ''));
  const workbookPath = office ? resolvePath('', office.getAttribute('Target')) : 'xl/workbook.xml';
  const workbook = await part(workbookPath);
  if (!workbook) throw new SpreadsheetError(UNREADABLE);
  const folder = workbookPath.split('/').slice(0, -1).join('/');
  const relsPath = `${folder ? `${folder}/` : ''}_rels/${workbookPath.split('/').pop()}.rels`;
  const rels = relationships(await part(relsPath));
  const sheet = elements(workbook, 'sheet')[0];
  const sheetRel = sheet && rels.get(sheet.getAttributeNS(REL_NS, 'id') || sheet.getAttribute('r:id'));
  if (!sheetRel) throw new SpreadsheetError('This workbook has no sheets to import.');
  const byType = (suffix) => [...rels.values()].find((item) => (item.getAttribute('Type') || '').endsWith(suffix));
  const stringsRel = byType('/sharedStrings');
  const stylesRel = byType('/styles');
  const strings = stringsRel ? elements(await part(resolvePath(folder, stringsRel.getAttribute('Target'))), 'si').map(runText) : [];
  const dated = dateStyles(stylesRel ? await part(resolvePath(folder, stylesRel.getAttribute('Target'))) : null);
  const properties = elements(workbook, 'workbookPr')[0];
  const date1904 = ['1', 'true'].includes(properties?.getAttribute('date1904') || '');
  const worksheet = await part(resolvePath(folder, sheetRel.getAttribute('Target')));
  if (!worksheet) throw new SpreadsheetError(UNREADABLE);

  const rows = [];
  let nextRow = 0;
  for (const row of elements(worksheet, 'row')) {
    const rowIndex = Number(row.getAttribute('r')) ? Number(row.getAttribute('r')) - 1 : nextRow;
    nextRow = rowIndex + 1;
    const cells = [];
    let nextColumn = 0;
    for (const cell of elements(row, 'c')) {
      const found = columnIndex(cell.getAttribute('r'));
      const column = found >= 0 ? found : nextColumn;
      nextColumn = column + 1;
      if (column >= MAX_COLUMNS) continue;
      const type = cell.getAttribute('t') || 'n';
      const raw = child(cell, 'v')?.textContent ?? '';
      let value = '';
      if (type === 's') value = strings[Number(raw)] ?? '';
      else if (type === 'inlineStr') value = runText(child(cell, 'is'));
      else if (type === 'str') value = raw;
      else if (type === 'b') value = raw === '1' ? 'TRUE' : 'FALSE';
      else if (type === 'd') value = raw.slice(0, 10);
      else if (type === 'n' && raw !== '') {
        const style = Number(cell.getAttribute('s') || 0);
        value = (dated.has(style) && dayKey(Number(raw), date1904)) || numberText(raw);
      }
      cells[column] = value;
    }
    rows[rowIndex] = Array.from(cells, (value) => value ?? '');
  }
  return Array.from(rows, (row) => row ?? []);
}

function decodeText(bytes) {
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

function delimiterOf(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && (char === '\n' || char === '\r')) break;
    else if (!quoted && char in counts) counts[char] += 1;
  }
  const [best, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return count ? best : ',';
}

function readCsv(bytes) {
  const text = decodeText(bytes);
  const delimiter = delimiterOf(text);
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let started = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && !started) {
      quoted = true;
      started = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
      started = false;
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      started = false;
    } else {
      cell += char;
      if (char !== ' ') started = true;
    }
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  // Undo the apostrophe that exports put before formula-like text.
  return rows.map((items) => items.map((value) => (/^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value)));
}

// Reads the first sheet of an Excel workbook, or a CSV file, into a header row and data rows.
// Every cell is text; Excel dates become YYYY-MM-DD. `line` is the row number in the file.
export async function readSpreadsheet(file) {
  if (file.size > MAX_IMPORT_BYTES) throw new SpreadsheetError('Choose a file up to 10 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
    throw new SpreadsheetError('This is an older Excel file or has a password. Save it as an Excel workbook (.xlsx) or CSV without a password, then import it.');
  }
  const table = bytes[0] === 0x50 && bytes[1] === 0x4B ? await readXlsx(bytes) : readCsv(bytes);
  const lines = table
    .map((cells, index) => ({ line: index + 1, cells: cells.slice(0, MAX_COLUMNS).map((value) => String(value ?? '').trim()) }))
    .filter((item) => item.cells.some(Boolean));
  if (!lines.length) throw new SpreadsheetError('This file is empty.');
  const [header, ...rows] = lines;
  return { headers: header.cells, rows };
}
