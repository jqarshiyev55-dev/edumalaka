/* Edumalaka: rahbariyat va metodist kabinetlari (#/xodim). Ruxsatlar serverda tekşiriladi. */
const STAFF_KEY = "edumalaka_staff";
let stf = { me: null, list: null, filter: { subject: "", tuman: "", state: "", text: "" } };

async function staffApi(action, body, extra = "") {
  const h = { "Content-Type": "application/json" };
  const tok = localStorage.getItem(STAFF_KEY);
  if (tok) h["x-staff"] = tok; else if (sessionStorage.getItem("edumalaka_admin")) h["x-admin-password"] = sessionStorage.getItem("edumalaka_admin");
  const res = await fetch(`/api/staff?action=${action}${extra}`, { method: body ? "POST" : "GET", headers: h, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && action !== "login") { localStorage.removeItem(STAFF_KEY); staffLogin("Kiriş muddati tugagan. Qayta kiring."); throw new Error("401"); }
  if ((action === "xlsx" || action === "task_xlsx" || action === "template") && res.ok) return res.blob();
  const data = await res.json();
  if (res.status === 403 && data.must_change) { rememberMe(data.me); staffPasswordPage(true); throw new Error("401"); }
  if (!res.ok) throw new Error(data.error || "HTTP " + res.status);
  return data;
}
const staffSignedIn = () => !!(localStorage.getItem(STAFF_KEY) || sessionStorage.getItem("edumalaka_admin"));

function pageStaff(arg, arg2) {
  document.body.classList.remove("in-hall");
  if (!staffSignedIn()) return staffLogin();
  if (arg === "oqituvchilar") return staffTeachers();
  if (arg === "oqituvchi") return staffTeacher(Number(arg2));
  if (arg === "savollar") return staffQA();
  if (arg === "royxat") return staffRoster();
  if (arg === "baza") return staffBank(arg2);
  if (arg === "xabarlar") return staffMsgs();
  if (arg === "etirozlar") return staffReports(arg2);
  if (arg === "parol") return staffPasswordPage(false);
  if (arg === "topshiriqlar") return staffTasks();
  if (arg === "topshiriq") return staffTask(Number(arg2));
  return staffOverview();
}

function staffLogin(err) {
  app.innerHTML = `<section class="page"><div class="wrap"><div class="permit" style="max-width:520px">
    <h1>Xodimlar kabineti</h1>
    <p class="note">Rahbariyat, metodistlar va test masʼuli uçun. Login va parolni administrator beradi.</p>
    <form onsubmit="event.preventDefault(); staffDoLogin(this)">
      <div class="field"><label for="sl">Login</label><input id="sl" name="login" autocomplete="username" autocapitalize="none" required></div>
      <div class="field"><label for="sp">Parol</label><input id="sp" name="password" type="password" autocomplete="current-password" required></div>
      <p id="slmsg" class="error">${err ? esc(err) : ""}</p>
      <button class="btn btn-firuza">Kiriş</button>
    </form>
    <p class="note">Parolni unutgan bölsangiz, administratorga murojaat qiling: u yangi parol beradi.</p>
  </div></div></section>`;
}
async function staffDoLogin(f) {
  const msg = document.getElementById("slmsg");
  msg.textContent = "";
  try {
    const d = await staffApi("login", { login: f.login.value, password: f.password.value });
    localStorage.setItem(STAFF_KEY, d.token);
    rememberMe(d.staff);
    if (d.staff.must_change) return staffPasswordPage(true);
    pageStaff();
  } catch (e) { msg.textContent = e.message; }
}
function staffLogout() { logoutAll(); }
function rememberMe(me) {
  stf.me = me;
  if (localStorage.getItem(STAFF_KEY) && me) localStorage.setItem("edumalaka_staff_me", JSON.stringify({ full_name: me.full_name, roleName: me.roleName, role: me.role }));
  setMeButton();
}

// Har bir vazifa uçun kerakli bölimlar
const TAB_DEF = {
  home: ["#/xodim", "Umumiy holat"], teachers: ["#/xodim/oqituvchilar", "Öqituvçilar"], qa: ["#/xodim/savollar", "Savollar"],
  tasks: ["#/xodim/topshiriqlar", "Topşiriqlar"], msgs: ["#/xodim/xabarlar", "Xabarlar"], bank: ["#/xodim/baza", "Test bazasi"],
  reports: ["#/xodim/etirozlar", "Eʼtirozlar"], roster: ["#/xodim/royxat", "Röyxatdan ötmaganlar"],
};
const STAFF_TABS = {
  metodist: ["home", "teachers", "qa", "tasks", "msgs"],
  rahbar: ["home", "teachers", "tasks", "msgs", "roster"],
  baza: ["home", "bank", "reports", "tasks", "teachers"],
  admin: ["home", "teachers", "qa", "tasks", "msgs", "bank", "reports", "roster"],
};
function staffShell(inner, tab) {
  const me = stf.me || { roleName: "", full_name: "" };
  const isM = me.role === "metodist";
  app.innerHTML = `<section class="page admin"><div class="wrap">
    <div class="adm-top">
      <div class="adm-tabs">${(STAFF_TABS[me.role] || STAFF_TABS.rahbar).map(k => {
        const [href, label] = TAB_DEF[k];
        return `<a href="${href}" class="${tab === k ? "on" : ""}">${k === "teachers" && isM ? "Mening öqituvçilarim" : label}${k === "msgs" ? '<span class="badge" id="msgBadge" hidden></span>' : ""}${k === "reports" ? '<span class="badge" id="repBadge" hidden></span>' : ""}</a>`;
      }).join("")}</div>
      <div class="adm-who"><span class="note">${esc(me.roleName || "")}</span> <b>${esc(me.full_name || "")}</b>
        ${me.role === "admin" ? `<a class="btn btn-line" href="#/admin">Admin panel</a>` : `<a class="login-link" href="#/xodim/parol">Parolni özgartiriş</a><button class="btn btn-line" onclick="staffLogout()">Çiqiş</button>`}</div>
    </div>
    <div id="stf">${inner}</div>
  </div></section>`;
  if (me.role === "baza" || me.role === "admin") staffApi("reports").then(d => { const b = document.getElementById("repBadge"); if (b && d.open) { b.hidden = false; b.textContent = d.open; } }).catch(() => {});
  if (isM) staffApi("unread").then(d => { const b = document.getElementById("msgBadge"); if (b && d.n) { b.hidden = false; b.textContent = d.n; } }).catch(() => {});
}
async function ensureMe() {
  if (!stf.me) rememberMe((await staffApi("overview")).me);
}
const loadingHTML = `<p class="loading">Yuklanmoqda…</p>`;
function errBox(e) { if (e.message !== "401") { const b = document.getElementById("stf") || app; b.innerHTML = `<p class="error">${esc(e.message)}</p>`; } }

/* ---------- Umumiy holat ---------- */
async function staffOverview() {
  staffShell(loadingHTML, "home");
  let d;
  try { d = await staffApi("overview"); rememberMe(d.me); } catch (e) { return errBox(e); }
  staffShell("", "home");
  const t = d.total;
  const pct = (a, b) => b ? Math.round((a * 100) / b) : 0;
  const table = (title, rows, first) => rows.length ? `<p class="label">${title}</p><div class="table-scroll"><table class="adm-table">
    <thead><tr><th>${first}</th><th>Öqituvçi</th><th>Faol (7 kun)</th><th>Bu hafta sinov</th><th>Örtaça ball</th><th>55+ ball</th><th>Ösgan</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.name)}</td><td>${r.teachers}</td><td>${r.active7}</td><td>${r.weekDone} (${pct(r.weekDone, r.teachers)}%)</td>
      <td><b>${r.avgAtt ?? "—"}</b></td><td>${r.passing} / ${r.withAtt}</td><td>${r.growing}</td></tr>`).join("")}</tbody></table></div>` : "";
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>${d.me.role === "metodist" ? "Mening öqituvçilarim" : "Umumiy holat"}</h1>
      <p>${d.me.role === "metodist" ? `Sizga biriktirilgan öqituvçilar: ${(d.me.subjects || []).map(subjName).join(", ")}.` : d.me.role === "rahbar" ? "Rahbariyat kabineti: barça körsatkiçlar, faqat köriş uçun." : "Administrator körinişi."} «Ball» — oxirgi töliq attestatsiya simulyatsiyasi natijasi (100 ballik, ötiş 55).</p></div>
    <div class="adm-stats">
      <div><b>${t.teachers}</b><span>öqituvçi</span></div>
      <div><b>${t.active7}</b><span>oxirgi 7 kunda faol</span></div>
      <div><b>${t.weekDone}</b><span>bu hafta sinov topşirdi</span></div>
      <div><b>${t.avgAtt ?? "—"}</b><span>örtaça ball</span></div>
      <div class="p"><b>${t.passing}</b><span>55 va undan yuqori (${t.withAtt} tadan)</span></div>
      <div><b>${t.growing}</b><span>oldingi sinovga nisbatan ösgan</span></div>
    </div>
    ${d.roster ? `<div class="weekly"><div><b>Attestatsiyadan ötmagan öqituvçilar röyxati</b><p>Röyxatda ${d.roster.total} ta, ulardan röyxatdan ötgan ${d.roster.matched} ta, hali ötmagan <b>${d.roster.total - d.roster.matched}</b> ta.</p></div><a class="btn btn-line" href="#/xodim/royxat">Röyxatdan ötmaganlar</a></div>` : ""}
    ${d.unassigned ? `<p class="adm-warn">${d.unassigned} ta öqituvçi metodistga biriktirilmagan: ularning fani böyiça faol metodist yöq.</p>` : ""}
    ${d.openQa ? `<p class="adm-warn">Javob kutayotgan savollar: <b>${d.openQa}</b>. ${d.me.role === "rahbar" ? "" : `<a href="#/xodim/savollar">Javob beriş</a>`}</p>` : ""}
    ${table("Fanlar böyiça", d.bySubject, "Fan")}
    ${d.byMetodist ? table("Metodistlar böyiça", d.byMetodist, "Metodist") : ""}
    ${table("Tumanlar böyiça", d.byTuman, "Tuman")}`;
}

