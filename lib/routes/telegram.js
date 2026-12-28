// POST /api/telegram — Telegram bot (webhook)
// 1) Röyxatdan ötiş: F.I.Ş, tuman, maktab, fan (maʼlumotlar bazasi ulangan bölsa)
// 2) Topşiriqlar: nazorat testini botda yoki saytda bajariş
// 3) Maşq: fan böyiça tasodifiy 20 savol, har javobga AI izohi
const crypto = require("crypto");
const { tg, webhookSecret } = require("../telegram");
const { refreshBank, getSubjects, getSubject, getQuestions, newSeed, testOrder, optionOrder, LETTERS } = require("../questions");
const { explain } = require("../ai");
const { q, hasDb } = require("../db");
const T = require("../tasks");
const { loginUrl, teacherFromToken } = require("../auth");
const S = require("../staff");
const { sendMany } = require("../notify");

const BOT_COUNT = 20; // maşqda bitta testdagi savollar soni

/* ---------------- Klaviaturalar ---------------- */
// Sayt belgilarini botga moslaş: **qalin** → oddiy, «[rasm] …» qatorlari olib taşlanadi
function botText(t) {
  return String(t || "").split("\n").filter((l) => !/^\s*\[rasm\]/i.test(l)).join("\n").replace(/\*\*([^*]+)\*\*/g, "$1");
}

function subjectsKeyboard(prefix = "s", withPed = true) {
  const subjects = getSubjects().filter((s) => withPed || !["ped", "kasb"].includes(s.key));
  const rows = [];
  for (let i = 0; i < subjects.length; i += 2) {
    rows.push(subjects.slice(i, i + 2).map((s) => ({ text: `${s.icon} ${s.name}`, callback_data: `${prefix}:${s.key}` })));
  }
  return { inline_keyboard: rows };
}
let HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL || "edumalaka.vercel.app"; // har bir sörovda yangilanadi
// Röyxatdan ötgan öqituvçi fan tanlamaydi: öz fani va umumiy bloklar (pedagogika, kasb standarti)
function ownTestRows(teacher) {
  const own = teacher && getSubject(teacher.subject);
  if (!own) return null;
  const common = ["ped", "kasb"].map(getSubject).filter(Boolean);
  return [
    [{ text: `${own.icon} ${own.name} testi`, callback_data: `s:${own.key}` }],
    common.map((c) => ({ text: `${c.icon} ${c.key === "ped" ? "Pedagogika" : c.name}`, callback_data: `s:${c.key}` })),
  ];
}
function practiceKeyboard(teacher) {
  const rows = ownTestRows(teacher);
  return rows ? { inline_keyboard: [...rows, [{ text: "⬅️ Menyu", callback_data: "m:menu" }]] } : subjectsKeyboard();
}
function MAIN_MENU_FOR(teacher) {
  const own = ownTestRows(teacher);
  const rows = [
    ...(own ? own : [[{ text: "📚 Maşq qiliş", callback_data: "m:practice" }]]),
    [{ text: "📋 Topşiriqlarim", callback_data: "m:tasks" }, { text: "👤 Maʼlumotlarim", callback_data: "m:me" }],
    [{ text: "❓ Metodistga savol", callback_data: "m:ask" }],
  ];
  if (teacher && teacher.id && teacher.tg_id) rows.push([{ text: "🌐 Saytga kiriş (natijalar, mavzular)", url: loginUrl(HOST, teacher) }]);
  return { inline_keyboard: rows };
}
async function send(chatId, text, reply_markup) {
  return tg("sendMessage", { chat_id: chatId, text, reply_markup, disable_web_page_preview: true });
}

/* ---------------- Maşq (avvalgidek) ---------------- */
function questionText(subject, pos, total, question, order) {
  const opts = order.map((orig, k) => `${LETTERS[k]}) ${question.options[orig]}`).join("\n");
  return `${subject.icon} ${subject.name} — ${pos + 1}/${total}-savol\n\n${botText(question.q)}${question.image ? "\n\n🖼 Bu savolda rasm bor. Rasmni saytda köriş mumkin." : ""}\n\n${opts}`;
}

async function sendPracticeQuestion(chatId, subject, seed, pos, score) {
  const ids = testOrder(subject.key, seed, BOT_COUNT);
  if (!ids.length) return send(chatId, `${subject.icon} ${subject.name} böyiça savollar hali qöşilmagan. Ular tez orada paydo böladi.`);
  const id = ids[pos];
  const question = getQuestions(subject.key)[id];
  const order = optionOrder(question, seed, id);
  await send(chatId, questionText(subject, pos, ids.length, question, order), {
    inline_keyboard: [order.map((orig, k) => ({ text: LETTERS[k], callback_data: `a:${subject.key}:${seed}:${pos}:${orig}:${score}` }))],
  });
}

