// POST /api/check  { subject, index, choice, noExplain } — javobni tekşiradi va AI izohini qaytaradi
// noExplain: true bölsa AI çaqirilmaydi (imtihon oxirida tez tekşiriş uçun)
const { refreshBank, getSubject, getQuestion } = require("../lib/questions");
const { explain } = require("../lib/ai");

module.exports = async (req, res) => {
  await refreshBank();
  if (req.method !== "POST") return res.status(405).json({ error: "Faqat POST" });
  const { subject: key, index, choice, noExplain } = req.body || {};
  const subject = getSubject(key);
  const question = subject && getQuestion(subject.key, Number(index));
  if (!question) return res.status(404).json({ error: "Savol topilmadi" });

  const chosen = Number(choice);
  const correct = chosen === question.answer;
  const explanation = noExplain ? null : await explain(subject.name, question, chosen);
  res.status(200).json({ correct, answer: question.answer, explanation });
};
