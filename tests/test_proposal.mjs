// 相手に合わせた一文(AICORE.intro に種類ごとの例文を渡したとき)の検証。使い方: node tests/test_proposal.mjs
import fs from "node:fs";
const rd = f => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");
const A = new Function(rd("lib/aicore.js") + ";return AICORE;")(), cases = JSON.parse(rd("team_cases.json")), types = JSON.parse(rd("team_types.json"));
const b = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤「ゆらぎの湯」シリーズを製造", facts: ["東京インターナショナル・ギフト・ショー春2027に出展します", "ゆらぎの湯 新発売 森の香り", "湯の町マラソン2026のオフィシャルスポンサーを務めました"], cases, types, type: 0, note: "" };
let bad = 0; const ok = (c, n) => { console.log((c ? "OK  " : "NG  ") + n); if (!c) bad++; };
async function run(outs, extra) { const prompts = []; let i = 0; const r = await A.intro(async p => { prompts.push(p); return outs[Math.min(i++, outs.length - 1)]; }, Object.assign({}, b, extra || {})); return { r, prompts }; }
const good = { type: 0, fact: "東京インターナショナル・ギフト・ショー春2027に出展", kind: "expo", case: 0, intro: "貴社が東京インターナショナル・ギフト・ショー春2027にご出展されると拝見し、足もとから「ゆらぎの湯」の泡が立ちのぼり、森の中のお風呂に入っているような場所があったら、思わず長居してしまいそうだなと勝手ながら想像しておりました。東京ゲームショウ2026では、セガ/アトラス様のブースを映像で包み込む空間づくりをお手伝いしており、近い形でお力になれるかもしれません。" };
let x = await run([good]); ok(x.r.intro === good.intro && x.r.typeName === types[0].n && x.r.case.includes("東京ゲームショウ"), "例文に当てはめた文はそのまま通る"); ok(x.prompts.length === 1, "1回で済む");
ok(x.prompts[0].includes(types[0].x) && !x.prompts[0].includes(types[3].x), "種類を選んだら、その例文だけを渡す");
const t = async (name, ch, re) => { const o = Object.assign({}, good, ch); const y = await run([o, o, o]); ok(y.r.intro === "", name + " は使わない"); ok(re.test(y.prompts[1] || ""), "  理由を伝えて作り直させる"); };
await t("事例に無い成果", { intro: good.intro.replace("空間づくり", "3万人を動員した空間づくり") }, /無い数字|成果/);
await t("事例に無い数字", { intro: good.intro.replace("ような場所", "ような、滞在時間が2倍になる場所") }, /無い数字\(2倍/);
await t("資料に無い催し", { intro: good.intro.replace("にご出展", "や東京ビューティーフェアにご出展") }, /無い催し/);
await t("資料に無い事実", { fact: "全国に120店舗を展開" }, /factが資料に/);
await t("効果の約束", { intro: good.intro.replace("お力になれる", "必ずお力になれる") }, /約束/);
await t("例文が事例に触れているのに事例が無い", { intro: good.intro.split("東京ゲームショウ")[0] }, /事例の名前/);
await t("事例の番号ちがい", { case: 99 }, /番号/);
await t("伏せ字のまま", { intro: good.intro.replace("ゆらぎの湯", "〇〇") }, /伏せ字/);
await t("例文の催しが残った文", { intro: good.intro.replace("足もとから", "工作機械展のように足もとから") }, /残っています|無い催し/);
x = await run([Object.assign({}, good, { fact: "ゆらぎの湯 新発売", intro: "貴社の新商品「ゆらぎの湯」を拝見し、ぱちぱちグミのように泡がはじけて降ってくる場所があったら、つい誰かに見せたくなりそうだなと勝手ながら想像しておりました。以前、原宿「and ST」様のポップアップで、キャラクターの世界に入り込めるブースをお手伝いしたことがあり、何かご一緒できましたら嬉しく存じます。", case: 1 })], { type: 1 }); ok(x.r.intro === "" && /ぱちぱちグミ.*残って/.test(x.prompts[1]), "例文の商品名が残った文は使わない");
{ const o = Object.assign({}, good, { fact: "ゆらぎの湯 新発売", case: 3, intro: "貴社の新商品「ゆらぎの湯」を拝見し、手をかざすと湯気が立ちのぼって森が広がる場所があったら、つい誰かに見せたくなりそうだなと勝手ながら想像しておりました。阪急うめだ本店様で、人が近づくと動き出す映像の空間をお手伝いしたことがあり、何かご一緒できましたら嬉しく存じます。" }); x = await run([o], { type: 1 }); ok(x.r.intro === o.intro, "事例は相手に近いものへ入れ替えられる"); }
// 協賛の例文: 事例に触れていないので、事例なしで書く
const sp = { type: 3, fact: "湯の町マラソン2026のオフィシャルスポンサー", kind: "sponsor", case: -1, intro: "湯の町マラソン2026のオフィシャルスポンサーとして大会を支えられたお取り組みを拝見し、地元の皆さまと一緒に走る姿勢に惹かれ、ご連絡いたしました。" };
x = await run([sp], { type: 3 }); ok(x.r.intro === sp.intro && x.r.case === "", "協賛の種類は、事例なしの短い文になる");
x = await run([Object.assign({}, sp, { intro: sp.intro.replace("湯の町マラソン2026の", "湯の町マラソン2026や大阪マラソン2027の") })], { type: 3 }); ok(x.r.intro === "", "例文の「大阪マラソン2027」が残った文は使わない");
// おまかせ
x = await run([sp], { type: -1 }); ok(x.r.typeName === types[3].n && types.every(q => x.prompts[0].includes(q.x)), "おまかせなら、全部の例文からAIが種類を選ぶ");
x = await run([Object.assign({}, good, { type: 3 })], { type: 0 }); ok(x.r.typeName === types[0].n, "種類を選んだら、AIが別の番号を返しても選んだ種類で扱う");
x = await run([Object.assign({}, good, { type: 9 })], { type: -1 }); ok(x.r.intro === "", "無い種類の番号は使わない");
x = await run([Object.assign({}, good, { intro: good.intro.replace("空間づくり", "3万人を動員した空間づくり") }), good]); ok(x.r.intro === good.intro, "2回目で直れば使う");
x = await run([{ type: 0, fact: "", kind: "none", case: -1, intro: "" }]); ok(x.r.intro === "" && x.prompts.length === 1, "使える事実が無ければ空");
{ // 実際に「偉そう」と言われた文
  const off = Object.assign({}, good, { intro: "貴社の東京インターナショナル・ギフト・ショー春2027へのご出展でしたら、弊社に東京ゲームショウ2026のセガ/アトラスブースで5面LEDを使用した事例がありますので、来場者がブースの前に立つと入浴剤の製造工程が目の前に浮かび上がる展示といった施策ができます。" });
  x = await run([off, good]); ok(x.r.intro === good.intro && /偉そう/.test(x.prompts[1]), "例文より偉そうな口調なら作り直させる");
  x = await run([off, off, off]); ok(x.r.intro === off.intro, "直らなければ、中身が正しい文を使う");
  const my = [{ n: "自分の型", w: "", x: "貴社の〇〇でしたら、弊社に〇〇の事例がありますので、〇〇といった施策ができます。" }];
  x = await run([off], { types: my, type: 0 }); ok(x.r.intro === off.intro && x.prompts.length === 1, "例文がその言い方なら、例文どおりに通す(〇〇の例文も使える)");
}
x = await run([Object.assign({}, good, { fact: "健康博覧会2027に出展", intro: good.intro.replace("東京インターナショナル・ギフト・ショー春2027", "健康博覧会2027") })], { note: "健康博覧会2027に出展" }); ok(x.r.intro !== "", "リストの「きっかけ」を事実として使える");
x = await run([good], { examples: [{ x: "〇〇を拝見し、こんな場面が浮かびました。", k: types[0].n }, { x: "別の種類で直した文です。使われないはず。", k: types[3].n }] }); ok(x.prompts[0].includes("こんな場面が浮かびました") && !x.prompts[0].includes("使われないはず"), "手直しのお手本は、同じ種類のときだけ使う");
x = await run([sp], { cases: [], type: 3 }); ok(x.r.intro === sp.intro, "自社の事例が空でも、事例に触れない例文は使える");
process.exit(bad ? 1 : 0);