async function handlePracticeAnswer(cb, parts) {
  const chatId = cb.message.chat.id;
  const [, key, seedStr, posStr, choiceStr, scoreStr] = parts;
  const subject = getSubject(key);
  if (!subject) return;
  const seed = Number(seedStr), pos = Number(posStr), choice = Number(choiceStr);
  const ids = testOrder(key, seed, BOT_COUNT);
  const question = getQuestions(key)[ids[pos]];
  if (!question) return;
  const order = optionOrder(question, seed, ids[pos]);
  const correct = choice === question.answer;
  const score = Number(scoreStr) + (correct ? 1 : 0);
  const verdict = correct
    ? `✅ Töğri! Siz ${LETTERS[order.indexOf(choice)]} ni tanladingiz.`
    : `❌ Notöğri. Siz ${LETTERS[order.indexOf(choice)]} ni tanladingiz, töğri javob: ${LETTERS[order.indexOf(question.answer)]}) ${question.options[question.answer]}`;
  await tg("editMessageText", { chat_id: chatId, message_id: cb.message.message_id, text: `${questionText(subject, pos, ids.length, question, order)}\n\n${verdict}` });
  await tg("sendChatAction", { chat_id: chatId, action: "typing" });
  await send(chatId, `🤖 AI izohi:\n${await explain(subject.name, question, choice)}`);
  if (pos + 1 < ids.length) return sendPracticeQuestion(chatId, subject, seed, pos + 1, score);
  const pct = Math.round((score / ids.length) * 100);
  const teacher = hasDb() ? await getTeacher(cb.from.id).catch(() => null) : null;
  const done = teacher && teacher.step === "done";
  await send(chatId, `🏁 ${subject.name} maşqi tugadi!\nNatija: ${score}/${ids.length} (${pct}%), ${score * 2} ball\n\n${done ? "Yana bir test:" : "Yana bir fanni tanlang:"}`, done ? practiceKeyboard(teacher) : subjectsKeyboard());
}

async function startOwnPractice(chatId, teacher) {
  const own = getSubject(teacher.subject);
  if (!own) return send(chatId, "Maşq uçun fanni tanlang:", subjectsKeyboard());
  if (!getQuestions(own.key).length) return send(chatId, `${own.icon} ${own.name} böyiça savollar hali qöşilmagan. Ular tez orada paydo böladi.\n\nHozirça pedagogika va kasb standarti testlarini işlang:`, practiceKeyboard(teacher));
  await send(chatId, `${own.icon} ${own.name} böyiça maşq: ${BOT_COUNT} ta savol. Har javobdan keyin AI izoh beradi.`);
  return sendPracticeQuestion(chatId, own, newSeed(), 0, 0);
}

/* ---------------- Röyxatdan ötiş ---------------- */
async function getTeacher(tgId) {
  const rows = await q(`SELECT * FROM teachers WHERE tg_id = $1`, [tgId]);
  return rows[0] || null;
}

async function startRegistration(chatId, from) {
  await q(
    `INSERT INTO teachers (tg_id, tg_username, step) VALUES ($1, $2, 'name')
     ON CONFLICT (tg_id) DO UPDATE SET step = 'name', tg_username = EXCLUDED.tg_username`,
    [from.id, from.username || null]
  );
  await send(chatId, "Assalomu alaykum! 👋\nEdumalaka — öqituvçilar uçun test platformasi.\n\nAvval qisqa röyxatdan ötamiz (4 ta savol).\n\n1/4. Familiya, ism va şarifingizni yozing:\nMasalan: Karimova Dilnoza Rustamovna");
}

