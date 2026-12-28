// Yagona server funksiyasi. Vercel bepul tarifida 12 tadan ortiq funksiyaga ruxsat yöq,
// şuning uçun barça /api/... manzillar şu fayl orqali tegişli lib/routes/ fayliga yuboriladi.
const routes = {
  admin: require("../lib/routes/admin"),
  ask: require("../lib/routes/ask"),
  bank: require("../lib/routes/bank"),
  check: require("../lib/routes/check"),
  config: require("../lib/routes/config"),
  files: require("../lib/routes/files"),
  cron: require("../lib/routes/cron"),
  me: require("../lib/routes/me"),
  qa: require("../lib/routes/qa"),
  questions: require("../lib/routes/questions"),
  report: require("../lib/routes/report"),
  setup: require("../lib/routes/setup"),
  staff: require("../lib/routes/staff"),
  subjects: require("../lib/routes/subjects"),
  task: require("../lib/routes/task"),
  telegram: require("../lib/routes/telegram"),
};

module.exports = async (req, res) => {
  let name = req.query && req.query.__r;
  if (!name) {
    const m = String(req.url || "").match(/^\/api\/([a-z]+)/);
    name = m ? m[1] : "";
  }
  if (req.query) delete req.query.__r;
  const handler = routes[name];
  if (!handler) return res.status(404).json({ error: "Topilmadi" });
  return handler(req, res);
};
