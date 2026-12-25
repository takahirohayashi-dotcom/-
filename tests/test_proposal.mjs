// 相手に合わせた一文(AICORE.intro に種類ごとの例文を渡したとき)の検証。使い方: node tests/test_proposal.mjs
import fs from "node:fs";
const rd = f => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const A = new Function(rd("lib/aicore.js") + ";return AICORE;")(), cases = JSON.parse(rd("team_cases.json")), shared = JSON.parse(rd("team_types.json"));
// 後ろに〇〇がある例文(後ろもAIが書く形)。共通の例文は後ろが決まった文なので、最後にまとめて確かめる
const FREE = [["展示会に出展する会社", "貴社の工作機械展へのご出展"], ["ポップアップ・新商品PRをしている会社", "貴社の新商品「ぱちぱちグミ」"], ["商業施設・店舗", "貴社の「みなとテラス」"], ["協賛・スポンサーをしている会社", "貴社が大阪マラソン2027のオフィシャルスポンサーを務められていると"], ["会社全般", "貴社の「ソラノマ」"]].map(([n, h]) => ({ n, w: "", x: h + (/と$/.test(h) ? "" : "を") + "拝見しました。〇〇でしたら、お力になれることがあるのではと思い、ご連絡いたしました。弊社では〔事例〕などを手がけております。" }));
const types = FREE;
// 前の共通の例文(場面・想像を書く形)。保存したままの人がいても、おおまかな形に直して使われることを確かめる
const OLD = [
 {
  "n": "展示会に出展する会社",
  "w": "展示会・見本市にブースを出している、または出す予定の会社",
  "x": "貴社の工作機械展へのご出展を拝見し、ブースの前に立つと加工中の機械の中をのぞき込んでいるように、削れていく金属が目の前いっぱいに広がったら、思わず足が止まりそうだなと勝手ながら想像しておりました。〔事例〕などを手がけており、近い形でお力になれるかもしれません。"
 },
 {
  "n": "ポップアップ・新商品PRをしている会社",
  "w": "ポップアップやPRイベントを開いている、または新商品を出した会社",
  "x": "貴社の新商品「ぱちぱちグミ」を拝見し、頭の上からグミがはじけて降ってくる中で写真を撮れる場所があったら、つい誰かに見せたくなりそうだなと勝手ながら想像しておりました。〔事例〕などを手がけており、何かご一緒できましたら嬉しく存じます。"
 },
 {
  "n": "商業施設・店舗",
  "w": "商業施設・百貨店・店舗・ショールームを運営している会社",
  "x": "貴社の「みなとテラス」を拝見し、エスカレーターを降りた先で、歩く人に合わせて壁の海がゆっくり波打つ場所があったら、つい待ち合わせに使いたくなりそうだなと想像しておりました。〔事例〕などを手がけており、近い形でお力になれるかもしれません。"
 },
 {
  "n": "協賛・スポンサーをしている会社",
  "w": "イベント・スポーツ大会・地域活動などに協賛している会社",
  "x": "大阪マラソン2027のオフィシャルスポンサーとして大会を支えられているお取り組みを拝見し、地域に根ざしたイベントへの協賛姿勢に惹かれ、ご連絡いたしました。"
 },
 {
  "n": "会社全般",
  "w": "ほかの種類に当てはまらない会社",
  "x": "貴社の工作機械展へのご出展を拝見させていただき、弊社が〔事例〕で手がけた演出を活かして、来場された方が加工中の機械の中に立っているような景色に囲まれ、金属が削れていく瞬間を間近に眺められるブースをご提案できないかと思い、ご連絡いたしました。"
 }
];
const Y = new Date().getFullYear(), N = Y + 1;
const b = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤「ゆらぎの湯」シリーズを製造", facts: [`東京インターナショナル・ギフト・ショー春${N}に出展します`, "ゆらぎの湯 新発売 森の香り", `湯の町マラソン${Y}のオフィシャルスポンサーを務めました`], cases, types, type: 0, note: "" };
let bad = 0; const ok = (c, n) => { console.log((c ? "OK  " : "NG  ") + n); if (!c) bad++; };
// ng: 見直し役の答え("err"なら失敗)
async function run(outs, extra, ng) { const prompts = [], checks = []; let i = 0, j = 0; const r = await A.intro(async p => {
  if (/校閲/.test(p)) { checks.push(p); const v = ng ? ng[Math.min(j++, ng.length - 1)] : []; if (v === "err") throw new Error("x"); return { ng: v }; }
  prompts.push(p); return Object.assign({}, outs[Math.min(i++, outs.length - 1)]); }, Object.assign({}, b, extra || {})); return { r, prompts, checks }; }
