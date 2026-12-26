/* ブックマークレット本体(ビルド時に formcore.js と合体して1つの関数になる)。
   CFG = {sender, subject, message, inquiry_type_prefer}。サイトが設定を埋め込んで実行する。 */
var D = document;
var TOAST_ID = "__ff_toast";
// Chrome拡張から動かしたとき(CFG.ext)。キーや合言葉はページに渡さず、拡張の裏側(バックグラウンド)が付けて通信する
var EXT = !!(CFG.ext && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage);
function extSend(m) { if (!EXT) return; try { chrome.runtime.sendMessage(m).catch(function () {}); } catch (e) { /* 拡張が更新された直後など */ } }
// 拡張だけ: 別サイトの枠(埋め込みフォーム)の中で動いているとき。通知は枠の中ではなく、元のページとサイドパネルに出す
var IN = EXT && !!CFG.frame;
function extAsk(m) { if (!EXT) return Promise.resolve(null); try { return chrome.runtime.sendMessage(m).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); } }
var AGAIN = EXT ? "開いたら自動で入力します" : "開いたら、もう一度ブックマークを押してください";

function readLead() {
  if (window.__ffLead) return window.__ffLead;
  var m = location.hash.match(/[#&]ff=([^&]+)/), fromHash = !!m;
  if (!m && EXT && typeof window.__ffLeadRaw === "string") m = [0, window.__ffLeadRaw];   // 拡張の「このページで入力」: 開いた営業先の情報を引き継ぐ
  if (!m) return null;
  try {
    var json = decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/"))));
    var lead = JSON.parse(json); lead.__raw = m[1];
    // 引き継いだ書き出し文は、埋め込みフォームへの移動のときだけ・URLや記号を含まないものだけ使う
    if (lead.i && (!lead.e || typeof lead.i !== "string" || lead.i.length > 420 || /https?:|www\.|@|[<>{}]/.test(lead.i))) { delete lead.i; delete lead.f; delete lead.k; }
    if (lead.v) { try { var vu = new URL(String(lead.v)); lead.v = /^https?:$/.test(vu.protocol) ? vu.href.slice(0, 300) : ""; } catch (e) { lead.v = ""; } }
    if (lead.n) lead.n = String(lead.n).replace(/https?:\S*|[<>{}]/g, "").slice(0, 100);
    if (lead.i && /^(?:[fgct]\d{1,3}){1,12}$/.test(String(lead.g || ""))) {   // 色分けの長さと出典。合計が文の長さと合うときだけ使う
      var gp = 0, gs = String(lead.g).match(/[fgct]\d+/g).map(function (q) { var n = +q.slice(1), t = lead.i.slice(gp, gp + n); gp += n; return [q[0], t]; }), cl = function (v, n) { return String(v || "").replace(/[<>{}]|https?:/g, "").slice(0, n); }, lu = "";
      try { var pu = new URL(String(lead.l || "")); if (/^https?:$/.test(pu.protocol)) lu = pu.href.slice(0, 300); } catch (e) { lu = ""; }
      if (gp === lead.i.length) lead.ev = { seg: gs, fact: cl(lead.f, 60), line: cl(lead.y, 120), url: lu, from: cl(lead.m, 60) || "相手のサイト", checked: String(lead.x) === "1" };
    }
    if (lead.s) lead.s = String(lead.s).replace(/[<>{}]|https?:/g, "").slice(0, 100);
    if (lead.f) lead.f = String(lead.f).slice(0, 40);
    if (lead.w) lead.w = String(lead.w).replace(/[<>{}]|https?:/g, "").slice(0, 40);
    window.__ffLead = lead;
    if (fromHash) try { var rest = location.hash.replace(/([#&])ff=[^&]*&?/, "$1").replace(/[#&]$/, ""); history.replaceState(null, "", location.pathname + location.search + (rest && rest !== "#" ? rest : "")); } catch (e) { /* noop */ }
    return lead;
  } catch (e) { return null; }
}

// 一文の根拠(どこが事実で、どこがAIの提案か・出典)。入れた一文があるときだけ、通知とサイドパネルに出す
var evid = null;
var SEG = { f: ["#dcfce7", "事実(出典あり)"], g: ["#fef3c7", "AIが考えた提案"], c: ["#dbeafe", "登録した事例"], t: ["#e5e7eb", "例文の決まった文"] };
function evBlock() {
  var b = D.createElement("div"); b.style.cssText = "margin:8px 0 2px;padding:8px 10px;background:#fff;border:1px solid #d0d5dd;border-radius:8px;font-size:12.5px;line-height:1.75";
  function row(t, css) { var e = D.createElement("div"); e.textContent = t; if (css) e.style.cssText = css; b.appendChild(e); return e; }
  row(evid.out ? "この一文の根拠(まだ本文に入っていません)" : "入れた一文の根拠", "font-weight:600");
  var p = row(""); evid.seg.forEach(function (x) { var s = D.createElement("span"); s.textContent = x[1]; s.style.cssText = "background:" + (SEG[x[0]] || SEG.g)[0] + ";border-radius:3px;padding:1px 2px"; p.appendChild(s); });
  var lg = row("", "margin-top:4px;font-size:11.5px"); ["f", "g", "c", "t"].forEach(function (k) { if (!evid.seg.some(function (x) { return x[0] === k; })) return; var s = D.createElement("span"); s.textContent = SEG[k][1]; s.style.cssText = "background:" + SEG[k][0] + ";border-radius:3px;padding:1px 5px;margin-right:5px"; lg.appendChild(s); });
  if (evid.line || evid.fact) row("元の文章: 「" + (evid.line || evid.fact) + "」", "margin-top:4px");
  var src = row("出典: "); if (/^https?:\/\//i.test(evid.url || "")) { var a = D.createElement("a"); a.href = evid.url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = evid.from + "を開く"; a.style.cssText = "color:#2f5bea;text-decoration:underline"; src.appendChild(a); } else src.appendChild(D.createTextNode(evid.from));
  if (!evid.checked) row("⚠ AIの見直しができていません。事実の部分を必ず確認してください", "color:#b45309");
  return b;
}
function toast(lines, kind, relayed) {
  dropCleanFrame();
  var old = D.getElementById(TOAST_ID); if (old) old.remove();
  var box = D.createElement("div"); box.id = TOAST_ID;
  box.style.cssText = "position:fixed;top:12px;right:12px;z-index:2147483647;max-width:360px;padding:12px 14px;border-radius:10px;" +
    "font:13px/1.6 -apple-system,'Hiragino Sans','Yu Gothic',sans-serif;color:#1d2330;box-shadow:0 6px 24px rgba(0,0,0,.25);" +
    "background:" + (kind === "err" ? "#fff1f0" : kind === "warn" ? "#fff7ed" : "#ecfdf3") + ";border:1px solid " + (kind === "err" ? "#f5b5ad" : kind === "warn" ? "#fed7aa" : "#b7e4c7");
  if (EXT && !relayed) extSend({ t: "toast", kind: kind || "ok", lines: lines.map(function (l) { return typeof l === "string" ? l : (l && l.text) || ""; }).filter(Boolean).slice(0, 12), ev: evid });
  if (IN) return;
  if (CFG.v) lines = lines.concat([(EXT ? "(拡張 版 " : "(ブックマーク版 ") + CFG.v + ")"]);
  lines.forEach(function (l, i) {
    var p = D.createElement("div");
    if (typeof l === "object") { var a = D.createElement("a"); if (!/^https?:\/\//i.test(String(l.href))) return; a.href = l.href; a.rel = "noopener noreferrer"; a.target = "_blank"; a.textContent = l.text; a.style.cssText = "color:#2f5bea;text-decoration:underline"; p.appendChild(a); }
    else { p.textContent = l; if (i === 0) p.style.fontWeight = "600"; }
    box.appendChild(p);
  });
  if (evid) { box.appendChild(evBlock()); box.style.maxWidth = "400px"; box.style.maxHeight = "92vh"; box.style.overflow = "auto"; }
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
  BUSY = true;
  actions.forEach(function (a) {
    var el = doc.querySelector('[data-aff="' + a.idx + '"]'); if (!el) return;
    try {
      if (a.op === "fill") setNative(el, a.value);
      else if (a.op === "select") { el.value = a.value; el.dispatchEvent(new win.Event("input", { bubbles: true })); el.dispatchEvent(new win.Event("change", { bubbles: true })); }
      else if (a.op === "check" && !el.checked) { el.click(); if (!el.checked && el.labels && el.labels[0]) el.labels[0].click(); }
    } catch (e) { /* 1欄の失敗で止めない */ }
  });
  BUSY = false;
  doc.querySelectorAll("[data-aff]").forEach(function (el) {
    var req = el.required || el.getAttribute("aria-required") === "true";
    var empty = el.type === "checkbox" || el.type === "radio" ? !el.checked : !el.value;
    if (req && empty) el.style.outline = "3px solid red";
  });
}

function contactLink() {
  // 「お問い合わせ」らしいリンクに点数を付けて一番よいものを選ぶ(法人・取引向けを優先し、採用・個人情報・FAQ などは避ける)
  var re = /お問い?合わ?せ|問合せ|contact|inquiry|資料請求|ご相談/i, as = D.querySelectorAll("a[href]"), best = null, bs = 0;
  var here = location.href.split("#")[0].replace(/\/$/, "");
  for (var i = 0; i < as.length; i++) {
    var href = as[i].getAttribute("href") || "";
    if (/^(mailto:|tel:|javascript:|#)/.test(href)) continue;
    if (!/^https?:\/\//i.test(as[i].href)) continue;   // 解決後のURLが http(s) 以外(javascript: の変則表記など)は使わない
    var url = as[i].href, txt = (as[i].innerText || as[i].textContent || "").replace(/\s+/g, " ").trim(), t = txt + " " + url;
    if (url.split("#")[0].replace(/\/$/, "") === here) continue;
    if (!re.test(txt) && !/contact|inquiry|toiawase|otoiawase/i.test(url)) continue;
    var sc = (re.test(txt) ? 3 : 1);
    if (/法人|企業|ビジネス|取引|営業|提案|協業|パートナー|代理店|business|corporate|partner/i.test(t)) sc += 3;
    if (/採用|求人|リクルート|recruit|career|個人情報|プライバシー|privacy|よくある|faq|サポート|support|カスタマー|ご購入|注文|返品|会員|ログイン|login/i.test(t)) sc -= 4;
    try { if (new URL(url).hostname.replace(/^www\./, "") !== location.hostname.replace(/^www\./, "")) sc -= 1; } catch (err) { continue; }
    if (sc > bs) { bs = sc; best = url; }
  }
  return bs > 0 ? best : null;
}


// ---- 「このリンクは違うかも」の判定(ページの様子から簡易に推測。確実ではないので参考表示)
function norm(t) { return String(t || "").toLowerCase().replace(/[\s　]/g, "").replace(/株式会社|有限会社|合同会社|\(株\)|（株）|㈱|inc\.?|co\.?,?ltd\.?|corporation|corp\.?/g, ""); }
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
function pageText() { return ((D.title || "") + " " + (D.body ? D.body.innerText || "" : "")); }
// 埋め込み(別サイトの枠)のうち、問い合わせフォームらしいものを1つ選ぶ(チャット・広告・地図などは選ばない)
var badFrames = [];   // 拡張が中を見て、ログイン・決済・チャットなどと分かった枠
function formFrame() {
  var form = /pardot|\/l\/\d+\/|hsforms|hubspot\.com\/(forms|share)|docs\.google\.com\/forms|forms\.gle|form\.run|formrun|formmailer|tayori|typeform|jotform|formstack|mktoweb|marketo|kintoneapp|form\.kintone|cognitoforms|zohopublic|forms\.zoho|wufoo|forms\.office|forms\.microsoft|questant|formzu|ssl\.form-mailer|f\.msgs|bownow|satori|b2bpage|form|contact|inquiry|toiawase|otoiawase|enquiry|entry/i;
  var widget = /intercom|zendesk|zopim|livechat|tawk|crisp|drift|chatwork|chatplus|channel\.io|karte|userlocal|app\.hubspot|js\.hs-|recaptcha|hcaptcha|turnstile|youtube|vimeo|maps|facebook|twitter|instagram|line\.me|doubleclick|googletagmanager|analytics|chat|login|signin/i;
  var best = null, bs = 0, big = [];
  [].forEach.call(D.querySelectorAll("iframe"), function (f) {
    var src = f.src || ""; if (!/^https?:\/\//i.test(src) || widget.test(src) || badFrames.indexOf(src.split("#")[0]) >= 0) return;
    var same = false; try { same = !!(f.contentDocument && f.contentDocument.body); } catch (err) { same = false; } if (same) return;
    var r = f.getBoundingClientRect(), s = (form.test(src) ? 2 : 0) + (r.height >= 250 ? 1 : 0) + (r.width >= 250 ? 1 : 0);
    if (s >= 2) big.push(src);
    if (s >= 3 && s > bs) { bs = s; best = src; }
  });
  return best || (big.length === 1 ? big[0] : null);   // 名前で分からなくても、大きな埋め込みが1つだけならそれを開く
}
function hopHash(extra) {   // 今の行き先情報(相手の会社名など)に印を足して、次のページへ引き継ぐ
  var o = {}; if (lead) Object.keys(lead).forEach(function (k) { if (k !== "__raw") o[k] = lead[k]; });
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function leadHash(c, hi) {   // 埋め込みフォームのページへ、相手の会社名・調べた書き出し文などを引き継ぐ(e=1: 埋め込みから移ってきた印)
  var o = { c: c || "", u: location.href, e: 1, r: (lead && lead.r) || {} };
  if (hi && hi.intro) { o.i = hi.intro; o.k = hi.kind; o.f = hi.fact; o.p = hi.pages; if (hi.cs) o.s = hi.cs; if (hi.tn) o.t = typeKey(hi.tn); if (hi.web) o.w = String(hi.web).slice(0, 40); if (hi.ev) { o.g = hi.ev.seg.map(function (x) { return x[0] + x[1].length; }).join(""); o.l = hi.ev.url.slice(0, 300); o.m = hi.ev.from.slice(0, 60); o.x = hi.ev.checked ? 1 : 0; o.y = hi.ev.line.slice(0, 120); } } else if (lead && lead.i) { o.i = lead.i; o.k = lead.k; o.f = lead.f; o.p = lead.p; o.w = lead.w; o.s = lead.s; ["g", "l", "m", "x", "y"].forEach(function (k) { if (lead[k] != null) o[k] = lead[k]; }); }
  if (lead && lead.n) { o.n = lead.n; if (lead.v) o.v = lead.v; } if (lead && lead.t && !o.t) o.t = lead.t;
  var b64 = btoa(unescape(encodeURIComponent(JSON.stringify(o))));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function otherOriginFrames() {
  var skip = /recaptcha|hcaptcha|turnstile|google\.com\/maps|youtube|youtu\.be|vimeo|facebook|twitter|instagram|doubleclick|googletagmanager|analytics|line\.me|addthis/i, out = [];
  [].forEach.call(D.querySelectorAll("iframe"), function (f) {
    var src = f.src || ""; if (!/^https?:/.test(src) || skip.test(src) || badFrames.indexOf(src.split("#")[0]) >= 0) return;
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


// ---- AI(Gemini)連携: キーは持たない。自分たちの中継サーバーに、必要最小限(欄の見出し・公開ページの文章)だけ送る
var AI = CFG.ai && ((CFG.ai.url && CFG.ai.token) || CFG.ai.key) ? CFG.ai : null, aiFail = "", aiOk = false;
// 「自分のキー」方式: このブラウザから直接 Gemini に問い合わせる(キーは Google 以外には送らない)
// 相手サイトのスクリプトが window.fetch を差し替えて(解析ツール等)、キーや合言葉を含む通信を覗くのを避けるため、
// 空の枠(iframe)の中の、差し替えられていない fetch を使う。使えないときだけ通常の fetch にする。
var cleanFrame = null;
function extFetch(url, init) {
  return new Promise(function (resolve, reject) {
    var sig = init && init.signal, done = false;
    function abort() { if (done) return; done = true; var e = new Error("aborted"); e.name = "AbortError"; reject(e); }
    if (sig) { if (sig.aborted) return abort(); sig.addEventListener("abort", abort); }
    var h = {}; Object.keys((init && init.headers) || {}).forEach(function (k) { if (!/^(x-goog-api-key|x-token)$/i.test(k)) h[k] = init.headers[k]; });
    chrome.runtime.sendMessage({ t: "fetch", url: String(url), body: init && init.body || "", headers: h }).then(function (r) {
      if (done) return; done = true;
      if (!r || r.blocked) return reject(new Error(r && r.blocked || "blocked"));
      resolve({ ok: r.ok, status: r.status, text: function () { return Promise.resolve(r.text); }, json: function () { return Promise.resolve().then(function () { return JSON.parse(r.text); }); } });
    }, function (e) { if (!done) { done = true; reject(e); } });
  });
}
function safeFetch(url, init) {
  if (EXT) return extFetch(url, init);
  var f = fetch;
  try {
    if (!cleanFrame) { cleanFrame = D.createElement("iframe"); cleanFrame.style.cssText = "display:none;width:0;height:0;border:0;position:absolute"; cleanFrame.setAttribute("aria-hidden", "true"); D.documentElement.appendChild(cleanFrame); }
    if (cleanFrame.contentWindow && cleanFrame.contentWindow.fetch) f = cleanFrame.contentWindow.fetch.bind(cleanFrame.contentWindow);
  } catch (err) { f = fetch; }
  return f(url, init);
}
function dropCleanFrame() { try { if (cleanFrame) { cleanFrame.remove(); cleanFrame = null; } } catch (err) {} }
var MODELS = null;
// Geminiのエラー内容から、利用者に分かる理由を作る(キーの問題か、モデルの問題か、上限か)
function geminiReason(status, msg) {
  msg = String(msg || "");
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) return "Geminiの無料枠の上限に達しました(しばらく待つか、翌日に再度お試しください)";
  if (/API[ _]?key|API_KEY|credential|UNAUTHENTICATED|unregistered callers/i.test(msg) || status === 401) return "Geminiのキーが正しくないか、使えない状態です";
  if (status === 404 || /models\/\S+ is not|model\S* (is )?not (found|supported|available)|not found for API version|no access to model/i.test(msg)) return "Geminiのモデル名が使えません";
  if (status === 403) return "このキーではGeminiを使う権限がありません(Google AI Studio でキーを作り直してください)";
  if (status >= 500) return "Geminiが混み合っています(少し待って再度お試しください)";
  return "Geminiがエラーを返しました(" + status + (msg ? ": " + msg.slice(0, 60) : "") + ")";
}
// 応答の文章からJSONを取り出す(考えた過程の部分は使わない・```json の囲みにも対応)
function geminiJSON(d) {
  var c = d && d.candidates && d.candidates[0], parts = (c && c.content && c.content.parts) || [];
  var t = parts.filter(function (p) { return p && typeof p.text === "string" && !p.thought; }).map(function (p) { return p.text; }).join("");
  t = t.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "");
  var a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error(c && c.finishReason ? "empty:" + c.finishReason : "empty");
  return JSON.parse(t.slice(a, b + 1));
}
function geminiDirect(prompt, schema) {
  if (!MODELS) MODELS = [AI.model || "gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"].filter(function (m, i, a) { return m && a.indexOf(m) === i; });
  return geminiOne(prompt, schema, MODELS[0]).catch(function (e) {
    if (aiFail && /モデル名/.test(aiFail) && MODELS.length > 1) { MODELS.shift(); aiFail = ""; return geminiDirect(prompt, schema); }
    throw e;
  });
}
// 提案の文章づくりは、文章のうまいモデルを先に使う。混雑・無料枠の上限などで使えなければ、いつものモデルに切り替える
var WRITE_NG = false;
// 営業対象の種類(ツールで選んだもの、またはリストの「種類」列)。指定がなければ -1 で、AIが相手に合わせて選ぶ。
// リンクには種類の名前を入れず、短い符号だけを渡す(相手のページから見えても意味が分からないように)
function typeKey(n) { var h = 5381, i; n = String(n || ""); for (i = 0; i < n.length; i++) h = ((h << 5) + h + n.charCodeAt(i)) >>> 0; return h.toString(36); }
var TYPE_IX = -1, SPONSOR_TYPE = false;   // リンクの情報を読んだあとで決める
function geminiWrite(prompt, schema) {
  if (AI.model || WRITE_NG) return geminiDirect(prompt, schema);
  return geminiOne(prompt, schema, "gemini-3.8-flash").catch(function () { WRITE_NG = true; aiFail = ""; return geminiDirect(prompt, schema); });
}
function geminiOne(prompt, schema, model) {
  // 新しいモデルは答える前に「考える」ため、その分も出力の上限に数えられる。上限を小さくすると答えが空になるので余裕を持たせる
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 30000);
  return safeFetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
    method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-goog-api-key": AI.key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema, maxOutputTokens: 8192 } })
  }).then(function (r) {
    clearTimeout(tm);
    if (!r.ok) return r.text().then(function (tx) { var m = ""; try { var j = JSON.parse(tx); m = (j.error && (j.error.message + " " + (j.error.status || ""))) || ""; } catch (err) { m = ""; } aiFail = geminiReason(r.status, m); throw new Error("g"); });
    return r.json();
  }).then(function (d) {
    var out; try { out = geminiJSON(d); } catch (err) { aiFail = "Geminiの返事を読み取れませんでした(" + String(err.message || "").slice(0, 30) + ")"; throw err; }
    aiOk = true; return out;
  }).catch(function (e) { clearTimeout(tm); if (!aiFail) aiFail = e && e.name === "AbortError" ? "Geminiの返事が遅すぎました" : "Geminiに接続できませんでした(このサイトの設定で通信が止められている可能性があります)"; throw e; });
}
// AIが使えるかだけを確かめる(ページの内容は何も送らない。新形式のキーは一覧の取得を許されないことがあるため、短い質問で確かめる)
function aiPing() {
  if (!AI) return Promise.resolve("");
  if (AI.key) return geminiDirect("「ok」とだけ答えてください。", { type: "OBJECT", properties: { ok: { type: "STRING" } }, required: ["ok"] })
    .then(function () { return ""; }, function () { return aiFail || "Geminiに接続できませんでした"; });
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 8000);
  return safeFetch(String(AI.url).replace(/\/+$/, "") + "/ping", { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-token": AI.token }, body: "{}" })
    .then(function (r) { clearTimeout(tm); if (r.ok) { aiOk = true; return ""; } return r.status === 401 ? "合言葉(トークン)が違います" : r.status === 429 ? "1日の上限に達しました" : "AIがエラーを返しました(" + r.status + ")"; })
    .catch(function () { clearTimeout(tm); return "このサイトは外部への通信を止めているため、ここではAIを使えません(ほかのサイトでは使えます)"; });
}
async function aiStatusLine() {
  if (!AI) return EXT ? "AI: 使っていません(ツールの設定でGeminiのキーを保存すると、次に開くときから使えます)" : "AI: 使っていません(設定画面でGeminiのキーを入れ、保存してからブックマークを作り直すと使えます)";
  if (aiOk) return "AI: ✓ 動いています(" + (AI.key ? "Gemini" : "中継サーバー") + ")";
  var why = aiFail || await aiPing();
  return aiOk ? "AI: ✓ 接続できています(今回はAIの出番がありませんでした)" : "AI: ✗ " + why;
}
// ---- 社内で共有する学習(会社のサーバー)。送るのは入力欄の見出しと種類だけ
var MEM = CFG.mem && CFG.mem.url && CFG.mem.token ? CFG.mem : null;
function memSig(f) {
  var t = f.type === "select" ? "s" : f.type === "textarea" ? "m" : "t";
  var raw = String(f.label || "");
  if (f.type === "select") f.options.map(function (o) { return o.t; }).filter(Boolean).sort(function (x, y) { return y.length - x.length; }).forEach(function (x) { if (raw !== x) raw = raw.split(x).join(" "); });   // <label>の中に選択欄があると、選択肢の文字まで見出しに混ざるため
  var lb = raw.replace(/必須|任意|[※＊*◆■●・:：()（）\[\]「」\s]/g, "").toLowerCase().slice(0, 50);
  if (lb.length >= 2) return t + "|" + lb;
  var nm = String(f.name || f.id || "").toLowerCase().replace(/\[\]$|[0-9]+/g, "").slice(0, 40), ph = String(f.placeholder || "").replace(/\s/g, "").slice(0, 30);
  return nm.length >= 2 || ph.length >= 2 ? t + "|n:" + nm + "|p:" + ph : "";
}
function memPost(path, body) {
  if (!MEM) return Promise.resolve(null);
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 5000);
  return safeFetch(String(MEM.url).replace(/\/+$/, "") + path, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-token": MEM.token }, body: JSON.stringify(body) })
    .then(function (r) { clearTimeout(tm); if (!r.ok) { memFail = r.status === 401 ? "学習サーバーの合言葉が違います" : r.status === 501 ? "学習サーバーに保存場所(KV)がつながっていません" : "学習サーバーがエラーを返しました(" + r.status + ")"; return null; } return r.json(); })
    .catch(function () { clearTimeout(tm); memFail = "学習サーバーに接続できませんでした"; return null; });
}
var memFail = "";
// ---- 手直しから覚える(Chrome拡張だけ)。人が直した欄を、送信・確認ボタンを押したときに見比べる。
// 覚えるのは「欄の見出し→種類」「選んだ選択肢の文字」「直した一文(名前は伏せる)」だけ。入力した値は覚えない
var LRN = EXT && CFG.lrn && typeof CFG.lrn === "object" ? { kinds: CFG.lrn.kinds || {}, picks: CFG.lrn.picks || {}, intros: CFG.lrn.intros || [] } : null;
var BUSY = false, TOUCH = (EXT && window.__ffTouched) || new WeakSet(), autoV = {}, aiSet = {}, aiPicked = {}, introFact = "", introType = "", learnSent = {};
if (EXT) window.__ffTouched = TOUCH;
var PCFG = Object.assign({}, CFG, { pick: LRN ? pickLearned : null });
var INQ = /問い?合わ?せ|種別|用件|ご用|inquiry|category|topic|ご?相談/i;
function nz(s) { return String(s || "").normalize("NFKC").toLowerCase().replace(/[\s・、。,.\/／()\[\]「」:：\-ー]/g, ""); }
function groupOf(f) { return f.type === "select" || !f.name ? [f] : best.fields.filter(function (g) { return g.type === f.type && g.name === f.name; }); }
function pickSig(f) {
  if (f.type === "select") return uniqSig(f);
  var g = String(f.group || "").replace(/必須|任意|複数(選択)?可?|[※＊*◆■●・:：()（）\[\]「」\s]/g, "").toLowerCase().slice(0, 50);
  return g.length >= 2 ? "g|" + g : "";
}
function isInq(f) { return INQ.test(f.type === "select" ? [f.label, f.name].join(" ") : f.group || ""); }
function pickLearned(f, texts) {
  var s = pickSig(f), lists = [s && LRN.picks[s], isInq(f) && LRN.picks.inq], tx = texts.map(nz);
  var sales = texts.some(function (t) { return /営業|提案|協業|提携|パートナー|協賛/.test(t); });
  function find(t) {
    var n = nz(t), i = n ? tx.indexOf(n) : -1; if (i >= 0) return i;
    if (n.length < 3) return -1;
    for (i = 0; i < tx.length; i++) if (tx[i].length >= 3 && (tx[i].indexOf(n) >= 0 || n.indexOf(tx[i]) >= 0)) return i;
    return -1;
  }
  for (var a = 0; a < lists.length; a++) {
    var list = Array.isArray(lists[a]) ? lists[a] : [];
    for (var b = 0; b < list.length; b++) {
      var v = list[b]; if (!Array.isArray(v) || !v.length) continue;
      if (sales && v.every(function (t) { return /^(その他|other|お問い?合わせ)/i.test(String(t).trim()); })) continue;   // 営業向けの選択肢があるサイトでは、前に選んだ「その他」を使わない
      var ix = v.map(find).filter(function (i, k, arr) { return i >= 0 && arr.indexOf(i) === k; });
      if (ix.length) return f.type === "checkbox" ? ix : [ix[0]];
    }
  }
  return null;
}
function isTouched(el) {
  if (!el) return false; if (TOUCH.has(el)) return true;
  if ((el.type !== "radio" && el.type !== "checkbox") || !el.name) return false;
  return [].some.call(el.ownerDocument.querySelectorAll('input[name="' + CSS.escape(el.name) + '"]'), function (x) { return TOUCH.has(x); });
}
function affEl(idx) { return best.doc.querySelector('[data-aff="' + idx + '"]'); }
function snapAuto() { plan.actions.forEach(function (a) { var el = a.op === "fill" && affEl(a.idx); if (el && !TOUCH.has(el)) autoV[a.idx] = el.value; }); }
function watchEdits() {
  if (EXT && window.__ffUnwatch) window.__ffUnwatch();
  var d = best.doc, acted = false;
  function onEdit(e) { if (e.isTrusted && !BUSY && e.target && e.target.hasAttribute && e.target.hasAttribute("data-aff")) TOUCH.add(e.target); }
  function onClick(e) {
    if (!e.isTrusted || BUSY) return; acted = true;
    var b = e.target && e.target.closest && e.target.closest("button,input[type=submit],input[type=button],input[type=image],a,[role=button]"); if (!b) return;
    var t = (b.value || b.innerText || b.getAttribute("aria-label") || b.alt || "").trim();
    if (/戻る|リセット|クリア|閉じ|キャンセル|検索|住所/.test(t)) return;
    if (/送信|確認|次へ|進む|申し?込|submit|send|confirm|next/i.test(t) || (b.form && /^(submit|image)$/.test(b.type))) learnNow();
  }
  function onSubmit(e) { if (e.isTrusted && acted) learnNow(); }
  function onKey(e) { if (e.isTrusted) acted = true; }
  d.addEventListener("input", onEdit, true); d.addEventListener("change", onEdit, true);
  if (LRN) { d.addEventListener("click", onClick, true); d.addEventListener("submit", onSubmit, true); d.addEventListener("keydown", onKey, true); }
  if (EXT) window.__ffUnwatch = function () {
    d.removeEventListener("input", onEdit, true); d.removeEventListener("change", onEdit, true);
    d.removeEventListener("click", onClick, true); d.removeEventListener("submit", onSubmit, true); d.removeEventListener("keydown", onKey, true);
  };
}
var LEARN_KINDS = ["company", "department", "position", "fullname", "sei", "mei", "kana", "kana_sei", "kana_mei", "email", "email_confirm", "phone", "zip", "prefecture", "city", "address", "building", "website", "subject"];
function kindsOfValue(v) {
  function nv(s) { return nz(s).replace(/[ぁ-ゖ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) + 0x60); }); }
  var n = nv(v); if (!n) return [];
  return LEARN_KINDS.filter(function (k) { return (values[k] && nv(values[k]) === n) || (k === "address" && values.address_nobld && nv(values.address_nobld) === n); });
}
function learnNow() {
  try {
    var out = { kinds: [], picks: [], intro: "" }, doneG = {};
    best.fields.forEach(function (f) {
      var el = affEl(f.idx); if (!el) return;
      if (f.type === "select" || f.type === "radio" || f.type === "checkbox") {
        var gk = f.type === "select" ? "s" + f.idx : f.type + f.name; if (doneG[gk]) return; doneG[gk] = 1;
        var cls = FC.classify(f), sg = pickSig(f), grp = groupOf(f);
        if (!sg || cls === "prefecture" || cls === "agree") return;
        if (f.type === "checkbox" && (grp.length < 2 || grp.some(function (g) { return /メルマガ|メールマガジン|ニュースレター|newsletter|配信/i.test(g.label); }))) return;
        var by = isTouched(el), ai = grp.some(function (g) { return aiPicked[g.idx]; }); if (!by && !ai) return;
        var v = [];
        if (f.type === "select") {
          var o = el.options[el.selectedIndex]; if (!el.value || !o) return;
          if (f.options.length > 60 || f.options.filter(function (x) { return /^\s*\d+\s*[年月日時分歳]?\s*$/.test(x.t); }).length > f.options.length / 2) return;   // 生年月日・時刻など
          v = [o.textContent];
        } else grp.forEach(function (g) { var x = affEl(g.idx); if (x && x.checked) v.push(g.label); });
        v = v.map(function (t) { return String(t).replace(/\s+/g, " ").trim().slice(0, 40); }).filter(Boolean).slice(0, 5);
        if (v.length) out.picks.push({ s: sg, v: v, q: isInq(f) ? 1 : 0, u: by ? 1 : 0 });
        return;
      }
      var s = uniqSig(f); if (!s || f.type === "password") return;
      var cur = Object.prototype.hasOwnProperty.call(aiKinds, f.idx) ? aiKinds[f.idx] : FC.classify(f) || "none", val = String(el.value || "");
      if (TOUCH.has(el)) {
        if (!val.trim()) { if (autoV[f.idx] && cur !== "message") out.kinds.push({ s: s, k: "none", u: 1 }); return; }
        var ms = kindsOfValue(val); if (!ms.length || ms.indexOf(cur) >= 0) return;
        if (ms.length > 1 && ms[0] !== "email") return;   // どの項目か1つに決まらない
        out.kinds.push({ s: s, k: ms[0], u: 1 });
      } else if (aiSet[f.idx] && val && val === autoV[f.idx] && cur !== "none") out.kinds.push({ s: s, k: cur, u: 0 });   // AIの判断がそのまま送られた
    });
    out.intro = editedIntro();
    ["kinds", "picks"].forEach(function (g) { out[g] = out[g].filter(function (x) { var j = JSON.stringify(x), key = g + x.s; if (learnSent[key] === j) return false; learnSent[key] = j; return true; }); });
    if (out.intro && learnSent.intro === out.intro) out.intro = ""; else if (out.intro) learnSent.intro = out.intro;
    if (out.kinds.length || out.picks.length || out.intro) { out.introType = introType; extSend({ t: "learn", items: out }); }
  } catch (e) { /* 学習の失敗で送信を邪魔しない */ }
}
// 人が書き直した書き出し文を取り出し、相手の会社名・大会名などを伏せ字にする。自社情報が入っている文は覚えない
function editedIntro() {
  if (!usesIntro) return "";
  var MK = "\u0001", pm = FC.planFill(best.fields, makeValues(MK), PCFG, aiKinds).actions.filter(function (a) { return a.op === "fill" && String(a.value).indexOf(MK) >= 0; })[0];
  var el = pm && affEl(pm.idx); if (!el || el.tagName !== "TEXTAREA" || !TOUCH.has(el)) return "";
  var p = String(pm.value).split(MK), cur = String(el.value).replace(/\r\n/g, "\n");
  var pre = (p[0].trim().split("\n").pop() || "").slice(-30), post = (p[1].trim().split("\n")[0] || "").slice(0, 30);
  var a = pre ? cur.indexOf(pre) : 0; if (a < 0) return ""; a += pre.length;
  var z = post ? cur.indexOf(post, a) : cur.length; if (z < 0) return "";
  var t = cur.slice(a, z).replace(/\s+/g, " ").trim();
  if (t.length < 15 || t.length > 420 || t === String(introText || "").replace(/\s+/g, " ").trim() || /https?:|www\.|@|[<>{}]|\d{5,}/.test(t)) return "";
  var core = function (s) { return String(s || "").replace(/株式会社|有限会社|合同会社|\(株\)|（株）|\s/g, ""); };
  if ([core(values.company), values.sei, values.mei, values.fullname, values.phone].some(function (x) { return x && x.length >= 2 && t.indexOf(x) >= 0; })) return "";
  var hide = [company, core(company)];
  String(introFact).replace(/[一-龥々ァ-ヶーA-Za-z0-9０-９]{2,}/g, function (w) {
    var r = w.replace(/オフィシャル|公式|特別|ゴールド|メイン|スポンサー|パートナー|サポーター|サプライヤー|協賛|後援|支援|イベント|活動|開催|事業|地域|社会|貢献|キャンペーン/g, " ").trim().split(/\s+/);
    r.forEach(function (x) { if (x.length >= 2) hide.push(x); }); return w;
  });
  hide.filter(function (x) { return x && x.length >= 2; }).sort(function (x, y) { return y.length - x.length; }).forEach(function (x) { t = t.split(x).join("〇〇"); });
  t = t.replace(/([「『"])[^」』"]{1,40}([」』"])/g, "$1〇〇$2").replace(/[A-Za-z0-9０-９]{2,}/g, "〇〇").replace(/(〇〇)+/g, "〇〇");
  return t.length >= 15 ? t : "";
}
function memLoad() { return memPost("/memory", {}).then(function (j) { return (j && j.mem && typeof j.mem === "object") ? j.mem : {}; }); }
// 入力のやり直し: 前の計画で入れた値と新しい計画の値が違う欄だけを直す。人が書き換えた欄(今の値が前に入れた値と違う)は触らない
function reconcile(oldPlan, newPlan) {
  var oldV = {}, newIdx = {}, changed = [], edited = false;
  oldPlan.actions.forEach(function (a) { if (a.op === "fill") oldV[a.idx] = a.value; });
  newPlan.actions.forEach(function (a) {
    newIdx[a.idx] = 1;
    var el = best.doc.querySelector('[data-aff="' + a.idx + '"]'); if (!el) return;
    if (isTouched(el)) { if (a.op === "fill" && oldV[a.idx] !== a.value) edited = true; return; }   // 人が触った欄・選択肢はそのまま
    if (a.op !== "fill") { if (oldV[a.idx] == null) changed.push(a); return; }
    if (oldV[a.idx] == null) { if (!el.value) changed.push(a); return; }   // 新しく分かった欄(空のときだけ入れる)
    if (oldV[a.idx] === a.value) return;
    // 値が変わっていても、人が触っていない本文なら、サイト側の整形とみなして入れ直す(「書き換えられた」と誤解しない)
    if (String(el.value) !== String(oldV[a.idx]) && String(el.value) !== String(autoV[a.idx]) && el.tagName !== "TEXTAREA") { edited = true; return; }
    changed.push(a);
  });
  // 前は入れたが、新しい計画では入れない欄(例: 別の欄が本文だと分かった)は、人が触っていなければ空に戻す
  Object.keys(oldV).forEach(function (k) {
    if (newIdx[k]) return; var el = best.doc.querySelector('[data-aff="' + k + '"]');
    if (el && !isTouched(el) && String(el.value) === String(oldV[k])) changed.push({ idx: +k, op: "fill", value: "" });
  });
  applyActions(best.doc, changed);
  return { changed: changed.filter(function (a) { return a.value !== ""; }), edited: edited };
}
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
// Google検索つきでGeminiに聞く(無料枠で検索が使えるのは Gemini 2.5 系だけ。1日500回まで)
var webFail = "";
function geminiSearch(prompt) {
  var models = ["gemini-2.5-flash-lite", "gemini-2.5-flash"], i = 0;
  function go() {
    var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 40000);
    return safeFetch("https://generativelanguage.googleapis.com/v1beta/models/" + models[i] + ":generateContent", {
      method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-goog-api-key": AI.key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0, maxOutputTokens: 4096 } })
    }).then(function (r) {
      clearTimeout(tm);
      if (r.status === 404 && i + 1 < models.length) { i++; return go(); }
      if (!r.ok) return r.text().then(function (tx) { webFail = r.status === 429 ? "Web検索の無料枠(1日500回)に達しました" : r.status === 404 || r.status === 403 ? "このキーではWeb検索が使えませんでした" : "Web検索でエラーが出ました(" + r.status + ")"; return null; });
      return r.json().then(function (d) {
        var c = d && d.candidates && d.candidates[0], gm = (c && c.groundingMetadata) || {};
        var text = ((c && c.content && c.content.parts) || []).filter(function (p) { return p && typeof p.text === "string" && !p.thought; }).map(function (p) { return p.text; }).join("");
        return { text: text, chunks: (gm.groundingChunks || []).map(function (x) { return (x && x.web) || {}; }),
          supports: (gm.groundingSupports || []).map(function (x) { return { text: (x && x.segment && x.segment.text) || "", n: (x && x.groundingChunkIndices || []).length }; }) };
      });
    }, function () { clearTimeout(tm); webFail = "Web検索に接続できませんでした"; return null; });
  }
  return go();
}
function aiWebSearch(company) {
  if (!AI) return Promise.resolve(null);
  if (AI.key) return AICORE.websearch(geminiSearch, { company: company, host: location.hostname, mode: SPONSOR_TYPE ? "" : "proposal" }).catch(function () { return null; });
  return aiCall("/websearch", { company: company, host: location.hostname, mode: SPONSOR_TYPE ? "" : "proposal" });   // 会社のサーバー経由
}
function aiCall(path, body) {
  if (!AI) return Promise.resolve(null);
  if (AI.key) { var f = AICORE[path.replace("/", "")]; return f ? f(path === "/intro" ? geminiWrite : geminiDirect, body).catch(function () { return null; }) : Promise.resolve(null); }
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, path === "/intro" ? 75000 : 8000);
  return safeFetch(String(AI.url).replace(/\/+$/, "") + path, { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-token": AI.token }, body: JSON.stringify(body) })
    .then(function (r) { clearTimeout(tm); if (r.status === 401) { aiFail = "AIの合言葉(トークン)が違います"; return null; } if (r.status === 429) { aiFail = "AIの1日の上限に達しました"; return null; } if (!r.ok) { aiFail = "AIが応答しませんでした"; return null; } aiOk = true; return r.json(); })
    .catch(function () { clearTimeout(tm); aiFail = "AIに接続できませんでした(このサイトの設定で通信が止められている可能性があります)"; return null; });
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
// 提案の文に使う: 展示会への出展・ポップアップ・新商品のPRなど
var EXPO_RE = /出展|展示会|見本市|ブース|ポップアップ|pop-?up|EXPO|体験(型|会|イベント)|発表会|新商品|新製品|新発売|期間限定|プロモーション|主催|自社イベント|感謝祭|内覧会|ファンミーティング|[」』].{0,12}開催|開催.{0,12}[「『]/i;
var EXPO_URL_RE = /exhibition|expo|event|popup|pop-up|tenji|campaign|new-?product/i;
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
      var t = ((a.textContent || "") + " " + u).replace(/\s+/g, " "), sc = (SPONSOR_RE.test(t) || (AI && AI.types && EXPO_RE.test(t)) ? 6 : 0) + (LINK_RE.test(t) ? 2 : 0);
      if (strongOnly ? sc >= 6 : sc) add(u, sc);
    });
  }
  docs.forEach(function (d) { linksOf(d, false); });
  // よくある場所も試す
  if (AI && AI.types) ["/products/", "/event/", "/exhibition/"].forEach(function (p) { add(location.origin + p, 2); });
  ["/news/", "/topics/", "/sustainability/", "/csr/", "/sponsor/", "/sponsorship/", "/activity/", "/company/"].forEach(function (p) { add(location.origin + p, 1); });
  // サイトマップ: 協賛らしいURLは高く、ニュースは新しい順に
  var sm = await sitemapUrls();
  sm.sort(function (x, y) { return (y.d || "").localeCompare(x.d || ""); });
  sm.forEach(function (x, n) { var u = sameSite(x.u); if (!u) return; var sc = (/sponsor|kyosan|partner|support|event|marathon|sports|tieup|collab/i.test(u) || (AI && AI.types && EXPO_URL_RE.test(u)) ? 5 : 0) + (LINK_RE.test(u) && n < 40 ? 1 : 0) + (x.d && n < 10 ? 1 : 0); if (sc) add(u, sc); });   // 更新日が新しいページ(最新のお知らせなど)も少しだけ見る
  async function round(n, strongOnly) {
    var list = Object.keys(cands).filter(function (u) { return !seen[u]; }).sort(function (a, b) { return cands[b] - cands[a]; }).slice(0, n);
    list.forEach(function (u) { seen[u] = 1; });
    if (onProgress) onProgress(pages + list.length);
    var got = (await Promise.all(list.map(fetchDoc))).filter(Boolean);
    pages += got.length; got.forEach(function (d) { linksOf(d, strongOnly); }); docs = docs.concat(got);
  }
  await round(7, true);    // 1回目: ニュース一覧・CSR・協賛ページなど(この中の「協賛」などの記事リンクも拾う)
  await round(6, true);    // 2回目: 協賛・スポンサーの記事そのもの
  var ex = [], sp = [], ac = [], dup = {}, urlOf = {};
  docs.forEach(function (d) {
    docText(d).split(/\n|。/).forEach(function (line) {
      var l = line.replace(/\s+/g, " ").trim(); if (l.length < 8 || l.length > 160 || dup[l]) return; dup[l] = 1; if (AI && AI.types && AICORE.isLabel(l)) return;   // 見出し・メニューだけの行は材料にしない
       urlOf[l] = d.__url || here;
      if (AI && AI.types && EXPO_RE.test(l)) ex.push(l); else if (SPONSOR_RE.test(l)) sp.push(l); else if (ACT_RE.test(l)) ac.push(l);
    });
  });
  var dg = pageDigest(home || D);
  if (ex.length || (AI && AI.types)) {   // 出展・イベント(18件まで)→ 協賛 → そのほか の順。商品の説明は text(トップページの見出し)から
    return { title: dg.title, text: dg.text, facts: (SPONSOR_TYPE ? sp.slice(0, 18).concat(ex.slice(0, 6), ac) : ex.slice(0, 16).concat(sp.slice(0, 8), ac)).slice(0, 30), urlOf: urlOf, home: (home || D).__url || (home && home !== D ? location.origin + "/" : here), pages: pages + 1, sponsorHits: sp.length };
  }
  return { title: dg.title, text: dg.text, facts: sp.slice(0, 20).concat(ac.slice(0, 30 - Math.min(sp.length, 20))), pages: pages + 1, sponsorHits: sp.length };
}
// 相手に合わせた書き出し文を作る(相手のサイトを調べる → AIが1文にする)
// AIが使った事実の出典(お知らせのページ・トップページ・リストの「きっかけ」・Web検索)
function evidence(r, facts, cf, web) {
  if (!r.seg) return null;
  var from = "相手のサイト", url = "", line = r.line || r.fact || "";
  if (r.at === "note") { from = "営業リストの「きっかけ」"; url = lead && lead.v || ""; if (url) from += "の根拠ページ"; }
  else if (r.at === "page") { url = cf.home || ""; from = "相手のサイトのトップページ"; }
  else if (web) { from = "Web検索(" + web + ")"; url = /^[\w-]+(\.[\w-]+)+$/.test(web) ? "https://" + web : ""; }
  else url = (cf.urlOf || {})[facts[r.at]] || cf.home || "";
  return { seg: r.seg, fact: r.fact || "", line: line, url: url, from: from, checked: !!r.checked };
}
function tag(r) { return r.typeName ? "種類: " + r.typeName + (r.case ? "/使った事例: " + r.case : "") : ""; }
// 本文の【主な実績】などにもう書いてある事例は、一文では使わない(同じ事例が2回並ぶのを防ぐ)。全部書いてあるときは、そのまま使う。本文はAIに送らず、ここだけで比べる
function freshCases() {
  var nz4 = function (x) { return String(x || "").normalize("NFKC").toLowerCase().replace(/[\s「」『』"'、。・,.()（）\/／×様のでを]/g, ""); }, msg = nz4(CFG.message), all = AI.cases || [];
  var rest = all.filter(function (c) {
    var n = nz4(String(c).split(/[：:]/)[0].replace(/体験型展示|体験イベント|自社企画|ポップアップ|フォトブース|ブース|イベント|映像空間|\d+周年/g, "|")), k;
    for (k = 0; k + 4 <= n.length; k++) { var w = n.slice(k, k + 4); if (w.indexOf("|") < 0 && !/^\d/.test(w) && msg.indexOf(w) >= 0) return false; } return true;
  });
  return rest.length ? rest : all;
}
async function researchIntro(company) {
  toast(["相手の会社の取り組み(出展・イベント・協賛など)を調べています…"], "ok");
  var cf = await companyFacts(function (n) { toast(["相手の会社の取り組み(出展・イベント・協賛など)を調べています…(" + n + "ページ目まで)"], "ok"); });
  var ir = await aiCall("/intro", { company: company, title: cf.title, text: cf.text, facts: cf.facts, angle: AI.angle || "", examples: LRN ? LRN.intros : [], cases: freshCases(), types: AI.types || [], type: TYPE_IX, note: lead && lead.n || "" });
  if (ir && ir.intro) return { intro: ir.intro, kind: ir.kind || "none", fact: ir.fact || "", cs: tag(ir), ev: evidence(ir, cf.facts, cf, ""), tn: ir.typeName || "", ok: true, pages: cf.pages };
  // 相手のサイトで見つからなかったら、「株式会社〇〇 協賛」のようにWeb検索で探す
  if (AI.web !== false && company) {
    toast(["相手のサイトで見つからなかったので、Web検索で出展・イベント・協賛などを探しています…"], "ok");
    var ws = await aiWebSearch(company);
    if (ws && ws.fact) {
      var ir2 = await aiCall("/intro", { company: company, title: cf.title, text: cf.text, facts: [ws.fact], angle: AI.angle || "", examples: LRN ? LRN.intros : [], cases: freshCases(), types: AI.types || [], type: TYPE_IX, note: lead && lead.n || "" });
      if (ir2 && ir2.intro) return { intro: ir2.intro, kind: "sponsor", fact: ir2.fact || ws.fact, cs: tag(ir2), ev: evidence(ir2, [ws.fact], cf, ws.source || "出典不明"), tn: ir2.typeName || "", ok: true, pages: cf.pages, web: ws.source || "Web検索" };
    }
  }
  return { intro: "", kind: "none", fact: "", rej: ir && ir.rejected || "", ok: !!ir, pages: cf.pages, webTried: AI.web !== false && !!company };
}
function homeDigest() {   // 相手サイトのトップページ(同じサイト内なので取得できる)から、会社の説明を読む
  var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 5000);
  return fetch(location.origin + "/", { signal: ctl.signal, credentials: "omit" }).then(function (r) { clearTimeout(tm); return r.ok ? r.text() : ""; })
    .then(function (h) { if (!h) return pageDigest(D); return pageDigest(new DOMParser().parseFromString(h, "text/html")); })
    .catch(function () { clearTimeout(tm); return pageDigest(D); });
}

// ---- 実行
var lead = readLead(), company = "", row = {};
TYPE_IX = AI && AI.types && lead && lead.t ? AI.types.map(function (t) { return typeKey(t.n); }).indexOf(String(lead.t)) : -1;
SPONSOR_TYPE = !(AI && AI.types) || (TYPE_IX >= 0 && /協賛|スポンサー/.test(AI.types[TYPE_IX].n + AI.types[TYPE_IX].w) && !/出展/.test(AI.types[TYPE_IX].n + AI.types[TYPE_IX].w));
if (lead) { company = lead.c || ""; row = lead.r || {}; }

var docs = [D];
[].forEach.call(D.querySelectorAll("iframe"), function (f) { try { if (f.contentDocument && f.contentDocument.body) docs.push(f.contentDocument); } catch (e) { /* 別オリジンのiframeは触れない */ } });
var best = null, captcha = false;
docs.forEach(function (d) {
  var r = collect(d); if (r.captcha) captcha = true;
  if (!best || r.fields.length > best.fields.length) best = { doc: d, fields: r.fields };
});
var preKinds = {}, aiForm = false;
// 埋め込みフォーム(別サイトの枠): 拡張なら、ページを移動せずに枠の中へ直接入力する
var frameTried = false;
async function fillFrame() {
  if (!EXT || IN || frameTried) return false; frameTried = true;
  var n, slow = /contact|inquiry|enquiry|toiawase|form|問い?合わ?せ/i.test(location.pathname + " " + (D.title || ""));   // お問い合わせのページなら、あとから表示される埋め込みを少し待つ
  for (n = 0; n < 6 && !otherOriginFrames().length; n++) { if (!slow || (best && FC.looksLikeForm(best.fields))) return false; await new Promise(function (r) { setTimeout(r, 600); }); }
  if (!otherOriginFrames().length) return false;
  var hit = await extAsk({ t: "frameFind", wait: formFrame() ? 1 : 0 }); if (!hit || !hit.doc) { badFrames = hit && Array.isArray(hit.bad) ? hit.bad : []; return false; }
  await frameCompany();
  var fi = null;
  if (AI && AI.intro && /\{ai_intro\}/.test((CFG.message || "") + (CFG.subject || "")) && !(lead && lead.i)) fi = await researchIntro(company);
  var done = new Promise(function (res) {
    if (window.__ffFT) try { chrome.runtime.onMessage.removeListener(window.__ffFT); } catch (e) { /* noop */ }
    window.__ffFT = function (m) {
      if (!m || m.t !== "ftoast") return;
      if (m.ng) return res(false);
      evid = m.ev || null; toast((m.lines || []).map(String), m.kind, true); if (!/^フォームかどうか/.test(String((m.lines || [])[0] || ""))) res(true);
    };
    chrome.runtime.onMessage.addListener(window.__ffFT); setTimeout(function () { res(false); }, 15000);
  });
  toast(["埋め込みフォームに入力しています…"], "ok");
  var r = await extAsk({ t: "frameRun", doc: hit.doc, raw: leadHash(company, fi) });
  if (!r || !r.ok || !(await done)) { if (fi && fi.intro) frameIntro = fi; return false; }
  [].some.call(D.querySelectorAll("iframe"), function (f) {   // 入力した枠が画面の外にあれば、見える所まで動かす
    if ((f.src || "").split("#")[0] !== hit.url) return false; var b = f.getBoundingClientRect();
    if (b.top > innerHeight * 0.7 || b.bottom < 80) f.scrollIntoView({ block: "start", behavior: "smooth" }); return true;
  });
  return true;
}
var frameIntro = null;
async function frameCompany() {   // 枠の中では相手の会社が分からないので、元のページで先に会社名を決める
  if (company) return; var g1 = companyHints(), nm = "";
  if (AI) { toast(["埋め込みフォームに入力する準備をしています…"], "ok"); var cn1 = await aiCall("/company", g1); nm = cn1 && cn1.name && namedOnPage(cn1.name, g1) ? cn1.name : ""; }
  company = nm || g1.guess || "";
}
// 元のページにメルマガ登録などの小さいフォームしかなく、本文の欄が無いときも、埋め込みの問い合わせフォームを優先する
if (EXT && !IN && best && FC.looksLikeForm(best.fields) && !best.fields.some(function (f) { return f.type === "textarea"; }) && await fillFrame()) return;
if (!best || !FC.looksLikeForm(best.fields)) {
  if (/(^|\.)(claude\.ai|claudeusercontent\.com|anthropic\.com)$/i.test(location.hostname)) return toast(["ここはツールの画面です", "このボタンは、相手の会社の問い合わせフォームのページを開いてから押してください", AI ? "このブックマークにはAI(" + (AI.key ? "Geminiのキー" : "中継サーバー") + ")の設定が入っています" : "このブックマークにはAIの設定が入っていません(キーを入れて保存し、ブックマークを作り直してください)"], "warn");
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
  if (!aiForm && IN) return extSend({ t: "frameNg" });   // 枠の中を読み取れなかった → 元のページに任せる(フォームのページを開く)
  if (!aiForm && await fillFrame()) return;
  if (!aiForm) {
  // 問い合わせフォームが別サイトの枠に埋め込まれている → そのフォームのページを自動で開く(会社名を引き継ぐ)
  var ff = formFrame();
  if (ff) {
    await frameCompany();
    var hopIntro = frameIntro;
    if (!hopIntro && AI && AI.intro && /\{ai_intro\}/.test((CFG.message || "") + (CFG.subject || "")) && !(lead && lead.i)) hopIntro = await researchIntro(company);   // フォームのページは別サイトなので、ここ(相手の会社のサイト)で先に調べておく
    var dest = ff + (ff.indexOf("#") >= 0 ? "&ff=" : "#ff=") + leadHash(company, hopIntro);
    toast(["フォームは別のサイトの枠に埋め込まれているため、フォームのページを開きます", company ? "相手の会社名「" + company + "」を引き継ぎます" : "", AGAIN, { href: dest, text: "▶ 開かないときはこちら(" + hostOf(ff) + ")" }].filter(Boolean), "warn");
    extSend({ t: "hop", url: dest });
    setTimeout(function () { location.href = dest; }, 1500);
    return;
  }
  var link = contactLink();
  // トップページなどにフォームがなく「お問い合わせ」リンクがあるときは、そのページを自動で開く(1回だけ。相手の会社名などを引き継ぐ)
  if (link && !(lead && lead.h)) {
    var sameHost = false; try { sameHost = new URL(link).hostname.replace(/^www\./, "") === location.hostname.replace(/^www\./, ""); } catch (err) { sameHost = false; }
    var extra = { h: 1 }; if (!sameHost) { extra.e = 1; extra.u = location.href; } if (company) extra.c = company;
    var go = link.split("#")[0] + "#ff=" + hopHash(extra);
    toast(["このページにはフォームがないので、お問い合わせページを開きます", AGAIN, { href: go, text: "▶ 開かないときはこちら(" + link.replace(/^https?:\/\//, "").slice(0, 50) + ")" }], "warn");
    extSend({ t: "hop", url: go });
    setTimeout(function () { location.href = go; }, 1200);
    return;
  }
  var frames = otherOriginFrames();
  var jn = judgeLink([], false), lines = [jn.ng.length ? "✗ このリンクは違うかもしれません" : "フォームが見つかりませんでした"];
  jn.ng.concat(jn.warn).forEach(function (m) { lines.push("・" + m); });
  var here = location.href.split("#")[0].replace(/\/$/, ""), linkNew = link && link.split("#")[0].replace(/\/$/, "") !== here;
  if (frames.length) { lines.push("フォームは別のサイトの枠(埋め込み)の中にあるため、ここでは入力できません。次のリンクを開いてから、" + (EXT ? "サイドパネルの「このページで入力」を押してください:" : "もう一度ブックマークを押してください:")); lines.push({ href: frames[0] + (lead && lead.__raw ? "#ff=" + lead.__raw : ""), text: "▶ フォーム本体を開く(" + hostOf(frames[0]) + ")" }); }
  else if (linkNew) { lines.push("「お問い合わせ」リンクがあります。開いてから" + (EXT ? "サイドパネルの「このページで入力」を押してください:" : "もう一度ブックマークを押してください:")); lines.push({ href: link + (lead && lead.__raw ? "#ff=" + lead.__raw : ""), text: link.slice(0, 60) }); }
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
  else if (IN) company = "";   // 枠の中では入力窓を出せない
  else { var ans = window.prompt("相手の会社名を入力してください(本文の {company} に入ります。空欄でもOK)", g.guess || ""); if (ans === null) return; company = ans.trim(); }
  if (lead) lead.c = company; else window.__ffLead = { c: company, r: {} };
}
var usesIntro = /\{ai_intro\}/.test((CFG.message || "") + (CFG.subject || ""));
var aiNotes = [];
if (aiForm) aiNotes.push("ツールのルールではフォームと判断できませんでしたが、AIがフォームと判断したので入力しました(内容をよく確認してください)");
if (AI && (AI.classify || AI.judge || (AI.intro && usesIntro))) toast(["AIに確認しています…"], "ok");
// 書き出し文は、フォームを先に入力してから調べる(調べるのに時間がかかっても、入力を待たせない)
if (lead && lead.i) { introFact = lead.f || ""; if (TYPE_IX >= 0) introType = AI.types[TYPE_IX].n; }
var introText = lead && lead.i ? lead.i : "", introPending = !!(AI && AI.intro && usesIntro && !(lead && lead.i));
if (lead && lead.i && lead.ev && AI && AI.intro && usesIntro) evid = lead.ev;
if (lead && lead.i && lead.s && AI && AI.intro && usesIntro) aiNotes.push((lead.w ? "⚠ Web検索で見つけた情報をもとに、" : "") + "相手に合わせた一文を入れました(" + lead.s + ")。" + (lead.ev ? "下の色分けで確認してください" : "内容を確認してください"));
else if (lead && lead.i && AI && AI.intro && usesIntro) aiNotes.push((lead.w ? "⚠ 相手のサイトに無かったため、Web検索で見つけた協賛をもとに書き出し文を入れました(出典: " + lead.w + "/もとにした事実:「" + (lead.f || "") + "」)。内容が正しいか必ず確認してください" : "AIが相手の" + (lead.k === "sponsor" ? "協賛・スポンサー活動" : lead.k === "activity" ? "取り組み" : "事業") + "を調べて書き出し文を入れました(元のサイトで調べた内容・" + (lead.p || 0) + "ページを確認/もとにした事実:「" + (lead.f || "") + "」)"));
if (companyNote) aiNotes.push(companyNote);
function makeValues(intro) {
  var v = FC.buildValues(CFG, Object.assign({}, row, { _company: company, ai_intro: intro }));
  v.message = v.message.replace(/\n{3,}/g, "\n\n").replace(/^\s+/, ""); return v;
}
var values = makeValues(introText);
var bad = FC.unresolved(values.subject + "\n" + values.message);
if (bad.length) return toast(["未設定の差し込みがあります", bad.map(function (b) { return "{" + b + "}"; }).join("、"), "サイトの設定または本文テンプレを確認してください"], "err");
var aiKinds = Object.assign({}, preKinds);
// ルールで判定できなかった欄: ①社内で学習した記憶 → ②それでも分からない欄だけAIに聞く → ③AIの判断を記憶に足す
var unk = best.fields.filter(function (f) { var k = FC.classify(f); return !Object.prototype.hasOwnProperty.call(preKinds, f.idx) && (!k || k === "none") && f.type !== "checkbox" && f.type !== "radio" && !f.value; });
var sigCount = {}; best.fields.forEach(function (f) { var s = memSig(f); if (s) sigCount[s] = (sigCount[s] || 0) + 1; });
var uniqSig = function (f) { var s = memSig(f); return s && sigCount[s] === 1 ? s : ""; };   // 同じ見出しの欄が複数ある(姓・名など)ものは記憶しない・使わない
// 手直しから覚えたこと(Chrome拡張の中だけに保存): 欄の見出し → 何を入れる欄か
if (LRN) {
  var nL = 0;
  best.fields.forEach(function (f) {
    if (f.type === "checkbox" || f.type === "radio" || f.type === "select") return;
    var s = uniqSig(f), k = s && Object.prototype.hasOwnProperty.call(LRN.kinds, s) ? LRN.kinds[s] : "";
    if (!k) return; aiKinds[f.idx] = k; nL++;
  });
  unk = unk.filter(function (f) { return !Object.prototype.hasOwnProperty.call(aiKinds, f.idx); });
  if (nL) aiNotes.push("これまでの手直しから覚えた欄: " + nL + "件");
}
if (MEM && unk.length) {
  var mem = await memLoad(), nMem = 0;
  unk = unk.filter(function (f) { var s = uniqSig(f); if (s && mem[s]) { if (mem[s] !== "none") aiKinds[f.idx] = mem[s]; nMem++; return false; } return true; });
  if (nMem) aiNotes.push("社内の学習から判断した欄: " + nMem + "件");
}
// ① ルール(と学習)で分かる欄を、すぐに入力する
var plan = FC.planFill(best.fields, values, PCFG, aiKinds);
watchEdits();
applyActions(best.doc, plan.actions);
var fx = fixInvalid(best.doc, plan.actions);
snapAuto();
if (AI && ((AI.classify && unk.length) || introPending)) toast(["✓ " + plan.filled.length + "項目を入力しました" + (company ? "(" + company + ")" : ""), AI.classify && unk.length ? "AIで残りの欄を確認しています…" : "", introPending ? "書き出し文を調べています…(終わったら本文に入れます。そのまま待っても、先に確認を始めてもかまいません)" : ""].filter(Boolean), "ok");
// ② ルールで分からなかった欄をAIに聞いて、分かった欄だけ足して入力する(すでに人が書いた欄は触らない)
var nBefore = Object.keys(aiKinds).length;
if (AI && AI.classify && unk.length) {   // 自社情報・本文は送らない
  var cr = await aiCall("/classify", { fields: unk.map(fieldForAI) });
  if (cr && cr.kinds) {
    var learn = [];
    Object.keys(cr.kinds).forEach(function (k) {
      var kd = cr.kinds[k]; if (!kd) return;
      if (kd !== "none") { aiKinds[+k] = kd; aiSet[+k] = 1; }
      var f = best.fields.filter(function (x) { return x.idx === +k; })[0], s = f && uniqSig(f); if (s) learn.push({ s: s, k: kd });
    });
    var nAi = Object.keys(cr.kinds).filter(function (k) { return cr.kinds[k] && cr.kinds[k] !== "none"; }).length; if (nAi) aiNotes.push("AIが判断した欄: " + nAi + "件");
    if (MEM && learn.length) { var lr = await memPost("/learn", { items: learn }); if (lr && lr.added) aiNotes.push("AIの判断" + lr.added + "件を社内の学習に追加しました"); }
  }
}
if (Object.keys(aiKinds).length > nBefore) {
  // AIの判断を足して全体を計算し直し、最初の入力と違うところだけ直す(件名欄が見つかったら本文の先頭の件名を外す、など)
  var plan2 = FC.planFill(best.fields, values, PCFG, aiKinds), rc = reconcile(plan, plan2);
  var fx2 = fixInvalid(best.doc, rc.changed); fx.fixed = fx.fixed.concat(fx2.fixed); fx.bad = fx.bad.concat(fx2.bad);
  plan = plan2; snapAuto();
}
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
    BUSY = true;
    if (chr && chr.picks) qs.forEach(function (x) {
      var ix = chr.picks[x.q]; if (ix == null) return;
      if (x.kind === "select" ? isTouched(x.el) : x.els.some(isTouched)) return;
      aiPicked[x.q] = 1;
      try {
        if (x.kind === "select") { var o = x.el.options[ix]; if (o) { x.el.value = o.value; x.el.dispatchEvent(new Event("input", { bubbles: true })); x.el.dispatchEvent(new Event("change", { bubbles: true })); nPick++; } }
        else if (x.els[ix]) { x.els[ix].click(); nPick++; }
      } catch (err) { /* noop */ }
    });
    BUSY = false;
    if (nPick) { aiNotes.push("AIが必須の選択項目を" + nPick + "件選びました(内容を確認してください)"); plan.unfilled = plan.unfilled.filter(function (u) { return !/^(select|radio):/.test(u); }); }
  }
}
// 人が直した本文や、前に入れてあった本文にも、もとの {ai_intro} の場所に一文だけを差し込む(ほかの文章は変えない)
function placeIntro(text) {
  var MK = "\u0001", blank = best.fields.map(function (f) { return f.type === "textarea" ? Object.assign({}, f, { value: "" }) : f; });
  var pm = FC.planFill(blank, makeValues(MK), PCFG, aiKinds).actions.filter(function (a) { return a.op === "fill" && String(a.value).indexOf(MK) >= 0; })[0], el = pm && affEl(pm.idx); if (!el || !el.value) return false;
  var p = String(pm.value).split(MK), cur = String(el.value), pre = (p[0].trim().split("\n").pop() || "").slice(-30), post = (p[1].trim().split("\n")[0] || "").slice(0, 30);
  var a = pre ? cur.indexOf(pre) : 0; if (a < 0) return false; a += pre.length; var z = post ? cur.indexOf(post, a) : cur.length; if (z < 0 || cur.slice(a, z).trim()) return false;
  applyActions(best.doc, [{ idx: pm.idx, op: "fill", value: cur.slice(0, a) + (p[0].match(/\s*$/)[0] || "") + text + (p[1].match(/^\s*/)[0] || "") + cur.slice(z) }]);
  return introIn(text);
}
function introIn(text) { var t = String(text).replace(/\s+/g, ""); return !!t && best.fields.some(function (f) { var el = affEl(f.idx); return el && /^(TEXTAREA|INPUT)$/.test(el.tagName) && String(el.value || "").replace(/\s+/g, "").indexOf(t) >= 0; }); }
// ③ 書き出し文を調べて、本文(と件名)に入れ直す。人がすでに本文を書き換えていたら上書きしない
if (introPending) {
  var rI = await researchIntro(company), nIntro = aiNotes.length;
  if (rI.intro && rI.ev) evid = rI.ev;
  if (rI.intro && rI.cs) { introText = rI.intro; aiNotes.push((rI.web ? "⚠ Web検索で見つけた情報をもとに、" : "") + "相手に合わせた一文を入れました(" + rI.cs + ")。" + (rI.web ? "内容が正しいか必ず確認してください" : "下の色分けで確認してください")); }
  else if (rI.intro && rI.web) { introText = rI.intro; aiNotes.push("⚠ 相手のサイトに無かったため、Web検索で見つけた協賛をもとに書き出し文を入れました(出典: " + rI.web + "/もとにした事実:「" + rI.fact + "」)。内容が正しいか必ず確認してください"); }
  else if (rI.intro) { introText = rI.intro; aiNotes.push("AIが相手の" + (rI.kind === "sponsor" ? "協賛・スポンサー活動" : rI.kind === "activity" ? "取り組み" : "事業") + "を調べて書き出し文を入れました(" + rI.pages + "ページを確認/もとにした事実:「" + rI.fact + "」)"); }
  else if (rI.ok) { introText = AI.introFallback || ""; aiNotes.push("相手のサイト(" + rI.pages + "ページ)" + (rI.webTried ? "とWeb検索" : "") + (AI.types ? "で、一文に使える出展・イベント・商品が見つかりませんでした" : "で、書き出し文に使える具体的な取り組みが見つかりませんでした") + (rI.rej ? "(AIの案は「" + rI.rej + "」のため使いませんでした)" : "") + (webFail ? "(" + webFail + ")" : "") + (introText ? "(用意した書き出し文を入れました)" : "({ai_intro} は空になります)")); }
  if (!rI.intro) nIntro = -1;
  if (rI.intro) { introFact = rI.fact || ""; introType = rI.tn || ""; } else if (TYPE_IX >= 0) introType = AI.types[TYPE_IX].n;
  if (introText) {
    var values3 = makeValues(introText), plan3 = FC.planFill(best.fields, values3, PCFG, aiKinds), rc3 = reconcile(plan, plan3), edited = rc3.edited;
    plan = plan3; snapAuto();
    if (!introIn(introText)) {   // 本当に入ったかを、フォームの中身で確かめる
      var put = false; try { put = placeIntro(introText); } catch (e) { put = false; }
      if (!put) { if (evid) evid.out = 1; if (nIntro >= 0) aiNotes.splice(nIntro, 1); aiNotes.push("⚠ 一文は作りましたが、本文に入っていません(" + (edited ? "本文が直されていて、入れる場所が分からないため" : "本文の欄に、すでに文章が入っているため") + ")。使う場合は、次の文を本文に貼ってください:「" + introText + "」"); }
    }
    values = values3;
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
