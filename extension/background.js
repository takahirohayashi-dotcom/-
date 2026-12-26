/* フォーム入力アシスト: バックグラウンド
   ・作業タブを1つだけ使い、営業先を次々に開く
   ・開いたページで入力エンジンを自動で動かす(送信は絶対にしない。送信ボタンは利用者が押す)
   ・AI(Gemini/会社のサーバー)への通信を中継する。キーや合言葉はここで付けるので、相手のサイトのページには渡らない
   ・設定はブラウザを閉じると消える場所(storage.session)にだけ置く
   ・手直しから覚えたこと(欄の見出し→種類・選んだ選択肢・一文のお手本)だけを storage.local に残す。入力した値は保存しない */
importScripts("config.js");
const S = chrome.storage.session;
const TOOL = self.FF_TOOL_PREFIXES || [];
const isTool = (u) => typeof u === "string" && TOOL.some((p) => u.startsWith(p));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

chrome.runtime.onInstalled.addListener(() => { chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}); });
chrome.runtime.onStartup.addListener(() => { chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {}); });

// 同じ会社のサイトか(www・サブドメインの違いは同じとみなす。co.jp などは3段で比べる)
function siteOf(u) {
  try {
    const h = new URL(u).hostname.toLowerCase().replace(/^www\./, "");
    if (/^[\d.]+$/.test(h) || h.indexOf(".") < 0) return h;
    const p = h.split("."), sl = p[p.length - 2], tl = p[p.length - 1];
    const n = p.length > 2 && tl.length === 2 && /^(co|or|ne|ac|go|ed|lg|gr|ad|com|net|org|gov|edu)$/.test(sl) ? 3 : 2;
    return p.slice(-n).join(".");
  } catch (e) { return ""; }
}
function leadRaw(u) { const m = String(u || "").match(/#(?:[^#]*&)?ff=([A-Za-z0-9_-]{1,6000})/); return m ? m[1] : ""; }
function decodeLead(raw) {
  try { const b = atob(raw.replace(/-/g, "+").replace(/_/g, "/")); const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)))); return o && typeof o === "object" ? o : null; } catch (e) { return null; }
}
function cleanView(v) {
  v = v && typeof v === "object" ? v : {};
  return { label: String(v.label || "").slice(0, 200), url: String(v.url || "").slice(0, 500), live: !!v.live, started: !!v.started, more: !!v.more, finished: !!v.finished };
}
function cleanCfg(c) {
  if (!c || typeof c !== "object" || !c.sender || typeof c.sender !== "object") throw new Error("設定がありません");
  const j = JSON.stringify(c); if (j.length > 300000) throw new Error("設定が大きすぎます");
  return JSON.parse(j);
}
// 相手のページに渡す設定: キー・合言葉は伏せる(通信はこのバックグラウンドが付けて行う)
function redact(c) {
  const p = JSON.parse(JSON.stringify(c)); p.ext = 1;
  if (p.ai) { if (p.ai.key) p.ai.key = "EXT"; if (p.ai.token) p.ai.token = "EXT"; }
  if (p.mem && p.mem.token) p.mem.token = "EXT";
  return p;
}
// ---- 手直しから覚えたこと(この拡張の中だけに保存)
const L = chrome.storage.local;
L.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});
const KINDS = ["company", "department", "position", "sei", "mei", "fullname", "kana_sei", "kana_mei", "kana", "email", "email_confirm", "phone", "zip", "prefecture", "city", "address", "building", "website", "subject", "message", "none"];
const plain = (o) => (o && typeof o === "object" && !Array.isArray(o) ? o : {});
async function learnGet() { const { learn } = await L.get("learn"); const l = plain(learn); return { off: !!l.off, kinds: plain(l.kinds), picks: plain(l.picks), intros: Array.isArray(l.intros) ? l.intros : [] }; }
let chain = Promise.resolve();
function learnEdit(fn) { const p = chain.then(async () => { const l = await learnGet(); const r = await fn(l); await L.set({ learn: l }); return r; }); chain = p.catch(() => {}); return p; }
const trim = (o, n) => { const ks = Object.keys(o); if (ks.length > n) ks.sort((a, b) => (o[a].t || 0) - (o[b].t || 0)).slice(0, ks.length - n).forEach((k) => delete o[k]); };
const okText = (v, n) => typeof v === "string" && v.length > 0 && v.length <= n && !/https?:|@|[<>{}\n]/.test(v);
const okSig = (s) => okText(s, 90) && /^[a-z]\|./.test(s);
function learnAdd(items, host) {
  return learnEdit((l) => {
    if (l.off) return; const now = Date.now(); let n = 0;
    (Array.isArray(items.kinds) ? items.kinds : []).slice(0, 40).forEach((x) => {
      if (!x || !okSig(x.s) || !KINDS.includes(x.k)) return;
      const o = l.kinds[x.s];
      if (o && o.u && !x.u) return;   // 人が直した内容を、AIの判断で上書きしない
      if (o && o.k === x.k) { o.t = now; o.u = o.u || (x.u ? 1 : 0); if (!o.hosts.includes(host)) o.hosts = o.hosts.concat(host).slice(-3); return; }
      l.kinds[x.s] = { k: x.k, u: x.u ? 1 : 0, hosts: [host], t: now }; n++;
    });
    (Array.isArray(items.picks) ? items.picks : []).slice(0, 20).forEach((x) => {
      if (!x || !okSig(x.s) || !Array.isArray(x.v)) return;
      const v = x.v.filter((t) => okText(t, 40)).slice(0, 5); if (!v.length) return;
      (x.q ? [x.s, "inq"] : [x.s]).forEach((s, i) => {
        const e = l.picks[s] || (l.picks[s] = { list: [], t: now }), j = JSON.stringify(v), o = e.list.find((y) => JSON.stringify(y.v) === j); e.t = now;
        if (o) { o.n++; o.t = now; if (x.u) o.u = 1; } else { e.list.push({ v, n: 1, u: x.u ? 1 : 0, t: now }); if (!i) n++; }
        e.list.sort((a, b) => b.u - a.u || b.t - a.t); e.list = e.list.slice(0, s === "inq" ? 12 : 5);
      });
    });
    if (okText(items.intro, 430) && !l.intros.some((y) => y.x === items.intro)) {   // 一文のお手本は、営業対象の種類ごとに新しい3つまで
      const k = okText(items.introType, 30) ? items.introType : "", cnt = {}; l.intros.unshift({ x: items.intro, k, t: now });
      l.intros = l.intros.filter((y) => { const q = y.k || ""; cnt[q] = (cnt[q] || 0) + 1; return cnt[q] <= 3; }).slice(0, 24); n++;
    }
    trim(l.kinds, 500); trim(l.picks, 300);
    return n;
  });
}
// 入力エンジンに渡す形にする。「この欄には入れない」は、同じサイトか、2つ以上のサイトで空にされたときだけ使う
async function learnFor(url) {
  const l = await learnGet(); if (l.off) return null;
  let host = ""; try { host = new URL(url).hostname; } catch (e) { host = ""; }
  const kinds = {}, picks = {};
  Object.keys(l.kinds).forEach((s) => { const o = l.kinds[s]; if (o.k !== "none" || o.hosts.includes(host) || o.hosts.length >= 2) kinds[s] = o.k; });
  Object.keys(l.picks).forEach((s) => { picks[s] = l.picks[s].list.map((y) => y.v); });
  return { kinds, picks, intros: l.intros.map((y) => ({ x: y.x, k: y.k || "" })) };
}
async function addAllowed(tabId) { const { allowTabs = [] } = await S.get("allowTabs"); if (!allowTabs.includes(tabId)) { allowTabs.push(tabId); await S.set({ allowTabs: allowTabs.slice(-50) }); } }
const notice = (t) => S.set({ notice: String(t || "").slice(0, 300) });

