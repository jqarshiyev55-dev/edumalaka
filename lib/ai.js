// AI izohi: Claude (Anthropic) orqali javobni özbek tilida tuşuntiradi.
const Anthropic = require("@anthropic-ai/sdk");

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";
const DEFAULT_MODELS_WITH_FALLBACK = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2"];

let client = null;
function getClient() {
  if (!client) client = new Anthropic(); // ANTHROPIC_API_KEY muhit özgaruvçisidan öqiladi
  return client;
}

const SYSTEM = `Sen öqituvçilarni attestatsiya va milliy sertifikat imtihonlariga tayyorlaydigan tajribali metodistsan.
Faqat özbek tilida, yangi özbek lotin alifbosida yoz (ÖRQ-1184 qonuni): sh örniga Ş/ş, ch örniga Ç/ç, o' örniga Ö/ö, g' örniga Ğ/ğ, tutuq belgisi uçun ʼ. Masalan: Özbekiston, şahar, çoy, ğalaba, maʼno. Eski yozuvdagi sh, ch, oʻ, gʻ larni işlatma.
Vazifang: test savolining töğri javobini qisqa va tuşunarli izohlaş.
- 3–6 gapdan oşma (taxminan 80–120 söz).
- Avval nega töğri javob töğri ekanini tuşuntir, kerak bölsa formula yoki qoidani keltir.
- Agar öqituvçi xato javob tanlagan bölsa, uning javobi nega notöğri ekanini bir gapda ayt.
- Variant harflarini (A, B, C, D) tilga olma, javobni matni bilan ayt.
- Oddiy matn yoz: Markdown belgilari (**, #, jadval) işlatma.`;

function buildPrompt(subjectName, question, chosenIndex) {
  // Variantlar saytda va botda aralaştirilgani uçun harflar (A, B, C, D) emas, matnlar yuboriladi
  const options = question.options.map((o) => `- ${o}`).join("\n");
  const correct = question.options[question.answer];
  const chosen = chosenIndex != null && question.options[chosenIndex] != null
    ? question.options[chosenIndex]
    : "tanlanmagan";
  const verdict = chosenIndex === question.answer ? "töğri" : "notöğri";
  return `Fan: ${subjectName}
Savol: ${question.q}
Variantlar:
${options}
Töğri javob: ${correct}
Öqituvçi tanlagan javob: ${chosen} (${verdict})

Şu savolga izoh yoz.`;
}

async function explain(subjectName, question, chosenIndex) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return "AI izohi hozirça öçirilgan: ANTHROPIC_API_KEY sozlanmagan.";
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
      // Agar model javob berişdan boş tortsa, server boşqa modelga avtomatik ötadi.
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
      console.error("AI kaliti notöğri:", err.message);
      return "AI izohi işlamadi: API kaliti notöğri.";
    } else if (err instanceof Anthropic.RateLimitError) {
      return "AI hozir band. Birozdan keyin qayta urinib köring.";
    } else if (err instanceof Anthropic.APIError) {
      console.error("AI xatosi:", err.status, err.message);
      return "AI izohini olişda xatolik yuz berdi.";
    }
    console.error("AI ulaniş xatosi:", err);
    return "AI izohini olişda xatolik yuz berdi.";
  }
}

module.exports = { explain };

// AI yordamçi: öqituvçining erkin savoliga javob beradi.
const ASSISTANT_SYSTEM = `Sen Edumalaka platformasining AI yordamçisisan. Foydalanuvçilar — Özbekiston maktab öqituvçilari.
Ular attestatsiya, milliy sertifikat va malaka oşirişga tayyorlanmoqda.
Faqat özbek tilida, yangi özbek lotin alifbosida yoz (ÖRQ-1184 qonuni): sh örniga Ş/ş, ch örniga Ç/ç, o' örniga Ö/ö, g' örniga Ğ/ğ, tutuq belgisi uçun ʼ. Masalan: Özbekiston, şahar, çoy, ğalaba, maʼno. Eski yozuvdagi sh, ch, oʻ, gʻ larni işlatma.
Qisqa va aniq yoz (odatda 150 sözgaça).
Fanlar böyiça savollarga (informatika, matematika, fizika, kimyo, biologiya, geografiya va boşqalar),
metodika, dars rejasi va imtihonga tayyorgarlik böyiça yordam ber.
Agar aniq bilmasang yoki maʼlumot özgargan bölişi mumkin bölsa (imtihon sanalari, rasmiy talablar), şuni oçiq ayt va rasmiy manbani tekşirişni maslahat ber.
Oddiy matn yoz: Markdown belgilari (**, #, jadval) işlatma.`;

async function ask(history) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return "AI yordamçi hozirça öçirilgan: ANTHROPIC_API_KEY sozlanmagan.";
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
    if (err instanceof Anthropic.AuthenticationError) return "AI işlamadi: API kaliti notöğri.";
    if (err instanceof Anthropic.RateLimitError) return "AI hozir band. Birozdan keyin qayta urinib köring.";
    console.error("AI xatosi:", err);
    return "AI javobini olişda xatolik yuz berdi.";
  }
}

module.exports.ask = ask;
