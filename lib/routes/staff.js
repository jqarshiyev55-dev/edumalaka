// /api/staff — rahbariyat va metodist kabinetlari (hamda administrator)
// Kiriş: POST ?action=login {login, password}. Keyingi sörovlarda sarlavha: x-staff: <kalit>
// Ruxsatlar serverda tekşiriladi: metodist faqat öziga biriktirilgan öqituvçilarni köradi,
// rahbariyat hammasini faqat köradi, administrator hammasini köradi va boşqaradi.
const ExcelJS = require("exceljs");
const { q, hasDb } = require("../db");
const S = require("../staff");
const { refreshBank, getSubject, getSubjects, getQuestions, fileQuestions } = require("../questions");
const T = require("../tasks");
const A = require("./admin");
const V = require("../vazifa");
const M = require("../staffmsg");
const { sendMany } = require("../notify");
const R = require("../reports");
const I = require("../importer");
const P = require("../reset");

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
  if (w.role === "rahbar" || w.role === "baza") throw Object.assign(new Error("Bu amal metodist uçun"), { status: 403 });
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
  if (w.role === "rahbar" || w.role === "baza") throw Object.assign(new Error("Bu amal metodist uçun"), { status: 403 });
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

/* ---------- Savollar bazasini tahrirlaş (metodist: öz fanlari, administrator: hammasi) ---------- */
function forbid(msg) { const e = new Error(msg || "Bu amal uçun ruxsat yöq"); e.status = 403; return e; }
function mySubjects(w) {
  if (w.role === "admin") return getSubjects().map((s) => s.key);
  if (w.role === "metodist") return (w.staff.subjects || []).filter((k) => getSubject(k));
  return [];
}
// Savollar bazasi: test masʼuli va administrator hamma fanni, metodist esa faqat ruxsat yoqilgan bölsa
function bankSubjects(w) {
  if (w.role === "admin" || w.role === "baza") return getSubjects().map((s) => s.key);
  if (w.role === "metodist" && S.METODIST_EDITS_BANK) return mySubjects(w);
  return [];
}
function canEdit(w, key) { return bankSubjects(w).includes(key); }

function bankList(w, key) {
  if (!canEdit(w, key)) throw forbid("Bu fan savollarini tahrirlaş uçun ruxsat yöq");
  const fileLen = fileQuestions(key).length;
  return {
    subject: key, subjects: bankSubjects(w),
    items: getQuestions(key).map((x, i) => ({ idx: i, q: x.q, options: x.options, answer: x.answer, topic: x.topic || "", image: x.image || null, source: i < fileLen ? "file" : "db" })),
  };
}

function cleanQuestion(b) {
  const question = String(b.q || "").trim().slice(0, 4000);
  const options = [].concat(b.options || []).map((o) => String(o || "").trim().slice(0, 500));
  const answer = Number(b.answer);
  const topic = String(b.topic || "").trim().slice(0, 120) || null;
  if (!question) throw new Error("Savol matnini yozing");
  if (options.length !== 4 || options.some((o) => !o)) throw new Error("Törtta variantning hammasini töldiring");
  if (!(answer >= 0 && answer < 4)) throw new Error("Töğri javobni belgilang");
  const image = /^\/api\/files\?id=\d+&s=[0-9a-f]+$/.test(String(b.image || "")) ? String(b.image) : null;
  return { question, options, answer, topic, image };
}

