// GET /api/questions?subject=inf&count=20 — bankdan tasodifiy savollar (töğri javobsiz)
// Variantlar aralaştirilgan: har biri { i: asl raqami, t: matni } körinişida.
const { getSubject, getQuestions, newSeed, testOrder, optionOrder } = require("../lib/questions");

module.exports = (req, res) => {
  const subject = getSubject(req.query.subject);
  if (!subject) return res.status(404).json({ error: "Bunday fan topilmadi" });
  const all = getQuestions(subject.key);
  const count = Math.max(1, Math.min(Number(req.query.count) || 20, 100));
  const seed = newSeed();
  const questions = testOrder(subject.key, seed, count).map((id) => {
    const q = all[id];
    return {
      id,
      q: q.q,
      topic: q.topic || null,
      options: optionOrder(q, seed, id).map((i) => ({ i, t: q.options[i] })),
    };
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ subject, questions });
};
