// GET /api/questions?subject=inf — fan savollari (to'g'ri javobsiz)
const { getSubject, getQuestions } = require("../lib/questions");

module.exports = (req, res) => {
  const subject = getSubject(req.query.subject);
  if (!subject) return res.status(404).json({ error: "Bunday fan topilmadi" });
  const questions = getQuestions(subject.key).map((q, index) => ({
    index,
    q: q.q,
    options: q.options,
  }));
  res.status(200).json({ subject, questions });
};
