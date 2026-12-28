// Öqituvçi parolini tiklaş.
// Öqituvçi özi 30 kun içida 3 martagaça tiklaydi: bir martalik kod uning Telegram botiga yuboriladi.
// Undan keyin 30 kunlik muddat tugaguncha kutadi yoki administrator admin panelda yangi parol beradi.
// Telegram ulanmagan öqituvçiga ham administrator yordam beradi.
const crypto = require("crypto");
const { q } = require("./db");
const S = require("./staff");
const { tg } = require("./telegram");
const { loginToken } = require("./auth");

const MAX_SELF = 3;
const WINDOW_DAYS = 30;
const err = (msg, status = 400) => Object.assign(new Error(msg), { status });

function codeHash(id, code) {
  return crypto.createHash("sha256").update(`reset:${id}:${code}:${process.env.TELEGRAM_BOT_TOKEN || ""}${process.env.ADMIN_PASSWORD || ""}`).digest("hex");
}
async function findTeacher(login) {
  const l = String(login || "").trim().toLowerCase();
  if (!l) throw err("Loginingizni yozing");
  const [t] = await q(`SELECT * FROM teachers WHERE login = $1 AND step = 'done'`, [l]);
  if (!t) throw err("Bunday login topilmadi. Loginni töğri yozganingizni tekşiring");
  return t;
}
// 30 kunlik oynada nečta tiklaş qolgan
function usage(t) {
  const start = t.reset_window ? new Date(t.reset_window).getTime() : 0;
  const active = start && Date.now() - start < WINDOW_DAYS * 86400000;
  const used = active ? t.reset_count : 0;
  return { used, left: Math.max(0, MAX_SELF - used), until: active ? new Date(start + WINDOW_DAYS * 86400000).toISOString().slice(0, 10) : null };
}

// 1-qadam: kod söraş
async function start(b) {
  const t = await findTeacher(b.login);
  const u = usage(t);
  if (!t.tg_id) return { method: "admin", reason: "no_telegram" };
  if (u.left <= 0) return { method: "admin", reason: "limit", until: u.until, telegram: true };
  if (t.reset_exp && new Date(t.reset_exp).getTime() - Date.now() > 9 * 60000) throw err("Kod hozirgina yuborildi. Telegram botni tekşiring yoki 1 daqiqadan keyin qayta sörang", 429);
  const code = String(crypto.randomInt(100000, 1000000));
  await q(`UPDATE teachers SET reset_code = $2, reset_exp = now() + interval '10 minutes', reset_tries = 0 WHERE id = $1`, [t.id, codeHash(t.id, code)]);
  const r = await tg("sendMessage", { chat_id: t.tg_id, text: `🔐 Edumalaka: parolni tiklaş kodi: ${code}\n\nKod 10 daqiqa amal qiladi. Uni heç kimga aytmang. Agar parolni siz tiklamayotgan bölsangiz, bu xabarga eʼtibor bermang.` });
  if (!r || !r.ok) {
    await q(`UPDATE teachers SET reset_code = NULL, reset_exp = NULL WHERE id = $1`, [t.id]);
    return { method: "admin", reason: "telegram_failed", telegram: true };
  }
  return { method: "telegram", left: u.left };
}

// 2-qadam: kod va yangi parol
async function finish(b) {
  const t = await findTeacher(b.login);
  if (!t.reset_code || !t.reset_exp) throw err("Avval «Kod oliş» tugmasini bosing");
  if (new Date(t.reset_exp) < new Date()) throw err("Kodning muddati tugagan. Yangi kod sörang");
  if (t.reset_tries >= 5) throw err("Köp marta notöğri kod kiritildi. Yangi kod sörang");
  if (String(b.password || "").length < 6) throw err("Yangi parol kamida 6 ta belgidan iborat bölsin");
  const given = codeHash(t.id, String(b.code || "").replace(/\D/g, ""));
  if (!crypto.timingSafeEqual(Buffer.from(given), Buffer.from(t.reset_code))) {
    await q(`UPDATE teachers SET reset_tries = reset_tries + 1 WHERE id = $1`, [t.id]);
    throw err("Kod notöğri");
  }
  const fresh = usage(t).used === 0; // yangi 30 kunlik oyna boşlanadi
  const [u] = await q(`UPDATE teachers SET pass_hash = $2, reset_code = NULL, reset_exp = NULL, reset_tries = 0,
                         reset_count = CASE WHEN $3 THEN 1 ELSE reset_count + 1 END, reset_window = CASE WHEN $3 THEN now() ELSE reset_window END,
                         failed = 0, locked_until = NULL, token_ver = token_ver + 1 WHERE id = $1 RETURNING *`, [t.id, S.hashPassword(b.password), fresh]);
  return { token: loginToken(u), left: usage(u).left };
}

// Oxirgi çora: administrator admin panelda öqituvçiga yangi parol beradi
async function adminReset(w, id) {
  if (w.role !== "admin") throw err("Öqituvçi parolini administrator yangilaydi", 403);
  const [t] = await q(`SELECT * FROM teachers WHERE id = $1`, [id]);
  if (!t) throw err("Öqituvçi topilmadi", 404);
  if (!t.login) throw err("Bu öqituvçi saytda login yaratmagan. U Telegram botdagi «Saytga kiriş» tugmasi bilan kiradi");
  const password = S.newPassword().slice(0, 8);
  await q(`UPDATE teachers SET pass_hash = $2, token_ver = token_ver + 1, reset_count = 0, reset_window = NULL, reset_code = NULL, reset_exp = NULL,
             failed = 0, locked_until = NULL WHERE id = $1`, [t.id, S.hashPassword(password)]);
  if (t.tg_id) await tg("sendMessage", { chat_id: t.tg_id, text: "🔐 Administrator saytdagi parolingizni yangiladi. Yangi parolni administratordan oling, keyin kabinetda özingiz yangi parol qöyişingiz mumkin." });
  return { full_name: t.full_name, login: t.login, password };
}

module.exports = { start, finish, adminReset, MAX_SELF, WINDOW_DAYS };
