// Savolga eʼtiroz: öqituvçi savolda xato körsa, imtihon oynasidan yozadi.
// Test masʼuli va administrator köradi, tuzatadi va javob yozadi (javob öqituvçiga botda boradi).
const { q } = require("./db");
const { getSubject, getQuestions } = require("./questions");
const { sendMany } = require("./notify");

const err = (msg, status = 400) => Object.assign(new Error(msg), { status });

async function create(me, b) {
  const subject = getSubject(b.subject);
  if (!subject) throw err("Fan notöğri");
  const body = String(b.text || "").trim().slice(0, 1000);
  if (body.length < 5) throw err("Eʼtirozni batafsilroq yozing");
  const qid = Number.isInteger(Number(b.qid)) ? Number(b.qid) : null;
  const item = qid !== null ? getQuestions(subject.key)[qid] : null;
  const [{ n }] = await q(`SELECT count(*)::int AS n FROM question_reports WHERE created_at > now() - interval '1 hour' AND teacher_id IS NOT DISTINCT FROM $1`, [me ? me.id : null]);
  if (n >= (me ? 20 : 60)) throw err("Juda köp eʼtiroz yuborildi. Birozdan keyin urinib köring", 429);
  await q(`INSERT INTO question_reports (subject, qid, question, body, teacher_id) VALUES ($1,$2,$3,$4,$5)`,
    [subject.key, qid, item ? item.q : null, body, me ? me.id : null]);
  return { ok: true };
}

function canSee(w) { return ["admin", "baza", "rahbar"].includes(w.role); }

async function list(w, status) {
  if (!canSee(w)) throw err("Eʼtirozlarni test masʼuli köradi", 403);
  const rows = await q(`SELECT r.*, t.full_name, t.tuman FROM question_reports r LEFT JOIN teachers t ON t.id = r.teacher_id
                        WHERE ($1 = 'all' OR r.status = $1) ORDER BY (r.status = 'new') DESC, r.created_at DESC LIMIT 300`, [status === "all" || status === "done" ? status : "new"]);
  const [{ n }] = await q(`SELECT count(*)::int AS n FROM question_reports WHERE status = 'new'`);
  return { items: rows.map((r) => ({ ...r, subjectName: (getSubject(r.subject) || { name: r.subject }).name, current: r.qid !== null && getQuestions(r.subject)[r.qid] ? getQuestions(r.subject)[r.qid].q : null })), open: n };
}

async function done(w, b) {
  if (w.role !== "admin" && w.role !== "baza") throw err("Eʼtirozni test masʼuli yopadi", 403);
  const reply = String(b.reply || "").trim().slice(0, 1500) || null;
  const [r] = await q(`UPDATE question_reports SET status = 'done', reply = $2 WHERE id = $1 RETURNING *`, [Number(b.id), reply]);
  if (!r) throw err("Eʼtiroz topilmadi", 404);
  if (reply && r.teacher_id) {
    const [t] = await q(`SELECT tg_id FROM teachers WHERE id = $1`, [r.teacher_id]);
    if (t && t.tg_id) await sendMany([t.tg_id], `📝 Savolga bildirgan eʼtirozingiz körib çiqildi.\n\n«${(r.question || "").slice(0, 200)}»\n\nJavob: ${reply}`);
  }
  return { ok: true };
}

module.exports = { create, list, done };
