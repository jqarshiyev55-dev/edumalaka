/* Edumalaka — topşiriq sahifasi (#/topshiriq/<havola>) va boşqaruv sahifasi (#/admin) */

/* ---------------- Topşiriqni saytda bajariş ---------------- */
let task = null; // { token, data, index, answers }

async function pageTask(token) {
  document.body.classList.remove("in-hall");
  app.innerHTML = `<section class="page"><div class="wrap"><p class="loading">Topşiriq yuklanmoqda…</p></div></section>`;
  try {
    const res = await fetch("/api/task?token=" + encodeURIComponent(token || ""));
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
    task = { token, data, index: 0, answers: {} };
    data.status === "done" ? renderTaskResult() : renderTaskIntro();
  } catch (e) {
    app.innerHTML = `<section class="page"><div class="wrap"><div class="empty"><h2>Topşiriq oçilmadi</h2>
      <p>${esc(e.message)}. Havolani Telegram botdagi topşiriq xabaridan qayta oçing.</p>
      <a class="btn btn-firuza" href="#/">Boş sahifaga</a></div></div></section>`;
  }
}

function renderTaskIntro() {
  const d = task.data;
  app.innerHTML = `<section class="page"><div class="wrap">
    <div class="permit">
      <h1>${esc(d.title)}</h1>
      <table class="rs-table"><tbody>
        <tr><th>Öqituvçi</th><td>${esc(d.teacher)}</td></tr>
        <tr><th>Fan</th><td>${esc(d.subject ? d.subject.name : "")}</td></tr>
        <tr><th>Savollar</th><td>${d.questions.length} ta</td></tr>
        <tr><th>Muddat</th><td>${esc(fmtDay(d.deadline))} gaça</td></tr>
        <tr><th>Ötiş uçun</th><td>${d.passPct}% va undan yuqori</td></tr>
      </tbody></table>
      <ul class="rules">
        <li>Javoblar oxirida bir yöla tekşiriladi. Topşiriq faqat bir marta bajariladi.</li>
        <li>Savollar orasida erkin ötişingiz va javobni özgartirişingiz mumkin.</li>
        <li>Natijangiz boşqaruvçiga avtomatik yuboriladi.</li>
      </ul>
      <button class="btn btn-firuza" onclick="renderTaskHall()">Topşiriqni boşlaş</button>
    </div>
  </div></section>`;
}

function renderTaskHall() {
  document.body.classList.add("in-hall");
  const d = task.data, q = d.questions[task.index];
  const answered = Object.keys(task.answers).length;
  app.innerHTML = `
  <div class="hall">
    <div class="hall-bar"><div class="wrap">
      <div class="who"><b>${esc(d.teacher)}</b>${esc(d.title)}</div>
      <div class="clock">${answered} / ${d.questions.length}</div>
      <button class="btn btn-zafaron" onclick="submitTask()">Yakunlaş</button>
    </div></div>
    <div class="wrap hall-main">
      <div class="hall-paper">
        <div class="qmeta"><span class="blk">${esc(d.subject ? d.subject.name : "")}</span><span>${task.index + 1} / ${d.questions.length}-savol</span></div>
        <p class="q-text">${esc(q.q)}</p>
        <div>${q.options.map((o, k) => `<button class="option ${task.answers[task.index] === o.i ? "picked" : ""}" onclick="task.answers[task.index]=${o.i}; renderTaskHall()"><span class="letter">${LETTERS[k]}</span><span>${esc(o.t)}</span></button>`).join("")}</div>
        <div class="nav-row">
          <button class="btn btn-line" onclick="task.index--; renderTaskHall()" ${task.index === 0 ? "disabled" : ""}>Oldingi</button>
          ${task.index + 1 < d.questions.length
            ? `<button class="btn btn-firuza" onclick="task.index++; renderTaskHall(); window.scrollTo(0,0)">Keyingi</button>`
            : `<button class="btn btn-zafaron" onclick="submitTask()">Topşiriqni yakunlaş</button>`}
        </div>
      </div>
      <aside class="palette" aria-label="Savollar paneli">
        <h3>Savollar</h3>
        <div class="grid">${d.questions.map((_, i) => `<button class="${task.answers[i] !== undefined ? "a" : ""} ${i === task.index ? "c" : ""}" onclick="task.index=${i}; renderTaskHall()" aria-label="${i + 1}-savol">${i + 1}</button>`).join("")}</div>
        <div class="legend"><div><span class="a"></span>Javob berilgan: ${answered}</div><div><span></span>Javob berilmagan: ${d.questions.length - answered}</div></div>
      </aside>
    </div>
  </div>`;
}

