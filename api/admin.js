// /api/admin — boşqaruv sahifasi uçun (faqat ADMIN_PASSWORD bilan)
const crypto = require("crypto");
const ExcelJS = require("exceljs");
const { q, hasDb } = require("../lib/db");
const T = require("../lib/tasks");
const { refreshBank, getSubject, getSubjects, getQuestions, fileQuestions } = require("../lib/questions");
const { sendMany } = require("../lib/notify");

function authorized(req) {
  const real = process.env.ADMIN_PASSWORD || "";
  const given = String(req.headers["x-admin-password"] || "");
  if (!real || !given) return false;
  const a = crypto.createHash("sha256").update(real).digest();
  const b = crypto.createHash("sha256").update(given).digest();
  return crypto.timingSafeEqual(a, b);
}

const subjName = (k) => (getSubject(k) || { name: k }).name;

async function overview() {
  const assignments = await q(`SELECT * FROM assignments ORDER BY created_at DESC LIMIT 100`);
  const out = [];
  for (const a of assignments) {
    const st = await T.statusRows(a.id);
    out.push({ ...a, subjectName: subjName(a.subject), summary: T.summary(st.rows) });
  }
  const [{ n }] = await q(`SELECT count(*)::int AS n FROM teachers WHERE step = 'done'`);
  const [{ admins }] = await q(`SELECT count(*)::int AS admins FROM admins`);
  return { assignments: out, teachers: n, admins, today: T.today() };
}

function targetIds(a) {
  return q(
    `SELECT tg_id FROM teachers WHERE step = 'done' AND ($1 = 'all' OR $2 = 'ped' OR subject = $2)`,
    [a.target, a.subject]
  );
}

