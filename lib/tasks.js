// Topşiriqlar (nazorat testlari) böyiça umumiy funksiyalar: bot, sayt va boşqaruv sahifasi uçun.
const crypto = require("crypto");
const { q } = require("./db");
const { getSubject, getQuestions, newSeed, testOrder, optionOrder } = require("./questions");

const TZ = "Asia/Tashkent";

function today() {
  // Toşkent vaqti böyiça bugungi sana: YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function fmtDate(d) {
  const s = typeof d === "string" ? d.slice(0, 10) : new Date(d).toISOString().slice(0, 10);
  const [y, m, day] = s.split("-");
  return `${day}.${m}.${y}`;
}

// Saytdagi topşiriq havolasi uçun imzo: boşqa birovning urinişini oça olmaslik uçun
function secret() {
  return crypto.createHash("sha256").update("edumalaka-task:" + (process.env.TELEGRAM_BOT_TOKEN || "") + (process.env.ADMIN_PASSWORD || "")).digest();
}
function taskToken(attemptId) {
  const sig = crypto.createHmac("sha256", secret()).update(String(attemptId)).digest("hex").slice(0, 20);
  return `${attemptId}.${sig}`;
}
function verifyToken(token) {
  const [id, sig] = String(token || "").split(".");
  if (!id || !sig) return null;
  const good = taskToken(id).split(".")[1];
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  return Number(id);
}

// Öqituvçi uçun tegişli topşiriqlar (öz fani yoki "hamma uçun")
async function assignmentsFor(teacher) {
  return q(
    `SELECT a.*, t.status, t.score, t.total, t.id AS attempt_id, t.finished_at
       FROM assignments a
       LEFT JOIN attempts t ON t.assignment_id = a.id AND t.teacher_id = $1
      WHERE a.kind = 'test' AND ((a.target <> 'metodist' AND (a.target = 'all' OR a.subject = $2 OR a.subject IN ('ped','kasb')))
         OR (a.target = 'metodist' AND a.metodist_id = $3 AND (a.subject = $2 OR a.subject IN ('ped','kasb'))))
      ORDER BY a.deadline DESC, a.id DESC LIMIT 20`,
    [teacher.id, teacher.subject, teacher.metodist_id || 0]
  );
}

async function getOrCreateAttempt(assignment, teacher) {
  const total = Math.min(assignment.q_count, getQuestions(assignment.subject).length);
  const ins = await q(
    `INSERT INTO attempts (assignment_id, teacher_id, seed, total) VALUES ($1, $2, $3, $4)
     ON CONFLICT (assignment_id, teacher_id) DO NOTHING RETURNING *`,
    [assignment.id, teacher.id, newSeed(), total]
  );
  if (ins.length) return ins[0];
  const rows = await q(`SELECT * FROM attempts WHERE assignment_id = $1 AND teacher_id = $2`, [assignment.id, teacher.id]);
  return rows[0];
}

// Urinişdagi savollar: [{id, question, order}]
function attemptQuestions(attempt, subjectKey) {
  const all = getQuestions(subjectKey);
  return testOrder(subjectKey, attempt.seed, attempt.total).map((id) => ({
    id, question: all[id], order: optionOrder(all[id], attempt.seed, id),
  }));
}

function passed(attempt, assignment) {
  return attempt.total > 0 && (attempt.score * 100) / attempt.total >= assignment.pass_pct;
}

// Topşiriq böyiça barça tegişli öqituvçilar va ularning holati
async function statusRows(assignmentId) {
  const [a] = await q(`SELECT * FROM assignments WHERE id = $1`, [assignmentId]);
  if (!a) return null;
  const rows = await q(
    `SELECT tc.id, tc.full_name, tc.tuman, tc.maktab, tc.subject, tc.tg_username, tc.tg_id,
            t.status, t.score, t.total, t.finished_at,
            (t.finished_at AT TIME ZONE '${TZ}')::date > $2::date AS late
       FROM teachers tc
       LEFT JOIN attempts t ON t.teacher_id = tc.id AND t.assignment_id = $1
      WHERE tc.step = 'done' AND ($3 = 'all' OR $4 IN ('ped','kasb') OR tc.subject = $4)
        AND ($3 <> 'metodist' OR tc.metodist_id = $5)
      ORDER BY tc.tuman, tc.maktab, tc.full_name`,
    [a.id, a.deadline, a.target, a.subject, a.metodist_id || 0]
  );
  for (const r of rows) {
    if (r.status === "done") r.state = passed(r, a) ? "passed" : "failed";
    else if (r.status === "in_progress") r.state = "started";
    else r.state = "none";
  }
  return { assignment: a, rows };
}

const STATE_NAMES = { passed: "Ötdi", failed: "Ötmadi", started: "Boşlagan, tugatmagan", none: "Bajarmagan" };

function summary(rows) {
  const s = { total: rows.length, passed: 0, failed: 0, started: 0, none: 0 };
  rows.forEach((r) => s[r.state]++);
  return s;
}

module.exports = {
  today, addDays, fmtDate, taskToken, verifyToken, assignmentsFor, getOrCreateAttempt,
  attemptQuestions, passed, statusRows, summary, STATE_NAMES, getSubject,
};
