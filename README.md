# Edumalaka — öqituvçilar uçun test (sayt + Telegram bot)

Öqituvçilar fanni tanlaydi, test işlaydi, har bir javobdan keyin **AI töğri javobni tuşuntirib beradi**.
Sayt va Telegram bot bitta loyihada, bitta savollar bazasidan foydalanadi.

**Saytdagi bölimlar:**
- **Boş sahifa** — platforma haqida, fanlar, "Qanday işlaydi", rejimlar, Telegram bot, köp beriladigan savollar. Boş sahifaning özida bitta savolni sinab köriş mumkin.
- **Testlar** — fan va rejim tanlanadi:
  - *Maşq* — har javobdan keyin AI izohi;
  - *Imtihon* — taymer bilan (har savolga 1,5 daqiqa), oxirida xatolar tahlili va AI izohi.
- **Natijalarim** — işlangan testlar tarixi va fanlar böyiça örtaça natija (brauzerda saqlanadi).
- **AI yordamçi** — öqituvçi fan, metodika yoki imtihon böyiça istalgan savolni beradi.

Fanlar: Informatika, Matematika, Fizika, Kimyo, Biologiya, Geografiya (har birida 5 ta namuna savol).

---

## Metodist kabineti: test bazasi va topşiriqlar (8-bosqiç)

- Kirgan foydalanuvçi (öqituvçi, metodist, rahbariyat yoki administrator) sarlavhada öz ismini va «Çiqiş» tugmasini köradi.
- Metodist «Test bazasi» bölimida öz fanlari savollarini tahrirlaydi va yangi savol qöşadi. Administrator barça fanlarni tahrirlay oladi. Oldin saqlangan natijalar özgarmaydi.
- Metodist «Topşiriqlar» bölimida faqat özining öqituvçilariga topşiriq beradi, holatini köradi, eslatma yuboradi va Excelʼga yuklab oladi. Rahbariyat topşiriqlarni faqat köradi.

## Vazifalar va rasmli savollar (10-bosqiç)

- Metodist «Topşiriqlar» bölimida «Vazifa» turini tanlab, matn va Word, Excel, PDF yoki rasm fayllarini biriktiradi (har biri 3 MB gaça, 5 tagaça).
- Öqituvçi vazifani kabinetida köradi, matn yoki fayl bilan javob yuboradi. Metodist baholaydi (0–100) yoki qayta işlaşga qaytaradi. Bot ikkala tomonga xabar beradi.
- Test bazasida savolga rasm qöşiş mumkin. Rasm saytdagi testlarda körinadi, botda esa «rasm saytda» deb yoziladi.
- Fayllar maʼlumotlar bazasida saqlanadi (Neon bepul tarifida 0,5 GB joy bor).

## Rahbariyat xabarlari va vaqtinçalik parol (11-bosqiç)

- Administrator bergan yoki tiklagan parol vaqtinçalik: xodim birinçi kirişda öz parolini qöyadi. Keyin kabinetdagi «Parolni özgartiriş» orqali istalgan payt almaştiradi.
- Rahbariyat «Xabarlar» bölimida barça yoki tanlangan metodistlarga xabar yoki topşiriq (muddat bilan) yozadi. Metodist «Öqidim» yoki «Bajarildi» deb belgilaydi, rahbariyat va administrator kim öqigani va bajarganini köradi.

## Yangilaş tartibi (7-bosqiçdan boşlab)

Vercel bepul tarifida 12 tadan ortiq server funksiyasi bölsa, sayt joylanmaydi. Endi barça server kodi bitta `api/index.js` faylida işlaydi, qolganlari `lib/routes/` papkasida.

1. GitHub'da `api` papkasini oçing → öng yuqoridagi **⋯** → **Delete directory** → **Commit changes**.
2. Keyin zipdagi barça fayllarni odatdagidek **Add file → Upload files** orqali yuklang.
3. Vercel'da deploy "Ready" bölgaç, `/api/setup` sahifasini bir marta oçing.

`.vercelignore` fayli eski `api/*.js` fayllarni baribir hisobga olmaydi, lekin papkani öçirib qöyiş eng işonçli yöl.

## Sizga kerak böladigan 3 ta narsa

| Nima | Qayerdan | Narxi |
|---|---|---|
| GitHub akkaunti | https://github.com | Bepul |
| Vercel akkaunti (sayt şu yerda işlaydi) | https://vercel.com | Bepul |
| Telegram bot tokeni | Telegramda **@BotFather** | Bepul |
| AI kaliti (Anthropic API key) | https://console.anthropic.com | Pullik, oldindan tölov (masalan, 5 $) |