async function submitTask() {
  const left = task.data.questions.length - Object.keys(task.answers).length;
  if (left > 0 && !window.confirm(`${left} ta savolga javob bermadingiz. Baribir yakunlaysizmi?`)) return;
  try {
    const res = await fetch("/api/task", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: task.token, answers: task.answers }) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
    task.data = data;
    document.body.classList.remove("in-hall");
    renderTaskResult();
  } catch (e) { alert("Yuborib bölmadi: " + e.message + ". Qayta urinib köring."); }
}

function renderTaskResult() {
  document.body.classList.remove("in-hall");
  const d = task.data;
  const pct = d.total ? Math.round((d.score * 100) / d.total) : 0;
  const ok = pct >= d.passPct;
  app.innerHTML = `<section class="page"><div class="wrap">
    <div class="result-sheet">
      <h2>${esc(d.title)}</h2>
      <p class="sub">${esc(d.teacher)}, ${esc(d.subject ? d.subject.name : "")}</p>
      <div class="rs-total">
        <div><div class="big">${d.score}<small> / ${d.total} töğri, ${pct}%</small></div>
          <p class="verdict ${ok ? "ok" : "bad"}">${ok ? "✅ Topşiriqdan ötdingiz" : `❌ Ötiş uçun ${d.passPct}% kerak edi`}</p>
          <p class="note">Natija boşqaruvçiga yuborildi.</p></div>
        ${seal()}
      </div>
    </div>
    <div class="review"><h2 class="label">Javoblar tahlili</h2>${d.questions.map((q, i) => {
      const right = q.mine === q.answer;
      const txt = (k) => { const o = q.options.find(o => o.i === k); return o ? o.t : "javob berilmagan"; };
      return `<div class="review-item ${right ? "ok" : "bad"}">
        <p><b>${i + 1}.</b> ${esc(q.q)}</p>
        <p>${right ? "✅" : "❌"} Sizning javobingiz: ${esc(q.mine === null ? "javob berilmagan" : txt(q.mine))}</p>
        ${right ? "" : `<p>Töğri javob: <b>${esc(txt(q.answer))}</b></p>`}
        <div id="tx${i}">${right ? "" : `<button class="btn btn-line" onclick="taskExplain(${i})">🤖 AI izohini köriş</button>`}</div>
      </div>`;
    }).join("")}</div>
  </div></section>`;
}

async function taskExplain(i) {
  const q = task.data.questions[i];
  const box = document.getElementById("tx" + i);
  box.innerHTML = `<p class="loading">AI izoh yozmoqda…</p>`;
  try {
    const r = await api("/api/check", { subject: task.data.subject.key, index: q.id, choice: q.mine === null ? -1 : q.mine });
    box.innerHTML = `<div class="msg">${esc(r.explanation || "Izoh yöq").replace(/\n/g, "<br>")}</div>`;
  } catch (e) { box.innerHTML = `<p class="error">Izoh olinmadi: ${esc(e.message)}</p>`; }
}

function fmtDay(iso) { const [y, m, d] = String(iso).slice(0, 10).split("-"); return `${d}.${m}.${y}`; }

/* ---------------- Boşqaruv sahifasi (faqat parol bilan) ---------------- */
const ADMIN_KEY = "edumalaka_admin";
const STATES = { passed: "Ötdi", failed: "Ötmadi", started: "Tugatmagan", none: "Bajarmagan" };
let adm = { filter: { tuman: "", maktab: "", state: "" } };

