// GET /api/setup — Telegram botni şu saytga ulaydi (deploydan keyin bir marta oçing)
const { tg, token, webhookSecret } = require("../lib/telegram");

module.exports = async (req, res) => {
  if (!token()) {
    return res.status(500).send("TELEGRAM_BOT_TOKEN sozlanmagan. Vercel → Settings → Environment Variables bölimiga qöşing.");
  }
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const url = `https://${host}/api/telegram`;
  const result = await tg("setWebhook", {
    url,
    secret_token: webhookSecret(),
    allowed_updates: ["message", "callback_query"],
  });
  await tg("setMyCommands", {
    commands: [
      { command: "start", description: "Asosiy menyu" },
      { command: "topshiriqlar", description: "Mening topşiriqlarim" },
      { command: "mashq", description: "Fan böyiça maşq" },
      { command: "savol", description: "Metodistga savol beriş" },
      { command: "kirish", description: "Saytga kiriş havolasi" },
      { command: "tahrirlash", description: "Maʼlumotlarimni özgartiriş" },
    ],
  });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  if (result.ok) {
    res.status(200).send(`✅ Tayyor! Telegram bot ulandi.\nWebhook: ${url}\nEndi Telegramda botingizga /start yozing.`);
  } else {
    res.status(500).send(`❌ Xatolik: ${result.description || "nomaʼlum"}\nBot tokenini tekşiring.`);
  }
};
