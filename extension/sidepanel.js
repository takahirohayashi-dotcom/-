"use strict";
const $ = (id) => document.getElementById(id);
const S = chrome.storage.session;
const send = (m) => chrome.runtime.sendMessage(m).catch(() => {});
let WIN = null; chrome.windows.getCurrent().then((w) => { WIN = w.id; }).catch(() => {});

// 入れた一文の根拠: 事実・AIの提案・登録した事例を色分けし、出典を開けるようにする
const SEG = { f: "事実(出典あり)", g: "AIが考えた提案", c: "登録した事例", t: "例文の決まった文" };
function evView(e) {
  const el = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt) x.textContent = txt; return x; };
  const b = el("div", "ev"); b.append(el("b", "", e.out ? "この一文の根拠(まだ本文に入っていません)" : "入れた一文の根拠"));
  const p = el("p"); e.seg.forEach(([k, x]) => p.append(el("span", "s" + k, x))); b.append(p);
  const lg = el("div", "lg"); Object.keys(SEG).forEach((k) => { if (e.seg.some((x) => x[0] === k)) lg.append(el("span", "s" + k, SEG[k])); }); b.append(lg);
  if (e.line || e.fact) b.append(el("div", "", "元の文章: 「" + (e.line || e.fact) + "」"));
  const s = el("div", "", "出典: "); if (e.url) { const a = el("a", "", e.from + "を開く"); a.href = e.url; a.target = "_blank"; a.rel = "noopener noreferrer"; s.append(a); } else s.append(e.from); b.append(s);
  if (!e.checked) b.append(el("div", "wn", "⚠ AIの見直しができていません。事実の部分を必ず確認してください"));
  return b;
}
async function render() {
  const k = await S.get(["view", "toast", "notice", "workTabId", "toolTabId"]);
  const v = k.view || {}, started = !!(v.started && !v.finished);
  $("idle").hidden = started; $("run").hidden = !started;
  $("startBtn").hidden = !(k.toolTabId != null && !v.started && !v.finished && /準備完了/.test(v.label || ""));
  if (v.finished) { $("idle").querySelector(".big").textContent = "✓ 完了しました"; } else { $("idle").querySelector(".big").textContent = "準備ができています"; }
  $("label").textContent = v.label || "-";
  let host = ""; try { host = v.url ? new URL(v.url).hostname : ""; } catch (e) { host = ""; } $("host").textContent = host;
  const m = String(v.label || "").match(/(\d+)\s*\/\s*(\d+)/); $("barFill").style.width = m ? Math.round((+m[1] / +m[2]) * 100) + "%" : "0";
  $("doneBtn").textContent = v.more ? "✓ 送信した → 済にして次へ" : "✓ 送信した → 済にして終了";
  $("skipBtn").textContent = v.more ? "スキップ → 次へ" : "スキップして終了";
  $("badBtn").textContent = v.more ? "要確認 → 次へ" : "要確認にして終了";
  const t = k.toast, box = $("toast"); box.textContent = "";
  if (t && t.tabId === k.workTabId && Array.isArray(t.lines) && t.lines.length) {
    const d = document.createElement("div"); d.className = "note " + (/^(ok|warn|err)$/.test(t.kind) ? t.kind : "ok"); d.textContent = t.lines.join("\n"); box.appendChild(d);
    if (t.ev) box.appendChild(evView(t.ev));
  }
  $("notice").hidden = !k.notice; $("notice").textContent = k.notice || "";
}
// ---- 覚えたこと
const KN = { company: "会社名", department: "部署", position: "役職", sei: "姓", mei: "名", fullname: "氏名", kana_sei: "セイ", kana_mei: "メイ", kana: "フリガナ", email: "メール", email_confirm: "メール(確認)", phone: "電話", zip: "郵便番号", prefecture: "都道府県", city: "市区町村", address: "住所", building: "建物名", website: "サイトURL", subject: "件名", message: "本文", none: "入力しない" };
const sigName = (s) => s.replace(/^[a-z]\|(n:)?/, "").replace(/\|p:/, " ").trim() || "(見出しなし)";
async function renderLearn() {
  const { learn } = await chrome.storage.local.get("learn"), l = learn || {}, rows = [];
  (l.intros || []).forEach((y) => rows.push(["intros", y.x, "一文のお手本" + (y.k ? "(" + y.k + ")" : "") + ":「" + y.x + "」", y.t]));
  Object.keys(l.kinds || {}).forEach((s) => rows.push(["kinds", s, "「" + sigName(s) + "」→ " + (KN[l.kinds[s].k] || l.kinds[s].k), l.kinds[s].t]));
  Object.keys(l.picks || {}).forEach((s) => { if (s !== "inq" && l.picks[s].list.length) rows.push(["picks", s, "「" + sigName(s) + "」→ " + l.picks[s].list[0].v.join("、") + " を選ぶ", l.picks[s].t]); });
  rows.sort((a, b) => b[3] - a[3]);
  $("learnN").textContent = rows.length; $("learnOn").checked = !l.off; $("learnClear").hidden = !rows.length;
  const ul = $("learnList"); ul.textContent = "";
  rows.slice(0, 200).forEach((r) => {
    const li = document.createElement("li"), sp = document.createElement("span"), b = document.createElement("button");
    sp.textContent = r[2]; b.textContent = "消す"; b.setAttribute("aria-label", r[2] + " を消す"); b.onclick = () => send({ t: "learnDel", g: r[0], key: r[1] });
    li.append(sp, b); ul.appendChild(li);
  });
}
$("learnOn").onchange = () => send({ t: "learnOff", off: !$("learnOn").checked });
$("learnClear").onclick = () => {   // 2回押しで確定
  const b = $("learnClear"); if (b.dataset.armed) { delete b.dataset.armed; b.textContent = "覚えたことをすべて消す"; send({ t: "learnClear" }); return; }
  b.dataset.armed = "1"; b.textContent = "本当に消す(もう一度押す)"; setTimeout(() => { delete b.dataset.armed; b.textContent = "覚えたことをすべて消す"; }, 5000);
};
chrome.storage.onChanged.addListener((ch, area) => { if (area === "session") render(); else renderLearn(); });
renderLearn();
$("doneBtn").onclick = () => send({ t: "cmd", cmd: "done" });
$("skipBtn").onclick = () => send({ t: "cmd", cmd: "skip" });
$("badBtn").onclick = () => send({ t: "cmd", cmd: "bad" });
$("startBtn").onclick = () => send({ t: "cmd", cmd: "next" });
$("rerunBtn").onclick = async () => { if (WIN == null) { try { WIN = (await chrome.windows.getCurrent()).id; } catch (e) { /* noop */ } } send({ t: "rerun", windowId: WIN }); };
$("toolBtn").onclick = () => send({ t: "showTool" });
render();
