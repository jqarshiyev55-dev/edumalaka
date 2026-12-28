// /api/cron — har kuni bir marta Vercel jadvali (vercel.json → schedules) çaqiradi.
// 1) Muddati ertaga tugaydigan topşiriqlar: bajarmaganlarga eslatma
// 2) Muddati ötgan topşiriqlar: administratorga hisobot
// Har bir topşiriq uçun faqat bir marta işlaydi, şuning uçun qayta çaqirilsa zarar yöq.
const { q, hasDb } = require("../db");
const T = require("../tasks");
const { getSubject } = require("../questions");
const { sendMany } = require("../notify");

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).send("Ruxsat yöq");
  if (!hasDb()) return res.status(200).send("Maʼlumotlar bazasi ulanmagan");
  const today = T.today();
  const tomorrow = T.addDays(today, 1);
  const log = [];

  const soon = await q(`SELECT id FROM assignments WHERE deadline = $1 AND reminded = false AND kind = 'test'`, [tomorrow]);
  for (const { id } of soon) {
    const st = await T.statusRows(id);
    const a = st.assignment;
    const ids = st.rows.filter((r) => r.state === "none" || r.state === "started").map((r) => r.tg_id);
    const sent = await sendMany(ids, `⏰ Eslatma: "${a.title}" topşiriğini bajariş muddati ertaga (${T.fmtDate(a.deadline)}) tugaydi.`,
      { inline_keyboard: [[{ text: "▶️ Bajariş", callback_data: `tb:${a.id}` }]] });
    await q(`UPDATE assignments SET reminded = true WHERE id = $1`, [id]);
    log.push(`eslatma #${id}: ${sent}`);
  }

  const over = await q(`SELECT id FROM assignments WHERE deadline < $1 AND reported = false AND kind = 'test'`, [today]);
  const admins = (await q(`SELECT tg_id FROM admins`)).map((r) => r.tg_id);
  for (const { id } of over) {
    const st = await T.statusRows(id);
    const a = st.assignment;
    const s = T.summary(st.rows);
    const missing = st.rows.filter((r) => r.state === "none" || r.state === "started");
    const list = missing.slice(0, 40).map((r, i) => `${i + 1}. ${r.full_name} (${r.tuman}, ${r.maktab})`).join("\n");
    const text = `📊 Hisobot: "${a.title}"\nFan: ${(getSubject(a.subject) || {}).name || a.subject}, muddat: ${T.fmtDate(a.deadline)}\n\n`
      + `Jami öqituvçi: ${s.total}\n✅ Ötdi: ${s.passed}\n❌ Ötmadi: ${s.failed}\n⏳ Tugatmagan: ${s.started}\n🔕 Bajarmagan: ${s.none}`
      + (missing.length ? `\n\nBajarmaganlar:\n${list}${missing.length > 40 ? `\n... yana ${missing.length - 40} ta (töliq röyxat saytdagi boşqaruv sahifasida)` : ""}` : "");
    await sendMany(admins, text);
    await q(`UPDATE assignments SET reported = true WHERE id = $1`, [id]);
    log.push(`hisobot #${id}`);
  }
  // 3) Duşanba: haftalik sinov imtihoni haqida eslatma (haftada bir marta)
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tashkent", weekday: "short" }).format(new Date());
  if (weekday === "Mon" || req.query.weekly === "force") {
    const mark = await q(`INSERT INTO meta (key, value) VALUES ($1, 'sent') ON CONFLICT (key) DO NOTHING RETURNING key`, ["weekly:" + today]);
    if (mark.length) {
      const ids = (await q(`SELECT tg_id FROM teachers WHERE step = 'done'`)).map((r) => r.tg_id);
      const sent = await sendMany(ids, "📅 Yangi hafta boşlandi! Haftalik sinov imtihonini topşiring: natijangiz grafikka tuşadi va ötgan hafta bilan soliştiriladi.\n\nSaytga kiriş: botdagi «🌐 Saytga kiriş» tugmasi → Attestatsiya.");
      log.push(`haftalik eslatma: ${sent}`);
    }
  }
  res.status(200).send(log.join("\n") || "Bugun hec nima yuborilmadi");
};
