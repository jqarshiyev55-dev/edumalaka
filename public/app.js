/* Edumalaka sayti: sahifalar, testlar, imtihon zali, natijalar, AI yordamçi */

const LETTERS = ["A", "B", "C", "D", "E", "F"];
const PRACTICE_SECONDS = 90; // oddiy imtihon rejimida har savolga
// Simulyatsiya formatlari (taxminiy). Bankda savol kam bölsa, borini oladi.
// Attestatsiya: 2026-yil kuzgi tartib (Vazir buyriği № 334, 04.09.2026 — matbuotdagi bayonlar asosida):
// 1-bosqiç: mutaxassislik fani 35 + kasb standarti 5, 2-bosqiç: pedagogik mahorat 10. Har biri 2 ball, jami 100.
const ATT_MINUTES = { inf: 120, mat: 120, fiz: 120, kim: 120, bio: 120, geo: 90 };
const FORMATS = {
  att: {
    name: "Attestatsiya", route: "attestatsiya", color: "att",
    minutes: (subj) => ATT_MINUTES[subj] || 120,
    blocks: (subj) => [
      { key: subj, n: 35, title: "1-bosqiç. Mutaxassislik fani" },
      { key: "ped", n: 5, title: "1-bosqiç. Kasb standarti" },
      { key: "ped", n: 10, title: "2-bosqiç. Pedagogik mahorat" },
    ],
  },
  ms: {
    name: "Milliy sertifikat", route: "sertifikat", color: "ms",
    minutes: () => 150,
    blocks: (subj) => [{ key: subj, n: 45, title: "Mutaxassislik fani" }],
  },
  topic: { name: "Mavzu testi", color: "att", minutes: () => 15, blocks: () => [] },
};
const MODE_NAMES = { "maşq": "Maşq", imtihon: "Imtihon", att: "Attestatsiya", ms: "Milliy sertifikat", topic: "Mavzu testi" };

const app = document.getElementById("app");
let SUBJECTS = [];
let BOT_URL = null;
let run = null;        // joriy test holati
let timerId = null;
let heroTimer = null;
let chat = [];         // AI yordamçi suhbati
let pick = { subject: null, mode: "maşq", count: 20 };
let simPick = { subject: null };

document.getElementById("year").textContent = new Date().getFullYear();

/* ---------------- Yordamçi funksiyalar ---------------- */
function qImg(q) { return q && q.image && /^\/api\/files\?/.test(q.image) ? `<img class="q-img" src="${esc(q.image)}" alt="Savol rasmi" loading="lazy">` : ""; }
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function toggleMenu(force) {
  const nav = document.getElementById("nav");
  const open = force === undefined ? !nav.classList.contains("open") : force;
  nav.classList.toggle("open", open);
  document.querySelector(".menu-btn").setAttribute("aria-expanded", open);
}
async function api(path, body) {
  const res = await fetch(path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}
function subjectByKey(key) { return SUBJECTS.find(s => s.key === key); }
function examSubjects() { return SUBJECTS.filter(s => s.key !== "ped"); }
function fmtTime(sec) {
  sec = Math.max(0, sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0");
}
function fmtDate(ts) { return new Date(ts).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }); }
function setBotLinks() {
  document.querySelectorAll("[data-tg]").forEach(a => {
    if (BOT_URL) { a.href = BOT_URL; } else { a.removeAttribute("target"); a.href = "#/"; }
  });
}

// Server variantlarni aralaştirib yuboradi: {i: asl raqami, t: matni}.
// Saytda körinadigan örinlar bilan işlaymiz, serverga asl raqamni yuboramiz.
function norm(q, subjectKey, block = 0) {
  return { ...q, subjectKey, block, map: q.options.map(o => o.i), options: q.options.map(o => o.t) };
}
async function checkQ(q, pos, noExplain) {
  const r = await api("/api/check", { subject: q.subjectKey, index: q.id, choice: pos >= 0 ? q.map[pos] : -1, noExplain });
  return { ...r, answer: q.map.indexOf(r.answer) };
}

// Muhr (seal) — girih yulduzli dumaloq belgi
function seal(color = "#C9821A") {
  return `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true">
    <defs><path id="sealc" d="M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0"/></defs>
    <circle cx="50" cy="50" r="47" fill="none" stroke="${color}" stroke-width="2"/>
    <circle cx="50" cy="50" r="27" fill="none" stroke="${color}" stroke-width="1.5"/>
    <text font-size="8.6" fill="${color}" font-family="Onest, sans-serif" font-weight="600" letter-spacing="1.2"><textPath href="#sealc">Edumalaka · imtihon zali · Edumalaka ·</textPath></text>
    <g transform="translate(50 50)" fill="${color}"><rect x="-11" y="-11" width="22" height="22"/><rect x="-11" y="-11" width="22" height="22" transform="rotate(45)"/><circle r="5" fill="#FFFDF8"/></g>
  </svg>`;
}

