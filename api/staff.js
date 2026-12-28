// /api/staff — rahbariyat va metodist kabinetlari (hamda administrator)
// Kiriş: POST ?action=login {login, password}. Keyingi sörovlarda sarlavha: x-staff: <kalit>
// Ruxsatlar serverda tekşiriladi: metodist faqat öziga biriktirilgan öqituvçilarni köradi,
// rahbariyat hammasini faqat köradi, administrator hammasini köradi va boşqaradi.
const ExcelJS = require("exceljs");
const { q, hasDb } = require("../lib/db");
const S = require("../lib/staff");
const { refreshBank, getSubject, getSubjects } = require("../lib/questions");
const { sendMany } = require("../lib/notify");

const subjName = (k) => (getSubject(k) || { name: k || "" }).name;
const TZ = "Asia/Tashkent";

// Öqituvçilar röyxati: kim köriş huquqiga ega bölsa, şunça
async function teacherRows(w, extraWhere = "", params = []) {
  const scope = w.role === "metodist" ? `AND t.metodist_id = ${Number(w.staff.id)}` : "";
  return q(
    `SELECT t.id, t.full_name, t.tuman, t.maktab, t.subject, t.tg_username, t.created_at, t.metodist_id,
            m.full_name AS metodist, r.phone, r.note AS roster_note,
            la.pct AS last_att, la.created_at AS last_att_at, pa.pct AS prev_att,
            (SELECT count(*)::int FROM results x WHERE x.teacher_id = t.id AND x.mode = 'att') AS att_count,
            (SELECT max(created_at) FROM results x WHERE x.teacher_id = t.id) AS last_active,
            (SELECT count(DISTINCT topic)::int FROM results x WHERE x.teacher_id = t.id AND x.mode = 'topic' AND x.score * 100 >= x.total * 70) AS topics_passed,
            (SELECT count(*)::int FROM qa WHERE qa.teacher_id = t.id AND qa.answer IS NULL) AS open_qa,
            (SELECT count(*)::int FROM notes n WHERE n.teacher_id = t.id) AS notes,
            EXISTS (SELECT 1 FROM results x WHERE x.teacher_id = t.id AND x.mode = 'att'
                    AND x.created_at >= (date_trunc('week', now() AT TIME ZONE '${TZ}') AT TIME ZONE '${TZ}')) AS week_done
       FROM teachers t
       LEFT JOIN staff m ON m.id = t.metodist_id
       LEFT JOIN roster r ON r.teacher_id = t.id
       LEFT JOIN LATERAL (SELECT round(score * 100.0 / total)::int AS pct, created_at FROM results x WHERE x.teacher_id = t.id AND x.mode = 'att' ORDER BY created_at DESC LIMIT 1) la ON true
       LEFT JOIN LATERAL (SELECT round(score * 100.0 / total)::int AS pct FROM results x WHERE x.teacher_id = t.id AND x.mode = 'att' ORDER BY created_at DESC OFFSET 1 LIMIT 1) pa ON true
      WHERE t.step = 'done' ${scope} ${extraWhere}
      ORDER BY t.subject, t.tuman, t.full_name`, params);
}

