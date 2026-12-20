# Edumalaka — o'qituvchilar uchun test (sayt + Telegram bot)

O'qituvchilar fanni tanlaydi, test ishlaydi, har bir javobdan keyin **AI to'g'ri javobni tushuntirib beradi**.
Sayt va Telegram bot bitta loyihada, bitta savollar bazasidan foydalanadi.

**Saytdagi bo'limlar:**
- **Bosh sahifa** — platforma haqida, fanlar, "Qanday ishlaydi", rejimlar, Telegram bot, ko'p beriladigan savollar. Bosh sahifaning o'zida bitta savolni sinab ko'rish mumkin.
- **Testlar** — fan va rejim tanlanadi:
  - *Mashq* — har javobdan keyin AI izohi;
  - *Imtihon* — taymer bilan (har savolga 1,5 daqiqa), oxirida xatolar tahlili va AI izohi.
- **Natijalarim** — ishlangan testlar tarixi va fanlar bo'yicha o'rtacha natija (brauzerda saqlanadi).
- **AI yordamchi** — o'qituvchi fan, metodika yoki imtihon bo'yicha istalgan savolni beradi.

Fanlar: Informatika, Matematika, Fizika, Kimyo, Biologiya, Geografiya (har birida 5 ta namuna savol).

---

## Sizga kerak bo'ladigan 3 ta narsa

| Nima | Qayerdan | Narxi |
|---|---|---|
| GitHub akkaunti | https://github.com | Bepul |
| Vercel akkaunti (sayt shu yerda ishlaydi) | https://vercel.com | Bepul |
| Telegram bot tokeni | Telegramda **@BotFather** | Bepul |
| AI kaliti (Anthropic API key) | https://console.anthropic.com | Pullik, oldindan to'lov (masalan, 5 $) |

---

## 1-qadam. Telegram bot yarating va tokenni oling

1. Telegramda **@BotFather** ni oching va **/newbot** yozing.
2. Bot nomini yozing, masalan: `Edumalaka Test`.
3. Bot username yozing (oxiri `bot` bilan tugashi shart), masalan: `edumalaka_test_bot`.
4. BotFather sizga shunga o'xshash **token** beradi: `7123456789:AAH...xyz`
5. Bu tokenni nusxalab, xavfsiz joyga saqlang. **Hech kimga bermang.**

## 2-qadam. AI kalitini oling (Anthropic)

1. https://console.anthropic.com saytiga kiring va ro'yxatdan o'ting.
2. **Billing** bo'limida hisobni to'ldiring (5 $ boshlash uchun yetarli).
3. **API Keys** bo'limida **Create Key** tugmasini bosing.
4. `sk-ant-...` bilan boshlanadigan kalitni nusxalab, saqlang. **Hech kimga bermang.**

> Taxminiy narx: standart modelda bitta izoh yoki AI yordamchi javobi taxminan 1 sent (0,01 $) atrofida.
> Arzonroq qilish uchun 4-qadamda `AI_MODEL` = `claude-haiku-5-5` qo'shishingiz mumkin (bir necha o'n barobar arzon, izoh sifati biroz soddaroq bo'ladi).

## 3-qadam. Kodni GitHub'ga joylang

1. https://github.com saytida o'ng yuqoridagi **+** → **New repository** ni bosing.
2. Nomi: `edumalaka-test`. **Private** ni tanlang. **Create repository** ni bosing.
3. Ochilgan sahifada **uploading an existing file** havolasini bosing.
4. Zip faylni kompyuteringizda oching (extract). Ichidagi **barcha fayl va papkalarni**
   (`api`, `lib`, `data`, `public`, `package.json`, `vercel.json`, `README.md` va boshqalar)
   brauzer oynasiga sudrab tashlang.
   ⚠️ `edumalaka` papkasining o'zini emas, **ichidagilarni** tashlang.
5. Pastda **Commit changes** ni bosing.

## 4-qadam. Vercel'ga joylang (saytni internetga chiqarish)

1. https://vercel.com saytida **Continue with GitHub** orqali kiring.
2. **Add New… → Project** ni bosing. Ro'yxatdan `edumalaka-test` ni topib, **Import** ni bosing.
   (Agar ko'rinmasa: **Adjust GitHub App Permissions** orqali shu repozitoriyaga ruxsat bering.)
3. **Environment Variables** bo'limini oching va quyidagilarni qo'shing:

   | Name | Value |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | 1-qadamdagi token |
   | `ANTHROPIC_API_KEY` | 2-qadamdagi kalit |
   | `AI_MODEL` (ixtiyoriy) | `claude-haiku-5-5` — faqat arzonroq ishlatmoqchi bo'lsangiz |

4. **Deploy** tugmasini bosing va 1 daqiqa kuting.
5. Tayyor bo'lgach, sayt manzili chiqadi, masalan: `https://edumalaka-test.vercel.app`.
   Uni ochib, testni sinab ko'ring.

## 5-qadam. Telegram botni saytga ulang (faqat bir marta)

Brauzerda sayt manzilingiz oxiriga `/api/setup` qo'shib oching:

```
https://edumalaka-test.vercel.app/api/setup
```

"✅ Tayyor! Telegram bot ulandi" degan yozuv chiqishi kerak.
Endi Telegramda botingizni ochib, **/start** yozing.

---

## Savollarni qo'shish yoki o'zgartirish

Barcha savollar bitta faylda: **`data/questions.json`**.

1. GitHub'da repozitoriyangizni oching → `data` → `questions.json` → qalam belgisi (✏️ Edit).
2. Yangi savolni shu ko'rinishda qo'shing (vergullarga e'tibor bering):

```json
{ "q": "Savol matni?", "options": ["1-variant", "2-variant", "3-variant", "4-variant"], "answer": 2 }
```

   `answer` — to'g'ri variantning tartib raqami, **0 dan boshlanadi**:
   A = 0, B = 1, C = 2, D = 3.
3. **Commit changes** ni bosing. Vercel 1 daqiqada saytni va botni avtomatik yangilaydi.

Yangi fan qo'shish uchun `subjects` ro'yxatiga yangi qator (`key` — qisqa lotin nom, masalan `tar`)
va `questions` ichiga shu `key` bilan savollar ro'yxatini qo'shing.

---

## Muammo bo'lsa

- **Sayt ochiladi, lekin AI izohi "o'chirilgan" deydi** → Vercel'da `ANTHROPIC_API_KEY` qo'shilmagan.
  Qo'shgandan keyin **Deployments → … → Redeploy** qiling.
- **"API kaliti noto'g'ri"** → kalitni qaytadan nusxalang, Anthropic hisobida pul borligini tekshiring.
- **Bot javob bermayapti** → `/api/setup` sahifasini qayta oching. `TELEGRAM_BOT_TOKEN` to'g'riligini tekshiring.
- **Xatolarni ko'rish** → Vercel'da loyihangiz → **Logs** bo'limi.

## Fayllar tuzilishi (qiziqqanlar uchun)

```
public/index.html     — sayt (fan tanlash, test, AI izohi)
api/subjects.js       — fanlar ro'yxati
api/questions.js      — savollar (to'g'ri javobsiz)
api/check.js          — javobni tekshirish + AI izohi
api/ask.js            — AI yordamchi
api/config.js         — saytga Telegram bot manzilini beradi
api/telegram.js       — Telegram bot
api/setup.js          — botni saytga ulash
lib/ai.js             — AI bilan ishlash (Claude)
data/questions.json   — savollar bazasi
```