// ---- ページで入力エンジンを動かす
function runInPage(cfg, raw, auto, expect) {
  if (expect && location.href.split("#")[0] !== expect) return "moved";   // 待っている間に別のページへ移っていたら動かさない
  if (auto) { if (window.__ffAutoDone) return "dup"; window.__ffAutoDone = true; }
  if (raw) { window.__ffLead = null; window.__ffLeadRaw = raw; }
  if (typeof window.__ffRun !== "function") return "noengine";
  window.__ffRun(cfg).catch(function (e) { console.warn("[フォーム入力アシスト]", e); });
  return "ok";
}
async function inject(tabId, raw, auto, expect) {
  const { cfg } = await S.get("cfg");
  if (!cfg) { await notice("ツールの画面から「▶ 次を開く」を押してください(設定がまだ届いていません)"); return false; }
  try {
    await addAllowed(tabId);
    await chrome.scripting.executeScript({ target: { tabId }, files: ["engine.js"] });
    const pc = redact(cfg), tb = await chrome.tabs.get(tabId); pc.lrn = await learnFor(expect || tb.url || "");
    await chrome.scripting.executeScript({ target: { tabId }, func: runInPage, args: [pc, raw || null, !!auto, expect || ""] });
    return true;
  } catch (e) { await notice("このページでは動かせませんでした(" + String(e && e.message || e).slice(0, 80) + ")"); return false; }
}

