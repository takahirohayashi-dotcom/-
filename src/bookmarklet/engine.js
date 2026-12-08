/* ブックマークレット本体(ビルド時に formcore.js と合体して1つの関数になる)。
   CFG = {sender, subject, message, inquiry_type_prefer}。サイトが設定を埋め込んで実行する。 */
var D = document;
var TOAST_ID = "__ff_toast";

function readLead() {
  if (window.__ffLead) return window.__ffLead;
  var m = location.hash.match(/[#&]ff=([^&]+)/);
  if (!m) return null;
  try {
    var json = decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))));
    var lead = JSON.parse(json); lead.__raw = m[1];
    // 引き継いだ書き出し文は、埋め込みフォームへの移動のときだけ・URLや記号を含まないものだけ使う
    if (lead.i && (!lead.e || typeof lead.i !== "string" || lead.i.length > 140 || /https?:|www\.|@|[<>{}]/.test(lead.i))) { delete lead.i; delete lead.f; delete lead.k; }
    if (lead.f) lead.f = String(lead.f).slice(0, 40);
    window.__ffLead = lead;
    try { var rest = location.hash.replace(/([#&])ff=[^&]*&?/, "$1").replace(/[#&]$/, ""); history.replaceState(null, "", location.pathname + location.search + (rest && rest !== "#" ? rest : "")); } catch (e) { /* noop */ }
    return lead;
  } catch (e) { return null; }
}

function toast(lines, kind) {
  var old = D.getElementById(TOAST_ID); if (old) old.remove();
  var box = D.createElement("div"); box.id = TOAST_ID;
  box.style.cssText = "position:fixed;top:12px;right:12px;z-index:2147483647;max-width:360px;padding:12px 14px;border-radius:10px;" +
    "font:13px/1.6 -apple-system,'Hiragino Sans','Yu Gothic',sans-serif;color:#1d2330;box-shadow:0 6px 24px rgba(0,0,0,.25);" +
    "background:" + (kind === "err" ? "#fff1f0" : kind === "warn" ? "#fff7ed" : "#ecfdf3") + ";border:1px solid " + (kind === "err" ? "#f5b5ad" : kind === "warn" ? "#fed7aa" : "#b7e4c7");
  if (CFG.v) lines = lines.concat(["(ブックマーク版 " + CFG.v + ")"]);
  lines.forEach(function (l, i) {
    var p = D.createElement("div");
    if (typeof l === "object") { var a = D.createElement("a"); if (!/^https?:\/\//i.test(String(l.href))) return; a.href = l.href; a.rel = "noopener noreferrer"; a.target = "_blank"; a.textContent = l.text; a.style.cssText = "color:#2f5bea;text-decoration:underline"; p.appendChild(a); }
    else { p.textContent = l; if (i === 0) p.style.fontWeight = "600"; }
    box.appendChild(p);
  });
  var x = D.createElement("div"); x.textContent = "× 閉じる"; x.style.cssText = "margin-top:6px;color:#667085;cursor:pointer;font-size:12px;text-align:right";
  x.onclick = function () { box.remove(); }; box.appendChild(x);
  D.body.appendChild(box);
}

// ---- 項目収集(inject.js と同じ判定。docを引数にして iframe 内も扱えるようにしたもの)
var SEL = 'input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]):not([type=reset]):not([type=file]),textarea,select';
var CAPTCHA = "iframe[src*='recaptcha'], iframe[src*='hcaptcha'], iframe[src*='turnstile'], .g-recaptcha, .h-captcha, .cf-turnstile";


// チェックボックス/ラジオの並びの見出し(「お問合せ内容をお選びください」など)を取り出す
function groupHeading(el) {
  try {
    if (!el.name) return "";
    var same = el.ownerDocument.querySelectorAll('input[name="' + (window.CSS && CSS.escape ? CSS.escape(el.name) : el.name) + '"]'), n = same.length, a = el.parentElement;
    for (var k = 0; k < 6 && a; k++, a = a.parentElement) {
      if (a.querySelectorAll('input[name="' + (window.CSS && CSS.escape ? CSS.escape(el.name) : el.name) + '"]').length >= n) {
        var c = a.cloneNode(true);
        c.querySelectorAll("input,select,textarea,option,script,style,label").forEach(function (x) { x.remove(); });
        var t = (c.textContent || "").replace(/\s+/g, " ").trim();
        [].forEach.call(same, function (x) {   // 各選択肢のすぐ右の文字(<input>購入希望)を除いて、見出しだけにする
          var sb = x.nextSibling, tx = "";
          while (sb && !(sb.nodeType === 1 && /^(INPUT|BR|SELECT|TEXTAREA|DIV|P|LI|TR|TD|DT|DD|FIELDSET)$/.test(sb.tagName))) { tx += (sb.textContent || ""); sb = sb.nextSibling; }
          tx = tx.replace(/\s+/g, " ").trim(); if (tx) t = t.split(tx).join(" ");
        });
        t = t.replace(/\s+/g, " ").trim();
        if (t && t.length <= 40) return t;
        var p = a.previousElementSibling; if (p) { t = (p.textContent || "").replace(/\s+/g, " ").trim(); if (t && t.length <= 40) return t; }
      }
    }
  } catch (err) { /* noop */ }
  return "";
}

function collect(doc) {
  var win = doc.defaultView, root = doc.body, best = -1;
  for (var fi = 0; fi < doc.forms.length; fi++) {
    var n0 = doc.forms[fi].querySelectorAll(SEL).length;
    if (n0 > best) { best = n0; root = doc.forms[fi]; }
  }
  if (!root) return { fields: [], captcha: false };
  function ctxText(el) {
    var out = [];
    if (el.labels) for (var i = 0; i < el.labels.length; i++) out.push(el.labels[i].innerText || el.labels[i].textContent);
    if ((el.type === "checkbox" || el.type === "radio") && !(el.labels && el.labels.length)) {   // ラベルなしで、すぐ右に文字が続く形(<input>購入希望 <input>…)
      var sb = el.nextSibling, tx = "";
      while (sb && !(sb.nodeType === 1 && /^(INPUT|BR|SELECT|TEXTAREA|DIV|P|LI|TR|TD|DT|DD|FIELDSET)$/.test(sb.tagName))) { tx += (sb.textContent || ""); sb = sb.nextSibling; }
      tx = tx.replace(/\s+/g, " ").trim(); if (tx) return tx.slice(0, 40);
    }
    var al = el.getAttribute("aria-label"); if (al) out.push(al);
    var lb = el.getAttribute("aria-labelledby");
    if (lb) lb.split(/\s+/).forEach(function (id) { var e = doc.getElementById(id); if (e) out.push(e.textContent); });
    var tr = el.closest("tr");
    if (tr) { var th = tr.querySelector("th"); if (th) out.push(th.textContent); }
    var dd = el.closest("dd");
    if (dd && dd.previousElementSibling && dd.previousElementSibling.tagName === "DT") out.push(dd.previousElementSibling.textContent);
    var a = el.parentElement;
    // 見出し(label/th/dt)がすでに取れているときは、周りの文章を足さない(別の欄の見出しが混ざるのを防ぐ)
    var got = out.join(" ").replace(/必須|任意|※|＊|\*|\s/g, "");
    if (got.length >= 2) return out.join(" ").replace(/\s+/g, " ").trim();
    for (var k = 0; k < 3 && a && a !== root; k++, a = a.parentElement) {
      // 入力欄が2つ以上入っている入れ物(表全体など)の文章は、この欄のものではない
      if (a.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=submit]),select,textarea").length > 1) break;
      var c = a.cloneNode(true);
      c.querySelectorAll("select,textarea,input,option,script,style").forEach(function (x) { x.remove(); });
      var t = (c.textContent || "").replace(/\s+/g, " ").trim();
      if (t && t.length < 80) { out.push(t); break; }
    }
    return out.join(" ").replace(/\s+/g, " ").trim();
  }
  var res = [];
  root.querySelectorAll(SEL).forEach(function (el, i) {
    var st = win.getComputedStyle(el), r = el.getBoundingClientRect();
    var type = el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : (el.type || "text");
    var hidden = st.display === "none" || st.visibility === "hidden";
    var isChoice = type === "checkbox" || type === "radio";
    if (hidden && !isChoice) return;
    if (!isChoice) {  // スパム対策の罠(画面外・極小・透明・aria-hidden)の欄には入力しない
      if (r.width < 2 || r.height < 2 || r.right < 0 || r.bottom + win.scrollY < 0 || r.left < -500 || st.opacity === "0") return;
      if (el.closest('[aria-hidden="true"]')) return;
    }
    el.setAttribute("data-aff", String(i));
    var label = ctxText(el), near = "", nd = el.previousSibling;
    for (var h = 0; nd && h < 3; h++, nd = nd.previousSibling) {
      var tt = (nd.textContent || "").replace(/\s+/g, " ").trim();
      if (tt) { near = tt.length <= 20 ? tt : ""; break; }
    }
    res.push({
      group: isChoice ? groupHeading(el) : "", checked: !!el.checked,
      idx: i, type: type, name: el.name || "", id: el.id || "", near: near, placeholder: el.placeholder || "", label: label,
      required: el.required || el.getAttribute("aria-required") === "true" || /必須|＊|\*|※|required/i.test(label),
      options: type === "select" ? [].map.call(el.options, function (o) { return { v: o.value, t: (o.textContent || "").trim() }; }) : [],
      value: el.value || ""
    });
  });
  return { fields: res, captcha: !!doc.querySelector(CAPTCHA) };
}


// 入力後の読み返しと補正: サイトの入力ルール(pattern・maxlength・type など)に合わない値は、書式を変えて入れ直す
function fixInvalid(doc, actions) {
  var win = doc.defaultView, res = { fixed: [], bad: [] };
  function setV(el, v) {
    var proto = el.tagName === "TEXTAREA" ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new win.Event("input", { bubbles: true })); el.dispatchEvent(new win.Event("change", { bubbles: true }));
  }
  function lbl(el) { var l = (el.labels && el.labels[0] && el.labels[0].textContent) || el.getAttribute("aria-label") || el.placeholder || el.name || "欄"; return l.replace(/必須|任意|[＊*※\s]/g, "").slice(0, 14) || "欄"; }
  function half(s) { return s.replace(/[０-９Ａ-Ｚａ-ｚ＠．＋]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/[ー－―‐−]/g, "-").replace(/　/g, " "); }
  function full(s) { return s.replace(/[0-9A-Za-z]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0xFEE0); }); }
  function kata(s) { return s.replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }); }
  function hira(s) { return s.replace(/[ァ-ヶ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }); }
  actions.forEach(function (a) {
    if (a.op !== "fill") return;
    var el = doc.querySelector('[data-aff="' + a.idx + '"]'); if (!el || !el.value || typeof el.checkValidity !== "function") return;
    if (el.checkValidity()) return;
    var v = el.value, d = v.replace(/\D/g, ""), h = half(v), cands = [h, h.trim(), d, full(d), full(h), kata(v), hira(v), kata(h), hira(h)];
    if (d.length === 7) cands.push(d.slice(0, 3) + "-" + d.slice(3));
    if (/^0\d{9,10}$/.test(d)) cands.push(d.length === 10 ? d.slice(0, 2) + "-" + d.slice(2, 6) + "-" + d.slice(6) : d.slice(0, 3) + "-" + d.slice(3, 7) + "-" + d.slice(7));
    if (el.maxLength > 0 && v.length > el.maxLength) cands.push(v.slice(0, el.maxLength));
    var done = false, seen = {};
    for (var i = 0; i < cands.length && !done; i++) {
      var c = cands[i]; if (!c || c === v || seen[c]) continue; seen[c] = 1;
      setV(el, c);
      if (el.checkValidity()) { done = true; res.fixed.push(lbl(el)); }
    }
    if (!done) { setV(el, v); el.style.outline = "3px solid orange"; res.bad.push(lbl(el)); }
  });
  return res;
}
function applyActions(doc, actions) {
  var win = doc.defaultView;
  function setNative(el, value) {
    var proto = el.tagName === "TEXTAREA" ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new win.Event("input", { bubbles: true })); el.dispatchEvent(new win.Event("change", { bubbles: true }));
  }
  actions.forEach(function (a) {
    var el = doc.querySelector('[data-aff="' + a.idx + '"]'); if (!el) return;
    try {
      if (a.op === "fill") setNative(el, a.value);
      else if (a.op === "select") { el.value = a.value; el.dispatchEvent(new win.Event("input", { bubbles: true })); el.dispatchEvent(new win.Event("change", { bubbles: true })); }
      else if (a.op === "check" && !el.checked) { el.click(); if (!el.checked && el.labels && el.labels[0]) el.labels[0].click(); }
    } catch (e) { /* 1欄の失敗で止めない */ }
  });
  doc.querySelectorAll("[data-aff]").forEach(function (el) {
    var req = el.required || el.getAttribute("aria-required") === "true";
    var empty = el.type === "checkbox" || el.type === "radio" ? !el.checked : !el.value;
    if (req && empty) el.style.outline = "3px solid red";
  });
}