// Oldindan körilgan va tasdiqlangan savollarni bankka qöşiş
async function bankImport(w, b) {
  const key = String(b.subject || "");
  if (!canEdit(w, key)) throw forbid("Bu fan savollarini tahrirlaş uçun ruxsat yöq");
  const items = [].concat(b.items || []).slice(0, 2000);
  const norm = (t) => String(t || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/\s+/g, " ").trim();
  const seen = new Set(getQuestions(key).map((x) => norm(x.q)));
  const rows = [], errors = [];
  let skipped = 0;
  items.forEach((it, i) => {
    let c;
    try { c = cleanQuestion(it); } catch (e) { errors.push(`${i + 1}-savol: ${e.message}`); return; }
    if (seen.has(norm(c.question))) { skipped++; return; }
    seen.add(norm(c.question));
    rows.push(c);
  });
  const sid = w.staff ? w.staff.id : null;
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    const vals = part.map((_, k) => `($${k * 7 + 1},$${k * 7 + 2},$${k * 7 + 3},$${k * 7 + 4},$${k * 7 + 5},$${k * 7 + 6},$${k * 7 + 7})`).join(",");
    await q(`INSERT INTO bank_questions (subject, topic, question, options, answer, staff_id, image) VALUES ${vals}`,
      part.flatMap((c) => [key, c.topic, c.question, JSON.stringify(c.options), c.answer, sid, c.image]));
  }
  await refreshBank(true);
  return { added: rows.length, skipped, errors: errors.slice(0, 30), errorCount: errors.length, bank: bankList(w, key) };
}

// Word shablon: test masʼuli savollarni şu körinişda yozadi
async function wordTemplate() {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require("docx");
  const P = (t, o = {}) => new Paragraph({ children: [new TextRun({ text: t, ...o })] });
  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("Edumalaka: savollar shabloni")] }),
    P("Har bir savolni raqam bilan boşlang. Variantlarni A) B) C) D) bilan yozing. Töğri javobni «Javob: B» qatori bilan, yoki variant oxiriga * belgisi qöyib, yoki variantni qalin (Bold) qilib belgilang. Mavzu bölsa, «Mavzu:» qatori bilan yozing: u keyingi savollarga taalluqli böladi.", { italics: true }),
    P("Fayl bitta fan uçun bölsin: fan yuklaş paytida tanlanadi. Rasmlar köçirilmaydi, ularni keyin Test bazasida qöşasiz.", { italics: true }),
    P(""),
    P("Mavzu: Kasrlar", { bold: true }),
    P("1. 1/2 + 1/4 nimaga teng?"),
    P("A) 2/6"), P("B) 3/4"), P("C) 1/8"), P("D) 2/4"),
    P("Javob: B"),
    P(""),
    P("2. Qaysi kasr eng katta?"),
    P("A) 1/3"), P("B) 2/5"), P("C) 3/4 *"), P("D) 1/2"),
    P(""),
    P("3. 0,5 qaysi kasrga teng?"),
    P("A) 1/5"), new Paragraph({ children: [new TextRun({ text: "B) 1/2", bold: true })] }), P("C) 5/1"), P("D) 1/50"),
    P(""),
    P("Javoblar kaliti fayl oxirida ham bölişi mumkin, masalan: «Javoblar: 1-B, 2-C, 3-B».", { italics: true }),
    P("Jadval ham böladi: ustunlar Savol | A | B | C | D | Javob.", { italics: true }),
  ];
  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

