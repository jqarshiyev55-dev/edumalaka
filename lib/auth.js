// Saytga Telegram orqali kiriş: bot har bir öqituvçiga şaxsiy imzolangan havola beradi.
// Parol ham, anketa ham kerak emas. Havola faqat şu öqituvçining Telegram hisobiga bağlangan.
const crypto = require("crypto");
const { q } = require("./db");

function secret() {
  return crypto.createHash("sha256").update("edumalaka-login:" + (process.env.TELEGRAM_BOT_TOKEN || "") + (process.env.ADMIN_PASSWORD || "")).digest();
}
// Imzoga token_ver kiradi: parol tiklansa, eski kirişlar bekor böladi
function sign(id, ver) {
  return crypto.createHmac("sha256", secret()).update(`${id}:v${ver || 1}`).digest("hex").slice(0, 32);
}
function loginToken(teacher) {
  return `${teacher.id}.${sign(teacher.id, teacher.token_ver)}`;
}
async function teacherFromToken(token) {
  const [idStr, sig] = String(token || "").split(".");
  const id = Number(idStr);
  if (!id || !sig) return null;
  const rows = await q(`SELECT * FROM teachers WHERE id = $1 AND step = 'done'`, [id]);
  const t = rows[0];
  if (!t) return null;
  const good = sign(t.id, t.token_ver);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  return t;
}
function loginUrl(host, teacher) {
  return `https://${host}/#/kirish/${loginToken(teacher)}`;
}

module.exports = { loginToken, teacherFromToken, loginUrl };