async function adminApi(action, body, extra = "") {
  const res = await fetch(`/api/admin?action=${action}${extra}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "x-admin-password": sessionStorage.getItem(ADMIN_KEY) || "" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) { sessionStorage.removeItem(ADMIN_KEY); adminLogin("Parol notöğri. Qayta kiriting."); throw new Error("401"); }
  if ((action.endsWith("xlsx") || action === "template") && res.ok) return res.blob();
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
  return data;
}

function pageAdmin(arg) {
  document.body.classList.remove("in-hall");
  if (!sessionStorage.getItem(ADMIN_KEY)) return adminLogin();
  if (arg === "oqituvchilar") return adminTeachers();
  if (arg === "baza") return adminBank();
  if (arg === "savollar") return adminQA();
  if (arg && /^\d+$/.test(arg)) return adminStatus(Number(arg));
  return adminOverview();
}

function adminLogin(err) {
  app.innerHTML = `<section class="page"><div class="wrap"><div class="permit" style="max-width:520px">
    <h1>Boşqaruv sahifasi</h1>
    <p class="note">Bu sahifada öqituvçilarning şaxsiy maʼlumotlari bor. Faqat administrator kiradi.</p>
    <form onsubmit="event.preventDefault(); sessionStorage.setItem(ADMIN_KEY, this.p.value); pageAdmin();">
      <div class="field"><label for="ap">Parol</label><input id="ap" name="p" type="password" autocomplete="current-password" required></div>
      ${err ? `<p class="error">${esc(err)}</p>` : ""}
      <button class="btn btn-firuza">Kiriş</button>
    </form>
  </div></div></section>`;
  document.getElementById("ap").focus();
}

function adminShell(inner, tab) {
  app.innerHTML = `<section class="page admin"><div class="wrap">
    <div class="adm-top">
      <div class="adm-tabs">
        <a href="#/admin" class="${tab === "tasks" ? "on" : ""}">Topşiriqlar</a>
        <a href="#/admin/oqituvchilar" class="${tab === "teachers" ? "on" : ""}">Öqituvçilar</a>
        <a href="#/admin/savollar" class="${tab === "qa" ? "on" : ""}">Savol-javob</a>
        <a href="#/admin/baza" class="${tab === "bank" ? "on" : ""}">Test bazasi</a>
      </div>
      <button class="btn btn-line" onclick="sessionStorage.removeItem(ADMIN_KEY); location.hash='#/'">Çiqiş</button>
    </div>
    <div id="adm">${inner}</div>
  </div></section>`;
}

async function adminOverview() {
  adminShell(`<p class="loading">Yuklanmoqda…</p>`, "tasks");
  let d;
  try { d = await adminApi("overview"); } catch (e) { if (e.message !== "401") document.getElementById("adm").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const subjOpts = SUBJECTS.map(s => `<option value="${s.key}">${esc(s.name)} (${s.count} savol)</option>`).join("");
  document.getElementById("adm").innerHTML = `
    <div class="adm-stats">
      <div><b>${d.teachers}</b><span>röyxatdan ötgan öqituvçi</span></div>
      <div><b>${d.assignments.length}</b><span>topşiriq</span></div>
    </div>
    ${d.admins ? "" : `<p class="adm-warn">Hisobot va eslatmalar Telegramga kelişi uçun botga <b>/admin parolingiz</b> deb yozing.</p>`}
    <details class="adm-new" ${d.assignments.length ? "" : "open"}>
      <summary>Yangi topşiriq berish</summary>
      <form onsubmit="event.preventDefault(); adminCreate(this)">
        <div class="adm-grid">
          <div class="field"><label>Topşiriq nomi</label><input name="title" required maxlength="120" placeholder="Masalan: Dekabr oyi diagnostik testi"></div>
          <div class="field"><label>Fan</label><select name="subject">${subjOpts}</select></div>
          <div class="field"><label>Savollar soni</label><input name="q_count" type="number" min="5" max="100" value="20"></div>
          <div class="field"><label>Muddat (şu kun ham kiradi)</label><input name="deadline" type="date" min="${d.today}" required></div>
          <div class="field"><label>Ötiş bali, %</label><input name="pass_pct" type="number" min="1" max="100" value="60"></div>
          <div class="field"><label>Kimga</label><select name="target"><option value="subject">Şu fan öqituvçilariga</option><option value="all">Barça öqituvçilarga</option></select></div>
        </div>
        <p class="note">Pedagogika bloki tanlansa, topşiriq barça öqituvçilarga boradi. Saqlanişi bilan bot har bir öqituvçiga xabar yuboradi.</p>
        <p id="cmsg"></p>
        <button class="btn btn-firuza">Topşiriq berish</button>
      </form>
    </details>
    <h2 class="label">Topşiriqlar</h2>
    ${d.assignments.length ? `<div class="adm-list">${d.assignments.map(a => {
      const s = a.summary, done = s.passed + s.failed;
      const over = String(a.deadline).slice(0, 10) < d.today;
      return `<a class="adm-card" href="#/admin/${a.id}">
        <div><b>${esc(a.title)}</b><span class="note">${esc(a.subjectName)}, muddat ${fmtDay(a.deadline)}${over ? " (tugagan)" : ""}</span></div>
        <div class="adm-bar" title="Ötdi ${s.passed}, ötmadi ${s.failed}, bajarmagan ${s.none + s.started}">
          <i class="p" style="width:${s.total ? (s.passed * 100) / s.total : 0}%"></i><i class="f" style="width:${s.total ? (s.failed * 100) / s.total : 0}%"></i>
        </div>
        <div class="adm-nums"><span>✅ ${s.passed}</span><span>❌ ${s.failed}</span><span>🔕 ${s.none + s.started}</span><span class="note">${done}/${s.total} bajardi</span></div>
      </a>`;
    }).join("")}</div>` : `<div class="empty"><p>Hali topşiriq yöq. Yuqoridagi formadan birinçisini bering.</p></div>`}`;
}

async function adminCreate(f) {
  const msg = document.getElementById("cmsg");
  msg.className = "note"; msg.textContent = "Saqlanmoqda…";
  try {
    const r = await adminApi("create", Object.fromEntries(new FormData(f)));
    msg.textContent = `Topşiriq berildi. ${r.notified} ta öqituvçiga xabar yuborildi.`;
    setTimeout(adminOverview, 1200);
  } catch (e) { if (e.message !== "401") { msg.className = "error"; msg.textContent = e.message; } }
}

async function adminStatus(id) {
  adminShell(`<p class="loading">Yuklanmoqda…</p>`, "tasks");
  try { adm.status = await adminApi("status", null, "&id=" + id); } catch (e) { if (e.message !== "401") document.getElementById("adm").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  adm.filter = { tuman: "", maktab: "", state: "" };
  renderStatus();
}

function renderStatus() {
  const { assignment: a, rows, summary: s, subjectName } = adm.status;
  const f = adm.filter;
  const uniq = (k) => [...new Set(rows.filter(r => k !== "maktab" || !f.tuman || r.tuman === f.tuman).map(r => r[k]))].sort();
  const shown = rows.filter(r => (!f.tuman || r.tuman === f.tuman) && (!f.maktab || r.maktab === f.maktab) && (!f.state || r.state === f.state || (f.state === "none" && r.state === "started")));
  const sel = (k, list, label) => `<select onchange="adm.filter.${k}=this.value; ${k === "tuman" ? "adm.filter.maktab='';" : ""} renderStatus()"><option value="">${label}</option>${list.map(v => `<option ${f[k] === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
  document.getElementById("adm").innerHTML = `
    <p><a href="#/admin">← Barça topşiriqlar</a></p>
    <div class="page-title"><h1>${esc(a.title)}</h1><p>${esc(subjectName)}, ${a.q_count} savol, muddat ${fmtDay(a.deadline)}, ötiş ${a.pass_pct}%</p></div>
    <div class="adm-stats">
      <div class="p"><b>${s.passed}</b><span>ötdi</span></div>
      <div class="f"><b>${s.failed}</b><span>ötmadi</span></div>
      <div><b>${s.none + s.started}</b><span>bajarmagan</span></div>
      <div><b>${s.total}</b><span>jami</span></div>
    </div>
    <div class="adm-actions">
      <button class="btn btn-firuza" onclick="adminXlsx('xlsx','&id=${a.id}','topshiriq-${a.id}.xlsx')">Excel'ga yuklab oliş</button>
      <button class="btn btn-line" onclick="adminRemind(${a.id}, this)">Bajarmaganlarga eslatma yuboriş</button>
      <button class="btn btn-danger" onclick="adminDelete(${a.id})">Topşiriqni öçiriş</button>
    </div>
    <div class="adm-filters">${sel("tuman", uniq("tuman"), "Barça tumanlar")}${sel("maktab", uniq("maktab"), "Barça maktablar")}
      <select onchange="adm.filter.state=this.value; renderStatus()"><option value="">Barça holatlar</option>${["passed", "failed", "none"].map(k => `<option value="${k}" ${f.state === k ? "selected" : ""}>${STATES[k]}</option>`).join("")}</select>
      <span class="note">${shown.length} ta öqituvçi</span></div>
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>№</th><th>F.I.Ş</th><th>Tuman</th><th>Maktab</th><th>Holat</th><th>Natija</th></tr></thead>
      <tbody>${shown.map((r, i) => `<tr>
        <td>${i + 1}</td><td>${esc(r.full_name)}${r.tg_username ? `<br><a class="note" href="https://t.me/${esc(r.tg_username)}" target="_blank" rel="noopener">@${esc(r.tg_username)}</a>` : ""}</td>
        <td>${esc(r.tuman)}</td><td>${esc(r.maktab)}</td>
        <td><span class="st st-${r.state}">${STATES[r.state]}</span>${r.late ? ` <span class="note">keçikib</span>` : ""}</td>
        <td>${r.status === "done" ? `${r.score}/${r.total} (${Math.round((r.score * 100) / r.total)}%)` : ""}</td>
      </tr>`).join("") || `<tr><td colspan="6" class="note">Bu tanlov böyiça öqituvçi yöq</td></tr>`}</tbody>
    </table></div>`;
}

async function adminXlsx(action, extra, name) {
  try {
    const blob = await adminApi(action, null, extra);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { if (e.message !== "401") alert(e.message); }
}

async function adminRemind(id, btn) {
  btn.disabled = true; btn.textContent = "Yuborilmoqda…";
  try { const r = await adminApi("remind", { id }); btn.textContent = `Eslatma ${r.sent} ta öqituvçiga yuborildi`; }
  catch (e) { btn.disabled = false; btn.textContent = "Bajarmaganlarga eslatma yuboriş"; if (e.message !== "401") alert(e.message); }
}

async function adminDelete(id) {
  if (!window.confirm("Topşiriq va unga tegişli barça natijalar öçiriladi. Davom etasizmi?")) return;
  try { await adminApi("delete_assignment", { id }); location.hash = "#/admin"; } catch (e) { if (e.message !== "401") alert(e.message); }
}

async function adminTeachers() {
  adminShell(`<p class="loading">Yuklanmoqda…</p>`, "teachers");
  let d;
  try { d = await adminApi("teachers"); } catch (e) { if (e.message !== "401") document.getElementById("adm").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const done = d.teachers.filter(t => t.step === "done");
  const sName = (k) => (subjectByKey(k) || { name: k || "" }).name;
  document.getElementById("adm").innerHTML = `
    <div class="page-title"><h1>Öqituvçilar</h1><p>Öqituvçi botga /start yozib, ism, tuman, maktab va fanini bir marta kiritadi. Şundan keyin u şu yerda çiqadi.</p></div>
    <div class="adm-actions"><button class="btn btn-firuza" onclick="adminXlsx('teachers_xlsx','','oqituvchilar.xlsx')">Excel'ga yuklab oliş</button>
      <span class="note">${done.length} ta röyxatdan ötgan${d.teachers.length > done.length ? `, ${d.teachers.length - done.length} ta röyxatdan ötiş jarayonida` : ""}</span></div>
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>№</th><th>F.I.Ş</th><th>Tuman</th><th>Maktab</th><th>Fan</th><th></th></tr></thead>
      <tbody>${done.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t.full_name)}${t.tg_username ? `<br><span class="note">@${esc(t.tg_username)}</span>` : ""}</td><td>${esc(t.tuman)}</td><td>${esc(t.maktab)}</td><td>${esc(sName(t.subject))}</td>
        <td><button class="btn btn-danger btn-sm" onclick="adminDelTeacher(${t.id}, '${esc(t.full_name).replace(/'/g, "")}')">Öçiriş</button></td></tr>`).join("") || `<tr><td colspan="6" class="note">Hali hec kim röyxatdan ötmagan</td></tr>`}</tbody>
    </table></div>`;
}

async function adminDelTeacher(id, name) {
  if (!window.confirm(`${name} va uning barça natijalari öçiriladi. Davom etasizmi?`)) return;
  try { await adminApi("delete_teacher", { id }); adminTeachers(); } catch (e) { if (e.message !== "401") alert(e.message); }
}


/* ---------------- Test bazasini Excel orqali yuklaş ---------------- */
async function adminBank() {
  adminShell(`<p class="loading">Yuklanmoqda…</p>`, "bank");
  let d;
  try { d = await adminApi("bank"); } catch (e) { if (e.message !== "401") document.getElementById("adm").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  drawBank(d.bank);
}
function drawBank(bank, note) {
  document.getElementById("adm").innerHTML = `
    <div class="page-title"><h1>Test bazasi</h1><p>Excel fayldan savollar yuklang. Ular darhol saytda, botda, mavzular va yuklab olinadigan bazada paydo böladi. Bir xil savol ikki marta qöşilmaydi.</p></div>
    <div class="adm-new" style="margin-bottom:22px">
      <form onsubmit="event.preventDefault(); adminUpload(this)">
        <div class="field"><label for="xf">Excel fayl (.xlsx)</label><input id="xf" name="file" type="file" accept=".xlsx" required></div>
        <p class="note">Ustunlar: Fan, Mavzu, Savol, A, B, C, D, Töğri javob. <a href="#" onclick="event.preventDefault(); adminXlsx('template','','savollar-shablon.xlsx')">Shablonni yuklab oliş</a></p>
        <div id="umsg">${note || ""}</div>
        <button class="btn btn-firuza">Yuklaş</button>
      </form>
    </div>
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>Fan</th><th>Dastlabki savollar</th><th>Siz yuklagan</th><th>Jami</th><th></th></tr></thead>
      <tbody>${bank.map(b => `<tr><td>${esc(b.name)}</td><td>${b.file}</td><td>${b.uploaded}</td><td><b>${b.total}</b></td>
        <td>${b.uploaded ? `<button class="btn btn-danger btn-sm" onclick="adminBankClear('${b.key}', '${esc(b.name)}', ${b.uploaded})">Yuklanganlarni öçiriş</button>` : ""}</td></tr>`).join("")}</tbody>
    </table></div>
    <p class="note" style="margin-top:12px">Topşiriq davom etayotgan paytda yuklangan savollarni öçirmang: öqituvçilarning joriy topşiriğidagi savollar almaşib qolişi mumkin.</p>`;
}
async function adminUpload(f) {
  const msg = document.getElementById("umsg");
  const file = f.file.files[0];
  if (!file) return;
  if (file.size > 3 * 1024 * 1024) { msg.innerHTML = `<p class="error">Fayl 3 MB dan katta. Uni bir neça faylga bölib yuklang.</p>`; return; }
  msg.innerHTML = `<p class="note">Yuklanmoqda va tekşirilmoqda…</p>`;
  try {
    const b64 = await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = bad; r.readAsDataURL(file); });
    const d = await adminApi("upload", { file: b64 });
    const by = Object.entries(d.bySubject).map(([k, n]) => `${esc((subjectByKey(k) || { name: k }).name)}: ${n}`).join(", ");
    await refreshSubjects();
    drawBank(d.bank, `<p class="verdict ok">✅ Qöşildi: ${d.added} ta savol${by ? ` (${by})` : ""}. Takrorlangani uçun ötkazib yuborildi: ${d.skipped}.</p>
      ${d.errorCount ? `<details open><summary class="error">${d.errorCount} ta qatorda xato bor, ular qöşilmadi</summary><ul>${d.errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul></details>` : ""}`);
  } catch (e) { if (e.message !== "401") msg.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}
async function adminBankClear(key, name, n) {
  if (!window.confirm(`${name}: siz yuklagan ${n} ta savol öçiriladi. Dastlabki savollar qoladi. Davom etasizmi?`)) return;
  try { const d = await adminApi("bank_clear", { subject: key }); await refreshSubjects(); drawBank(d.bank); } catch (e) { if (e.message !== "401") alert(e.message); }
}
async function refreshSubjects() { try { SUBJECTS = (await api("/api/subjects")).subjects; } catch { /* keyingi safar */ } }

/* ---------------- Metodist: savollarga javob va qiyin mavzular ---------------- */
async function adminQA() {
  adminShell(`<p class="loading">Yuklanmoqda…</p>`, "qa");
  let d;
  try { d = await adminApi("qa"); } catch (e) { if (e.message !== "401") document.getElementById("adm").innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  const open = d.items.filter(x => !x.answer), done = d.items.filter(x => x.answer);
  const sName = (k) => (subjectByKey(k) || { name: "Umumiy" }).name;
  document.getElementById("adm").innerHTML = `
    <div class="page-title"><h1>Savol-javob</h1><p>Öqituvçilar saytdan yoki botdan yozgan savollar. Javob yozsangiz, bot uni öqituvçiga yuboradi. «Hammaga körsatiş» belgilansa, javob saytdagi Savol-javob bölimida ismsiz çiqadi.</p></div>
    <p class="label">Javob kutayotganlar: ${open.length}</p>
    <div class="qa-list">${open.map(x => `<div class="qa-item">
      <p class="note">${esc(sName(x.subject))}${x.topic ? ", " + esc(x.topic) : ""} · ${esc(x.full_name || "")}${x.tuman ? ", " + esc(x.tuman) : ""}</p>
      <p><b>${esc(x.question)}</b></p>
      <form onsubmit="event.preventDefault(); adminAnswer(${x.id}, this)">
        <div class="field"><textarea name="answer" rows="3" required placeholder="Javobingiz"></textarea></div>
        <label class="note"><input type="checkbox" name="pub" checked> Hammaga körsatiş (ismsiz)</label>
        <div class="adm-actions" style="margin:8px 0 0"><button class="btn btn-firuza">Javob yuboriş</button><button type="button" class="btn btn-danger btn-sm" onclick="adminQADelete(${x.id})">Öçiriş</button></div>
      </form>
    </div>`).join("") || `<div class="empty"><p>Hozirça javob kutayotgan savol yöq.</p></div>`}</div>
    <p class="label">Qiyin mavzular (mavzu testlari natijalari böyiça)</p>
    ${d.stats.length ? `<div class="table-scroll"><table class="adm-table"><thead><tr><th>Fan</th><th>Mavzu</th><th>Öqituvçi</th><th>Uriniş</th><th>Örtaça</th><th>Ötolmagan urinişlar</th></tr></thead>
      <tbody>${d.stats.map(r => `<tr><td>${esc(r.subjectName)}</td><td>${esc(r.topic || "")}</td><td>${r.teachers}</td><td>${r.attempts}</td><td><b>${r.avg_pct}%</b></td><td>${r.fail_pct}%</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="note">Öqituvçilar Telegram orqali kirib mavzu testlarini topşira boşlagaç, şu yerda qaysi mavzu qiyin ekani körinadi.</p>`}
    <p class="label">Javob berilganlar: ${done.length}</p>
    <div class="qa-list">${done.map(x => `<details class="qa-item"><summary><span class="note">${esc(sName(x.subject))}${x.topic ? ", " + esc(x.topic) : ""} · ${esc(x.full_name || "")}${x.is_public ? "" : " · faqat öziga"}</span>${esc(x.question)}</summary>
      <div class="ans"><p>${esc(x.answer).replace(/\n/g, "<br>")}</p></div>
      <button class="btn btn-danger btn-sm" style="margin-top:8px" onclick="adminQADelete(${x.id})">Öçiriş</button></details>`).join("")}</div>`;
}
async function adminAnswer(id, f) {
  const btn = f.querySelector("button");
  btn.disabled = true; btn.textContent = "Yuborilmoqda…";
  try { await adminApi("qa_answer", { id, answer: f.answer.value, is_public: f.pub.checked }); adminQA(); }
  catch (e) { btn.disabled = false; btn.textContent = "Javob yuboriş"; if (e.message !== "401") alert(e.message); }
}
async function adminQADelete(id) {
  if (!window.confirm("Savol öçirilsinmi?")) return;
  try { await adminApi("qa_delete", { id }); adminQA(); } catch (e) { if (e.message !== "401") alert(e.message); }
}
