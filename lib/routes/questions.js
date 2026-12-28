// GET /api/questions?subject=inf&count=20[&topic=...] — bankdan tasodifiy savollar (töğri javobsiz)
// Variantlar aralaştirilgan: har biri { i: asl raqami, t: matni } körinişida.
const { refreshBank, getSubject, getQuestions, newSeed, testOrder, topicOrder, optionOrder } = require("../questions");

module.exports = async (req, res) => {
  await refreshBank();
  const subject = getSubject(req.query.subject);
  if (!subject) return res.status(404).json({ error: "Bunday fan topilmadi" });
  const all = getQuestions(subject.key);
  const count = Math.max(1, Math.min(Number(req.query.count) || 20, 100));
  const seed = newSeed();
  const ids = req.query.topic ? topicOrder(subject.key, String(req.query.topic), seed, count) : testOrder(subject.key, seed, count);
  const questions = ids.map((id) => {
    const q = all[id];
    return {
      id,
      q: q.q,
      topic: q.topic || null,
      image: q.image || null,
      options: optionOrder(q, seed, id).map((i) => ({ i, t: q.options[i] })),
    };
  });
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ subject, questions });
};
