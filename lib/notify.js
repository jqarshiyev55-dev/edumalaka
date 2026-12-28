// Köp öqituvçiga ketma-ket xabar yuboriş (Telegram çeklovlaridan oşmaslik uçun kiçik tanaffus bilan)
const { tg } = require("./telegram");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sendMany(chatIds, text, reply_markup) {
  let ok = 0;
  for (const id of chatIds.filter(Boolean)) {
    const r = await tg("sendMessage", { chat_id: id, text, reply_markup, disable_web_page_preview: true });
    if (r && r.ok) ok++;
    await sleep(40);
  }
  return ok;
}

module.exports = { sendMany };
