// GET /api/config — sayt uchun sozlamalar (Telegram bot manzili)
const { tg, token } = require("../lib/telegram");

let cached = null;

module.exports = async (req, res) => {
  if (!cached) {
    let botUsername = null;
    if (token()) {
      const me = await tg("getMe", {});
      if (me.ok) botUsername = me.result.username;
    }
    cached = { botUsername };
  }
  res.setHeader("Cache-Control", "s-maxage=3600");
  res.status(200).json(cached);
};
