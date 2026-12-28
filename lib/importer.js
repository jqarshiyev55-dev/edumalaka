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
const QNUM = /^(?:savol\s*)?(\d{1,4})\s*[.)\-–]\s*(.*)$/i;
const ANSWER = /^(?:t[oö]['ʻʼ’`]?\s*[gğ]['ʻʼ’`]?\s*ri\s+javob|javob|jav\.|тўғри\s+жавоб|жавоб|answer|ответ|правильный\s+ответ)\s*[:\-–=]?\s*[(\[]?([A-Fa-fАБВГДабвгд])[)\]]?\.?\s*$/i;
const TOPIC = /^(?:mavzu|мавзу|тема)\s*[:\-–]\s*(.+)$/i;
const KEYHEAD = /^(?:javoblar(?:\s+kaliti)?|to['ʻʼ’`]?g['ʻʼ’`]?ri\s+javoblar|töğri\s+javoblar|kalit|жавоблар|ответы)\b/i;
const PAIR = /(\d{1,4})\s*[-–.):=]\s*([A-Da-dАБВГабвг])\b/g;

// Variant matnidagi belgi: oldida yoki oxirida * yoki +, (+), ✓
function stripMark(t) {
  let s = String(t).trim(), marked = false;
  const before = s.match(/^(?:[*#✓✔]+|\+(?=\s))\s*/);
  if (before) { marked = true; s = s.slice(before[0].length); }
  const after = s.match(/(?:\s*(?:\(\+\)|\(töğri\)|\(to['ʻʼ’`]?g['ʻʼ’`]?ri\)|[*✓✔]+)|\s+\++)$/i);
  if (after) { marked = true; s = s.slice(0, s.length - after[0].length); }
  return { text: s.trim(), marked };
}

function decode(x) {
  return x.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&");
}
// Wordning bitta paragrafi: matn, qancha qismi belgilangan (qalin, tagiçiziq, rang, fon), raqamlaş va rasm bormi
function readParagraph(px) {
  let text = "", md = "", marked = 0, total = 0, ital = 0;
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
    md += on("b") && n ? t.replace(/^(\s*)(.*?)(\s*)$/s, (m, a, mid, z) => mid ? `${a}**${mid}**${z}` : m) : t;
    total += n; if (isMarked) marked += n; if (on("i")) ital += n;
  }
  const imgs = [...px.matchAll(/<a:blip\s[^>]*r:embed="([^"]+)"|<v:imagedata\s[^>]*r:id="([^"]+)"/g)].map((m) => m[1] || m[2]);
  const num = /<w:numPr>/.test(px);
  const lvl = Number((px.match(/<w:ilvl\s+w:val="(\d+)"/) || [])[1] || 0);
  const numId = (px.match(/<w:numId\s+w:val="(\d+)"/) || [])[1] || null;
  const image = imgs.length > 0 || /<w:drawing>|<w:pict>/.test(px);
  md = md.replace(/\*\*\*\*/g, "").replace(/\*\*(\s+)\*\*/g, "$1");
  return { text: text.trim(), md: md.trim(), mark: total > 0 && marked / total > 0.6, italic: total > 0 && ital / total > 0.6, num, lvl, numId, image, imgs };
}

async function docxContent(buf) {
  let zip;
  try { zip = await JSZip.loadAsync(buf); } catch { throw new Error("Bu fayl Word (.docx) emas. Eski .doc faylni Wordda «.docx» qilib qayta saqlang"); }
  const f = zip.file("word/document.xml");
  if (!f) throw new Error("Word faylining içi böş yoki buzilgan");
  const xml = await f.async("string");
  // Rasm havolalari: rId → word/media/...
  const rels = {};
  const rf = zip.file("word/_rels/document.xml.rels");
  if (rf) for (const m of (await rf.async("string")).matchAll(/<Relationship\s[^>]*?Id="([^"]+)"[^>]*?Target="([^"]+)"/g)) rels[m[1]] = m[2];
  const readTable = (t) => (t.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map((r) =>
    (r.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((c) => {
      const ps = (c.match(/<w:p[ >][\s\S]*?<\/w:p>/g) || []).map(readParagraph);
      return { text: ps.map((p) => p.text).filter(Boolean).join(" ").trim(), md: ps.map((p) => p.md).filter(Boolean).join(" ").trim(), mark: ps.some((p) => p.mark && p.text), image: ps.some((p) => p.image) };
    }));
  const body = (xml.match(/<w:body>([\s\S]*)<\/w:body>/) || [])[1] || xml;
  const lines = [], tables = [];
  for (const m of body.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>|<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g)) {
    if (m[0].startsWith("<w:tbl>")) { const rows = readTable(m[0]); tables.push(rows); lines.push({ type: "tbl", rows, text: "" }); continue; }
    if (m[0] === "<w:p/>") continue;
    const p = readParagraph(m[0]);
    if (p.text.includes("\n")) {
      const ts = p.text.split("\n"), ms = p.md.split("\n");
      ts.forEach((t, k) => lines.push({ ...p, text: t.trim(), md: (ms[k] || t).trim(), imgs: k === 0 ? p.imgs : [], image: k === 0 && p.image }));
    } else lines.push(p);
  }
  const media = async (rid) => {
    const target = rels[rid];
    if (!target || /^https?:/i.test(target)) return null;
    const path = target.startsWith("/") ? target.slice(1) : "word/" + target.replace(/^\.\//, "");
    const file = zip.file(path);
    return file ? file.async("nodebuffer") : null;
  };
  return { lines, tables, media };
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
function isQuestionTable(rows) {
  if (!rows.length) return false;
  const head = rows[0].map((c) => c.text.toLowerCase());
  const qi = head.findIndex((h) => /savol|вопрос|савол|topşiriq|matn/.test(h));
  const ai = ["a", "b", "c", "d"].map((L) => head.findIndex((h) => new RegExp(`^\\(?${L}\\)?\\.?$|^${L}[ )]|variant\\s*${L}`, "i").test(h)));
  if (qi >= 0 && ai.every((x) => x >= 0)) return true;
  return rows.filter((r) => r.length >= 5 && r.length <= 8).length >= Math.max(2, rows.length * 0.6) && rows.length >= 2 && !rows.some((r) => r.length < 5);
}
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
  const out = [], extra = [];
  let cur = null, topic = null, keyMode = false;
  const key = {};
  const close = () => { if (cur && (cur.q || cur.opts.length)) out.push(cur); cur = null; };
  const open = (num, text, line) => { close(); cur = { num, q: text, opts: [], marks: [], answer: null, topic, image: false, imgs: [], table: null, caption: null, optImage: false, lastImg: false, qnum: line && line.num, qlvl: line ? line.lvl : 0 }; if (line && line.imgs && line.imgs.length) { cur.imgs.push(...line.imgs); cur.lastImg = true; } };
  const qmd = (line, t) => line && line.md !== undefined ? line.md : t;
  const addOpt = (text, line, explicitMark) => {
    const s = stripMark(text);
    cur.opts.push(s.text); cur.marks.push(s.marked || explicitMark || !!(line && line.mark));
    if (line && line.image) cur.image = true;
  };
  for (const line of lines) {
    if (line.type === "tbl") {
      // Javoblar jadvali: «Savol № | Javob» ustunlari (bir neça marta takrorlanişi mumkin)
      const head = (line.rows[0] || []).map((c) => c.text.toLowerCase()).join(" ");
      if (keyMode || (/javob|жавоб|ответ/.test(head) && /savol|№|савол/.test(head) && !isQuestionTable(line.rows))) {
        let found = 0;
        for (const r of line.rows) for (let i = 0; i + 1 < r.length; i++) {
          const a = r[i].text.trim(), b = r[i + 1].text.trim().replace(/[).\s]/g, "");
          if (/^\d{1,4}$/.test(a) && b.length === 1 && letterIndex(b) >= 0) { key[a] = letterIndex(b); found++; i++; }
        }
        if (found) { close(); keyMode = true; continue; }
      }
      // Savol içidagi jadval (masalan, moslaştiriş) yoki butun savollar jadvali
      if (cur && cur.opts.length === 0 && !isQuestionTable(line.rows)) { cur.table = line.rows; cur.lastImg = false; continue; }
      if (isQuestionTable(line.rows)) { close(); extra.push(...fromTables([line.rows]).map((x) => ({ ...x, numbered: true, imgs: [] }))); }
      continue;
    }
    if (line.imgs && line.imgs.length) {
      if (cur && cur.opts.length === 0) { cur.imgs.push(...line.imgs); cur.lastImg = true; }
      else if (cur) cur.optImage = true;
    }
    const t = line.text.replace(/\s+/g, " ").trim();
    if (!t) continue;
    if (/^fan\s*[:\-–]/i.test(t)) continue;
    // Shablondagi «NAMUNA» qismi hisobga olinmaydi: haqiqiy savollar «TEST SAVOLLARI» sarlavhasidan keyin
    if (/^\**\s*test\s+savollari\s*\**$/i.test(t)) { cur = null; out.length = 0; extra.length = 0; for (const k of Object.keys(key)) delete key[k]; keyMode = false; continue; }
    if (cur && cur.lastImg && cur.opts.length === 0 && (line.italic || /^(?:\d+\s*-?\s*)?rasm\b|^rasm\s*\d|^\d+-rasm/i.test(t))) { cur.caption = t; cur.lastImg = false; continue; }
    if (cur) cur.lastImg = false;
    if (KEYHEAD.test(t)) { keyMode = true; const rest = t.replace(KEYHEAD, ""); for (const m of rest.matchAll(PAIR)) key[m[1]] = letterIndex(m[2]); close(); continue; }
    const pairs = [...t.matchAll(PAIR)];
    const asOption = cur && cur.opts.length < 4 && OPT.test(t) && !keyMode;
    if (!asOption && (keyMode || (pairs.length >= 3 && t.replace(PAIR, "").replace(/[\s,;|]/g, "").length < 4))) {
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
    if (cur && op && (op[2] || /^[A-Da-dАБВГ]\)$/.test(t)) && (cur.opts.length < 6)) { addOpt(op[2] || "", line); continue; }
    if (/^(?:javob|жавоб)\s*[:\-–]?\s*$/i.test(t)) continue;
    const qn = t.match(QNUM);
    if (qn) {
      const n = Number(qn[1]);
      // «1) Malakka; 2) …» yoki «3-bölim …» kabi qatorlar yangi savol emas
      if (cur && cur.num && !(n > Number(cur.num) && cur.opts.length >= 2)) {
        if (cur.opts.length === 0) { cur.q = (cur.q + (line.md !== undefined ? "\n" : " ") + qmd(line, t)).trim(); }
        continue;
      }
      open(qn[1], stripNum(qmd(line, qn[2])), line); continue;
    }
    // Wordning avtomatik raqamlaşi: savol matnidan keyingi raqamlangan qatorlar — variantlar
    if (cur && line.num && cur.opts.length < 4 && (cur.opts.length > 0 || !cur.qnum || line.lvl > cur.qlvl || line.numId !== undefined)) { if (cur.opts.length > 0 || line.lvl > cur.qlvl || !cur.qnum) { addOpt(t, line); continue; } }
    if (cur && cur.opts.length === 0) { cur.q = (cur.q + (line.md !== undefined ? "\n" : " ") + qmd(line, t)).trim(); continue; }
    if (cur && cur.opts.length > 0 && cur.opts.length < 4 && !line.num) { cur.opts[cur.opts.length - 1] += " " + t; continue; }
    open(null, qmd(line, t), line);
  }
  close();
  return out.map((c) => {
    let answer = c.answer;
    if ((answer === null || answer < 0) && c.num && key[c.num] !== undefined) answer = key[c.num];
    const m = c.marks.filter(Boolean).length;
    if ((answer === null || answer < 0) && m === 1) answer = c.marks.indexOf(true);
    let q = c.q;
    if (c.table) q += "\n" + c.table.map((r) => "| " + r.map((x) => (x.md || x.text || "").replace(/\|/g, "/").replace(/\s+/g, " ").trim()).join(" | ") + " |").join("\n");
    if (c.caption) q += "\n[rasm] " + c.caption;
    return { q, options: c.opts, answer: answer >= 0 ? answer : null, topic: c.topic, imgs: c.imgs, optImage: c.optImage, numbered: !!c.num };
  }).concat(extra);
}

// Savol boşidagi raqamni (qalin bölsa ham) olib taşlaydi: «**5.** Quyidagi» → «Quyidagi»
function stripNum(md) {
  return String(md || "").replace(/^\**\s*(?:savol\s*)?\d{1,4}\s*[.)\-–]\s*\**\s*/i, "").replace(/^\*\*\s*\*\*/, "").trim();
}
const norm = (t) => String(t || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/\s+/g, " ").trim();

// Fayldan savollar röyxati va har biri uçun muammolar
const IMG_MAX = 1.5 * 1024 * 1024;
function imgType(b) {
  if (!b || b.length < 8) return null;
  if (b[0] === 0xFF && b[1] === 0xD8) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50) return "png";
  if (b[0] === 0x47 && b[1] === 0x49) return "gif";
  if (b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP") return "webp";
  return null;
}

// Fayldan savollar röyxati va har biri uçun muammolar.
// opts.saveImage(buf, ext) → rasm havolasi (berilmasa rasm saqlanmaydi)
async function parse(buf, filename, existing = [], opts = {}) {
  const name = String(filename || "").toLowerCase();
  const isPdf = name.endsWith(".pdf") || buf.slice(0, 5).toString() === "%PDF-";
  let items, media = null;
  if (isPdf) items = fromLines(await pdfLines(buf));
  else if (name.endsWith(".docx") || buf.slice(0, 2).toString() === "PK") {
    const d = await docxContent(buf);
    media = d.media;
    items = fromLines(d.lines);
  } else throw new Error("Faqat Word (.docx) yoki PDF fayl yuklang");
  const seen = new Set(existing.map(norm));
  const inFile = new Set();
  // Variantsiz va raqamsiz matn (sarlavha, izoh) savol hisoblanmaydi
  items = items.filter((x) => x.q && x.q.length > 2 && (x.options.length >= 2 || x.numbered));
  // Shablonning töldirilmagan (böş) savollari taşlab yuboriladi
  items = items.filter((x) => x.q.replace(/\*/g, "").trim() || x.options.some((o) => o.trim()));
  const out = [];
  for (const x of items) {
    const issues = [];
    if (x.options.length !== 4) issues.push(`Variantlar soni ${x.options.length} ta, 4 ta kerak`);
    if (x.options.some((o) => !o)) issues.push("Böş variant bor");
    if (x.answer === null || x.answer >= x.options.length) issues.push("Töğri javob belgilanmagan");
    if (x.optImage) issues.push("Rasm: variantlarda rasm bor, u köçirilmaydi. Variantlarni matn bilan yozing");
    if (x.image && !(x.imgs || []).length) issues.push("Rasm: jadval içidagi rasm köçirilmaydi");
    const k = norm(x.q);
    const dup = seen.has(k) || inFile.has(k);
    inFile.add(k);
    let image = null;
    const imgs = x.imgs || [];
    if (imgs.length > 1) issues.push("Rasm: savolda bir neça rasm bor, faqat birinçisi olindi");
    if (imgs.length && !dup) {
      const b = media ? await media(imgs[0]) : null;
      const ext = imgType(b);
      if (!b) issues.push("Rasm: rasmni fayldan öqib bölmadi");
      else if (!ext) issues.push("Rasm: bu turdagi rasm (masalan, Word çizmasi yoki EMF) köçirilmaydi. Rasmni PNG yoki JPG qilib qöying");
      else if (b.length > IMG_MAX) issues.push("Rasm: rasm juda katta (1,5 MB dan ortiq)");
      else if (opts.saveImage) image = await opts.saveImage(b, ext);
    }
    out.push({ q: x.q.slice(0, 4000), options: x.options.slice(0, 6).map((o) => o.slice(0, 500)), answer: x.answer !== null && x.answer < x.options.length ? x.answer : null, topic: x.topic ? x.topic.slice(0, 120) : null, image, issues, dup });
  }
  return out;
}

module.exports = { parse, fromLines, fromTables, docxContent, stripMark, isQuestionTable, imgType };
