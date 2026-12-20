// Telegram Bot API bilan ishlash uchun kichik yordamchi.
const crypto = require("crypto");

function token() {
  return process.env.TELEGRAM_BOT_TOKEN;
}

// Webhook maxfiy kaliti bot tokenidan avtomatik hosil qilinadi (qo'shimcha sozlash shart emas).
function webhookSecret() {
  return crypto.createHash("sha256").update(String(token())).digest("hex").slice(0, 48);
}

async function tg(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!json.ok) console.error("Telegram xatosi:", method, json.description);
  return json;
}

module.exports = { tg, token, webhookSecret };