async function create(body) {
  const title = String(body.title || "").trim().slice(0, 120);
  const subject = getSubject(body.subject);
  const count = Math.max(5, Math.min(Number(body.q_count) || 20, 100));
  const deadline = String(body.deadline || "");
  const pass = Math.max(1, Math.min(Number(body.pass_pct) || 60, 100));
  const target = body.target === "all" ? "all" : "subject";
  if (!title || !subject || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw new Error("Nomi, fan va muddatni töldiring");
  if (deadline < T.today()) throw new Error("Muddat bugundan oldin bölmasin");
  const [a] = await q(
    `INSERT INTO assignments (title, subject, q_count, deadline, pass_pct, target) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [title, subject.key, count, deadline, pass, target]
  );
  let notified = 0;
  if (body.notify !== false) {
    const ids = (await targetIds(a)).map((r) => r.tg_id);
    const real = Math.min(count, getQuestions(subject.key).length);
    notified = await sendMany(ids,
      `🔔 Yangi topşiriq: ${title}\n\nFan: ${subject.name}\nSavollar: ${real} ta\nMuddat: ${T.fmtDate(deadline)} gaça\nÖtiş uçun: ${pass}%`,
      { inline_keyboard: [[{ text: "▶️ Boşlaş", callback_data: `tb:${a.id}` }]] });
  }
  return { assignment: a, notified };
}

async function remind(id) {
  const st = await T.statusRows(id);
  if (!st) throw new Error("Topşiriq topilmadi");
  const ids = st.rows.filter((r) => r.state === "none" || r.state === "started").map((r) => r.tg_id);
  const a = st.assignment;
  const sent = await sendMany(ids,
    `⏰ Eslatma: "${a.title}" topşiriğini bajariş muddati ${T.fmtDate(a.deadline)} gaça.`,
    { inline_keyboard: [[{ text: "▶️ Bajariş", callback_data: `tb:${a.id}` }]] });
  return { sent, total: ids.length };
}

async function teachers() {
  return q(`SELECT id, full_name, tuman, maktab, subject, tg_username, step, created_at FROM teachers ORDER BY tuman, maktab, full_name`);
}

async function xlsxStatus(id) {
  const st = await T.statusRows(id);
  if (!st) throw new Error("Topşiriq topilmadi");
  const a = st.assignment;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Natijalar");
  ws.addRow([a.title]).font = { bold: true, size: 14 };
  ws.addRow([`Fan: ${subjName(a.subject)}`, `Muddat: ${T.fmtDate(a.deadline)}`, `Ötiş: ${a.pass_pct}%`]);
  ws.addRow([]);
  const head = ws.addRow(["№", "F.I.Ş", "Tuman", "Maktab", "Fan", "Holat", "Töğri", "Foiz", "Tugatgan vaqt", "Keçikkan"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E7C7B" } }; });
  st.rows.forEach((r, i) => {
    const pct = r.status === "done" ? Math.round((r.score * 100) / r.total) : null;
    ws.addRow([i + 1, r.full_name, r.tuman, r.maktab, subjName(r.subject), T.STATE_NAMES[r.state],
      r.status === "done" ? `${r.score}/${r.total}` : "", pct === null ? "" : pct,
      r.finished_at ? new Date(r.finished_at).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" }) : "", r.late ? "ha" : ""]);
  });
  [5, 32, 22, 16, 18, 22, 8, 8, 20, 10].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return { buf: await wb.xlsx.writeBuffer(), name: `topshiriq-${a.id}.xlsx` };
}

async function xlsxTeachers() {
  const list = await teachers();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Öqituvçilar");
  const head = ws.addRow(["№", "F.I.Ş", "Tuman", "Maktab", "Fan", "Telegram", "Röyxatdan ötgan"]);
  head.font = { bold: true };
  list.filter((t) => t.step === "done").forEach((t, i) => ws.addRow([i + 1, t.full_name, t.tuman, t.maktab, subjName(t.subject), t.tg_username ? "@" + t.tg_username : "", new Date(t.created_at).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" })]));
  [5, 32, 22, 16, 18, 18, 16].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  return { buf: await wb.xlsx.writeBuffer(), name: "oqituvchilar.xlsx" };
}

/* ---------- Savollar bankini Excel orqali yuklaş ---------- */
const HEAD = ["Fan", "Mavzu", "Savol", "A", "B", "C", "D", "Töğri javob"];

async function bankInfo() {
  const rows = await q(`SELECT subject, count(*)::int AS n FROM bank_questions GROUP BY subject`);
  return getSubjects().map((s) => ({ key: s.key, name: s.name, file: fileQuestions(s.key).length, uploaded: (rows.find((r) => r.subject === s.key) || { n: 0 }).n, total: s.count }));
}

async function template() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Savollar");
  const h = ws.addRow(HEAD); h.font = { bold: true };
  ws.addRow(["Matematika", "Tenglamalar", "2x + 3 = 11 tenglamaning ildizi neçaga teng?", "3", "4", "5", "7", "B"]);
  [16, 22, 60, 18, 18, 18, 18, 12].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const g = wb.addWorksheet("Yöriqnoma");
  ["Har qatorga bitta savol yozing. Birinçi qator sarlavha bölib qoladi.",
   "Fan ustuniga fan nomini yozing: " + getSubjects().map((s) => s.name).join(", ") + ".",
   "Töğri javob ustuniga A, B, C yoki D harfini yozing. Variantlar kamida 2 ta bölsin.",
   "Mavzu ustunini albatta töldiring: mavzular zinapoyasi şu ustun böyiça tuziladi.",
   "Bir faylda bir neça varaq bölişi mumkin. «Yöriqnoma» varaği öqilmaydi.",
  ].forEach((t) => g.addRow([t]));
  g.getColumn(1).width = 110;
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function cellText(c) {
  const v = c && c.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if (v.richText) return v.richText.map((r) => r.text).join("").trim();
    if (v.text) return String(v.text).trim();
    if (v.result !== undefined) return String(v.result).trim();
  }
  return String(v).trim();
}

async function upload(body) {
  const buf = Buffer.from(String(body.file || ""), "base64");
  if (buf.length < 100) throw new Error("Fayl böş yoki yuklanmadi");
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf); } catch { throw new Error("Bu fayl Excel (.xlsx) emas. Faylni Excel'da «.xlsx» qilib saqlang"); }
  const subjects = getSubjects();
  const norm = (t) => t.toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/\s+/g, " ").trim();
  const byName = {};
  subjects.forEach((s) => { byName[norm(s.name)] = s.key; byName[s.key] = s.key; byName[norm(s.name.split(" ")[0])] = byName[norm(s.name.split(" ")[0])] || s.key; });
  const seen = new Set();
  subjects.forEach((s) => getQuestions(s.key).forEach((x) => seen.add(s.key + "|" + norm(x.q))));
  const rows = [], errors = [];
  let skipped = 0;
  wb.worksheets.forEach((ws) => {
    if (/^y[öo]riqnoma$/i.test(ws.name.trim())) return;
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const c = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => cellText(row.getCell(k)));
      const [fan, topic, text, a, b, cc, d, right] = c;
      if (!text) return;
      const key = byName[norm(fan)];
      if (!key) return errors.push(`${ws.name}, ${n}-qator: fan topilmadi («${fan}»)`);
      const options = [a, b, cc, d].filter(Boolean);
      const letter = right.toUpperCase().replace(/[^A-D]/g, "").slice(0, 1);
      const answer = letter ? "ABCD".indexOf(letter) : -1;
      if (options.length < 2 || answer < 0 || answer >= options.length) return errors.push(`${ws.name}, ${n}-qator: variantlar yoki töğri javob notöğri`);
      const id = key + "|" + norm(text);
      if (seen.has(id)) { skipped++; return; }
      seen.add(id);
      rows.push([key, topic || null, text.slice(0, 2000), JSON.stringify(options.map((o) => o.slice(0, 500))), answer]);
    });
  });
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    const vals = part.map((_, k) => `($${k * 5 + 1}, $${k * 5 + 2}, $${k * 5 + 3}, $${k * 5 + 4}::jsonb, $${k * 5 + 5})`).join(",");
    await q(`INSERT INTO bank_questions (subject, topic, question, options, answer) VALUES ${vals}`, part.flat());
  }
  await refreshBank(true);
  const by = {};
  rows.forEach((r) => { by[r[0]] = (by[r[0]] || 0) + 1; });
  return { added: rows.length, skipped, errors: errors.slice(0, 50), errorCount: errors.length, bySubject: by, bank: await bankInfo() };
}

async function qaList() {
  return q(`SELECT qa.*, t.full_name, t.tuman, t.maktab FROM qa LEFT JOIN teachers t ON t.id = qa.teacher_id
             ORDER BY (qa.answer IS NULL) DESC, qa.created_at DESC LIMIT 300`);
}

async function qaAnswer(body) {
  const answer = String(body.answer || "").trim().slice(0, 4000);
  if (answer.length < 2) throw new Error("Javob matnini yozing");
  const [row] = await q(`UPDATE qa SET answer = $2, is_public = $3, answered_at = now() WHERE id = $1 RETURNING *`,
    [Number(body.id), answer, body.is_public !== false]);
  if (!row) throw new Error("Savol topilmadi");
  if (row.teacher_id) {
    const [t] = await q(`SELECT tg_id FROM teachers WHERE id = $1`, [row.teacher_id]);
    if (t) await sendMany([t.tg_id], `💬 Metodist savolingizga javob berdi\n\n❓ ${row.question}\n\n✅ ${answer}`);
  }
  return row;
}

// Qaysi mavzularda öqituvçilar qiynalyapti: mavzu testlari natijalari böyiça
async function topicStats() {
  const rows = await q(
    `SELECT subject, topic, count(*)::int AS attempts, count(DISTINCT teacher_id)::int AS teachers,
            round(avg(score * 100.0 / total))::int AS avg_pct,
            round(100.0 * avg(CASE WHEN score * 100 < total * 70 THEN 1 ELSE 0 END))::int AS fail_pct
       FROM results WHERE mode = 'topic' GROUP BY subject, topic ORDER BY avg_pct ASC LIMIT 60`);
  return rows.map((r) => ({ ...r, subjectName: subjName(r.subject) }));
}

module.exports = async (req, res) => {
  await refreshBank();
  res.setHeader("Cache-Control", "no-store");
  if (!process.env.ADMIN_PASSWORD) return res.status(503).json({ error: "ADMIN_PASSWORD sozlanmagan (Vercel → Settings → Environment Variables)" });
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan (Vercel → Storage → Neon)" });
  if (!authorized(req)) return res.status(401).json({ error: "Parol notöğri" });
  const action = req.query.action;
  const body = req.body || {};
  try {
    if (action === "overview") return res.json(await overview());
    if (action === "subjects") return res.json({ subjects: getSubjects() });
    if (action === "status") {
      const st = await T.statusRows(Number(req.query.id));
      if (!st) return res.status(404).json({ error: "Topilmadi" });
      return res.json({ ...st, subjectName: subjName(st.assignment.subject), summary: T.summary(st.rows) });
    }
    if (action === "teachers") return res.json({ teachers: await teachers() });
    if (action === "bank") return res.json({ bank: await bankInfo() });
    if (action === "template") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="savollar-shablon.xlsx"');
      return res.status(200).send(await template());
    }
    if (action === "qa") return res.json({ items: await qaList(), stats: await topicStats() });
    if (action === "xlsx" || action === "teachers_xlsx") {
      const f = action === "xlsx" ? await xlsxStatus(Number(req.query.id)) : await xlsxTeachers();
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${f.name}"`);
      return res.status(200).send(Buffer.from(f.buf));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
    if (action === "create") return res.json(await create(body));
    if (action === "upload") return res.json(await upload(body));
    if (action === "bank_clear") {
      await q(`DELETE FROM bank_questions WHERE subject = $1`, [String(body.subject || "")]);
      await refreshBank(true);
      return res.json({ bank: await bankInfo() });
    }
    if (action === "qa_answer") return res.json(await qaAnswer(body));
    if (action === "qa_delete") { await q(`DELETE FROM qa WHERE id = $1`, [Number(body.id)]); return res.json({ ok: true }); }
    if (action === "remind") return res.json(await remind(Number(body.id)));
    if (action === "delete_assignment") { await q(`DELETE FROM assignments WHERE id = $1`, [Number(body.id)]); return res.json({ ok: true }); }
    if (action === "delete_teacher") { await q(`DELETE FROM teachers WHERE id = $1`, [Number(body.id)]); return res.json({ ok: true }); }
    res.status(400).json({ error: "Nomaʼlum amal" });
  } catch (err) {
    console.error("Admin xatosi:", err);
    res.status(400).json({ error: err.message || "Xatolik" });
  }
};
