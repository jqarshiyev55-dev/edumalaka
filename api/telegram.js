// POST /api/telegram — Telegram bot (webhook)
// Holat ma'lumotlar bazasisiz saqlanadi: tugma ichida "fan:savol:ball" yoziladi.
const { tg, webhookSecret } = require("../lib/telegram");
const { getSubjects, getSubject, getQuestions, LETTERS } = require("../lib/questions");
const { explain } = require("../lib/ai");

function subjectsKeyboard() {
  const subjects = getSubjects();
  const rows = [];
  for (let i = 0; i < subjects.length; i += 2) {
    rows.push(
      subjects.slice(i, i + 2).map((s) => ({ text: `${s.icon} ${s.name}`, callback_data: `s:${s.key}` }))
    );
  }
  return { inline_keyboard: rows };
}

function questionText(subject, index, total, question) {
  const opts = question.options.map((o, i) => `${LETTERS[i]}) ${o}`).join("\n");
  return `${subject.icon} ${subject.name} — ${index + 1}/${total}-savol\n\n${question.q}\n\n${opts}`;
}

async function sendMenu(chatId) {
  await tg("sendMessage", {
    chat_id: chatId,
    text: "Assalomu alaykum! 👋\nEdumalaka — o'qituvchilar uchun test.\nHar bir javobdan keyin AI izoh beradi.\n\nFanni tanlang:",
    reply_markup: subjectsKeyboard(),
  });
}

async function sendQuestion(chatId, subject, index, score) {
  const list = getQuestions(subject.key);
  const question = list[index];
  await tg("sendMessage", {
    chat_id: chatId,
    text: questionText(subject, index, list.length, question),
    reply_markup: {
      inline_keyboard: [
        question.options.map((_, i) => ({
          text: LETTERS[i],
          callback_data: `a:${subject.key}:${index}:${i}:${score}`,
        })),
      ],
    },
  });
}

async function handleAnswer(cb, parts) {
  const chatId = cb.message.chat.id;
  const [, key, idxStr, choiceStr, scoreStr] = parts;
  const subject = getSubject(key);
  const list = getQuestions(key);
  const index = Number(idxStr);
  const choice = Number(choiceStr);
  const question = list[index];
  if (!subject || !question) return;

  const correct = choice === question.answer;
  const score = Number(scoreStr) + (correct ? 1 : 0);

  // Savol xabaridagi tugmalarni olib tashlab, natijani yozamiz
  const verdict = correct
    ? `✅ To'g'ri! Siz ${LETTERS[choice]} ni tanladingiz.`
    : `❌ Noto'g'ri. Siz ${LETTERS[choice]} ni tanladingiz, to'g'ri javob: ${LETTERS[question.answer]}) ${question.options[question.answer]}`;
  await tg("editMessageText", {
    chat_id: chatId,
    message_id: cb.message.message_id,
    text: `${questionText(subject, index, list.length, question)}\n\n${verdict}`,
  });

  await tg("sendChatAction", { chat_id: chatId, action: "typing" });
  const explanation = await explain(subject.name, question, choice);
  await tg("sendMessage", { chat_id: chatId, text: `🤖 AI izohi:\n${explanation}` });

  if (index + 1 < list.length) {
    await sendQuestion(chatId, subject, index + 1, score);
  } else {
    const percent = Math.round((score / list.length) * 100);
    await tg("sendMessage", {
      chat_id: chatId,
      text: `🏁 ${subject.name} testi tugadi!\nNatija: ${score}/${list.length} (${percent}%)\n\nYana bir fanni tanlang:`,
      reply_markup: subjectsKeyboard(),
    });
  }
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("Bot ishlayapti.");
  if (req.headers["x-telegram-bot-api-secret-token"] !== webhookSecret()) {
    return res.status(401).send("Ruxsat yo'q");
  }

  const update = req.body || {};
  try {
    if (update.message && update.message.text) {
      await sendMenu(update.message.chat.id);
    } else if (update.callback_query) {
      const cb = update.callback_query;
      await tg("answerCallbackQuery", { callback_query_id: cb.id });
      const parts = String(cb.data || "").split(":");
      if (parts[0] === "s") {
        const subject = getSubject(parts[1]);
        if (subject) await sendQuestion(cb.message.chat.id, subject, 0, 0);
      } else if (parts[0] === "a") {
        await handleAnswer(cb, parts);
      }
    }
  } catch (err) {
    console.error("Bot xatosi:", err);
  }
  // Telegramga doim 200 qaytaramiz, aks holda u xabarni qayta-qayta yuboradi
  res.status(200).send("ok");
};
