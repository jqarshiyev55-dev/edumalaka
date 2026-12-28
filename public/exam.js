/* Imtihon oynasi: barça test rejimlari (simulyatsiya, mavzu, maşq, topşiriq) şu bitta körinişda işlaydi.
   Har bir rejim EX adapterini beradi: savollar, javoblar, bloklar, vaqt va tugmalar. */
let EX = null;
let examPaused = false;
let sheetOpen = false;
let examTimer = null;

function examStart(adapter) {
  EX = adapter;
  examPaused = false;
  sheetOpen = false;
  examRender();
}

function examRender() {
  const a = EX;
  if (!a) return;
  clearInterval(examTimer);
  clearInterval(timerId);
  document.body.classList.add("in-hall");
  const i = a.index(), q = a.q(i), total = a.count();
  const blocks = a.blocks();
  const bi = Math.max(0, blocks.findIndex(b => i >= b.from && i < b.to));
  const answered = a.answeredCount();
  const t = a.timeLeft ? a.timeLeft() : null;
  const used = t !== null && a.totalTime ? Math.min(100, Math.round(((a.totalTime - t) / a.totalTime) * 100)) : 0;
  const chosen = a.answer(i);
  const st = a.state ? a.state(i) : null; // maşqda: { answer, choice, correct }
  const opt = (o, k) => {
    let cls = chosen === k ? "picked" : "";
    if (st) { if (k === st.answer) cls = "correct"; else if (k === st.choice) cls = "wrong"; }
    return `<button class="xm-opt option ${cls}" role="radio" aria-checked="${chosen === k}" ${st || examPaused ? "disabled" : ""} onclick="EX.choose(${k})">
      <span class="letter">${LETTERS[k]}</span><span class="t">${esc(o)}</span></button>`;
  };
  const cell = (j) => {
    const s = a.state ? a.state(j) : null, ans = a.answer(j);
    const cls = [ans !== undefined && ans !== null ? "is-a" : "", a.flag && a.flag(j) ? "is-f" : "", j === i ? "is-c" : "", s ? (s.correct ? "is-ok" : "is-bad") : ""].join(" ");
    return `<button class="xm-cell ${cls}" onclick="examJump(${j})" aria-label="${j + 1}-savol${ans !== undefined && ans !== null ? ", javob " + LETTERS[ans] : ""}"><span>${j + 1}</span><b>${ans !== undefined && ans !== null ? LETTERS[ans] : ""}</b></button>`;
  };
  const last = i + 1 >= total;
  app.innerHTML = `
  <div class="xm ${sheetOpen ? "sheet-open" : ""}">
    <div class="xm-wrap">
      <section class="xm-card">
        <header class="xm-head">
          <div class="xm-title"><b>${esc(a.title)}</b><span>${esc(blocks[bi] ? blocks[bi].title : "")}</span></div>
          <div class="xm-tools">
            ${a.report ? `<button class="xm-objection" onclick="examReport()" title="Savolda xato bölsa, test masʼuliga yozing">Eʼtiroz</button>` : ""}
            ${t !== null
              ? `<div class="xm-clock ${t <= 300 ? "low" : ""}" aria-label="Qolgan vaqt"><b id="xmClock">${fmtTime(t)}</b><span>${examPaused ? "töxtatilgan" : "qolgan vaqt"}</span></div>`
              : `<div class="xm-clock"><b>${answered}/${total}</b><span>javob berildi</span></div>`}
          </div>
        </header>
        ${t !== null ? `<div class="xm-time" aria-hidden="true"><i id="xmBar" style="width:${used}%"></i></div>` : ""}
        <div class="xm-body">
          ${examPaused ? `<div class="xm-paused"><b>Imtihon töxtatildi</b><p>Vaqt hisoblanmayapti. Tayyor bölganingizda davom eting.</p><button class="btn btn-zafaron" onclick="examPause()">Davom etiş</button></div>` : `
          <div class="xm-qno" aria-hidden="true">${i + 1}</div>
          <p class="q-text">${esc(q.q)}</p>${qImg(q)}
          <div id="opts" class="xm-opts" role="radiogroup" aria-label="${i + 1}-savol variantlari">${q.options.map(opt).join("")}</div>
          <div id="fb">${a.feedback ? a.feedback(i) : ""}</div>`}
        </div>
        <div class="xm-nav">
          <button class="btn btn-line" onclick="examGo(-1)" ${i === 0 || examPaused ? "disabled" : ""}>Oldingi</button>
          ${a.flag ? `<button class="flag-btn ${a.flag(i) ? "on" : ""}" onclick="EX.toggleFlag(); examRender()" ${examPaused ? "disabled" : ""}>${a.flag(i) ? "Belgilangan" : "Keyinroq qaytiş"}</button>` : "<span></span>"}
          ${last ? `<button class="btn btn-zafaron" onclick="EX.finish()" ${examPaused ? "disabled" : ""}>Yakunlaş</button>`
                 : `<button class="btn btn-firuza" onclick="examGo(1)" ${examPaused || (a.lockNext && a.lockNext(i)) ? "disabled" : ""}>Keyingi</button>`}
        </div>
      </section>
      <aside class="xm-sheet" aria-label="Javoblar varaqasi">
        <div class="xm-actions">
          ${a.pausable ? `<button class="xm-pause" onclick="examPause()">${examPaused ? "Davom etiş" : "Töxtatiş"}</button>` : ""}
          <button class="xm-finish" onclick="EX.finish()">Yakunlaş</button>
        </div>
        ${a.who ? `<p class="xm-who">${esc(a.who)}</p>` : ""}
        ${blocks.map(b => {
          const n = b.to - b.from;
          let done = 0; for (let j = b.from; j < b.to; j++) if (a.answer(j) !== undefined && a.answer(j) !== null) done++;
          return `<div class="xm-block"><div class="xm-block-head"><span>${esc(b.title)}</span><span>${done}/${n}</span></div>
            <div class="xm-grid">${Array.from({ length: n }, (_, k) => cell(b.from + k)).join("")}</div></div>`;
        }).join("")}
        <div class="xm-legend">
          <span><i class="is-a"></i>Javob berilgan</span><span><i></i>Javobsiz: ${total - answered}</span>${a.flag ? `<span><i class="is-f"></i>Keyinroq qaytiş</span>` : ""}
        </div>
        <button class="btn btn-line xm-close" onclick="toggleSheet(false)">Savolga qaytiş</button>
      </aside>
    </div>
    <div class="xm-dock">
      <button onclick="toggleSheet()" aria-expanded="${sheetOpen}">Javoblar varaqasi <b>${answered}/${total}</b></button>
      ${t !== null ? `<span class="xm-dock-clock" id="xmClockM">${fmtTime(t)}</span>` : ""}
    </div>
    <div id="xmModal"></div>
  </div>`;
  if (t !== null && !examPaused && a.tick) {
    examTimer = setInterval(() => {
      const left = a.tick();
      const c = document.getElementById("xmClock"), m = document.getElementById("xmClockM"), bar = document.getElementById("xmBar");
      if (c) { c.textContent = fmtTime(left); c.parentElement.classList.toggle("low", left <= 300); }
      if (m) m.textContent = fmtTime(left);
      if (bar && a.totalTime) bar.style.width = Math.min(100, Math.round(((a.totalTime - left) / a.totalTime) * 100)) + "%";
      if (left <= 0) { clearInterval(examTimer); a.finish(true); }
    }, 1000);
  }
}
function examGo(step) { EX.go(step); sheetOpen = false; examRender(); window.scrollTo(0, 0); }
function examJump(j) { EX.jump(j); sheetOpen = false; examRender(); window.scrollTo(0, 0); }
function examPause() { examPaused = !examPaused; examRender(); }
function toggleSheet(force) { sheetOpen = force === undefined ? !sheetOpen : force; document.querySelector(".xm").classList.toggle("sheet-open", sheetOpen); }
function examStop() { clearInterval(examTimer); EX = null; examPaused = false; document.body.classList.remove("in-hall"); }

