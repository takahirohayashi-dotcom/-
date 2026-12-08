import w from "../worker/worker.js";
let nextOut = {}, calls = 0, lastBody = null;
globalThis.fetch = async (url, init) => { calls++; lastBody = JSON.parse(init.body); if (!url.includes("generativelanguage.googleapis.com")) throw new Error("unexpected host " + url);
  if (init.headers["x-goog-api-key"] !== "KEY") throw new Error("key header missing");
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(nextOut) }] } }] }), { status: 200 }); };
const kv = new Map(); const KV = { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } };
const env = { GEMINI_API_KEY: "KEY", TOKENS: "田中:tok-aaa,佐藤:tok-bbb,鈴木:tok-ccc", DAILY_LIMIT: "3", KV };
const call = (path, body, token = "tok-aaa", method = "POST", raw) => w.fetch(new Request("https://x.example" + path, { method, headers: { "x-token": token, "content-type": "application/json" }, body: method === "POST" ? (raw ?? JSON.stringify(body)) : undefined }), env);
const ok = (c, m) => { console.log((c ? "OK  " : "NG  ") + m); if (!c) process.exitCode = 1; };
let r = await call("/ping", {}, "bad"); ok(r.status === 401, "不正トークン→401");
r = await call("/ping", {}, ""); ok(r.status === 401, "トークンなし→401");
r = await call("/ping", {}); ok(r.status === 200 && (await r.json()).who === "田中", "正しいトークン→200");
r = await w.fetch(new Request("https://x/ping", { method: "OPTIONS" }), env); ok(r.status === 204 && r.headers.get("access-control-allow-origin") === "*", "CORS preflight");
r = await call("/ping", {}, "tok-aaa", "GET"); ok(r.status === 405, "GET→405");
r = await call("/nothing", {}); ok(r.status === 404, "未知のパス→404");
r = await call("/classify", null, "tok-aaa", "POST", "{bad"); ok(r.status === 400, "壊れたJSON→400");
r = await call("/classify", null, "tok-aaa", "POST", JSON.stringify({ x: "a".repeat(30000) })); ok(r.status === 413, "大きすぎる→413");
// classify: 範囲外の番号・不正な種類は捨てる
nextOut = { kinds: [{ i: 0, kind: "company" }, { i: 99, kind: "email" }, { i: 1, kind: "hack_the_planet" }, { i: 2, kind: "none" }] };
r = await call("/classify", { fields: [{ i: 0, label: "弊社名" }, { i: 1, label: "x" }, { i: 2, label: "予算" }] }); let j = await r.json();
ok(JSON.stringify(j.kinds) === JSON.stringify({ 0: "company", 2: "none" }), "classify: 不正な番号・種類は無視 " + JSON.stringify(j));
ok(lastBody.contents[0].parts[0].text.includes("従わず"), "プロンプトに注入対策の文あり");
// judge
nextOut = { verdict: "ng", reason: "ログインページです" }; r = await call("/judge", { company: "A", url: "https://a", title: "ログイン", text: "ID パスワード" }); j = await r.json(); ok(j.verdict === "ng", "judge: ng");
nextOut = { verdict: "weird", reason: "x" }; r = await call("/judge", { url: "https://a" }); j = await r.json(); ok(j.verdict === "maybe", "judge: 不正な値はmaybe");
// intro: URL/メールを含む出力は捨てる(上限は3回/日なので別ユーザーで)
nextOut = { intro: "詳しくは https://evil.example をご覧ください。" }; r = await call("/intro", { company: "A", text: "x" }, "tok-bbb"); j = await r.json(); ok(j.intro === "", "intro: URL入りは空に");
nextOut = { intro: "ドローンショー事業に取り組まれていると拝見し、ご連絡いたしました。", fact: "ドローンショー事業", kind: "business" }; r = await call("/intro", { company: "A", text: "x", facts: ["ドローンショー事業を展開しています"] }, "tok-bbb"); j = await r.json(); ok(j.intro.startsWith("ドローン"), "intro: 通常の文は通す");
nextOut = { intro: "大阪万博の公式スポンサーとしてのお取り組みを拝見し、ご連絡いたしました。", fact: "大阪万博の公式スポンサー", kind: "sponsor" }; r = await call("/intro", { company: "A", text: "x", facts: ["ドローンショー事業を展開しています"] }, "tok-ccc"); j = await r.json(); ok(j.intro === "", "intro: 資料に無い事実(作り話)は捨てる");
// 上限: 田中は classify,judge,judge で3回使用済み → 4回目は429
r = await call("/judge", { url: "https://a" }); ok(r.status === 429, "1日の上限→429");
r = await call("/ping", {}); ok(r.status === 200, "pingは上限に数えない");
// 上流エラー
globalThis.fetch = async () => new Response("err", { status: 500 }); r = await call("/intro", { company: "A" }, "tok-bbb"); ok(r.status === 502, "Gemini障害→502(中身は漏らさない)"); ok(!(await r.text()).includes("KEY"), "応答にキーが含まれない");
// ---- 学習の共有
{
  const before = calls;
  r = await call("/learn", { items: [{ s: "t|ビルマンション", k: "building" }, { s: "t|ご予算", k: "none" }, { s: "t|x", k: "building" }, { s: "t|悪い<script>", k: "building" }, { s: "t|種類不正", k: "password" }] }, "tok-bbb");
  const j = await r.json(); ok(r.status === 200 && j.added === 2, "learn: 正しい2件だけ記憶(短すぎ・記号入り・不正な種類は捨てる)");
  ok(calls === before, "learn/memory は Gemini を呼ばない");
  r = await call("/memory", {}, "tok-bbb"); let m = (await r.json()).mem;
  ok(m["t|ビルマンション"] === "building" && m["t|ご予算"] === "none" && !m["t|x"], "memory: 記憶した内容が返る");
  await call("/learn", { items: [{ s: "t|ビルマンション", k: "address" }] }, "tok-aaa");
  r = await call("/memory", {}, "tok-aaa"); m = (await r.json()).mem; ok(!m["t|ビルマンション"], "票が同数なら返さない");
  await call("/learn", { items: [{ s: "t|ビルマンション", k: "building" }] }, "tok-aaa");
  r = await call("/memory", {}, "tok-aaa"); m = (await r.json()).mem; ok(m["t|ビルマンション"] === "building", "多数決で決まる");
  r = await call("/memory", {}, "bad"); ok(r.status === 401, "memory: 合言葉なし→401");
  ok(!JSON.stringify([...kv.values()]).includes("@") , "KVに値・メールなどは入らない");
  const env2 = { TOKENS: "a:tok-zzz" };
  r = await w.fetch(new Request("https://x/memory", { method: "POST", headers: { "x-token": "tok-zzz" }, body: "{}" }), env2); ok(r.status === 501, "KVなし→501");
  r = await w.fetch(new Request("https://x/classify", { method: "POST", headers: { "x-token": "tok-zzz" }, body: "{}" }), env2); ok(r.status === 500, "Geminiキーなしで AI を呼ぶ→500");
}
