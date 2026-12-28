// GET /api/qa[?subject=inf] — metodist javob bergan ommaviy savollar (savol beruvçining ismisiz)
const { q, hasDb } = require("../lib/db");

module.exports = async (req, res) => {
  if (!hasDb()) return res.status(200).json({ items: [], db: false });
  try {
    const subject = req.query.subject ? String(req.query.subject) : null;
    const items = await q(
      `SELECT id, subject, topic, question, answer, answered_at FROM qa
        WHERE answer IS NOT NULL AND is_public AND ($1::text IS NULL OR subject = $1)
        ORDER BY answered_at DESC LIMIT 300`, [subject]);
    res.setHeader("Cache-Control", "s-maxage=60");
    res.status(200).json({ items, db: true });
  } catch (err) {
    console.error("Savol-javob xatosi:", err);
    res.status(500).json({ error: "Server xatosi" });
  }
};
