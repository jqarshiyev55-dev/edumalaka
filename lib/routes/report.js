// /api/report — imtihon oynasidagi «Eʼtiroz» tugmasi: savolda xato bölsa, test masʼuliga yuboriladi
const { hasDb } = require("../db");
const { teacherFromToken } = require("../auth");
const R = require("../reports");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  try {
    const me = req.headers["x-login"] ? await teacherFromToken(req.headers["x-login"]) : null;
    res.json(await R.create(me, req.body || {}));
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error("Eʼtiroz xatosi:", e);
    res.status(500).json({ error: "Server xatosi" });
  }
};