---

## 1-qadam. Telegram bot yarating va tokenni oling

1. Telegramda **@BotFather** ni oçing va **/newbot** yozing.
2. Bot nomini yozing, masalan: `Edumalaka Test`.
3. Bot username yozing (oxiri `bot` bilan tugaşi şart), masalan: `edumalaka_test_bot`.
4. BotFather sizga şunga öxşaş **token** beradi: `7123456789:AAH...xyz`
5. Bu tokenni nusxalab, xavfsiz joyga saqlang. **Heç kimga bermang.**

## 2-qadam. AI kalitini oling (Anthropic)

1. https://console.anthropic.com saytiga kiring va röyxatdan öting.
2. **Billing** bölimida hisobni töldiring (5 $ boşlaş uçun yetarli).
3. **API Keys** bölimida **Create Key** tugmasini bosing.
4. `sk-ant-...` bilan boşlanadigan kalitni nusxalab, saqlang. **Heç kimga bermang.**

> Taxminiy narx: standart modelda bitta izoh yoki AI yordamçi javobi taxminan 1 sent (0,01 $) atrofida.
> Arzonroq qiliş uçun 4-qadamda `AI_MODEL` = `claude-haiku-5-5` qöşişingiz mumkin (bir neça ön barobar arzon, izoh sifati biroz soddaroq böladi).

## 3-qadam. Kodni GitHubʼga joylang

1. https://github.com saytida öng yuqoridagi **+** → **New repository** ni bosing.
2. Nomi: `edumalaka-test`. **Private** ni tanlang. **Create repository** ni bosing.
3. Oçilgan sahifada **uploading an existing file** havolasini bosing.
4. Zip faylni kompyuteringizda oçing (extract). Içidagi **barça fayl va papkalarni**
   (`api`, `lib`, `data`, `public`, `package.json`, `vercel.json`, `README.md` va boşqalar)
   brauzer oynasiga sudrab taşlang.
   ⚠️ `edumalaka` papkasining özini emas, **içidagilarni** taşlang.
5. Pastda **Commit changes** ni bosing.

## 4-qadam. Vercelʼga joylang (saytni internetga çiqariş)

1. https://vercel.com saytida **Continue with GitHub** orqali kiring.
2. **Add New… → Project** ni bosing. Röyxatdan `edumalaka-test` ni topib, **Import** ni bosing.
   (Agar körinmasa: **Adjust GitHub App Permissions** orqali şu repozitoriyaga ruxsat bering.)
3. **Environment Variables** bölimini oçing va quyidagilarni qöşing:

   | Name | Value |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | 1-qadamdagi token |
   | `ANTHROPIC_API_KEY` | 2-qadamdagi kalit |
   | `AI_MODEL` (ixtiyoriy) | `claude-haiku-5-5` — faqat arzonroq işlatmoqçi bölsangiz |

4. **Deploy** tugmasini bosing va 1 daqiqa kuting.
5. Tayyor bölgaç, sayt manzili çiqadi, masalan: `https://edumalaka-test.vercel.app`.
   Uni oçib, testni sinab köring.

## 5-qadam. Telegram botni saytga ulang (faqat bir marta)

Brauzerda sayt manzilingiz oxiriga `/api/setup` qöşib oçing:

```
https://edumalaka-test.vercel.app/api/setup
```

"✅ Tayyor! Telegram bot ulandi" degan yozuv çiqişi kerak.
Endi Telegramda botingizni oçib, **/start** yozing.

---

## Savollarni qöşiş yoki özgartiriş

Barça savollar bitta faylda: **`data/questions.json`**.

1. GitHubʼda repozitoriyangizni oçing → `data` → `questions.json` → qalam belgisi (✏️ Edit).
2. Yangi savolni şu körinişda qöşing (vergullarga eʼtibor bering):

```json
{ "q": "Savol matni?", "options": ["1-variant", "2-variant", "3-variant", "4-variant"], "answer": 2 }
```

   `answer` — töğri variantning tartib raqami, **0 dan boşlanadi**:
   A = 0, B = 1, C = 2, D = 3.
3. **Commit changes** ni bosing. Vercel 1 daqiqada saytni va botni avtomatik yangilaydi.

Yangi fan qöşiş uçun `subjects` röyxatiga yangi qator (`key` — qisqa lotin nom, masalan `tar`)
va `questions` içiga şu `key` bilan savollar röyxatini qöşing.

