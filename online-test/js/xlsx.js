/* Кітапханасыз .xlsx жасау: сығусыз ZIP ішіндегі XML. Ұяшық: сан, мәтін, Date немесе { days } (ұзақтық). */
const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const col = (i) => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

function cell(v, r, c) {
  const at = `r="${col(c)}${r}"`;
  if (v == null || v === "") return "";
  if (v instanceof Date) return `<c ${at} s="2"><v>${(v.getTime() - v.getTimezoneOffset() * 60000) / 864e5 + 25569}</v></c>`;
  if (typeof v === "object") return `<c ${at} s="3"><v>${v.days}</v></c>`;
  if (typeof v === "number") return `<c ${at}><v>${v}</v></c>`;
  return `<c ${at} t="inlineStr"${r === 1 ? ' s="1"' : ""}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
}
const sheet = (s) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${s.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i + 1, c)).join("")}</row>`).join("")}</sheetData></worksheet>`;

const NS = "http://schemas.openxmlformats.org/", DOC = NS + "officeDocument/2006/relationships", H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.";

export function makeXlsx(sheets) { // [{ name, widths, rows }]
  return zip({
    "[Content_Types].xml": `${H}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `${H}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${H}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${DOC}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${H}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${DOC}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="${DOC}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${H}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy\\ hh:mm"/><numFmt numFmtId="165" formatCode="[h]:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf xfId="0"/><xf xfId="0" fontId="1" applyFont="1"/><xf xfId="0" numFmtId="164" applyNumberFormat="1"/><xf xfId="0" numFmtId="165" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s)])),
  });
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };

function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let pos = 0;
  const head = (sig, n, fill) => { const b = new Uint8Array(n), d = new DataView(b.buffer); d.setUint32(0, sig, true); fill(d); return b; };
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), data = enc.encode(text), sum = crc(data), at = pos;
    const common = (d, o) => { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint16(o + 8, 0x21, true); d.setUint32(o + 10, sum, true); d.setUint32(o + 14, data.length, true); d.setUint32(o + 18, data.length, true); d.setUint16(o + 22, nm.length, true); };
    parts.push(head(0x04034b50, 30, (d) => common(d, 4)), nm, data);
    dir.push(head(0x02014b50, 46, (d) => { d.setUint16(4, 20, true); common(d, 6); d.setUint32(42, at, true); }), nm);
    pos += 30 + nm.length + data.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), n = Object.keys(files).length;
  const end = head(0x06054b50, 22, (d) => { d.setUint16(8, n, true); d.setUint16(10, n, true); d.setUint32(12, size, true); d.setUint32(16, pos, true); });
  return new Blob([...parts, ...dir, end], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
