// フォーム自動入力ツール用 AI中継(Cloudflare Worker)
// Gemini APIキーはこの中継だけに置き、社員・ブックマークには渡しません。
// 設定(Cloudflareの「変数とシークレット」):
//   GEMINI_API_KEY : (シークレット) Geminiのキー
//   TOKENS         : (シークレット) 社員ごとの合言葉。「田中:abc123,佐藤:xyz789」のようにカンマ区切り
//   DAILY_LIMIT    : (任意) 1人1日あたりの呼び出し上限。設定したときだけ数える(KVが必要)
//   MODEL          : (任意) 使うモデル。初期値 gemini-3.5-flash-lite(無料枠で使えるかはGoogle AI Studioで確認)
//   KV(学習の共有に必要): 社内で学習した「欄の見出し→種類」の記憶と、使用量の記録に使います。
//                    社員が自分のGeminiキーを使う場合は GEMINI_API_KEY は不要で、TOKENS と KV だけで「学習の共有サーバー」になります。
//   (使用量について) 無料プランのKVは書き込みが1日1,000回までなので、小規模(全員で1日1,000回程度まで)向け。
//                    つけない場合、1人ごとの上限はなし(Gemini側の上限と、Workerの1日10万回の上限だけが効く)
//AICORE_HERE
const MAX_BODY = 24000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type,x-token",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "content-type": "application/json; charset=utf-8" } });
const clip = (v, n) => String(v == null ? "" : v).replace(/<<<DATA|DATA>>>/g, "").replace(/\s+/g, " ").trim().slice(0, n);

function whoIs(env, token) {
  for (const pair of String(env.TOKENS || "").split(",")) {
    const i = pair.indexOf(":"); if (i < 0) continue;
    const name = pair.slice(0, i).trim(), tk = pair.slice(i + 1).trim();
    if (tk && token && tk.length === token.length && timingSafeEq(tk, token)) return name || "user";
  }
  return null;
}
function timingSafeEq(a, b) { let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

async function underLimit(env, who) {
  if (!env.KV || !env.DAILY_LIMIT) return true;   // 上限は DAILY_LIMIT を設定したときだけ数える(KVの書き込み回数を学習に残すため)
  try {
    const limit = parseInt(env.DAILY_LIMIT || "300", 10), day = new Date().toISOString().slice(0, 10), key = `u:${who}:${day}`;
    const n = parseInt((await env.KV.get(key)) || "0", 10);
    if (n >= limit) return false;
    await env.KV.put(key, String(n + 1), { expirationTtl: 172800 });
    return true;
  } catch (e) { return true; }   // KVの無料枠を超えたときなどは、止めずに通す
}

// Google検索つき(無料枠で検索が使えるのは Gemini 2.5 系だけ)
async function geminiSearch(env, prompt) {
  for (const model of ["gemini-2.5-flash-lite", "gemini-2.5-flash"]) {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0, maxOutputTokens: 4096 } }),
    });
    if (r.status === 404) continue;
    if (!r.ok) throw new Error("gemini " + r.status);
    const d = await r.json(), c = d && d.candidates && d.candidates[0], gm = (c && c.groundingMetadata) || {};
    return { text: ((c && c.content && c.content.parts) || []).filter(p => p && typeof p.text === "string" && !p.thought).map(p => p.text).join(""),
      chunks: (gm.groundingChunks || []).map(x => (x && x.web) || {}), supports: (gm.groundingSupports || []).map(x => ({ text: (x && x.segment && x.segment.text) || "", n: ((x && x.groundingChunkIndices) || []).length })) };
  }
  throw new Error("no model");
}
async function gemini(env, prompt, schema) {
  const model = env.MODEL || "gemini-3.5-flash-lite";
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema, maxOutputTokens: 8192 },   // 新しいモデルは「考える」分も上限に数えるので余裕を持たせる
    }),
  });
  if (!r.ok) throw new Error("gemini " + r.status);
  const d = await r.json();
  const parts = (d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || [];
  let txt = parts.filter(p => p && typeof p.text === "string" && !p.thought).map(p => p.text).join("").replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "");
  const a = txt.indexOf("{"), b = txt.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("gemini empty");
  return JSON.parse(txt.slice(a, b + 1));
}


