// /api/files — fayl yuklaş (POST, kirgan xodim yoki öqituvçi) va oçiş (GET, imzolangan havola bilan)
const { q, hasDb } = require("../db");
const F = require("../files");
const S = require("../staff");
const { teacherFromToken } = require("../auth");

module.exports = async (req, res) => {
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  try {
    if (req.method === "GET") {
      const id = Number(req.query.id);
      if (!id || !F.checkSig(id, req.query.s)) return res.status(404).json({ error: "Fayl topilmadi" });
      const [f] = await q(`SELECT name, mime, data FROM files WHERE id = $1`, [id]);
      if (!f) return res.status(404).json({ error: "Fayl topilmadi" });
      const inline = f.mime.startsWith("image/") || f.mime === "application/pdf";
      res.setHeader("Content-Type", f.mime);
      res.setHeader("Cache-Control", "private, max-age=86400");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`);
      return res.status(200).send(Buffer.from(f.data));
    }
    if (req.method !== "POST") return res.status(405).json({ error: "POST kerak" });
    const body = req.body || {};
    const w = await S.who(req);
    if (w && w.role !== "rahbar") return res.json(await F.saveFile(body, w.role === "admin" ? "admin" : "staff", w.staff ? w.staff.id : null));
    const t = await teacherFromToken(req.headers["x-login"]);
    if (t) return res.json(await F.saveFile(body, "teacher", t.id));
    res.status(401).json({ error: "Fayl yuklaş uçun kiring" });
  } catch (err) {
    if (err.code) { console.error("Fayl xatosi:", err); return res.status(500).json({ error: "Server xatosi" }); }
    res.status(400).json({ error: err.message });
  }
};
