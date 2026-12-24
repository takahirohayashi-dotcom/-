"use strict";
const FC = FormCore;
const $ = id => document.getElementById(id);
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できない環境でも動作は続ける */ } } };
const SENDER_FIELDS = [["company", "会社名"], ["department", "部署"], ["position", "役職"], ["website", "自社サイトURL"],
  ["sei", "姓"], ["mei", "名"], ["kana_sei", "セイ"], ["kana_mei", "メイ"], ["email", "メールアドレス"], ["phone", "電話番号"],
  ["zip", "郵便番号"], ["prefecture", "都道府県"], ["address", "住所"]];
const OLD_ANGLE = "イベントへの協賛・タイアップのご提案", ANGLE = "展示会ブース・ポップアップ・新商品PRなどを、貴社に合わせて企画から提案";
const NOTE_COLS = ["きっかけ", "出展情報"];   // この名前の列があれば、提案の一文の材料としてAIに渡す(公開情報だけを書いてもらう)
const DEFAULT_SETTINGS = {
  sender: Object.fromEntries(SENDER_FIELDS.map(([k]) => [k, ""])),
  subject: "{company}様へのご提案のご相談", message: FC.DEFAULT_MESSAGE,
  inquiry_type_prefer: ["営業", "提案", "協業", "パートナー", "法人", "その他", "other"], templates: [],
  ai: { url: "", token: "", key: "", model: "", classify: true, judge: true, intro: true, angle: ANGLE, introFallback: "", kind: "", types: null, cases: null },
};
const STATUS_LABEL = { done: ["済", "done"], skipped_by_user: ["スキップ", "skip"], needs_check: ["要確認", "bad"] };
let SETTINGS, TEAM = [], TPL = [], LEADS = { headers: [], rows: [], ccol: "", ucol: "" }, SEL = new Set(), RESULTS = [], RESMAP = new Map(), BM_MIN = "";
let RUN = null;   // {queue:[rowIdx...], pos, total, current}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const say = (id, t, c) => { const e = $(id); e.textContent = t; e.className = "msg " + (c || ""); };

// ================================================================ 設定 / テンプレ
// 差し込みの書き方のゆれ(全角の｛｝・余分な空白・AI_INTRO のような大文字)を直す。直さないと、差し込みの文字がそのまま相手に送られてしまうため
const KNOWN_KEYS = ["company", "my_company", "ai_intro", ...SENDER_FIELDS.map(([k]) => k)];
function fixKeys(t) {
  return String(t || "").replace(/[{｛]([^{}｛｝\n]{1,40})[}｝]/g, (m, k) => {
    const x = k.trim(), n = x.normalize("NFKC").toLowerCase().replace(/[\s-]+/g, "_"); return "{" + (KNOWN_KEYS.includes(n) ? n : x) + "}";
  });
}
function loadSettings() {
  const s = LS.get("ff_settings", {});
  SETTINGS = Object.assign({}, DEFAULT_SETTINGS, s); SETTINGS.sender = Object.assign({}, DEFAULT_SETTINGS.sender, s.sender || {});
  SETTINGS.subject = fixKeys(SETTINGS.subject); SETTINGS.message = fixKeys(SETTINGS.message);
  if (s.ai && Array.isArray(s.ai.types) && s.ai.types.length) {
    const v = typesFresh(s.ai.types, LS.get("ff_typenames", TYPES0)); if (JSON.stringify(v) !== JSON.stringify(s.ai.types)) { SETTINGS.ai = Object.assign({}, s.ai, { types: v }); LS.set("ff_settings", Object.assign({}, s, { ai: SETTINGS.ai })); }
  }
  LS.set("ff_typenames", [...new Set(LS.get("ff_typenames", TYPES0).concat((window.__TYPES || []).map(t => t.n)))].slice(0, 40));
}
function collectSettings() {
  const s = JSON.parse(JSON.stringify(SETTINGS));
  document.querySelectorAll("[data-k]").forEach(i => { s.sender[i.dataset.k] = i.value.trim(); });
  ["subject", "message"].forEach(k => { const v = fixKeys($(k).value); if (v !== $(k).value) $(k).value = v; });
  s.subject = $("subject").value.trim(); s.message = $("message").value;
  s.inquiry_type_prefer = $("prefer").value.replace(/、/g, ",").split(",").map(x => x.trim()).filter(Boolean);
  s.ai = { web: $("aiWeb").checked, angle: $("aiAngle").value.trim(), introFallback: $("aiIntroFallback").value.trim(), kind: SETTINGS.ai.kind || "", types: typesRead(), cases: (v => (JSON.stringify(v) === JSON.stringify(window.__CASES || []) ? null : v))($("aiCases").value.split("\n").map(x => x.trim()).filter(Boolean)), key: $("aiKey").value.replace(/\s+/g, ""), model: $("aiModel").value.trim(), url: $("aiUrl").value.trim(), token: $("aiToken").value.trim(), classify: $("aiClassify").checked, judge: $("aiJudge").checked, intro: $("aiIntro").checked };
  return s;
}
function saveSettings(msg = true) { SETTINGS = collectSettings(); { const k = (SETTINGS.ai && SETTINGS.ai.key) || ""; if (k) say("aiMsg", /^[\w.~+\/=-]{20,300}$/.test(k) ? "Geminiのキーを読み込みました(" + k.slice(0, 3) + "…" + k.slice(-3) + "、" + k.length + "文字)。ブックマークを作り直してください" : "キーの形式が読み取れません。Google AI Studio で発行したキーをそのまま貼ってください", /^[\w.~+\/=-]{20,300}$/.test(k) ? "good" : "err"); } LS.set("ff_settings", SETTINGS); refreshBookmarklet(); renderCtl(); if (msg) say("setMsg", "保存しました。ブックマークボタンも更新されました(ブックマーク済みの場合は貼り替えてください)", "good"); }
function renderTpl(sel) {
  TPL = [...TEAM.map(t => ({ ...t, team: true })), ...(SETTINGS.templates || [])];
  const opt = (t, i) => `<option value="${i}">${esc(t.name)}</option>`;
  const team = TPL.map((t, i) => t.team ? opt(t, i) : "").join(""), mine = TPL.map((t, i) => t.team ? "" : opt(t, i)).join("");
  $("tplSel").innerHTML = '<option value="">(現在の内容のまま)</option>' + (team ? `<optgroup label="会社共通">${team}</optgroup>` : "") + (mine ? `<optgroup label="マイテンプレ">${mine}</optgroup>` : "");
  if (sel !== undefined) $("tplSel").value = sel;
}
function applyTpl() {
  const i = $("tplSel").value; if (i === "") return; const t = TPL[i];
  $("subject").value = t.subject; $("message").value = t.message; $("tplName").value = t.team ? "" : t.name;
  say("setMsg", t.team ? "会社共通テンプレを読み込みました(編集して別名で保存できます)" : "", "good");
}
function saveTpl() {
  const name = $("tplName").value.trim();
  if (!name) return say("setMsg", "テンプレート名を入力してください", "err");
  if (TEAM.some(t => t.name === name)) return say("setMsg", "会社共通テンプレと同じ名前は使えません。別の名前で保存してください", "err");
  SETTINGS = collectSettings();
  SETTINGS.templates = (SETTINGS.templates || []).filter(t => t.name !== name).concat([{ name, subject: SETTINGS.subject, message: SETTINGS.message }]);
  LS.set("ff_settings", SETTINGS); refreshBookmarklet(); renderTpl(); $("tplSel").value = String(TPL.findIndex(t => !t.team && t.name === name)); say("setMsg", "テンプレを保存しました", "good");
}
function delTpl() {
  const i = $("tplSel").value;
  if (i === "" || TPL[i].team) return say("setMsg", "削除できるのはマイテンプレのみです", "err");
  SETTINGS = collectSettings(); SETTINGS.templates = SETTINGS.templates.filter(t => t.name !== TPL[i].name);
  LS.set("ff_settings", SETTINGS); renderTpl(); say("setMsg", "削除しました", "good");
}
function preview() {
  saveSettings(false);
  const v = FC.buildValues(SETTINGS, { _company: "サンプル株式会社", ai_intro: "(ここに、AIが相手に合わせた一文を入れます)" });
  const p = $("pv"); p.hidden = false; p.textContent = "【件名】" + v.subject + "\n\n" + v.message;
  const bad = FC.unresolved(v.subject + "\n" + v.message);
  say("setMsg", bad.length ? "⚠ 未設定の差し込み: " + bad.map(w => "{" + w + "}").join("、") + "(リストの列名と一致する場合のみ実行時に置き換わります)" : "", "err");
}