// ---- 埋め込みフォーム(別サイトの枠)
const WIDGET = /intercom|zendesk|zopim|livechat|tawk|crisp|drift|chatwork|chatplus|channel\.io|karte|userlocal|recaptcha|hcaptcha|turnstile|captcha|youtube|vimeo|\/maps|facebook|twitter|instagram|line\.me|doubleclick|googlesyndication|googletagmanager|analytics|stripe|paypal|accounts\.google|login|signin|chat/i;
// 枠の中を見て、問い合わせフォームらしいかだけを返す(入力された中身は読まない)
function probeFrame() {
  if (window.top === window || innerWidth < 200 || innerHeight < 120) return null;
  const q = [...document.querySelectorAll("input,textarea,select")].filter((e) => !e.disabled && !/^(hidden|submit|button|image|reset)$/.test(e.type) && e.getClientRects().length);
  if (q.some((e) => e.type === "password" || /^cc-/.test(e.autocomplete || ""))) return { url: location.href.split("#")[0], origin: location.origin, bad: 1 };   // ログイン・カード決済の枠には入力しない
  const mail = q.some((e) => e.type === "email" || /mail|メール/i.test((e.name || "") + (e.id || "") + (e.placeholder || "")));
  return { url: location.href.split("#")[0], origin: location.origin, n: q.length, ta: q.some((e) => e.tagName === "TEXTAREA"), mail };
}
async function frameFind(tab, wait) {
  const own = new URL(tab.url).origin; let bad = [];
  for (let i = 0; i < (wait ? 9 : 4); i++) {   // 後から表示される枠を少し待つ
    let rs = []; try { rs = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: probeFrame }); } catch (e) { rs = []; }
    bad = rs.filter((r) => r.frameId !== 0 && r.result && (r.result.bad || WIDGET.test(r.result.url))).map((r) => r.result.url).slice(0, 20);
    const hit = rs.filter((r) => r.frameId !== 0 && r.result && !r.result.bad && r.documentId && r.result && r.result.origin !== own && /^https?:/.test(r.result.url) && !WIDGET.test(r.result.url) && (r.result.ta && r.result.n >= 2 || r.result.mail && r.result.n >= 4))
      .sort((a, b) => (b.result.ta - a.result.ta) || (b.result.mail - a.result.mail) || (b.result.n - a.result.n))[0];
    if (hit) { await S.set({ frameDoc: { tabId: tab.id, doc: hit.documentId, url: hit.result.url } }); return { doc: hit.documentId, url: hit.result.url }; }
    await sleep(700);
  }
  return { bad };
}
async function frameRun(tab, m) {
  const { cfg, frameDoc } = await S.get(["cfg", "frameDoc"]);
  if (!cfg || !frameDoc || frameDoc.tabId !== tab.id || frameDoc.doc !== m.doc || typeof m.raw !== "string" || m.raw.length > 8000 || !/^[\w-]*$/.test(m.raw)) return { ok: 0 };
  const target = { tabId: tab.id, documentIds: [frameDoc.doc] };
  try {
    await chrome.scripting.executeScript({ target, files: ["engine.js"] });
    const pc = redact(cfg); pc.frame = 1; pc.lrn = await learnFor(frameDoc.url);
    await chrome.scripting.executeScript({ target, func: runInPage, args: [pc, m.raw, false, ""] });
    return { ok: 1 };
  } catch (e) { return { ok: 0 }; }
}

