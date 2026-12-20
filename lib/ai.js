// AI izohi: Claude (Anthropic) orqali javobni o'zbek tilida tushuntiradi.
const Anthropic = require("@anthropic-ai/sdk");
const { LETTERS } = require("./questions");

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";
const DEFAULT_MODELS_WITH_FALLBACK = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2"];

let client = null;
function getClient() {
  if (!client) client = new Anthropic(); // ANTHROPIC_API_KEY muhit o'zgaruvchisidan o'qiladi
  return client;
}

const SYSTEM = `Sen o'qituvchilarni attestatsiya va milliy sertifikat imtihonlariga tayyorlaydigan tajribali metodistsan.
Faqat o'zbek tilida (lotin yozuvida) javob ber.
Vazifang: test savolining to'g'ri javobini qisqa va tushunarli izohlash.
- 3–6 gapdan oshma (taxminan 80–120 so'z).
- Avval nega to'g'ri javob to'g'ri ekanini tushuntir, kerak bo'lsa formula yoki qoidani keltir.
- Agar o'qituvchi xato javob tanlagan bo'lsa, uning javobi nega noto'g'ri ekanini bir gapda ayt.
- Oddiy matn yoz: Markdown belgilari (**, #, jadval) ishlatma.`;

function buildPrompt(subjectName, question, chosenIndex) {
  const options = question.options.map((o, i) => `${LETTERS[i]}) ${o}`).join("\n");
  const correct = `${LETTERS[question.answer]}) ${question.options[question.answer]}`;
  const chosen = chosenIndex != null && question.options[chosenIndex] != null
    ? `${LETTERS[chosenIndex]}) ${question.options[chosenIndex]}`
    : "tanlanmagan";
  const verdict = chosenIndex === question.answer ? "to'g'ri" : "noto'g'ri";
  return `Fan: ${subjectName}
Savol: ${question.q}
Variantlar:
${options}
To'g'ri javob: ${correct}
O'qituvchi tanlagan javob: ${chosen} (${verdict})

Shu savolga izoh yoz.`;
}

async function explain(subjectName, question, chosenIndex) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return "AI izohi hozircha o'chirilgan: ANTHROPIC_API_KEY sozlanmagan.";
  }
  const params = {
    model: MODEL,
    max_tokens: 4000,
    system: SYSTEM,
    output_config: { effort: "low" },
    messages: [{ role: "user", content: buildPrompt(subjectName, question, chosenIndex) }],
  };
  try {
    let response;
    if (DEFAULT_MODELS_WITH_FALLBACK.includes(MODEL)) {
      // Agar model javob berishdan bosh tortsa, server boshqa modelga avtomatik o'tadi.
      response = await getClient().beta.messages.create({
        ...params,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      });
    } else {
      response = await getClient().messages.create(params);
    }
    if (response.stop_reason === "refusal") {
      return "AI bu savolga izoh bera olmadi.";
    }
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();
    return text || "AI izoh qaytarmadi.";
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      console.error("AI kaliti noto'g'ri:", err.message);
      return "AI izohi ishlamadi: API kaliti noto'g'ri.";
    } else if (err instanceof Anthropic.RateLimitError) {
      return "AI hozir band. Birozdan keyin qayta urinib ko'ring.";
    } else if (err instanceof Anthropic.APIError) {
      console.error("AI xatosi:", err.status, err.message);
      return "AI izohini olishda xatolik yuz berdi.";
    }
    console.error("AI ulanish xatosi:", err);
    return "AI izohini olishda xatolik yuz berdi.";
  }
}

module.exports = { explain };

// AI yordamchi: o'qituvchining erkin savoliga javob beradi.
const ASSISTANT_SYSTEM = `Sen Edumalaka platformasining AI yordamchisisan. Foydalanuvchilar — O'zbekiston maktab o'qituvchilari.
Ular attestatsiya, milliy sertifikat va malaka oshirishga tayyorlanmoqda.
Faqat o'zbek tilida (lotin yozuvida) javob ber, qisqa va aniq yoz (odatda 150 so'zgacha).
Fanlar bo'yicha savollarga (informatika, matematika, fizika, kimyo, biologiya, geografiya va boshqalar),
metodika, dars rejasi va imtihonga tayyorgarlik bo'yicha yordam ber.
Agar aniq bilmasang yoki ma'lumot o'zgargan bo'lishi mumkin bo'lsa (imtihon sanalari, rasmiy talablar), shuni ochiq ayt va rasmiy manbani tekshirishni maslahat ber.
Oddiy matn yoz: Markdown belgilari (**, #, jadval) ishlatma.`;

async function ask(history) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return "AI yordamchi hozircha o'chirilgan: ANTHROPIC_API_KEY sozlanmagan.";
  }
  const params = {
    model: MODEL,
    max_tokens: 6000,
    system: ASSISTANT_SYSTEM,
    output_config: { effort: "low" },
    messages: history,
  };
  try {
    const response = DEFAULT_MODELS_WITH_FALLBACK.includes(MODEL)
      ? await getClient().beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
      : await getClient().messages.create(params);
    if (response.stop_reason === "refusal") return "Bu savolga javob bera olmayman.";
    const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return text || "AI javob qaytarmadi.";
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return "AI ishlamadi: API kaliti noto'g'ri.";
    if (err instanceof Anthropic.RateLimitError) return "AI hozir band. Birozdan keyin qayta urinib ko'ring.";
    console.error("AI xatosi:", err);
    return "AI javobini olishda xatolik yuz berdi.";
  }
}

module.exports.ask = ask;
