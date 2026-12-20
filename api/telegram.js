// POST /api/telegram — Telegram bot (webhook)
// Holat maʼlumotlar bazasisiz saqlanadi: tugma içida "fan:seed:savol örni:javob:ball" yoziladi.
// seed orqali har safar bankdan boşqa tasodifiy savollar tanlanadi.
const { tg, webhookSecret } = require("../lib/telegram");
const { getSubjects, getSubject, getQuestions, newSeed, testOrder, optionOrder, LETTERS } = require("../lib/questions");
const { explain } = require("../lib/ai");

const BOT_COUNT = 20; // botda bitta testdagi savollar soni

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

// Savol matni: variantlar aralaştirilgan tartibda
function questionText(subject, pos, total, question, order) {
  const opts = order.map((orig, k) => `${LETTERS[k]}) ${question.options[orig]}`).join("\n");
  return `${subject.icon} ${subject.name} — ${pos + 1}/${total}-savol\n\n${question.q}\n\n${opts}`;
}

async function sendMenu(chatId) {
  await tg("sendMessage", {
    chat_id: chatId,
    text: "Assalomu alaykum! 👋\nEdumalaka — öqituvçilar uçun test.\nHar bir javobdan keyin AI izoh beradi.\n\nFanni tanlang:",
    reply_markup: subjectsKeyboard(),
  });
}

async function sendQuestion(chatId, subject, seed, pos, score) {
  const ids = testOrder(subject.key, seed, BOT_COUNT);
  const id = ids[pos];
  const question = getQuestions(subject.key)[id];
  const order = optionOrder(question, seed, id);
  await tg("sendMessage", {
    chat_id: chatId,
    text: questionText(subject, pos, ids.length, question, order),
    reply_markup: {
      inline_keyboard: [
        order.map((orig, k) => ({
          text: LETTERS[k],
          callback_data: `a:${subject.key}:${seed}:${pos}:${orig}:${score}`,
        })),
      ],
    },
  });
}

async function handleAnswer(cb, parts) {
  const chatId = cb.message.chat.id;
  const [, key, seedStr, posStr, choiceStr, scoreStr] = parts;
  const subject = getSubject(key);
  if (!subject) return;
  const seed = Number(seedStr);
  const pos = Number(posStr);
  const choice = Number(choiceStr);
  const ids = testOrder(key, seed, BOT_COUNT);
  const id = ids[pos];
  const question = getQuestions(key)[id];
  if (!question) return;
  const order = optionOrder(question, seed, id);

  const correct = choice === question.answer;
  const score = Number(scoreStr) + (correct ? 1 : 0);
  const myLetter = LETTERS[order.indexOf(choice)];
  const rightLetter = LETTERS[order.indexOf(question.answer)];

  // Savol xabaridagi tugmalarni olib taşlab, natijani yozamiz
  const verdict = correct
    ? `✅ Töğri! Siz ${myLetter} ni tanladingiz.`
    : `❌ Notöğri. Siz ${myLetter} ni tanladingiz, töğri javob: ${rightLetter}) ${question.options[question.answer]}`;
  await tg("editMessageText", {
    chat_id: chatId,
    message_id: cb.message.message_id,
    text: `${questionText(subject, pos, ids.length, question, order)}\n\n${verdict}`,
  });

  await tg("sendChatAction", { chat_id: chatId, action: "typing" });
  const explanation = await explain(subject.name, question, choice);
  await tg("sendMessage", { chat_id: chatId, text: `🤖 AI izohi:\n${explanation}` });

  if (pos + 1 < ids.length) {
    await sendQuestion(chatId, subject, seed, pos + 1, score);
  } else {
    const percent = Math.round((score / ids.length) * 100);
    await tg("sendMessage", {
      chat_id: chatId,
      text: `🏁 ${subject.name} testi tugadi!\nNatija: ${score}/${ids.length} (${percent}%), ${score * 2} ball\n\nYana bir fanni tanlang:`,
      reply_markup: subjectsKeyboard(),
    });
  }
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(200).send("Bot işlayapti.");
  if (req.headers["x-telegram-bot-api-secret-token"] !== webhookSecret()) {
    return res.status(401).send("Ruxsat yöq");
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
        if (subject) await sendQuestion(cb.message.chat.id, subject, newSeed(), 0, 0);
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
