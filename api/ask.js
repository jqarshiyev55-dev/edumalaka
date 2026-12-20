// POST /api/ask  { messages: [{role:"user"|"assistant", text}] } — AI yordamchi
const { ask } = require("../lib/ai");

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "Faqat POST" });
  const raw = Array.isArray(req.body && req.body.messages) ? req.body.messages : [];
  // Oxirgi 6 ta xabar, har biri 1500 belgigacha (xarajatni cheklash uchun)
  const history = raw
    .slice(-6)
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.text === "string" && m.text.trim())
    .map((m) => ({ role: m.role, content: m.text.slice(0, 1500) }));
  while (history.length && history[0].role !== "user") history.shift();
  if (!history.length || history[history.length - 1].role !== "user") {
    return res.status(400).json({ error: "Savol yozilmagan" });
  }
  const answer = await ask(history);
  res.status(200).json({ answer });
};
