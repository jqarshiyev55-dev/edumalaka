// Fayllar (Word, Excel, PDF, rasm) maʼlumotlar bazasida saqlanadi. Bitta fayl 3 MB gaça.
// Havola imzolangan: uni faqat tegişli odamlarga körsatiladigan sahifalar beradi.
const crypto = require("crypto");
const { q } = require("./db");

const MAX = 3 * 1024 * 1024;
const TYPES = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
};

function secret() {
  return crypto.createHash("sha256").update("edumalaka-file:" + (process.env.TELEGRAM_BOT_TOKEN || "") + (process.env.ADMIN_PASSWORD || "")).digest();
}
function sig(id) { return crypto.createHmac("sha256", secret()).update(String(id)).digest("hex").slice(0, 24); }
function fileUrl(id) { return `/api/files?id=${id}&s=${sig(id)}`; }
function checkSig(id, s) {
  const good = sig(id);
  return typeof s === "string" && s.length === good.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(good));
}

async function saveFile({ name, data }, ownerKind, ownerId) {
  const clean = String(name || "fayl").replace(/[\\/\r\n"]/g, "_").slice(0, 120);
  const ext = (clean.split(".").pop() || "").toLowerCase();
  const mime = TYPES[ext];
  if (!mime) throw new Error("Bu turdagi fayl qabul qilinmaydi. Word, Excel, PowerPoint, PDF yoki rasm yuklang");
  const buf = Buffer.from(String(data || "").replace(/^data:[^,]*,/, ""), "base64");
  if (!buf.length) throw new Error("Fayl böş");
  if (buf.length > MAX) throw new Error("Fayl 3 MB dan katta. Kiçikroq fayl yuklang");
  const [r] = await q(`INSERT INTO files (name, mime, size, data, owner_kind, owner_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [clean, mime, buf.length, buf, ownerKind, ownerId || null]);
  return { id: r.id, name: clean, size: buf.length, mime, url: fileUrl(r.id) };
}

// Röyxatdagi fayl raqamlarini tekşirib, faqat şu egasiga tegişlilarini qaytaradi
async function ownFiles(ids, ownerKind, ownerId) {
  const list = [].concat(ids || []).map(Number).filter(Boolean).slice(0, 5);
  if (!list.length) return [];
  const rows = await q(`SELECT id, name, size, mime FROM files WHERE id = ANY($1::int[]) AND owner_kind = $2 AND owner_id IS NOT DISTINCT FROM $3`,
    [list, ownerKind, ownerId || null]);
  return rows.map((r) => ({ id: r.id, name: r.name, size: r.size, mime: r.mime }));
}
const withUrls = (files) => (files || []).map((f) => ({ ...f, url: fileUrl(f.id) }));

module.exports = { MAX, saveFile, ownFiles, withUrls, fileUrl, checkSig };