// ================================================================ ブックマークレット
let BM_VER = "";
// 提案まで書くときに使う自社の事例(未設定なら会社共通の事例)。「きっかけだけ」のときは渡さない
function aiCases(ai) {
  const c = (Array.isArray(ai.cases) ? ai.cases : window.__CASES || []).map(x => String(x).replace(/[<>{}]/g, "").slice(0, 140)).filter(x => x.length >= 6).slice(0, 12);
  return c.length ? c : undefined;
}
// ---- 営業対象の種類と例文(未設定なら会社共通のもの)
const cleanType = t => ({ n: String(t && t.n || "").replace(/[<>{}]/g, "").trim().slice(0, 30), w: String(t && t.w || "").replace(/[<>{}]/g, "").trim().slice(0, 80), x: String(t && t.x || "").replace(/[<>{}]/g, "").replace(/\s+/g, " ").trim().slice(0, 400) });
function typeList(ai) { return (Array.isArray(ai.types) ? ai.types : window.__TYPES || []).map(cleanType).filter(t => t.n && t.x.length >= 15).slice(0, 10); }
// 保存してある例文のうち、前の「会社共通の例文」のまま(手直しなし)のものは、今の共通の例文に置き換える。手直ししたものは触らない
const TYPES0 = ["展示会に出展する会社", "ポップアップ・新商品PRをしている会社", "商業施設・店舗", "協賛・スポンサーをしている会社", "会社全般"];   // 最初に配った種類
function typesFresh(list, known = TYPES0) {
  const team = (window.__TYPES || []).map(cleanType), old = window.__TYPES_OLD || [];
  const out = list.map(cleanType).map(q => { const t = team.find(y => y.n === q.n); return t && t.x !== q.x && old.includes(typeKey(q.x)) ? t : q; });
  team.forEach(t => { if (!known.includes(t.n) && !out.some(q => q.n === t.n) && out.length < 10) out.push(t); });   // あとから増えた共通の種類を足す(自分で消した種類は戻さない)
  return out.length === team.length && team.every(t => out.some(q => JSON.stringify(q) === JSON.stringify(t))) ? null : out;
}
function aiTypes(ai) { const t = typeList(ai); return t.length ? t : undefined; }
function typeKey(n) { let h = 5381; n = String(n || ""); for (let i = 0; i < n.length; i++) h = ((h << 5) + h + n.charCodeAt(i)) >>> 0; return h.toString(36); }   // engine.js と同じ計算
// この行に使う種類: リストの「種類」列 → ④で選んだ種類 → 空(AIにおまかせ)
function rowType(n) {
  const list = typeList(SETTINGS.ai), col = ["種類", "営業対象"].find(k => LEADS.headers.includes(k)), nz = x => String(x || "").normalize("NFKC").toLowerCase().replace(/[\s・、。]/g, "");
  const v = nz(col && LEADS.rows[n][col]);
  if (v) { const hit = list.find(t => nz(t.n) === v) || list.find(t => v.length >= 2 && (nz(t.n).includes(v) || v.includes(nz(t.n)))); if (hit) return hit.n; }
  return list.some(t => t.n === SETTINGS.ai.kind) ? SETTINGS.ai.kind : "";
}
function typesRead() {   // 設定画面 → 保存する形。会社共通のままなら null(共通が更新されたら追従する)
  const v = [...document.querySelectorAll("#aiTypes .ty")].map(d => cleanType({ n: d.querySelector(".tn").value, w: d.querySelector(".tw").value, x: d.querySelector(".tx").value })).filter(t => t.n || t.x);
  return JSON.stringify(v) === JSON.stringify((window.__TYPES || []).map(cleanType)) ? null : v;
}
function typesRender(list) {
  const box = $("aiTypes"); box.textContent = "";
  list.forEach(t => {
    const d = document.createElement("div"); d.className = "ty";
    d.innerHTML = '<div class="row"><label style="flex:1;margin:0">種類の名前<input class="tn" maxlength="30" placeholder="例: 展示会に出展する会社"></label><button type="button" class="sm tdel">削除</button></div><label>どんな相手か(AIが選ぶときの目安)<input class="tw" maxlength="80" placeholder="例: 展示会にブースを出している会社"></label><label>例文(この文を相手の会社に当てはめます。変えてほしい所は〇〇でも、具体的な例のままでもOK。〔事例〕の所には自社の事例の名前だけが入ります)<textarea class="tx" maxlength="400" style="min-height:96px"></textarea></label>';
    d.querySelector(".tn").value = t.n || ""; d.querySelector(".tw").value = t.w || ""; d.querySelector(".tx").value = t.x || "";
    d.querySelector(".tdel").onclick = () => { d.remove(); say("aiMsg", "種類を削除しました(保存を押すと確定します)", "good"); };
    box.appendChild(d);
  });
}
function kindRender() {
  const list = typeList(SETTINGS.ai), sel = $("runKind"), col = ["種類", "営業対象"].find(k => LEADS.headers.includes(k)); sel.textContent = "";
  [["", "AIにおまかせ(相手に合う種類を選ぶ)"]].concat(list.map(t => [t.n, t.n])).forEach(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; sel.appendChild(o); });
  sel.value = list.some(t => t.n === SETTINGS.ai.kind) ? SETTINGS.ai.kind : "";
  const on = /[{｛]ai_intro[}｝]/i.test((SETTINGS.subject || "") + (SETTINGS.message || ""));
  $("kindRow").hidden = !on || !list.length;
  const miss = col ? LEADS.rows.filter(r => String(r[col] || "").trim() && !list.some(t => { const a = String(t.n).normalize("NFKC").toLowerCase().replace(/[\s・、。]/g, ""), b = String(r[col]).normalize("NFKC").toLowerCase().replace(/[\s・、。]/g, ""); return a === b || (b.length >= 2 && (a.includes(b) || b.includes(a))); })).length : 0;
  $("kindHint").textContent = col ? "リストの「" + col + "」列を優先します" + (miss ? "(登録した種類に合わない行が " + miss + " 件あります。その行は上の選択を使います)" : "。空欄の行は上の選択を使います") : "リストに「種類」列を作ると、会社ごとに変えられます";
}
function bmCfg() {
  const cfg = { sender: SETTINGS.sender, subject: SETTINGS.subject, message: SETTINGS.message, inquiry_type_prefer: SETTINGS.inquiry_type_prefer };
  const ai = SETTINGS.ai || {};
  if (ai.key && /^[\w.~+\/=-]{20,300}$/.test(ai.key)) cfg.ai = { key: ai.key, model: (ai.model || "").replace(/[^\w.-]/g, ""), classify: !!ai.classify, judge: !!ai.judge, intro: !!ai.intro, angle: String(ai.angle || "").slice(0, 80), introFallback: String(ai.introFallback || "").slice(0, 140) , web: ai.web !== false, cases: aiCases(ai), types: aiTypes(ai) };
  else if (/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(ai.url || "") && ai.token) cfg.ai = { url: ai.url, token: ai.token, classify: !!ai.classify, judge: !!ai.judge, intro: !!ai.intro, angle: String(ai.angle || "").slice(0, 80), introFallback: String(ai.introFallback || "").slice(0, 140) , web: ai.web !== false, cases: aiCases(ai), types: aiTypes(ai) };
  // 会社のサーバー(URL+合言葉)があれば、社内で共有する学習にも使う(自分のキー方式でも)
  if (/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(ai.url || "") && ai.token) cfg.mem = { url: ai.url.replace(/\/+$/, ""), token: ai.token };
  // 版: エンジンと設定の中身から作る短い記号。通知の最後に出る版と、この画面の版が違えば、ブックマークが古い
  let h = 2166136261; const src = BM_MIN + JSON.stringify(cfg);
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  cfg.v = h.toString(36).slice(-4).toUpperCase(); BM_VER = cfg.v;
  return cfg;
}
function buildBookmarklet() {
  const cfg = bmCfg();
  return "javascript:" + encodeURIComponent(BM_MIN.replace("__FF_CFG__", () => JSON.stringify(cfg)) + "void 0;");
}
function refreshBookmarklet() {
  if (!BM_MIN) return;
  const href = buildBookmarklet(); $("bmLink").setAttribute("href", href); $("bmLink2").setAttribute("href", href); newsRender();
  say("bmMsg", `いまの版: ${BM_VER}(フォームで押したときの通知の最後に出る版と同じなら最新です)`, "");
}