---

## Yangi imkoniyatlar (2-bosqiç)

- **Tasodifiy test:** har safar fan bankidan 10, 20 yoki 30 ta savol tasodifiy tanlanadi, variantlar örni ham aralaştiriladi. Telegram botda har testda 20 ta savol beriladi.
- **Pedagogik mahorat va psixologiya** bloki qöşildi (barça fan öqituvçilari uçun).
- **Ball:** har töğri javob 2 ball.
- **Zaif mavzular:** test oxirida va "Natijalarim" böliminda qaysi mavzularni takrorlaş kerakligi körsatiladi. Buning uçun savollarda "topic" (mavzu) maydoni bölişi kerak.

## Yangi imkoniyatlar (3-bosqiç)

- **Attestatsiya simulyatsiyasi:** 1-blok Pedagogik mahorat va psixologiya (15 savol) + 2-blok mutaxassislik fani (35 savol), har savolga 2 daqiqa.
- **Milliy sertifikat simulyatsiyasi:** fan böyiça 45 savol. Bankda savol kam bölsa, borini oladi.
- **Imtihon zali:** taymer, savollar paneli, "keyinroq qaytiş" belgisi; oxirida çop etiş mumkin bölgan **natija varaqasi**.
- **Savollar banki:** har bir fan uçun ~30 tadan namunaviy savol (`data/questions.json`, Excel nusxasi: `savollar-banki.xlsx`).
- Sayt fayllari: `public/index.html`, `public/style.css` (dizayn), `public/app.js` (sahifalar).

## Uçta kabinet va saytda röyxatdan ötiş (6-bosqiç)

- **Öqituvçilar** saytning yuqorisidagi «Röyxatdan ötiş» tugmasi orqali F.I.Ş, tuman, maktab, fan, login va parolni kiritadi. Keyin «Kiriş» orqali login-parol bilan kiradi. Telegram botda röyxatdan ötganlar ham botdagi «🌐 Saytga kiriş» tugmasi bilan kiradi, kabinetida esa login-parol qöyib olişi mumkin. Saytda röyxatdan ötgan öqituvçi kabinetidagi «Botni ulaş» tugmasi bilan Telegramni ulaydi, ikki xil hisob paydo bölmaydi.
- **Metodist kabineti** (`/#/xodim`). Öqituvçi röyxatdan ötişi bilan faniga qarab eng kam öqituvçili metodistga avtomatik biriktiriladi. Metodist faqat özining öqituvçilarini köradi: natijalar, haftalik grafik, mavzular, savollar. U bot orqali metodik yordam xabarini yuboradi va savollarga javob beradi.
- **Rahbariyat kabineti** (`/#/xodim`). Barça körsatkiçlar fanlar, metodistlar va tumanlar böyiça körinadi, Excel'ga yuklab olinadi. Bu kabinet faqat köriş uçun.
- **Admin panel** (`/#/admin`, sizda): «Xodimlar» bölimida rahbariyat va metodistlarga login yaratasiz. Parolni tizim yaratadi va faqat bir marta körsatadi. Şu yerda yangi parol berasiz, xodimni töxtatasiz yoki öçirasiz. «Öqituvçilar» bölimida metodistni qöl bilan almaştirasiz va parolini unutgan öqituvçiga yangi parol berasiz.
- Ruxsatlar serverda tekşiriladi: metodist boşqa metodistning öqituvçisini havola orqali ham oça olmaydi.

## Bosqiçma-bosqiç tayyorlov (5-bosqiç)

