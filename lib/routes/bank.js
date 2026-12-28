// GET /api/bank?subject=inf&format=xlsx|docx  — fan böyiça butun test bazasi (töğri javoblari bilan)
// GET /api/bank?subject=inf&topic=...          — mavzu savollari töğri javoblari bilan (mavzuni takrorlaş uçun)
const ExcelJS = require("exceljs");
const { Document, Packer, Paragraph, TextRun, HeadingLevel, ImageRun, Table, TableRow, TableCell, WidthType } = require("docx");

// Savol matnini qismlarga ajratiş: oddiy qatorlar, jadval («| a | b |»), rasm osti yozuvi («[rasm] …»)
function qPieces(text) {
  const out = [];
  for (const raw of String(text || "").split("\n")) {
    const t = raw.trim();
    if (/^\|.*\|$/.test(t)) { const last = out[out.length - 1]; const row = t.slice(1, -1).split("|").map((c) => c.trim().replace(/\*\*/g, "")); if (last && last.kind === "table") last.rows.push(row); else out.push({ kind: "table", rows: [row] }); continue; }
    if (/^\[rasm\]/i.test(t)) { out.push({ kind: "caption", text: t.replace(/^\[rasm\]\s*/i, "") }); continue; }
    if (t) out.push({ kind: "line", text: t.replace(/\*\*/g, "") });
  }
  return out;
}
const plainQ = (text) => qPieces(text).map((p) => p.kind === "table" ? p.rows.map((r) => r.join(" | ")).join("\n") : p.text).join("\n");

// Rasm ölçami (PNG / JPEG sarlavhasidan)
function imgSize(b) {
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: "png" };
  if (b[0] === 0xFF && b[1] === 0xD8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), type: "jpg" };
      i += 2 + len;
    }
  }
  if (b[0] === 0x47 && b[1] === 0x49) return { w: b.readUInt16LE(6), h: b.readUInt16LE(8), type: "gif" };
  return null;
}
async function loadImages(list) {
  const ids = list.map((x) => Number((String(x.image || "").match(/[?&]id=(\d+)/) || [])[1])).filter(Boolean).slice(0, 300);
  if (!ids.length) return {};
  try {
    const { q } = require("../db");
    const rows = await q(`SELECT id, data FROM files WHERE id = ANY($1::int[])`, [ids]);
    return Object.fromEntries(rows.map((r) => [r.id, Buffer.from(r.data)]));
  } catch { return {}; }
}
const { refreshBank, getSubject, getQuestions, LETTERS } = require("../questions");

const SLUG = { ped: "pedagogika", kasb: "kasb-standarti", inf: "informatika", mat: "matematika", fiz: "fizika", kim: "kimyo", bio: "biologiya", geo: "geografiya",
  dav: "davlat-tili", ona: "ona-tili", rus: "rus-tili", toj: "tojik-tili", ing: "ingliz-tili", nem: "nemis-tili", tarix: "tarix", bosh: "boshlangich-talim", mtt: "maktabgacha-talim", tarb: "tarbiya", tex: "texnologiya", mus: "musiqa", tsv: "tasviriy-sanat" };