// ---- お知らせ: 例文が新しくなった/ブックマークが古い
const typesHash = () => typeKey(JSON.stringify(window.__TYPES || []));
function newsRender() {
  const ai = SETTINGS.ai || {}, own = Array.isArray(ai.types) && ai.types.length, team = (window.__TYPES || []).map(cleanType);
  // 共通と同じ名前の種類が、共通と違う例文のまま保存されているとき(「いまのまま」を選んだ版は、もう出さない)
  const stale = own && LS.get("ff_typeseen", "") !== typesHash() && team.some(t => ai.types.some(q => cleanType(q).n === t.n && cleanType(q).x !== t.x));
  const saved = !!(SETTINGS.sender && SETTINGS.sender.email), bm = !EXT && saved && LS.get("ff_bmver", "") !== BM_VER;   // 拡張を使っている人には出さない
  $("newsTypes").hidden = !stale; $("newsBm").hidden = !bm || stale; $("newsCard").hidden = !(stale || bm);   // 先に例文、そのあとブックマーク
}
function newsInit() {
  $("newsTypesDo").onclick = () => {
    const team = (window.__TYPES || []).map(cleanType), mine = (SETTINGS.ai.types || []).map(cleanType), out = team.concat(mine.filter(q => !team.some(t => t.n === q.n))).slice(0, 10);
    typesRender(out); saveSettings(); say("aiMsg", "新しい例文に入れ替えました", "good"); newsRender();
  };
  $("newsTypesNo").onclick = () => { LS.set("ff_typeseen", typesHash()); newsRender(); };
  $("newsBmDone").onclick = () => { LS.set("ff_bmver", BM_VER); newsRender(); };
}
// ================================================================ リスト
function saveResults() { LS.set("ff_results", RESULTS); }
function rebuildResMap() { RESMAP = new Map(); RESULTS.forEach(r => RESMAP.set(r.company + "|" + r.url, r.status)); }
function addResult(rowIdx, status, note = "") {
  const i = rowInfo(rowIdx);
  const rec = { timestamp: new Date().toISOString().slice(0, 19), company: i.company, url: i.url, status, note };
  RESULTS.push(rec); saveResults(); RESMAP.set(i.company + "|" + i.url, status);
  if (status === "done" && i.company) { knownAdd(i.company, "送信済み(" + (new Date().getMonth() + 1) + "/" + new Date().getDate() + ")"); LS.set("ff_known", KNOWN); }
}
function rowInfo(n) {
  const r = LEADS.rows[n], url = FC.cleanUrl(r[LEADS.ucol]), company = LEADS.ccol ? (r[LEADS.ccol] || "").trim() : "";
  return { n, url, company, status: RESMAP.get(company + "|" + url) };
}
function selectDefault(mode) {
  SEL = new Set();
  LEADS.rows.forEach((_, n) => { const i = rowInfo(n); if (!i.url || (LEADS.skip && LEADS.skip[n]) || !inFilter(n)) return; if (mode === "all" || (mode === "unproc" && !["done", "skipped_by_user"].includes(i.status))) SEL.add(n); });
  renderTable();
}
// 展示会・ランクでの絞り込み(その列があるリストだけ)
function inFilter(n) {
  const r = LEADS.rows[n], ex = $("fEx").value, rk = $("fRk").value;
  return (!ex || r["展示会"] === ex) && (!rk || r["ランク"] === rk);
}
function filterRender() {
  const has = k => LEADS.headers.includes(k), box = $("flt"); box.hidden = !(has("展示会") || has("ランク") || LEADS.skip);
  if (box.hidden) return;
  [["fEx", "展示会", "展示会: すべて"], ["fRk", "ランク", "ランク: すべて"]].forEach(([id, col, all]) => {
    const el = $(id), v = el.value, c = new Map(); el.hidden = !has(col);
    LEADS.rows.forEach((r, n) => { const k = r[col]; if (!k) return; if (!c.has(k)) c.set(k, 0); if (!(LEADS.skip && LEADS.skip[n]) && rowInfo(n).url && !["done", "skipped_by_user"].includes(rowInfo(n).status)) c.set(k, c.get(k) + 1); });
    const list = [...c].filter(([, x]) => x).sort((a, b) => id === "fRk" ? "SABCD".indexOf(a[0]) - "SABCD".indexOf(b[0]) : b[1] - a[1]);
    el.textContent = ""; [["", all]].concat(list.map(([k, x]) => [k, `${k}(${x}社)`])).forEach(([val, l]) => { const o = document.createElement("option"); o.value = val; o.textContent = l; el.appendChild(o); });
    el.value = list.some(([k]) => k === v) ? v : "";
  });
}
function renderTable() {
  if (!LEADS.rows.length) return;
  filterRender();
  const MAX = 500, rows = [], only = !!LEADS.skip && $("fCand").checked;
  const view = LEADS.rows.map((_, n) => n).filter(n => inFilter(n) && !(only && LEADS.skip[n] && !SEL.has(n)));
  for (const n of view.slice(0, MAX)) {
    const why = LEADS.skip && LEADS.skip[n], i = rowInfo(n); let host = ""; try { host = new URL(i.url).hostname; } catch (_) { /* noop */ }
    const [lbl, cls] = !i.url ? ["URLなし", "none"] : why && !i.status ? [why, "none"] : (STATUS_LABEL[i.status] || ["未", "todo"]);
    const cur = RUN && !RUN.finished && RUN.idx >= 0 && RUN.queue[RUN.idx] === n;
    rows.push(`<tr class="${cur ? "cur" : ""}" data-row="${n}"><td><input type="checkbox" data-n="${n}" ${SEL.has(n) ? "checked" : ""} ${i.url ? "" : "disabled"}></td><td class="n">${n + 1}</td><td>${esc(i.company || "(会社名なし)")}</td><td class="h">${esc(host)}</td><td><span class="st ${cls}">${cur ? "対応中" : lbl}</span></td><td>${i.url ? `<a class="btn sm" href="${esc(leadHref(n))}" target="_blank" rel="noopener noreferrer">開く</a>` : ""}</td></tr>`);
  }
  $("tbl").innerHTML = `<table><thead><tr><th></th><th>#</th><th>会社名</th><th>サイト</th><th>状態</th><th></th></tr></thead><tbody>${rows.join("")}</tbody></table>` +
    (view.length > MAX ? `<div class="hint" style="padding:8px">先頭${MAX}行のみ表示(${view.length}行中)。それ以降は先頭から件数を指定して順に処理してください。</div>` : "");
  $("tbl").querySelectorAll("input[data-n]").forEach(cb => { cb.onchange = () => { cb.checked ? SEL.add(+cb.dataset.n) : SEL.delete(+cb.dataset.n); countSel(); }; });
  countSel();
}
function countSel() { $("selCount").textContent = `${SEL.size}件を選択中`; renderCtl(); }
function fillColSelects(cc, uc) {
  const opts = sel => LEADS.headers.map(h => `<option ${h === sel ? "selected" : ""}>${esc(h)}</option>`).join("");
  $("ccol").innerHTML = '<option value="">(なし)</option>' + opts(cc); $("ucol").innerHTML = opts(uc);
  LEADS.ccol = $("ccol").value; LEADS.ucol = $("ucol").value; $("cols").hidden = false; $("runCard").hidden = false;
}
// ---- 企業アタックリスト(スプレッドシート)の取り込み
// 「▶ 問い合わせを開く」のようなリンクのセルは、貼り付けの書式付きデータ(HTML)からURLを取り出す。シートを公開しなくてよい
const ATTACK_HEAD = ["ランク", "企業名", "アタック状況", "メモ", "公式問い合わせ窓口（URL）", "電話番号", "メールアドレス（法人窓口）", "窓口メモ・調査状況", "業種", "業界", "展示会", "直近開催回", "出展種別", "根拠URL", "注記"];
function tableFromHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html"), trs = [...doc.querySelectorAll("table tr")];   // 解析だけ(スクリプトは動かない)
  const cells = trs.map(tr => [...tr.children].filter(c => /^(TD|TH)$/.test(c.tagName)).map(td => {
    const a = td.querySelector("a[href]"); let h = td.getAttribute("data-sheets-hyperlink") || (a && a.getAttribute("href")) || "";
    if (!h) { const f = (td.getAttribute("data-sheets-formula") || "").match(/^=HYPERLINK\("([^"]+)"/i); if (f) h = f[1]; }
    try { const u = new URL(h); if (/(^|\.)google\.[a-z.]+$/.test(u.hostname) && u.pathname === "/url") h = u.searchParams.get("q") || h; } catch (_) { h = ""; }
    return { t: td.textContent.replace(/\u00a0/g, " ").trim(), h: /^https?:\/\//i.test(h) ? h : "" };
  })).filter(r => r.some(c => c.t));
  if (!cells.length) return null;
  let head = cells[0].map(c => c.t), body = cells.slice(1);
  if (!head.some(t => /^(企業名|会社名|社名|会社|企業)/.test(t))) {   // 見出しをコピーしていない: いつもの並びなら見出しを補う
    if (!/^[SABCD]$/.test(head[0]) || cells[0].length < 5 || !cells.some(r => r[4] && r[4].h)) return { noHead: true };
    head = ATTACK_HEAD.slice(0, cells[0].length); body = cells;
  }
  head = head.map((t, i) => t || "列" + (i + 1));
  const rows = body.map(r => { const o = {}; head.forEach((k, i) => { const c = r[i] || { t: "", h: "" }; o[k] = c.h && !/^https?:/i.test(c.t) && (/URL|リンク|窓口|フォーム/i.test(k) || /^▶|開く$|こちら/.test(c.t)) ? c.h : c.t; }); return o; });
  return { headers: head, rows };
}
// 送ってはいけない・送れない会社の理由(なければ空文字)
function skipReason(r) {
  const st = String(r["アタック状況"] || "").trim(), memo = String(r["メモ"] || ""), all = [memo, r["窓口メモ・調査状況"], r["注記"]].join(" ／ ").replace(/(営業|セールス)[^／。、]{0,8}お断り(の)?(記載|表記|注記|明記)?(は|が)?(なし|無し|ない|見当たら|確認できず|確認できな)/g, "");
  if (/^対象外/.test(st) || /対象外[::]/.test(memo)) return "対象外";
  if (/断り/.test(st) || /断りの連絡|\d断り|考えていない|無理とのこと/.test(memo)) return "断り";
  if (/(営業|セールス|勧誘|売り込み)[^／。、]{0,12}(お断り|禁止|不可|ご遠慮)|企画・提案は想定外/.test(all)) return "営業お断り";
  if (st && st !== "未連絡") return st + "済み";
  if (/フォームなし(?!の)|直フォームなし|電話のみ|アクセス不可/.test(all)) return "フォームなし・要確認";
  if (String(r["ランク"] || "").trim() === "D") return "Dランク";
  return "";
}
// ---- 連絡済み・断りの会社を覚えておき、別のタブやCSVを読み込んだときも外す(タブごとに「アタック状況」が食い違っていて、二重に送ってしまうのを防ぐ)
// 覚えるのは会社名と理由だけ。このブラウザの中だけに保存する
function nameKey(s) {
  let t = String(s || "").normalize("NFKC").replace(/㈱/g, "株式会社").replace(/\((株|有|同)\)/g, (_, k) => ({ 株: "株式会社", 有: "有限会社", 同: "合同会社" })[k]).replace(/\([^)]*\)/g, "");
  const ty = (t.match(/株式会社|有限会社|合同会社/) || [""])[0]; t = t.replace(/株式会社|有限会社|合同会社/g, "").replace(/[\s・.,、。\-‐–—_\[\]&＆'’]/g, "").toLowerCase();
  return { k: t, ty };
}
let KNOWN = {};
function knownAdd(name, why) {
  const { k, ty } = nameKey(name); if (k.length < 2 || !why) return; const a = Object.prototype.hasOwnProperty.call(KNOWN, k) ? KNOWN[k] : (KNOWN[k] = []), o = a.find(x => x[0] === ty);
  if (o) o[1] = why; else a.push([ty, why]);
}
function knownWhy(name) {   // 株式会社と有限会社のように種類が違えば別の会社とみなす。片方に種類が書かれていなければ同じとみなす
  const { k, ty } = nameKey(name), a = k.length >= 2 && Object.prototype.hasOwnProperty.call(KNOWN, k) ? KNOWN[k] : []; const o = a.find(x => x[0] === ty) || a.find(x => !x[0] || !ty); return o ? o[1] : "";
}
function knownDrop(name) { const { k, ty } = nameKey(name); if (Object.prototype.hasOwnProperty.call(KNOWN, k)) { KNOWN[k] = KNOWN[k].filter(x => x[0] !== ty); if (!KNOWN[k].length) delete KNOWN[k]; } }
// 展示会の列から「きっかけ」を作る(公開されている出展情報だけ)。古い回・未確認のものは作らない
function noteFromExpo(r) {
  const ex = String(r["展示会"] || "").replace(/\s+/g, " ").trim(), kai = String(r["直近開催回"] || "").trim(), kind = String(r["出展種別"] || "");
  if (!ex || /未確認/.test(String(r["注記"] || "")) || /オンラインストア/.test(kind)) return "";
  const ys = ((ex + " " + kai).match(/20\d\d/g) || []).map(Number), y = ys.length ? Math.max(...ys) : 0; if (y && y < new Date().getFullYear() - 1) return "";
  const ym = kai.match(/20\d\d年\d{1,2}月|20\d\d\/\d{1,2}\/\d{1,2}/), when = ym ? ym[0] : y && ex.indexOf(String(y)) < 0 ? y + "年" : "";
  return (ex + (when ? "(" + when + ")" : "") + (/主催/.test(kind) ? "を主催" : /パートナー|スポンサー|協賛/.test(kind) ? "のパートナー" : /共同出展/.test(kind) ? "に共同出展" : "に出展")).slice(0, 100);
}
// 企業アタックリストの形なら: 除外する会社に印を付け、「きっかけ」を補い、使わない個人・連絡先の列(電話・メールなど)は保存しない
function adaptAttack(headers, rows) {
  if (!headers.includes("企業名") || !headers.includes("アタック状況")) return { headers, rows, skip: null };
  const skip = rows.map(skipReason), main = rows.filter(r => /^\d+回目|断り/.test(String(r["アタック状況"] || "").trim())).length, addNote = !NOTE_COLS.some(k => headers.includes(k)) && headers.includes("展示会");
  const keep = headers.filter(h => !/^(電話番号|メールアドレス|窓口メモ|注記|列 ?\d+|Column \d+)/.test(h));
  const out = rows.map(r => { const o = {}; keep.forEach(k => { o[k] = r[k] || ""; }); if (addNote) o["きっかけ"] = noteFromExpo(r); return o; });
  return { headers: addNote ? keep.concat("きっかけ") : keep, rows: out, skip, main };
}
function setLeadsFromText(text) {
  const { headers, rows } = FC.parseCsv(/\t/.test(text.split("\n")[0]) ? tsvToCsv(text) : text);
  return setLeads(headers, rows);
}
function setLeads(headers0, rows0) {
  if (!rows0.length) { say("listMsg", "行がありません", "err"); return false; }
  const ad = adaptAttack(headers0, rows0), { headers, rows } = ad; let skip = ad.skip, cross = 0;
  const cc = FC.pickCol(headers, FC.COMPANY_COLS);
  if (cc) {
    rows.forEach((r, n) => { if (skip && skip[n] && !/要確認/.test(skip[n])) knownAdd(r[cc], skip[n]); });
    // アタック状況をきちんと付けているタブ(1割以上が連絡済み)で「未連絡」なら、前に覚えた内容より正しいとみなす。このツールで送った記録だけは残す
    if (skip && ad.main >= 5 && ad.main * 10 >= rows.length) rows.forEach((r, n) => { if (!skip[n] && !/^送信済み/.test(knownWhy(r[cc]))) knownDrop(r[cc]); });
    // ほかのタブで連絡済み・断りになっている会社
    const more = rows.map((r, n) => (skip && skip[n]) || knownWhy(r[cc]));
    if (more.some((w, n) => w && !(skip && skip[n]))) { cross = more.filter((w, n) => w && !(skip && skip[n])).length; skip = more; }
    LS.set("ff_known", KNOWN);
  }
  LEADS = { headers, rows, ccol: "", ucol: "", skip };
  $("fEx").value = ""; $("fRk").value = "";
  fillColSelects(FC.pickCol(headers, FC.COMPANY_COLS), FC.pickCol(headers, FC.URL_COLS));
  LS.set("ff_leads", LEADS); selectDefault("unproc"); renderCtl();
  const n = rows.filter((_, i) => rowInfo(i).url).length;
  if (!n && LEADS.ucol && rows.some(r => /開く|▶/.test(r[LEADS.ucol] || ""))) { say("listMsg", "「▶ 問い合わせを開く」の中のURLが入っていません(CSVではリンクが消えます)。スプレッドシートの表を選んでコピーし、下の欄にそのまま貼り付けてください", "err"); return false; }
  if (skip) {
    const c = {}; skip.forEach(w => { if (w) c[w] = (c[w] || 0) + 1; });
    say("listMsg", `${rows.length}社を読み込みました。送る候補: ${SEL.size}社` + (Object.keys(c).length ? " / 自動で外した会社: " + Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + v).join("、") : "") + (cross ? ` / このうち ${cross}社は、前に読み込んだリストか、このツールの送信記録で連絡済みなどになっている会社です` : ""), "good");
    return true;
  }
  say("listMsg", `${rows.length}行を読み込みました(URLが入っている行: ${n}件)` + (LEADS.ucol ? "" : "。URL列を選んでください"), LEADS.ucol ? "good" : "err");
  return true;
}
function tsvToCsv(text) { return text.split(/\r?\n/).map(l => l.split("\t").map(c => '"' + c.replace(/"/g, '""') + '"').join(",")).join("\n"); }
async function loadList() {
  say("listMsg", "読み込み中…");
  try {
    const file = $("csvFile").files[0], pasted = $("paste").value.trim(), src = $("source").value.trim();
    if (file) return void setLeadsFromText(FC.decodeBuffer(await file.arrayBuffer()));
    if (pasted) return void setLeadsFromText(pasted);
    const m = src.match(/\/spreadsheets\/d\/([\w-]+)/);
    if (!m) return say("listMsg", "CSVファイルを選ぶか、貼り付けるか、スプレッドシートのURLを入力してください", "err");
    const g = src.match(/[#&?]gid=(\d+)/);
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv&gid=${g ? g[1] : "0"}`);
    const text = FC.decodeBuffer(await r.arrayBuffer());
    if (!r.ok || /^\s*<(!doctype|html)/i.test(text)) throw new Error("取得できません");
    setLeadsFromText(text);
  } catch (e) { say("listMsg", "スプレッドシートを直接取得できませんでした(共有設定や、ブラウザの制限が原因です)。CSVでダウンロードして選ぶか、セルをコピーして貼り付けてください", "err"); }
}

// ================================================================ 実行(開く・済・次へ)
// 新しいタブは window.open ではなく通常のリンク(aタグ)で開く。リンク先は描画時に決めておき、クリック後に再描画する。
// 相手サイトのスクリプトからも読める場所(URLの#以降)に載せるので、必要最小限だけ渡す:
// 会社名・元URL・本文/件名の {列名} で実際に使う列だけ。リストの他の列(メモ・担当者・金額など)は渡さない。
function usedCols() {
  const txt = (SETTINGS.subject || "") + "\n" + (SETTINGS.message || ""), out = new Set();
  for (const m of txt.matchAll(/\{([^{}]+)\}/g)) if (LEADS.headers.includes(m[1])) out.add(m[1]);
  return [...out];
}
function payload(n) {
  const i = rowInfo(n), r = {}; usedCols().forEach(k => { r[k] = LEADS.rows[n][k]; });
  const obj = { c: i.company, u: i.url, r }, nc = NOTE_COLS.find(k => LEADS.headers.includes(k));
  const note = nc && /\{ai_intro\}/.test((SETTINGS.subject || "") + (SETTINGS.message || "")) ? String(LEADS.rows[n][nc] || "").replace(/\s+/g, " ").trim().slice(0, 100) : ""; if (note) obj.n = note;
  if (note && nc === "きっかけ" && /^https?:\/\/\S{4,}$/.test(LEADS.rows[n]["根拠URL"] || "")) obj.v = String(LEADS.rows[n]["根拠URL"]).slice(0, 300);   // 出典として見せるだけ(公開ページのURL)
  if (/\{ai_intro\}/.test((SETTINGS.subject || "") + (SETTINGS.message || ""))) { const t = rowType(n); if (t) obj.t = typeKey(t); }
  return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function leadHref(n) { return rowInfo(n).url.split("#")[0] + "#ff=" + payload(n); }
function templateError(n) {
  const i = rowInfo(n), v = FC.buildValues(SETTINGS, Object.assign({}, LEADS.rows[n], { _company: i.company, ai_intro: "" }));
  const bad = FC.unresolved(v.subject + "\n" + v.message);
  return bad.length ? "件名・本文に未設定の差し込みがあります: " + bad.map(b => "{" + b + "}").join("、") + "(列名やスペルを確認してください)" : "";
}
function computeQueue() {
  let idx = [...SEL].sort((a, b) => a - b).filter(n => rowInfo(n).url);
  const limit = $("limit").value ? parseInt($("limit").value, 10) : 0;
  return limit > 0 ? idx.slice(0, limit) : idx;
}
function setLink(el, href) { if (href) { el.setAttribute("href", href); el.hidden = false; } else { el.removeAttribute("href"); el.hidden = true; } }
// 種類の選択だけをすぐ保存する(ほかの未保存の設定は触らない)
function saveKind() { try { const s = JSON.parse(localStorage.getItem("ff_settings") || "{}"); s.ai = Object.assign({}, s.ai, { kind: SETTINGS.ai.kind }); localStorage.setItem("ff_settings", JSON.stringify(s)); } catch (_) { /* noop */ } }
function renderCtl(focusPrimary) {
  kindRender();
  const ctl = $("ctl"); ctl.hidden = !LEADS.rows.length;
  if (ctl.hidden) return;
  const live = !!(RUN && !RUN.finished), q = live ? RUN.queue : computeQueue(), idx = live ? RUN.idx : -1;
  const cur = idx >= 0 ? q[idx] : null, tgt = q[idx + 1];
  $("curCompany").textContent = cur != null ? `${idx + 1} / ${q.length} 件目: ${rowInfo(cur).company || "(会社名なし)"}`
    : RUN && RUN.finished ? "✓ 完了しました" : q.length ? `選択中 ${q.length} 件 — 準備完了` : "処理する行を選んでください";
  $("curUrl").textContent = cur != null ? rowInfo(cur).url : "";
  $("barFill").style.width = (RUN && RUN.finished ? 100 : q.length ? Math.round(((idx + 1) / q.length) * 100) : 0) + "%";
  setLink($("nextLink"), idx < 0 && tgt != null ? leadHref(tgt) : null);
  const more = idx >= 0 && tgt != null;
  ["doneLink", "skipLink", "badLink"].forEach(id => setLink($(id), more ? leadHref(tgt) : null));
  $("doneEnd").hidden = $("skipEnd").hidden = !(idx >= 0 && tgt == null);
  setLink($("reopenLink"), cur != null ? leadHref(cur) : null);
  $("stopBtn").hidden = !live;
  if (EXT) extPost({ k: "state", view: extView() });
  if (focusPrimary) { const p = more ? $("doneLink") : (!$("doneEnd").hidden ? $("doneEnd") : null); if (p) p.focus(); }   // Enter で次へ進める
}
function onLink(kind, ev) {
  const s = SETTINGS.sender, href = ev && ev.currentTarget && ev.currentTarget.getAttribute ? ev.currentTarget.getAttribute("href") : "";
  if (EXT && ev) ev.preventDefault();
  if (!LEADS.ucol) { ev.preventDefault(); return say("runMsg", "問い合わせURLの列を選んでください", "err"); }
  if (!RUN || RUN.finished) {
    if (!s.email || !(s.company || s.sei)) { ev.preventDefault(); return say("runMsg", "先に「1」の設定で会社名・氏名・メールアドレスを入力して保存してください", "err"); }
    const q = computeQueue(); if (!q.length) { ev.preventDefault(); return say("runMsg", "処理する行が選ばれていません(表のチェックを確認してください)", "err"); }
    RUN = { queue: q, idx: -1, finished: false };
  }
  const tgt = RUN.queue[RUN.idx + 1];
  if (tgt == null) { ev.preventDefault(); return; }
  const err = templateError(tgt); if (err) { ev.preventDefault(); return say("runMsg", err, "err"); }
  say("runMsg", "");
  if (RUN.idx >= 0) { const st = { done: "done", skip: "skipped_by_user", bad: "needs_check" }[kind]; if (st) addResult(RUN.queue[RUN.idx], st); }
  RUN.idx += 1;
  if (EXT && href) extOpen(href);
  setTimeout(() => { renderTable(); renderCtl(true); }, 0);   // リンク遷移の後に再描画(同期で書き換えると別の行を開いてしまう)
}
function endRun(status) { if (!RUN) return; if (RUN.idx >= 0) addResult(RUN.queue[RUN.idx], status); RUN.finished = true; renderTable(); renderCtl(); }

// ================================================================ Chrome拡張(作業タブ1つ・自動入力)との連携
// 拡張が入っていると、ページの <html> に data-ff-ext が付く。開く・済/スキップの操作は、このページ(同じ窓)の中だけでやり取りする
let EXT = "";
function extPost(m) { try { window.postMessage(Object.assign({ ffApp: m.k }, m), location.origin); } catch (_) { /* noop */ } }
function extView() {
  const live = !!(RUN && !RUN.finished), cur = live && RUN.idx >= 0 ? RUN.queue[RUN.idx] : null;
  return { label: $("curCompany").textContent, url: cur != null ? rowInfo(cur).url : "", live, started: !!(live && RUN.idx >= 0), more: !!(live && RUN.queue[RUN.idx + 1] != null), finished: !!(RUN && RUN.finished) };
}
function extOpen(href) { if (/^https?:\/\//.test(href || "")) extPost({ k: "open", href, cfg: bmCfg(), view: extView() }); }
function extCmd(cmd) {
  if (cmd === "next" || cmd === "done" || cmd === "skip" || cmd === "bad") {
    const live = !!(RUN && !RUN.finished);
    if (!live || RUN.idx < 0) { if (!$("nextLink").hidden) $("nextLink").click(); return; }
    if (cmd === "next") cmd = "done";
    if (!$(cmd + "Link").hidden) return $(cmd + "Link").click();
    return endRun({ done: "done", skip: "skipped_by_user", bad: "needs_check" }[cmd]);
  }
  if (cmd === "reopen" && !$("reopenLink").hidden) return extOpen($("reopenLink").getAttribute("href"));
  if (cmd === "stop" && RUN) stopRun();
}
function extInit() {
  const v = document.documentElement.getAttribute("data-ff-ext") || "";
  if (!/^[\w .:()-]{1,60}$/.test(v)) return;
  EXT = v; newsRender();
  $("extHint").hidden = true;
  const mine = window.__ENGINE_VER || "", theirs = (v.match(/E-(\w+)/) || [])[1] || "";
  $("extNote").hidden = false;
  $("extNote").innerHTML = "🧩 <b>Chrome拡張が有効です</b>: 「▶ 次を開く」で<b>作業タブ1つ</b>に開き、自動で入力します(フォームのないページなら、お問い合わせページへ自動で移動)。済/スキップは右の<b>サイドパネル</b>からも押せます(拡張のアイコンで開きます)。ブックマークは不要です。" +
    (mine && theirs && mine !== theirs ? "<br><span style=\"color:#b45309\">⚠ 拡張の入力エンジンがこのページより古い版です。拡張を更新してください(拡張の版 " + esc(theirs) + " / ツールの版 " + esc(mine) + ")</span>" : "");
  window.addEventListener("message", ev => {
    if (ev.source !== window || ev.origin !== location.origin) return;
    const d = ev.data; if (!d || typeof d !== "object" || d.ffExt !== "cmd" || typeof d.cmd !== "string") return;
    extCmd(d.cmd);
  });
  // 一覧の「開く」も作業タブで
  $("tbl").addEventListener("click", ev => { const a = ev.target.closest && ev.target.closest("a.btn"); if (!a || !EXT) return; ev.preventDefault(); extOpen(a.getAttribute("href")); });
  $("reopenLink").addEventListener("click", ev => { if (!EXT) return; ev.preventDefault(); extOpen($("reopenLink").getAttribute("href")); });
}
function stopRun() { RUN = null; renderTable(); renderCtl(); }
function resultsCsv() {
  const cols = ["timestamp", "company", "url", "status", "note"], q = v => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };   // 表計算ソフトで式として実行されないよう、先頭が = + - @ のものは ' を付ける
  return "\ufeff" + cols.join(",") + "\n" + RESULTS.map(r => cols.map(c => q(r[c])).join(",")).join("\n");
}
async function download() {
  if (!RESULTS.length) return say("runMsg", "まだ結果がありません", "err");
  const csv = resultsCsv(), out = $("csvOut"); out.value = csv;
  let dl = null; try { dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null; } catch (_) { dl = null; }
  if (dl) { try { await dl.save({ filename: "results.csv", data: csv }); return say("runMsg", "結果ログを保存しました", "good"); } catch (e) { if (e && e.code === "declined") return say("runMsg", "保存をキャンセルしました", ""); } }
  if (!window.claude) {   // GitHub Pages など普通のページ: ファイルとして保存(Excelで文字化けしないよう BOM を付ける)
    try {
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })), a = document.createElement("a");
      a.href = url; a.download = "results_" + new Date().toISOString().slice(0, 10) + ".csv"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return say("runMsg", "結果ログ(CSV)を保存しました", "good");
    } catch (_) { /* 下のコピーにする */ }
  }
  out.hidden = false; out.select();
  try { await navigator.clipboard.writeText(csv); say("runMsg", "結果ログ(CSV)をクリップボードにコピーしました。メモ帳やスプレッドシートに貼り付けてください", "good"); }
  catch (_) { say("runMsg", "下の欄の内容をコピーして、スプレッドシートなどに貼り付けてください", ""); }
}

// ================================================================ 起動
// 「Gemini接続テスト」ブックマークの中身(どのサイトの上でも動くよう、外の変数は使わない)
const GEMINI_TEST = async function (k, ms) {
  var d = document, b = d.createElement("div");
  b.style.cssText = "position:fixed;top:12px;right:12px;z-index:2147483647;max-width:380px;padding:12px 14px;border-radius:10px;font:14px/1.6 sans-serif;background:#fff;color:#111;border:1px solid #888;box-shadow:0 6px 24px rgba(0,0,0,.25)";
  b.textContent = "Geminiに接続中…"; d.body.appendChild(b);
  var msg = "";
  try {
    for (var i = 0; i < ms.length; i++) {
      var r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + ms[i] + ":generateContent", { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": k }, body: JSON.stringify({ contents: [{ parts: [{ text: "「ok」とだけ答えて" }] }], generationConfig: { maxOutputTokens: 2048 } }) });
      var t = await r.text(), e = "";
      try { var j = JSON.parse(t); e = j.error ? (j.error.status || "") + " " + (j.error.message || "") : ""; } catch (x) { e = ""; }
      if (r.ok) { msg = "✓ Geminiに接続できました。キーは有効です(モデル: " + ms[i] + ")"; break; }
      if (r.status === 404) { msg = "✗ 使えるモデルが見つかりません"; continue; }
      msg = r.status === 429 ? "✗ 無料枠の上限に達しています(しばらく待ってから)" : (/API[ _]?key|API_KEY|UNAUTHENTICATED|credential/i.test(e) || r.status === 401) ? "✗ キーが正しくないか、使えない状態です" : "✗ エラー(" + r.status + ") " + e.slice(0, 120);
      break;
    }
  } catch (x) { msg = "✗ このサイトの設定で外部への通信が止められています。別のサイトで試してください"; }
  b.textContent = msg; setTimeout(function () { b.remove(); }, 12000);
};
async function init() {
  loadSettings(); RESULTS = LS.get("ff_results", []); rebuildResMap();
  { const k = LS.get("ff_known", null); KNOWN = k && typeof k === "object" && !Array.isArray(k) ? k : {}; if (!k) RESULTS.forEach(r => { if (r.status === "done" && r.company) knownAdd(r.company, "送信済み(" + String(r.timestamp || "").slice(5, 10).replace(/^0?(\d+)-0?(\d+)$/, "$1/$2") + ")"); }); }
  TEAM = window.__TEAM || [];
  BM_MIN = window.__BM_MIN || "";
  $("senderGrid").innerHTML = SENDER_FIELDS.map(([k, l]) => `<label>${l}<input data-k="${k}"></label>`).join("");
  document.querySelectorAll("[data-k]").forEach(i => { i.value = SETTINGS.sender[i.dataset.k] || ""; });
  $("subject").value = SETTINGS.subject; $("message").value = SETTINGS.message; $("prefer").value = SETTINGS.inquiry_type_prefer.join(", ");
  SETTINGS.ai = Object.assign({ url: "", token: "", key: "", model: "", classify: true, judge: true, intro: true, angle: ANGLE, introFallback: "", kind: "", types: null, cases: null }, SETTINGS.ai || {});
  if (SETTINGS.ai.angle === OLD_ANGLE) SETTINGS.ai.angle = ANGLE;   // 初期値のまま使っていた人は、新しい初期値にする
  if (SETTINGS.ai.style === "hook" && !SETTINGS.ai.kind) SETTINGS.ai.kind = "協賛・スポンサーをしている会社";   // 前の「きっかけだけ書く」に近い種類
  delete SETTINGS.ai.style; typesRender(Array.isArray(SETTINGS.ai.types) ? SETTINGS.ai.types : window.__TYPES || []);
  $("aiTypeAdd").onclick = () => { typesRender([...document.querySelectorAll("#aiTypes .ty")].map(d => ({ n: d.querySelector(".tn").value, w: d.querySelector(".tw").value, x: d.querySelector(".tx").value })).concat({ n: "", w: "", x: "" }).slice(0, 10)); const l = document.querySelectorAll("#aiTypes .tn"); l[l.length - 1].focus(); };
  $("aiTypesReset").onclick = () => { typesRender(window.__TYPES || []); say("aiMsg", "会社共通の種類と例文に戻しました(保存を押してください)", "good"); };
  $("runKind").onchange = () => { SETTINGS.ai.kind = $("runKind").value; saveKind(); renderTable(); renderCtl(); };
  $("aiCases").value = (Array.isArray(SETTINGS.ai.cases) ? SETTINGS.ai.cases : window.__CASES || []).join("\n");
  $("aiCasesReset").onclick = () => { $("aiCases").value = (window.__CASES || []).join("\n"); say("aiMsg", "会社共通の事例に戻しました(保存を押してください)", "good"); };
  $("aiAngle").value = SETTINGS.ai.angle || ""; $("aiWeb").checked = SETTINGS.ai.web !== false; $("aiIntroFallback").value = SETTINGS.ai.introFallback || "";
  $("aiKey").value = SETTINGS.ai.key || ""; $("aiModel").value = SETTINGS.ai.model || ""; $("aiModel").addEventListener("input", () => showTestLink($("aiKey").value.replace(/\s+/g, "")));
  $("aiUrl").value = SETTINGS.ai.url; $("aiToken").value = SETTINGS.ai.token; $("aiClassify").checked = !!SETTINGS.ai.classify; $("aiJudge").checked = !!SETTINGS.ai.judge; $("aiIntro").checked = !!SETTINGS.ai.intro;
  $("aiWorkerCode").value = window.__WORKER || "";
  renderTpl(); refreshBookmarklet();
  if (SETTINGS.sender.email && SETTINGS.sender.sei) $("setCard").open = false;
  $("tplSel").onchange = applyTpl; $("tplSave").onclick = saveTpl; $("tplDel").onclick = delTpl;
  $("aiShowWorker").onclick = () => { $("aiWorkerBox").hidden = !$("aiWorkerBox").hidden; };
  $("aiCopyWorker").onclick = async () => { const t = $("aiWorkerCode"); try { await navigator.clipboard.writeText(t.value); say("aiMsg", "コードをコピーしました", "good"); } catch (_) { t.select(); say("aiMsg", "自動コピーできませんでした。欄を全選択してコピーしてください", ""); } };
  $("aiAddIntro").onclick = () => { const m = $("message"); if (!/\{ai_intro\}/.test(m.value)) m.value = "{ai_intro}\n\n" + m.value; m.dispatchEvent(new Event("input")); say("aiMsg", "本文の先頭に {ai_intro} を入れました。AIが使えないときは、その行は空になります(保存を押してください)", "good"); };
  const showTestLink = key => {
    const ok = /^[\w.~+\/=-]{20,300}$/.test(key); $("aiTestLink").style.opacity = ok ? "1" : ".45"; $("aiTestNote").textContent = ok ? "↑ブックマークバーにドラッグ → どれかのサイト(例: 会社のページ)で押すと、キーが使えるか表示されます" : "↑先に上の「Gemini APIキー」欄にキー(「AQ.」や「AIza」で始まるもの)を入れると使えるようになります"; if (!ok) { $("aiTestLink").setAttribute("href", "#"); return; }
    const model = ($("aiModel").value || "").replace(/[^\w.-]/g, "");
    const models = [model || "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-2.5-flash-lite"].filter((m, i, a) => m && a.indexOf(m) === i);
    const code = "(" + GEMINI_TEST.toString() + ")(" + JSON.stringify(key) + "," + JSON.stringify(models) + ")";
    $("aiTestLink").setAttribute("href", "javascript:" + encodeURIComponent(code));
  };
  $("aiTestLink").onclick = e => { e.preventDefault(); say("aiMsg", "クリックではなく、ブックマークバーへドラッグしてください", "err"); };
  $("aiTestCopy").onclick = async () => {
    const href = $("aiTestLink").getAttribute("href"), t = $("aiTestText");
    if (!href || href === "#") return say("aiMsg", "先にGemini APIキーを入れてください", "err");
    t.value = href; t.hidden = false;
    try { await navigator.clipboard.writeText(href); say("aiMsg", "コピーしました。新しいブックマークを作り、URL欄に貼り付けてください(名前は「Gemini接続テスト」など)。そのあと、どれかのサイトでそのブックマークを押してください", "good"); }
    catch (_) { t.select(); say("aiMsg", "自動コピーできませんでした。下の欄を全選択してコピーし、新しいブックマークのURL欄に貼り付けてください", ""); }
  };
  // ドラッグ時に、ツールのページのURLではなく、ブックマーク用のURLそのものを渡す
  ["bmLink", "bmLink2", "aiTestLink"].forEach(id => $(id).addEventListener("dragstart", ev => {
    const href = $(id).getAttribute("href"); if (!href || href === "#" || !ev.dataTransfer) return;
    try { ev.dataTransfer.setData("text/uri-list", href); ev.dataTransfer.setData("text/plain", href); ev.dataTransfer.setData("text/x-moz-url", href + "\n" + $(id).textContent.trim()); } catch (_) { /* noop */ }
  }));
  const introHint = () => { $("aiIntroHint").textContent = $("aiIntro").checked && !/\{ai_intro\}/.test($("message").value) ? "※書き出し文を使うには、本文に {ai_intro} を入れてください(下の「本文の先頭に {ai_intro} を追加」で入ります)" : ""; };
  $("aiIntro").addEventListener("change", introHint); $("message").addEventListener("input", introHint); introHint();
  // claude.ai の中では外部へ接続できないが、GitHub Pages などの普通のページなら、この画面で接続テストできる
  const inClaude = /claude\.ai$|claudeusercontent\.com$|claude\.site$/.test(location.hostname) || location.protocol === "file:";
  if (!inClaude) { $("aiTest").hidden = false; const n = $("aiSandboxNote"); if (n) n.hidden = true; }
  $("aiKey").addEventListener("input", () => showTestLink($("aiKey").value.replace(/\s+/g, "")));
  showTestLink(($("aiKey").value || "").replace(/\s+/g, ""));
  $("aiTest").onclick = async () => {
    const key = $("aiKey").value.replace(/\s+/g, "");
    if (key) {
      try {
        const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + (($("aiModel").value || "").replace(/[^\w.-]/g, "") || "gemini-3.5-flash-lite") + ":generateContent", { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify({ contents: [{ parts: [{ text: "「ok」とだけ答えて" }] }], generationConfig: { maxOutputTokens: 2048 } }) });
        return say("aiMsg", r.ok ? "Geminiに接続できました。キーは有効です" : (r.status === 400 || r.status === 403 ? "キーが正しくないか、使えない状態です" : "Geminiがエラーを返しました(" + r.status + ")"), r.ok ? "good" : "err");
      } catch (_) { showTestLink(key); return say("aiMsg", "このツールの画面からは外部へ通信できないため、ここではテストできません(故障ではありません)。下の「🔑 Gemini接続テスト」をブックマークバーへドラッグして、どれかのサイトで押してください", ""); }
    }
    const url = $("aiUrl").value.trim().replace(/\/+$/, ""), tk = $("aiToken").value.trim();
    if (!/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(url) || !tk) return say("aiMsg", "URL(https://〜)と合言葉を入れてください", "err");
    try {
      const r = await fetch(url + "/ping", { method: "POST", headers: { "content-type": "application/json", "x-token": tk }, body: "{}" });
      if (r.status === 401) return say("aiMsg", "合言葉が違います", "err");
      if (!r.ok) return say("aiMsg", "サーバーがエラーを返しました(" + r.status + ")。管理者に確認してください", "err");
      const j = await r.json(); say("aiMsg", "接続できました(" + (j.who || "") + " さん)", "good");
    } catch (_) { say("aiMsg", "このページからは接続テストできませんでした(ページの設定で外部への通信が止められている場合があります)。保存してブックマークを作り直し、実際のフォームで試してください", ""); }
  };
  // 共用のパソコンを使い終わったときなど: このブラウザに保存した内容をすべて消す(2回押しで確定)
  $("wipeBtn").onclick = () => {
    const b = $("wipeBtn");
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "本当に消す(もう一度押す)"; setTimeout(() => { delete b.dataset.armed; b.textContent = "このブラウザに保存したデータをすべて消す(設定・キー・リスト・結果)"; }, 5000); return; }
    try { ["ff_settings", "ff_leads", "ff_results", "ff_known", "ff_typeseen", "ff_typenames", "ff_bmver"].forEach(k => localStorage.removeItem(k)); } catch (_) { /* noop */ }
    if (EXT) extPost({ k: "wipe" });   // Chrome拡張が覚えたことも消す
    setTimeout(() => location.reload(), EXT ? 300 : 0);
  };
  $("saveBtn").onclick = () => saveSettings(); $("previewBtn").onclick = preview;
  newsInit(); $("bmLink2").onclick = e => { e.preventDefault(); say("bmMsg", "クリックではなく、ブックマークバーへドラッグしてください", "err"); };
  $("bmLink").addEventListener("dragend", () => { LS.set("ff_bmver", BM_VER); newsRender(); });
  $("bmLink").onclick = e => { e.preventDefault(); say("bmMsg", "クリックではなく、ブックマークバーへドラッグしてください", "err"); };
  $("bmCopy").onclick = async () => {
    // ブックマークのURLには自社情報(とキー)が入るので、画面には出さずにコピーする。自動コピーできないときだけ表示し、1分で消す
    const href = $("bmLink").getAttribute("href"), t = $("bmText");
    try { await navigator.clipboard.writeText(href); LS.set("ff_bmver", BM_VER); newsRender(); t.value = ""; t.hidden = true; say("bmMsg", "コピーしました。ブックマークのURL欄に貼り付けてください(このURLには自社情報とキーが入っています。ほかの場所には貼らないでください)", "good"); }
    catch (_) {
      t.value = href; t.hidden = false; t.select();
      say("bmMsg", "自動コピーできませんでした。下の欄を全選択してコピー(Ctrl/⌘+C)し、ブックマークのURL欄に貼り付けてください(1分で消えます。画面共有中は注意してください)", "");
      clearTimeout(window.__bmHide); window.__bmHide = setTimeout(() => { t.value = ""; t.hidden = true; }, 60000);
    }
  };
  $("loadBtn").onclick = loadList;
  $("paste").addEventListener("paste", ev => {   // 表をコピーして貼ったとき: リンクのURLも取り込んで、そのまま読み込む
    const html = ev.clipboardData && ev.clipboardData.getData("text/html"); if (!html || !/<table/i.test(html)) return;
    let t = null; try { t = tableFromHtml(html); } catch (_) { t = null; } if (!t) return;
    ev.preventDefault();
    if (t.noHead) return say("listMsg", "見出しの行(企業名・URLなど)も一緒にコピーして貼ってください", "err");
    $("paste").value = ""; setLeads(t.headers, t.rows);
  });
  $("fEx").onchange = $("fRk").onchange = () => selectDefault("unproc"); $("fCand").onchange = () => renderTable();
  $("selUnproc").onclick = () => selectDefault("unproc"); $("selAll").onclick = () => selectDefault("all"); $("selNone").onclick = () => { SEL = new Set(); renderTable(); };
  const colChange = () => { LEADS.ccol = $("ccol").value; LEADS.ucol = $("ucol").value; LS.set("ff_leads", LEADS); selectDefault("unproc"); };
  $("ccol").onchange = colChange; $("ucol").onchange = colChange;
  $("nextLink").onclick = e => onLink("next", e); $("doneLink").onclick = e => onLink("done", e); $("skipLink").onclick = e => onLink("skip", e); $("badLink").onclick = e => onLink("bad", e);
  $("doneEnd").onclick = () => endRun("done"); $("skipEnd").onclick = () => endRun("skipped_by_user"); $("stopBtn").onclick = stopRun; $("dlBtn").onclick = download;
  $("limit").oninput = () => renderCtl();
  const leads = LS.get("ff_leads", null);
  if (leads && leads.rows && leads.rows.length) { LEADS = leads; fillColSelects(LEADS.ccol, LEADS.ucol); LEADS.ccol = $("ccol").value; LEADS.ucol = $("ucol").value; selectDefault("unproc"); say("listMsg", `前回のリスト(${LEADS.rows.length}行)を復元しました`, "good"); }
  extInit();
  renderCtl();
}
init();
