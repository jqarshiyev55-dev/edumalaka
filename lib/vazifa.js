// Vazifalar: metodist matn va fayllar (Word, Excel, PDF, rasm) bilan topşiriq beradi,
// öqituvçi matn yoki fayl bilan javob qaytaradi, metodist baholaydi.
const { q } = require("./db");
const T = require("./tasks");
const F = require("./files");
const { getSubject } = require("./questions");
const { sendMany } = require("./notify");

const subjName = (k) => (getSubject(k) || { name: k || "" }).name;
const SUB_STATE = { none: "Topşirmagan", submitted: "Tekşiriş kutilmoqda", returned: "Qayta işlaşga qaytarildi", checked: "Baholandi" };

function inScope(a, t) {
  return (a.target === "all" || ["ped", "kasb"].includes(a.subject) || a.subject === t.subject)
    && (a.target !== "metodist" || a.metodist_id === t.metodist_id);
}

async function create(body, staff, host) {
  const title = String(body.title || "").trim().slice(0, 120);
  const text = String(body.body || "").trim().slice(0, 5000);
  const subject = getSubject(body.subject);
  const deadline = String(body.deadline || "");
  if (!title || !subject || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) throw new Error("Nomi, fan va muddatni töldiring");
  if (deadline < T.today()) throw new Error("Muddat bugundan oldin bölmasin");
  const files = await F.ownFiles(body.files, "staff", staff.id);
  if (!text && !files.length) throw new Error("Vazifa matnini yozing yoki fayl biriktiring");
  const [a] = await q(
    `INSERT INTO assignments (title, subject, q_count, deadline, pass_pct, target, metodist_id, kind, body, files)
     VALUES ($1,$2,0,$3,0,'metodist',$4,'task',$5,$6) RETURNING *`,
    [title, subject.key, deadline, staff.id, text, JSON.stringify(files)]);
  const st = await T.statusRows(a.id);
  const ids = st.rows.map((r) => r.tg_id);
  const notified = await sendMany(ids,
    `📎 Yangi vazifa: ${title}\n\nMetodist: ${staff.full_name}\nMuddat: ${T.fmtDate(deadline)} gaça${files.length ? `\nBiriktirilgan fayllar: ${files.length} ta` : ""}\n\nVazifani saytdagi kabinetingizda oçib, javobingizni yuboring.`,
    host ? { inline_keyboard: [[{ text: "🌐 Saytda oçiş", url: `https://${host}/#/vazifa/${a.id}` }]] } : undefined);
  return { assignment: a, notified };
}

// Vazifa böyiça öqituvçilar va ularning javoblari (metodist körinişi)
async function rows(a) {
  const st = await T.statusRows(a.id);
  const subs = await q(`SELECT * FROM submissions WHERE assignment_id = $1`, [a.id]);
  const by = Object.fromEntries(subs.map((s) => [s.teacher_id, s]));
  const out = st.rows.map((r) => {
    const s = by[r.id];
    return { id: r.id, full_name: r.full_name, tuman: r.tuman, maktab: r.maktab, subject: r.subject,
      state: s ? s.status : "none", submission_id: s ? s.id : null, grade: s ? s.grade : null, submitted_at: s ? s.submitted_at : null };
  });
  const summary = { total: out.length, none: 0, submitted: 0, returned: 0, checked: 0 };
  out.forEach((r) => summary[r.state]++);
  return { assignment: { ...a, files: F.withUrls(a.files) }, rows: out, summary };
}

async function submission(a, id) {
  const [s] = await q(`SELECT s.*, t.full_name, t.tuman, t.maktab FROM submissions s JOIN teachers t ON t.id = s.teacher_id WHERE s.id = $1 AND s.assignment_id = $2`, [Number(id), a.id]);
  if (!s) throw new Error("Javob topilmadi");
  return { ...s, files: F.withUrls(s.files) };
}