// ---- 作業タブで営業先を開く
async function openLead(m, toolTab) {
  const href = String(m.href || "");
  let u; try { u = new URL(href); } catch (e) { throw new Error("URLが正しくありません"); }
  if (!/^https?:$/.test(u.protocol) || href.length > 8000 || isTool(href)) throw new Error("開けないURLです");
  const cfg = cleanCfg(m.cfg), raw = leadRaw(href), lead = raw ? decodeLead(raw) : null;
  const sites = [siteOf(href)]; if (lead && typeof lead.u === "string") sites.push(siteOf(lead.u));
  await S.set({ cfg, toolTabId: toolTab.id, view: cleanView(m.view), lead: { raw, sites: sites.filter(Boolean), auto: 0 }, toast: null, notice: "" });
  const { workTabId } = await S.get("workTabId");
  let t = null; if (workTabId != null) { try { t = await chrome.tabs.get(workTabId); } catch (e) { t = null; } }
  if (t && t.id !== toolTab.id) {
    const same = (t.url || "").split("#")[0] === href.split("#")[0];
    await chrome.tabs.update(t.id, { url: href, active: true });
    if (same) await chrome.tabs.reload(t.id);   // 同じページ(#の後ろだけ違う)だと読み込み直されないため
    try { await chrome.windows.update(t.windowId, { focused: true }); } catch (e) { /* noop */ }
  } else {
    t = await chrome.tabs.create({ url: href, active: true, windowId: toolTab.windowId, index: toolTab.index + 1 });
    await S.set({ workTabId: t.id });
  }
  await addAllowed(t.id);
  return { ok: 1 };
}
// 作業タブの読み込みが終わったら自動で入力(営業先のサイト・エンジンが移動したサイトだけ。回数にも上限)
chrome.tabs.onUpdated.addListener((tabId, info, tab) => { if (info.status === "complete") onComplete(tabId, tab).catch(() => {}); });
async function onComplete(tabId, tab) {
  const k = await S.get(["workTabId", "lead", "cfg"]);
  if (tabId !== k.workTabId || !k.cfg) return;
  const url = tab.url || "", raw = leadRaw(url);
  if (!raw || isTool(url) || !/^https?:/.test(url)) return;
  const lead = k.lead || { sites: [], auto: 0 };
  if (!(lead.sites || []).includes(siteOf(url))) { await notice("別のサイト(" + siteOf(url) + ")に移動したため、自動入力は止めました。正しいページなら「このページで入力」を押してください"); return; }
  if ((lead.auto || 0) >= 6) { await notice("自動入力が続いたため止めました。必要なら「このページで入力」を押してください"); return; }
  lead.auto = (lead.auto || 0) + 1; lead.raw = raw;
  await S.set({ lead, notice: "" });
  await sleep(1200);   // 後から表示されるフォームを少し待つ
  await inject(tabId, null, true, url.split("#")[0]);
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const k = await S.get(["workTabId", "toolTabId", "allowTabs"]);
  const p = {}; if (tabId === k.workTabId) p.workTabId = null; if (tabId === k.toolTabId) p.toolTabId = null;
  if ((k.allowTabs || []).includes(tabId)) p.allowTabs = k.allowTabs.filter((x) => x !== tabId);
  if (Object.keys(p).length) await S.set(p);
});