/* ---------------- Marşrutlaş ---------------- */
function router() {
  clearInterval(timerId);
  clearInterval(heroTimer);
  toggleMenu(false);
  const [route, arg] = location.hash.replace(/^#\/?/, "").split("/");
  document.body.classList.toggle("in-hall", route === "zal" && !!run && !!run.kind && !run.finished);
  markNav();
  window.scrollTo(0, 0);
  if (route === "testlar") return pageTests(arg);
  if (route === "attestatsiya") return pageExam("att", arg);
  if (route === "sertifikat") return pageExam("ms", arg);
  if (route === "natijalar") return pageResults();
  if (route === "ai") return pageAI();
  if (route === "topshiriq") return pageTask(arg);
  if (route === "kirish") return pageLogin(arg);
  if (route === "kabinet") return pageCabinet();
  if (route === "vazifa") return pageVazifa(arg);
  if (route === "royxat") return pageRegister();
  if (route === "xodim") return pageStaff(arg, location.hash.split("/")[3]);
  if (route === "mavzular") return pageTopics(arg);
  if (route === "mavzu") return pageTopicStudy(arg, location.hash.split("/")[3]);
  if (route === "savol-javob") return pageQA();
  if (route === "baza") return pageBank();
  if (route === "admin") return pageAdmin(arg);
  if (route === "test" && run && !run.kind) return renderRun();
  if (route === "zal" && run && run.kind) return run.finished ? renderResult() : renderHall();
  return pageHome();
}
window.addEventListener("hashchange", router);

/* ---------------- Boş sahifa ---------------- */
function pageHome() {
  const total = SUBJECTS.reduce((n, s) => n + s.count, 0);
  // Javoblar varaqasi: qaysi doiraçalar belgilangan
  const filled = [1, 3, 0, 2, 1, 3, 2];
  const rows = filled.map((f, r) => `<div class="sd-row"><span>${r + 1}</span>${LETTERS.slice(0, 4).map((L, k) =>
    `<i class="${k === f ? "on" : ""}" style="${k === f ? `animation-delay:${0.5 + r * 0.28}s` : ""}">${L}</i>`).join("")}</div>`).join("");
  app.innerHTML = `
  <section class="hero">
    <div class="wrap">
      <div>
        <div class="hero-badge"><span class="coin" role="img" aria-label="Surxondaryo viloyati Pedagogik mahorat markazi" style="width:96px;height:96px"><img class="coin-f" src="markaz-logo.webp" width="96" height="96" alt=""><img class="coin-b" src="markaz-logo.webp" width="96" height="96" alt=""></span></div>
        <h1>Attestatsiya va milliy sertifikat imtihoniga haqiqiy şaroitda tayyorlaning</h1>
        <p class="lead">Taymer, savollar paneli va natija varaqasi bilan töliq simulyatsiya. Har bir xatoingizni sunʼiy intellekt özbek tilida tuşuntirib beradi.</p>
        <div class="actions">
          <a class="btn btn-zafaron" href="#/attestatsiya">Attestatsiyani boşlaş</a>
          <a class="btn btn-ghost" href="#/sertifikat">Milliy sertifikat</a>
        </div>
      </div>
      <div class="docs" aria-hidden="true">
        <div class="sheet-doc">
          <div class="sd-head"><span>Javoblar varaqasi</span><span class="clock" id="hero-clock">1:29:45</span></div>
          ${rows}
        </div>
        <div class="cert-doc">
          <div class="cd-title">Natija varaqasi</div>
          <div class="cd-sub">Attestatsiya simulyatsiyasi</div>
          <dl><dt>Nomzod</dt><dd>Siz</dd><dt>Fan</dt><dd>Matematika</dd><dt>Bloklar</dt><dd>Pedagogika + fan</dd></dl>
          <div class="cd-score">86<small> / 100 ball</small></div>
          ${seal()}
        </div>
      </div>
    </div>
  </section>

  <div class="wrap">
    <div class="gates">
      ${gate("att", "Attestatsiya", "Malaka toifasini oliş yoki tasdiqlaş uçun. Pedagogik mahorat va mutaxassislik fani bloklari bilan.")}
      ${gate("ms", "Milliy sertifikat", "Fan böyiça milliy sertifikat imtihoni formatida. Bitta katta blok, uzoq vaqt, çuqur bilim.")}
    </div>
  </div>

  <section class="block">
    <div class="wrap">
      <div class="block-head"><div><h2>Bosqiçma-bosqiç tayyorlov</h2><p>Oddiy test töplami emas: har qadam oldingisiga tayanadi.</p></div></div>
      <ol class="path">
        <li><a href="#/baza"><b>Bazani yuklab oling</b><span>Fan böyiça barça savollar töğri javoblari bilan, Word yoki Excel'da.</span></a></li>
        <li><a href="#/mavzular"><b>Mavzularni ketma-ket öting</b><span>Mavzu testidan ${PASS_PCT}% olmaguncha keyingisi oçilmaydi. Qiynalsangiz, izohlarga va metodistga yönaltiramiz.</span></a></li>
        <li><a href="#/attestatsiya"><b>Haftalik sinovni topşiring</b><span>Haqiqiy attestatsiya tartibida: 50 savol, 100 ball. Natija grafikka tuşadi.</span></a></li>
        <li><a href="#/savol-javob"><b>Metodistdan söğang</b><span>Tuşunmagan savolingizga javob oling, boşqalarning savollarini ham öqing.</span></a></li>
      </ol>
    </div>
  </section>

  <section class="block">
    <div class="wrap">
      <div class="block-head">
        <div><h2>Fanlar böyiça maşq</h2><p>Imtihondan oldin mavzularni mustahkamlang: har javobdan keyin AI izohi çiqadi.</p></div>
        <a class="btn btn-line" href="#/testlar">Barça fanlar</a>
      </div>
      <div class="subjects">
        ${SUBJECTS.map(s => `
          <button class="subject" onclick="location.hash='#/testlar/${s.key}'">
            <span class="icon" aria-hidden="true">${s.icon}</span>
            <span class="name">${esc(s.name)}</span>
            <span class="count">${s.count} ta savol</span>
          </button>`).join("")}
      </div>
    </div>
  </section>

  <section class="block">
    <div class="wrap hall-features">
      <div>
        <h2>Imtihon zali xuddi haqiqiydek</h2>
        <p class="note" style="font-size:17px;margin-top:10px">Simulyatsiya boşlanganda sayt imtihon rejimiga ötadi: ortiqça narsa yöq, faqat savol, vaqt va siz.</p>
        <div class="feature-list">
          <div><span class="ic">⏱</span><span><h3>Taymer</h3><p>Vaqt tugaşi bilan imtihon avtomatik yakunlanadi.</p></span></div>
          <div><span class="ic">🔢</span><span><h3>Savollar paneli</h3><p>Istalgan savolga ötiş, javob berilgan va belgilangan savollarni körib turiş.</p></span></div>
          <div><span class="ic">🚩</span><span><h3>Keyinroq qaytiş uçun belgi</h3><p>Ikkilangan savolni belgilab, oxirida qayta körib çiqing.</p></span></div>
          <div><span class="ic">📜</span><span><h3>Natija varaqasi</h3><p>Bloklar böyiça ball, foiz va zaif mavzular. Çop etiş mumkin.</p></span></div>
        </div>
      </div>
      <div class="mini-hall" aria-hidden="true">
        <div class="mh-top"><span>2-blok. Mutaxassislik fani</span><b>1:12:08</b></div>
        <div class="mh-body">
          <div>
            <p class="mh-q">18. Sinus 30° neçaga teng?</p>
            <div class="mh-opt">A) √3/2</div><div class="mh-opt pick">B) 1/2</div><div class="mh-opt">C) 1</div><div class="mh-opt">D) √2/2</div>
          </div>
          <div class="mh-grid">${Array.from({ length: 25 }, (_, i) => `<span class="${i < 17 ? (i === 6 || i === 11 ? "f" : "a") : ""} ${i === 17 ? "c" : ""}">${i + 1}</span>`).join("")}</div>
        </div>
      </div>
    </div>
  </section>

  <section class="block">
    <div class="wrap">
      <div class="block-head"><div><h2>Imtihondan oldin eslatmalar</h2></div></div>
      <div class="tips">
        <div><h3>Vaqtni taqsimlang</h3><p>Qiyin savolda töxtab qolmang: belgilab qöying va keyin qayting.</p></div>
        <div><h3>Pedagogik blokni unutmang</h3><p>Attestatsiyada u barça fan öqituvçilari uçun umumiy.</p></div>
        <div><h3>Xatolar ustida işlang</h3><p>Natija varaqasidagi zaif mavzularni maşq rejimida takrorlang.</p></div>
        <div><h3>Muntazam yeçing</h3><p>Har kuni bitta qisqa maşq bir martalik uzoq tayyorgarlikdan samaraliroq.</p></div>
      </div>
    </div>
  </section>

  <section class="tg-band">
    <div class="wrap">
      <div><h2>Telefoningizda ham maşq qiling</h2><p>Telegram botimizda xuddi şu savollar bor. Fanni tanlang, tugmalar bilan javob bering, AI izohi şu yerning özida keladi.</p></div>
      <a class="btn" data-tg href="#/" target="_blank" rel="noopener">Botni oçiş</a>
    </div>
  </section>

  <section class="block faq" id="faq">
    <div class="wrap" style="max-width:820px">
      <div class="block-head"><div><h2>Köp beriladigan savollar</h2></div></div>
      <details><summary>Platforma pullikmi?</summary><p>Yöq, hozir barça testlar va AI izohlari bepul. Röyxatdan ötiş ham şart emas.</p></details>
      <details><summary>Simulyatsiya rasmiy imtihon bilan bir xilmi?</summary><p>Format rasmiy imtihonga yaqinlaştirilgan, lekin savollar soni va vaqt taxminiy. Rasmiy talablarni tegişli idoralar saytidan tekşiring.</p></details>
      <details><summary>Natijalarim qayerda saqlanadi?</summary><p>Natijalar şu brauzerning özida saqlanadi va "Natijalarim" böliminda körinadi. Boşqa qurilmada ular körinmaydi.</p></details>
      <details><summary>AI izohiga töliq işonsa böladimi?</summary><p>AI izohlari tuşuniş uçun yordam beradi, lekin baʼzan xato qilişi mumkin. Muhim maʼlumotni darslik yoki rasmiy manbadan tekşiring.</p></details>
      <details><summary>Savollar kim tomonidan tuzilgan?</summary><p>Hozirgi savollar namunaviy. Tez orada fan ustozlari tayyorlagan savollar banki qöşiladi.</p></details>
    </div>
  </section>
  ${partnersRibbon()}`;
  setBotLinks();
  // Javoblar varaqasidagi soat: bir maromda sanaladi
  let t = 1 * 3600 + 29 * 60 + 45;
  heroTimer = setInterval(() => {
    const el = document.getElementById("hero-clock");
    if (!el) return clearInterval(heroTimer);
    el.textContent = fmtTime(--t);
  }, 1000);
}

function gate(kind, title, text) {
  const f = FORMATS[kind];
  const blocks = f.blocks("x");
  const n = blocks.reduce((a, b) => a + b.n, 0);
  return `<div class="gate ${f.color}">
    <h2>${title}</h2>
    <p>${text}</p>
    <div class="facts">
      <div><b>${n}</b>savol</div>
      <div><b>${kind === "att" ? "90–120" : f.minutes()}</b>daqiqa</div>
      <div><b>${n * 2}</b>ball</div>
    </div>
    <a class="btn btn-white" href="#/${f.route}">Simulyatsiyani boşlaş</a>
  </div>`;
}

/* ---------------- Attestatsiya / milliy sertifikat sahifasi ---------------- */
function plannedBlocks(kind, subjKey) {
  const left = {};
  return FORMATS[kind].blocks(subjKey).map(b => {
    if (left[b.key] === undefined) left[b.key] = (subjectByKey(b.key) || { count: 0 }).count;
    const real = Math.min(b.n, left[b.key]);
    left[b.key] -= real;
    return { ...b, real };
  });
}

function pageExam(kind, preselect) {
  const f = FORMATS[kind];
  if (preselect && subjectByKey(preselect)) simPick.subject = preselect;
  if (simPick.subject === "ped") simPick.subject = null;
  const name = ME ? ME.teacher.name : (localStorage.getItem("edumalaka_name") || "");
  const blocks = simPick.subject ? plannedBlocks(kind, simPick.subject) : null;
  const totalQ = blocks ? blocks.reduce((a, b) => a + b.real, 0) : 0;
  const desc = kind === "att"
    ? "Rasmiy tartibga yaqin: 1-bosqiçda mutaxassislik fanidan 35 ta va kasb standartidan 5 ta, 2-bosqiçda pedagogik mahoratdan 10 ta savol. Har töğri javob 2 ball, jami 100 ball, ötiş bali 55."
    : "Fan böyiça bitta katta blok. Savollar köp, vaqt uzoq: bilim bilan birga diqqat va vaqtni boşqariş ham sinaladi.";
  app.innerHTML = `
  <div class="page"><div class="wrap">
    <div class="exam-banner ${f.color}">
      <div><h1 style="font-size:clamp(28px,3.6vw,42px)">${f.name} simulyatsiyasi</h1><p>${desc}</p></div>
      <div class="facts">
        ${FORMATS[kind].blocks("x").map(b => `<div><b>${b.n} ta</b>${esc(b.title.replace(/^\d-bosqiç\. /, ""))}</div>`).join("")}
        <div><b>${f.minutes(simPick.subject)} daq.</b>${kind === "att" ? "fanga qarab 90–120 daqiqa" : "umumiy vaqt"}</div>
        <div><b>2 ball</b>har töğri javob${kind === "att" ? ", ötiş 55" : ""}</div>
      </div>
    </div>

    ${kind === "att" ? weeklyCard() : ""}
    <div class="permit">
      <h2>Imtihonga ruxsatnoma</h2>
      <div class="field">
        <label for="cand">Familiya va ismingiz</label>
        <input id="cand" maxlength="60" value="${esc(name)}" placeholder="Masalan: Karimova Dilnoza" autocomplete="name">
      </div>
      <div>
        <p class="label" style="margin-top:0">Mutaxassislik fani</p>
        <div class="subjects">
          ${examSubjects().map(s => `
            <button class="subject ${simPick.subject === s.key ? "selected" : ""}" aria-pressed="${simPick.subject === s.key}" onclick="rememberName(); simPick.subject='${s.key}'; pageExam('${kind}')">
              <span class="icon" aria-hidden="true">${s.icon}</span>
              <span class="name">${esc(s.name)}</span>
              <span class="count">${s.count} ta savol</span>
            </button>`).join("")}
        </div>
      </div>
      <div class="rules">
        <b>Imtihon qoidalari</b>
        <ul>
          <li>Taymer boşlangandan keyin töxtamaydi. Vaqt tugaganda imtihon özi yakunlanadi.</li>
          <li>Savollar orasida erkin ötiş va javobni özgartiriş mumkin.</li>
          <li>Töğri javoblar va AI izohlari imtihon tugagandan keyin körsatiladi.</li>
          ${blocks && blocks.some(b => b.real < b.n) ? `<li>Hozir bankda savollar kamroq: bu safar ${totalQ} ta savol beriladi.</li>` : ""}
        </ul>
      </div>
      <div class="start-row" style="margin-top:0">
        <button class="btn ${kind === "att" ? "btn-firuza" : "btn-lojuvard"}" ${simPick.subject ? "" : "disabled"} onclick="startSim('${kind}')">Imtihonni boşlaş</button>
        <span class="note">${simPick.subject ? `${esc(subjectByKey(simPick.subject).name)}, ${totalQ} ta savol, ${f.minutes(simPick.subject)} daqiqa` : "Avval fanni tanlang"}</span>
      </div>
    </div>
  </div></div>`;
}

function rememberName() {
  const el = document.getElementById("cand");
  if (el) localStorage.setItem("edumalaka_name", el.value.trim());
}

async function startSim(kind) {
  rememberName();
  const candidate = localStorage.getItem("edumalaka_name") || "Nomzod";
  const f = FORMATS[kind];
  const blocks = plannedBlocks(kind, simPick.subject);
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Imtihon zali tayyorlanmoqda...</p></div></div>';
  try {
    // Bir xil bankdan (masalan, pedagogika) olinadigan bloklar takrorlanmasligi uçun bir marta söraymiz
    const need = {};
    blocks.forEach(b => { need[b.key] = (need[b.key] || 0) + b.n; });
    const keys = Object.keys(need);
    const got = await Promise.all(keys.map(k => api(`/api/questions?subject=${k}&count=${need[k]}`)));
    const pool = {};
    keys.forEach((k, i) => { pool[k] = got[i].questions.slice(); });
    const questions = [];
    const meta = [];
    blocks.forEach((b, bi) => {
      const from = questions.length;
      pool[b.key].splice(0, b.n).forEach(q => questions.push(norm(q, b.key, bi)));
      if (questions.length > from) meta.push({ title: b.title, from, to: questions.length });
    });
    run = {
      kind, mode: kind, subject: subjectByKey(simPick.subject), candidate, blocks: meta, questions,
      index: 0, answers: {}, checked: {}, flags: {}, startedAt: Date.now(),
      timeLeft: f.minutes(simPick.subject) * 60, finished: false,
    };
    location.hash = "#/zal";
    if (location.hash === "#/zal") router();
  } catch {
    app.innerHTML = '<div class="page"><div class="wrap"><p class="error">Savollarni yuklab bölmadi. Internetni tekşirib, qayta urinib köring.</p></div></div>';
  }
}

/* ---------------- Imtihon zali ---------------- */
function blockOf(i) { return run.blocks.findIndex(b => i >= b.from && i < b.to); }

function renderHall() {
  clearInterval(timerId);
  document.body.classList.add("in-hall");
  const q = run.questions[run.index];
  const bi = blockOf(run.index);
  const f = FORMATS[run.kind];
  const answered = Object.keys(run.answers).length;
  app.innerHTML = `
  <div class="hall">
    <div class="hall-bar"><div class="wrap">
      <div class="who"><b>${esc(run.candidate)}</b>${f.name}, ${esc(run.subject.name)}</div>
      <div class="clock ${run.timeLeft <= 300 ? "low" : ""}" id="clock" aria-label="Qolgan vaqt">${fmtTime(run.timeLeft)}</div>
      <button class="btn btn-zafaron" onclick="finishExam()">Yakunlaş</button>
    </div></div>
    <div class="wrap hall-main">
      <div class="hall-paper">
        <div class="qmeta">
          <span class="blk">${esc(run.blocks[bi].title)}</span>
          <span>${run.index + 1} / ${run.questions.length}-savol</span>
        </div>
        <p class="q-text">${esc(q.q)}</p>${qImg(q)}
        <div id="opts">
          ${q.options.map((o, i) => `<button class="option ${run.answers[run.index] === i ? "picked" : ""}" onclick="hallChoose(${i})"><span class="letter">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join("")}
        </div>
        <div class="nav-row">
          <button class="btn btn-line" onclick="hallGo(-1)" ${run.index === 0 ? "disabled" : ""}>Oldingi</button>
          <button class="flag-btn ${run.flags[run.index] ? "on" : ""}" onclick="run.flags[run.index]=!run.flags[run.index]; renderHall()">🚩 ${run.flags[run.index] ? "Belgilangan" : "Keyinroq qaytiş"}</button>
          ${run.index + 1 < run.questions.length
            ? `<button class="btn btn-firuza" onclick="hallGo(1)">Keyingi</button>`
            : `<button class="btn btn-zafaron" onclick="finishExam()">Imtihonni yakunlaş</button>`}
        </div>
      </div>
      <aside class="palette" aria-label="Savollar paneli">
        ${run.blocks.map(b => `
          <h3>${esc(b.title)}</h3>
          <div class="grid">${run.questions.slice(b.from, b.to).map((_, k) => {
            const i = b.from + k;
            return `<button class="${run.answers[i] !== undefined ? "a" : ""} ${run.flags[i] ? "f" : ""} ${i === run.index ? "c" : ""}" onclick="run.index=${i}; renderHall()" aria-label="${i + 1}-savol">${i + 1}</button>`;
          }).join("")}</div>`).join("")}
        <div class="legend">
          <div><span class="a"></span>Javob berilgan: ${answered}</div>
          <div><span></span>Javob berilmagan: ${run.questions.length - answered}</div>
          <div><span class="f"></span>Keyinroq qaytiş uçun belgilangan</div>
        </div>
      </aside>
    </div>
  </div>`;
  timerId = setInterval(() => {
    run.timeLeft--;
    const c = document.getElementById("clock");
    if (c) { c.textContent = fmtTime(run.timeLeft); c.classList.toggle("low", run.timeLeft <= 300); }
    if (run.timeLeft <= 0) finishExam(true);
  }, 1000);
}
function hallChoose(i) { run.answers[run.index] = i; renderHall(); }
function hallGo(step) { run.index += step; renderHall(); window.scrollTo(0, 0); }

/* ---------------- Fanlar böyiça maşq ---------------- */
const COUNTS = [10, 20, 30];
function pageTests(preselect) {
  if (preselect && subjectByKey(preselect)) pick.subject = preselect;
  app.innerHTML = `
  <div class="page"><div class="wrap">
    <div class="page-title"><h1>Fanlar böyiça maşq</h1><p>Fan, rejim va savollar sonini tanlang. Savollar har safar bankdan tasodifiy olinadi, variantlar örni ham aralaştiriladi.</p></div>
    <p class="label">Fan</p>
    <div class="subjects">
      ${SUBJECTS.map(s => `
        <button class="subject ${pick.subject === s.key ? "selected" : ""}" aria-pressed="${pick.subject === s.key}" onclick="pick.subject='${s.key}'; pageTests()">
          <span class="icon" aria-hidden="true">${s.icon}</span>
          <span class="name">${esc(s.name)}</span>
          <span class="count">${s.count} ta savol</span>
        </button>`).join("")}
    </div>
    <p class="label">Rejim</p>
    <div class="mode-pick">
      <button class="${pick.mode === "maşq" ? "selected" : ""}" aria-pressed="${pick.mode === "maşq"}" onclick="pick.mode='maşq'; pageTests()"><b>Maşq</b><span>Har javobdan keyin AI izohi. Vaqt çeklanmagan.</span></button>
      <button class="${pick.mode === "imtihon" ? "selected" : ""}" aria-pressed="${pick.mode === "imtihon"}" onclick="pick.mode='imtihon'; pageTests()"><b>Imtihon</b><span>Taymer bilan. Javoblar oxirida tekşiriladi.</span></button>
    </div>
    <p class="label">Savollar soni</p>
    <div class="count-pick">
      ${COUNTS.map(n => `<button class="${pick.count === n ? "selected" : ""}" aria-pressed="${pick.count === n}" onclick="pick.count=${n}; pageTests()">${n} ta</button>`).join("")}
    </div>
    <div class="start-row">
      <button class="btn btn-firuza" ${pick.subject ? "" : "disabled"} onclick="startRun()">Testni boşlaş</button>
      <span class="note">${pick.subject ? esc(subjectByKey(pick.subject).name) + ", " + (pick.mode === "maşq" ? "maşq rejimi" : "imtihon rejimi") + ", " + Math.min(pick.count, subjectByKey(pick.subject).count) + " ta savol" : "Avval fanni tanlang"}</span>
    </div>
  </div></div>`;
}

async function startRun() {
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Savollar yuklanmoqda...</p></div></div>';
  try {
    const data = await api("/api/questions?subject=" + pick.subject + "&count=" + pick.count);
    run = {
      subject: data.subject, mode: pick.mode, questions: data.questions.map(q => norm(q, data.subject.key)),
      index: 0, answers: {}, checked: {}, startedAt: Date.now(),
      timeLeft: data.questions.length * PRACTICE_SECONDS, finished: false,
    };
    location.hash = "#/test";
    if (location.hash === "#/test") renderRun();
  } catch {
    app.innerHTML = '<div class="page"><div class="wrap"><p class="error">Savollarni yuklab bölmadi. Internetni tekşirib, qayta urinib köring.</p></div></div>';
  }
}

function renderRun() {
  clearInterval(timerId);
  if (run.finished) return renderResult();
  const { subject, questions, index, mode } = run;
  const q = questions[index];
  const answered = Object.keys(run.answers).length;
  const isExam = mode === "imtihon";
  const checked = run.checked[index];
  app.innerHTML = `
  <div class="page"><div class="wrap"><div class="runner">
    <div class="run-head">
      <span>${subject.icon} ${esc(subject.name)}, ${isExam ? "imtihon" : "maşq"} rejimi</span>
      ${isExam ? `<span class="timer" id="timer">${fmtTime(run.timeLeft)}</span>` : `<span>${index + 1} / ${questions.length}</span>`}
    </div>
    <div class="progress"><div style="width:${Math.round(((isExam ? answered : index) / questions.length) * 100)}%"></div></div>
    <div class="paper">
      <p class="note" style="margin:0 0 6px">${index + 1}-savol${q.topic ? ", " + esc(q.topic) : ""}</p>
      <p class="q-text">${esc(q.q)}</p>${qImg(q)}
      <div id="opts">
        ${q.options.map((o, i) => `<button class="option ${isExam && run.answers[index] === i ? "picked" : ""}" onclick="choose(${i})" ${checked ? "disabled" : ""}><span class="letter">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join("")}
      </div>
      <div id="fb"></div>
      ${isExam ? `
        <div class="nav-row">
          <button class="btn btn-line" onclick="go(-1)" ${index === 0 ? "disabled" : ""}>Oldingi</button>
          ${index + 1 < questions.length ? `<button class="btn btn-firuza" onclick="go(1)">Keyingi</button>` : `<button class="btn btn-zafaron" onclick="finishExam()">Testni yakunlaş</button>`}
        </div>` : ""}
    </div>
  </div></div></div>`;
  if (!isExam && checked) showPracticeFeedback(checked);
  if (isExam) {
    timerId = setInterval(() => {
      run.timeLeft--;
      const t = document.getElementById("timer");
      if (t) { t.textContent = fmtTime(run.timeLeft); t.classList.toggle("low", run.timeLeft <= 60); }
      if (run.timeLeft <= 0) finishExam(true);
    }, 1000);
  }
}

function go(step) { run.index += step; renderRun(); }

async function choose(i) {
  if (run.mode === "imtihon") { run.answers[run.index] = i; renderRun(); return; }
  const index = run.index;
  run.answers[index] = i;
  document.querySelectorAll("#opts .option").forEach(b => b.disabled = true);
  document.getElementById("fb").innerHTML = '<p class="loading">Tekşirilmoqda, AI izoh yozmoqda...</p>';
  try {
    const r = await checkQ(run.questions[index], i);
    run.checked[index] = { ...r, choice: i };
    if (run.index === index) showPracticeFeedback(run.checked[index]);
  } catch {
    delete run.answers[index];
    document.querySelectorAll("#opts .option").forEach(b => b.disabled = false);
    document.getElementById("fb").innerHTML = '<p class="error">Javobni tekşirib bölmadi. Qayta tanlang.</p>';
  }
}

function showPracticeFeedback(r) {
  const btns = document.querySelectorAll("#opts .option");
  btns.forEach(b => b.disabled = true);
  btns[r.answer].classList.add("correct");
  if (!r.correct) btns[r.choice].classList.add("wrong");
  const last = run.index + 1 >= run.questions.length;
  document.getElementById("fb").innerHTML = `
    <p class="verdict ${r.correct ? "ok" : "bad"}">${r.correct ? "Töğri javob!" : "Notöğri. Töğri javob: " + LETTERS[r.answer]}</p>
    <div class="ai"><span class="who">AI izohi</span>${esc(r.explanation)}</div>
    <div class="nav-row"><span></span>${last ? `<button class="btn btn-zafaron" onclick="finishPractice()">Natijani köriş</button>` : `<button class="btn btn-firuza" onclick="go(1)">Keyingi savol</button>`}</div>`;
}

/* ---------------- Yakunlaş va natijalar ---------------- */
function weakTopics() {
  const count = {};
  run.questions.forEach((q, i) => {
    const r = run.checked[i];
    if (q.topic && !(r && r.correct)) count[q.topic] = (count[q.topic] || 0) + 1;
  });
  return Object.entries(count).sort((a, b) => b[1] - a[1]).map(([t]) => t);
}
function storeResult() {
  const r = {
    subject: run.subject.key, mode: run.mode, topic: run.topic || null, score: run.score, total: run.questions.length,
    date: Date.now(), seconds: Math.round((Date.now() - run.startedAt) / 1000), weak: weakTopics(),
  };
  run.prev = findPrev(r);
  saveResult(r);
}

function finishPractice() {
  run.score = Object.values(run.checked).filter(r => r.correct).length;
  run.finished = true;
  storeResult();
  renderResult();
}

async function finishExam(timeUp) {
  clearInterval(timerId);
  if (!timeUp) {
    const left = run.questions.length - Object.keys(run.answers).length;
    const msg = left > 0 ? left + " ta savolga javob berilmagan. Imtihonni yakunlaysizmi?" : "Imtihonni yakunlaysizmi?";
    if (!confirm(msg)) { run.kind ? renderHall() : renderRun(); return; }
  }
  run.finished = true;
  document.body.classList.remove("in-hall");
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Javoblar tekşirilmoqda...</p></div></div>';
  // Töğri javoblar faqat serverda: har bir javob tekşiriladi
  const results = await Promise.all(run.questions.map((q, i) =>
    run.answers[i] === undefined ? null : checkQ(q, run.answers[i], true).catch(() => null)
  ));
  results.forEach((r, i) => { if (r) run.checked[i] = { ...r, choice: run.answers[i], explanation: null }; });
  run.score = results.filter(r => r && r.correct).length;
  run.timeUp = !!timeUp;
  storeResult();
  window.scrollTo(0, 0);
  renderResult();
}

function renderResult() {
  document.body.classList.remove("in-hall");
  app.innerHTML = `<div class="page"><div class="wrap">${run.kind === "topic" ? topicResult() : run.kind ? resultSheet() : scoreCard()}${reviewHTML()}</div></div>`;
}

function scoreCard() {
  const { subject, questions, score } = run;
  const pct = Math.round((score / questions.length) * 100);
  const color = pct >= 70 ? "var(--firuza)" : pct >= 50 ? "var(--zafaron)" : "var(--xato)";
  const message = pct >= 86 ? "Aʼlo natija!" : pct >= 70 ? "Yaxşi natija. Xatolarni körib çiqing." : pct >= 50 ? "Yomon emas, lekin mavzularni takrorlaş kerak." : "Bu fanni yana maşq qiliş tavsiya etiladi.";
  return `<div class="runner"><div class="paper">
    <div class="score">
      <div class="ring" style="background:conic-gradient(${color} ${pct * 3.6}deg, var(--line) 0)"><span>${pct}%</span></div>
      <div>
        <p class="note">${subject.icon} ${esc(subject.name)}, ${run.mode === "imtihon" ? "imtihon" : "maşq"} rejimi${run.timeUp ? ". Vaqt tugadi" : ""}</p>
        <h2 style="margin:6px 0">${score} / ${questions.length} töğri</h2>
        <p class="note" style="margin-bottom:6px">${score * 2} ball (har töğri javob 2 ball)</p>
        <p>${message}</p>
        ${compareHTML()}
        <div class="nav-row" style="justify-content:flex-start">
          <button class="btn btn-firuza" onclick="pick.subject='${subject.key}'; pick.mode='${run.mode}'; startRun()">Qayta işlaş</button>
          <a class="btn btn-line" href="#/testlar">Boşqa fan</a>
        </div>
      </div>
    </div>
  </div>${weakHTML()}</div>`;
}

function resultSheet() {
  const f = FORMATS[run.kind];
  const rows = run.blocks.map(b => {
    const n = b.to - b.from;
    let ok = 0;
    for (let i = b.from; i < b.to; i++) if (run.checked[i] && run.checked[i].correct) ok++;
    return { title: b.title, n, ok };
  });
  const total = run.questions.length;
  const pct = Math.round((run.score / total) * 100);
  const no = String(run.startedAt).slice(-7);
  return `
  <div class="result-sheet">
    <div class="rs-head">
      <span class="logo"><svg viewBox="0 0 40 40" aria-hidden="true" width="26" height="26"><rect x="8" y="8" width="24" height="24" fill="#1F4FA8"/><rect x="8" y="8" width="24" height="24" fill="#F2A93B" transform="rotate(45 20 20)" opacity=".9"/><circle cx="20" cy="20" r="5" fill="#fff"/></svg>Edumalaka</span>
      <span class="no">№ ${no}</span>
    </div>
    <h2>Natija varaqasi</h2>
    <p class="sub">${f.name} simulyatsiyasi${run.timeUp ? ", vaqt tugadi" : ""}</p>
    <div class="rs-info">
      <div><span>Nomzod:</span> <b>${esc(run.candidate)}</b></div>
      <div><span>Fan:</span> <b>${esc(run.subject.name)}</b></div>
      <div><span>Sana:</span> <b>${fmtDate(run.startedAt)}</b></div>
      <div><span>Sarflangan vaqt:</span> <b>${fmtTime(Math.round((Date.now() - run.startedAt) / 1000))}</b></div>
    </div>
    <table class="rs-table">
      <thead><tr><th>Blok</th><th>Savollar</th><th>Töğri</th><th>Ball</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${esc(r.title)}</td><td>${r.n}</td><td>${r.ok}</td><td>${r.ok * 2} / ${r.n * 2}</td></tr>`).join("")}</tbody>
      <tfoot><tr><td>Jami</td><td>${total}</td><td>${run.score}</td><td>${run.score * 2} / ${total * 2}</td></tr></tfoot>
    </table>
    <div class="rs-total">
      <div><div class="big">${pct}%<small> töğri javoblar</small></div>
      ${run.kind === "att" ? `<p class="verdict ${pct >= ATT_PASS ? "ok" : "bad"}" style="margin-top:8px">${pct >= ATT_PASS ? "✅" : "❌"} 100 ballik tizimda ${pct} ball, ötiş bali ${ATT_PASS}</p>` : ""}
      <p class="note" style="margin-top:8px">${pct >= 80 ? "Juda yaxşi! Şu darajani saqlang." : pct >= 60 ? "Yaxşi, lekin zaif mavzularni takrorlang." : "Tayyorgarlikni davom ettiring: zaif mavzulardan boşlang."}</p></div>
      ${seal()}
    </div>
    ${compareHTML()}
    <div class="rs-actions">
      <button class="btn btn-line" onclick="window.print()">Çop etiş</button>
      <button class="btn btn-firuza" onclick="simPick.subject='${run.subject.key}'; startSim('${run.kind}')">Qayta topşiriş</button>
      <a class="btn btn-line" href="#/natijalar">Natijalarim</a>
    </div>
  </div>
  <div class="review">${weakHTML()}</div>`;
}

function weakHTML() {
  const w = weakTopics();
  return w.length ? `<div class="weak"><h3>Takrorlaş kerak bölgan mavzular</h3><div class="tags">${w.slice(0, 10).map(t => `<span>${esc(t)}</span>`).join("")}</div></div>` : "";
}

function reviewHTML() {
  return `<div class="review">
    <h2 style="margin:36px 0 6px;font-size:22px">Javoblar tahlili</h2>
    ${run.questions.map((q, i) => {
      const r = run.checked[i];
      const mine = run.answers[i];
      const head = run.kind && run.blocks.some(b => b.from === i) ? `<h3 style="margin:26px 0 4px">${esc(run.blocks[blockOf(i)].title)}</h3>` : "";
      return `${head}<div class="review-item">
        ${q.topic ? `<p class="note" style="margin:0 0 4px">${esc(q.topic)}</p>` : ""}
        <p class="q-text">${i + 1}. ${esc(q.q)}</p>${qImg(q)}
        <p class="mine">${mine === undefined ? '<span class="verdict bad">Javob berilmagan</span>' : r ? (r.correct ? `<span class="verdict ok">Töğri: ${LETTERS[mine]}) ${esc(q.options[mine])}</span>` : `<span class="verdict bad">Sizning javobingiz: ${LETTERS[mine]}) ${esc(q.options[mine])}</span><br>Töğri javob: <b>${LETTERS[r.answer]}) ${esc(q.options[r.answer])}</b>`) : "Tekşirib bölmadi"}</p>
        <div id="exp-${i}">${r && r.explanation ? `<div class="ai"><span class="who">AI izohi</span>${esc(r.explanation)}</div>` : `<button class="btn btn-line" onclick="explainOne(${i})">AI izohini köriş</button>`}</div>
      </div>`;
    }).join("")}
  </div>`;
}

async function explainOne(i) {
  const box = document.getElementById("exp-" + i);
  box.innerHTML = '<p class="loading">AI izoh yozmoqda...</p>';
  try {
    const choice = run.answers[i] === undefined ? -1 : run.answers[i];
    const r = await checkQ(run.questions[i], choice);
    run.checked[i] = { ...(run.checked[i] || { answer: r.answer, correct: r.correct, choice }), explanation: r.explanation };
    box.innerHTML = `<div class="ai"><span class="who">AI izohi</span>${esc(r.explanation)}</div>`;
  } catch {
    box.innerHTML = `<p class="error">Izohni olib bölmadi.</p><button class="btn btn-line" onclick="explainOne(${i})">Qayta uriniş</button>`;
  }
}

/* ---------------- Natijalarim ---------------- */
function pageResults() {
  const all = loadResults();
  if (!all.length) {
    app.innerHTML = `<div class="page"><div class="wrap">
      <div class="page-title"><h1>Natijalarim</h1></div>
      <div class="empty"><h3>Hali test işlanmagan</h3><p>Birinçi simulyatsiya yoki maşqni boşlang, natijalaringiz şu yerda körinadi.</p><a class="btn btn-firuza" href="#/attestatsiya">Attestatsiyani boşlaş</a></div>
    </div></div>`;
    return;
  }
  const totalQ = all.reduce((n, r) => n + r.total, 0);
  const totalOk = all.reduce((n, r) => n + r.score, 0);
  const bySubject = SUBJECTS.map(s => {
    const list = all.filter(r => r.subject === s.key);
    if (!list.length) return null;
    const ok = list.reduce((n, r) => n + r.score, 0), tot = list.reduce((n, r) => n + r.total, 0);
    const weak = {};
    list.slice(0, 5).forEach(r => (r.weak || []).forEach(t => weak[t] = (weak[t] || 0) + 1));
    return { s, pct: Math.round(ok / tot * 100), weak: Object.entries(weak).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t) };
  }).filter(Boolean);
  app.innerHTML = `<div class="page"><div class="wrap">
    <div class="page-title"><h1>Natijalarim</h1><p>${ME ? "Natijalaringiz hisobingizda saqlanadi: istalgan qurilmadan körişingiz mumkin." : "Natijalar şu brauzerda saqlanadi. Telegram orqali kirsangiz, istalgan qurilmada saqlanadi."}</p></div>
    ${weeklyCard()}
    <p class="label">Haftalik sinov ballari</p>
    ${weeklyChart()}
    <div class="stat-row">
      <div><b>${all.length}</b>işlangan test</div>
      <div><b>${Math.round(totalOk / totalQ * 100)}%</b>örtaça natija</div>
      <div><b>${totalOk} / ${totalQ}</b>töğri javoblar</div>
    </div>
    <p class="label">Fanlar böyiça örtaça natija</p>
    <div class="bars">
      ${bySubject.map(b => `<div class="bar"><span>${b.s.icon} ${esc(b.s.name)}</span><div class="track"><div class="fill" style="width:${b.pct}%;background:${b.pct >= 70 ? "var(--firuza)" : b.pct >= 50 ? "var(--zafaron)" : "var(--xato)"}"></div></div><b>${b.pct}%</b></div>`).join("")}
    </div>
    ${bySubject.some(b => b.weak.length) ? `<p class="label">Takrorlaş kerak bölgan mavzular</p>
    <div class="bars">${bySubject.filter(b => b.weak.length).map(b => `<div class="weak-row"><span>${b.s.icon} ${esc(b.s.name)}</span><div class="tags">${b.weak.map(t => `<span>${esc(t)}</span>`).join("")}</div></div>`).join("")}</div>` : ""}
    <p class="label">Tarix</p>
    <div class="table-scroll"><table class="hist">
      <thead><tr><th>Sana</th><th>Fan</th><th>Tur</th><th>Natija</th><th>Vaqt</th></tr></thead>
      <tbody>${all.map(r => { const s = subjectByKey(r.subject); return `<tr><td>${fmtDate(r.date)}</td><td>${s ? s.icon + " " + esc(s.name) : esc(r.subject)}</td><td>${MODE_NAMES[r.mode] || "Maşq"}</td><td><b>${r.score} / ${r.total}</b>${r.topic ? `<br><span class="note">${esc(r.topic)}</span>` : ""}</td><td>${fmtTime(r.seconds || 0)}</td></tr>`; }).join("")}</tbody>
    </table></div>
    <div class="start-row"><button class="btn btn-line" onclick="if(confirm('Bu brauzerdagi natijalar öçirilsinmi?')){localStorage.removeItem('edumalaka_results'); pageResults();}" ${ME ? "hidden" : ""}>Natijalarni tozalaş</button></div>
  </div></div>`;
}

/* ---------------- AI yordamçi ---------------- */
const SUGGESTIONS = [
  "Attestatsiyaga qanday tayyorlaniş kerak?",
  "Nyutonning ikkinçi qonunini oddiy misol bilan tuşuntiring",
  "Fotosintez mavzusi uçun 45 daqiqalik dars rejasi tuzing",
  "Formativ va summativ baholaşning farqi nimada?",
];
function pageAI() {
  app.innerHTML = `<div class="page"><div class="wrap chat">
    <div class="page-title"><h1>AI yordamçi</h1><p>Fan, metodika yoki imtihonga tayyorgarlik böyiça savol bering.</p></div>
    <div class="chips" id="chips">${chat.length ? "" : SUGGESTIONS.map(s => `<button onclick="sendAsk(this.textContent)">${esc(s)}</button>`).join("")}</div>
    <div class="chat-log" id="log" aria-live="polite">${chat.map(m => `<div class="msg ${m.role}">${esc(m.text)}</div>`).join("")}</div>
    <form onsubmit="event.preventDefault(); sendAsk()">
      <textarea id="ask" rows="2" maxlength="1500" placeholder="Savolingizni yozing" aria-label="Savolingiz" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendAsk();}"></textarea>
      <button class="btn btn-firuza" id="ask-btn" type="submit">Yuboriş</button>
    </form>
    <p class="note" style="margin-top:10px">AI baʼzan xato qilişi mumkin. Muhim maʼlumotni rasmiy manbadan tekşiring.</p>
  </div></div>`;
}
async function sendAsk(text) {
  const input = document.getElementById("ask");
  const btn = document.getElementById("ask-btn");
  text = (text || input.value).trim();
  if (!text || btn.disabled) return;
  input.value = "";
  document.getElementById("chips").innerHTML = "";
  chat.push({ role: "user", text });
  const log = document.getElementById("log");
  log.insertAdjacentHTML("beforeend", `<div class="msg user">${esc(text)}</div><div class="msg assistant loading" id="pending">AI javob yozmoqda...</div>`);
  btn.disabled = true;
  let answer;
  try {
    answer = (await api("/api/ask", { messages: chat })).answer;
  } catch {
    answer = "Javob olib bölmadi. Internetni tekşirib, qayta yuboring.";
  }
  chat.push({ role: "assistant", text: answer });
  const pending = document.getElementById("pending");
  if (pending) { pending.classList.remove("loading"); pending.removeAttribute("id"); pending.textContent = answer; }
  if (btn.isConnected) { btn.disabled = false; input.focus(); }
}

/* ---------------- Işga tuşiriş ---------------- */
(async function init() {
  app.innerHTML = '<div class="page"><div class="wrap"><p class="loading">Yuklanmoqda...</p></div></div>';
  try {
    SUBJECTS = (await api("/api/subjects")).subjects;
  } catch {
    app.innerHTML = '<div class="page"><div class="wrap"><p class="error">Saytni yuklab bölmadi. Sahifani yangilang.</p></div></div>';
    return;
  }
  api("/api/config").then(c => { if (c.botUsername) BOT_URL = "https://t.me/" + c.botUsername; setBotLinks(); }).catch(() => {});
  if (!/^#\/kirish\/./.test(location.hash)) await loadMe();
  setMeButton();
  router();
})();


/* Hamkor tashkilotlar tasmasi (röyxat public/partners.js faylida) */
function partnersRibbon() {
  const list = (typeof PARTNERS !== "undefined" ? PARTNERS : []).filter(p => p && p.name && /^https?:\/\//.test(p.url || ""));
  if (!list.length) return "";
  const item = p => `<a class="partner" href="${esc(p.url)}" target="_blank" rel="noopener">${p.logo ? `<img src="${esc(p.logo)}" alt="" loading="lazy">` : ""}<span><b>${esc(p.name)}</b>${p.desc ? `<small>${esc(p.desc)}</small>` : ""}</span></a>`;
  const row = list.map(item).join("");
  return `<section class="partners" aria-label="Hamkor tashkilotlar"><div class="wrap"><h2>Rasmiy hamkor portallar</h2><p>Taʼlim va davlat xizmatlarining rasmiy elektron manbalari</p></div>
    <div class="ribbon"><div class="ribbon-track">${row}<span class="ribbon-copy" aria-hidden="true">${row}</span></div></div></section>`;
}