async function grade(a, body, staff) {
  const s = await submission(a, body.submission_id);
  const status = body.status === "returned" ? "returned" : "checked";
  const g = body.grade === "" || body.grade === null || body.grade === undefined ? null : Math.max(0, Math.min(100, Math.round(Number(body.grade))));
  const feedback = String(body.feedback || "").trim().slice(0, 3000);
  await q(`UPDATE submissions SET status = $1, grade = $2, feedback = $3, checked_at = now() WHERE id = $4`, [status, g, feedback, s.id]);
  const [t] = await q(`SELECT tg_id FROM teachers WHERE id = $1`, [s.teacher_id]);
  if (t && t.tg_id) await sendMany([t.tg_id],
    status === "returned"
      ? `↩️ "${a.title}" vazifangiz qayta işlaşga qaytarildi.${feedback ? `\n\nMetodist izohi: ${feedback}` : ""}\n\nSaytdagi kabinetingizda tuzatib, qayta yuboring.`
      : `✅ "${a.title}" vazifangiz baholandi${g !== null ? `: ${g} ball (100 dan)` : ""}.${feedback ? `\n\nMetodist izohi: ${feedback}` : ""}`);
  return { ok: true };
}

/* ---------- Öqituvçi tomoni ---------- */
async function listFor(t) {
  const list = await q(
    `SELECT a.id, a.title, a.subject, a.deadline, a.created_at, s.status, s.grade
       FROM assignments a LEFT JOIN submissions s ON s.assignment_id = a.id AND s.teacher_id = $1
      WHERE a.kind = 'task' AND a.target = 'metodist' AND a.metodist_id = $2 AND (a.subject = $3 OR a.subject IN ('ped','kasb'))
      ORDER BY a.deadline DESC, a.id DESC LIMIT 30`, [t.id, t.metodist_id || 0, t.subject]);
  return list.map((r) => ({ ...r, subjectName: subjName(r.subject), state: r.status || "none" }));
}
async function openFor(t, id) {
  const [a] = await q(`SELECT a.*, m.full_name AS metodist FROM assignments a LEFT JOIN staff m ON m.id = a.metodist_id WHERE a.id = $1 AND a.kind = 'task'`, [Number(id)]);
  if (!a || !inScope(a, t)) { const e = new Error("Vazifa topilmadi"); e.status = 404; throw e; }
  const [s] = await q(`SELECT * FROM submissions WHERE assignment_id = $1 AND teacher_id = $2`, [a.id, t.id]);
  return {
    task: { id: a.id, title: a.title, body: a.body, subjectName: subjName(a.subject), deadline: a.deadline, metodist: a.metodist, files: F.withUrls(a.files), late: a.deadline < T.today() },
    submission: s ? { ...s, files: F.withUrls(s.files) } : null,
  };
}
async function submit(t, body) {
  const { task, submission: old } = await openFor(t, body.id);
  if (old && old.status === "checked") throw new Error("Bu vazifa allaqaçon baholangan");
  const text = String(body.text || "").trim().slice(0, 10000);
  const files = await F.ownFiles(body.files, "teacher", t.id);
  if (!text && !files.length) throw new Error("Javob yozing yoki fayl biriktiring");
  await q(`INSERT INTO submissions (assignment_id, teacher_id, text, files) VALUES ($1,$2,$3,$4)
           ON CONFLICT (assignment_id, teacher_id) DO UPDATE SET text = $3, files = $4, status = 'submitted', submitted_at = now()`,
    [task.id, t.id, text, JSON.stringify(files)]);
  const [m] = await q(`SELECT tg_id FROM staff WHERE id = (SELECT metodist_id FROM assignments WHERE id = $1)`, [task.id]);
  if (m && m.tg_id) await sendMany([m.tg_id], `📥 ${t.full_name} "${task.title}" vazifasiga javob yubordi.`);
  return openFor(t, task.id);
}

async function remind(a) {
  const r = await rows(a);
  const ids = (await q(`SELECT tg_id FROM teachers WHERE id = ANY($1::int[])`, [r.rows.filter((x) => x.state === "none" || x.state === "returned").map((x) => x.id)])).map((x) => x.tg_id);
  const sent = await sendMany(ids, `⏰ Eslatma: "${a.title}" vazifasini topşiriş muddati ${T.fmtDate(a.deadline)} gaça. Javobingizni saytdagi kabinetingizdan yuboring.`);
  return { sent, total: ids.length };
}

module.exports = { remind, SUB_STATE, create, rows, submission, grade, listFor, openFor, submit };