/* ---------- Öqituvçilar röyxati ---------- */
async function staffTeachers() {
  staffShell(loadingHTML, "teachers");
  try { await ensureMe(); const d = await staffApi("teachers"); stf.list = d.teachers; stf.metodists = d.metodists; } catch (e) { return errBox(e); }
  staffShell("", "teachers");
  drawStaffTeachers();
}
const ST_STATES = { low: "55 balldan past", noweek: "Bu hafta sinov topşirmagan", idle: "7 kundan beri faol emas", none: "Hali sinov topşirmagan", qa: "Javobsiz savoli bor" };
function drawStaffTeachers() {
  const f = stf.filter, rows = stf.list;
  const week = Date.now() - 7 * 86400000;
  const test = { low: r => r.last_att !== null && r.last_att < 55, noweek: r => !r.week_done, idle: r => !r.last_active || new Date(r.last_active).getTime() < week, none: r => r.last_att === null, qa: r => r.open_qa > 0 };
  const tx = f.text.trim().toLowerCase();
  const shown = rows.filter(r => (!f.subject || r.subject === f.subject) && (!f.tuman || r.tuman === f.tuman) && (!f.state || test[f.state](r)) && (!tx || (r.full_name + " " + r.maktab).toLowerCase().includes(tx)));
  const uniq = (k) => [...new Set(rows.map(r => r[k]).filter(Boolean))].sort();
  const trend = (r) => r.last_att === null ? `<span class="note">—</span>` : `<b class="${r.last_att >= 55 ? "ok-t" : "bad-t"}">${r.last_att}</b>${r.prev_att !== null ? ` <span class="note">${r.last_att > r.prev_att ? "▲" : r.last_att < r.prev_att ? "▼" : "="} ${r.prev_att}</span>` : ""}`;
  document.getElementById("stf").innerHTML = `
    <div class="adm-actions">
      <button class="btn btn-firuza" onclick="staffXlsx()">Excel'ga yuklab oliş</button>
      <span class="note">${shown.length} / ${rows.length} ta öqituvçi</span>
    </div>
    <div class="adm-filters">
      <input type="search" placeholder="Ism yoki maktab" value="${esc(f.text)}" oninput="stf.filter.text=this.value; drawStaffTeachers(); this.focus(); this.setSelectionRange(this.value.length,this.value.length)" aria-label="Qidiriş">
      <select onchange="stf.filter.subject=this.value; drawStaffTeachers()"><option value="">Barça fanlar</option>${uniq("subject").map(k => `<option value="${k}" ${f.subject === k ? "selected" : ""}>${esc(subjName(k))}</option>`).join("")}</select>
      <select onchange="stf.filter.tuman=this.value; drawStaffTeachers()"><option value="">Barça tumanlar</option>${uniq("tuman").map(v => `<option ${f.tuman === v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
      <select onchange="stf.filter.state=this.value; drawStaffTeachers()"><option value="">Barça holatlar</option>${Object.entries(ST_STATES).map(([k, v]) => `<option value="${k}" ${f.state === k ? "selected" : ""}>${v}</option>`).join("")}</select>
    </div>
    <div class="table-scroll"><table class="adm-table clickable">
      <thead><tr><th>F.I.Ş</th><th>Tuman, maktab</th><th>Fan</th>${stf.me.role === "metodist" ? "" : "<th>Metodist</th>"}<th>Oxirgi ball</th><th>Bu hafta</th><th>Mavzular</th><th>Faollik</th></tr></thead>
      <tbody>${shown.map(r => `<tr onclick="location.hash='#/xodim/oqituvchi/${r.id}'" tabindex="0" onkeydown="if(event.key==='Enter')location.hash='#/xodim/oqituvchi/${r.id}'">
        <td><b>${esc(r.full_name)}</b>${r.open_qa ? ` <span class="st st-started">❓ ${r.open_qa}</span>` : ""}${r.phone ? `<br><span class="note">${esc(r.phone)}</span>` : ""}</td>
        <td>${esc(r.tuman || "")}<br><span class="note">${esc(r.maktab || "")}</span></td>
        <td>${esc(subjName(r.subject))}</td>
        ${stf.me.role === "metodist" ? "" : `<td>${r.metodist ? esc(r.metodist) : `<span class="note">biriktirilmagan</span>`}</td>`}
        <td>${trend(r)}</td>
        <td>${r.week_done ? `<span class="st st-passed">topşirdi</span>` : `<span class="st">yöq</span>`}</td>
        <td>${r.topics_passed}</td>
        <td><span class="note">${r.last_active ? fmtDate(new Date(r.last_active).getTime()) : "hali yöq"}</span></td>
      </tr>`).join("") || `<tr><td colspan="8" class="note">Bu tanlov böyiça öqituvçi yöq</td></tr>`}</tbody>
    </table></div>`;
}
async function staffXlsx() {
  try {
    const blob = await staffApi("xlsx");
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "oqituvchilar.xlsx"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { if (e.message !== "401") alert(e.message); }
}

/* ---------- Bitta öqituvçi ---------- */
async function staffTeacher(id) {
  staffShell(loadingHTML, "teachers");
  let d;
  try { await ensureMe(); d = await staffApi("teacher", null, "&id=" + id); } catch (e) { staffShell("", "teachers"); return errBox(e); }
  staffShell("", "teachers");
  const t = d.teacher, s = subjectByKey(t.subject);
  const pctR = r => Math.round((r.score * 100) / r.total);
  const topicRows = s ? s.topics.map((tp, i) => {
    const list = d.results.filter(r => r.mode === "topic" && r.subject === s.key && r.topic === tp.name);
    const passed = list.some(r => pctR(r) >= PASS_PCT);
    let fails = 0; for (const r of list) { if (pctR(r) >= PASS_PCT) break; fails++; }
    return `<li class="${passed ? "passed" : list.length ? "open" : "locked"}"><span class="step">${passed ? "✓" : i + 1}</span>
      <div class="body"><b>${esc(tp.name)}</b><span class="note">${passed ? `Ötilgan, eng yaxşi ${Math.max(...list.map(pctR))}%` : list.length ? `${list.length} uriniş, eng yaxşi ${Math.max(...list.map(pctR))}%` : "Hali topşirilmagan"}</span>
      ${fails >= 2 ? `<span class="warn">Ketma-ket ${fails} marta ötolmadi: metodik yordam kerak</span>` : ""}</div></li>`;
  }).join("") : "";
  const canAct = stf.me.role !== "rahbar";
  document.getElementById("stf").innerHTML = `
    <p><a href="#/xodim/oqituvchilar">← Öqituvçilar</a></p>
    <div class="page-title"><h1>${esc(t.full_name)}</h1><p>${esc(t.tuman || "")}, ${esc(t.maktab || "")}, ${esc(subjName(t.subject))}${t.phone ? `, ${esc(t.phone)}` : ""}${t.tg_username ? `, <a href="https://t.me/${esc(t.tg_username)}" target="_blank" rel="noopener">@${esc(t.tg_username)}</a>` : ""}${t.metodist && stf.me.role !== "metodist" ? `. Metodist: ${esc(t.metodist)}` : ""}</p>
      ${t.roster_note ? `<p class="note">Röyxatdagi izoh: ${esc(t.roster_note)}</p>` : ""}</div>
    ${stf.me.role === "admin" ? `<div class="start-row" style="margin-top:0"><button class="btn btn-line btn-sm" onclick="staffTeacherReset(${t.id})">Saytdagi parolini yangilaş</button><span id="tpw" class="note"></span></div>` : ""}
    <div class="adm-stats">
      <div><b>${t.last_att ?? "—"}</b><span>oxirgi sinov bali${t.prev_att !== null ? `, oldingisi ${t.prev_att}` : ""}</span></div>
      <div><b>${t.att_count}</b><span>töliq simulyatsiya</span></div>
      <div><b>${t.topics_passed}${s ? " / " + s.topics.length : ""}</b><span>ötilgan mavzu</span></div>
      <div><b>${t.week_done ? "ha" : "yöq"}</b><span>bu hafta sinov</span></div>
    </div>
    <p class="label">Haftalik sinov ballari</p>
    ${weeklyChart(d.results)}
    ${canAct ? `<p class="label">Metodik yordam</p>
    <form class="ask" onsubmit="event.preventDefault(); staffNote(${t.id}, this)">
      <div class="field"><label for="nt">Öqituvçiga xabar (Telegram bot orqali boradi)</label><textarea id="nt" name="text" rows="3" required placeholder="Masalan: «Sanoq sistemalari» mavzusini qayta körib çiqing, 2-misolga eʼtibor bering..."></textarea></div>
      <p id="ntmsg" class="note"></p><button class="btn btn-firuza">Yuboriş</button>
    </form>` : ""}
    ${d.notes.length ? `<div class="qa-list">${d.notes.map(n => `<div class="qa-item"><span class="note">${esc(n.author || "Administrator")}, ${fmtDate(new Date(n.created_at).getTime())}</span><p style="margin:4px 0 0">${esc(n.text).replace(/\n/g, "<br>")}</p></div>`).join("")}</div>` : ""}
    ${s ? `<p class="label">Mavzular (${esc(s.name)})</p><ol class="ladder">${topicRows}</ol>` : ""}
    ${d.qa.length ? `<p class="label">Savollari</p><div class="qa-list">${d.qa.map(qaItem).join("")}</div>` : ""}
    ${d.tasks.length ? `<p class="label">Topşiriqlar</p><div class="table-scroll"><table class="adm-table"><thead><tr><th>Topşiriq</th><th>Muddat</th><th>Natija</th></tr></thead>
      <tbody>${d.tasks.map(x => `<tr><td>${esc(x.title)}</td><td>${fmtDay(x.deadline)}</td><td>${x.status === "done" ? `${x.score}/${x.total} (${Math.round(x.score * 100 / x.total)}%)` : "bajarilmagan"}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <p class="label">Oxirgi natijalar</p>
    <div class="table-scroll"><table class="hist"><thead><tr><th>Sana</th><th>Tur</th><th>Natija</th></tr></thead>
      <tbody>${d.results.slice(0, 30).map(r => `<tr><td>${fmtDate(r.date)}</td><td>${MODE_NAMES[r.mode] || r.mode}${r.topic ? `<br><span class="note">${esc(r.topic)}</span>` : ""}</td><td><b>${r.score} / ${r.total}</b> (${pctR(r)}%)</td></tr>`).join("") || `<tr><td colspan="3" class="note">Hali natija yöq</td></tr>`}</tbody></table></div>`;
}
async function staffNote(id, f) {
  const msg = document.getElementById("ntmsg");
  msg.className = "note"; msg.textContent = "Yuborilmoqda…";
  try { const r = await staffApi("note", { teacher_id: id, text: f.text.value }); msg.textContent = r.sent ? "✅ Yuborildi" : "Saqlandi, lekin bot xabarni yetkaza olmadi (öqituvçi botni töxtatgan bölişi mumkin)"; setTimeout(() => staffTeacher(id), 1200); }
  catch (e) { msg.className = "error"; msg.textContent = e.message; }
}

/* ---------- Savollar (metodist) ---------- */
async function staffQA() {
  staffShell(loadingHTML, "qa");
  let d;
  try { await ensureMe(); d = await staffApi("qa"); } catch (e) { return errBox(e); }
  staffShell("", "qa");
  const open = d.items.filter(x => !x.answer), done = d.items.filter(x => x.answer);
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>Savollar</h1><p>Öqituvçilaringiz saytdan yoki botdan yozgan savollar. Javobingizni bot öqituvçiga yuboradi.</p></div>
    <p class="label">Javob kutayotganlar: ${open.length}</p>
    <div class="qa-list">${open.map(x => `<div class="qa-item">
      <p class="note">${esc(subjName(x.subject) || "Umumiy")}${x.topic ? ", " + esc(x.topic) : ""} · ${esc(x.full_name || "")}</p>
      <p><b>${esc(x.question)}</b></p>
      <form onsubmit="event.preventDefault(); staffAnswer(${x.id}, this)">
        <div class="field"><textarea name="answer" rows="3" required placeholder="Javobingiz"></textarea></div>
        <label class="note"><input type="checkbox" name="pub" checked> Hammaga körsatiş (ismsiz)</label>
        <div class="adm-actions" style="margin:8px 0 0"><button class="btn btn-firuza">Javob yuboriş</button></div>
      </form></div>`).join("") || `<div class="empty"><p>Hozirça javob kutayotgan savol yöq.</p></div>`}</div>
    <p class="label">Javob berilganlar: ${done.length}</p>
    <div class="qa-list">${done.map(x => `<details class="qa-item"><summary><span class="note">${esc(subjName(x.subject) || "Umumiy")} · ${esc(x.full_name || "")}</span>${esc(x.question)}</summary><div class="ans"><p>${esc(x.answer).replace(/\n/g, "<br>")}</p></div></details>`).join("")}</div>`;
}
async function staffAnswer(id, f) {
  const b = f.querySelector("button"); b.disabled = true; b.textContent = "Yuborilmoqda…";
  try { await staffApi("qa_answer", { id, answer: f.answer.value, is_public: f.pub.checked }); staffQA(); }
  catch (e) { b.disabled = false; b.textContent = "Javob yuboriş"; if (e.message !== "401") alert(e.message); }
}

/* ---------- Botga kirmaganlar (rahbariyat, admin) ---------- */
async function staffRoster() {
  staffShell(loadingHTML, "roster");
  let d;
  try { await ensureMe(); d = await staffApi("unregistered"); } catch (e) { return errBox(e); }
  staffShell("", "roster");
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>Hali röyxatdan ötmaganlar</h1><p>Attestatsiyadan ötmagan öqituvçilar röyxatidagi, lekin saytda yoki botda hali röyxatdan ötmaganlar: ${d.items.length} ta. Ular ism-familiyasini röyxatdagidek kiritib röyxatdan ötsa, avtomatik moslanadi.</p></div>
    <div class="table-scroll"><table class="adm-table"><thead><tr><th>№</th><th>F.I.Ş</th><th>Tuman</th><th>Maktab</th><th>Fan</th><th>Telefon</th></tr></thead>
    <tbody>${d.items.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.full_name)}</td><td>${esc(r.tuman || "")}</td><td>${esc(r.maktab || "")}</td><td>${esc(subjName(r.subject) || "")}</td><td>${esc(r.phone || "")}</td></tr>`).join("") || `<tr><td colspan="6" class="note">Hamma botga kirgan yoki röyxat hali yuklanmagan</td></tr>`}</tbody></table></div>`;
}
function subjName(k) { const s = subjectByKey(k); return s ? s.name : (k || ""); }


/* ---------- Test bazasi: savollarni tahrirlaş va yangi savol qöşiş ---------- */
async function staffBank(subject) {
  staffShell(loadingHTML, "bank");
  try { await ensureMe(); stf.bank = await staffApi("bank", null, subject ? "&subject=" + encodeURIComponent(subject) : ""); }
  catch (e) {
    staffShell("", "bank");
    if (e.message !== "401" && stf.me && stf.me.role === "metodist") { document.getElementById("stf").innerHTML = `<div class="empty"><h2>Test bazasi</h2><p>Savollarni test masʼuli yuklaydi va tahrirlaydi. Savolda xato körsangiz, unga «Eʼtiroz» orqali yoki «Xabarlar» orqali yozing.</p></div>`; return; }
    return errBox(e);
  }
  stf.bankFilter = "";
  staffShell("", "bank");
  drawStaffBank();
  if (stf.bankJump !== undefined) { const j = stf.bankJump; delete stf.bankJump; if (stf.bank.items.some(x => x.idx === j)) bankForm(j); }
}
function drawStaffBank() {
  const b = stf.bank;
  const L = ["A", "B", "C", "D"];
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>Test bazasi</h1>
      <p>Savollarni tahrirlang yoki yangi savol qöşing. Özgariş bir daqiqa içida sayt va botda körinadi. Oldin işlangan testlar natijalari özgarmaydi.</p></div>
    ${stf.me.role === "baza" || stf.me.role === "admin" ? `<details class="adm-new" open><summary>Word yoki PDF fayldan savollar yuklaş</summary>
      <p class="note">Fayl tanlangan fan (${esc(subjName(b.subject))}) uçun yuklanadi. Avval nima öqilgani körsatiladi, saqlaşni özingiz tasdiqlaysiz.
        Eng yaxşisi <a href="#" onclick="event.preventDefault(); staffTemplate()">Word shablon</a> böyiça tayyorlangan fayl: savol raqam bilan, variantlar A) B) C) D), har savol ostida «Javob: B».
        Savol içidagi jadval, rasm va rasm osti yozuvi ham köçiriladi. Javoblar fayl oxirida «Savol № | Javob» jadvali bölsa ham böladi.</p>
      <input type="file" accept=".docx,.pdf" onchange="staffBankParse(this)"> <span id="upmsg" class="note"></span>
      <p class="note">Skaner qilingan (rasm körinişidagi) PDF öqilmaydi: undagi matnni Wordda yozib yuklang.</p>
    </details>` : ""}
    <div class="adm-filters">
      <select onchange="location.hash='#/xodim/baza/'+this.value">${b.subjects.map(k => `<option value="${k}" ${k === b.subject ? "selected" : ""}>${esc(subjName(k))}</option>`).join("")}</select>
      <input type="search" placeholder="Savol yoki mavzu böyiça qidiriş" oninput="stf.bankFilter=this.value.toLowerCase(); drawBankList()">
      <button class="btn btn-firuza" onclick="bankForm()">+ Yangi savol</button>
    </div>
    <div id="qform"></div>
    <p class="note">${esc(subjName(b.subject))}: ${b.items.length} ta savol</p>
    <div id="qlist"></div>`;
  drawBankList();
}
function drawBankList() {
  const L = ["A", "B", "C", "D"];
  const f = stf.bankFilter || "";
  const items = stf.bank.items.filter(x => !f || (x.q + " " + x.topic).toLowerCase().includes(f));
  document.getElementById("qlist").innerHTML = items.slice(0, 300).map(x => `
    <div class="bank-q">
      <div class="bank-q-head"><span class="note">№${x.idx + 1}${x.topic ? " · " + esc(x.topic) : ""}</span>
        <button class="btn btn-line btn-sm" onclick="bankForm(${x.idx})">Tahrirlaş</button></div>
      ${qBody(x)}
      <ol class="bank-opts">${x.options.map((o, i) => `<li class="${i === x.answer ? "right" : ""}">${L[i] || ""}) ${esc(o)}${i === x.answer ? " ✓" : ""}</li>`).join("")}</ol>
    </div>`).join("") + (items.length > 300 ? `<p class="note">Birinçi 300 tasi körsatildi. Qidiriş orqali toping.</p>` : "") || `<p class="note">Savol topilmadi</p>`;
}
function bankForm(idx) {
  const x = idx === undefined ? { q: "", options: ["", "", "", ""], answer: 0, topic: "" } : stf.bank.items.find(i => i.idx === idx);
  const topics = [...new Set(stf.bank.items.map(i => i.topic).filter(Boolean))];
  const L = ["A", "B", "C", "D"];
  const box = document.getElementById("qform");
  box.innerHTML = `<form class="permit qedit" onsubmit="event.preventDefault(); bankSave(this, ${idx === undefined ? "null" : idx})">
      <h3>${idx === undefined ? "Yangi savol" : "№" + (idx + 1) + " savolni tahrirlaş"}</h3>
      <div class="field"><label>Mavzu</label><input name="topic" list="topiclist" value="${esc(x.topic || "")}" placeholder="Masalan: Kasrlar"><datalist id="topiclist">${topics.map(t => `<option value="${esc(t)}">`).join("")}</datalist></div>
      <div class="field"><label>Savol</label><textarea name="q" rows="3" required>${esc(x.q)}</textarea></div>
      <div class="field"><label>Rasm (ixtiyoriy)</label><input type="file" name="img" accept="image/*" onchange="bankImage(this)">
        <input type="hidden" name="image" value="${esc(x.image || "")}"><div id="qimg">${x.image ? `<img class="q-img" src="${esc(x.image)}" alt=""><button type="button" class="btn btn-line btn-sm" onclick="bankImageClear()">Rasmni olib taşlaş</button>` : ""}</div></div>
      ${[0, 1, 2, 3].map(i => `<div class="field opt-row"><label><input type="radio" name="answer" value="${i}" ${i === x.answer ? "checked" : ""}> ${L[i]} variant ${i === x.answer ? "" : ""}</label><input name="o${i}" value="${esc(x.options[i] || "")}" required></div>`).join("")}
      <p class="note">Töğri javob variantining yonidagi doiraçani belgilang.</p>
      <p id="qmsg" class="error"></p>
      <div class="start-row"><button class="btn btn-firuza">Saqlaş</button><button type="button" class="btn btn-line" onclick="document.getElementById('qform').innerHTML=''">Bekor qiliş</button></div>
    </form>`;
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function bankSave(f, idx) {
  const msg = document.getElementById("qmsg");
  msg.textContent = "";
  const body = { subject: stf.bank.subject, idx, image: f.image.value, topic: f.topic.value, q: f.q.value, options: [f.o0.value, f.o1.value, f.o2.value, f.o3.value], answer: Number((f.querySelector("input[name=answer]:checked") || {}).value) };
  try {
    stf.bank = await staffApi("bank_save", body);
    drawStaffBank();
    document.getElementById("qform").innerHTML = `<p class="ok-box">✓ Saqlandi</p>`;
  } catch (e) { if (e.message !== "401") msg.textContent = e.message; }
}

async function staffTemplate() {
  try { const blob = await staffApi("template"); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "test-shabloni.docx"; a.click(); }
  catch (e) { if (e.message !== "401") alert(e.message); }
}
// Word fayl içidagi katta rasmlarni brauzerning özida kiçraytiradi (yuklaş hajmi 3 MB dan oşmasligi uçun)
function loadScript(src) { return new Promise((ok, no) => { if (document.querySelector(`script[src="${src}"]`) && window.JSZip) return ok(); const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); }); }
async function shrinkDocx(file, msg) {
  await loadScript("/jszip.min.js");
  const zip = await JSZip.loadAsync(file);
  const media = Object.keys(zip.files).filter(n => /^word\/media\/.+\.(png|jpe?g|gif|bmp|webp)$/i.test(n));
  let k = 0;
  for (const n of media) {
    k++; msg.textContent = `Rasmlar tayyorlanmoqda: ${k}/${media.length}…`;
    const blob = await zip.file(n).async("blob");
    if (blob.size < 120 * 1024) continue;
    try {
      const img = await createImageBitmap(blob);
      const sc = Math.min(1, 1100 / img.width);
      const c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const out = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.82));
      if (out && out.size < blob.size) zip.file(n, out);
    } catch { /* bu rasmni brauzer oça olmadi: özgarişsiz qoladi */ }
  }
  return zip.generateAsync({ type: "base64", compression: "DEFLATE" });
}
async function staffBankParse(inp) {
  const file = inp.files[0], msg = document.getElementById("upmsg");
  if (!file) return;
  const isDocx = /\.docx$/i.test(file.name);
  if (file.size > (isDocx ? 40 : 3) * 1024 * 1024) { msg.textContent = `Fayl juda katta (${isDocx ? 40 : 3} MB gaça). Uni bir neça qismga böling.`; return; }
  msg.textContent = "Fayl öqilmoqda…";
  try {
    let b64;
    if (isDocx) { try { b64 = await shrinkDocx(file, msg); } catch { b64 = null; } }
    if (!b64) b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(file); });
    if (b64.length > 4.2 * 1024 * 1024) { msg.textContent = "Rasmlar bilan birga fayl juda katta. Savollarni ikki-uç faylga bölib yuklang (masalan, har birida 20–30 ta rasmli savol)."; inp.value = ""; return; }
    msg.textContent = "Savollar ajratilmoqda…";
    const d = await staffApi("bank_parse", { file: b64, name: file.name, subject: stf.bank.subject });
    msg.textContent = "";
    stf.preview = d.items.map(x => ({ ...x, options: [0, 1, 2, 3].map(k => x.options[k] || ""), keep: !x.dup && !x.issues.length }));
    drawPreview();
  } catch (e) { if (e.message !== "401") msg.textContent = e.message; inp.value = ""; }
}
function previewIssues(x) {
  const out = x.issues.filter(t => t.startsWith("Rasm:") || t.startsWith("Variantlar soni"));
  if (x.options.some(o => !o.trim())) out.push("Variantlarni töldiring");
  if (x.answer === null) out.push("Töğri javobni tanlang");
  return out;
}
function drawPreview() {
  const P = stf.preview, L = ["A", "B", "C", "D"];
  const noAns = P.filter(x => x.answer === null).length;
  const ok = P.filter(x => !x.dup && !previewIssues(x).length).length;
  document.getElementById("qform").innerHTML = `<div class="preview">
    <h3>Fayldan ${P.length} ta savol öqildi</h3>
    <p class="note">Tayyor: ${ok}. Tuzatiş kerak: ${P.length - ok - P.filter(x => x.dup).length}. Bazada bor (takror): ${P.filter(x => x.dup).length}. Savol, variant va töğri javobni şu yerda tuzatişingiz mumkin.</p>
    ${noAns ? `<div class="adm-warn">${noAns} ta savolda töğri javob belgilanmagan. Ularni birma-bir tanlang${noAns > 3 ? ` yoki, faylingizda töğri javob doim birinçi variant bölsa: <button class="btn btn-line btn-sm" onclick="previewAllA()">Belgilanmaganlarda A ni töğri deb olaş</button>` : ""}</div>` : ""}
    <div class="adm-actions"><button class="btn btn-firuza" onclick="previewSave()">Belgilangan savollarni bazaga qöşiş</button><button class="btn btn-line" onclick="stf.preview=null; document.getElementById('qform').innerHTML=''">Bekor qiliş</button></div>
    ${P.slice(0, 500).map((x, i) => { const iss = previewIssues(x); return `<div class="bank-q pv ${x.dup ? "pv-dup" : iss.length ? "pv-bad" : ""}">
      <div class="bank-q-head"><label><input type="checkbox" ${x.keep ? "checked" : ""} onchange="stf.preview[${i}].keep=this.checked"> ${i + 1}-savol${x.topic ? ", " + esc(x.topic) : ""}</label>
        <span class="note">${x.dup ? "Bu savol bazada bor" : iss.map(esc).join(". ")}</span></div>
      <div class="pv-render">${qBody(x)}</div>
      <details class="pv-edit"><summary>Savol matnini tahrirlaş</summary><textarea rows="${Math.min(10, 2 + (x.q.match(/\n/g) || []).length)}" oninput="stf.preview[${i}].q=this.value" aria-label="Savol matni">${esc(x.q)}</textarea>
      <p class="note">Jadval qatori: | 1 | Tayga | a |. Qalin söz: **söz**. Rasm osti yozuvi: [rasm] 1-rasm: …</p></details>
      <div class="pv-opts">${x.options.map((o, k) => `<label class="pv-opt ${x.answer === k ? "right" : ""}"><input type="radio" name="pv${i}" ${x.answer === k ? "checked" : ""} onchange="previewAnswer(${i}, ${k})" aria-label="${L[k]} töğri"> <b>${L[k]}</b>
        <input value="${esc(o)}" oninput="stf.preview[${i}].options[${k}]=this.value" aria-label="${L[k]} variant"></label>`).join("")}</div>
    </div>`; }).join("")}
    ${P.length > 500 ? `<p class="note">Faqat birinçi 500 ta körsatildi. Qolganini alohida fayl qilib yuklang.</p>` : ""}
    <div class="adm-actions"><button class="btn btn-firuza" onclick="previewSave()">Belgilangan savollarni bazaga qöşiş</button></div>
  </div>`;
}
function previewAnswer(i, k) { const x = stf.preview[i]; x.answer = k; if (!x.dup) x.keep = true; drawPreview(); }
function previewAllA() {
  if (!window.confirm("Töğri javob belgilanmagan hamma savollarda A variant töğri deb olinsinmi? Faylingizda haqiqatan şunday ekanini tekşiring.")) return;
  stf.preview.forEach(x => { if (x.answer === null) { x.answer = 0; if (!x.dup) x.keep = true; } });
  drawPreview();
}
async function previewSave() {
  const P = stf.preview.slice(0, 500).filter(x => x.keep);
  const bad = P.filter(x => x.answer === null || x.options.some(o => !o.trim()) || !x.q.trim());
  if (!P.length) { alert("Bazaga qöşiş uçun kamida bitta savolni belgilang."); return; }
  if (bad.length) { alert(`${bad.length} ta belgilangan savol çala: töğri javob yoki variant yöq. Ularni tuzating yoki belgini oling.`); return; }
  try {
    const d = await staffApi("bank_import", { subject: stf.bank.subject, items: P.map(x => ({ q: x.q, options: x.options, answer: x.answer, topic: x.topic, image: x.image || null })) });
    stf.preview = null; stf.bank = d.bank;
    if (typeof refreshSubjects === "function") await refreshSubjects();
    drawStaffBank();
    document.getElementById("qform").innerHTML = `<p class="ok-box">✓ Bazaga qöşildi: ${d.added} ta savol. Takror bölgani uçun ötkazildi: ${d.skipped}.${d.errorCount ? " Xato: " + esc(d.errors.join("; ")) : ""}</p>`;
  } catch (e) { if (e.message !== "401") alert(e.message); }
}

/* ---------- Eʼtirozlar (test masʼuli) ---------- */
async function staffReports(status) {
  staffShell(loadingHTML, "reports");
  let d;
  try { await ensureMe(); d = await staffApi("reports", null, "&status=" + (status || "new")); } catch (e) { staffShell("", "reports"); return errBox(e); }
  staffShell("", "reports");
  const canClose = stf.me.role === "baza" || stf.me.role === "admin";
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>Savollarga eʼtirozlar</h1><p>Öqituvçilar imtihon oynasidagi «Eʼtiroz» tugmasi bilan yuborgan xabarlar. Savolni «Test bazasi»da tuzating, keyin javob yozib yoping: javob öqituvçiga botda boradi.</p></div>
    <div class="adm-filters">
      <a class="btn ${!status || status === "new" ? "btn-firuza" : "btn-line"} btn-sm" href="#/xodim/etirozlar">Yangilari (${d.open})</a>
      <a class="btn ${status === "all" ? "btn-firuza" : "btn-line"} btn-sm" href="#/xodim/etirozlar/all">Hammasi</a>
    </div>
    ${d.items.map(r => `<div class="msg-card ${r.status === "new" ? "unread" : ""}">
      <div class="msg-head"><b>${esc(r.subjectName)}${r.qid !== null ? `, №${r.qid + 1}-savol` : ""}</b><span class="note">${fmtDate(new Date(r.created_at).getTime())}${r.full_name ? `, ${esc(r.full_name)}` : ", mehmon"}</span></div>
      ${r.question ? `<p class="note">Savol: «${esc(r.question)}»${r.current && r.current !== r.question ? " (savol keyin özgartirilgan)" : ""}</p>` : ""}
      <p>${esc(r.body)}</p>
      ${r.status === "done" ? `<p class="verdict ok">✓ Yopilgan${r.reply ? `: ${esc(r.reply)}` : ""}</p>` : canClose ? `
        <div class="adm-actions">${r.qid !== null ? `<a class="btn btn-line btn-sm" href="#/xodim/baza/${r.subject}" onclick="stf.bankJump=${r.qid}">Savolni tahrirlaş</a>` : ""}</div>
        <form onsubmit="event.preventDefault(); staffReportDone(this, ${r.id})">
          <textarea name="reply" rows="2" placeholder="Öqituvçiga javob (masalan: Rahmat, savol tuzatildi)"></textarea>
          <button class="btn btn-firuza btn-sm">Yopiş</button></form>` : ""}
    </div>`).join("") || `<p class="note">Yangi eʼtiroz yöq.</p>`}`;
}
async function staffReportDone(f, id) {
  try { await staffApi("report_done", { id, reply: f.reply.value }); staffReports(); } catch (e) { if (e.message !== "401") alert(e.message); }
}

/* ---------- Topşiriqlar ---------- */
async function staffTasks() {
  staffShell(loadingHTML, "tasks");
  let d;
  try { await ensureMe(); d = await staffApi("tasks"); } catch (e) { staffShell("", "tasks"); return errBox(e); }
  staffShell("", "tasks");
  const isM = stf.me.role === "metodist";
  const week = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  document.getElementById("stf").innerHTML = `
    <div class="page-title"><h1>Topşiriqlar</h1>
      <p>${isM ? "Vazifa (matn, Word, Excel, PDF yoki rasm) faqat sizga biriktirilgan öqituvçilarga boradi. Test topşiriqlarini test masʼuli beradi." : stf.me.role === "baza" ? "Test topşiriği fan öqituvçilariga yoki hammaga boradi. Bot darhol xabar yuboradi, muddatdan bir kun oldin bajarmaganlarga eslatadi. Barça topşiriqlarni körasiz va tahrirlaysiz." : stf.me.role === "admin" ? "Barça topşiriqlar. Umumiy topşiriqni admin paneldan berasiz." : "Barça topşiriqlar, faqat köriş uçun."}</p></div>
    ${d.canTest || d.canTask ? `<form class="permit qedit" onsubmit="event.preventDefault(); this.kind.value === 'task' ? staffVazifaCreate(this) : staffTaskCreate(this)">
      <h3>Yangi topşiriq</h3>
      <div class="field"><label>Turi</label><select name="kind" onchange="taskKind(this)">${d.canTest ? `<option value="test">Test (bankdagi savollardan)</option>` : ""}${d.canTask ? `<option value="task">Vazifa: matn, Word, Excel, PDF yoki rasm bilan</option>` : ""}</select></div>
      ${stf.me.role === "baza" ? `<div class="field"><label>Kimga</label><select name="target"><option value="subject">Şu fan öqituvçilariga</option><option value="all">Barça öqituvçilarga</option></select></div>` : ""}
      <div class="field"><label>Nomi</label><input name="title" required placeholder="Masalan: Kasrlar böyiça nazorat"></div>
      <div class="form-grid">
        <div class="field"><label>Fan</label><select name="subject">${d.subjects.map(k => `<option value="${k}">${esc(subjName(k))}</option>`).join("")}</select></div>
        <div class="field only-test"><label>Savollar soni</label><input name="q_count" type="number" min="5" max="100" value="20"></div>
        <div class="field"><label>Muddat</label><input name="deadline" type="date" min="${d.today}" value="${week}" required></div>
        <div class="field only-test"><label>Ötiş foizi</label><input name="pass_pct" type="number" min="1" max="100" value="60"></div>
      </div>
      <div class="field only-task" hidden><label>Vazifa matni</label><textarea name="body" rows="5" placeholder="Masalan: Ilova qilingan dars işlanmasini tahlil qiling va öz variantingizni yuboring."></textarea></div>
      <div class="field only-task" hidden><label>Fayllar (Word, Excel, PDF, rasm, har biri 3 MB gaça, 5 tagaça)</label><input type="file" name="files" multiple accept="${FILE_ACCEPT}"></div>
      <p id="tmsg" class="error"></p>
      <button class="btn btn-firuza">Topşiriq beriş</button>
    </form>` : ""}
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>Topşiriq</th><th>Fan</th><th>Muddat</th><th>Ötdi / baholandi</th><th>Ötmadi</th><th>Bajarmagan</th><th></th></tr></thead>
      <tbody>${d.assignments.map(a => `<tr class="clickable" onclick="location.hash='#/xodim/topshiriq/${a.id}'">
        <td><b>${esc(a.title)}</b><br><span class="note">${a.kind === "task" ? "Vazifa" : "Test"}</span></td><td>${esc(a.subjectName)}</td><td>${esc(fmtDay(a.deadline))}</td>
        ${a.kind === "task" ? `<td>${a.summary.checked}</td><td>${a.summary.submitted} tekşiriş kerak</td><td>${a.summary.none} / ${a.summary.total}</td>` : `<td>${a.summary.passed}</td><td>${a.summary.failed}</td><td>${a.summary.none + a.summary.started} / ${a.summary.total}</td>`}<td>›</td></tr>`).join("") || `<tr><td colspan="7" class="note">Hali topşiriq yöq</td></tr>`}</tbody>
    </table></div>`;
  initTaskKind();
}
// Topşiriqni tahrirlaş: nomi, muddati, ötiş foizi (test masʼuli va administrator — hammasini, metodist — öz vazifasini)
function taskEditHTML(a) {
  if (stf.me.role === "rahbar") return "";
  return `<details class="adm-new task-edit"><summary>Topşiriqni tahrirlaş</summary>
    <form onsubmit="event.preventDefault(); staffTaskUpdate(this, ${a.id})">
      <div class="form-grid">
        <div class="field"><label>Nomi</label><input name="title" required maxlength="200" value="${esc(a.title)}"></div>
        <div class="field"><label>Muddat</label><input name="deadline" type="date" value="${esc(String(a.deadline).slice(0, 10))}" required></div>
        ${a.kind === "task" ? "" : `<div class="field"><label>Ötiş foizi</label><input name="pass_pct" type="number" min="1" max="100" value="${a.pass_pct}"></div>`}
      </div>
      ${a.kind === "task" ? `<div class="field"><label>Vazifa matni</label><textarea name="body" rows="4">${esc(a.body || "")}</textarea></div>` : ""}
      <p class="error" id="temsg"></p><button class="btn btn-firuza">Saqlaş</button>
    </form></details>`;
}
async function staffTaskUpdate(f, id) {
  try {
    await staffApi("task_update", { id, title: f.title.value, deadline: f.deadline.value, pass_pct: f.pass_pct ? Number(f.pass_pct.value) : undefined, body: f.body ? f.body.value : undefined });
    staffTask(id);
  } catch (e) { if (e.message !== "401") document.getElementById("temsg").textContent = e.message; }
}
function initTaskKind() { const k = document.querySelector("#stf select[name=kind]"); if (k) taskKind(k); }
function fmtDay(s) { const [y, m, d] = String(s).slice(0, 10).split("-"); return `${d}.${m}.${y}`; }
async function staffTaskCreate(f) {
  const msg = document.getElementById("tmsg");
  msg.textContent = "";
  try {
    const r = await staffApi("task_create", { title: f.title.value, subject: f.subject.value, target: f.target ? f.target.value : undefined, q_count: Number(f.q_count.value), deadline: f.deadline.value, pass_pct: Number(f.pass_pct.value) });
    location.hash = "#/xodim/topshiriq/" + r.assignment.id;
  } catch (e) { if (e.message !== "401") msg.textContent = e.message; }
}
const TASK_STATE = { passed: ["Ötdi", "st-passed"], failed: ["Ötmadi", "st-failed"], started: ["Boşlagan", "st-started"], none: ["Bajarmagan", ""] };
async function staffTask(id) {
  staffShell(loadingHTML, "tasks");
  let d;
  try { await ensureMe(); d = await staffApi("task", null, "&id=" + id); } catch (e) { staffShell("", "tasks"); return errBox(e); }
  staffShell("", "tasks");
  if (d.assignment.kind === "task") return drawStaffVazifa(d);
  const a = d.assignment, s = d.summary;
  document.getElementById("stf").innerHTML = `
    <p><a href="#/xodim/topshiriqlar">‹ Topşiriqlar</a></p>
    <div class="page-title"><h1>${esc(a.title)}</h1><p>${esc(subjName(a.subject))}, ${a.q_count} ta savol, muddat ${esc(fmtDay(a.deadline))}, ötiş ${a.pass_pct}%</p></div>
    <div class="adm-stats">
      <div class="p"><b>${s.passed}</b><span>ötdi</span></div><div><b>${s.failed}</b><span>ötmadi</span></div>
      <div><b>${s.started}</b><span>boşlagan</span></div><div><b>${s.none}</b><span>bajarmagan</span></div>
    </div>
    <div class="start-row">
      ${stf.me.role === "rahbar" ? "" : `<button class="btn btn-firuza" onclick="staffTaskRemind(${a.id}, this)">Bajarmaganlarga eslatma yuboriş</button>`}
      <button class="btn btn-line" onclick="staffTaskXlsx(${a.id})">Excelʼga yuklab oliş</button>
      <span id="rmsg" class="note"></span>
    </div>
    ${taskEditHTML(a)}
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>F.I.Ş</th><th>Tuman</th><th>Maktab</th><th>Holat</th><th>Natija</th></tr></thead>
      <tbody>${d.rows.map(r => `<tr><td>${esc(r.full_name)}</td><td>${esc(r.tuman || "")}</td><td>${esc(r.maktab || "")}</td>
        <td><span class="st ${TASK_STATE[r.state][1]}">${TASK_STATE[r.state][0]}</span></td>
        <td>${r.status === "done" ? `${r.score}/${r.total} (${Math.round(r.score * 100 / r.total)}%)` : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="note">Bu topşiriq uçun öqituvçi yöq</td></tr>`}</tbody>
    </table></div>`;
}
async function staffTaskRemind(id, btn) {
  btn.disabled = true;
  try { const r = await staffApi("task_remind", { id }); document.getElementById("rmsg").textContent = `Eslatma ${r.sent} ta öqituvçiga yuborildi.`; }
  catch (e) { if (e.message !== "401") document.getElementById("rmsg").textContent = e.message; }
  btn.disabled = false;
}
async function staffTaskXlsx(id) {
  try {
    const blob = await staffApi("task_xlsx", null, "&id=" + id);
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `topshiriq-${id}.xlsx`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (e) { if (e.message !== "401") document.getElementById("rmsg").textContent = e.message; }
}

function staffHeaders() {
  const tok = localStorage.getItem(STAFF_KEY);
  return tok ? { "x-staff": tok } : { "x-admin-password": sessionStorage.getItem("edumalaka_admin") || "" };
}
async function bankImage(inp) {
  const box = document.getElementById("qimg"), f = inp.form;
  if (!inp.files[0]) return;
  box.innerHTML = `<p class="note">Rasm yuklanmoqda…</p>`;
  try {
    const d = await uploadFile(inp.files[0], staffHeaders());
    f.image.value = d.url;
    box.innerHTML = `<img class="q-img" src="${esc(d.url)}" alt=""><button type="button" class="btn btn-line btn-sm" onclick="bankImageClear()">Rasmni olib taşlaş</button>`;
  } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; }
}
function bankImageClear() { const f = document.querySelector("form.qedit"); f.image.value = ""; f.img.value = ""; document.getElementById("qimg").innerHTML = ""; }

/* ---------- Vazifa (matn va fayl bilan) ---------- */
function taskKind(sel) {
  const f = sel.form, isTask = sel.value === "task";
  f.querySelectorAll(".only-test").forEach(e => e.hidden = isTask);
  f.querySelectorAll(".only-task").forEach(e => e.hidden = !isTask);
}
async function staffVazifaCreate(f) {
  const msg = document.getElementById("tmsg"), btn = f.querySelector("button.btn-firuza");
  msg.textContent = ""; btn.disabled = true;
  try {
    const ids = [];
    for (const file of [...f.files.files].slice(0, 5)) { msg.textContent = `«${file.name}» yuklanmoqda…`; ids.push((await uploadFile(file, staffHeaders())).id); }
    msg.textContent = "Yuborilmoqda…";
    const r = await staffApi("task_create", { kind: "task", title: f.title.value, subject: f.subject.value, deadline: f.deadline.value, body: f.body.value, files: ids });
    location.hash = "#/xodim/topshiriq/" + r.assignment.id;
  } catch (e) { if (e.message !== "401") msg.textContent = e.message; btn.disabled = false; }
}
const VZS = { none: ["Topşirmagan", ""], submitted: ["Tekşiriş kerak", "st-started"], returned: ["Qaytarilgan", "st-failed"], checked: ["Baholangan", "st-passed"] };
function drawStaffVazifa(d) {
  const a = d.assignment, s = d.summary;
  document.getElementById("stf").innerHTML = `
    <p><a href="#/xodim/topshiriqlar">‹ Topşiriqlar</a></p>
    <div class="page-title"><h1>${esc(a.title)}</h1><p>Vazifa, ${esc(subjName(a.subject))}, muddat ${esc(fmtDay(a.deadline))}</p></div>
    ${a.body || a.files.length ? `<div class="paper">${a.body ? `<p class="vz-body">${esc(a.body)}</p>` : ""}${fileLinks(a.files)}</div>` : ""}
    <div class="adm-stats">
      <div class="p"><b>${s.checked}</b><span>baholangan</span></div><div><b>${s.submitted}</b><span>tekşiriş kerak</span></div>
      <div><b>${s.returned}</b><span>qaytarilgan</span></div><div><b>${s.none}</b><span>topşirmagan</span></div>
    </div>
    <div class="start-row">
      ${stf.me.role === "rahbar" ? "" : `<button class="btn btn-firuza" onclick="staffTaskRemind(${a.id}, this)">Topşirmaganlarga eslatma yuboriş</button>`}
      <span id="rmsg" class="note"></span>
    </div>
    ${taskEditHTML(a)}
    <div id="subview"></div>
    <div class="table-scroll"><table class="adm-table">
      <thead><tr><th>F.I.Ş</th><th>Tuman</th><th>Maktab</th><th>Holat</th><th>Baho</th><th></th></tr></thead>
      <tbody>${d.rows.map(r => `<tr ${r.submission_id ? `class="clickable" onclick="staffSubmission(${a.id}, ${r.submission_id})"` : ""}><td>${esc(r.full_name)}</td><td>${esc(r.tuman || "")}</td><td>${esc(r.maktab || "")}</td>
        <td><span class="st ${VZS[r.state][1]}">${VZS[r.state][0]}</span></td><td>${r.grade ?? ""}</td><td>${r.submission_id ? "Oçiş ›" : ""}</td></tr>`).join("") || `<tr><td colspan="6" class="note">Bu vazifa uçun öqituvçi yöq</td></tr>`}</tbody>
    </table></div>`;
}
async function staffSubmission(aid, sid) {
  const box = document.getElementById("subview");
  box.innerHTML = loadingHTML;
  let s;
  try { s = await staffApi("submission", null, `&id=${aid}&sid=${sid}`); } catch (e) { box.innerHTML = `<p class="error">${esc(e.message)}</p>`; return; }
  box.innerHTML = `<div class="permit qedit">
    <h3>${esc(s.full_name)}</h3><p class="note">${esc(s.tuman || "")}, ${esc(s.maktab || "")}. Yuborilgan: ${fmtDate(new Date(s.submitted_at).getTime())}</p>
    ${s.text ? `<p class="vz-body">${esc(s.text)}</p>` : ""}${fileLinks(s.files)}
    ${stf.me.role === "rahbar" ? "" : `<form onsubmit="event.preventDefault(); staffGrade(this, ${aid}, ${sid})">
      <div class="form-grid"><div class="field"><label>Baho (0–100, ixtiyoriy)</label><input name="grade" type="number" min="0" max="100" value="${s.grade ?? ""}"></div></div>
      <div class="field"><label>Izoh</label><textarea name="feedback" rows="3">${esc(s.feedback || "")}</textarea></div>
      <p id="gmsg" class="error"></p>
      <div class="start-row"><button class="btn btn-firuza" name="ok">Baholaş</button><button type="button" class="btn btn-line" onclick="staffGrade(this.form, ${aid}, ${sid}, 'returned')">Qayta işlaşga qaytariş</button></div>
    </form>`}
  </div>`;
  box.scrollIntoView({ behavior: "smooth", block: "start" });
}
async function staffGrade(f, aid, sid, status) {
  try {
    await staffApi("grade", { id: aid, submission_id: sid, grade: f.grade.value, feedback: f.feedback.value, status: status || "checked" });
    staffTask(aid);
  } catch (e) { if (e.message !== "401") document.getElementById("gmsg").textContent = e.message; }
}


/* ---------- Parolni almaştiriş (birinçi kirişda majburiy) ---------- */
function staffPasswordPage(forced) {
  document.body.classList.remove("in-hall");
  app.innerHTML = `<section class="page"><div class="wrap"><div class="permit" style="max-width:520px">
    <h1>${forced ? "Yangi parol qöying" : "Parolni özgartiriş"}</h1>
    <p class="note">${forced ? "Administrator bergan parol vaqtinçalik. Davom etiş uçun öz parolingizni qöying. Uni hech kimga aytmang." : "Yangi parol kamida 8 belgidan iborat bölsin."}</p>
    <form onsubmit="event.preventDefault(); staffSetPassword(this)">
      <div class="field"><label for="po">Hozirgi parol${forced ? " (administrator bergan)" : ""}</label><input id="po" name="old" type="password" autocomplete="current-password" required></div>
      <div class="field"><label for="pn">Yangi parol</label><input id="pn" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
      <div class="field"><label for="pn2">Yangi parolni takrorlang</label><input id="pn2" name="password2" type="password" autocomplete="new-password" minlength="8" required></div>
      <p id="pmsg" class="error"></p>
      <div class="start-row"><button class="btn btn-firuza">Saqlaş</button>${forced ? `<button type="button" class="btn btn-line" onclick="staffLogout()">Çiqiş</button>` : `<a class="btn btn-line" href="#/xodim">Bekor qiliş</a>`}</div>
    </form>
  </div></div></section>`;
}
async function staffSetPassword(f) {
  const msg = document.getElementById("pmsg");
  msg.textContent = "";
  if (f.password.value !== f.password2.value) { msg.textContent = "Yangi parollar bir xil emas"; return; }
  try {
    const d = await staffApi("set_password", { old: f.old.value, password: f.password.value });
    localStorage.setItem(STAFF_KEY, d.token);
    rememberMe(d.staff);
    location.hash = "#/xodim";
    pageStaff();
  } catch (e) { if (e.message !== "401") msg.textContent = e.message; }
}

/* ---------- Xabarlar: rahbariyat → metodistlar ---------- */
async function staffMsgs() {
  staffShell(loadingHTML, "msgs");
  let d;
  try { await ensureMe(); d = await staffApi("msgs"); } catch (e) { staffShell("", "msgs"); return errBox(e); }
  staffShell("", "msgs");
  stf.msgs = d;
  const role = stf.me.role;
  const day = s => s ? fmtDay(s) : "";
  const when = s => s ? fmtDate(new Date(s).getTime()) : "";
  const box = document.getElementById("stf");
  if (role === "metodist") {
    box.innerHTML = `<div class="page-title"><h1>Xabarlar</h1><p>Rahbariyatdan kelgan xabar va topşiriqlar.</p></div>
      ${d.inbox.map(m => `<div class="msg-card ${m.read_at ? "" : "unread"}">
        <div class="msg-head"><span class="st ${m.kind === "topshiriq" ? "st-started" : ""}">${m.kind === "topshiriq" ? "Topşiriq" : "Xabar"}</span>
          <b>${esc(m.title)}</b><span class="note">${esc(m.from_name)}, ${when(m.created_at)}${m.deadline ? `, muddat ${day(m.deadline)}` : ""}</span></div>
        ${m.body ? `<p class="vz-body">${esc(m.body)}</p>` : ""}
        ${m.kind === "topshiriq"
          ? (m.done_at ? `<p class="ok-box">✓ Bajarildi, ${when(m.done_at)}${m.reply ? `: ${esc(m.reply)}` : ""}</p>`
            : `<form onsubmit="event.preventDefault(); staffMsgMark(${m.id}, true, this)"><div class="field"><label>Javob yoki hisobot (ixtiyoriy)</label><textarea name="reply" rows="2"></textarea></div>
               <div class="start-row"><button class="btn btn-firuza">Bajarildi</button>${m.read_at ? "" : `<button type="button" class="btn btn-line" onclick="staffMsgMark(${m.id}, false)">Öqidim</button>`}</div></form>`)
          : (m.read_at ? `<p class="note">Öqildi, ${when(m.read_at)}</p>` : `<button class="btn btn-line" onclick="staffMsgMark(${m.id}, false)">Öqidim</button>`)}
      </div>`).join("") || `<p class="note">Hozirça xabar yöq.</p>`}`;
    return;
  }
  const canSend = role === "rahbar" || role === "admin";
  box.innerHTML = `<div class="page-title"><h1>Metodistlarga xabarlar</h1><p>Xabar yoki topşiriq har bir metodistning kabinetida körinadi. Kim öqigani va bajargani şu yerda belgilanadi.</p></div>
    ${canSend ? `<form class="permit qedit" onsubmit="event.preventDefault(); staffMsgSend(this)">
      <h3>Yangi xabar</h3>
      <div class="form-grid">
        <div class="field"><label>Turi</label><select name="kind" onchange="this.form.querySelector('.only-task').hidden = this.value !== 'topshiriq'"><option value="xabar">Xabar</option><option value="topshiriq">Topşiriq (bajarilişi kuzatiladi)</option></select></div>
        <div class="field"><label>Kimga</label><select name="to" onchange="this.form.querySelector('.pick').hidden = this.value !== 'pick'"><option value="all">Barça metodistlarga</option><option value="pick">Tanlanganlarga</option></select></div>
        <div class="field only-task" hidden><label>Muddat</label><input type="date" name="deadline"></div>
      </div>
      <div class="field pick" hidden><label>Metodistlar</label><div class="checks">${d.metodists.map(m => `<label><input type="checkbox" name="m" value="${m.id}"> ${esc(m.full_name)} <span class="note">(${(m.subjects || []).map(subjName).join(", ")})</span></label>`).join("") || `<span class="note">Faol metodist yöq</span>`}</div></div>
      <div class="field"><label>Mavzu</label><input name="title" required maxlength="150"></div>
      <div class="field"><label>Matn</label><textarea name="body" rows="4"></textarea></div>
      <p id="mmsg" class="error"></p>
      <button class="btn btn-firuza">Yuboriş</button>
    </form>` : ""}
    ${d.sent.map(m => {
      const read = m.to.filter(r => r.read_at).length, done = m.to.filter(r => r.done_at).length;
      return `<div class="msg-card">
        <div class="msg-head"><span class="st ${m.kind === "topshiriq" ? "st-started" : ""}">${m.kind === "topshiriq" ? "Topşiriq" : "Xabar"}</span>
          <b>${esc(m.title)}</b><span class="note">${esc(m.from_name)}, ${when(m.created_at)}${m.deadline ? `, muddat ${day(m.deadline)}` : ""}. ${m.to_all ? "Barça metodistlarga" : m.to.length + " ta metodistga"}</span></div>
        ${m.body ? `<p class="vz-body">${esc(m.body)}</p>` : ""}
        <details><summary>Öqidi: ${read} / ${m.to.length}${m.kind === "topshiriq" ? `, bajardi: ${done} / ${m.to.length}` : ""}</summary>
          <table class="adm-table"><tbody>${m.to.map(r => `<tr><td>${esc(r.name)}</td><td>${r.read_at ? "öqidi" : `<span class="note">öqimagan</span>`}</td>${m.kind === "topshiriq" ? `<td>${r.done_at ? `<span class="st st-passed">bajardi</span> ${esc(r.reply || "")}` : `<span class="note">bajarmagan</span>`}</td>` : ""}</tr>`).join("")}</tbody></table>
        </details></div>`; }).join("") || `<p class="note">Hali xabar yuborilmagan.</p>`}`;
}
async function staffMsgSend(f) {
  const msg = document.getElementById("mmsg");
  msg.textContent = "";
  const to = f.to.value === "pick" ? [...f.querySelectorAll("input[name=m]:checked")].map(x => Number(x.value)) : "all";
  if (Array.isArray(to) && !to.length) { msg.textContent = "Kamida bitta metodistni tanlang"; return; }
  try { await staffApi("msg_send", { kind: f.kind.value, to, deadline: f.deadline.value, title: f.title.value, body: f.body.value }); staffMsgs(); }
  catch (e) { if (e.message !== "401") msg.textContent = e.message; }
}
async function staffMsgMark(id, done, f) {
  try { await staffApi("msg_mark", { id, done, reply: f ? f.reply.value : "" }); staffMsgs(); }
  catch (e) { if (e.message !== "401") alert(e.message); }
}