async function handleRegistrationText(chatId, teacher, text) {
  const value = text.trim().replace(/\s+/g, " ").slice(0, 120);
  if (teacher.step === "name") {
    if (value.length < 5 || value.split(" ").length < 2) return send(chatId, "Iltimos, familiya va ismingizni töliq yozing. Masalan: Karimova Dilnoza");
    await q(`UPDATE teachers SET full_name = $1, step = 'tuman' WHERE id = $2`, [value, teacher.id]);
    return send(chatId, "2/4. Qaysi tuman (yoki şahar)da işlaysiz?\nMasalan: Çilonzor tumani yoki Navoiy şahri");
  }
  if (teacher.step === "tuman") {
    if (value.length < 3) return send(chatId, "Tuman nomini töliqroq yozing.");
    await q(`UPDATE teachers SET tuman = $1, step = 'maktab' WHERE id = $2`, [value, teacher.id]);
    return send(chatId, "3/4. Maktabingiz raqami yoki nomi?\nMasalan: 45-maktab");
  }
  if (teacher.step === "maktab") {
    await q(`UPDATE teachers SET maktab = $1, step = 'fan' WHERE id = $2`, [value, teacher.id]);
    return send(chatId, "4/4. Qaysi fan öqituvçisisiz?", subjectsKeyboard("rf", false));
  }
  if (teacher.step === "fan") return send(chatId, "Fanni pastdagi tugmalardan tanlang:", subjectsKeyboard("rf", false));
}

async function finishRegistration(chatId, teacher, subjectKey) {
  const subject = getSubject(subjectKey);
  if (!subject || teacher.step !== "fan") return;
  await q(`UPDATE teachers SET subject = $1, step = 'done',
             metodist_id = CASE WHEN subject IS DISTINCT FROM $1 THEN NULL ELSE metodist_id END WHERE id = $2`, [subject.key, teacher.id]);
  const fresh = await getTeacher(teacher.tg_id);
  try { await S.matchRoster(fresh); await S.assignTeacher(fresh); } catch (e) { console.error("Biriktiriş xatosi:", e.message); }
  await send(chatId, `✅ Rahmat, ${teacher.full_name}! Siz röyxatdan ötdingiz.\n\nTuman: ${teacher.tuman}\nMaktab: ${teacher.maktab}\nFan: ${subject.name}\n\nYangi topşiriqlar şu yerga keladi.\n\n🌐 Saytda ham şu hisob bilan işlaşingiz mumkin: pastdagi «Saytga kiriş» tugmasini bosing. Natijalaringiz saqlanib boradi.\n\n📚 Testlar faqat sizning faningiz (${subject.name}) va umumiy bloklar böyiça çiqadi: pastdagi tugmani bosing.`, MAIN_MENU_FOR(fresh || { ...teacher, subject: subject.key }));
}

/* ---------------- Topşiriqlar ---------------- */
function stateLine(a) {
  if (a.status === "done") {
    const pct = Math.round((a.score * 100) / a.total);
    return `${pct >= a.pass_pct ? "✅ Ötdingiz" : "❌ Ötmadingiz"}: ${a.score}/${a.total} (${pct}%)`;
  }
  if (a.status === "in_progress") return "⏳ Boşlangan, tugatilmagan";
  return a.deadline < T.today() ? "⌛ Muddat ötgan, bajarilmagan" : "🔔 Bajarilmagan";
}

async function showTasks(chatId, teacher) {
  const list = await T.assignmentsFor(teacher);
  if (!list.length) return send(chatId, "Hozirça sizga topşiriq yöq. Yangi topşiriq kelsa, xabar beraman.", MAIN_MENU_FOR(teacher));
  const lines = list.map((a) => `• ${a.title}\n  ${getSubject(a.subject)?.name || a.subject}, ${a.q_count} savol, muddat: ${T.fmtDate(a.deadline)}\n  ${stateLine(a)}`);
  const buttons = list.filter((a) => a.status !== "done").slice(0, 8).map((a) => [{ text: `▶️ ${a.title}`, callback_data: `tb:${a.id}` }]);
  return send(chatId, `📋 Topşiriqlaringiz:\n\n${lines.join("\n\n")}`, { inline_keyboard: [...buttons, [{ text: "⬅️ Menyu", callback_data: "m:menu" }]] });
}