- **Saytga kiriş Telegram orqali.** Parol ham, anketa ham yöq: öqituvçi botda «🌐 Saytga kiriş» tugmasini (yoki /kirish) bosadi. Natijalar hisobida saqlanadi va istalgan qurilmada körinadi.
- **Mavzular** (`/#/mavzular`). Har fan mavzularga bölingan. Mavzu testidan 70% olmaguncha keyingi mavzu oçilmaydi. Ketma-ket 2 marta ötolmasa, tizim mavzu izohlariga yönaltiradi va metodistga savol beriş taklif qilinadi. Mavzular Excel'dagi «Mavzu» ustunidan olinadi.
- **Soliştiriş va grafik.** Har uriniş oldingi xuddi şunday uriniş bilan soliştiriladi. Haftaning birinçi töliq attestatsiya simulyatsiyasi haftalik sinov hisoblanadi, natijalar grafikda körinadi. Duşanba kunlari bot eslatma yuboradi.
- **Attestatsiya formati.** 1-bosqiç: mutaxassislik fani 35 + kasb standarti 5, 2-bosqiç: pedagogik mahorat 10 savol. Har biri 2 ball, jami 100, ötiş bali 55. Vaqt: informatika, matematika, fizika, kimyo, biologiya 120 daqiqa, geografiya 90 daqiqa.
- **Savol-javob** (`/#/savol-javob`). Öqituvçi saytdan yoki botdan («❓ Metodistga savol», /savol) yozadi. Siz boşqaruv sahifasining «Savol-javob» bölimida javob berasiz, bot javobni öqituvçiga yuboradi. Ommaviy javoblar ismsiz körinadi. Şu yerda qaysi mavzular qiyin ekani ham körinadi.
- **Test bazasi** (`/#/baza`). Har fan savollari töğri javoblari bilan Word yoki Excel'da yuklab olinadi.
- **Savollarni Excel orqali yuklaş.** Boşqaruv sahifasi → «Test bazasi» → faylni tanlang → «Yuklaş». Shablonni şu yerdan yuklab olasiz. Takrorlangan savollar qöşilmaydi.

Yangilangandan keyin `/api/setup` sahifasini bir marta oçing: botda yangi buyruqlar paydo böladi.

## Öqituvçilarni nazorat qiliş (4-bosqiç)

Endi kim test topşirgani va kim topşirmagani körinadi.

**Qanday işlaydi:**
1. Öqituvçi botga /start yozadi va bir marta röyxatdan ötadi: F.I.Ş, tuman, maktab va fan.
2. Siz saytdagi boşqaruv sahifasida (`/#/admin`) topşiriq berasiz: fan, savollar soni, muddat va ötiş foizi. Bot şu fan öqituvçilarining har biriga xabar yuboradi.
3. Öqituvçi topşiriqni botda yoki saytda bajaradi. Topşiriq faqat bir marta bajariladi.
4. Boşqaruv sahifasida har bir öqituvçining holati körinadi: ötdi, ötmadi yoki bajarmagan. Tuman va maktab böyiça saralaş, Excel'ga yuklab oliş mumkin.
5. Muddat tugaşidan bir kun oldin bot bajarmaganlarga eslatma yuboradi. Muddat tugagaç sizga Telegramda hisobot keladi.

**Bir marta sozlaş (10 daqiqa):**
1. **Maʼlumotlar bazasi.** Vercel'da loyihangizni oçing → **Storage** → **Create Database** → **Neon** (Postgres) → **Free** rejani tanlang → **Create** → loyihangizga ulang (**Connect**). `DATABASE_URL` özi qöşiladi. Jadvallar ham avtomatik yaratiladi.
2. **Parol.** **Settings → Environment Variables** böliminda `ADMIN_PASSWORD` qöşing. Qiymati faqat siz biladigan, kamida 10 belgili parol bölsin.
3. **Redeploy.** **Deployments** → eng yuqoridagi qator → **⋯** → **Redeploy**.
4. **Botni administrator qiliş.** Botga `/admin PAROLINGIZ` deb yozing. Bot xabarni darhol öçiradi va sizni administrator qiladi. Hisobotlar şu yerga keladi.
5. **Boşqaruv sahifasi.** `https://edumalaka.vercel.app/#/admin` manzilini oçing va parolni kiriting.
6. Öqituvçilarga bot havolasini yuboring va /start bosişlarini ayting.

Parolni hec kimga yubormang va çatlarga yozmang. Boşqaruv sahifasida öqituvçilarning şaxsiy maʼlumotlari bor.

Eslatma va hisobotlar har kuni ertalab soat 9:00 bilan 10:00 orasida (Toşkent vaqti) yuboriladi. Buni `vercel.json` faylidagi `crons` qismi boşqaradi.

## Köp savollarni Excel orqali qöşiş