function contactLink() {
  var re = /お問い?合わせ|問合せ|contact|inquiry|資料請求|ご相談/i, as = D.querySelectorAll("a[href]");
  for (var i = 0; i < as.length; i++) {
    var href = as[i].getAttribute("href") || "";
    if (/^(mailto:|tel:|javascript:|#)/.test(href)) continue;
    if (!/^https?:\/\//i.test(as[i].href)) continue;   // 解決後のURLが http(s) 以外(javascript: の変則表記など)は使わない
    if (re.test((as[i].innerText || as[i].textContent || "").trim())) return as[i].href;
  }
  return null;
}


// ---- 「このリンクは違うかも」の判定(ページの様子から簡易に推測。確実ではないので参考表示)
function norm(t) { return String(t || "").toLowerCase().replace(/[\s　]/g, "").replace(/株式会社|有限会社|合同会社|\(株\)|（株）|㈱|inc\.?|co\.?,?ltd\.?|corporation|corp\.?/g, ""); }
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
function pageText() { return ((D.title || "") + " " + (D.body ? D.body.innerText || "" : "")); }
// 埋め込み(別サイトの枠)のうち、問い合わせフォームらしいものを1つ選ぶ(チャット・広告・地図などは選ばない)
function formFrame() {
  var form = /pardot|\/l\/\d+\/|hsforms|hubspot\.com\/(forms|share)|docs\.google\.com\/forms|forms\.gle|form\.run|formrun|formmailer|tayori|typeform|jotform|formstack|mktoweb|marketo|kintoneapp|form\.kintone|cognitoforms|zohopublic|forms\.zoho|wufoo|forms\.office|forms\.microsoft|questant|formzu|ssl\.form-mailer|f\.msgs|bownow|satori|b2bpage|form|contact|inquiry|toiawase|otoiawase|enquiry|entry/i;
  var widget = /intercom|zendesk|zopim|livechat|tawk|crisp|drift|chatwork|chatplus|channel\.io|karte|userlocal|app\.hubspot|js\.hs-|recaptcha|hcaptcha|turnstile|youtube|vimeo|maps|facebook|twitter|instagram|line\.me|doubleclick|googletagmanager|analytics/i;
  var best = null, bs = 0, big = [];
  [].forEach.call(D.querySelectorAll("iframe"), function (f) {
    var src = f.src || ""; if (!/^https?:\/\//i.test(src) || widget.test(src)) return;
    var same = false; try { same = !!(f.contentDocument && f.contentDocument.body); } catch (err) { same = false; } if (same) return;
    var r = f.getBoundingClientRect(), s = (form.test(src) ? 2 : 0) + (r.height >= 250 ? 1 : 0) + (r.width >= 250 ? 1 : 0);
    if (s >= 2) big.push(src);
    if (s >= 3 && s > bs) { bs = s; best = src; }
  });
  return best || (big.length === 1 ? big[0] : null);   // 名前で分からなくても、大きな埋め込みが1つだけならそれを開く
}
function leadHash(c, hi) {   // 埋め込みフォームのページへ、相手の会社名・調べた書き出し文などを引き継ぐ(e=1: 埋め込みから移ってきた印)
  var o = { c: c || "", u: location.href, e: 1, r: (lead && lead.r) || {} };
  if (hi && hi.intro) { o.i = hi.intro; o.k = hi.kind; o.f = hi.fact; o.p = hi.pages; } else if (lead && lead.i) { o.i = lead.i; o.k = lead.k; o.f = lead.f; o.p = lead.p; }
  var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function otherOriginFrames() {
  var skip = /recaptcha|hcaptcha|turnstile|google\.com\/maps|youtube|youtu\.be|vimeo|facebook|twitter|instagram|doubleclick|googletagmanager|analytics|line\.me|addthis/i, out = [];
  [].forEach.call(D.querySelectorAll("iframe"), function (f) {
    var src = f.src || ""; if (!/^https?:/.test(src) || skip.test(src)) return;
    var same = false; try { same = !!(f.contentDocument && f.contentDocument.body); } catch (e) { same = false; }
    if (!same) out.push(src);
  });
  return out;
}
function judgeLink(fields, formFound) {
  var ng = [], warn = [], txt = pageText(), head = (D.title || "") + " " + [].map.call(D.querySelectorAll("h1,h2"), function (h) { return h.textContent; }).join(" ");
  if (/(^|[^0-9])404([^0-9]|$)|not\s*found|ページが見つかりません|ページは存在しません|お探しのページ|削除されました|アクセスできません|有効期限|この(ドメイン|サイト)は/i.test(head) && !formFound) ng.push("リンク切れ(404など)の可能性があります");
  var hop = !!(lead && lead.e);   // 埋め込みフォームのページへ自動で移ってきたときは、別サイト・会社名なしが普通
  var oh = !hop && lead && lead.u ? hostOf(lead.u) : "", nh = hostOf(location.href);
  if (oh && nh && oh !== nh && nh.indexOf(oh) < 0 && oh.indexOf(nh) < 0) warn.push("登録のURLと別のサイトに移動しています(" + oh + " → " + nh + ")。会社が違う可能性があります");
  var c = norm(company);
  if (!hop && c.length >= 2 && norm(txt).indexOf(c) < 0 && norm(D.title).indexOf(c) < 0) warn.push("ページ内に会社名「" + company + "」が見当たりません(別の会社のページかも)");
  if (formFound) {
    var types = fields.map(function (f) { return f.type; }), n = fields.length;
    if (types.indexOf("password") >= 0) ng.push("パスワード欄があります(ログイン・会員登録のページかも)");
    if (n <= 1 || (n === 2 && types.indexOf("textarea") < 0 && types.indexOf("email") < 0)) ng.push("検索窓のような小さいフォームです。問い合わせフォームではない可能性があります");
    if (types.indexOf("textarea") < 0) warn.push("本文(お問い合わせ内容)の欄がありません(予約・申込・資料請求だけのフォームかも)");
    var lab = fields.map(function (f) { return f.label + " " + f.name; }).join(" ");
    if (/履歴書|志望|職務経歴|応募|エントリー|希望職種/.test(lab + " " + head)) warn.push("採用・応募用のフォームの可能性があります");
    if (/ログイン|会員登録|login|sign.?in/i.test(head)) warn.push("ログイン・会員向けのページの可能性があります");
  }
  return { ng: ng, warn: warn };
}


// ---- AI(Gemini)連携: 「AIの窓」(ツールと同じサイトの ai.html)に頼む。
// Geminiのキー・会社のサーバーの合言葉はブックマークにも相手のページにも入れない。相手のページに渡るのはAIの答えだけ
// 2つのやり方: ①標準(窓なし)= キーはブックマークの中。画面は切り替わらない
//              ②AIの窓 = キーは窓の中だけ(相手のページに一切渡らない)。押すと小さな窓が開く
var AIMODE = !CFG.ai ? "" : /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:\/]/.test(CFG.ai.helper || "") ? "helper" : (CFG.ai.key || (CFG.ai.url && CFG.ai.token)) ? "direct" : "";
var AI = AIMODE ? CFG.ai : null, aiFail = "", aiOk = false;
var HELPER = null, helperReady = null, helperSeq = 0, helperWait = {};
function helperOrigin() { try { return new URL(AI.helper).origin; } catch (err) { return ""; } }
// ブックマークを押した瞬間にだけ新しい窓を開ける(ブラウザの決まり)ので、最初に呼ぶ
function openHelper() {
  if (AIMODE !== "helper" || location.origin === helperOrigin() || /(^|\.)(claude\.ai|claudeusercontent\.com)$/i.test(location.hostname)) return;
  var w = null;
  try { w = window.open("", "ff_ai_helper", "popup,width=380,height=320,left=" + Math.max(0, (screen.availWidth || 1200) - 400) + ",top=60"); } catch (err) { w = null; }
  if (!w) { aiFail = "AIの窓を開けませんでした(このサイトでポップアップを許可してください)"; return; }
  var fresh = false; try { fresh = !w.location.href || w.location.href === "about:blank"; } catch (err) { fresh = false; }   // すでに開いているAIの窓(別サイト)なら、読み込み直さずに使う
  if (fresh) { try { w.location.replace(AI.helper); } catch (err) { /* noop */ } }
  HELPER = w;
  var org = helperOrigin();
  window.addEventListener("message", function (ev) {
    if (ev.origin !== org || ev.source !== HELPER || !ev.data || typeof ev.data !== "object") return;
    if (ev.data.t === "ff-ready" && helperReady && helperReady.resolve) {
      // 開いていたAIの窓が古い版なら、新しい版を読み込み直してから使う(1回だけ)
      if (AI.hv && ev.data.ver !== AI.hv && !helperReady.reloaded) { helperReady.reloaded = true; try { HELPER.location.replace(AI.helper); } catch (err) { /* noop */ } return; }
      helperReady.resolve(true);
    }
    if (ev.data.t === "ff-res" && helperWait[ev.data.id]) { helperWait[ev.data.id](ev.data); delete helperWait[ev.data.id]; }
  });
  helperReady = {};
  helperReady.p = new Promise(function (res) {
    helperReady.resolve = res;
    var n = 0, iv = setInterval(function () {   // 準備できるまで「こんにちは」を送る(すでに開いている窓は、これで返事をする)
      var cl = false; try { cl = HELPER.closed; } catch (err) { cl = false; }
      if (cl) { clearInterval(iv); aiFail = aiFail || "AIの窓が閉じられました(もう一度ブックマークを押すと開き直します)"; res(false); return; }
      if (++n > 40) { clearInterval(iv); res(false); return; }
      try { HELPER.postMessage({ t: "ff-hello" }, org); } catch (err) { /* 読み込み中 */ }
    }, 250);
    helperReady.p_then = function () { clearInterval(iv); };
  });
  helperReady.p.then(function () { if (helperReady.p_then) helperReady.p_then(); });
}
function helperCall(fn, body, ms) {
  if (AIMODE !== "helper" || !HELPER) return Promise.resolve(null);
  return helperReady.p.then(function (ok) {
    if (!ok) { aiFail = aiFail || "AIの窓から返事がありません(ポップアップの許可や、AIの窓が開いているかを確認してください)"; return null; }
    return new Promise(function (res) {
      var id = "r" + (++helperSeq) + "_" + Math.random().toString(36).slice(2), tm = setTimeout(function () { delete helperWait[id]; aiFail = aiFail || "AIの返事が遅すぎました"; res(null); }, ms || 45000);
      var watch = setInterval(function () { var closed = false; try { closed = HELPER.closed; } catch (err) { closed = false; } if (closed && helperWait[id]) { clearInterval(watch); clearTimeout(tm); delete helperWait[id]; aiFail = "AIの窓が閉じられました(もう一度ブックマークを押すと開き直します)"; res(null); } }, 400);
      helperWait[id] = function (d) { clearInterval(watch); clearTimeout(tm); if (d.ok) { if (fn !== "memory" && fn !== "learn") aiOk = true; res(d.data); } else { if (fn !== "memory" && fn !== "learn") aiFail = d.err || "AIがエラーを返しました"; res(null); } };
      try { HELPER.postMessage({ t: "ff-req", id: id, fn: fn, body: body || {} }, helperOrigin()); } catch (err) { clearTimeout(tm); aiFail = "AIの窓が閉じられました"; res(null); }
    });
  });
}
// ---- 窓を使わないやり方: 相手のページのスクリプトに覗かれないよう、空の枠(iframe)の中の、差し替えられていない通信機能を使う
var cleanFrame = null;
function safeFetch(url, init) {
  var f = fetch;
  try {
    if (!cleanFrame || !cleanFrame.isConnected) { cleanFrame = D.createElement("iframe"); cleanFrame.style.cssText = "display:none;width:0;height:0;border:0;position:absolute"; cleanFrame.setAttribute("aria-hidden", "true"); D.documentElement.appendChild(cleanFrame); }
    if (cleanFrame.contentWindow && cleanFrame.contentWindow.fetch) f = cleanFrame.contentWindow.fetch.bind(cleanFrame.contentWindow);
  } catch (err) { f = fetch; }
  return f(url, init);
}
var GCALL = null;
function srvCall(path, body, quiet) {   // 会社のサーバー(中継・学習の共有)
  if (!AI || !AI.url || !AI.token) return Promise.resolve(null);
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 15000);
  return safeFetch(String(AI.url).replace(/\/+$/, "") + path, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-token": AI.token }, body: JSON.stringify(body || {}) })
    .then(function (r) { clearTimeout(tm); if (!r.ok) { if (!quiet) aiFail = r.status === 401 ? "会社のサーバーの合言葉が違います" : r.status === 429 ? "会社のサーバーの1日の上限に達しました" : "会社のサーバーがエラーを返しました(" + r.status + ")"; return null; } return r.json(); })
    .catch(function () { clearTimeout(tm); if (!quiet) aiFail = "会社のサーバーに接続できませんでした(このサイトの設定で通信が止められている可能性があります)"; return null; });
}
function directCall(fn, body) {
  if (fn === "memory" || fn === "learn") return srvCall("/" + fn, body, true);   // 学習は会社のサーバーがあるときだけ
  if (AI.key) {
    if (!GCALL) GCALL = GEMINI.make(AI.key, AI.model, safeFetch);
    var job = fn === "ping" ? GCALL("「ok」とだけ答えてください。", { type: "OBJECT", properties: { ok: { type: "STRING" } }, required: ["ok"] }).then(function () { return { ok: true }; })
      : (Object.prototype.hasOwnProperty.call(AICORE, fn) && typeof AICORE[fn] === "function" ? AICORE[fn](GCALL, body || {}) : Promise.reject(new Error("対応していない依頼です")));
    return job.then(function (r) { aiOk = true; return r; }, function (e) { aiFail = String(e && e.message || e).replace(/^MODEL$/, "使えるGeminiのモデルが見つかりません") || "Geminiに接続できませんでした"; return null; });
  }
  return srvCall("/" + fn, body).then(function (r) { if (r) aiOk = true; return r; });
}
function aiRequest(fn, body, ms) { return !AI ? Promise.resolve(null) : AIMODE === "helper" ? helperCall(fn, body, ms) : directCall(fn, body); }
function aiCall(path, body) { return aiRequest(path.replace("/", ""), body); }
function aiPing() { return aiRequest("ping", {}, 40000).then(function (r) { return r && r.ok ? "" : (aiFail || "AIに接続できませんでした"); }); }
async function aiStatusLine() {
  if (!AI) return "AI: 使っていません(設定画面でGeminiのキーを入れて保存し、ブックマークを作り直すと使えます)";
  if (aiOk) return "AI: ✓ 動いています(" + (AIMODE === "helper" ? "AIの窓" : AI.key ? "Gemini" : "会社のサーバー") + ")";
  var why = aiFail || await aiPing();
  return aiOk ? "AI: ✓ 接続できています(今回はAIの出番がありませんでした)" : "AI: ✗ " + why;
}
// ---- 社内で共有する学習(会社のサーバー)。送るのは入力欄の見出しと種類だけ
var MEM = AIMODE === "helper" && AI.learn !== false ? AI : (AIMODE === "direct" && AI.url && AI.token ? AI : null);   // 学習: AIの窓(このブラウザ+会社のサーバー)、または会社のサーバー
function memSig(f) {
  var t = f.type === "select" ? "s" : f.type === "textarea" ? "m" : "t";
  var lb = String(f.label || "").replace(/必須|任意|[※＊*◆■●・:：()（）\[\]「」\s]/g, "").toLowerCase().slice(0, 50);
  if (lb.length >= 2) return t + "|" + lb;
  var nm = String(f.name || f.id || "").toLowerCase().replace(/\[\]$|[0-9]+/g, "").slice(0, 40), ph = String(f.placeholder || "").replace(/\s/g, "").slice(0, 30);
  return nm.length >= 2 || ph.length >= 2 ? t + "|n:" + nm + "|p:" + ph : "";
}
var memFail = "";
function memPost(path, body) { return aiRequest(path.replace("/", ""), body, 15000); }
function memLoad() { return memPost("/memory", {}).then(function (j) { return (j && j.mem && typeof j.mem === "object") ? j.mem : {}; }); }
function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
function fieldForAI(f) { return { i: f.idx, type: f.type, label: f.label, name: f.name, placeholder: f.placeholder, options: (f.options || []).slice(0, 12).map(function (o) { return o.t; }) }; }
// 相手の会社名の手がかり(サイト名・著作権表記・タイトル・見出し)
function companyHints() {
  var og = D.querySelector('meta[property="og:site_name"],meta[name="application-name"]'), sn = (og && og.content || "").trim();
  var all = (D.body && D.body.innerText) || "", cm = all.match(/(?:©|Ⓒ|ⓒ|copyright|\(c\))[\s\d,\-–~〜]*([^\n|｜。]{2,80})/i);
  var cp = cm ? cm[1].replace(/all\s*rights\s*reserved\.?/i, "").replace(/[\s.,]+$/, "").trim() : "";
  var h1 = ((D.querySelector("h1") || {}).textContent || "").replace(/\s+/g, " ").trim();
  var corp = /(株式会社|有限会社|合同会社|一般社団法人|公益財団法人|学校法人)\s*[^\s|｜\-–—:：、。]{1,20}|[^\s|｜\-–—:：、。]{1,20}\s*(株式会社|有限会社|合同会社)/;
  var tparts = (D.title || "").split(/\s*[|｜\-–—:：]\s*/).map(function (x) { return x.trim(); }).filter(Boolean);
  var guess = ((cp.match(corp) || [])[0]) || ((D.title.match(corp) || [])[0]) || sn || (tparts.length > 1 ? tparts[tparts.length - 1] : "");
  return { host: location.hostname, title: D.title || "", site_name: sn, copyright: cp, h1: h1.slice(0, 120), text: bodyText().slice(0, 1500), guess: String(guess).trim().slice(0, 40) };
}
// AIの答えがページに実際に書かれているか(作り話を防ぐ)
function namedOnPage(name, g) {
  var core = function (s) { return String(s || "").toLowerCase().replace(/株式会社|有限会社|合同会社|一般社団法人|公益財団法人|学校法人|\(株\)|（株）|inc\.?|co\.,?\s*ltd\.?|corporation|corp\.?|ltd\.?|[\s,.・]/g, ""); };
  var c = core(name); if (c.length < 2) return false;
  return core([g.title, g.site_name, g.copyright, g.h1, (D.body && D.body.innerText || "").slice(0, 20000)].join(" ")).indexOf(c) >= 0;
}
function bodyText() { var c = D.body ? D.body.cloneNode(true) : null; if (!c) return ""; var tt = c.querySelector("#" + TOAST_ID); if (tt) tt.remove(); c.querySelectorAll("script,style,noscript").forEach(function (x) { x.remove(); }); return (c.textContent || "").replace(/\s+/g, " ").slice(0, 2500); }
function pageDigest(doc) {
  var t = (doc.title || ""), m = doc.querySelector('meta[name="description"],meta[property="og:description"]');
  var hs = [].slice.call(doc.querySelectorAll("h1,h2"), 0, 10).map(function (h) { return h.textContent.replace(/\s+/g, " ").trim(); }).filter(Boolean).join(" / ");
  return { title: t.slice(0, 120), text: ((m && m.content ? m.content + " " : "") + hs).slice(0, 2500) };
}
// 相手の会社の取り組み(協賛・スポンサー・地域活動など)を、相手のサイトの中(同じサイト内のページだけ)から集める
function fetchDoc(url) {
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 5000);
  return fetch(url, { signal: ctl.signal, credentials: "omit" }).then(function (r) { clearTimeout(tm); var ct = r.headers.get("content-type") || ""; return r.ok && /html/i.test(ct) ? r.text() : ""; })
    .then(function (h) { if (!h) return null; var d = new DOMParser().parseFromString(h.slice(0, 800000), "text/html"); d.__url = url; return d; })
    .catch(function () { clearTimeout(tm); return null; });
}
var SPONSOR_RE = /協賛|スポンサー|オフィシャル(サプライヤー|パートナー|スポンサー)|公式(スポンサー|パートナー|サポーター|サプライヤー)|パートナー(企業|契約)|サポーター企業|冠大会|冠スポンサー|タイアップ|コラボ|出展|後援|特別協力|ネーミングライツ|命名権/;
var ACT_RE = /支援|応援|寄付|寄贈|参画|開催|大会|マラソン|フェス|祭り|まつり|イベント|キャンペーン|地域|社会貢献|SDGs|受賞|発売|リニューアル|オープン|スポーツ|チーム|選手/i;
var LINK_RE = /news|topics|info|press|release|csr|csv|sustainab|sdgs|sponsor|kyosan|partner|activit|communit|event|social|contribution|sports|support|協賛|スポンサー|お知らせ|ニュース|プレス|社会貢献|地域|スポーツ|イベント|取り?組み|活動|サステナ|トピックス|新着|応援/i;
function docText(d) {
  var b = d.body; if (!b) return "";
  var c = b.cloneNode(true); c.querySelectorAll("script,style,noscript,svg,form,#" + TOAST_ID).forEach(function (x) { x.remove(); });
  c.querySelectorAll("li,p,div,br,h1,h2,h3,h4,h5,h6,tr,dt,dd,section,article,time,a").forEach(function (x) { x.appendChild((x.ownerDocument || D).createTextNode("\n")); });   // 読み込んだページは画面に出ていないので、段落ごとに改行を入れて1行ずつにする
  return c.textContent || "";
}
function fetchText(url, ms) {
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, ms || 5000);
  return fetch(url, { signal: ctl.signal, credentials: "omit" }).then(function (r) { clearTimeout(tm); return r.ok ? r.text().then(function (t) { return { t: t.slice(0, 800000), ct: r.headers.get("content-type") || "" }; }) : null; })
    .catch(function () { clearTimeout(tm); return null; });
}
function fetchDoc(url) {
  return fetchText(url).then(function (r) { if (!r || !/html/i.test(r.ct)) return null; var d = new DOMParser().parseFromString(r.t, "text/html"); d.__url = url; return d; });
}
// 同じサイト内のURLにそろえる(www の有無の違いは同じサイトとみなす)
function sameSite(href, base) {
  var u; try { u = new URL(href, base || location.href); } catch (err) { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  var a = u.hostname.replace(/^www\./, ""), b = location.hostname.replace(/^www\./, "");
  if (a !== b) return null;
  if (/\.(pdf|jpe?g|png|gif|webp|svg|zip|xlsx?|docx?|pptx?|mp4|mp3)$/i.test(u.pathname)) return null;
  return location.origin + u.pathname + u.search;
}
// サイトマップ(sitemap.xml)から、ニュース・協賛・CSRなどのページを探す
async function sitemapUrls() {
  var out = [], tried = 0;
  async function readMap(url, depth) {
    if (tried++ > 3) return; var r = await fetchText(url, 4000); if (!r || !/<(urlset|sitemapindex)/i.test(r.t)) return;
    var locs = []; r.t.replace(/<loc>\s*([^<\s]+)\s*<\/loc>(?:[\s\S]{0,200}?<lastmod>\s*([^<\s]+))?/gi, function (m, l, lm) { locs.push({ u: l.replace(/&amp;/g, "&"), d: lm || "" }); return m; });
    if (/<sitemapindex/i.test(r.t) && depth < 1) {
      var subs = locs.filter(function (x) { return /news|topic|info|post|press|csr|sustain|sponsor|page/i.test(x.u); }).slice(0, 2);
      for (var k = 0; k < subs.length; k++) await readMap(subs[k].u, depth + 1);
    } else out = out.concat(locs);
  }
  await readMap(location.origin + "/sitemap.xml", 0);
  return out;
}
async function companyFacts(onProgress) {
  var seen = {}, here = location.href.split("#")[0], pages = 0; seen[here] = 1;
  var home = location.pathname === "/" ? D : await fetchDoc(location.origin + "/"); seen[location.origin + "/"] = 1; if (home && home !== D) pages++;
  var docs = [D].concat(home && home !== D ? [home] : []), cands = {};
  function add(u, s) { if (!u || seen[u]) return; cands[u] = Math.max(cands[u] || 0, s); }
  function linksOf(d, strongOnly) {
    [].forEach.call(d.querySelectorAll("a[href]"), function (a) {
      var u = sameSite(a.getAttribute("href"), d.__url || location.href); if (!u) return;
      var t = ((a.textContent || "") + " " + u).replace(/\s+/g, " "), sc = (SPONSOR_RE.test(t) ? 6 : 0) + (LINK_RE.test(t) ? 2 : 0);
      if (strongOnly ? sc >= 6 : sc) add(u, sc);
    });
  }
  docs.forEach(function (d) { linksOf(d, false); });
  // よくある場所も試す
  ["/news/", "/topics/", "/sustainability/", "/csr/", "/sponsor/", "/sponsorship/", "/activity/", "/company/"].forEach(function (p) { add(location.origin + p, 1); });
  // サイトマップ: 協賛らしいURLは高く、ニュースは新しい順に
  var sm = await sitemapUrls();
  sm.sort(function (x, y) { return (y.d || "").localeCompare(x.d || ""); });
  sm.forEach(function (x, n) { var u = sameSite(x.u); if (!u) return; var sc = (/sponsor|kyosan|partner|support|event|marathon|sports|tieup|collab/i.test(u) ? 5 : 0) + (LINK_RE.test(u) && n < 40 ? 1 : 0) + (x.d && n < 10 ? 1 : 0); if (sc) add(u, sc); });   // 更新日が新しいページ(最新のお知らせなど)も少しだけ見る
  async function round(n, strongOnly) {
    var list = Object.keys(cands).filter(function (u) { return !seen[u]; }).sort(function (a, b) { return cands[b] - cands[a]; }).slice(0, n);
    list.forEach(function (u) { seen[u] = 1; });
    if (onProgress) onProgress(pages + list.length);
    var got = (await Promise.all(list.map(fetchDoc))).filter(Boolean);
    pages += got.length; got.forEach(function (d) { linksOf(d, strongOnly); }); docs = docs.concat(got);
  }
  await round(7, true);    // 1回目: ニュース一覧・CSR・協賛ページなど(この中の「協賛」などの記事リンクも拾う)
  await round(6, true);    // 2回目: 協賛・スポンサーの記事そのもの
  var sp = [], ac = [], dup = {};
  function take(text) {
    String(text || "").split(/\n|。/).forEach(function (line) {
      var l = line.replace(/\s+/g, " ").trim(); if (l.length < 8 || l.length > 160 || dup[l]) return; dup[l] = 1;
      if (SPONSOR_RE.test(l)) sp.push(l); else if (ACT_RE.test(l)) ac.push(l);
    });
  }
  docs.forEach(function (d) { take(docText(d)); });
  // ページの中身を画面で組み立てるサイト(WordPress など)は、記事のデータ(REST API)や更新情報(RSS)からも探す
  if (sp.length < 3) {
    var strip = function (h) { var d = new DOMParser().parseFromString("<div>" + String(h || "") + "</div>", "text/html"); return (d.body.textContent || "").replace(/\s+/g, " ").trim(); };
    var extra = await Promise.all(["協賛", "スポンサー", "パートナー"].map(function (q) { return fetchText(location.origin + "/wp-json/wp/v2/posts?per_page=20&_fields=title,excerpt&search=" + encodeURIComponent(q), 5000); })
      .concat([fetchText(location.origin + "/feed/", 5000)]));
    extra.forEach(function (r) {
      if (!r || !r.t) return; pages++;
      if (/json/i.test(r.ct) || /^\s*\[/.test(r.t)) { try { JSON.parse(r.t).slice(0, 20).forEach(function (po) { take(strip(po.title && po.title.rendered) + "\n" + strip(po.excerpt && po.excerpt.rendered)); }); } catch (err) { /* noop */ } }
      else if (/<rss|<feed/i.test(r.t)) { r.t.replace(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi, function (m, t1) { take(strip(t1)); return m; }); r.t.replace(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/gi, function (m, t2) { take(strip(t2).slice(0, 300)); return m; }); }
    });
  }
  var dg = pageDigest(home || D);
  return { title: dg.title, text: dg.text, facts: sp.slice(0, 20).concat(ac.slice(0, 30 - Math.min(sp.length, 20))), pages: pages + 1, sponsorHits: sp.length };
}
// 相手に合わせた書き出し文を作る(相手のサイトを調べる → AIが1文にする)
async function researchIntro(company) {
  toast(["相手の会社の取り組み(協賛・イベントなど)を調べています…"], "ok");
  var cf = await companyFacts(function (n) { toast(["相手の会社の取り組み(協賛・イベントなど)を調べています…(" + n + "ページ目まで)"], "ok"); });
  var ir = await aiCall("/intro", { company: company, title: cf.title, text: cf.text, facts: cf.facts, angle: AI.angle || "" });
  return { intro: ir && ir.intro || "", kind: ir && ir.kind || "none", fact: ir && ir.fact || "", ok: !!ir, pages: cf.pages, hits: cf.sponsorHits };
}
function homeDigest() {   // 相手サイトのトップページ(同じサイト内なので取得できる)から、会社の説明を読む
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 5000);
  return fetch(location.origin + "/", { signal: ctl.signal, credentials: "omit" }).then(function (r) { clearTimeout(tm); return r.ok ? r.text() : ""; })
    .then(function (h) { if (!h) return pageDigest(D); return pageDigest(new DOMParser().parseFromString(h, "text/html")); })
    .catch(function () { clearTimeout(tm); return pageDigest(D); });
}

// ---- 実行
openHelper();   // 最初に(ブックマークを押した瞬間のうちに)AIの窓を用意する
var lead = readLead(), company = "", row = {};
if (lead) { company = lead.c || ""; row = lead.r || {}; }

var docs = [D];
[].forEach.call(D.querySelectorAll("iframe"), function (f) { try { if (f.contentDocument && f.contentDocument.body) docs.push(f.contentDocument); } catch (e) { /* 別オリジンのiframeは触れない */ } });
var best = null, captcha = false;
docs.forEach(function (d) {
  var r = collect(d); if (r.captcha) captcha = true;
  if (!best || r.fields.length > best.fields.length) best = { doc: d, fields: r.fields };
});
var preKinds = {}, aiForm = false;
if (!best || !FC.looksLikeForm(best.fields)) {
  if (/(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$/i.test(location.hostname) || (AI && location.origin === helperOrigin())) return toast(["ここはツールの画面です", "このボタンは、相手の会社の問い合わせフォームのページを開いてから押してください", AI ? (AIMODE === "helper" ? "このブックマークはAIの窓を使う設定です(キーはブックマークに入っていません)" : "このブックマークはAIを使う設定です") : "このブックマークはAIを使わない設定です(キーを入れて保存し、ブックマークを作り直すと使えます)"], "warn");
  // ツールのルールではフォームと判断できなくても、AIが「名前・メール・本文などの入力欄がある」と判断したら入力する
  if (best && best.fields.length && AI && AI.classify) {
    var cand = best.fields.filter(function (f) { return f.type !== "checkbox" && f.type !== "radio" && !f.value; }).slice(0, 40);
    if (cand.length) {
      toast(["フォームかどうかAIに確認しています…"], "ok");
      var cr0 = await aiCall("/classify", { fields: cand.map(fieldForAI) }), ks0 = (cr0 && cr0.kinds) || {}, kset = {};
      var useful = Object.keys(ks0).filter(function (k) { return ks0[k] && ks0[k] !== "none"; });
      useful.forEach(function (k) { kset[ks0[k]] = 1; });
      if (useful.length >= 2 && (kset.email || kset.message)) { aiForm = true; useful.forEach(function (k) { preKinds[+k] = ks0[k]; }); }
    }
  }
  if (!aiForm) {
  // 問い合わせフォームが別サイトの枠に埋め込まれている → そのフォームのページを自動で開く(会社名を引き継ぐ)
  var ff = formFrame();
  if (ff) {
    if (!company) {
      var g1 = companyHints(), nm = "";
      if (AI) { toast(["埋め込みフォームを開く準備をしています…"], "ok"); var cn1 = await aiCall("/company", g1); nm = cn1 && cn1.name && namedOnPage(cn1.name, g1) ? cn1.name : ""; }
      company = nm || g1.guess || "";
    }
    var hopIntro = null;
    if (AI && AI.intro && /\{ai_intro\}/.test((CFG.message || "") + (CFG.subject || "")) && !(lead && lead.i)) hopIntro = await researchIntro(company);   // フォームのページは別サイトなので、ここ(相手の会社のサイト)で先に調べておく
    var dest = ff + (ff.indexOf("#") >= 0 ? "&ff=" : "#ff=") + leadHash(company, hopIntro);
    toast(["フォームは別のサイトの枠に埋め込まれているため、フォームのページを開きます", company ? "相手の会社名「" + company + "」を引き継ぎます" : "", "開いたら、もう一度ブックマークを押してください", { href: dest, text: "▶ 開かないときはこちら(" + hostOf(ff) + ")" }].filter(Boolean), "warn");
    setTimeout(function () { location.href = dest; }, 1500);
    return;
  }
  var link = contactLink();
  var frames = otherOriginFrames();
  var jn = judgeLink([], false), lines = [jn.ng.length ? "✗ このリンクは違うかもしれません" : "フォームが見つかりませんでした"];
  jn.ng.concat(jn.warn).forEach(function (m) { lines.push("・" + m); });
  var here = location.href.split("#")[0].replace(/\/$/, ""), linkNew = link && link.split("#")[0].replace(/\/$/, "") !== here;
  if (frames.length) { lines.push("フォームは別のサイトの枠(埋め込み)の中にあるため、ここでは入力できません。次のリンクを開いてから、もう一度ブックマークを押してください:"); lines.push({ href: frames[0] + (lead && lead.__raw ? "#ff=" + lead.__raw : ""), text: "▶ フォーム本体を開く(" + hostOf(frames[0]) + ")" }); }
  else if (linkNew) { lines.push("「お問い合わせ」リンクがあります。開いてからもう一度ブックマークを押してください:"); lines.push({ href: link + (lead && lead.__raw ? "#ff=" + lead.__raw : ""), text: link.slice(0, 60) }); }
  else lines.push("このページにはフォームがないようです(別オリジンの埋め込みフォームは入力できません)。手動で対応してください。");
  if (AI && AI.judge) {
    toast(lines.concat(["AIに確認しています…"]), "warn");
    var pd0 = pageDigest(D), jr = await aiCall("/judge", { company: company, url: location.href, title: pd0.title, text: bodyText(), fields: [] });
    if (jr && jr.verdict) lines.push("AIの判断: " + (jr.verdict === "ng" ? "✗ " : jr.verdict === "ok" ? "✓ " : "？ ") + jr.reason);
  }
  lines.push(await aiStatusLine());
  return toast(lines, "warn");
  }
}
// 相手の会社名: リストに無いときは、ページ(サイト名・著作権表記など)からAIが読み取る。AIが使えないときは、候補を入れた状態で聞く
var companyNote = "";
if (!company) {
  var g = companyHints(), aiName = "";
  if (AI) { toast(["相手の会社名を読み取っています…"], "ok"); var cn = await aiCall("/company", g); aiName = cn && cn.name && namedOnPage(cn.name, g) ? cn.name : ""; }
  if (aiName) { company = aiName; companyNote = "相手の会社名をAIがページから読み取りました:「" + company + "」(違うときは本文を直してください)"; }
  else { var ans = window.prompt("相手の会社名を入力してください(本文の {company} に入ります。空欄でもOK)", g.guess || ""); if (ans === null) return; company = ans.trim(); }
  if (lead) lead.c = company; else window.__ffLead = { c: company, r: {} };
}
var usesIntro = /\{ai_intro\}/.test((CFG.message || "") + (CFG.subject || ""));
var aiNotes = [];
if (aiForm) aiNotes.push("ツールのルールではフォームと判断できませんでしたが、AIがフォームと判断したので入力しました(内容をよく確認してください)");
if (AI && (AI.classify || AI.judge || (AI.intro && usesIntro))) toast(["AIに確認しています…"], "ok");
var introText = "";
if (AI && AI.intro && usesIntro) {
  var rI = lead && lead.i ? { intro: lead.i, kind: lead.k || "none", fact: lead.f || "", ok: true, pages: lead.p || 0, carried: true } : await researchIntro(company);
  if (rI.intro) { introText = rI.intro; aiNotes.push("AIが相手の" + (rI.kind === "sponsor" ? "協賛・スポンサー活動" : rI.kind === "activity" ? "取り組み" : "事業") + "を調べて書き出し文を入れました(" + (rI.carried ? "元のサイトで調べた内容・" : "") + rI.pages + "ページを確認/もとにした事実:「" + rI.fact + "」)"); }
  else if (rI.ok) { introText = AI.introFallback || ""; aiNotes.push("相手のサイト(" + rI.pages + "ページ)を調べましたが、書き出し文に使える具体的な取り組みが" + (rI.hits ? "見つかったものの、文にできませんでした(協賛などの記述 " + rI.hits + "件)" : "見つかりませんでした") + (introText ? "。用意した書き出し文を入れました" : "。{ai_intro} は空になります")); }
}
if (companyNote) aiNotes.push(companyNote);
var lv = Object.assign({}, row, { _company: company, ai_intro: introText });
var values = FC.buildValues(CFG, lv);
values.message = values.message.replace(/\n{3,}/g, "\n\n").replace(/^\s+/, "");
var bad = FC.unresolved(values.subject + "\n" + values.message);
if (bad.length) return toast(["未設定の差し込みがあります", bad.map(function (b) { return "{" + b + "}"; }).join("、"), "サイトの設定または本文テンプレを確認してください(入力はしていません)"], "err");
var aiKinds = Object.assign({}, preKinds);
// ルールで判定できなかった欄: ①社内で学習した記憶 → ②それでも分からない欄だけAIに聞く → ③AIの判断を記憶に足す
var unk = best.fields.filter(function (f) { var k = FC.classify(f); return !Object.prototype.hasOwnProperty.call(preKinds, f.idx) && (!k || k === "none") && f.type !== "checkbox" && f.type !== "radio" && !f.value; });
var sigCount = {}; best.fields.forEach(function (f) { var s = memSig(f); if (s) sigCount[s] = (sigCount[s] || 0) + 1; });
var uniqSig = function (f) { var s = memSig(f); return s && sigCount[s] === 1 ? s : ""; };   // 同じ見出しの欄が複数ある(姓・名など)ものは記憶しない・使わない
var here0 = location.href.split("#")[0];
// ---- ミスの学習: 入力したあとに人が直してから、もう一度ブックマークを押すと、直し方を覚える(覚えるのは欄の見出しと種類だけ。値は覚えない)
var prev = window.__ffFilled;
if (MEM && prev && prev.url === here0) {
  var vmap = [["fullname", values.fullname], ["sei", values.sei], ["mei", values.mei], ["kana", values.kana], ["kana_sei", values.kana_sei], ["kana_mei", values.kana_mei],
    ["email", values.email], ["company", values.company], ["department", values.department], ["position", values.position], ["phone", values.phone], ["zip", values.zip],
    ["prefecture", values.prefecture], ["address", values.address], ["address", values.address_nobld], ["address", (values.city || "") + (values.street || "")], ["address", values.street], ["city", values.city],
    ["building", values.building], ["website", values.website], ["subject", values.subject]];
  var normV = function (v) { return String(v || "").replace(/[\s　\-－ー‐−]/g, "").toLowerCase(); };
  var kindOfValue = function (v) { var n = normV(v); if (n.length < 2) return ""; for (var q = 0; q < vmap.length; q++) if (vmap[q][1] && normV(vmap[q][1]) === n) return vmap[q][0]; return ""; };
  var fixes = [];
  best.fields.forEach(function (f) {
    if (f.type === "checkbox" || f.type === "radio" || f.type === "select") return;
    var s = uniqSig(f), el = best.doc.querySelector('[data-aff="' + f.idx + '"]'); if (!s || !el) return;
    var cur = String(el.value || "").trim(), pv = prev.items[f.idx];
    if (pv) {
      if (hashStr(cur) === pv.h) return;   // 直していない
      if (!cur) fixes.push({ s: s, k: "none" });   // 入れた値を消した → この欄には入れない
      else { var k1 = kindOfValue(cur); if (k1 && k1 !== pv.k) fixes.push({ s: s, k: k1 }); }   // 別の自社情報に入れ替えた
    } else if (cur && !prev.pre[f.idx]) { var k2 = kindOfValue(cur); if (k2) fixes.push({ s: s, k: k2 }); }   // 入っていなかった欄に、人が自社情報を入れた
  });
  if (fixes.length) {
    var lr0 = await memPost("/learn", { items: fixes, fix: true }); delete window.__ffFilled;
    var names = { none: "入れない", fullname: "氏名", sei: "姓", mei: "名", kana: "フリガナ", kana_sei: "セイ", kana_mei: "メイ", email: "メール", company: "会社名", department: "部署", position: "役職", phone: "電話", zip: "郵便番号", prefecture: "都道府県", address: "住所", city: "市区町村", building: "建物名", website: "URL", subject: "件名" };
    return toast([lr0 ? "✓ 直した内容を学習しました(" + fixes.length + "件)" : "直した内容を学習できませんでした(" + (aiFail || "AIの窓に接続できません") + ")"].concat(fixes.slice(0, 6).map(function (x) { return "・「" + x.s.replace(/^[tsm]\|(n:)?/, "").slice(0, 20) + "」→ " + (names[x.k] || x.k); })).concat(["次から、同じ見出しの欄にはこの内容で入力します(入力し直すときはページを読み込み直してから押してください)"]), lr0 ? "ok" : "warn");
  }
}
// 学習した記憶(このブラウザで直した内容+社内の学習)は、ルールの判断より優先する
if (MEM) {
  var mem = await memLoad(), nMem = 0;
  best.fields.forEach(function (f) {
    if (f.type === "checkbox" || f.type === "radio" || Object.prototype.hasOwnProperty.call(preKinds, f.idx)) return;
    var s = uniqSig(f); if (!s || !mem[s] || FC.KINDS.indexOf(mem[s]) < 0) return;
    if ((FC.classify(f) || "none") !== mem[s]) nMem++;
    aiKinds[f.idx] = mem[s];
  });
  unk = unk.filter(function (f) { return !Object.prototype.hasOwnProperty.call(aiKinds, f.idx); });
  if (nMem) aiNotes.push("学習した内容で判断した欄: " + nMem + "件");
}
if (AI && AI.classify && unk.length) {   // 自社情報・本文は送らない
  var cr = await aiCall("/classify", { fields: unk.map(fieldForAI) });
  if (cr && cr.kinds) {
    var learn = [];
    Object.keys(cr.kinds).forEach(function (k) {
      var kd = cr.kinds[k]; if (!kd) return;
      if (kd !== "none") aiKinds[+k] = kd;
      var f = best.fields.filter(function (x) { return x.idx === +k; })[0], s = f && uniqSig(f); if (s) learn.push({ s: s, k: kd });
    });
    var nAi = Object.keys(cr.kinds).filter(function (k) { return cr.kinds[k] && cr.kinds[k] !== "none"; }).length; if (nAi) aiNotes.push("AIが判断した欄: " + nAi + "件");
    if (MEM && learn.length) { var lr = await memPost("/learn", { items: learn }); if (lr && lr.added) aiNotes.push("AIの判断" + lr.added + "件を学習に追加しました"); }
  }
}
var preFilled = {}; best.fields.forEach(function (f) { if (f.value) preFilled[f.idx] = 1; });
var plan = FC.planFill(best.fields, values, CFG, aiKinds);
applyActions(best.doc, plan.actions);
var fx = fixInvalid(best.doc, plan.actions);
// 次にもう一度押されたとき、人が直したかどうかを見分けるための控え(値そのものは持たず、短い記号だけ)
try {
  var snap = { url: here0, items: {}, pre: preFilled };
  plan.actions.forEach(function (ac) { var el = best.doc.querySelector('[data-aff="' + ac.idx + '"]'); var f = best.fields.filter(function (x) { return x.idx === ac.idx; })[0]; if (el && f && ac.op === "fill") snap.items[ac.idx] = { h: hashStr(String(el.value || "").trim()), k: aiKinds[ac.idx] || FC.classify(f) || "" }; });
  window.__ffFilled = snap;
} catch (err) { /* noop */ }
if (AI && AI.classify) {   // 入力漏れチェック: 必須の選択肢が空のままなら、AIに「営業として無難な選択肢」を選ばせる(選択肢の文言だけを送る)
  var qs = [], seenR = {};
  best.fields.forEach(function (f) {
    var el = best.doc.querySelector('[data-aff="' + f.idx + '"]'); var inq = /問い?合わ?せ(内容|種別|種類|項目|区分)|ご?用件|ご相談(内容|種別)|inquiry/i.test(f.group || ""); if (!el || !(f.required || inq)) return;
    if (f.type === "select" && !el.value && f.options.length > 1) qs.push({ q: f.idx, label: f.label || f.name, options: f.options.map(function (o) { return o.t; }), el: el, kind: "select" });
    if ((f.type === "radio" || (f.type === "checkbox" && inq)) && f.name && !seenR[f.type + f.name]) {
      seenR[f.type + f.name] = 1;
      var grp = best.fields.filter(function (g) { return g.type === f.type && g.name === f.name; });
      var els = grp.map(function (g) { return best.doc.querySelector('[data-aff="' + g.idx + '"]'); });
      if (els.length > 1 && !els.some(function (x) { return x && x.checked; })) qs.push({ q: f.idx, label: (f.group || f.label || f.name), options: grp.map(function (g) { return g.label || g.name; }), els: els, kind: "radio" });
    }
  });
  if (qs.length) {
    var chr = await aiCall("/choose", { questions: qs.slice(0, 10).map(function (x) { return { q: x.q, label: x.label, options: x.options }; }) });
    var nPick = 0;
    if (chr && chr.picks) qs.forEach(function (x) {
      var ix = chr.picks[x.q]; if (ix == null) return;
      try {
        if (x.kind === "select") { var o = x.el.options[ix]; if (o) { x.el.value = o.value; x.el.dispatchEvent(new Event("input", { bubbles: true })); x.el.dispatchEvent(new Event("change", { bubbles: true })); nPick++; } }
        else if (x.els[ix]) { x.els[ix].click(); nPick++; }
      } catch (err) { /* noop */ }
    });
    if (nPick) { aiNotes.push("AIが必須の選択項目を" + nPick + "件選びました(内容を確認してください)"); plan.unfilled = plan.unfilled.filter(function (u) { return !/^(select|radio):/.test(u); }); }
  }
}
var jd = judgeLink(best.fields, true), few = plan.filled.length < 3;
if (Object.keys(aiKinds).some(function (k) { return aiKinds[k] === "message"; })) jd.warn = jd.warn.filter(function (m) { return !/^本文\(お問い合わせ内容\)の欄がありません/.test(m); });
var out = [(jd.ng.length ? "⚠ 入力しましたが、このリンクは違うかもしれません" : "✓ " + plan.filled.length + "項目を入力しました" + (company ? "(" + company + ")" : ""))];
jd.ng.concat(jd.warn).forEach(function (m) { out.push("・" + m); });
var aiLevel = "";
if (AI && AI.judge && (jd.ng.length || jd.warn.length || plan.filled.length < 3)) {
  var pd = pageDigest(D), jr2 = await aiCall("/judge", { company: company, url: location.href, title: pd.title, text: bodyText(), fields: best.fields.map(function (f) { return f.label || f.name || f.placeholder; }).slice(0, 25) });
  if (jr2 && jr2.verdict) { out.push("AIの判断: " + (jr2.verdict === "ng" ? "✗ " : jr2.verdict === "ok" ? "✓ " : "？ ") + jr2.reason); aiLevel = jr2.verdict; }
}
aiNotes.forEach(function (m) { out.push("・" + m); });
var stl = await aiStatusLine(); out.push(stl + (/✗/.test(stl) ? "。ルールだけで入力しました" : ""));
if (MEM && memFail) out.push("・(" + memFail + ")");
if (few) out.push("・入力できた項目が少ないです(" + plan.filled.length + "項目)。フォームの種類を確認してください");
(plan.notes || []).forEach(function (m) { out.push("・" + m); });
if (fx.fixed.length) out.push("・サイトの入力形式に合わせて補正しました: " + fx.fixed.join("、"));
if (fx.bad.length) out.push("⚠ 形式が合わない可能性(橙枠): " + fx.bad.join("、"));
if (plan.unfilled.length) out.push("⚠ 必須で未入力(赤枠): " + plan.unfilled.join("、"));
if (captcha) out.push("⚠ CAPTCHAがあります(手動で解いてください)");
out.push("内容を確認して、ご自身で送信してください");
toast(out, jd.ng.length || aiLevel === "ng" ? "err" : (plan.unfilled.length || fx.bad.length || captcha || jd.warn.length || few || aiLevel === "maybe" ? "warn" : "ok"));
