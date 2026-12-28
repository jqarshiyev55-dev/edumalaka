// Rahbariyat (va administrator) metodistlarga xabar yoki topşiriq yozadi.
// Har bir metodist uçun öqilgan va bajarilgan vaqti alohida saqlanadi.
const { q } = require("./db");
const { sendMany } = require("./notify");

function forbid(m) { const e = new Error(m || "Bu amal uçun ruxsat yöq"); e.status = 403; return e; }

async function create(w, b) {
  if (w.role !== "rahbar" && w.role !== "admin") throw forbid("Xabarni rahbariyat yoki administrator yozadi");
  const kind = b.kind === "topshiriq" ? "topshiriq" : "xabar";
  const title = String(b.title || "").trim().slice(0, 150);
  const body = String(b.body || "").trim().slice(0, 5000);
  const deadline = kind === "topshiriq" && /^\d{4}-\d{2}-\d{2}$/.test(String(b.deadline || "")) ? b.deadline : null;
  if (!title) throw new Error("Mavzusini yozing");
  const all = b.to === "all" || !b.to;
  const targets = all
    ? await q(`SELECT id, tg_id FROM staff WHERE role = 'metodist' AND active`)
    : await q(`SELECT id, tg_id FROM staff WHERE role = 'metodist' AND active AND id = ANY($1::int[])`, [[].concat(b.to).map(Number).filter(Boolean)]);
  if (!targets.length) throw new Error("Qabul qiluvçi metodist tanlang");
  const fromName = w.staff ? w.staff.full_name : "Administrator";
  const [m] = await q(`INSERT INTO staff_msgs (from_id, from_name, kind, title, body, deadline, to_all) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [w.staff ? w.staff.id : null, fromName, kind, title, body, deadline, all]);
  for (const t of targets) await q(`INSERT INTO staff_msg_to (msg_id, staff_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [m.id, t.id]);
  await sendMany(targets.map((t) => t.tg_id), `${kind === "topshiriq" ? "📌 Rahbariyatdan topşiriq" : "✉️ Rahbariyatdan xabar"}: ${title}\nKimdan: ${fromName}\n\nXodimlar kabinetida oçing.`);
  return { id: m.id, sent: targets.length };
}

// Yuborilgan xabarlar (rahbariyat va administrator körinişi): kim öqidi, kim bajardi
async function sent(w) {
  if (w.role === "metodist") throw forbid();
  const msgs = await q(`SELECT * FROM staff_msgs ORDER BY created_at DESC LIMIT 100`);
  const rec = msgs.length ? await q(`SELECT r.*, s.full_name FROM staff_msg_to r JOIN staff s ON s.id = r.staff_id WHERE r.msg_id = ANY($1::int[]) ORDER BY s.full_name`, [msgs.map((m) => m.id)]) : [];
  return msgs.map((m) => ({ ...m, to: rec.filter((r) => r.msg_id === m.id).map((r) => ({ id: r.staff_id, name: r.full_name, read_at: r.read_at, done_at: r.done_at, reply: r.reply })) }));
}

// Metodistning kiruvçi xabarlari
async function inbox(w) {
  if (w.role !== "metodist") return [];
  return q(`SELECT m.*, r.read_at, r.done_at, r.reply FROM staff_msg_to r JOIN staff_msgs m ON m.id = r.msg_id
             WHERE r.staff_id = $1 ORDER BY (r.read_at IS NULL) DESC, m.created_at DESC LIMIT 100`, [w.staff.id]);
}
async function unread(w) {
  if (w.role !== "metodist") return 0;
  const [r] = await q(`SELECT count(*)::int AS n FROM staff_msg_to WHERE staff_id = $1 AND (read_at IS NULL OR (done_at IS NULL AND msg_id IN (SELECT id FROM staff_msgs WHERE kind = 'topshiriq')))`, [w.staff.id]);
  return r.n;
}
async function mark(w, b) {
  if (w.role !== "metodist") throw forbid();
  const id = Number(b.id);
  const reply = b.done ? String(b.reply || "").trim().slice(0, 3000) : null;
  const rows = await q(`UPDATE staff_msg_to SET read_at = COALESCE(read_at, now())${b.done ? ", done_at = now(), reply = $3" : ""}
                         WHERE msg_id = $1 AND staff_id = $2 RETURNING *`, b.done ? [id, w.staff.id, reply] : [id, w.staff.id]);
  if (!rows.length) { const e = new Error("Xabar topilmadi"); e.status = 404; throw e; }
  return { ok: true };
}

module.exports = { create, sent, inbox, unread, mark };
