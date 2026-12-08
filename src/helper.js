/* 「AIの窓」(ai.html)の本体。
   ブックマーク(相手のページで動く)から postMessage で頼まれた決まった仕事(欄の判断・会社名・書き出し文・学習など)だけを行い、結果だけを返す。
   Geminiのキー・会社のサーバーの合言葉は、この窓(ツールと同じサイト)の保存領域から読み、相手のページへは一切渡さない。 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  // この窓で保存できるか(claude.ai の画面から開くと、ブラウザの制限で保存できない窓になることがある)
  var STORE_OK = (function () { try { localStorage.setItem("ff_probe", "1"); localStorage.removeItem("ff_probe"); return true; } catch (e) { return false; } })();
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* noop */ } }
  // claude.ai 版の設定画面から「AIの窓にキーを登録する」で開かれたとき: URLの#以降でキーを受け取る(#以降はサーバーに送られない)。
  // すぐにURLから消し(履歴にも残さない)、本人が「保存する」を押したときだけ保存する
  var HO = null;
  (function () {
    var hs = location.hash.replace(/^#/, ""); if (!/(^|&)(k|u|t)=/.test(hs)) return;
    var q = {}; hs.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) { try { q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* noop */ } } });
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* noop */ }
    HO = { k: /^[\w.~+\/=-]{20,300}$/.test(q.k || "") ? q.k : "", m: String(q.m || "").replace(/[^\w.-]/g, "").slice(0, 60),
      u: /^https:\/\/[^\s]{4,200}$/.test(q.u || "") ? q.u : "", t: String(q.t || "").slice(0, 200) };
    if (!HO.k && !(HO.u && HO.t)) HO = null;
  })();
  var S = load("ff_settings", {}), AI = S.ai || {};
  var KEY = /^[\w.~+\/=-]{20,300}$/.test(AI.key || "") ? AI.key : "";
  var SRV = /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(AI.url || "") && AI.token ? { url: String(AI.url).replace(/\/+$/, ""), token: AI.token } : null;
  var gemini = KEY ? GEMINI.make(KEY, AI.model) : null;

  function applyAI(ai) {
    AI = ai || {}; KEY = /^[\w.~+\/=-]{20,300}$/.test(AI.key || "") ? AI.key : "";
    SRV = /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|\/|$))/.test(AI.url || "") && AI.token ? { url: String(AI.url).replace(/\/+$/, ""), token: AI.token } : null;
    gemini = KEY ? GEMINI.make(KEY, AI.model) : null;
  }
  function saveAI(patch) {   // ツールの設定(ff_settings)の ai に足して保存する
    var cur = load("ff_settings", {}); cur.ai = Object.assign(cur.ai || {}, patch); save("ff_settings", cur);
    var back = load("ff_settings", {}); return !!(back.ai && ((patch.key && back.ai.key === patch.key) || (patch.url && back.ai.url === patch.url)));
  }
  function idle() {
    if (!STORE_OK) { status("この窓は claude.ai の画面から開かれたため、ブラウザの制限でキーを保存・読み込みできません。フォームのページでブックマークを押すと開く「AIの窓」で、下の欄にキーを貼ってください。", "bad"); $("keyBox").hidden = true; return; }
    status(KEY ? "待機中(自分のGeminiキー)" : SRV ? "待機中(会社のサーバー)" : "Geminiのキーが設定されていません。下の欄にキーを貼って保存してください(学習だけは使えます)", KEY || SRV ? "ok" : "bad");
    $("keyBox").hidden = !!(KEY || SRV);
  }
  function status(html, cls) { var s = $("st"); s.className = "st " + (cls || ""); s.textContent = html; }
  function log(t) { var li = document.createElement("li"); li.textContent = new Date().toLocaleTimeString() + " " + t; var ul = $("log"); ul.insertBefore(li, ul.firstChild); while (ul.children.length > 30) ul.removeChild(ul.lastChild); }
  if (HO) {
    $("handoff").hidden = false;
    $("hoText").textContent = "claude.ai 版の設定から、" + (HO.k ? "Geminiのキー(" + HO.k.slice(0, 3) + "…" + HO.k.slice(-3) + ")" : "") + (HO.u ? (HO.k ? "と" : "") + "会社のサーバーの設定" : "") + "を受け取りました。この窓に保存しますか?(このパソコンのこのブラウザにだけ保存されます)";
    $("hoSave").onclick = function () {
      var patch = {}; if (HO.k) { patch.key = HO.k; if (HO.m) patch.model = HO.m; } if (HO.u && HO.t) { patch.url = HO.u; patch.token = HO.t; }
      var ok = STORE_OK && saveAI(patch); HO = null; $("handoff").hidden = true;
      if (!ok) { status("この窓は claude.ai の画面から開かれたため、ブラウザの制限で保存できませんでした。フォームのページでブックマークを押すと開く「AIの窓」で、キーを貼って保存してください。", "bad"); return; }
      applyAI(load("ff_settings", {}).ai); status("確認中…", "");
      handle("ping", {}).then(function (r) { idle(); status("✓ 保存して、接続できました(" + r.via + ")。この窓は閉じてかまいません", "ok"); }, function (e) { idle(); status("保存しましたが、接続できませんでした: " + e.message, "bad"); });
    };
    $("hoCancel").onclick = function () { HO = null; $("handoff").hidden = true; };
  }
  idle();
  $("keySave").onclick = function () {
    var k = ($("keyIn").value || "").replace(/\s+/g, "");
    if (!/^[\w.~+\/=-]{20,300}$/.test(k)) { $("keyMsg").textContent = "キーの形が正しくありません。Google AI Studio で発行したキーをそのまま貼ってください"; return; }
    if (!saveAI({ key: k })) { $("keyMsg").textContent = "この窓では保存できませんでした(ブラウザの制限)"; return; }
    $("keyIn").value = ""; applyAI(load("ff_settings", {}).ai); $("keyMsg").textContent = ""; status("確認中…", "");
    handle("ping", {}).then(function (r) { idle(); status("✓ 保存して、接続できました(" + r.via + ")。この窓は開いたままでも、閉じてもかまいません", "ok"); }, function (e) { idle(); status("保存しましたが、接続できませんでした: " + e.message, "bad"); $("keyBox").hidden = false; });
  };

  // 会社のサーバー(中継・学習の共有)
  function srv(path, body) {
    var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(SRV.url + path, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-token": SRV.token }, body: JSON.stringify(body || {}) })
      .then(function (r) {
        clearTimeout(tm);
        if (r.status === 401) throw new Error("会社のサーバーの合言葉が違います");
        if (r.status === 429) throw new Error("会社のサーバーの1日の上限に達しました");
        if (r.status === 501) throw new Error("会社のサーバーに保存場所(KV)がつながっていません");
        if (!r.ok) throw new Error("会社のサーバーがエラーを返しました(" + r.status + ")");
        return r.json();
      }, function () { clearTimeout(tm); throw new Error("会社のサーバーに接続できませんでした"); });
  }

  // 学習の記憶(このブラウザ)。{見出しの記号: {種類: 票}}。人が直した内容は重く数える
  var MEM_KEY = "ff_mem";
  function memLocal() { var m = load(MEM_KEY, {}); return m && typeof m === "object" ? m : {}; }
  function resolve(d) {
    var out = {};
    Object.keys(d).forEach(function (s) {
      var ks = Object.keys(d[s]).map(function (k) { return [k, d[s][k]]; }).sort(function (a, b) { return b[1] - a[1]; });
      if (ks.length && (ks.length === 1 || ks[0][1] > ks[1][1])) out[s] = ks[0][0];
    });
    return out;
  }
  var sigOk = function (s) { return typeof s === "string" && s.length >= 4 && s.length <= 120 && !/[\u0000-\u001f<>]/.test(s); };

  var ALLOWED = { classify: 1, judge: 1, intro: 1, company: 1, choose: 1, ping: 1, memory: 1, learn: 1 };
  var count = 0, windowStart = Date.now();
  async function handle(fn, body) {
    if (!KEY && !SRV) applyAI(load("ff_settings", {}).ai);   // 別のタブで保存されたキーも使う
    if (fn === "ping") {
      if (gemini) { await gemini("「ok」とだけ答えてください。", { type: "OBJECT", properties: { ok: { type: "STRING" } }, required: ["ok"] }); return { ok: true, via: "Gemini" }; }
      if (SRV) { await srv("/ping"); return { ok: true, via: "会社のサーバー" }; }
      throw new Error("AIの窓にGeminiのキーが設定されていません(開いている「AIの窓」の欄にキーを貼って保存してください)");
    }
    if (fn === "memory") {
      var merged = {};
      if (SRV) { try { var r = await srv("/memory"); if (r && r.mem) merged = r.mem; } catch (e) { /* 会社のサーバーが使えなくても、このブラウザの記憶は使う */ } }
      var loc = resolve(memLocal()); Object.keys(loc).forEach(function (s) { merged[s] = loc[s]; });   // このブラウザで直した内容を優先
      return { mem: merged };
    }
    if (fn === "learn") {
      var items = (Array.isArray(body.items) ? body.items : []).slice(0, 40).filter(function (it) { return it && sigOk(it.s) && AICORE.KINDS.indexOf(it.k) >= 0; });
      var m = memLocal(), w = body.fix ? 3 : 1, n = 0;
      items.forEach(function (it) { var v = m[it.s] || (m[it.s] = {}); if (body.fix) Object.keys(v).forEach(function (k) { if (k !== it.k) v[k] = Math.max(0, v[k] - 1); }); v[it.k] = Math.min(50, (v[it.k] || 0) + w); n++; });
      var keys = Object.keys(m); if (keys.length > 3000) keys.slice(0, keys.length - 3000).forEach(function (k) { delete m[k]; });
      save(MEM_KEY, m);
      if (SRV && items.length) { try { await srv("/learn", { items: items }); } catch (e) { /* noop */ } }
      return { added: n };
    }
    var f = Object.prototype.hasOwnProperty.call(AICORE, fn) && typeof AICORE[fn] === "function" ? AICORE[fn] : null;
    if (!f) throw new Error("この依頼には対応していません");
    if (gemini) return f(gemini, body);
    if (SRV) return srv("/" + fn, body);
    throw new Error("AIの窓にGeminiのキーが設定されていません(開いている「AIの窓」の欄にキーを貼って保存してください)");
  }

  window.addEventListener("message", function (ev) {
    var d = ev.data;
    if (!d || typeof d !== "object" || !ev.source || !/^https?:\/\//.test(ev.origin)) return;
    var reply = function (o) { try { ev.source.postMessage(Object.assign({ t: "ff-res", id: d.id }, o), ev.origin); } catch (e) { /* noop */ } };
    if (d.t === "ff-hello") { try { ev.source.postMessage({ t: "ff-ready", n: d.n, ver: typeof HELPER_VER === "string" ? HELPER_VER : 1 }, ev.origin); } catch (e) { /* noop */ } return; }
    if (d.t !== "ff-req" || typeof d.fn !== "string" || !Object.prototype.hasOwnProperty.call(ALLOWED, d.fn) || typeof d.id !== "string" || d.id.length > 80) return;
    // 使いすぎ防止(相手のページが勝手に大量に頼んでも、無料枠を食い尽くさない)
    if (Date.now() - windowStart > 60000) { windowStart = Date.now(); count = 0; }
    if (++count > 60) return reply({ ok: false, err: "AIの窓への依頼が多すぎます(1分あたり60回まで)" });
    var host = ev.origin.replace(/^https?:\/\//, "");
    if (d.fn !== "memory") log(host + ": " + ({ classify: "欄の判断", judge: "ページの判定", intro: "書き出し文", company: "会社名", choose: "選択肢", ping: "接続確認", learn: "学習" }[d.fn] || d.fn));
    status("処理中…(" + host + ")", "");
    Promise.resolve().then(function () { return handle(d.fn, d.body && typeof d.body === "object" ? d.body : {}); })
      .then(function (data) { idle(); reply({ ok: true, data: data }); },
        function (e) { var msg = String(e && e.message || e).slice(0, 160); status(msg, "bad"); log("✗ " + msg); reply({ ok: false, err: msg }); });
  });
  // 設定画面の「AIの窓を開いて確認」から開いたとき: キーが使えるかをこの窓の中で確かめる
  if (location.hash === "#check") {
    status("確認中…", "");
    handle("ping", {}).then(function (r) { status("✓ 接続できました(" + r.via + ")。この窓は閉じてかまいません", "ok"); }, function (e) { status("✗ " + e.message, "bad"); });
  }
  // AIの窓は1つだけにする: 新しい窓が開いたら、前から開いていた窓は自分で閉じる(別のタブで押すたびに窓が増えないように)
  try {
    var bc = new BroadcastChannel("ff_ai_helper"), born = Date.now();
    bc.onmessage = function (ev) { if (ev.data && ev.data.t === "new" && ev.data.at > born) { try { window.close(); } catch (e) { /* noop */ } } };
    bc.postMessage({ t: "new", at: born });
  } catch (e) { /* noop */ }
  // 開いた直後: 開いたページへ「準備できた」と知らせ、フォームの画面へ戻す
  try { if (window.opener) { window.opener.postMessage({ t: "ff-ready", ver: typeof HELPER_VER === "string" ? HELPER_VER : 1 }, "*"); window.opener.focus(); } } catch (e) { /* noop */ }
})();
