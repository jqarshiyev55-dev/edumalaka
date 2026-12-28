/* Edumalaka: kiriş va kabinet, mavzular zinapoyasi, haftalik sinov, savol-javob, test bazasi */

/* ---------------- Telegram orqali kiriş ---------------- */
const LOGIN_KEY = "edumalaka_login";
const PASS_PCT = 70;      // mavzu ötiş foizi
const ATT_PASS = 55;      // attestatsiya ötiş bali (100 ballik)
let ME = null;            // { token, teacher, results, questions }

async function loadMe() {
  const token = localStorage.getItem(LOGIN_KEY);
  if (!token) { ME = null; return; }
  try {
    const res = await fetch("/api/me", { headers: { "x-login": token } });
    if (res.status === 401) { localStorage.removeItem(LOGIN_KEY); ME = null; return; }
    if (!res.ok) return;
    ME = { token, ...(await res.json()) };
  } catch { /* internet yöq: keyinroq */ }
  setMeButton();
}
// Sarlavhadagi kiriş tugmalari: kim kirgan bölsa (xodim, administrator yoki öqituvçi), şuni körsatadi
function whoSignedIn() {
  if (localStorage.getItem("edumalaka_staff")) {
    let me = {};
    try { me = JSON.parse(localStorage.getItem("edumalaka_staff_me") || "{}"); } catch {}
    return { href: "#/xodim", name: me.full_name || "Xodimlar kabineti", role: me.roleName || "", kind: me.role || (me.roleName === "Rahbariyat" ? "rahbar" : "metodist") };
  }
  if (sessionStorage.getItem("edumalaka_admin")) return { href: "#/admin", name: "Admin panel", role: "", kind: "admin" };
  if (ME) return { href: "#/kabinet", name: ME.teacher.name, role: "", kind: "teacher" };
  return null;
}
function shortName(n) { return String(n || "").split(" ").slice(0, 2).join(" "); }
function logoutAll() {
  localStorage.removeItem("edumalaka_staff");
  localStorage.removeItem("edumalaka_staff_me");
  sessionStorage.removeItem("edumalaka_admin");
  localStorage.removeItem(LOGIN_KEY);
  ME = null;
  if (typeof stf !== "undefined") stf = { me: null, list: null, filter: { subject: "", tuman: "", state: "", text: "" } };
  setMeButton();
  location.hash = "#/";
}
// Yuqori menyu: xodimlar öz işiga kerakli bölimlarni köradi, öqituvçi va mehmon — imtihon bölimlarini
const NAV_TEACHER = [["#/attestatsiya", "Attestatsiya"], ["#/sertifikat", "Milliy sertifikat"], ["#/mavzular", "Mavzular"], ["#/baza", "Test bazasi"], ["#/savol-javob", "Savol-javob"], ["#/natijalar", "Natijalarim"], ["#/ai", "AI yordamçi"]];
const NAV_STAFF = {
  metodist: [["#/xodim", "Umumiy holat"], ["#/xodim/oqituvchilar", "Öqituvçilarim"], ["#/xodim/topshiriqlar", "Topşiriqlar"], ["#/xodim/savollar", "Savollar"], ["#/xodim/xabarlar", "Xabarlar"]],
  baza: [["#/xodim", "Umumiy holat"], ["#/xodim/baza", "Test bazasi"], ["#/xodim/etirozlar", "Eʼtirozlar"], ["#/xodim/topshiriqlar", "Topşiriqlar"], ["#/xodim/oqituvchilar", "Öqituvçilar"]],
  rahbar: [["#/xodim", "Umumiy holat"], ["#/xodim/oqituvchilar", "Öqituvçilar"], ["#/xodim/topshiriqlar", "Topşiriqlar"], ["#/xodim/xabarlar", "Xabarlar"], ["#/xodim/royxat", "Röyxatdan ötmaganlar"]],
  admin: [["#/admin", "Admin panel"], ["#/xodim", "Umumiy holat"], ["#/xodim/oqituvchilar", "Öqituvçilar"], ["#/xodim/topshiriqlar", "Topşiriqlar"], ["#/xodim/baza", "Test bazasi"], ["#/xodim/etirozlar", "Eʼtirozlar"], ["#/xodim/savollar", "Savollar"], ["#/xodim/xabarlar", "Xabarlar"]],
};
function setNav(kind) {
  const box = document.getElementById("navLinks");
  if (!box) return;
  const items = NAV_STAFF[kind] || NAV_TEACHER;
  box.innerHTML = items.map(([h, t]) => `<a href="${h}" data-route="${h.slice(2).split("/")[0]}">${t}</a>`).join("");
  markNav();
}
function markNav() {
  const h = location.hash || "#/";
  const links = [...document.querySelectorAll("#navLinks a")];
  const best = links.filter(a => h === a.getAttribute("href") || h.startsWith(a.getAttribute("href") + "/")).sort((a, b) => b.getAttribute("href").length - a.getAttribute("href").length)[0];
  links.forEach(a => a.classList.toggle("active", a === best || (!best && a.dataset.route === (h.split("/")[1] === "mavzu" ? "mavzular" : h.split("/")[1]))));
}
function setMeButton() {
  const w = whoSignedIn();
  setNav(w ? w.kind : null);
  const box = document.getElementById("auth");
  if (box) box.innerHTML = w
    ? `<a class="tg-btn" href="${w.href}" title="${esc(w.role)}">${esc(shortName(w.name))}</a><button class="login-link out-btn" onclick="logoutAll()">Çiqiş</button>`
    : `<a class="login-link" href="#/kirish">Kiriş</a><a class="tg-btn reg-btn" href="#/royxat">Röyxatdan ötiş</a>`;
  const mob = document.getElementById("navAuth");
  if (mob) mob.innerHTML = w
    ? `<a href="${w.href}">${esc(w.href === "#/kabinet" ? "Kabinetim" : shortName(w.name))}</a><a href="#/" onclick="event.preventDefault(); logoutAll()">Çiqiş</a>`
    : `<a href="#/royxat" data-route="royxat">Röyxatdan ötiş</a><a href="#/kirish" data-route="kirish">Kiriş</a>`;
}
async function meApi(action, body) {
  const res = await fetch("/api/me?action=" + action, { method: "POST", headers: { "Content-Type": "application/json", "x-login": ME.token }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
  return data;
}

async function pageLogin(token) {
  if (!token) return pageSignin();
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Kirilmoqda...</p></div></div>';
  localStorage.setItem(LOGIN_KEY, token || "");
  await loadMe();
  if (ME) {
    // Kirişdan oldin şu brauzerda işlangan natijalarni ham hisobga qöşamiz
    const local = loadLocalResults();
    if (local.length) {
      for (const r of local.slice().reverse()) { try { await meApi("result", r); } catch { break; } }
      localStorage.removeItem("edumalaka_results");
      await loadMe();
    }
    history.replaceState(null, "", "#/kabinet");
    return router();
  }
  app.innerHTML = `<div class="page"><div class="wrap"><div class="empty"><h3>Kiriş havolasi işlamadi</h3>
    <p>Botga /kirish deb yozing va yangi havolani oçing.</p><a class="btn btn-firuza" data-tg href="#/" target="_blank" rel="noopener">Botni oçiş</a></div></div></div>`;
  setBotLinks();
}

function loginInvite(text) {
  return `<div class="invite">
    <div><b>Röyxatdan öting yoki kiring</b><p>${text || "Natijalaringiz, mavzular böyiça yutuqlaringiz va savollaringiz istalgan telefon yoki kompyuterda saqlanib turadi."}</p></div>
    <p class="note">Röyxatdan ötiş bir daqiqa oladi: F.I.Ş, tuman, maktab, fan, login va parol. Telegram botimizda röyxatdan ötgan bölsangiz, botdagi «🌐 Saytga kiriş» tugmasini bosing.</p>
    <div class="invite-btns"><a class="btn btn-firuza" href="#/royxat">Röyxatdan ötiş</a><a class="btn btn-line" href="#/kirish">Kiriş</a></div>
  </div>`;
}

/* ---------------- Saytda röyxatdan ötiş va kiriş ---------------- */
async function finishSignin(token) {
  localStorage.setItem(LOGIN_KEY, token);
  await loadMe();
  const local = loadLocalResults();
  if (ME && local.length) {
    for (const r of local.slice().reverse()) { try { await meApi("result", r); } catch { break; } }
    localStorage.removeItem("edumalaka_results");
    await loadMe();
  }
  location.hash = "#/kabinet";
}
async function authPost(action, f) {
  const msg = f.querySelector(".form-msg");
  msg.className = "form-msg note"; msg.textContent = "Tekşirilmoqda…";
  try {
    const res = await fetch("/api/me?action=" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Xatolik");
    await finishSignin(d.token);
  } catch (e) { msg.className = "form-msg error"; msg.textContent = e.message; }
}
function pageRegister() {
  if (ME) { location.hash = "#/kabinet"; return; }
  app.innerHTML = `<div class="page"><div class="wrap"><div class="permit" style="max-width:640px;margin:0 auto">
    <h1>Röyxatdan ötiş</h1>
    <p class="note">Röyxatdan ötgaç, faningiz böyiça metodist sizga biriktiriladi. Natijalaringiz hisobingizda saqlanadi.</p>
    <form onsubmit="event.preventDefault(); authPost('register', this)" class="auth-form">
      <div class="field"><label for="rn">Familiya, ism, şarif</label><input id="rn" name="full_name" required maxlength="120" autocomplete="name" placeholder="Karimova Dilnoza Rustamovna"></div>
      <div class="adm-grid">
        <div class="field"><label for="rt">Tuman (şahar)</label><input id="rt" name="tuman" required maxlength="120" placeholder="Çilonzor tumani"></div>
        <div class="field"><label for="rm">Maktab</label><input id="rm" name="maktab" required maxlength="120" placeholder="45-maktab"></div>
      </div>
      <div class="field"><label for="rs">Dars berayotgan faningiz</label><select id="rs" name="subject" required><option value="">Tanlang</option>${SUBJECTS.filter(s => !COMMON.includes(s.key)).map(s => `<option value="${s.key}">${esc(s.name)}</option>`).join("")}</select></div>
      <div class="adm-grid">
        <div class="field"><label for="rl">Login</label><input id="rl" name="login" required minlength="3" maxlength="30" pattern="[A-Za-z0-9._-]{3,30}" autocapitalize="none" autocomplete="username" placeholder="karimova45"></div>
        <div class="field"><label for="rp">Parol (kamida 6 belgi)</label><input id="rp" name="password" type="password" required minlength="6" autocomplete="new-password"></div>
      </div>
      <p class="note">Login lotin harflari va raqamlardan iborat bölsin. Login va parolni yozib qöying.</p>
      <p class="form-msg"></p>
      <button class="btn btn-firuza">Röyxatdan ötiş</button>
    </form>
    <p class="note">Hisobingiz bormi? <a href="#/kirish">Kiriş</a></p>
  </div></div></div>`;
}
function pageSignin() {
  if (ME) { location.hash = "#/kabinet"; return; }
  app.innerHTML = `<div class="page"><div class="wrap"><div class="permit" style="max-width:520px;margin:0 auto">
    <h1>Kiriş</h1>
    <form onsubmit="event.preventDefault(); authPost('signin', this)" class="auth-form">
      <div class="field"><label for="ll">Login</label><input id="ll" name="login" required autocapitalize="none" autocomplete="username"></div>
      <div class="field"><label for="lp">Parol</label><input id="lp" name="password" type="password" required autocomplete="current-password"></div>
      <p class="form-msg"></p>
      <button class="btn btn-firuza">Kiriş</button>
    </form>
    <p class="note">Hisobingiz yöqmi? <a href="#/royxat">Röyxatdan öting</a>. Telegram botda röyxatdan ötgan bölsangiz, botdagi «🌐 Saytga kiriş» tugmasini bosing.</p>
    <p><a href="#/parol-tiklash">Parolni unutdingizmi?</a></p>
    <p class="note">Rahbariyat va metodistlar: <a href="#/xodim">xodimlar kabineti</a>.</p>
  </div></div></div>`;
}
/* ---------------- Parolni tiklaş: 3 martagaça Telegram kodi bilan, keyin metodist orqali ---------------- */
let resetLogin = "";
function pageReset() {
  if (ME) { location.hash = "#/kabinet"; return; }
  app.innerHTML = `<div class="page"><div class="wrap"><div class="permit" style="max-width:520px;margin:0 auto" id="rst">
    <h1>Parolni tiklaş</h1>
    <p class="note">Loginingizni yozing: Telegram botingizga bir martalik kod yuboramiz. 30 kun içida parolni özingiz 3 martagaça tiklay olasiz.</p>
    <form onsubmit="event.preventDefault(); resetStart(this)" class="auth-form">
      <div class="field"><label for="rl">Login</label><input id="rl" name="login" required autocapitalize="none" autocomplete="username" value="${esc(resetLogin)}"></div>
      <p class="form-msg"></p>
      <button class="btn btn-firuza">Kod oliş</button>
    </form>
    <p class="note"><a href="#/kirish">Kiriş sahifasiga qaytiş</a></p>
  </div></div></div>`;
}
async function resetPost(action, body) {
  const res = await fetch("/api/me?action=" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Xatolik");
  return d;
}
function adminCard(d) {
  const why = d.reason === "limit" ? `Siz parolni 30 kun içida 3 marta özingiz tiklagansiz. Keyingi tiklaş ${esc(fmtDayStr(d.until))} dan keyin mumkin böladi.`
    : d.reason === "no_telegram" ? "Hisobingizga Telegram bot ulanmagan, şuning uçun kod yubora olmaymiz."
    : "Telegram botga kod yuborib bölmadi. Botni oçib /start bosing va qayta urinib köring.";
  return `<h1>Parolni tiklab bölmadi</h1><p>${why}</p>
    <div class="reset-ways">
      ${d.telegram ? `<div><b>Eng tez yöl: Telegram orqali kiriş</b><p>Botni oçing va «🌐 Saytga kiriş» tugmasini bosing. Parolsiz kirasiz, keyin «Kabinetim» sahifasida yangi parol qöyasiz.</p><a class="btn btn-firuza" data-tg href="#/" target="_blank" rel="noopener">Botni oçiş</a></div>` : ""}
      <div><b>Administrator yordami</b><p>Pedagogik mahorat markazi administratoriga loginingizni ayting. U admin panelda sizga yangi parol beradi.</p></div>
    </div>
    <p class="note"><a href="#/kirish">Kiriş sahifasiga qaytiş</a></p>`;
}
async function resetStart(f) {
  const msg = f.querySelector(".form-msg");
  resetLogin = f.login.value.trim();
  msg.className = "form-msg note"; msg.textContent = "Tekşirilmoqda…";
  try {
    const d = await resetPost("reset_start", { login: resetLogin });
    const box = document.getElementById("rst");
    if (d.method === "admin") { box.innerHTML = adminCard(d); setBotLinks(); return; }
    box.innerHTML = `<h1>Kodni kiriting</h1>
      <p>Telegram botga 6 xonali kod yuborildi. U 10 daqiqa amal qiladi. 30 kun içida yana ${d.left} marta tiklay olasiz (şu safar bilan).</p>
      <form onsubmit="event.preventDefault(); resetFinish(this)" class="auth-form">
        <div class="field"><label for="rc">Kod</label><input id="rc" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></div>
        <div class="field"><label for="rp">Yangi parol (kamida 6 belgi)</label><input id="rp" name="password" type="password" required minlength="6" autocomplete="new-password"></div>
        <p class="form-msg"></p>
        <button class="btn btn-firuza">Parolni saqlaş va kiriş</button>
      </form>
      <p class="note">Kod kelmadimi? <a href="#/parol-tiklash" onclick="setTimeout(pageReset)">Qaytadan söraş</a></p>`;
  } catch (e) { msg.className = "form-msg error"; msg.textContent = e.message; }
}
async function resetFinish(f) {
  const msg = f.querySelector(".form-msg");
  msg.className = "form-msg note"; msg.textContent = "Saqlanmoqda…";
  try {
    const d = await resetPost("reset_finish", { login: resetLogin, code: f.code.value, password: f.password.value });
    await finishSignin(d.token);
  } catch (e) { msg.className = "form-msg error"; msg.textContent = e.message; }
}

async function setSitePassword(f) {
  const msg = f.querySelector(".form-msg");
  try { await meApi("set_password", Object.fromEntries(new FormData(f))); ME.teacher.login = f.login.value.toLowerCase(); msg.className = "form-msg verdict ok"; msg.textContent = "✅ Saqlandi. Endi saytga login va parol bilan ham kira olasiz."; }
  catch (e) { msg.className = "form-msg error"; msg.textContent = e.message; }
}

/* ---------------- Natijalar: kirgan bölsa serverda, aks holda brauzerda ---------------- */
function loadLocalResults() { try { return JSON.parse(localStorage.getItem("edumalaka_results") || "[]"); } catch { return []; } }
function loadResults() { return ME ? ME.results : loadLocalResults(); }
function saveResult(r) {
  if (ME) {
    ME.results.unshift(r);
    meApi("result", r).then(d => Object.assign(r, d.result)).catch(() => {});
    return;
  }
  const all = loadLocalResults(); all.unshift(r);
  localStorage.setItem("edumalaka_results", JSON.stringify(all.slice(0, 300)));
}
function findPrev(r) {
  return loadResults().find(x => x.mode === r.mode && x.subject === r.subject && (x.topic || null) === (r.topic || null)) || null;
}
const pctOf = (r) => Math.round((r.score / r.total) * 100);

// Oldingi urinişi bilan soliştiriş bloki (natija sahifasida)
function compareHTML() {
  const p = run.prev;
  if (!p) return `<div class="compare first"><b>Birinçi uriniş.</b> Keyingi safar natijangiz şu bilan soliştiriladi.</div>`;
  const now = Math.round((run.score / run.questions.length) * 100), was = pctOf(p);
  const d = now - was;
  return `<div class="compare ${d > 0 ? "up" : d < 0 ? "down" : ""}">
    <div><span>Oldingi uriniş, ${fmtDate(p.date)}</span><b>${was} ball</b></div>
    <div class="arrow" aria-hidden="true">${d > 0 ? "▲" : d < 0 ? "▼" : "="}</div>
    <div><span>Hozir</span><b>${now} ball</b></div>
    <p>${d > 0 ? `+${d} ball ösiş. Zör!` : d < 0 ? `${d} ball. Xatolar tahlilini körib, zaif mavzularni takrorlang.` : "Natija özgarmadi."}</p>
  </div>`;
}

/* ---------------- Haftalik sinov va ball grafigi ---------------- */
function weekKey(ts) {
  const d = new Date(ts); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // duşanba
  return d.getTime();
}
// Har haftaning birinçi töliq attestatsiya simulyatsiyasi = haftalik sinov
function weeklySeries(results) {
  const byWeek = new Map();
  (results || loadResults()).filter(r => r.mode === "att").slice().sort((a, b) => a.date - b.date)
    .forEach(r => { const k = weekKey(r.date); if (!byWeek.has(k)) byWeek.set(k, r); });
  return [...byWeek.entries()].map(([week, r]) => ({ week, r, ball: pctOf(r) }));
}
function weeklyStatus() {
  const s = weeklySeries();
  const cur = s.find(x => x.week === weekKey(Date.now()));
  const prev = s.filter(x => x.week < weekKey(Date.now())).pop();
  return { cur, prev, series: s };
}
function weeklyCard() {
  const { cur, prev } = weeklyStatus();
  return `<div class="weekly ${cur ? "done" : ""}">
    <div><b>Haftalik sinov imtihoni</b>
    <p>${cur ? `Bu hafta topşirildi: <b>${cur.ball} ball</b>${prev ? `, ötgan hafta ${prev.ball} ball (${cur.ball - prev.ball >= 0 ? "+" : ""}${cur.ball - prev.ball})` : ""}. Keyingi sinov duşanbadan.`
      : `Bu hafta hali topşirilmagan.${prev ? ` Ötgan hafta: ${prev.ball} ball.` : ""} Haftaning birinçi töliq attestatsiya simulyatsiyasi haftalik sinov hisoblanadi.`}</p></div>
    ${cur ? "" : `<a class="btn btn-firuza" href="#/attestatsiya">Topşiriş</a>`}
  </div>`;
}
function weeklyChart(results) {
  const s = (results ? weeklySeries(results) : weeklyStatus().series).slice(-12);
  if (!s.length) return `<p class="note">Grafik birinçi attestatsiya simulyatsiyasidan keyin paydo böladi.</p>`;
  const W = 640, H = 240, L = 36, R = 34, T = 18, B = 34;
  const x = (i) => s.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (s.length - 1);
  const y = (v) => T + ((100 - v) * (H - T - B)) / 100;
  const pts = s.map((p, i) => `${x(i)},${y(p.ball)}`).join(" ");
  return `<figure class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Haftalik sinov ballari">
    ${[0, 25, 50, 75, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("")}
    <line x1="${L}" x2="${W - R}" y1="${y(ATT_PASS)}" y2="${y(ATT_PASS)}" class="pass"/><text x="${L + 6}" y="${y(ATT_PASS) + 16}" text-anchor="start" class="pass-t">ötiş bali ${ATT_PASS}</text>
    <polyline points="${pts}" class="line"/>
    ${s.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.ball)}" r="5" class="${p.ball >= ATT_PASS ? "ok" : "low"}"/><text x="${x(i)}" y="${y(p.ball) - 11}" text-anchor="middle" class="val">${p.ball}</text><text x="${x(i)}" y="${H - 10}" text-anchor="middle">${i + 1}-hafta</text>`).join("")}
  </svg><figcaption>Har hafta birinçi töliq attestatsiya simulyatsiyasi natijasi, 100 ballik tizimda.</figcaption></figure>`;
}

/* ---------------- Mavzular zinapoyasi ---------------- */
function topicState(subj, idx) {
  const s = subjectByKey(subj);
  const t = s.topics[idx];
  const list = loadResults().filter(r => r.mode === "topic" && r.subject === subj && r.topic === t.name); // yangisi birinçi
  const passed = list.some(r => pctOf(r) >= PASS_PCT);
  let fails = 0;
  for (const r of list) { if (pctOf(r) >= PASS_PCT) break; fails++; }
  const best = list.length ? Math.max(...list.map(pctOf)) : null;
  const open = idx === 0 || passed || topicPassed(subj, idx - 1);
  return { t, list, passed, fails, best, open };
}
function topicPassed(subj, idx) {
  const t = subjectByKey(subj).topics[idx];
  return loadResults().some(r => r.mode === "topic" && r.subject === subj && r.topic === t.name && pctOf(r) >= PASS_PCT);
}
function subjectProgress(subj) {
  const s = subjectByKey(subj);
  return { done: s.topics.filter((_, i) => topicPassed(subj, i)).length, total: s.topics.length };
}

function pageTopics(subj) {
  if (!subj || !subjectByKey(subj)) {
    app.innerHTML = `<div class="page"><div class="wrap">
      <div class="page-title"><h1>Mavzular böyiça tayyorgarlik</h1><p>Har fan mavzularga bölingan. Mavzu testidan ${PASS_PCT}% olsangiz, keyingi mavzu oçiladi. Şunda bilim yarim-yorti qolib ketmaydi.</p></div>
      ${ME ? "" : loginInvite("Kirsangiz, yutuqlaringiz istalgan qurilmada saqlanadi. Kirmasangiz ham işlaydi: natijalar şu brauzerda qoladi.")}
      <div class="subjects">${SUBJECTS.map(s => { const p = subjectProgress(s.key); return `
        <a class="subject" href="#/mavzular/${s.key}">
          <span class="icon" aria-hidden="true">${s.icon}</span><span class="name">${esc(s.name)}</span>
          <span class="count">${p.total ? `${p.done} / ${p.total} mavzu ötilgan` : "savollar tez orada"}</span>
          <span class="mini-bar"><i style="width:${p.total ? (p.done * 100) / p.total : 0}%"></i></span>
        </a>`; }).join("")}</div>
      <div class="start-row"><a class="btn btn-line" href="#/testlar">Aralaş maşq (barça mavzulardan)</a></div>
    </div></div>`;
    return setBotLinks();
  }
  const s = subjectByKey(subj);
  const p = subjectProgress(subj);
  app.innerHTML = `<div class="page"><div class="wrap">
    <p><a href="#/mavzular">← Barça fanlar</a></p>
    <div class="page-title"><h1>${s.icon} ${esc(s.name)}</h1><p>${p.done} / ${p.total} mavzu ötilgan. Har mavzuda avval izohlarni öqing, keyin testni topşiring.</p></div>
    <ol class="ladder">${s.topics.map((t, i) => {
      const st = topicState(subj, i);
      const cls = st.passed ? "passed" : st.open ? "open" : "locked";
      const status = st.passed ? `✅ Ötilgan, eng yaxşi natija ${st.best}%`
        : st.open ? (st.best === null ? "Oçiq" : `Eng yaxşi natija ${st.best}%, ${PASS_PCT}% kerak`)
        : `🔒 Avval «${esc(s.topics[i - 1].name)}» mavzusidan ${PASS_PCT}% oling`;
      return `<li class="${cls}">
        <span class="step" aria-hidden="true">${st.passed ? "✓" : i + 1}</span>
        <div class="body"><b>${esc(t.name)}</b><span class="note">${status}. ${t.count} ta savol${t.count < 5 ? " (bank töldirilmoqda)" : ""}</span>
          ${st.open && st.fails >= 2 ? `<span class="warn">Ketma-ket ${st.fails} marta ötilmadi: avval mavzu izohlarini qayta öqing</span>` : ""}</div>
        <div class="acts">${st.open ? `
          <a class="btn btn-line" href="#/mavzu/${subj}/${i}">Izohlar</a>
          ${st.fails >= 2 ? "" : `<button class="btn btn-firuza" onclick="startTopic('${subj}', ${i})">${st.list.length ? "Qayta topşiriş" : "Test"}</button>`}` : ""}</div>
      </li>`;
    }).join("")}</ol>
  </div></div>`;
}

async function pageTopicStudy(subj, idx) {
  const s = subjectByKey(subj);
  idx = Number(idx);
  if (!s || !s.topics[idx]) return pageTopics();
  const st = topicState(subj, idx);
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Mavzu yuklanmoqda...</p></div></div>';
  let data;
  try { data = await api(`/api/bank?subject=${subj}&topic=${encodeURIComponent(st.t.name)}`); }
  catch { app.innerHTML = '<div class="page"><div class="wrap"><p class="error">Yuklab bölmadi. Internetni tekşiring.</p></div></div>'; return; }
  sessionStorage.setItem("study_seen:" + subj + ":" + st.t.name, "1");
  app.innerHTML = `<div class="page"><div class="wrap" style="max-width:860px">
    <p><a href="#/mavzular/${subj}">← ${esc(s.name)}: mavzular</a></p>
    <div class="page-title"><h1>${esc(st.t.name)}</h1><p>Mavzu darslari keyinroq qöşiladi. Hozirça mavzu savollarini töğri javoblari bilan öqing va tuşunmaganingizga AI izohini oçing.</p></div>
    ${st.fails >= 2 ? `<div class="weekly"><div><b>Mavzuni qayta öqing</b><p>Bu mavzu ketma-ket ${st.fails} marta ötilmadi. Har bir savolni izohi bilan körib çiqing. Tuşunmagan joyingizni metodistdan söğang.</p></div><a class="btn btn-line" href="#/savol-javob" onclick="prefillAsk('${subj}', ${idx})">Metodistga savol</a></div>` : ""}
    <div class="review">${data.questions.map((x, k) => `<div class="review-item">
      <p class="q-text">${k + 1}. ${esc(x.q)}</p>${qImg(x)}
      <ul class="opts-study">${x.options.map((o, j) => `<li class="${j === x.answer ? "right" : ""}">${LETTERS[j]}) ${esc(o)}${j === x.answer ? " ✔" : ""}</li>`).join("")}</ul>
      <div id="st-${k}"><button class="btn btn-line" onclick="studyExplain('${subj}', ${x.id}, ${x.answer}, ${k})">AI izohi</button></div>
    </div>`).join("")}</div>
    <div class="start-row">
      ${st.open ? `<button class="btn btn-firuza" onclick="startTopic('${subj}', ${idx}, true)">Mavzu testini topşiriş</button>` : `<span class="note">🔒 Test oldingi mavzudan ötgandan keyin oçiladi.</span>`}
      <a class="btn btn-line" href="#/savol-javob" onclick="prefillAsk('${subj}', ${idx})">Metodistga savol beriş</a>
    </div>
  </div></div>`;
}
async function studyExplain(subj, id, answer, k) {
  const box = document.getElementById("st-" + k);
  box.innerHTML = '<p class="loading">AI izoh yozmoqda...</p>';
  try { const r = await api("/api/check", { subject: subj, index: id, choice: answer }); box.innerHTML = `<div class="ai"><span class="who">AI izohi</span>${esc(r.explanation)}</div>`; }
  catch { box.innerHTML = '<p class="error">Izohni olib bölmadi.</p>'; }
}

async function startTopic(subj, idx, fromStudy) {
  const s = subjectByKey(subj), st = topicState(subj, idx);
  if (!st.open) return;
  if (st.fails >= 2 && !fromStudy) { location.hash = `#/mavzu/${subj}/${idx}`; return; }
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Savollar yuklanmoqda...</p></div></div>';
  try {
    const data = await api(`/api/questions?subject=${subj}&topic=${encodeURIComponent(st.t.name)}&count=10`);
    const questions = data.questions.map(q => norm(q, subj, 0));
    run = {
      kind: "topic", mode: "topic", subject: s, topic: st.t.name, topicIdx: idx, candidate: ME ? ME.teacher.name : (localStorage.getItem("edumalaka_name") || "Öqituvçi"),
      blocks: [{ title: "Mavzu: " + st.t.name, from: 0, to: questions.length }], questions,
      index: 0, answers: {}, checked: {}, flags: {}, startedAt: Date.now(), timeLeft: questions.length * 90, finished: false,
    };
    location.hash = "#/zal";
    if (location.hash === "#/zal") router();
  } catch {
    app.innerHTML = '<div class="page"><div class="wrap"><p class="error">Savollarni yuklab bölmadi. Internetni tekşirib, qayta urinib köring.</p></div></div>';
  }
}

function topicResult() {
  const { subject: s, topicIdx: idx } = run;
  const pct = Math.round((run.score / run.questions.length) * 100);
  const ok = pct >= PASS_PCT;
  const st = topicState(s.key, idx);
  const next = s.topics[idx + 1];
  let action;
  if (ok) action = next
    ? `<p class="verdict ok">✅ Mavzu özlaştirildi. Keyingi mavzu oçildi: «${esc(next.name)}».</p>
       <div class="rs-actions"><a class="btn btn-firuza" href="#/mavzu/${s.key}/${idx + 1}">Keyingi mavzuga ötiş</a><a class="btn btn-line" href="#/mavzular/${s.key}">Mavzular röyxati</a></div>`
    : `<p class="verdict ok">✅ Tabriklaymiz! ${esc(s.name)} fanining barça mavzulari ötildi. Endi töliq attestatsiya simulyatsiyasida özingizni sinang.</p>
       <div class="rs-actions"><a class="btn btn-firuza" href="#/attestatsiya/${s.key}">Attestatsiya simulyatsiyasi</a></div>`;
  else if (st.fails >= 2) action = `<p class="verdict bad">❌ ${PASS_PCT}% kerak edi. Bu mavzu ketma-ket ${st.fails} marta ötilmadi.</p>
       <div class="stuck"><b>Mavzuni qayta öqing</b><p>Bir joyda qotib qolmaslik uçun avval mavzu izohlarini körib çiqing. Tuşunmagan savolingizni metodistga yozing, javobi boşqa öqituvçilarga ham foydali böladi.</p>
       <div class="rs-actions"><a class="btn btn-firuza" href="#/mavzu/${s.key}/${idx}">Mavzu izohlarini öqiş</a><a class="btn btn-line" href="#/savol-javob" onclick="prefillAsk('${s.key}', ${idx})">Metodistga savol beriş</a></div></div>`;
  else action = `<p class="verdict bad">❌ ${PASS_PCT}% kerak edi. Keyingi mavzu hali yopiq.</p>
       <div class="rs-actions"><button class="btn btn-firuza" onclick="startTopic('${s.key}', ${idx})">Qayta topşiriş</button><a class="btn btn-line" href="#/mavzu/${s.key}/${idx}">Avval izohlarni öqiş</a></div>
       <p class="note">Qayta topşirganda savollar va variantlar aralaştiriladi.</p>`;
  return `<div class="result-sheet">
    <h2>${esc(run.topic)}</h2><p class="sub">${esc(s.name)}, mavzu testi</p>
    <div class="rs-total"><div><div class="big">${pct}%<small> ${run.score} / ${run.questions.length} töğri</small></div></div>${seal()}</div>
    ${compareHTML()}
    ${action}
  </div>`;
}

/* ---------------- Savol-javob (metodist) ---------------- */
let qaFilter = { subject: "", text: "" };
let qaItems = null;
function prefillAsk(subj, idx) {
  const s = subjectByKey(subj);
  sessionStorage.setItem("ask_prefill", JSON.stringify({ subject: subj, topic: s && s.topics[idx] ? s.topics[idx].name : "" }));
}
async function pageQA() {
  const pre = JSON.parse(sessionStorage.getItem("ask_prefill") || "null");
  sessionStorage.removeItem("ask_prefill");
  const mySubj = pre ? pre.subject : ME ? ME.teacher.subject : "";
  app.innerHTML = `<div class="page"><div class="wrap" style="max-width:900px">
    <div class="page-title"><h1>Savol-javob</h1><p>Tuşunmagan mavzu yoki savol böyiça metodistga yozing. Javoblar şu yerda hammaga oçiq turadi, savol beruvçining ismi körsatilmaydi.</p></div>
    ${ME ? `<form class="ask" onsubmit="event.preventDefault(); sendQuestion(this)">
      <div class="adm-grid">
        <div class="field"><label for="qs">Fan</label><select id="qs" name="subject" onchange="fillTopics(this.value)">${SUBJECTS.map(s => `<option value="${s.key}" ${s.key === mySubj ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>
        <div class="field"><label for="qt">Mavzu</label><select id="qt" name="topic"></select></div>
      </div>
      <div class="field"><label for="qq">Savolingiz</label><textarea id="qq" name="text" rows="4" maxlength="1500" required placeholder="Masalan: 12-savolda nega javob B ekanini tuşunmadim..."></textarea></div>
      <p id="qmsg" class="note"></p>
      <button class="btn btn-firuza">Metodistga yuboriş</button>
    </form>
    ${ME.questions.length ? `<p class="label">Mening savollarim</p><div class="qa-list">${ME.questions.map(qaItem).join("")}</div>` : ""}`
    : loginInvite("Savol beriş uçun Telegram orqali kiring: javob kelganda bot sizga xabar beradi. Botda ham «❓ Metodistga savol» tugmasi bor.")}
    <p class="label">Javob berilgan savollar</p>
    <div class="qa-tools"><div class="chips">${[{ key: "", name: "Hammasi" }, ...SUBJECTS].map(s => `<button class="${qaFilter.subject === s.key ? "on" : ""}" onclick="qaFilter.subject='${s.key}'; drawQA()">${esc(s.name)}</button>`).join("")}</div>
      <input type="search" placeholder="Qidiriş..." value="${esc(qaFilter.text)}" oninput="qaFilter.text=this.value; drawQA()" aria-label="Savollardan qidiriş"></div>
    <div id="qa" class="qa-list"><p class="loading">Yuklanmoqda...</p></div>
  </div></div>`;
  setBotLinks();
  if (ME) { fillTopics(document.getElementById("qs").value, pre && pre.topic); }
  try { qaItems = (await api("/api/qa")).items; } catch { qaItems = []; }
  drawQA();
}
function fillTopics(subj, sel) {
  const s = subjectByKey(subj);
  document.getElementById("qt").innerHTML = `<option value="">Umumiy savol</option>` + (s ? s.topics : []).map(t => `<option ${t.name === sel ? "selected" : ""}>${esc(t.name)}</option>`).join("");
}
function qaItem(x) {
  const s = subjectByKey(x.subject);
  return `<details class="qa-item" ${x.answer ? "" : "open"}>
    <summary><span class="note">${s ? esc(s.name) : "Umumiy"}${x.topic ? ", " + esc(x.topic) : ""}</span>${esc(x.question)}</summary>
    ${x.answer ? `<div class="ans"><b>Metodist javobi</b><p>${esc(x.answer).replace(/\n/g, "<br>")}</p></div>` : `<p class="note">⏳ Javob kutilmoqda</p>`}
  </details>`;
}
function drawQA() {
  const box = document.getElementById("qa");
  if (!box || !qaItems) return;
  document.querySelectorAll(".qa-tools .chips button").forEach((b, i) => b.classList.toggle("on", ([""].concat(SUBJECTS.map(s => s.key)))[i] === qaFilter.subject));
  const t = qaFilter.text.trim().toLowerCase();
  const list = qaItems.filter(x => (!qaFilter.subject || x.subject === qaFilter.subject) && (!t || (x.question + " " + x.answer + " " + (x.topic || "")).toLowerCase().includes(t)));
  box.innerHTML = list.length ? list.map(qaItem).join("") : `<div class="empty"><p>${qaItems.length ? "Bu tanlov böyiça savol yöq." : "Hali javob berilgan savol yöq. Birinçi savolni siz bering."}</p></div>`;
}
async function sendQuestion(f) {
  const msg = document.getElementById("qmsg");
  msg.className = "note"; msg.textContent = "Yuborilmoqda...";
  try {
    const d = await meApi("ask", Object.fromEntries(new FormData(f)));
    ME.questions.unshift(d.question);
    msg.textContent = "✅ Yuborildi. Javob kelganda bot sizga xabar beradi.";
    f.text.value = "";
    setTimeout(pageQA, 1500);
  } catch (e) { msg.className = "error"; msg.textContent = e.message; }
}

/* ---------------- Test bazasi (yuklab oliş) ---------------- */
function pageBank() {
  app.innerHTML = `<div class="page"><div class="wrap">
    <div class="page-title"><h1>Test bazasi</h1><p>Fan böyiça barça savollarni töğri javoblari bilan yuklab oling, mavzular böyiça öqib çiqing. Keyin imtihon zalida özingizni sinang: savollar va variantlar u yerda aralaştirib beriladi.</p></div>
    <div class="bank">${SUBJECTS.map(s => `<div class="bank-row">
      <span class="icon" aria-hidden="true">${s.icon}</span>
      <div><b>${esc(s.name)}</b><span class="note">${s.count ? `${s.count} ta savol, ${s.topics.length} ta mavzu` : "Savollar hali qöşilmagan"}</span></div>
      ${s.count ? `<a class="btn btn-firuza" href="/api/bank?subject=${s.key}&format=docx" download>Word</a>
      <a class="btn btn-line" href="/api/bank?subject=${s.key}&format=xlsx" download>Excel</a>` : ""}
    </div>`).join("")}</div>
    <p class="note" style="margin-top:16px">Savollar bazasi muntazam töldirib boriladi. Yangi savollar qöşilganda faylni qayta yuklab oling.</p>
    <div class="start-row"><a class="btn btn-line" href="#/mavzular">Mavzular böyiça tayyorlaniş</a><a class="btn btn-line" href="#/attestatsiya">Attestatsiya simulyatsiyasi</a></div>
  </div></div>`;
}

/* ---------------- Kabinet ---------------- */
function pageCabinet() {
  if (!ME) {
    app.innerHTML = `<div class="page"><div class="wrap" style="max-width:820px">
      <div class="page-title"><h1>Kabinet</h1><p>Saytga kiriş uçun parol ham, anketa ham kerak emas: Telegram hisobingiz orqali kirasiz.</p></div>
      ${loginInvite()}
      <p class="note" style="margin-top:14px">Kirmasdan ham testlarni işlaşingiz mumkin, lekin natijalar faqat şu brauzerda saqlanadi.</p>
    </div></div>`;
    return setBotLinks();
  }
  const t = ME.teacher, s = subjectByKey(t.subject);
  const all = loadResults();
  const p = s ? subjectProgress(s.key) : null;
  app.innerHTML = `<div class="page"><div class="wrap">
    <div class="page-title"><h1>${esc(t.name)}</h1><p>${esc(t.tuman)}, ${esc(t.maktab)}${s ? ", " + esc(s.name) : ""}</p></div>
    ${weeklyCard()}
    <div id="vazifalar"></div>
    <div class="stat-row">
      <div><b>${all.length}</b>işlangan test</div>
      <div><b>${p ? `${p.done} / ${p.total}` : "-"}</b>mavzu ötilgan${s ? ` (${esc(s.name)})` : ""}</div>
      <div><b>${ME.questions.filter(q => q.answer).length} / ${ME.questions.length}</b>savolingizga javob</div>
    </div>
    ${t.metodist ? `<p class="note">Metodistingiz: <b>${esc(t.metodist)}</b>${t.metodistInfo && t.metodistInfo.direction ? `, ${esc(t.metodistInfo.direction)}` : ""}${t.metodistInfo && t.metodistInfo.phone ? `, <a href="tel:${esc(t.metodistInfo.phone.replace(/[^0-9+]/g, ""))}">${esc(t.metodistInfo.phone)}</a>` : ""}. Savollaringizga u javob beradi.</p>` : ""}
    ${t.telegram ? "" : `<div class="weekly"><div><b>Telegram botni ulang</b><p>Topşiriqlar, eslatmalar va metodist javoblari Telegramga keladi.</p></div><a class="btn btn-firuza" href="${BOT_URL ? BOT_URL + "?start=link_" + ME.token.replace(".", "_") : "#/kabinet"}" target="_blank" rel="noopener">Botni ulaş</a></div>`}
    ${t.login ? "" : `<form class="ask" onsubmit="event.preventDefault(); setSitePassword(this)"><b>Saytga login va parol qöying</b><p class="note">Botdan tashqari istalgan qurilmadan login-parol bilan kiriş uçun.</p>
      <div class="adm-grid"><div class="field"><label>Login</label><input name="login" required pattern="[A-Za-z0-9._-]{3,30}" autocapitalize="none"></div><div class="field"><label>Parol</label><input name="password" type="password" required minlength="6" autocomplete="new-password"></div></div>
      <p class="form-msg"></p><button class="btn btn-line">Saqlaş</button></form>`}
    <div class="cab-links">
      ${s ? `<a href="#/mavzular/${s.key}"><b>Mavzular</b><span>Keyingi oçiq mavzudan davom eting</span></a>` : ""}
      <a href="#/attestatsiya${s ? "/" + s.key : ""}"><b>Attestatsiya simulyatsiyasi</b><span>Haqiqiy imtihon tartibida</span></a>
      <a href="#/natijalar"><b>Natijalarim va grafik</b><span>Haftama-hafta ösişingiz</span></a>
      <a href="#/baza"><b>Test bazasi</b><span>Word va Excel'da yuklab oliş</span></a>
      <a href="#/savol-javob"><b>Metodistga savol</b><span>Tuşunmagan mavzu böyiça</span></a>
    </div>
    <div class="start-row"><button class="btn btn-line" onclick="logoutAll()">Çiqiş</button></div>
  </div></div>`;
  loadVazifalar();
}


/* ---------- Fayl yuklaş (rasmlar telefonda kiçraytiriladi) ---------- */
const FILE_MAX = 3 * 1024 * 1024;
function readAsDataURL(blob) { return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); }); }
async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; } finally { URL.revokeObjectURL(url); }
}
// headers: {"x-login": ...} yoki {"x-staff": ...}
async function uploadFile(file, headers) {
  const f = await shrinkImage(file);
  if (f.size > FILE_MAX) throw new Error(`«${file.name}» 3 MB dan katta. Kiçikroq fayl tanlang.`);
  const data = await readAsDataURL(f);
  const res = await fetch("/api/files", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify({ name: f.name, data }) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Fayl yuklanmadi");
  return d;
}
function fileSize(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
function fileLinks(files) {
  return (files || []).length ? `<ul class="file-list">${files.map(f => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">${/^image\//.test(f.mime) ? "🖼" : "📄"} ${esc(f.name)}</a> <span class="note">${fileSize(f.size)}</span></li>`).join("")}</ul>` : "";
}
const FILE_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.jpg,.jpeg,.png,.webp,.gif";

/* ---------- Öqituvçi: vazifalar ---------- */
const VZ_STATE = { none: ["Topşirilmagan", ""], submitted: ["Tekşirilmoqda", "st-started"], returned: ["Qayta işlaş kerak", "st-failed"], checked: ["Baholandi", "st-passed"] };
async function loadVazifalar() {
  const box = document.getElementById("vazifalar");
  if (!box || !ME) return;
  try {
    const d = await meGet("vazifalar");
    if (!d.items.length) return;
    box.innerHTML = `<p class="label">Metodist vazifalari</p><div class="table-scroll"><table class="adm-table"><tbody>${d.items.map(v => `<tr class="clickable" onclick="location.hash='#/vazifa/${v.id}'">
      <td><b>${esc(v.title)}</b><br><span class="note">${esc(v.subjectName)}, muddat ${esc(fmtDayStr(v.deadline))}</span></td>
      <td><span class="st ${VZ_STATE[v.state][1]}">${VZ_STATE[v.state][0]}</span>${v.grade !== null && v.state === "checked" ? ` <b>${v.grade}</b>` : ""}</td><td>›</td></tr>`).join("")}</tbody></table></div>`;
  } catch {}
}
function fmtDayStr(s) { const [y, m, d] = String(s).slice(0, 10).split("-"); return `${d}.${m}.${y}`; }
async function meGet(action, extra = "") {
  const res = await fetch("/api/me?action=" + action + extra, { headers: { "x-login": ME.token } });
  const d = await res.json();
  if (!res.ok) throw new Error(d.error || "HTTP " + res.status);
  return d;
}
async function pageVazifa(id) {
  if (!ME) return pageSignin();
  app.innerHTML = '<div class="page"><div class="wrap" style="max-width:820px"><p class="loading">Yuklanmoqda…</p></div></div>';
  let d;
  try { d = await meGet("vazifa", "&id=" + Number(id)); } catch (e) { app.innerHTML = `<div class="page"><div class="wrap"><p class="error">${esc(e.message)}</p></div></div>`; return; }
  drawVazifa(d);
}
function drawVazifa(d) {
  const t = d.task, s = d.submission;
  const canSend = !s || s.status !== "checked";
  app.innerHTML = `<div class="page"><div class="wrap" style="max-width:820px">
    <p><a href="#/kabinet">‹ Kabinet</a></p>
    <div class="page-title"><h1>${esc(t.title)}</h1><p>${esc(t.subjectName)}${t.metodist ? `, metodist: ${esc(t.metodist)}` : ""}, muddat ${esc(fmtDayStr(t.deadline))}${t.late ? " (muddat ötgan)" : ""}</p></div>
    <div class="paper">
      ${t.body ? `<p class="vz-body">${esc(t.body)}</p>` : ""}
      ${fileLinks(t.files)}
    </div>
    ${s ? `<div class="weekly"><div><b>Sizning javobingiz: ${VZ_STATE[s.status][0]}</b>
      ${s.grade !== null && s.status === "checked" ? `<p>Baho: <b>${s.grade}</b> / 100</p>` : ""}
      ${s.feedback ? `<p>Metodist izohi: ${esc(s.feedback)}</p>` : ""}
      ${s.text ? `<p class="vz-body">${esc(s.text)}</p>` : ""}${fileLinks(s.files)}</div></div>` : ""}
    ${canSend ? `<form class="ask" onsubmit="event.preventDefault(); sendVazifa(this, ${t.id})">
      <b>${s ? "Javobni yangilaş" : "Javob yuboriş"}</b>
      <div class="field"><label>Javob matni</label><textarea name="text" rows="6">${s && s.status !== "checked" ? esc(s.text || "") : ""}</textarea></div>
      <div class="field"><label>Fayl biriktiriş (Word, Excel, PDF yoki rasm, 3 MB gaça, 5 tagaça)</label><input type="file" name="files" multiple accept="${FILE_ACCEPT}"></div>
      <p class="form-msg"></p>
      <button class="btn btn-firuza">Yuboriş</button></form>` : ""}
  </div></div>`;
}
async function sendVazifa(f, id) {
  const msg = f.querySelector(".form-msg"), btn = f.querySelector("button");
  msg.textContent = ""; btn.disabled = true;
  try {
    const ids = [];
    for (const file of [...f.files.files].slice(0, 5)) { msg.textContent = `«${file.name}» yuklanmoqda…`; ids.push((await uploadFile(file, { "x-login": ME.token })).id); }
    msg.textContent = "Yuborilmoqda…";
    const res = await fetch("/api/me?action=vazifa_submit", { method: "POST", headers: { "Content-Type": "application/json", "x-login": ME.token }, body: JSON.stringify({ id, text: f.text.value, files: ids }) });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || "Xatolik");
    drawVazifa(d);
  } catch (e) { msg.textContent = e.message; btn.disabled = false; }
}
