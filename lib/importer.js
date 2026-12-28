// Word (.docx) va PDF fayldan test savollarini öqiş.
// Taniladigan körinişlar:
//   1) Raqamli savol, keyin A) B) C) D) variantlar (A. / (A) / a) / А) Б) В) Г) ham böladi, bitta qatorda ham)
//   2) Jadval: Savol | A | B | C | D | Javob ustunlari
//   3) Word avtomatik raqamlaşi (1. 2. …, a) b) …) bilan yozilgan savollar
// Töğri javob: «Javob: B» qatori, variant oldida yoki oxirida * yoki +, Wordda qalin/tagiçizilgan/belgilangan variant,
// yoki fayl oxiridagi «Javoblar: 1-B, 2-C, …» kaliti. Töğri javob topilmasa — taxmin qilinmaydi, oldindan körişda tanlanadi.
const JSZip = require("jszip");

const LAT = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 };
const CYR = { "А": 0, "Б": 1, "В": 2, "Г": 3, "Д": 4 };
function letterIndex(ch) {
  const u = String(ch || "").toUpperCase();
  if (u in LAT) return LAT[u];
  if (u in CYR) return CYR[u];
  return -1;
}
const OPT = /^[(\[]?([A-Fa-fАБВГДабвгд])\s*[).\]:]\s*(.*)$/;
const INLINE = /(?:^|\s)[(\[]?([A-Da-dАБВГабвг])\s*[)\]]\s+/g;
const QNUM = /^(?:savol\s*)?(\d{1,4})\s*[.)\-–]\s*(.+)$/i;
const ANSWER = /^(?:t[oö]['ʻʼ’`]?\s*[gğ]['ʻʼ’`]?\s*ri\s+javob|javob|jav\.|тўғри\s+жавоб|жавоб|answer|ответ|правильный\s+ответ)\s*[:\-–=]?\s*[(\[]?([A-Fa-fАБВГДабвгд])[)\]]?\.?\s*$/i;
const TOPIC = /^(?:mavzu|мавзу|тема)\s*[:\-–]\s*(.+)$/i;
const KEYHEAD = /^(?:javoblar(?:\s+kaliti)?|to['ʻʼ’`]?g['ʻʼ’`]?ri\s+javoblar|töğri\s+javoblar|kalit|жавоблар|ответы)\b/i;
const PAIR = /(\d{1,4})\s*[-–.):=]\s*([A-Da-dАБВГабвг])\b/g;

// Variant matnidagi belgi: oldida yoki oxirida * yoki +, (+), ✓
function stripMark(t) {
  let s = String(t).trim(), marked = false;
  const before = s.match(/^([*+#✓✔]+)\s*/);
  if (before) { marked = true; s = s.slice(before[0].length); }
  const after = s.match(/\s*(\(\+\)|\(töğri\)|\(to['ʻʼ’`]?g['ʻʼ’`]?ri\)|[*+✓✔]+)$/i);
  if (after) { marked = true; s = s.slice(0, s.length - after[0].length); }
  return { text: s.trim(), marked };
}

function decode(x) {
  return x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}
// Wordning bitta paragrafi: matn, qancha qismi belgilangan (qalin, tagiçiziq, rang, fon), raqamlaş va rasm bormi
function readParagraph(px) {
  let text = "", marked = 0, total = 0;
  const runs = px.match(/<w:r[ >][\s\S]*?<\/w:r>/g) || [];
  for (const r of runs) {
    const pr = (r.match(/<w:rPr>([\s\S]*?)<\/w:rPr>/) || [])[1] || "";
    const on = (tag) => new RegExp(`<w:${tag}(?:\\s[^>]*)?/>`).test(pr) && !new RegExp(`<w:${tag}\\s[^>]*w:val="(?:0|false|none)"`).test(pr);
    const color = (pr.match(/<w:color\s+w:val="([0-9A-Fa-f]{6})"/) || [])[1];
    const red = color && parseInt(color.slice(0, 2), 16) > 170 && parseInt(color.slice(2, 4), 16) < 90 && parseInt(color.slice(4, 6), 16) < 90;
    const isMarked = on("b") || on("u") || /<w:highlight\s/.test(pr) || (/<w:shd\s[^>]*w:fill="(?!auto|FFFFFF)[0-9A-Fa-f]{6}"/.test(pr)) || red;
    let t = "";
    r.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g, (m, inner) => { t += inner !== undefined ? decode(inner) : m.startsWith("<w:br") ? "\n" : " "; return m; });
    text += t;
    const n = t.replace(/\s/g, "").length;
    total += n; if (isMarked) marked += n;
  }
  const num = /<w:numPr>/.test(px);
  const lvl = Number((px.match(/<w:ilvl\s+w:val="(\d+)"/) || [])[1] || 0);
  const numId = (px.match(/<w:numId\s+w:val="(\d+)"/) || [])[1] || null;
  const image = /<w:drawing>|<w:pict>/.test(px);
  return { text: text.trim(), mark: total > 0 && marked / total > 0.6, num, lvl, numId, image };
}

async function docxContent(buf) {
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error("Bu fayl Word (.docx) emas. Eski .doc faylni Wordda «.docx» qilib qayta saqlang"); }
  const f = zip.file("word/document.xml");
  if (!f) throw new Error("Word faylining içi böş yoki buzilgan");
  let xml = await f.async("string");
  const tables = [];
  xml = xml.replace(/<w:tbl>[\s\S]*?<\/w:tbl>/g, (t) => {
    const rows = (t.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((r) =>
      (r.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((c) => {
        const ps = (c.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(readParagraph);
        return { text: ps.map((p) => p.text).filter(Boolean).join(" ").trim(), mark: ps.some((p) => p.mark && p.text), image: ps.some((p) => p.image) };
      }));
    tables.push(rows);
    return "";
  });
  const lines = (xml.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(readParagraph)
    .flatMap((p) => p.text.includes("\n") ? p.text.split("\n").map((t) => ({ ...p, text: t.trim() })) : [p]);
  return { lines, tables };
}

async function pdfLines(buf) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  let pdf;
  try { pdf = await getDocumentProxy(new Uint8Array(buf)); } catch { throw new Error("PDF faylni oçib bölmadi. Fayl buzilgan yoki parol bilan himoyalangan"); }
  const { text } = await extractText(pdf, { mergePages: true });
  const lines = String(text || "").split(/\r?\n/).map((t) => ({ text: t.trim() })).filter((l) => l.text);
  if (lines.join("").length < 20 || lines.length < 3) {
    throw new Error("Bu PDF içida matn yöq: u skaner qilingan rasmga öxşaydi. Bunday faylni öqib bölmaydi. Savollarni Wordda yozib yuklang yoki matnli PDF yuboring");
  }
  return lines;
}

// Jadvaldan savollar: sarlavha bölsa ustunlarni nomi böyiça topadi, aks holda soni böyiça
function fromTables(tables) {
  const out = [];
  for (const rows of tables) {
    if (!rows.length) continue;
    const head = rows[0].map((c) => c.text.toLowerCase());
    let map = null, start = 0;
    const find = (re) => head.findIndex((h) => re.test(h));
    const qi = find(/savol|вопрос|савол|topşiriq|matn/);
    const ai = ["a", "b", "c", "d"].map((L) => head.findIndex((h) => new RegExp(`^\\(?${L}\\)?\\.?$|^${L}[ )]|variant\\s*${L}`, "i").test(h)));
    if (qi >= 0 && ai.every((x) => x >= 0)) { map = { q: qi, opts: ai, ans: find(/javob|жавоб|ответ|kalit/), topic: find(/mavzu|мавзу|тема/) }; start = 1; }
    for (let r = start; r < rows.length; r++) {
      const cells = rows[r];
      let m = map;
      if (!m) {
        const n = cells.length;
        const numFirst = /^\d{1,4}\.?$/.test(cells[0] ? cells[0].text : "");
        const off = numFirst ? 1 : 0;
        if (n - off < 5) continue;
        const ansCell = n - off >= 6 ? off + 5 : -1;
        m = { q: off, opts: [off + 1, off + 2, off + 3, off + 4], ans: ansCell, topic: -1 };
      }
      const q = cells[m.q] ? cells[m.q].text : "";
      if (!q) continue;
      const opts = m.opts.map((i) => stripMark(cells[i] ? cells[i].text.replace(OPT, "$2") : ""));
      let answer = null;
      const at = m.ans >= 0 && cells[m.ans] ? cells[m.ans].text.trim() : "";
      if (at && letterIndex(at.replace(/[^A-Za-zА-Яа-я]/g, "")[0]) >= 0 && at.replace(/[^A-Za-zА-Яа-я]/g, "").length === 1) answer = letterIndex(at.replace(/[^A-Za-zА-Яа-я]/g, ""));
      const marks = opts.map((o, i) => o.marked || (cells[m.opts[i]] && cells[m.opts[i]].mark));
      if (answer === null && marks.filter(Boolean).length === 1) answer = marks.indexOf(true);
      out.push({ q, options: opts.map((o) => o.text), answer, topic: m.topic >= 0 && cells[m.topic] ? cells[m.topic].text : null, image: cells.some((c) => c.image) });
    }
  }
  return out;
}

// Matn qatorlaridan savollar
function fromLines(lines) {
  const out = [];
  let cur = null, topic = null, keyMode = false;
  const key = {};
  const close = () => { if (cur && (cur.q || cur.opts.length)) out.push(cur); cur = null; };
  const open = (num, text, line) => { close(); cur = { num, q: text, opts: [], marks: [], answer: null, topic, image: !!(line && line.image), qnum: line && line.num, qlvl: line ? line.lvl : 0 }; };
  const addOpt = (text, line, explicitMark) => {
    const s = stripMark(text);
    cur.opts.push(s.text); cur.marks.push(s.marked || explicitMark || !!(line && line.mark));
    if (line && line.image) cur.image = true;
  };
  for (const line of lines) {
    const t = line.text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (KEYHEAD.test(t)) { keyMode = true; const rest = t.replace(KEYHEAD, ""); for (const m of rest.matchAll(PAIR)) key[m[1]] = letterIndex(m[2]); close(); continue; }
    const pairs = [...t.matchAll(PAIR)];
    if (keyMode || (pairs.length >= 3 && t.replace(PAIR, "").replace(/[\s,;|]/g, "").length < 4)) {
      if (pairs.length) { pairs.forEach((m) => { key[m[1]] = letterIndex(m[2]); }); continue; }
      if (keyMode) continue;
    }
    const tp = t.match(TOPIC);
    if (tp) { close(); topic = tp[1].trim(); continue; }
    const an = t.match(ANSWER);
    if (an && cur) { cur.answer = letterIndex(an[1]); continue; }
    // Bitta qatorda bir neça variant: «A) 3  B) 4  C) 5  D) 6»
    const inl = [...t.matchAll(INLINE)];
    if (cur && inl.length >= 2 && inl[0].index === 0) {
      inl.forEach((m, k) => { const end = k + 1 < inl.length ? inl[k + 1].index : t.length; addOpt(t.slice(m.index + m[0].length, end), null); });
      continue;
    }
    const op = t.match(OPT);
    if (cur && op && op[2] && (cur.opts.length < 6)) { addOpt(op[2], line); continue; }
    const qn = t.match(QNUM);
    if (qn) { open(qn[1], qn[2], line); continue; }
    // Wordning avtomatik raqamlaşi: savol matnidan keyingi raqamlangan qatorlar — variantlar
    if (cur && line.num && cur.opts.length < 4 && (cur.opts.length > 0 || !cur.qnum || line.lvl > cur.qlvl || line.numId !== undefined)) { if (cur.opts.length > 0 || line.lvl > cur.qlvl || !cur.qnum) { addOpt(t, line); continue; } }
    if (cur && cur.opts.length === 0) { cur.q = (cur.q + " " + t).trim(); if (line.image) cur.image = true; continue; }
    if (cur && cur.opts.length > 0 && cur.opts.length < 4 && !line.num) { cur.opts[cur.opts.length - 1] += " " + t; continue; }
    open(null, t, line);
  }
  close();
  return out.map((c) => {
    let answer = c.answer;
    if ((answer === null || answer < 0) && c.num && key[c.num] !== undefined) answer = key[c.num];
    const m = c.marks.filter(Boolean).length;
    if ((answer === null || answer < 0) && m === 1) answer = c.marks.indexOf(true);
    return { q: c.q, options: c.opts, answer: answer >= 0 ? answer : null, topic: c.topic, image: c.image, numbered: !!c.num };
  });
}

const norm = (t) => String(t || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/\s+/g, " ").trim();

// Fayldan savollar röyxati va har biri uçun muammolar
async function parse(buf, filename, existing = []) {
  const name = String(filename || "").toLowerCase();
  const isPdf = name.endsWith(".pdf") || buf.slice(0, 5).toString() === "%PDF-";
  let items;
  if (isPdf) items = fromLines(await pdfLines(buf));
  else if (name.endsWith(".docx") || buf.slice(0, 2).toString() === "PK") {
    const { lines, tables } = await docxContent(buf);
    items = [...fromTables(tables), ...fromLines(lines)];
  } else throw new Error("Faqat Word (.docx) yoki PDF fayl yuklang");
  const seen = new Set(existing.map(norm));
  const inFile = new Set();
  // Variantsiz va raqamsiz matn (sarlavha, izoh) savol hisoblanmaydi
  items = items.filter((x) => x.q && x.q.length > 2 && (x.options.length >= 2 || x.numbered));
  return items.map((x) => {
    const issues = [];
    if (x.options.length !== 4) issues.push(`Variantlar soni ${x.options.length} ta, 4 ta kerak`);
    if (x.options.some((o) => !o)) issues.push("Böş variant bor");
    if (x.answer === null || x.answer >= x.options.length) issues.push("Töğri javob belgilanmagan");
    if (x.image) issues.push("Faylda rasm bor: rasm köçirilmaydi, uni keyin Test bazasida qöşing");
    const k = norm(x.q);
    const dup = seen.has(k) || inFile.has(k);
    inFile.add(k);
    return { q: x.q.slice(0, 2000), options: x.options.slice(0, 6).map((o) => o.slice(0, 500)), answer: x.answer !== null && x.answer < x.options.length ? x.answer : null, topic: x.topic ? x.topic.slice(0, 120) : null, issues, dup };
  });
}

module.exports = { parse, fromLines, fromTables, docxContent, stripMark };
