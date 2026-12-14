"use strict";
const $ = (id) => document.getElementById(id);
const S = chrome.storage.session;
const send = (m) => chrome.runtime.sendMessage(m).catch(() => {});
let WIN = null; chrome.windows.getCurrent().then((w) => { WIN = w.id; }).catch(() => {});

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
  }
  $("notice").hidden = !k.notice; $("notice").textContent = k.notice || "";
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === "session") render(); });
$("doneBtn").onclick = () => send({ t: "cmd", cmd: "done" });
$("skipBtn").onclick = () => send({ t: "cmd", cmd: "skip" });
$("badBtn").onclick = () => send({ t: "cmd", cmd: "bad" });
$("startBtn").onclick = () => send({ t: "cmd", cmd: "next" });
$("rerunBtn").onclick = async () => { if (WIN == null) { try { WIN = (await chrome.windows.getCurrent()).id; } catch (e) { /* noop */ } } send({ t: "rerun", windowId: WIN }); };
$("toolBtn").onclick = () => send({ t: "showTool" });
render();