// ---- AIへの通信の中継(行き先は Gemini と、設定した会社のサーバーだけ)
async function relay(m, cfg) {
  if (!cfg) return { blocked: "nocfg" };
  const url = String(m.url || ""); let u; try { u = new URL(url); } catch (e) { return { blocked: "url" }; }
  const h = { "content-type": "application/json" };
  const ai = cfg.ai || {}, mem = cfg.mem || {};
  if (u.origin === "https://generativelanguage.googleapis.com" && /^\/v1beta\/models\/[\w.-]+:generateContent$/.test(u.pathname) && !u.search) {
    if (!ai.key) return { blocked: "nokey" }; h["x-goog-api-key"] = ai.key;
  } else {
    const base = [[ai.url, ai.token], [mem.url, mem.token]].find(([b, tk]) => b && tk && /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(b) && url.startsWith(String(b).replace(/\/+$/, "") + "/"));
    if (!base) return { blocked: "dest" }; h["x-token"] = base[1];
  }
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 40000);
  try {
    const r = await fetch(url, { method: "POST", headers: h, body: typeof m.body === "string" ? m.body.slice(0, 2000000) : "", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: ctl.signal });
    return { ok: r.ok, status: r.status, text: (await r.text()).slice(0, 4000000) };
  } catch (e) { return { blocked: "network" }; } finally { clearTimeout(tm); }
}

