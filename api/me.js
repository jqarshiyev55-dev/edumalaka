// /api/me — Telegram orqali kirgan öqituvçining şaxsiy kabineti
// Sarlavhada: x-login: <botdan olingan kiriş kaliti>
// GET                         -> maʼlumotlar, natijalar tarixi, metodistga bergan savollari
// POST ?action=result  {...}  -> natijani saqlaydi va oldingi xuddi şunday urinişni qaytaradi
// POST ?action=ask     {...}  -> metodistga savol yuboradi
const { q, hasDb } = require("../lib/db");
const { teacherFromToken } = require("../lib/auth");
const { getSubject } = require("../lib/questions");
const { sendMany } = require("../lib/notify");

const MODES = ["maşq", "imtihon", "att", "ms", "topic"];

function shape(r) {
  return { id: r.id, mode: r.mode, subject: r.subject, topic: r.topic, score: r.score, total: r.total, seconds: r.seconds, weak: r.weak || [], date: new Date(r.created_at).getTime() };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  try {
    const me = await teacherFromToken(req.headers["x-login"]);
    if (!me) return res.status(401).json({ error: "Kiriş havolasi eskirgan. Botdan «Saytga kiriş» tugmasini qayta bosing." });
    const action = req.query.action;

    if (req.method === "GET") {
      const results = await q(`SELECT * FROM results WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 500`, [me.id]);
      const questions = await q(`SELECT id, subject, topic, question, answer, answered_at, created_at FROM qa WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 50`, [me.id]);
      return res.json({
        teacher: { name: me.full_name, tuman: me.tuman, maktab: me.maktab, subject: me.subject },
        results: results.map(shape), questions,
      });
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
    const b = req.body || {};

    if (action === "result") {
      const mode = MODES.includes(b.mode) ? b.mode : "maşq";
      const subject = getSubject(b.subject);
      const total = Math.max(1, Math.min(Number(b.total) || 0, 200));
      const score = Math.max(0, Math.min(Number(b.score) || 0, total));
      if (!subject) return res.status(400).json({ error: "Fan notöğri" });
      const topic = b.topic ? String(b.topic).slice(0, 120) : null;
      const weak = Array.isArray(b.weak) ? b.weak.slice(0, 10).map((t) => String(t).slice(0, 120)) : [];
      const [prev] = await q(
        `SELECT * FROM results WHERE teacher_id = $1 AND mode = $2 AND subject = $3 AND topic IS NOT DISTINCT FROM $4 ORDER BY created_at DESC LIMIT 1`,
        [me.id, mode, subject.key, topic]);
      const [row] = await q(
        `INSERT INTO results (teacher_id, mode, subject, topic, score, total, seconds, weak) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *`,
        [me.id, mode, subject.key, topic, score, total, Math.max(0, Number(b.seconds) || 0), JSON.stringify(weak)]);
      return res.json({ result: shape(row), previous: prev ? shape(prev) : null });
    }

    if (action === "ask") {
      const text = String(b.text || "").trim().slice(0, 1500);
      if (text.length < 10) return res.status(400).json({ error: "Savolni batafsilroq yozing (kamida 10 ta belgi)" });
      const [{ n }] = await q(`SELECT count(*)::int AS n FROM qa WHERE teacher_id = $1 AND answer IS NULL`, [me.id]);
      if (n >= 10) return res.status(400).json({ error: "Sizda javob kutayotgan 10 ta savol bor. Avval ularga javob kelsin." });
      const subject = getSubject(b.subject);
      const topic = b.topic ? String(b.topic).slice(0, 120) : null;
      const [row] = await q(`INSERT INTO qa (teacher_id, subject, topic, question) VALUES ($1,$2,$3,$4) RETURNING *`,
        [me.id, subject ? subject.key : null, topic, text]);
      const admins = (await q(`SELECT tg_id FROM admins`)).map((r) => r.tg_id);
      await sendMany(admins, `❓ Yangi savol (${subject ? subject.name : "umumiy"}${topic ? ", " + topic : ""})\n${me.full_name}, ${me.tuman}\n\n${text}\n\nJavob beriş: saytdagi boşqaruv sahifasi → Savollar`);
      return res.json({ question: row });
    }
    res.status(400).json({ error: "Nomaʼlum amal" });
  } catch (err) {
    console.error("Kabinet xatosi:", err);
    res.status(500).json({ error: "Server xatosi" });
  }
};