// ---------------------------------------------------------------- 社内で共有する学習(欄の見出し→種類)
// 保存するのは、相手サイトの入力欄の「見出し」と「種類」だけ(入力した値・個人情報は受け取らない・保存しない)
const MEM_KEY = "mem:v1", MEM_MAX = 5000;
let memCache = null, memAt = 0;
const sigOk = s => typeof s === "string" && s.length >= 4 && s.length <= 120 && !/[\u0000-\u001f<>]/.test(s);
async function memRead(env, fresh) {
  if (!fresh && memCache && Date.now() - memAt < 60000) return memCache;
  let d = {}; try { d = JSON.parse((await env.KV.get(MEM_KEY)) || "{}") || {}; } catch (e) { d = {}; }
  memCache = d; memAt = Date.now(); return d;
}
function memResolve(d) {   // いちばん票の多い種類だけを返す(同数のときは返さない)
  const out = {};
  for (const [sig, votes] of Object.entries(d)) {
    const ks = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    if (ks.length && (ks.length === 1 || ks[0][1] > ks[1][1])) out[sig] = ks[0][0];
  }
  return out;
}
async function memLearn(env, items) {
  const d = await memRead(env, true); let changed = 0;
  for (const it of items.slice(0, 40)) {
    if (!it || !sigOk(it.s) || !AICORE.KINDS.includes(it.k)) continue;
    const v = d[it.s] || (d[it.s] = {});
    if ((v[it.k] || 0) >= 20) continue;   // 十分に票が集まったものは書き込みを省く(KVの書き込み回数の節約)
    v[it.k] = (v[it.k] || 0) + 1; changed++;
  }
  if (!changed) return 0;
  const keys = Object.keys(d);
  if (keys.length > MEM_MAX) {   // 多すぎるときは票の少ないものから捨てる
    keys.sort((a, b) => Object.values(d[a]).reduce((x, y) => x + y, 0) - Object.values(d[b]).reduce((x, y) => x + y, 0)).slice(0, keys.length - MEM_MAX).forEach(k => delete d[k]);
  }
  await env.KV.put(MEM_KEY, JSON.stringify(d)); memCache = d; memAt = Date.now();
  return changed;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    const who = whoIs(env, req.headers.get("x-token"));
    if (!who) return json({ error: "auth" }, 401);
    const raw = await req.text();
    if (raw.length > MAX_BODY) return json({ error: "too_large" }, 413);
    let b; try { b = JSON.parse(raw); } catch (e) { return json({ error: "json" }, 400); }
    const path = new URL(req.url).pathname.replace(/\/+$/, "");
    if (path === "/memory" || path === "/learn") {
      if (!env.KV) return json({ error: "no_kv" }, 501);
      try {
        if (path === "/memory") return json({ mem: memResolve(await memRead(env, false)) });
        return json({ added: await memLearn(env, Array.isArray(b.items) ? b.items : []) });
      } catch (e) { return json({ error: "kv" }, 500); }
    }
    if (path !== "/ping" && !env.GEMINI_API_KEY) return json({ error: "no_key" }, 500);
    const call = (p, sch) => gemini(env, p, sch);
    const fn = { "/classify": b => AICORE.classify(call, b), "/judge": b => AICORE.judge(call, b), "/intro": b => AICORE.intro(call, b), "/choose": b => AICORE.choose(call, b), "/company": b => AICORE.company(call, b), "/websearch": b => AICORE.websearch(p => geminiSearch(env, p), b), "/ping": async () => ({ ok: true, who, memory: !!env.KV, ai: !!env.GEMINI_API_KEY }) }[path];
    if (!fn) return json({ error: "not_found" }, 404);
    if (path !== "/ping" && !(await underLimit(env, who))) return json({ error: "limit" }, 429);
    try { return json(await fn(b)); } catch (e) { return json({ error: "upstream" }, 502); }
  },
};