const T1 = `貴社の東京インターナショナル・ギフト・ショー春${N}へのご出展を拝見し、`, T2 = "展示会のブースや、商品のPRイベントでしたら、お力になれることがあるのではと思い、ご連絡いたしました。";
const good = { type: 0, fact: `東京インターナショナル・ギフト・ショー春${N}に出展`, kind: "expo", case: 0, intro: T1 + T2 };
const tail = "弊社では東京ゲームショウ2026のセガ/アトラス様ブースなどを手がけております。";
let x = await run([good]);
ok(x.r.intro === T1 + T2 + tail, "事例の文は、登録した名前を差し込むだけ(AIは書かない)");
ok(JSON.stringify(x.r.seg) === JSON.stringify([["f", T1], ["g", T2], ["c", tail]]), "事実・提案・事例に色分けできる");
ok(x.r.checked && x.checks.length === 1 && x.r.at === 0 && x.r.line === b.facts[0], "見直し済みで、出典の行が分かる");
ok(!x.prompts[0].includes("手がけて") && x.prompts[0].includes("弊社の事例・実績は書かない"), "AIへの例文から、事例の文を外している");
ok(!/5面LED|横7m/.test(x.r.intro), "事例の細かい説明は入らない");
const t = async (name, ch, re, extra) => { const o = Object.assign({}, good, ch); const y = await run([o, o, o], extra); ok(y.r.intro === "" && re.test(y.prompts[1] || "") && !!y.r.rejected, name + " は使わない → " + (y.prompts[1] || "").split("作り直してください: ").pop().slice(0, 60)); };
await t("事実の部分に、資料に無い飾り(高精度な)", { intro: "貴社の高精度な技術で知られる東京インターナショナル・ギフト・ショー春" + N + "へのご出展を拝見し、" + T2 }, /資料に無い言葉/);
await t("事実の部分に、資料に無い説明(老舗)", { intro: "老舗の貴社の" + T1.slice(3) + T2 }, /資料に無い言葉\(老舗/);
await t("資料に無いリニューアル", { intro: T1.replace("へのご出展", "でのリニューアル") + T2 }, /資料に無い言葉\(リニューアル/);
await t("言い換えたfact", { fact: "ギフトショーに初出展" }, /factが資料に/);
await t("2つの行をつなげたfact", { fact: `春${N}に出展します ゆらぎの湯` }, /factが資料に/);
await t("AIが事例を書いた", { intro: T1 + T2 + "弊社では横7mの大型LEDをお手伝いしました。" }, /事例や実績は書かない/);
await t("AIが事例の名前を書いた", { intro: T1 + T2.replace("展示会の", "阪急うめだ本店のような展示会の") }, /事例や実績は書かない/);
await t("無い数字", { intro: T1 + T2.replace("お力に", "滞在時間を2倍にするお力に") }, /無い数字\(2倍/);
await t("無い催し", { intro: T1 + T2.replace("PRイベント", "東京ビューティーフェア") }, /無い催し/);
await t("無い商品名", { intro: T1 + T2.replace("商品の", "「きらめきの湯」の") }, /資料に無い名前/);
await t("効果の約束", { intro: T1 + T2.replace("お力に", "必ずお力に") }, /約束/);
await t("伏せ字のまま", { intro: T1 + T2.replace("展示会", "〇〇") }, /伏せ字/);
await t("例文の催しが残った文", { intro: T1 + T2.replace("展示会の", "工作機械展の") }, /残っています|無い催し/);
// 時期
await t("終わった催しを、これからのように", { fact: `SPORTEC ${Y}`, intro: `貴社がSPORTEC ${Y}にご出展されると拝見し、` + T2 }, /すでに終わった催し/, { note: `SPORTEC ${Y}(${Y - 1}年7月)に出展` });
await t("これからの催しを、終わったように", { intro: T1.replace("へのご出展を", "にご出展されたのを") + T2 }, /これからの催し/);
x = await run([Object.assign({}, good, { fact: `SPORTEC ${Y}`, intro: `貴社のSPORTEC ${Y}へのご出展を拝見し、` + T2 })], { note: `SPORTEC ${Y}(${Y - 1}年7月)に出展` }); ok(x.r.at === "note" && x.prompts[0].includes("すでに終わった催し】"), "リストの「きっかけ」を使える。終わった催しだとAIに伝える");
// 見直し役
x = await run([good], {}, [["商品のPRイベント"], []]); ok(x.r.intro && x.prompts.length === 2 && /事実のように書いています/.test(x.prompts[1]), "見直しで指摘されたら書き直す");
x = await run([good], {}, [["商品のPRイベント"]]); ok(x.r.intro === "" && x.r.rejected, "直らなければ使わない(空欄にする)");
x = await run([good], {}, [["この文には無い言葉"]]); ok(x.r.intro !== "", "文に無い指摘は無視する");
x = await run([good], {}, ["err"]); ok(x.r.intro !== "" && x.r.checked === false, "見直しに失敗したら「見直していない」と分かる");
// 協賛・おまかせ
const SP = [{ n: "協賛をしている会社", w: "", x: "大阪マラソン2027のオフィシャルスポンサーとして大会を支えられているお取り組みを拝見し、その姿勢に惹かれ、ご連絡いたしました。" }];
const sp = { type: 3, fact: `湯の町マラソン${Y}のオフィシャルスポンサー`, kind: "sponsor", case: -1, intro: `湯の町マラソン${Y}のオフィシャルスポンサーを務められたことを拝見し、大会を支えられているお取り組みに惹かれ、ご連絡いたしました。` };
x = await run([Object.assign({}, sp, { type: 0 })], { type: 0, types: SP }); ok(x.r.intro === sp.intro.replace("大会を支えられているお取り組み", "その姿勢") && x.r.case === "" && !x.r.seg.some(q => q[0] === "c"), "事例に触れない例文なら、事例なしの短い文になる");
x = await run([Object.assign({}, sp, { intro: sp.intro.replace("湯の町", "大阪マラソン2027や湯の町"), type: 0 })], { type: 0, types: SP }); ok(x.r.intro === "", "例文の「大阪マラソン2027」が残った文は使わない");
x = await run([sp], { type: -1, facts: [`湯の町マラソン${Y}のオフィシャルスポンサーを務めました`] }); ok(x.r.typeName === types[3].n && types.every(q => x.prompts[0].includes(q.x.slice(0, 40))), "おまかせなら、全部の例文からAIが種類を選ぶ");
x = await run([Object.assign({}, good, { type: 9 })], { type: -1 }); ok(x.r.intro === "", "無い種類の番号は使わない");
x = await run([{ type: 0, fact: "", kind: "none", case: -1, intro: "" }]); ok(x.r.intro === "" && x.prompts.length === 1, "使える事実が無ければ空");
// 事例の扱い
for (let i = 0; i < cases.length; i++) { x = await run([Object.assign({}, good, { case: i })]); ok(x.r.intro.includes(cases[i].split("：")[0] + "などを手がけて") && !x.r.intro.includes(cases[i].split("：")[1]), "事例" + i + ": " + x.r.seg.at(-1)[1].slice(0, 44)); }
x = await run([Object.assign({}, good, { case: 0 })], { company: "株式会社セガ" }); ok(!x.r.intro.includes("セガ"), "相手が事例の会社なら、その事例は使わない");
x = await run([Object.assign({}, good, { case: 99 })]); ok(x.r.intro.includes("東京ゲームショウ2026"), "番号が変でも、登録した事例から選ぶ");
x = await run([good], { cases: [] }); ok(x.r.intro === T1 + T2, "自社の事例が空なら、事例の文は付けない");
// 例文の書き方いろいろ
const my = q => [{ n: "自分の型", w: "", x: q }];
x = await run([Object.assign({}, good, { intro: T1 + T2 })], { types: my("貴社の〇〇を拝見し、〇〇でお力になれることがあるのではと思い、ご連絡いたしました。以前、阪急うめだ本店様の空間をお手伝いしました。") }); ok(x.r.intro === T1 + T2 + "以前、阪急うめだ本店様の空間をお手伝いしました。", "事例を直接書いた例文は、その文を一字一句そのまま付ける");
const tk = `貴社の東京インターナショナル・ギフト・ショー春${N}へのご出展でしたら、弊社に〔事例〕の事例がありますので、商品のPRイベントといった施策ができます。`;
x = await run([Object.assign({}, good, { intro: tk })], { types: my("貴社の〇〇でしたら、弊社に〔事例〕の事例がありますので、〇〇といった施策ができます。") }); ok(x.r.intro === tk.replace("〔事例〕", cases[0].split("：")[0]) && x.prompts.length === 1, "1文の中の〔事例〕にも、名前だけを差し込む");
x = await run([Object.assign({}, good, { intro: tk.replace("〔事例〕", "有名店") })], { types: my("貴社の〇〇でしたら、弊社に〔事例〕の事例がありますので、〇〇といった施策ができます。") }); ok(x.r.intro === "", "〔事例〕を勝手に書き換えた文は使わない");
x = await run([good], { types: my("〔事例〕などを手がけております。貴社の〇〇を拝見し、〇〇でお力になれることがあるのではと思い、ご連絡いたしました。") }); ok(x.r.intro.startsWith("東京ゲームショウ2026のセガ/アトラス様ブースなどを手がけております。貴社の"), "事例の文が先頭の例文は、先頭に付ける");
// 口調・手直しのお手本
{ const off = Object.assign({}, good, { intro: T1.replace("を拝見し、", "でしたら、") + "商品のPRイベントといった施策ができます。" });
  x = await run([off, good]); ok(x.r.intro.startsWith(T1) && /偉そう/.test(x.prompts[1]), "例文より偉そうな口調なら作り直させる"); }
x = await run([good], { examples: [{ x: "〇〇を拝見し、まずは情報交換だけでもと思いました。横7mのLEDをお手伝いしました。", k: types[0].n }, { x: "〇〇を拝見し、こんなことができたらと想像しておりました。", k: types[0].n }, { x: "別の種類で直した文です。使われないはず。", k: types[3].n }] }); ok(x.prompts[0].includes("まずは情報交換だけでも") && !/使われないはず|横7m|こんなことができたら/.test(x.prompts[0].split("利用者が直した文")[1]) && !/使われないはず|横7m/.test(x.prompts[0]), "手直しのお手本は、同じ種類だけ・事例の文を除いて使う");
// ---- 実際に「意味がわからない」と言われた例(農業のカーボンクレジットの会社 × 5面LEDの事例)
{
  const F = { company: "株式会社サンプル農産", title: "株式会社サンプル農産", text: "農業由来のカーボンクレジットの生成・販売", facts: ["「エコプロ EARTH」に出展します"], type: 0 };
  const EX = "貴社の〇〇へのご出展を拝見させていただき、弊社が〇〇で手がけた〇〇の演出を活かし、〇〇といった施策をご提案できないかと思い連絡しました。", H = "貴社の「エコプロ EARTH」へのご出展を拝見させていただき、弊社が〔事例〕で手がけた";
  const base = { type: 0, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 0 }, T = my(EX);
  const g = Object.assign({}, base, { intro: H + "演出を活かし、貴社サービスのプロモーションや集客イベントといった施策をご提案できないかと思い連絡しました。" });
  const w = Object.assign({}, base, { intro: H + "演出を活かし、来場者が農業由来のカーボンクレジットの取り組みを体験できる施策をご提案できないかと思い連絡しました。" });
  x = await run([w, g], Object.assign({ types: T }, F)); ok(x.r.intro.includes("集客イベントといった施策") && /用途/.test(x.prompts[1].split("作り直してください").pop()), "「カーボンクレジットの取り組みを体験できる」は書き直させる");
  x = await run([w, w, w], Object.assign({ types: T }, F)); ok(x.r.intro === "" && x.r.rejected, "直らなければ使わない");
  x = await run([Object.assign({}, g, { intro: g.intro.replace("演出を活かし", "5面LEDで視界を包む演出を活かし") })], Object.assign({ types: T }, F)); ok(x.r.intro.includes("セガ/アトラス様ブースで手がけた演出を活かし") && !/5面/.test(x.r.intro), "事例の説明をAIが書き足しても、例文の決まった言葉に戻す");
  x = await run([Object.assign({}, g, { intro: g.intro.replace("貴社サービスの", "5面LEDで貴社サービスの") }), g], Object.assign({ types: T }, F)); ok(/機材の説明|無い数字/.test(x.prompts[1] || ""), "ほかの部分の機材の説明は書き直させる");
  x = await run([g], Object.assign({ types: T }, F)); ok(x.r.seg.some(q => q[0] === "c" && q[1].includes("弊社が東京ゲームショウ2026のセガ/アトラス様ブース")) && x.r.seg[0][0] === "f", "「弊社が〇〇で」と書いた例文でも、事例は登録名の差し込み(青)になる");
  x = await run([Object.assign({}, g, { case: 3 })], Object.assign({ types: my(EX.replace("弊社が〇〇で手がけた〇〇の", "弊社が東京ゲームショウ2026のセガ/アトラスブースで手がけた")) }, F)); ok(x.r.intro.includes("弊社が東京ゲームショウ2026のセガ/アトラス様ブースで手がけた") && !x.r.intro.includes("阪急"), "例文に事例の名前を書いていれば、その事例のまま変えない");
  const odd = async (outs, odds) => { const ps = []; let i = 0, j = 0; const r = await A.intro(async p => { if (/校閲/.test(p)) return { ng: [], odd: odds[Math.min(j++, odds.length - 1)] }; ps.push(p); return Object.assign({}, outs[Math.min(i++, outs.length - 1)]); }, Object.assign({}, b, { types: T }, F)); return { r, ps }; };
  x = await odd([g], ["前後がつながらない", ""]); ok(x.r.intro && /つながりがおかしい/.test(x.ps[1]), "見直しで「つながりがおかしい」なら書き直す");
  x = await odd([g], ["意味が通らない"]); ok(x.r.intro === "" && /つながり/.test(x.r.rejected), "直らなければ使わず、理由を出す");
  x = await odd([g], ["問題なし"]); ok(x.r.intro !== "" && x.ps.length === 1, "「問題なし」は問題にしない");
}
// ---- 実際に「厚かましすぎ」と言われた文(前の共通の例文にあった「〜があったら…と想像しておりました」)
{
  const F = { company: "株式会社サンプル農産", title: "株式会社サンプル農産", text: "農業由来のカーボンクレジットの生成・販売", facts: ["「エコプロ EARTH」に出展します"] }, BAN = /想像し|があったら|勝手ながら|景色|目の前|囲まれ/;
  const h = "貴社の「エコプロ EARTH」へのご出展を拝見し", e = "お力になれることがあるのではと思い、ご連絡いたしました。", f = { fact: "「エコプロ EARTH」に出展", kind: "expo", case: 0 };
  const ng = ["、こういうことができたらと想像しておりました。", "、一面の田んぼが広がる場所があったら、思わず足が止まりそうだなと勝手ながら想像しておりました。", "、ブースの真ん中に立っているような景色が目に浮かびました。"], g = h + "ました。展示会のブースや、サービスのPRイベントでしたら、" + e;
  for (let i = 0; i < OLD.length; i++) if (i !== 3) for (const q of [OLD, OLD.map(t => Object.assign({}, t, { x: t.x.replace("想像しておりました", "想像していました") }))]) {
    x = await run([Object.assign({ type: i, intro: h + ng[i % 3] }, f), Object.assign({ type: i, intro: g }, f)], Object.assign({}, F, { types: q, type: i }));
    const ex = (x.prompts[0].match(/例文: (.*)/) || [])[1] || ""; ok(!BAN.test(ex) && /拝見し、$/.test(ex) && x.prompts.length === 1 && new RegExp("^" + h + "、[^。]*づくりでお役に立てればと思い、ご連絡いたしました。弊社では東京ゲームショウ2026のセガ/アトラス様ブースなどを手がけております。$").test(x.r.intro), "古い例文「" + OLD[i].n + "」のままでも → " + x.r.intro.slice(22, 62) + "…");
  }
  for (const q of ng) { x = await run([Object.assign({ type: 0, intro: h + q }, f)], Object.assign({}, F, { types: FREE, type: 0 })); ok(x.r.intro === "" && x.prompts.length === 3, "使わない: " + h.slice(-3) + q); }
  x = await run([Object.assign({ type: 0, intro: g.replace("「エコプロ EARTH」", "「想像の森フェア」") }, f, { fact: "「想像の森フェア」に出展" })], Object.assign({}, F, { types: FREE, type: 0, facts: ["「想像の森フェア」に出展します"] })); ok(x.r.intro.includes("想像の森フェア"), "相手の催しの名前に「想像」があるだけなら使う");
  x = await run([Object.assign({ type: 0, intro: g }, f, { case: 3 })], Object.assign({}, F, { type: 0, types: my("貴社の〇〇を拝見し、弊社が東京ゲームショウ2026のセガ/アトラスブースで手がけた演出を活かし、〇〇のような景色に囲まれるブースをご提案できないかと思い連絡しました。") })); ok(x.r.intro.endsWith("弊社では東京ゲームショウ2026のセガ/アトラス様ブースなどを手がけております。"), "おおまかに直しても、例文に書いてある事例は変えない");
  ok(!shared.some(q => BAN.test(q.x)), "共通の例文に、想像や場面が無い");
  // 画面側: 手直ししていない古い例文は、今のものに自動で置き換わる
  const app = rd("app.js"), pick = re => app.match(re)[0] + "\n", seen = JSON.parse(rd("team_types_seen.json"));
  const fresh = new Function("window", pick(/^const cleanType.*$/m) + pick(/^function typeKey.*$/m) + pick(/^const TYPES0.*$/m) + pick(/^function typesFresh[\s\S]*?^}/m) + "return typesFresh;")({ __TYPES: shared, __TYPES_OLD: seen });
  ok(fresh(OLD) === null, "全部が手直しなしなら、会社共通のもの(今後も自動で新しくなる)に戻る");
  const mine = Object.assign({}, OLD[0], { x: OLD[0].x + "ぜひ。" }), add = { n: "自分の種類", w: "", x: "貴社の〇〇を拝見し、ご連絡いたしました。よろしくお願いします。" }, v = fresh([mine, OLD[1], add]), hn = shared.find(q => q.n.includes("主催")).n;
  ok(v.length === 4 && v[3].n === hn, "あとから増えた共通の種類(主催)は、自動で足す"); ok(!fresh([mine], shared.map(q => q.n)).some(q => q.n === hn), "一度見てから自分で消した種類は、戻さない");
  ok(v[0].x === mine.x && v[1].x === shared.find(q => q.n === OLD[1].n).x && v[2].x === add.x, "手直しした例文と、自分で足した種類は触らない");
}
// ---- 用途までにとどめる形(今の共通の例文)
{
  const F = { company: "株式会社サンプル農産", title: "株式会社サンプル農産", text: "農業由来のカーボンクレジットの生成・販売", facts: ["「エコプロ EARTH」に出展します"], types: FREE };
  const e = "お力になれることがあるのではと思い、ご連絡いたしました。", g = { type: 0, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 0, intro: "貴社の「エコプロ EARTH」へのご出展を拝見し、今後の展示会ブースの演出や、貴社サービスのプロモーションなどで" + e };
  x = await run([g], Object.assign({}, F, { type: 0 })); ok(x.r.intro === g.intro + "弊社では東京ゲームショウ2026のセガ/アトラス様ブースなどを手がけております。" && x.prompts.length === 1, "用途まで: " + x.r.intro);
  ok(x.prompts[0].includes("具体的な案・場面・来場者の体験の描写は書かない"), "場面を書かせる指示は出さない"); ok(cases.every(q => !x.prompts[0].includes(q.split("：")[1].slice(0, 12))), "事例の説明(社内用のメモ)はAIに渡さない");
  x = await run([Object.assign({}, g, { intro: "貴社の「エコプロ EARTH」へのご出展を拝見し、一面の田んぼの景色に囲まれるブースなどで" + e }), g], Object.assign({}, F, { type: 0 })); ok(x.r.intro.startsWith(g.intro) && /具体的すぎます/.test(x.prompts[1]), "場面まで書いたら、おおまかに書き直させる");
  for (const [i, t2] of [[1, "貴社の「エコプロ EARTH」へのご出展を拝見し、サービスのプロモーションやポップアップイベントなどで"], [2, "貴社の「エコプロ EARTH」へのご出展を拝見し、会場の空間演出や集客イベントなどで"], [4, "貴社の「エコプロ EARTH」へのご出展を拝見し、貴社サービスのプロモーションや集客イベントなどで"]]) { x = await run([Object.assign({}, g, { type: i, intro: t2 + e })], Object.assign({}, F, { type: i })); ok(x.prompts.length === 1 && x.r.intro.startsWith(t2), "共通の種類「" + FREE[i].n + "」"); }
  await t("用途までの形でも、資料に無い飾り", Object.assign({}, g, { intro: g.intro.replace("貴社の", "業界最大手の貴社の") }), /資料に無い言葉/, Object.assign({}, F, { type: 0 }));
}
// ---- 実際に「どんな体験やねん」と言われた文(指示の見本と、事例の説明を写していた)
{
  const F = { company: "株式会社サンプル農産", title: "株式会社サンプル農産", text: "農業由来のカーボンクレジットの生成・販売", facts: ["「エコプロ EARTH」に出展します"], type: 0, types: my("貴社の〇〇を拝見させていただき、弊社が〇〇で手がけた〇〇の演出を活かし、〇〇できる施策をご提案できないかと思い連絡しました。") };
  const o = { type: 0, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 6 }, S = "弊社が〔事例〕で手がけた";
  const ng = Object.assign({}, o, { intro: "貴社のエコプロ EARTHを拝見させていただき、" + S + "一面の田んぼの真ん中に立っているような景色を活かし、来場者が自分で選びながら進み、選ぶたびに目の前の場面が変わる体験をできる施策をご提案できないかと思い連絡しました。" });
  const g = Object.assign({}, o, { intro: "貴社の「エコプロ EARTH」へのご出展を拝見させていただき、" + S + "演出を活かし、貴社サービスのプロモーションや集客イベントといった施策をご提案できないかと思い連絡しました。" });
  x = await run([ng, ng, ng], F); ok(x.r.intro === "" && x.prompts.length === 3, "その文は使わない → " + x.r.rejected);
  x = await run([ng, g], F); ok(x.r.intro === g.intro.replace("〔事例〕", "体験型展示「思考実験展」"), "書き直し後: " + x.r.intro);
  ok(!x.prompts[0].includes("田んぼ") && !x.prompts[0].includes("自分で選びながら"), "写される元(見本の田んぼ・事例の説明)を、AIに渡していない");
  ok(x.prompts[0].includes("で手がけた演出を活かし") && !x.prompts[0].includes("手がけた〇〇"), "事例の後ろの空欄は、決まった言葉にしてから渡す");
  x = await run([Object.assign({}, g, { intro: g.intro.replace("手がけた演出を", "手がけた田んぼの景色を") })], F); ok(x.r.intro.includes("で手がけた演出を活かし") && !/田んぼ/.test(x.r.intro), "「思考実験展で手がけた田んぼ」のような作り話は、プログラムが消す");
  x = await run([Object.assign({}, g, { intro: g.intro.replace("「エコプロ EARTH」へのご出展", "エコプロ EARTH") }), g], F); ok(/催しの名前だけ/.test(x.prompts[1] || ""), "「エコプロ EARTHを拝見」ではなく「へのご出展を拝見」にさせる");
}
// ---- 「〜を拝見しました。〜でしたら、お力になれることが…」の形(今の共通の例文)
{
  const F = { company: "株式会社サンプル農産", title: "株式会社サンプル農産", text: "農業由来のカーボンクレジットの生成・販売", facts: ["「エコプロ EARTH」に出展します"], types: FREE }, h = "貴社の「エコプロ EARTH」へのご出展を拝見しました。", e = "でしたら、お力になれることがあるのではと思い、ご連絡いたしました。";
  for (const [i, u] of [[0, "展示会のブースや、サービスのPRイベント"], [1, "サービスのプロモーションや、ポップアップイベント"], [2, "会場の空間演出や、集客のイベント"], [4, "サービスのプロモーションや、集客のイベント"]]) {
    x = await run([{ type: i, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 2, intro: h + u + e }], Object.assign({}, F, { type: i }));
    ok(x.prompts.length === 1 && x.r.intro === h + u + e + "弊社では渋谷PARCOでのMinecraft 15周年フォトブースなどを手がけております。", FREE[i].n + ": " + x.r.intro);
    if (!i) ok(x.r.seg.map(q => q[0]).join("") === "fgc" && x.r.seg[0][1] === h, "色分け: 事実は「拝見しました。」まで");
  }
  x = await run([{ type: 0, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 2, intro: h + "展示会のブース" + "でしたら、最適な施策をご提案できます。" }, { type: 0, fact: "「エコプロ EARTH」に出展", kind: "expo", case: 2, intro: h + "展示会のブース" + e }], Object.assign({}, F, { type: 0 })); ok(x.prompts.length === 2 && x.r.intro.includes("お力になれる"), "「でしたら」のあとが言い切りなら書き直させる");
}
// ---- 実際に「協賛ではないやろ」と言われた文(例文の後半「地域に根ざしたイベントへの協賛姿勢」を使い回していた)
{
  const src1 = ["湯の町FCとのグローバルメインスポンサー契約更新のお知らせ"], F = { company: "株式会社サンプル", title: "株式会社サンプル", text: "素材メーカー", facts: src1, types: FREE };
  const ng = "湯の町FCとのグローバルメインスポンサー契約更新のお知らせを拝見し、地域に根ざしたイベントへの協賛姿勢に惹かれ、ご連絡いたしました。", fct = { type: 3, fact: "湯の町FCとのグローバルメインスポンサー契約", kind: "sponsor", case: 5 };
  const g = "貴社が湯の町FCのグローバルメインスポンサーを務められていると拝見しました。スポンサー活動に合わせたイベントや、商品のプロモーションでしたら、お力になれることがあるのではと思い、ご連絡いたしました。";
  x = await run([Object.assign({}, fct, { intro: ng })], Object.assign({}, F, { type: 3, types: OLD })); ok(x.r.intro === "" && /「地域」は貴社の資料に/.test(x.prompts[1]), "前の例文のままでも、資料に無い「地域に根ざした」は使わない");
  x = await run([Object.assign({}, fct, { intro: ng }), Object.assign({}, fct, { intro: g })], Object.assign({}, F, { type: 3 })); ok(x.r.intro.startsWith(g), "書き直し後: " + x.r.intro);
  ok(!shared.some(q => /地域に根ざした|協賛姿勢/.test(q.x)), "共通の例文に、相手を決めつける言葉が無い");
  x = await run([Object.assign({}, fct, { intro: g })], Object.assign({}, F, { type: -1 })); ok(x.r.typeName === FREE[3].n, "ほかに話題が無ければ、おまかせでも協賛の種類を使う");
  x = await run([Object.assign({}, fct, { intro: g })], Object.assign({}, F, { type: -1, facts: src1.concat("CEATEC " + Y + "に出展します") })); ok(!x.prompts[0].includes("[type 3]") && x.r.intro === "", "出展の情報があれば、おまかせでは協賛を選ばせない");
  x = await run([Object.assign({}, fct, { intro: g })], Object.assign({}, F, { type: -1, text: "素材メーカー 新商品 展示会情報", facts: src1.concat("新商品", "展示会・イベント情報") })); ok(x.r.typeName === FREE[3].n, "メニューの「新商品」「展示会情報」だけなら、協賛を外さない");
  x = await run([Object.assign({}, fct, { intro: g })], Object.assign({}, F, { type: 3, facts: src1.concat("CEATEC " + Y + "に出展します") })); ok(x.r.intro.startsWith(g), "自分で協賛の種類を選んだときは、そのまま使う");
}
// ---- 後ろが決まった文の例文(今の共通の例文): AIが書くのは「拝見し」までの事実だけ
{
  const F = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤「ゆらぎの湯」シリーズを製造 新商品 展示会情報", types: shared, cases }, ix = n => shared.findIndex(q => q.n.includes(n)), E = "でお役に立てればと思い、ご連絡いたしました。";
  const X = { expo: "来場された方が思わず足を止めるブースづくり" + E, host: "来場された方がつい参加したくなる企画づくり" + E, prod: "つい人に話したくなるPRイベントづくり" + E, spon: "来場された方の記憶に残るイベントづくり" + E, any: "その良さを体験で伝えるイベントづくり" + E };
  const go = async (n, facts, outs, extra) => run([].concat(outs).map(o => Object.assign({ type: n < 0 ? 0 : n, kind: "event", case: -1 }, o)), Object.assign({}, F, { type: n, facts }, extra || {}));
  const ev = "「エコプロ EARTH」に出展します", expo = { fact: "「エコプロ EARTH」に出展", intro: "「エコプロ EARTH」へのご出展を拝見し、" };
  const fes = `「湯けむりフェスタ${Y}」を開催します`, host = { fact: `「湯けむりフェスタ${Y}」を開催`, intro: `「湯けむりフェスタ${Y}」のご開催を拝見し、` };
  const spo = "湯の町FCとのスポンサー契約更新のお知らせ", spon = { fact: "湯の町FCとのスポンサー契約", intro: "湯の町FCのスポンサーをされていると拝見し、" };
  const pro = "新商品「森の香り」を発売しました", prod = { fact: "新商品「森の香り」", intro: "新商品「森の香り」を拝見し、" };
  for (const [n, f, o, t] of [["出展", ev, expo, X.expo], ["主催", fes, host, X.host], ["新商品", pro, prod, X.prod], ["協賛", spo, spon, X.spon], ["全般", ev, expo, X.any]]) {
    x = await go(ix(n), [f], o); ok(x.r.intro === o.intro + t && x.prompts.length === 1 && x.r.typeName === shared[ix(n)].n, x.r.typeName + ": " + x.r.intro);
    ok(x.r.seg.map(q => q[0]).join("") === "ft" && !x.prompts[0].includes(t), "  AIには後ろの文を書かせず、色分けも「事実+決まった文」になる");
  }
  x = await go(ix("出展"), [ev], { fact: expo.fact, intro: expo.intro + "一面の田んぼの景色で来場者を包む施策ができたらと想像しておりました。地域に根ざした最適なご提案ができます。" }); ok(x.r.intro === expo.intro + X.expo, "AIが後ろに何を書いても使わない");
  // 主催・協賛・出展の取り違え
  x = await go(ix("主催"), [spo], { fact: spon.fact, intro: "湯の町FCのご開催を拝見し、" }); ok(x.r.intro === "" && /貴社が開いた催しとは書かれていません|資料に無い言葉/.test(x.prompts[1]), "スポンサーをしているだけなのに「ご開催」とは書かせない");
  x = await go(ix("主催"), ["湯の町マラソンの開催にあたり、オフィシャルスポンサーとして協賛します"], [{ fact: "オフィシャルスポンサーとして協賛", intro: "湯の町マラソンのオフィシャルスポンサーをされていると拝見し、" }]); ok(x.r.intro.endsWith(X.spon) && x.r.typeName.includes("協賛"), "主催の種類を選んでいても、協賛しか無ければ協賛の文にする: " + x.r.intro);
  x = await go(ix("主催"), ["湯の町マラソンの開催にあたり、オフィシャルスポンサーとして協賛します"], [{ fact: "湯の町マラソンの開催", intro: "湯の町マラソンのご開催を拝見し、" }]); ok(!/ご開催/.test(x.r.intro), "協賛している大会を「ご開催」と書いた文は使わない");
  x = await go(ix("出展"), [pro], prod); ok(x.r.intro === prod.intro + X.prod && x.prompts.length === 1, "「出展する会社」を選んでいても、新商品しか無ければ新商品の文にする: " + x.r.intro);
  x = await go(ix("出展"), [pro, ev], [prod, expo]); ok(x.r.intro === expo.intro + X.expo && /種類.*に合う事実ではありません/.test(x.prompts[1]), "出展の事実があるなら、そちらで書き直させる");
  x = await go(ix("出展"), [pro], prod, { types: [shared[ix("出展")]] }); ok(x.r.intro === "" && /合う事実ではありません/.test(x.r.rejected), "合う種類が登録されていなければ、使わない");
  // リストの「きっかけ」
  x = await go(ix("主催"), [], { fact: "湯けむりフェスタ", intro: "「湯けむりフェスタ」のご開催を拝見し、" }, { note: "湯けむりフェスタを主催" }); ok(x.r.intro.endsWith(X.host) && x.r.at === "note", "リストの「〇〇を主催」から作れる: " + x.r.intro);
  // 話題に向かないお知らせ
  for (const [f, q] of [["会社説明会「湯けむりオープンデー」を開催します", "「湯けむりオープンデー」のご開催を拝見し、"], ["「ゆらぎの湯」自主回収のお知らせとお詫び", "「ゆらぎの湯」のお知らせを拝見し、"], ["第50回定時株主総会を開催しました", "定時株主総会のご開催を拝見し、"]]) { x = await go(ix("主催"), [f], { fact: f.slice(0, 18), intro: q }); ok(x.r.intro === "" && /話題に向かない/.test(x.prompts[1]), "話題にしない: " + f); }
  // おまかせ
  x = await go(-1, [spo, fes], Object.assign({ type: ix("主催") }, host)); ok(!x.prompts[0].includes("[type " + ix("協賛") + "]") && x.r.intro.endsWith(X.host), "自社の催しがあれば、おまかせでは協賛より優先する");
  x = await go(-1, ["湯の町マラソンの開催に協賛しました", spo], Object.assign({ type: ix("協賛") }, spon)); ok(x.r.intro.endsWith(X.spon), "協賛している大会の「開催」を、自社の催しと数えない");
  x = await go(-1, [spo, "会社説明会「湯けむりオープンデー」を開催します"], Object.assign({ type: ix("協賛") }, spon)); ok(x.r.intro.endsWith(X.spon), "会社説明会は、自社の催しに数えない");
  // 事実の部分の確認は、これまでと同じ
  for (const [q, re] of [["人気の「エコプロ EARTH」へのご出展を拝見し、", /資料に無い言葉|貴社の資料に書かれていません/], ["「エコプロ MOON」へのご出展を拝見し、", /資料に無い名前/], ["「エコプロ EARTH」を拝見し、", /催しの名前だけ|資料に無い/], ["「エコプロ EARTH」へのご出展、楽しみにしております。", /「〜を拝見し、」の形/]]) { x = await go(ix("出展"), [ev], { fact: expo.fact, intro: q }); ok((x.r.intro === "" && re.test(x.prompts[1])) , "使わない: " + q); }
  x = await run([Object.assign({ type: 0, kind: "expo", case: -1 }, expo)], Object.assign({}, F, { type: 0, facts: [ev] }), [["ご出展"], []]); ok(x.prompts.length === 2 && x.r.intro === expo.intro + X.expo, "AIの見直しで指摘されたら書き直す");
  // 自分の例文
  x = await go(0, [ev], Object.assign({}, expo, { case: 2 }), { types: my("〇〇へのご出展を拝見し、まずは情報交換だけでもと思い、ご連絡いたしました。弊社では〔事例〕などを手がけております。") }); ok(x.r.intro === expo.intro + "まずは情報交換だけでもと思い、ご連絡いたしました。弊社では渋谷PARCOでのMinecraft 15周年フォトブースなどを手がけております。", "自分の例文も、後ろは一字一句そのまま+事例は名前だけ");
  x = await go(0, [ev], Object.assign({}, expo, { case: 2 }), { types: my("〇〇へのご出展を拝見し、弊社が〔事例〕で得た経験を活かしてお役に立てればと思い、ご連絡いたしました。") }); ok(x.r.intro === expo.intro + "弊社が渋谷PARCOでのMinecraft 15周年フォトブースで得た経験を活かしてお役に立てればと思い、ご連絡いたしました。" && x.r.seg.some(q => q[0] === "c"), "後ろの文の途中に〔事例〕があっても、名前だけ入る");
  x = await run([sp], { type: 0, types: my("大阪マラソン2027のオフィシャルスポンサーとして大会を支えられているお取り組みを拝見し、地域に根ざしたイベントへの協賛姿勢に惹かれ、ご連絡いたしました。") }); ok(x.r.intro === sp.intro, "後ろに相手を決めつける言葉がある例文は、そのまま付けずAIに書き直させる");
  ok(shared.every(q => !/[〇○◯]{2}|でしたら/.test(q.x) && q.x.length <= 75), "共通の例文は、どれも短い(75字以内)");
}
// ---- 実際に「なんやこれ」と言われた文(サイトの見出し「新製品情報」+「PRODUCTS」を、商品名と取り違えた)
{
  const F = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤を製造 新製品情報 PRODUCTS イベント情報", types: shared, cases }, ix = n => shared.findIndex(q => q.n.includes(n));
  const go = (n, facts, o, extra) => run([].concat(o).map(q => Object.assign({ type: n < 0 ? 0 : n, kind: "product", case: -1 }, q)), Object.assign({}, F, { type: n, facts }, extra || {}));
  const labels = ["新製品情報PRODUCTS", "新製品情報 PRODUCTS", "NEW PRODUCTS 新製品", "製品・サービス情報", "イベント・展示会情報 EVENT", "新商品のご案内はこちら", "最新のお知らせ一覧 NEWS", "おすすめ商品ピックアップ", "キャンペーン情報 CAMPAIGN", "商品ラインナップ LINE UP", "冷凍食品の新製品情報", "業務用新商品一覧 PRODUCTS", "2026年 新製品情報を更新しました", "展示会・イベント出展情報 EXHIBITION", "新商品・期間限定商品", "オフィシャルスポンサー", "プロモーション PROMOTION EVENTS"];
  const reals = ["新商品「森の香り」を発売しました", "2026.12.01 東京インターナショナル・ギフト・ショー春2027に出展します", "CEATEC 2026 出展のご案内", "FOODEX JAPAN 2027 出展情報", "湯の町FCとのスポンサー契約更新のお知らせ", "「ぽかぽか」新発売のお知らせ", "新製品 KX-200シリーズを発売", "湯けむりフェスタ2026を開催しました", "新商品展示会を開催しました", "塩こうじ鍋つゆ 新発売", "原宿にポップアップストアをオープン", "「新商品まつり」を開催します"];
  for (const l of labels) ok(A.isLabel(l), "見出しとして捨てる: " + l);
  for (const l of reals) ok(!A.isLabel(l), "お知らせとして残す: " + l);
  const ng = { fact: "新製品情報PRODUCTS", intro: "新製品情報PRODUCTSを拝見し、" }, g = { fact: "新商品「森の香り」", intro: "新商品「森の香り」を拝見し、" };
  x = await go(ix("新商品"), ["新製品情報PRODUCTS"], ng); ok(x.r.intro === "" && x.r.rejected && !/facts":\["新製品情報/.test(x.prompts[0]), "「新製品情報PRODUCTSを拝見し」は使わない(理由: " + x.r.rejected + ")");
  x = await go(ix("新商品"), ["新製品情報PRODUCTS", "新商品「森の香り」を発売しました"], [ng, g]); ok(x.r.intro === "新商品「森の香り」を拝見し、つい人に話したくなるPRイベントづくりでお役に立てればと思い、ご連絡いたしました。", "本物の商品名があれば、そちらで書き直す: " + x.r.intro.slice(0, 16));
  for (const [n, f, intro] of [["新商品", "新製品情報", "新製品情報を拝見し、"], ["新商品", "新製品", "貴社の新製品を拝見し、"], ["新商品", "PRODUCTS", "新製品PRODUCTSを拝見し、"], ["全般", "イベント情報", "イベント情報を拝見し、"], ["出展", "イベント情報", "展示会へのご出展を拝見し、"]]) { x = await go(ix(n), ["新商品「森の香り」を発売しました"], { fact: f, intro }); ok(x.r.intro === "" , "使わない: " + intro + "(" + x.r.rejected.slice(0, 40) + ")"); }
  x = await go(ix("新商品"), ["新商品「森の香り」を発売しました 新製品情報"], { fact: "新商品「森の香り」", intro: "新製品情報「森の香り」を拝見し、" }); ok(x.r.intro === "" && /見出しの言葉/.test(x.prompts[1]), "名前があっても、見出しの言葉が混ざった文は書き直させる");
  for (const [n, f, fact, intro] of [["出展", "CEATEC 2026 出展のご案内", "CEATEC 2026 出展", "CEATEC 2026へのご出展を拝見し、"], ["新商品", "新製品 KX-200シリーズを発売", "新製品 KX-200シリーズ", "新製品「KX-200シリーズ」を拝見し、"], ["新商品", "「ぽかぽか」新発売のお知らせ", "「ぽかぽか」新発売", "新発売の「ぽかぽか」を拝見し、"], ["主催", "新商品展示会を開催しました", "新商品展示会を開催", "新商品展示会のご開催を拝見し、"], ["協賛", "湯の町FCとのスポンサー契約更新のお知らせ", "湯の町FCとのスポンサー契約", "湯の町FCとのスポンサー契約更新のお知らせを拝見し、"]]) { x = await go(ix(n), [f], { fact, intro, kind: n === "出展" ? "expo" : "event" }); ok(x.r.intro.startsWith(intro), "本物は今まで通り使う: " + intro + (x.r.rejected || "")); }
}
process.exit(bad ? 1 : 0);