async function bankSave(w, b) {
  const key = String(b.subject || "");
  if (!canEdit(w, key)) throw forbid("Bu fan savollarini tahrirlaş uçun ruxsat yöq");
  const c = cleanQuestion(b);
  const sid = w.staff ? w.staff.id : null;
  const fileLen = fileQuestions(key).length;
  const all = getQuestions(key);
  if (b.idx === undefined || b.idx === null || b.idx === "") {
    await q(`INSERT INTO bank_questions (subject, topic, question, options, answer, staff_id, image) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [key, c.topic, c.question, JSON.stringify(c.options), c.answer, sid, c.image]);
  } else {
    const idx = Number(b.idx);
    if (!(idx >= 0 && idx < all.length)) throw new Error("Savol topilmadi");
    if (idx < fileLen) {
      await q(`INSERT INTO question_edits (subject, idx, topic, question, options, answer, staff_id, image) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
               ON CONFLICT (subject, idx) DO UPDATE SET topic = $3, question = $4, options = $5, answer = $6, staff_id = $7, image = $8, updated_at = now()`,
        [key, idx, c.topic, c.question, JSON.stringify(c.options), c.answer, sid, c.image]);
    } else {
      await q(`UPDATE bank_questions SET topic = $1, question = $2, options = $3, answer = $4, staff_id = $5, image = $8, updated_at = now() WHERE id = $6 AND subject = $7`,
        [c.topic, c.question, JSON.stringify(c.options), c.answer, sid, all[idx]._bid, key, c.image]);
    }
  }
  await refreshBank(true);
  return bankList(w, key);
}

/* ---------- Topşiriqlar (metodist: öz öqituvçilariga) ---------- */
async function taskList(w) {
  const where = w.role === "metodist" ? `WHERE metodist_id = ${Number(w.staff.id)}` : "";
  const rows = await q(`SELECT * FROM assignments ${where} ORDER BY created_at DESC LIMIT 100`);
  const out = [];
  for (const a of rows) {
    const st = await T.statusRows(a.id);
    if (a.kind === "task") { const r = await V.rows(a); out.push({ ...a, subjectName: subjName(a.subject), summary: r.summary }); continue; }
    out.push({ ...a, subjectName: subjName(a.subject), summary: T.summary(st.rows) });
  }
  return { assignments: out, subjects: w.role === "metodist" ? [...new Set([...mySubjects(w), "ped", "kasb"])] : getSubjects().map((s) => s.key), today: T.today(),
    canTest: w.role === "baza" || (w.role === "metodist" && S.METODIST_GIVES_TESTS), canTask: w.role === "metodist" };
}
// Topşiriqni tahrirlaş: nomi, muddati, ötiş foizi, vazifa matni. Metodist öz topşirigini, test masʼuli va administrator hammasini
async function taskUpdate(w, b) {
  if (w.role === "rahbar") throw forbid("Rahbariyat kabineti faqat köriş uçun");
  const a = await ownTask(w, b.id);
  const title = String(b.title || a.title).trim().slice(0, 200);
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(String(b.deadline || "")) ? b.deadline : null;
  const pass = Math.max(1, Math.min(100, Number(b.pass_pct) || a.pass_pct));
  const bodyText = b.body === undefined ? a.body : String(b.body || "").slice(0, 8000);
  if (title.length < 3) throw new Error("Topşiriq nomini yozing");
  await q(`UPDATE assignments SET title = $2, deadline = COALESCE($3::date, deadline), pass_pct = $4, body = $5,
             reminded = CASE WHEN $3::date IS NOT NULL AND $3::date <> deadline THEN false ELSE reminded END,
             reported = CASE WHEN $3::date IS NOT NULL AND $3::date <> deadline THEN false ELSE reported END WHERE id = $1`,
    [a.id, title, deadline, pass, bodyText]);
  return { ok: true };
}
async function ownTask(w, id) {
  const [a] = await q(`SELECT * FROM assignments WHERE id = $1`, [Number(id)]);
  if (!a) throw new Error("Topşiriq topilmadi");
  if (w.role === "metodist" && a.metodist_id !== w.staff.id) throw forbid();
  return a;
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
    if (action === "set_password" && req.method === "POST") {
      if (!w.staff) throw forbid("Administrator parolini Vercel sozlamalarida özgartiradi");
      return res.json(await S.setPassword(w.staff, body.old, body.password));
    }
    // Vaqtinçalik parol bilan kirgan xodim avval parolini almaştiradi
    if (w.staff && w.staff.must_change) return res.status(403).json({ error: "Avval vaqtinçalik parolni almaştiring", must_change: true, me: S.publicStaff(w.staff) });
    if (action === "msgs") return res.json({ inbox: await M.inbox(w), sent: w.role === "metodist" ? [] : await M.sent(w),
      metodists: w.role === "metodist" ? [] : await q(`SELECT id, full_name, subjects FROM staff WHERE role = 'metodist' AND active ORDER BY full_name`) });
    if (action === "unread") return res.json({ n: await M.unread(w) });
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
    if (action === "bank") return res.json(bankList(w, String(req.query.subject || bankSubjects(w)[0] || "")));
    if (action === "bank_info") { if (!bankSubjects(w).length) throw forbid(); return res.json({ bank: await A.bankInfo() }); }
    if (action === "template") {
      // Metodistlarga yuboriladigan tayyor Word shablon (data/test-shabloni.docx)
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", 'attachment; filename="test-shabloni.docx"');
      return res.status(200).send(require("fs").readFileSync(require("path").join(__dirname, "../../data/test-shabloni.docx")));
    }
    if (action === "reports") return res.json(await R.list(w, req.query.status));
    if (action === "tasks") return res.json(await taskList(w));
    if (action === "task") {
      const a = await ownTask(w, req.query.id);
      if (a.kind === "task") return res.json(await V.rows(a));
      const st = await T.statusRows(Number(req.query.id)); return res.json({ ...st, summary: T.summary(st.rows) }); }
    if (action === "submission") { const a = await ownTask(w, req.query.id); return res.json(await V.submission(a, req.query.sid)); }
    if (action === "task_xlsx") {
      await ownTask(w, req.query.id);
      const f = await A.xlsxStatus(Number(req.query.id));
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${f.name}"`);
      return res.status(200).send(Buffer.from(f.buf));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
    if (action === "bank_save") return res.json(await bankSave(w, body));
    if (action === "bank_parse") {
      // Word yoki PDF faylni öqiydi, hali saqlamaydi: oldindan köriş uçun
      if (!canEdit(w, String(body.subject || ""))) throw forbid();
      const buf = Buffer.from(String(body.file || ""), "base64");
      if (buf.length < 100) throw new Error("Fayl böş yoki yuklanmadi");
      const { saveFile } = require("../files");
      let nimg = 0;
      const items = await I.parse(buf, body.name, getQuestions(body.subject).map((x) => x.q), {
        saveImage: async (b, ext) => { if (++nimg > 60) return null; return (await saveFile({ name: `savol-rasm.${ext}`, data: b.toString("base64") }, "bank", w.id || null)).url; },
      });
      if (!items.length) throw new Error("Faylda savol topilmadi. Namunani «Word shablon» faylidan köring");
      return res.json({ items, subject: body.subject });
    }
    if (action === "bank_import") return res.json(await bankImport(w, body));
    if (action === "report_done") return res.json(await R.done(w, body));
    if (action === "task_update") return res.json(await taskUpdate(w, body));
    if (action === "teacher_reset") return res.json(await P.adminReset(w, Number(body.id)));
    if (action === "msg_send") return res.json(await M.create(w, body));
    if (action === "msg_mark") return res.json(await M.mark(w, body));
    if (action === "task_create") {
      if (body.kind === "task") {
        // Vazifa (matn, fayl): metodist öz öqituvçilariga
        if (w.role !== "metodist") throw forbid("Vazifani metodist beradi");
        if (![...mySubjects(w), "ped", "kasb"].includes(body.subject)) throw forbid("Bu fan sizga biriktirilmagan");
        return res.json(await V.create(body, w.staff, req.headers["x-forwarded-host"] || req.headers.host));
      }
      // Test: test masʼuli (fan öqituvçilariga yoki hammaga). Metodist faqat ruxsat yoqilgan bölsa
      if (w.role === "baza") return res.json(await A.create(body, null));
      if (w.role === "metodist" && S.METODIST_GIVES_TESTS) {
        if (![...mySubjects(w), "ped", "kasb"].includes(body.subject)) throw forbid("Bu fan sizga biriktirilmagan");
        return res.json(await A.create(body, w.staff));
      }
      throw forbid("Test topşiriqlarini test masʼuli beradi");
    }
    if (action === "grade") {
      if (w.role === "rahbar") throw forbid();
      const a = await ownTask(w, body.id);
      return res.json(await V.grade(a, body, w.staff));
    }
    if (action === "task_remind") {
      if (w.role === "rahbar") throw forbid();
      const a = await ownTask(w, body.id);
      if (a.kind === "task") return res.json(await V.remind(a));
      return res.json(await A.remind(Number(body.id)));
    }
    if (action === "note") return res.json(await sendNote(w, body));
    if (action === "qa_answer") return res.json(await qaAnswer(w, body));
    res.status(400).json({ error: "Nomaʼlum amal" });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (err.code) { console.error("Kabinet xatosi:", err); return res.status(500).json({ error: "Server xatosi" }); }
    res.status(400).json({ error: err.message || "Xatolik" });
  }
};
