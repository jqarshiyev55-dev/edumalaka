// Xodimlar: rahbariyat va metodistlar. Login va parolni administrator beradi.
// Parol scrypt bilan saqlanadi; kiriş kaliti imzolangan va 30 kun amal qiladi.
const crypto = require("crypto");
const { q } = require("./db");

const ROLES = { rahbar: "Rahbariyat", metodist: "Metodist", baza: "Test masʼuli" };
// Savollarni faqat test masʼuli va administrator tahrirlaydi.
// Metodistga qaytarish uçun Vercel sozlamalarida METODIST_EDITS_BANK=1 qöying.
const METODIST_EDITS_BANK = process.env.METODIST_EDITS_BANK === "1";
// Test topşiriqlarini test masʼuli va administrator beradi. Metodist faqat vazifa (fayl, matn) beradi.
// Metodistga test berişni qaytarish uçun Vercel sozlamalarida METODIST_GIVES_TESTS=1 qöying.
const METODIST_GIVES_TESTS = process.env.METODIST_GIVES_TESTS === "1";
const DAY = 86400000;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(String(pw), salt, 32).toString("hex")}`;
}
function checkPassword(pw, stored) {
  const [salt, hex] = String(stored || "").split(":");
  if (!salt || !hex) return false;
  const a = crypto.scryptSync(String(pw), salt, 32), b = Buffer.from(hex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function newPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  return Array.from(crypto.randomBytes(10), (b) => abc[b % abc.length]).join("");
}
function secret() {
  return crypto.createHash("sha256").update("edumalaka-staff:" + (process.env.ADMIN_PASSWORD || "") + (process.env.TELEGRAM_BOT_TOKEN || "")).digest();
}
function sign(id, ver, exp) {
  return crypto.createHmac("sha256", secret()).update(`${id}.${ver}.${exp}`).digest("hex").slice(0, 32);
}
function staffToken(s) {
  const exp = Date.now() + 30 * DAY;
  return `${s.id}.${s.token_ver}.${exp}.${sign(s.id, s.token_ver, exp)}`;
}
function sameAdmin(given) {
  const real = process.env.ADMIN_PASSWORD || "";
  if (!real || !given) return false;
  const a = crypto.createHash("sha256").update(real).digest(), b = crypto.createHash("sha256").update(String(given)).digest();
  return crypto.timingSafeEqual(a, b);
}

// Sörovni kim yuborganini aniqlaydi: { role: "admin" | "rahbar" | "metodist", staff }
async function who(req) {
  if (sameAdmin(req.headers["x-admin-password"])) return { role: "admin", staff: null };
  const [id, ver, exp, sig] = String(req.headers["x-staff"] || "").split(".");
  if (!id || !sig || Number(exp) < Date.now()) return null;
  const good = sign(id, ver, exp);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  const [s] = await q(`SELECT * FROM staff WHERE id = $1`, [Number(id)]);
  if (!s || !s.active || String(s.token_ver) !== String(ver)) return null;
  return { role: s.role, staff: s };
}

async function login(loginName, pw) {
  const [s] = await q(`SELECT * FROM staff WHERE login = $1`, [String(loginName || "").trim().toLowerCase()]);
  if (!s || !s.active) { checkPassword(pw, "00:00"); throw new Error("Login yoki parol notöğri"); }
  if (s.locked_until && new Date(s.locked_until) > new Date()) throw new Error("Köp marta notöğri parol kiritildi. 10 daqiqadan keyin urinib köring");
  if (!checkPassword(pw, s.pass_hash)) {
    await q(`UPDATE staff SET failed = CASE WHEN failed + 1 >= 5 THEN 0 ELSE failed + 1 END,
             locked_until = CASE WHEN failed + 1 >= 5 THEN now() + interval '10 minutes' ELSE NULL END WHERE id = $1`, [s.id]);
    throw new Error("Login yoki parol notöğri");
  }
  await q(`UPDATE staff SET failed = 0, locked_until = NULL, last_login = now() WHERE id = $1`, [s.id]);
  return { token: staffToken(s), staff: publicStaff(s) };
}
function publicStaff(s) {
  return { id: s.id, login: s.login, full_name: s.full_name, role: s.role, roleName: ROLES[s.role], subjects: s.subjects || [], active: s.active, last_login: s.last_login, created_at: s.created_at, must_change: !!s.must_change, phone: s.phone || "", direction: s.direction || "" };
}

// Fan böyiça biriktiriş: öqituvçini şu fanning eng kam öqituvçili faol metodistiga beradi
async function assignTeacher(t) {
  if (!t || !t.subject || t.metodist_id) return null;
  const [m] = await q(
    `SELECT s.id FROM staff s LEFT JOIN teachers t ON t.metodist_id = s.id
      WHERE s.role = 'metodist' AND s.active AND $1 = ANY(s.subjects)
      GROUP BY s.id ORDER BY count(t.id), s.id LIMIT 1`, [t.subject]);
  if (!m) return null;
  await q(`UPDATE teachers SET metodist_id = $2 WHERE id = $1 AND metodist_id IS NULL`, [t.id, m.id]);
  return m.id;
}
async function assignAll() {
  const list = await q(`SELECT * FROM teachers WHERE step = 'done' AND metodist_id IS NULL ORDER BY id`);
  let n = 0;
  for (const t of list) if (await assignTeacher(t)) n++;
  return { assigned: n, left: list.length - n };
}

// Röyxat (Excel'dan yuklangan 500 öqituvçi) bilan moslaş: F.I.Ş (va fan) böyiça
const norm = (s) => String(s || "").toLowerCase().replace(/[ʻʼ'`‘’]/g, "").replace(/[^a-zа-яёçşöğüqʻ0-9 ]/gi, " ").replace(/\s+/g, " ").trim();
async function matchRoster(t) {
  if (!t || !t.full_name) return null;
  const rows = await q(`SELECT id, full_name, subject FROM roster WHERE teacher_id IS NULL`);
  const name = norm(t.full_name);
  const first2 = name.split(" ").slice(0, 2).join(" ");
  const hit = rows.find((r) => norm(r.full_name) === name && (!r.subject || r.subject === t.subject))
    || rows.find((r) => norm(r.full_name).split(" ").slice(0, 2).join(" ") === first2 && (!r.subject || r.subject === t.subject));
  if (!hit) return null;
  await q(`UPDATE roster SET teacher_id = $2 WHERE id = $1 AND teacher_id IS NULL`, [hit.id, t.id]);
  return hit.id;
}
async function matchAll() {
  const list = await q(`SELECT t.* FROM teachers t WHERE t.step = 'done' AND NOT EXISTS (SELECT 1 FROM roster r WHERE r.teacher_id = t.id)`);
  let n = 0;
  for (const t of list) if (await matchRoster(t)) n++;
  return n;
}

// Xodim öz parolini almaştiradi (birinçi kirişda majburiy). Yangi kalit qaytariladi, eski kirişlar bekor böladi.
async function setPassword(s, oldPw, newPw) {
  const np = String(newPw || "");
  if (!checkPassword(String(oldPw || ""), s.pass_hash)) throw new Error("Hozirgi parol notöğri");
  if (np.length < 8) throw new Error("Yangi parol kamida 8 belgidan iborat bölsin");
  if (np === String(oldPw)) throw new Error("Yangi parol eskisidan farq qilsin");
  const [r] = await q(`UPDATE staff SET pass_hash = $2, must_change = false, token_ver = token_ver + 1 WHERE id = $1 RETURNING *`, [s.id, hashPassword(np)]);
  return { token: staffToken(r), staff: publicStaff(r) };
}

module.exports = { METODIST_EDITS_BANK, METODIST_GIVES_TESTS, setPassword, ROLES, hashPassword, checkPassword, newPassword, staffToken, who, login, publicStaff, assignTeacher, assignAll, matchRoster, matchAll, norm };
