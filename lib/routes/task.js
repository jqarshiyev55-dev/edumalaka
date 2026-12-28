// /api/task — öqituvçi topşiriqni saytda bajariši uçun (botdan berilgan maxfiy havola orqali)
// GET  ?token=...                 -> topşiriq va savollar (töğri javobsiz, agar hali bajarilmagan bölsa)
// POST { token, answers: {pos: asl_variant} } -> javoblarni tekşirib, natijani saqlaydi
const { q, hasDb } = require("../db");
const T = require("../tasks");

async function load(token) {
  const id = T.verifyToken(token);
  if (!id) return null;
  const rows = await q(
    `SELECT t.*, a.title, a.subject, a.deadline, a.pass_pct, tc.full_name
       FROM attempts t JOIN assignments a ON a.id = t.assignment_id JOIN teachers tc ON tc.id = t.teacher_id
      WHERE t.id = $1`, [id]);
  return rows[0] || null;
}

function view(at) {
  const subject = T.getSubject(at.subject);
  const done = at.status === "done";
  const items = T.attemptQuestions(at, at.subject).map((it, pos) => {
    const out = { pos, id: it.id, q: it.question.q, topic: it.question.topic || null, image: it.question.image || null, options: it.order.map((i) => ({ i, t: it.question.options[i] })) };
    if (done) {
      out.answer = it.question.answer;
      const mine = at.answers ? at.answers[String(pos)] : undefined;
      out.mine = mine === undefined ? null : Number(mine);
    }
    return out;
  });
  return {
    title: at.title, teacher: at.full_name, subject, deadline: at.deadline, passPct: at.pass_pct,
    status: at.status, total: at.total, score: done ? at.score : null, questions: items,
  };
}

const { refreshBank } = require("../questions");
module.exports = async (req, res) => {
  await refreshBank();
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  try {
    if (req.method === "GET") {
      const at = await load(req.query.token);
      if (!at) return res.status(404).json({ error: "Topşiriq topilmadi yoki havola notöğri" });
      return res.status(200).json(view(at));
    }
    if (req.method === "POST") {
      const { token, answers } = req.body || {};
      const at = await load(token);
      if (!at) return res.status(404).json({ error: "Topşiriq topilmadi yoki havola notöğri" });
      if (at.status !== "done") {
        const items = T.attemptQuestions(at, at.subject);
        const clean = {};
        let score = 0;
        items.forEach((it, pos) => {
          const v = answers && answers[pos];
          if (v === undefined || v === null || !(Number(v) >= 0 && Number(v) < it.question.options.length)) return;
          clean[pos] = Number(v);
          if (Number(v) === it.question.answer) score++;
        });
        await q(
          `UPDATE attempts SET score = $2, answers = $3::jsonb, pos = total, status = 'done', finished_at = now()
            WHERE id = $1 AND status = 'in_progress'`,
          [at.id, score, JSON.stringify(clean)]
        );
      }
      return res.status(200).json(view(await load(token)));
    }
    res.status(405).json({ error: "Notöğri söröv" });
  } catch (err) {
    console.error("Topşiriq xatosi:", err);
    res.status(500).json({ error: "Server xatosi" });
  }
};