async function openTask(chatId, teacher, assignmentId, host) {
  const [a] = await q(`SELECT * FROM assignments WHERE id = $1`, [assignmentId]);
  if (!a) return send(chatId, "Bu topşiriq topilmadi.");
  if (!(a.target === "all" || ["ped", "kasb"].includes(a.subject) || a.subject === teacher.subject)) return send(chatId, "Bu topşiriq sizning faningiz uçun emas.");
  if (a.kind === "task") return send(chatId, "Bu vazifa saytda bajariladi: kabinetingizni oçing.");
  if (a.target === "metodist" && a.metodist_id !== teacher.metodist_id) return send(chatId, "Bu topşiriq boşqa metodist öqituvçilari uçun.");
  const attempt = await T.getOrCreateAttempt(a, teacher);
  if (attempt.status === "done") return send(chatId, `Siz bu topşiriqni bajargansiz: ${attempt.score}/${attempt.total}.`, MAIN_MENU_FOR(teacher));
  const subject = getSubject(a.subject);
  const url = `https://${host}/#/topshiriq/${T.taskToken(attempt.id)}`;
  return send(chatId,
    `📝 ${a.title}\n\nFan: ${subject ? subject.name : a.subject}\nSavollar: ${attempt.total} ta\nMuddat: ${T.fmtDate(a.deadline)}\nÖtiş uçun: ${a.pass_pct}% töğri javob\n\nTest davomida töğri javoblar körsatilmaydi. Natija oxirida çiqadi.${a.deadline < T.today() ? "\n\n⌛ Muddat ötgan. Bajarsangiz, natijangiz «keçikib» deb belgilanadi." : ""}${attempt.pos > 0 ? `\n\nSiz ${attempt.pos}-savolgaça javob bergansiz, davom ettirasiz.` : ""}`,
    { inline_keyboard: [[{ text: attempt.pos > 0 ? "▶️ Davom ettiriş" : "▶️ Botda boşlaş", callback_data: `tq:${attempt.id}` }], [{ text: "🌐 Saytda bajariş", url }]] });
}

async function loadAttempt(attemptId, fromId) {
  const rows = await q(
    `SELECT t.*, a.subject, a.title, a.pass_pct, tc.tg_id FROM attempts t
       JOIN assignments a ON a.id = t.assignment_id JOIN teachers tc ON tc.id = t.teacher_id
      WHERE t.id = $1`, [attemptId]);
  const at = rows[0];
  return at && String(at.tg_id) === String(fromId) ? at : null;
}

async function sendTaskQuestion(chatId, at) {
  const list = T.attemptQuestions(at, at.subject);
  const item = list[at.pos];
  const subject = getSubject(at.subject);
  await send(chatId, questionText(subject, at.pos, list.length, item.question, item.order).replace(subject.icon, "📝"), {
    inline_keyboard: [item.order.map((orig, k) => ({ text: LETTERS[k], callback_data: `ta:${at.id}:${at.pos}:${orig}` }))],
  });
}

async function handleTaskAnswer(cb, parts, host) {
  const chatId = cb.message.chat.id;
  const [, idStr, posStr, origStr] = parts;
  const at = await loadAttempt(Number(idStr), cb.from.id);
  if (!at || at.status !== "in_progress" || at.pos !== Number(posStr)) return; // eski yoki ikkinçi bosiş
  const list = T.attemptQuestions(at, at.subject);
  const item = list[at.pos];
  const orig = Number(origStr);
  const correct = orig === item.question.answer ? 1 : 0;
  const last = at.pos + 1 >= list.length;
  const upd = await q(
    `UPDATE attempts SET pos = pos + 1, score = score + $3,
            answers = answers || jsonb_build_object($2::text, $4::int),
            status = CASE WHEN $5 THEN 'done' ELSE status END,
            finished_at = CASE WHEN $5 THEN now() ELSE finished_at END
      WHERE id = $1 AND pos = $2 AND status = 'in_progress' RETURNING *`,
    [at.id, at.pos, correct, orig, last]
  );
  if (!upd.length) return;
  const subject = getSubject(at.subject);
  await tg("editMessageText", {
    chat_id: chatId, message_id: cb.message.message_id,
    text: `${questionText(subject, at.pos, list.length, item.question, item.order).replace(subject.icon, "📝")}\n\n☑️ Javobingiz: ${LETTERS[item.order.indexOf(orig)]}`,
  });
  const now = { ...at, ...upd[0] };
  if (!last) return sendTaskQuestion(chatId, now);
  const pct = Math.round((now.score * 100) / now.total);
  const ok = pct >= at.pass_pct;
  const url = `https://${host}/#/topshiriq/${T.taskToken(at.id)}`;
  await send(chatId,
    `🏁 "${at.title}" topşiriği yakunlandi!\n\nNatija: ${now.score}/${now.total} (${pct}%), ${now.score * 2} ball\n${ok ? "✅ Siz ötdingiz!" : `❌ Ötiş uçun ${at.pass_pct}% kerak edi.`}\n\nXatolaringiz va AI izohlarini saytda körişingiz mumkin.`,
    { inline_keyboard: [[{ text: "🔍 Xatolarni köriş", url }], [{ text: "⬅️ Menyu", callback_data: "m:menu" }]] });
}

