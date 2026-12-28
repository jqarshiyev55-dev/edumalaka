// GET /api/bank?subject=inf&format=xlsx|docx  — fan böyiça butun test bazasi (töğri javoblari bilan)
// GET /api/bank?subject=inf&topic=...          — mavzu savollari töğri javoblari bilan (mavzuni takrorlaş uçun)
const ExcelJS = require("exceljs");
const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require("docx");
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
    const row = ws.addRow([i + 1, x.topic || "", x.q, ...[0, 1, 2, 3].map((k) => x.options[k] || ""), LETTERS[x.answer]]);
    row.alignment = { wrapText: true, vertical: "top" };
    row.getCell(4 + x.answer).font = { bold: true, color: { argb: "FF0A5554" } };
  });
  [5, 22, 60, 22, 22, 22, 22, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.views = [{ state: "frozen", ySplit: 3 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function docx(subject, list) {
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
    children.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: `${i + 1}. ${x.q}`, bold: true })] }));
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