// ---- メッセージ
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !m || typeof m.t !== "string") return;
  handle(m, sender).then((r) => reply(r || { ok: 1 }), (e) => reply({ blocked: String(e && e.message || e).slice(0, 120) }));
  return true;
});
// 一文の根拠(色分けと出典)。表示用の文字だけに絞る
function cleanEv(e) {
  if (!e || typeof e !== "object" || !Array.isArray(e.seg)) return null; const t = (v, n) => String(v || "").slice(0, n);
  let url = ""; try { const u = new URL(e.url); if (/^https?:$/.test(u.protocol)) url = u.href.slice(0, 1000); } catch (x) { url = ""; }
  return { seg: e.seg.slice(0, 14).filter((x) => Array.isArray(x) && /^[fgct]$/.test(x[0])).map((x) => [x[0], t(x[1], 420)]), fact: t(e.fact, 60), line: t(e.line, 170), url, from: t(e.from, 80), checked: !!e.checked, out: !!e.out };
}
async function handle(m, sender) {
  const tab = sender.tab, fromPanel = typeof sender.url === "string" && sender.url.startsWith(chrome.runtime.getURL("sidepanel.html"));   // 拡張の自分のページ(相手のページの中の仕組みからは名乗れない)
  if (fromPanel) return panel(m);
  if (m.t === "app") {   // ツールのページ(橋渡し)から
    if (!tab || !isTool(sender.url) || sender.frameId !== 0) throw new Error("ツールのページではありません");
    if (m.kind === "state") { await S.set({ view: cleanView(m.view), toolTabId: tab.id }); return; }
    if (m.kind === "wipe") { await L.clear(); await S.clear(); return; }   // ツールの「保存したデータをすべて消す」
    if (m.kind === "open") return openLead(m, tab);
    return;
  }
  if (/^(fetch|toast|hop|learn|frameFind|frameRun|frameNg)$/.test(m.t)) {   // 相手のページで動く入力エンジンから
    if (!tab) throw new Error("tab");
    const k = await S.get(["allowTabs", "cfg", "workTabId", "lead", "frameDoc"]);
    if (!(k.allowTabs || []).includes(tab.id)) throw new Error("tab");
    // 枠の中からは、いま入力している埋め込みフォームの枠だけ受け付ける
    const inFrame = sender.frameId !== 0; if (inFrame && !(k.frameDoc && k.frameDoc.tabId === tab.id && k.frameDoc.doc === sender.documentId && /^(fetch|toast|learn|frameNg)$/.test(m.t))) throw new Error("frame");
    const up = (x) => chrome.tabs.sendMessage(tab.id, Object.assign({ t: "ftoast" }, x), { frameId: 0 }).catch(() => {});
    if (m.t === "frameFind") return frameFind(tab, !!m.wait);
    if (m.t === "frameRun") return frameRun(tab, m);
    if (m.t === "frameNg") { if (inFrame) await up({ ng: 1 }); return; }
    if (m.t === "fetch") return relay(m, k.cfg);
    if (m.t === "learn") {
      let host = ""; try { host = new URL(sender.url).hostname; } catch (e) { host = ""; }
      const n = await learnAdd(plain(m.items), host); if (n) await S.set({ learned: { n, t: Date.now() } }); return;
    }
    if (m.t === "toast") {
      const x = { kind: String(m.kind || "ok").slice(0, 8), lines: (Array.isArray(m.lines) ? m.lines : []).slice(0, 12).map((l) => String(l).slice(0, 300)), ev: cleanEv(m.ev) };
      await S.set({ toast: Object.assign({ tabId: tab.id }, x) }); if (inFrame) await up(x); return;
    }
    if (m.t === "hop" && tab.id === k.workTabId && k.lead) { const s = siteOf(m.url); if (s && !k.lead.sites.includes(s)) { k.lead.sites.push(s); k.lead.sites = k.lead.sites.slice(-8); await S.set({ lead: k.lead }); } }
    return;
  }
  throw new Error("not allowed");
}
// サイドパネルから
async function panel(m) {
  if (m.t === "cmd" && /^(next|done|skip|bad|reopen|stop)$/.test(m.cmd)) {
    const { toolTabId } = await S.get("toolTabId");
    let ok = false; if (toolTabId != null) { try { await chrome.tabs.sendMessage(toolTabId, { t: "cmd", cmd: m.cmd }); ok = true; } catch (e) { ok = false; } }
    if (!ok) { await notice("ツールの画面が見つかりません。ツールの画面を開き直して「▶ 次を開く」を押してください"); return { ok: 0 }; }
    await S.set({ notice: "", toast: null }); return;
  }
  if (m.t === "rerun") {
    const [t] = await chrome.tabs.query({ active: true, windowId: m.windowId });
    if (!t || !/^https?:/.test(t.url || "")) { await notice("このページでは使えません"); return; }
    if (isTool(t.url)) { await notice("ここはツールの画面です。営業先のページで押してください"); return; }
    const k = await S.get(["workTabId", "lead"]);
    await S.set({ notice: "" });
    await inject(t.id, t.id === k.workTabId && k.lead ? k.lead.raw : null, false, (t.url || "").split("#")[0]); return;
  }
  if (m.t === "learnOff") return learnEdit((l) => { l.off = !!m.off; });
  if (m.t === "learnClear") return learnEdit((l) => { l.kinds = {}; l.picks = {}; l.intros = []; });
  if (m.t === "learnDel") return learnEdit((l) => {
    if (m.g === "kinds") delete l.kinds[m.key];
    if (m.g === "intros") l.intros = l.intros.filter((y) => y.x !== m.key);
    if (m.g === "picks" && l.picks[m.key]) {   // 同じ選び方を、問い合わせ種別の共通リストからも消す
      const gone = new Set(l.picks[m.key].list.map((y) => JSON.stringify(y.v))); delete l.picks[m.key];
      if (l.picks.inq) { l.picks.inq.list = l.picks.inq.list.filter((y) => !gone.has(JSON.stringify(y.v))); if (!l.picks.inq.list.length) delete l.picks.inq; }
    }
  });
  if (m.t === "showTool") {
    const { toolTabId } = await S.get("toolTabId");
    try { const t = await chrome.tabs.update(toolTabId, { active: true }); await chrome.windows.update(t.windowId, { focused: true }); }
    catch (e) { await chrome.tabs.create({ url: TOOL[0] }); }
    return;
  }
}