// Eʼtiroz: savolda xato bölsa, test masʼuliga yuboriladi
function examReport() {
  const i = EX.index(), info = EX.report(i);
  document.getElementById("xmModal").innerHTML = `<div class="xm-modal" role="dialog" aria-modal="true" aria-labelledby="xmrT">
    <form class="xm-modal-box" onsubmit="event.preventDefault(); examReportSend(this)">
      <h3 id="xmrT">${i + 1}-savolga eʼtiroz</h3>
      <p class="note">Savolda yoki variantlarda xato bölsa, nimasi notöğri ekanini yozing. Test masʼuli tekşirib, tuzatadi.</p>
      <textarea name="text" rows="4" required minlength="5" maxlength="1000" placeholder="Masalan: töğri javob variantlar orasida yöq"></textarea>
      <input type="hidden" name="subject" value="${esc(info.subject)}"><input type="hidden" name="qid" value="${info.qid ?? ""}">
      <p class="form-msg"></p>
      <div class="adm-actions"><button class="btn btn-firuza">Yuboriş</button><button type="button" class="btn btn-line" onclick="document.getElementById('xmModal').innerHTML=''">Bekor qiliş</button></div>
    </form></div>`;
  document.querySelector("#xmModal textarea").focus();
}
async function examReportSend(f) {
  const msg = f.querySelector(".form-msg");
  try {
    const h = { "Content-Type": "application/json" };
    const tok = localStorage.getItem("edumalaka_login");
    if (tok) h["x-login"] = tok;
    const res = await fetch("/api/report", { method: "POST", headers: h, body: JSON.stringify({ subject: f.subject.value, qid: f.qid.value === "" ? null : Number(f.qid.value), text: f.text.value }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "Yuborib bölmadi");
    f.innerHTML = `<h3>Rahmat!</h3><p>Eʼtirozingiz test masʼuliga yuborildi.${tok ? " Javob Telegram botingizga keladi." : ""}</p><div class="adm-actions"><button type="button" class="btn btn-firuza" onclick="document.getElementById('xmModal').innerHTML=''">Imtihonga qaytiş</button></div>`;
  } catch (e) { msg.className = "form-msg error"; msg.textContent = e.message; }
}

// Klaviatura: A–D yoki 1–4 javob, ← → savollar orasida
document.addEventListener("keydown", (e) => {
  if (!EX || !document.body.classList.contains("in-hall") || examPaused) return;
  if (e.target.closest("textarea, input")) return;
  const k = e.key.toUpperCase();
  const idx = "ABCD".indexOf(k) >= 0 ? "ABCD".indexOf(k) : "1234".indexOf(k);
  if (idx >= 0 && idx < EX.q(EX.index()).options.length && !(EX.state && EX.state(EX.index()))) { EX.choose(idx); return; }
  if (e.key === "ArrowRight" && EX.index() + 1 < EX.count() && !(EX.lockNext && EX.lockNext(EX.index()))) examGo(1);
  if (e.key === "ArrowLeft" && EX.index() > 0) examGo(-1);
});
