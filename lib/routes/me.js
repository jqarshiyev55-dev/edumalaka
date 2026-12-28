// /api/me — Telegram orqali kirgan öqituvçining şaxsiy kabineti
// Sarlavhada: x-login: <botdan olingan kiriş kaliti>
// GET                         -> maʼlumotlar, natijalar tarixi, metodistga bergan savollari
// POST ?action=result  {...}  -> natijani saqlaydi va oldingi xuddi şunday urinişni qaytaradi
// POST ?action=ask     {...}  -> metodistga savol yuboradi
const { q, hasDb } = require("../db");
const V = require("../vazifa");
const { teacherFromToken, loginToken } = require("../auth");
const S = require("../staff");
const P = require("../reset");
const { getSubject } = require("../questions");
const { sendMany } = require("../notify");

const MODES = ["maşq", "imtihon", "att", "ms", "topic"];

function shape(r) {
  return { id: r.id, mode: r.mode, subject: r.subject, topic: r.topic, score: r.score, total: r.total, seconds: r.seconds, weak: r.weak || [], date: new Date(r.created_at).getTime() };
}

function cleanLogin(v) {
  const login = String(v || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(login)) throw Object.assign(new Error("Login 3–30 ta lotin harfi yoki raqamdan iborat bölsin (böşliqsiz). Masalan: karimova45"), { status: 400 });
  return login;
}
function checkNewPassword(p) {
  if (String(p || "").length < 6) throw Object.assign(new Error("Parol kamida 6 ta belgidan iborat bölsin"), { status: 400 });
}

// Saytda röyxatdan ötiş: F.I.Ş, tuman, maktab, fan, login va parol
async function register(b) {
  const full_name = String(b.full_name || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const tuman = String(b.tuman || "").trim().slice(0, 120);
  const maktab = String(b.maktab || "").trim().slice(0, 120);
  const subject = getSubject(b.subject);
  if (full_name.split(" ").length < 2) throw Object.assign(new Error("Familiya va ismingizni töliq yozing"), { status: 400 });
  if (tuman.length < 3 || !maktab) throw Object.assign(new Error("Tuman va maktabni yozing"), { status: 400 });
  if (!subject || ["ped", "kasb"].includes(subject.key)) throw Object.assign(new Error("Dars berayotgan faningizni tanlang"), { status: 400 });
  const login = cleanLogin(b.login);
  checkNewPassword(b.password);
  const same = await q(`SELECT id FROM teachers WHERE lower(full_name) = lower($1) AND lower(coalesce(maktab,'')) = lower($2) AND step = 'done'`, [full_name, maktab]);
  if (same.length) throw Object.assign(new Error("Bu öqituvçi allaqaçon röyxatdan ötgan. «Kiriş» bölimidan kiring yoki «Parolni unutdingizmi?» orqali parolni tiklang"), { status: 400 });
  let t;
  try {
    [t] = await q(`INSERT INTO teachers (full_name, tuman, maktab, subject, login, pass_hash, step) VALUES ($1,$2,$3,$4,$5,$6,'done') RETURNING *`,
      [full_name, tuman, maktab, subject.key, login, S.hashPassword(b.password)]);
  } catch (e) { if (e.code === "23505") throw Object.assign(new Error("Bu login band. Boşqasini tanlang"), { status: 400 }); throw e; }
  try { await S.matchRoster(t); await S.assignTeacher(t); } catch (e) { console.error("Biriktiriş xatosi:", e.message); }
  return { token: loginToken(t) };
}

async function signin(b) {
  const login = String(b.login || "").trim().toLowerCase();
  const [t] = await q(`SELECT * FROM teachers WHERE login = $1 AND step = 'done'`, [login]);
  if (!t || !t.pass_hash) { S.checkPassword("x", "00:00"); throw Object.assign(new Error("Login yoki parol notöğri"), { status: 400 }); }
  if (t.locked_until && new Date(t.locked_until) > new Date()) throw Object.assign(new Error("Köp marta notöğri parol kiritildi. 10 daqiqadan keyin urinib köring"), { status: 429 });
  if (!S.checkPassword(b.password, t.pass_hash)) {
    await q(`UPDATE teachers SET failed = CASE WHEN failed + 1 >= 5 THEN 0 ELSE failed + 1 END,
             locked_until = CASE WHEN failed + 1 >= 5 THEN now() + interval '10 minutes' ELSE NULL END WHERE id = $1`, [t.id]);
    throw Object.assign(new Error("Login yoki parol notöğri"), { status: 400 });
  }
  await q(`UPDATE teachers SET failed = 0, locked_until = NULL WHERE id = $1`, [t.id]);
  return { token: loginToken(t) };
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!hasDb()) return res.status(503).json({ error: "Maʼlumotlar bazasi ulanmagan" });
  try {
    const b0 = req.body || {};
    if (req.query.action === "register" && req.method === "POST") return res.json(await register(b0));
    if (req.query.action === "signin" && req.method === "POST") return res.json(await signin(b0));
    if (req.query.action === "reset_start" && req.method === "POST") return res.json(await P.start(b0));
    if (req.query.action === "reset_finish" && req.method === "POST") return res.json(await P.finish(b0));
    const me = await teacherFromToken(req.headers["x-login"]);
    if (!me) return res.status(401).json({ error: "Kiriş havolasi eskirgan. Botdan «Saytga kiriş» tugmasini qayta bosing." });
    const action = req.query.action;
    if (action === "vazifalar") return res.json({ items: await V.listFor(me) });
    if (action === "vazifa") return res.json(await V.openFor(me, req.query.id));
    if (action === "vazifa_submit" && req.method === "POST") return res.json(await V.submit(me, req.body || {}));

    if (req.method === "GET") {
      if (!me.metodist_id) { try { const mid = await S.assignTeacher(me); if (mid) me.metodist_id = mid; } catch (e) { console.error("Biriktiriş xatosi:", e.message); } }
      const results = await q(`SELECT * FROM results WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 500`, [me.id]);
      const questions = await q(`SELECT id, subject, topic, question, answer, answered_at, created_at FROM qa WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 50`, [me.id]);
      const [m] = me.metodist_id ? await q(`SELECT full_name, direction, phone FROM staff WHERE id = $1`, [me.metodist_id]) : [];
      return res.json({
        teacher: { name: me.full_name, tuman: me.tuman, maktab: me.maktab, subject: me.subject, login: me.login, telegram: !!me.tg_id, metodist: m ? m.full_name : null, metodistInfo: m ? { full_name: m.full_name, direction: m.direction || "", phone: m.phone || "" } : null },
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

    if (action === "set_password") {
      // Botda röyxatdan ötgan öqituvçi saytga login-parol qöyadi
      const login = cleanLogin(b.login);
      checkNewPassword(b.password);
      try { await q(`UPDATE teachers SET login = $2, pass_hash = $3 WHERE id = $1`, [me.id, login, S.hashPassword(b.password)]); }
      catch (e) { if (e.code === "23505") return res.status(400).json({ error: "Bu login band. Boşqasini tanlang" }); throw e; }
      return res.json({ ok: true, login });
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
    if (err.status) return res.status(err.status).json({ error: err.message });
    if (!err.code) return res.status(400).json({ error: err.message || "Xatolik" });
    console.error("Kabinet xatosi:", err);
    res.status(500).json({ error: "Server xatosi" });
  }
};