async function xlsx(subject, list) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(subject.name.slice(0, 31));
  ws.addRow([`Edumalaka — ${subject.name} test bazasi (${list.length} ta savol)`]).font = { bold: true, size: 14 };
  ws.addRow([]);
  const head = ws.addRow(["№", "Mavzu", "Savol", "A", "B", "C", "D", "Töğri javob"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E7C7B" } }; });
  list.forEach((x, i) => {
    const row = ws.addRow([i + 1, x.topic || "", plainQ(x.q) + (x.image ? "\n(Savolda rasm bor: uni saytda yoki Word faylda köring)" : ""), ...[0, 1, 2, 3].map((k) => x.options[k] || ""), LETTERS[x.answer]]);
    row.alignment = { wrapText: true, vertical: "top" };
    row.getCell(4 + x.answer).font = { bold: true, color: { argb: "FF0A5554" } };
  });
  [5, 22, 60, 22, 22, 22, 22, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.views = [{ state: "frozen", ySplit: 3 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function docx(subject, list) {
  const imgs = await loadImages(list);
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun(`${subject.name}: test bazasi`)] }),
    new Paragraph({ children: [new TextRun({ text: `Edumalaka, ${list.length} ta savol. Töğri javob qalin harf bilan belgilangan.`, italics: true })] }),
  ];
  let topic = null;
  list.forEach((x, i) => {
    if (x.topic && x.topic !== topic) {
      topic = x.topic;
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 300 }, children: [new TextRun(topic)] }));
    }
    const pieces = qPieces(x.q);
    let first = true, imgDone = false;
    const addImage = () => {
      if (imgDone) return; imgDone = true;
      const id = Number((String(x.image || "").match(/[?&]id=(\d+)/) || [])[1]);
      const b = imgs[id], sz = b && imgSize(b);
      if (!sz) { if (x.image) children.push(new Paragraph({ children: [new TextRun({ text: "(Savolda rasm bor: uni saytda köring)", italics: true })] })); return; }
      const w = Math.min(520, sz.w), h = Math.round(sz.h * w / sz.w);
      children.push(new Paragraph({ spacing: { before: 120 }, children: [new ImageRun({ type: sz.type, data: b, transformation: { width: w, height: h } })] }));
    };
    for (const p of pieces) {
      if (p.kind === "line") { children.push(new Paragraph({ spacing: { before: first ? 200 : 40 }, children: [new TextRun({ text: first ? `${i + 1}. ${p.text}` : p.text, bold: true })] })); first = false; continue; }
      if (p.kind === "table") {
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: p.rows.map((r, ri) => new TableRow({ children: r.map((c) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: c, bold: ri === 0 })] })] })) })) }));
        continue;
      }
      if (p.kind === "caption") { if (x.image) addImage(); children.push(new Paragraph({ children: [new TextRun({ text: p.text, italics: true, size: 20 })] })); }
    }
    if (x.image) addImage();
    x.options.forEach((o, k) => children.push(new Paragraph({
      indent: { left: 400 },
      children: [new TextRun({ text: `${LETTERS[k]}) ${o}${k === x.answer ? "  ✔" : ""}`, bold: k === x.answer, color: k === x.answer ? "0A5554" : undefined })],
    })));
  });
  return Packer.toBuffer(new Document({ creator: "Edumalaka", title: subject.name, sections: [{ children }] }));
}

module.exports = async (req, res) => {
  await refreshBank();
  const subject = getSubject(req.query.subject);
  if (!subject) return res.status(404).json({ error: "Bunday fan topilmadi" });
  const all = getQuestions(subject.key).map((x, id) => ({ ...x, id }));
  try {
    if (req.query.topic) {
      const topic = String(req.query.topic);
      return res.status(200).json({ subject, topic, questions: all.filter((x) => (x.topic || "Umumiy") === topic) });
    }
    // Mavzular böyiça guruhlab beramiz: yodlaş osonroq
    const order = [];
    all.forEach((x) => { if (!order.includes(x.topic || "")) order.push(x.topic || ""); });
    const list = order.flatMap((t) => all.filter((x) => (x.topic || "") === t));
    const format = req.query.format === "docx" ? "docx" : "xlsx";
    const buf = format === "docx" ? await docx(subject, list) : await xlsx(subject, list);
    res.setHeader("Content-Type", format === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="edumalaka-${SLUG[subject.key] || subject.key}.${format}"`);
    res.setHeader("Cache-Control", "s-maxage=3600");
    res.status(200).send(buf);
  } catch (err) {
    console.error("Baza xatosi:", err);
    res.status(500).json({ error: "Faylni tayyorlab bölmadi" });
  }
};