1. `savollar-shablon.xlsx` faylini oçing. Ustunlar: **Fan | Mavzu | Savol | A | B | C | D | Töğri javob**.
2. Har qatorga bitta savol yozing. "Töğri javob" ustuniga A, B, C yoki D harfini yozing.
3. Faylni menga (Claude'ga) yuboring: men uni `data/questions.json` ga aylantirib beraman.
   (Dasturçi bölsangiz: `pip install openpyxl` va `python tools/excel_to_json.py savollar.xlsx`.)

## Muammo bölsa

- **Sayt oçiladi, lekin AI izohi "öçirilgan" deydi** → Vercelʼda `ANTHROPIC_API_KEY` qöşilmagan.
  Qöşgandan keyin **Deployments → … → Redeploy** qiling.
- **"API kaliti notöğri"** → kalitni qaytadan nusxalang, Anthropic hisobida pul borligini tekşiring.
- **Bot javob bermayapti** → `/api/setup` sahifasini qayta oçing. `TELEGRAM_BOT_TOKEN` töğriligini tekşiring.
- **Xatolarni köriş** → Vercelʼda loyihangiz → **Logs** bölimi.

## Fayllar tuzilişi (qiziqqanlar uçun)

```
public/index.html     — sayt (fan tanlaş, test, AI izohi)
api/index.js          — yagona server funksiyasi: /api/... manzillarni lib/routes/ ga yuboradi
lib/routes/subjects.js — fanlar röyxati
lib/routes/questions.js — savollar (töğri javobsiz)
lib/routes/check.js   — javobni tekşiriş + AI izohi
lib/routes/ask.js     — AI yordamçi
lib/routes/config.js  — saytga Telegram bot manzilini beradi
lib/routes/telegram.js — Telegram bot
lib/routes/setup.js   — botni saytga ulaş
lib/routes/admin.js   — boşqaruv sahifasi (parol bilan)
lib/routes/task.js    — topşiriqni saytda bajariş
lib/routes/cron.js    — har kungi eslatma va hisobot
lib/routes/staff.js   — rahbariyat va metodist kabinetlari
lib/routes/me.js      — öqituvçi: röyxatdan ötiş, kiriş, natijalar
public/staff.js       — xodimlar kabineti sahifalari
lib/db.js, lib/tasks.js — maʼlumotlar bazasi va topşiriqlar
public/admin.js       — boşqaruv va topşiriq sahifalari
lib/ai.js             — AI bilan işlaş (Claude)
data/questions.json   — savollar bazasi
```

## 14-bosqiç: imtihon oynasi, test masʼuli, Word/PDF yuklaş

- Yangi imtihon oynasi (kompyuter va telefon): taymer, javoblar varaqasi, «Töxtatiş», «Eʼtiroz».
- Attestatsiya tartibi: 35 ta fan, 5 ta kasb standarti, 10 ta pedagogika-psixologiya, bloklar aralaşmaydi.
- «Test masʼuli» roli (Xodimlar → Vazifasi): savollarni u yuklaydi va tahrirlaydi, test topşiriqlarini u beradi. Metodist faqat vazifa, yordam va javoblar bilan şuğullanadi.
  Eski holatni qaytariş uçun Vercel env: `METODIST_EDITS_BANK=1`, `METODIST_GIVES_TESTS=1`.
- Savollarni yuklaş: Xodim kabineti → Test bazasi → «Word yoki PDF fayldan savollar yuklaş». Avval körib çiqiş oynasi çiqadi, töğri javob belgilanmagan savollar qizil bilan körsatiladi. Excel yuklaş olib taşlandi. Skanerlangan (rasm) PDF öqilmaydi.
- Parolni tiklaş: «Parolni unutdingizmi?» → Telegram botga kod keladi. 30 kunda 3 martagaça. Undan keyin bot orqali kiriş yoki administrator admin panelda yangi parol beradi.
- Xodimlarni Excel röyxatdan qöşiş: Admin → Xodimlar → «Excel röyxatdan bir yöla qöşiş». Vaqtinçalik parollar bir marta CSV faylda beriladi.
- 13 ta yangi fan qöşildi (savollari hali yöq).

## 15-bosqiç: jadvalli va rasmli savollar

- Metodistlar savollarni `test-shabloni.docx` shabloni böyiça tayyorlaydi (saytda: Test bazasi → «Word shablon», yoki `/test-shabloni.docx`). Shablondagi «NAMUNA» qismi yuklanmaydi, faqat «TEST SAVOLLARI» dan keyingi savollar olinadi.
- Savol içidagi jadval, rasm (PNG/JPG), rasm osti yozuvi va qalin sözlar saytga köçiriladi. Rasmlar yuklaşdan oldin brauzerning özida kiçraytiriladi.
- Töğri javob: har savol ostida «Javob: B» yoki fayl oxirida «Savol № | Javob» jadvali.
- Bitta faylning hajmi rasmlar kiçraytirilgandan keyin 3 MB gaça. Rasmli savollar köp bölsa, faylni 2–3 qismga böling.
- Bot rasmli savolda «rasm saytda» deb yozadi. Test bazasini Wordda yuklab olganda jadval va rasmlar ham çiqadi.