function summarize(rows) {
  const week = Date.now() - 7 * 86400000;
  const withAtt = rows.filter((r) => r.last_att !== null);
  return {
    teachers: rows.length,
    active7: rows.filter((r) => r.last_active && new Date(r.last_active).getTime() >= week).length,
    weekDone: rows.filter((r) => r.week_done).length,
    withAtt: withAtt.length,
    passing: withAtt.filter((r) => r.last_att >= 55).length,
    avgAtt: withAtt.length ? Math.round(withAtt.reduce((a, r) => a + r.last_att, 0) / withAtt.length) : null,
    growing: withAtt.filter((r) => r.prev_att !== null && r.last_att > r.prev_att).length,
  };
}
function groupBy(rows, key, label) {
  const m = new Map();
  rows.forEach((r) => { const k = r[key] || "—"; if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.entries()].map(([k, list]) => ({ key: k, name: label ? label(k) : k, ...summarize(list) })).sort((a, b) => b.teachers - a.teachers);
}

async function overview(w) {
  const rows = await teacherRows(w);
  const out = { me: w.staff ? S.publicStaff(w.staff) : { role: "admin", roleName: "Administrator", full_name: "Administrator" }, total: summarize(rows) };
  out.bySubject = groupBy(rows, "subject", subjName);
  out.byTuman = groupBy(rows, "tuman");
  if (w.role !== "metodist") {
    out.byMetodist = groupBy(rows, "metodist");
    const [r] = await q(`SELECT count(*)::int AS total, count(teacher_id)::int AS matched FROM roster`);
    out.roster = r;
    const [u] = await q(`SELECT count(*)::int AS n FROM teachers WHERE step = 'done' AND metodist_id IS NULL`);
    out.unassigned = u.n;
  }
  const [qa] = await q(w.role === "metodist"
    ? `SELECT count(*)::int AS n FROM qa JOIN teachers t ON t.id = qa.teacher_id WHERE qa.answer IS NULL AND t.metodist_id = $1`
    : `SELECT count(*)::int AS n FROM qa WHERE answer IS NULL`, w.role === "metodist" ? [w.staff.id] : []);
  out.openQa = qa.n;
  return out;
}

async function canSee(w, teacherId) {
  if (w.role !== "metodist") return true;
  const [t] = await q(`SELECT metodist_id FROM teachers WHERE id = $1`, [teacherId]);
  return t && t.metodist_id === w.staff.id;
}

async function teacherDetail(w, id) {
  if (!(await canSee(w, id))) throw Object.assign(new Error("Bu öqituvçi sizga biriktirilmagan"), { status: 403 });
  const [t] = await teacherRows(w, "AND t.id = $1", [id]);
  if (!t) throw Object.assign(new Error("Topilmadi"), { status: 404 });
  const results = await q(`SELECT mode, subject, topic, score, total, created_at FROM results WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 300`, [id]);
  const qa = await q(`SELECT id, subject, topic, question, answer, answered_at, created_at FROM qa WHERE teacher_id = $1 ORDER BY created_at DESC`, [id]);
  const notes = await q(`SELECT n.text, n.created_at, s.full_name AS author FROM notes n LEFT JOIN staff s ON s.id = n.staff_id WHERE n.teacher_id = $1 ORDER BY n.created_at DESC`, [id]);
  const tasks = await q(`SELECT a.title, a.deadline, a.pass_pct, x.status, x.score, x.total FROM attempts x JOIN assignments a ON a.id = x.assignment_id WHERE x.teacher_id = $1 ORDER BY a.deadline DESC`, [id]);
  return { teacher: t, results: results.map((r) => ({ ...r, date: new Date(r.created_at).getTime() })), qa, notes, tasks };
}

async function sendNote(w, body) {
  if (w.role === "rahbar") throw Object.assign(new Error("Rahbariyat kabineti faqat köriş uçun"), { status: 403 });
  const id = Number(body.teacher_id);
  if (!(await canSee(w, id))) throw Object.assign(new Error("Bu öqituvçi sizga biriktirilmagan"), { status: 403 });
  const text = String(body.text || "").trim().slice(0, 2000);
  if (text.length < 3) throw new Error("Xabar matnini yozing");
  const [t] = await q(`SELECT tg_id FROM teachers WHERE id = $1`, [id]);
  await q(`INSERT INTO notes (staff_id, teacher_id, text) VALUES ($1, $2, $3)`, [w.staff ? w.staff.id : null, id, text]);
  const from = w.staff ? `${w.staff.full_name} (metodist)` : "Administrator";
  const sent = t ? await sendMany([t.tg_id], `👩‍🏫 Metodik yordam\n${from}:\n\n${text}`) : 0;
  return { ok: true, sent };
}

async function qaList(w) {
  const where = w.role === "metodist" ? `WHERE t.metodist_id = ${Number(w.staff.id)}` : "";
  return q(`SELECT qa.*, t.full_name, t.tuman FROM qa LEFT JOIN teachers t ON t.id = qa.teacher_id ${where}
             ORDER BY (qa.answer IS NULL) DESC, qa.created_at DESC LIMIT 300`);
}
async function qaAnswer(w, body) {
  if (w.role === "rahbar") throw Object.assign(new Error("Rahbariyat kabineti faqat köriş uçun"), { status: 403 });
  const id = Number(body.id);
  const [x] = await q(`SELECT qa.*, t.metodist_id, t.tg_id FROM qa LEFT JOIN teachers t ON t.id = qa.teacher_id WHERE qa.id = $1`, [id]);
  if (!x) throw new Error("Savol topilmadi");
  if (w.role === "metodist" && x.metodist_id !== w.staff.id) throw Object.assign(new Error("Bu savol sizning öqituvçingizdan emas"), { status: 403 });
  const answer = String(body.answer || "").trim().slice(0, 4000);
  if (answer.length < 2) throw new Error("Javob matnini yozing");
  await q(`UPDATE qa SET answer = $2, is_public = $3, answered_at = now() WHERE id = $1`, [id, answer, body.is_public !== false]);
  if (x.tg_id) await sendMany([x.tg_id], `💬 Metodist savolingizga javob berdi\n\n❓ ${x.question}\n\n✅ ${answer}`);
  return { ok: true };
}

async function xlsx(w) {
  const rows = await teacherRows(w);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Öqituvçilar");
  const head = ws.addRow(["№", "F.I.Ş", "Tuman", "Maktab", "Fan", "Metodist", "Telefon", "Oxirgi attestatsiya sinovi", "Oldingisi", "Bu hafta sinov", "Ötilgan mavzular", "Oxirgi faollik"]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0E7C7B" } }; });
  rows.forEach((r, i) => ws.addRow([i + 1, r.full_name, r.tuman, r.maktab, subjName(r.subject), r.metodist || "", r.phone || "",
    r.last_att ?? "", r.prev_att ?? "", r.week_done ? "ha" : "yöq", r.topics_passed,
    r.last_active ? new Date(r.last_active).toLocaleDateString("ru-RU", { timeZone: TZ }) : ""]));
  [5, 30, 20, 14, 18, 24, 16, 12, 10, 10, 10, 14].forEach((wd, i) => { ws.getColumn(i + 1).width = wd; });
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function unregistered(w) {
  if (w.role === "metodist") return [];
  return q(`SELECT full_name, tuman, maktab, subject, phone FROM roster WHERE teacher_id IS NULL ORDER BY subject, tuman, full_name LIMIT 1000`);
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  await refreshBank();
  const action = req.query.action;
  const body = req.body || {};
  try {
    if (action === "login" && req.method === "POST") return res.json(await S.login(body.login, body.password));
    const w = await S.who(req);
    if (!w) return res.status(401).json({ error: "Kiriş muddati tugagan yoki ruxsat yöq. Qayta kiring" });
    if (action === "overview") return res.json(await overview(w));
    if (action === "teachers") return res.json({ teachers: await teacherRows(w), metodists: w.role === "metodist" ? [] : (await q(`SELECT id, full_name, subjects FROM staff WHERE role = 'metodist' AND active ORDER BY full_name`)) });
    if (action === "teacher") return res.json(await teacherDetail(w, Number(req.query.id)));
    if (action === "qa") return res.json({ items: await qaList(w) });
    if (action === "unregistered") return res.json({ items: await unregistered(w) });
    if (action === "xlsx") {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="oqituvchilar.xlsx"');
      return res.status(200).send(await xlsx(w));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
    if (action === "note") return res.json(await sendNote(w, body));
    if (action === "qa_answer") return res.json(await qaAnswer(w, body));
    res.status(400).json({ error: "Nomaʼlum amal" });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code) { console.error("Kabinet xatosi:", err); return res.status(500).json({ error: "Server xatosi" }); }
    res.status(400).json({ error: err.message || "Xatolik" });
  }
};