/* ---------------- Administrator ---------------- */
function samePassword(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
async function handleAdmin(msg) {
  const chatId = msg.chat.id;
  await tg("deleteMessage", { chat_id: chatId, message_id: msg.message_id }); // parolni chatdan öçiramiz
  const pwd = msg.text.split(/\s+/)[1] || "";
  if (!process.env.ADMIN_PASSWORD || !samePassword(pwd, process.env.ADMIN_PASSWORD)) return send(chatId, "Parol notöğri.");
  await q(`INSERT INTO admins (tg_id) VALUES ($1) ON CONFLICT DO NOTHING`, [msg.from.id]);
  return send(chatId, "✅ Siz administrator sifatida qöşildingiz. Topşiriqlar hisoboti va muddat tugaşi haqidagi xabarlar şu yerga keladi.");
}

/* ---------------- Metodistga savol ---------------- */
async function startAsk(chatId, teacher) {
  await q(`UPDATE teachers SET awaiting = 'ask' WHERE id = $1`, [teacher.id]);
  return send(chatId, "❓ Savolingizni bitta xabarda yozing. Qaysi mavzu va qaysi savol tuşunarsiz bölganini aniq yozsangiz, javob tezroq keladi.\n\nBekor qiliş: /bekor");
}
async function saveAsk(chatId, teacher, text) {
  await q(`UPDATE teachers SET awaiting = NULL WHERE id = $1`, [teacher.id]);
  const body = text.trim().slice(0, 1500);
  if (body.length < 10) return send(chatId, "Savol juda qisqa. «Metodistga savol» tugmasini qayta bosib, batafsilroq yozing.", MAIN_MENU_FOR(teacher));
  await q(`INSERT INTO qa (teacher_id, subject, question) VALUES ($1, $2, $3)`, [teacher.id, teacher.subject, body]);
  const admins = (await q(`SELECT tg_id FROM admins`)).map((r) => r.tg_id);
  const s = getSubject(teacher.subject);
  await sendMany(admins, `❓ Yangi savol (${s ? s.name : "umumiy"})\n${teacher.full_name}, ${teacher.tuman}\n\n${body}\n\nJavob beriş: saytdagi boşqaruv sahifasi → Savollar`);
  return send(chatId, "✅ Savolingiz metodistga yuborildi. Javob şu yerga keladi. Javob boşqa öqituvçilarga ham foydali bölsa, saytdagi «Savol-javob» bölimida ham çiqadi (ismingiz körsatilmaydi).", MAIN_MENU_FOR(teacher));
}

/* ---------------- Saytda röyxatdan ötganni botga ulaş ---------------- */
async function linkTelegram(chatId, from, code) {
  const t = await teacherFromToken(code.replace("_", "."));
  if (!t) return send(chatId, "Havola eskirgan. Saytdagi kabinetingizdan «Telegram botni ulaş» tugmasini qayta bosing.");
  if (t.tg_id && String(t.tg_id) === String(from.id)) return send(chatId, "✅ Bu Telegram hisobi allaqaçon ulangan.", MAIN_MENU_FOR(t));
  const other = await getTeacher(from.id);
  if (other && other.step === "done" && other.id !== t.id) return send(chatId, `Bu Telegram hisobi boşqa öqituvçiga (${other.full_name}) ulangan. Administratorga murojaat qiling.`);
  if (other && other.id !== t.id) await q(`DELETE FROM teachers WHERE id = $1`, [other.id]);
  await q(`UPDATE teachers SET tg_id = $2, tg_username = $3 WHERE id = $1`, [t.id, from.id, from.username || null]);
  return send(chatId, `✅ ${t.full_name}, Telegram botingiz saytdagi hisobingizga ulandi. Endi topşiriqlar, eslatmalar va metodist javoblari şu yerga keladi.`, MAIN_MENU_FOR({ ...t, tg_id: from.id }));
}

/* ---------------- Asosiy işlov ---------------- */
async function onMessage(msg, host) {
  const chatId = msg.chat.id;
  const text = (msg.text || "").trim();
  if (msg.chat.type !== "private") return;
  if (!hasDb()) {
    return send(chatId, "Assalomu alaykum! 👋\nEdumalaka — öqituvçilar uçun test.\nHar bir javobdan keyin AI izoh beradi.\n\nFanni tanlang:", subjectsKeyboard());
  }
  if (text.startsWith("/admin")) return handleAdmin(msg);
  const link = text.match(/^\/start link_([A-Za-z0-9_-]+)$/);
  if (link) return linkTelegram(chatId, msg.from, link[1]);
  const teacher = await getTeacher(msg.from.id);
  if (!teacher) return startRegistration(chatId, msg.from);
  if (text === "/tahrirlash") return startRegistration(chatId, msg.from);
  if (teacher.step !== "done") {
    if (text.startsWith("/")) return send(chatId, "Avval röyxatdan ötişni yakunlang. Joriy savolga javob yozing.");
    return handleRegistrationText(chatId, teacher, text);
  }
  if (text === "/bekor") { await q(`UPDATE teachers SET awaiting = NULL WHERE id = $1`, [teacher.id]); return send(chatId, "Bekor qilindi.", MAIN_MENU_FOR(teacher)); }
  if (teacher.awaiting === "ask" && !text.startsWith("/")) return saveAsk(chatId, teacher, text);
  if (text === "/savol") return startAsk(chatId, teacher);
  if (text === "/kirish") return send(chatId, "🌐 Saytga kiriş uçun tugmani bosing. Bu havola faqat sizniki, uni boşqalarga yubormang.", { inline_keyboard: [[{ text: "🌐 Saytga kiriş", url: loginUrl(HOST, teacher) }]] });
  if (text === "/topshiriqlar") return showTasks(chatId, teacher);
  if (text === "/mashq" || text === "/maşq" || text === "/fanlar") return startOwnPractice(chatId, teacher);
  return send(chatId, `Asosiy menyu, ${teacher.full_name.split(" ")[1] || teacher.full_name}:`, MAIN_MENU_FOR(teacher));
}

async function onCallback(cb, host) {
  const chatId = cb.message.chat.id;
  await tg("answerCallbackQuery", { callback_query_id: cb.id });
  const parts = String(cb.data || "").split(":");
  const kind = parts[0];
  if (kind === "s") {
    const subject = getSubject(parts[1]);
    if (subject) await sendPracticeQuestion(chatId, subject, newSeed(), 0, 0);
    return;
  }
  if (kind === "a") return handlePracticeAnswer(cb, parts);
  if (!hasDb()) return;

  const teacher = await getTeacher(cb.from.id);
  if (!teacher) return startRegistration(chatId, cb.from);
  if (kind === "rf") return finishRegistration(chatId, teacher, parts[1]);
  if (teacher.step !== "done") return send(chatId, "Avval röyxatdan ötişni yakunlang.");
  if (kind === "m") {
    if (parts[1] === "tasks") return showTasks(chatId, teacher);
    if (parts[1] === "practice") return startOwnPractice(chatId, teacher);
    if (parts[1] === "me") {
      const s = getSubject(teacher.subject);
      return send(chatId, `👤 ${teacher.full_name}\nTuman: ${teacher.tuman}\nMaktab: ${teacher.maktab}\nFan: ${s ? s.name : teacher.subject}`,
        { inline_keyboard: [[{ text: "✏️ Özgartiriş", callback_data: "m:edit" }], [{ text: "⬅️ Menyu", callback_data: "m:menu" }]] });
    }
    if (parts[1] === "edit") return startRegistration(chatId, cb.from);
    if (parts[1] === "ask") return startAsk(chatId, teacher);
    return send(chatId, "Asosiy menyu:", MAIN_MENU_FOR(teacher));
  }
  if (kind === "tb") return openTask(chatId, teacher, Number(parts[1]), host);
  if (kind === "tq") {
    const at = await loadAttempt(Number(parts[1]), cb.from.id);
    if (!at) return;
    if (at.status === "done") return send(chatId, `Bu topşiriq yakunlangan: ${at.score}/${at.total}.`, MAIN_MENU_FOR(teacher));
    return sendTaskQuestion(chatId, at);
  }
  if (kind === "ta") return handleTaskAnswer(cb, parts, host);
}

module.exports = async (req, res) => {
  await refreshBank();
  if (req.method !== "POST") return res.status(200).send("Bot işlayapti.");
  if (req.headers["x-telegram-bot-api-secret-token"] !== webhookSecret()) {
    return res.status(401).send("Ruxsat yöq");
  }
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  if (host) HOST = host;
  const update = req.body || {};
  try {
    if (update.message && update.message.text) await onMessage(update.message, host);
    else if (update.callback_query && update.callback_query.message) await onCallback(update.callback_query, host);
  } catch (err) {
    console.error("Bot xatosi:", err);
  }
  // Telegramga doim 200 qaytaramiz, aks holda u xabarni qayta-qayta yuboradi
  res.status(200).send("ok");
};
