// 提案の一文(AICORE.intro に自社の事例を渡したとき)の検証。使い方: node tests/test_proposal.mjs
import fs from "node:fs";
const A = new Function(fs.readFileSync(new URL("../src/lib/aicore.js", import.meta.url), "utf8") + ";return AICORE;")();
const cases = JSON.parse(fs.readFileSync(new URL("../src/team_cases.json", import.meta.url), "utf8"));
const b = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤「ゆらぎの湯」シリーズを製造", facts: ["東京インターナショナル・ギフト・ショー春2027に出展します", "ゆらぎの湯 新発売 森の香り"], cases, note: "" };
let bad = 0; const ok = (c, n) => { console.log((c ? "OK  " : "NG  ") + n); if (!c) bad++; };
async function run(outs, extra) { const prompts = []; let i = 0; const r = await A.intro(async p => { prompts.push(p); return outs[Math.min(i++, outs.length - 1)]; }, Object.assign({}, b, extra || {})); return { r, prompts }; }
const good = { fact: "東京インターナショナル・ギフト・ショー春2027に出展", kind: "expo", case: 0, intro: "貴社が東京インターナショナル・ギフト・ショー春2027にご出展されると拝見し、足もとから「ゆらぎの湯」の泡が立ちのぼり、森の中のお風呂に入っているような場所があったら、思わず長居してしまいそうだなと勝手ながら想像しておりました。東京ゲームショウ2026では、セガ/アトラス様のブースを映像で包み込む空間づくりをお手伝いしており、近い形でお力になれるかもしれません。" };
let x = await run([good]); ok(x.r.intro === good.intro && x.r.case.includes("東京ゲームショウ"), "正しい提案はそのまま通る"); ok(x.prompts.length === 1, "1回で済む");
const t = async (name, ch, re) => { const o = Object.assign({}, good, ch); const y = await run([o, o]); ok(y.r.intro === "", name + " は使わない"); ok(re.test(y.prompts[1] || ""), "  理由を伝えて作り直させる"); };
await t("事例に無い成果", { intro: good.intro.replace("空間づくり", "3万人を動員した空間づくり") }, /無い数字|成果/);
await t("事例に無い数字", { intro: good.intro.replace("ような場所", "ような、滞在時間が2倍になる場所") }, /無い数字\(2倍/);
await t("資料に無い催し", { intro: good.intro.replace("にご出展", "や東京ビューティーフェアにご出展") }, /無い催し/);
await t("資料に無い事実", { fact: "全国に120店舗を展開" , intro: good.intro }, /factが資料に/);
await t("効果の約束", { intro: good.intro.replace("お力になれる", "必ずお力になれる") }, /約束/);
await t("事例の名前が無い", { intro: "貴社が東京インターナショナル・ギフト・ショー春2027にご出展されると拝見しました。来場された方の足もとから「ゆらぎの湯」の泡が立ちのぼるような見せ方で、お役に立てることがあるのではと考えております。" }, /事例の名前/);
await t("番号ちがい", { case: 99 }, /番号/);
await t("伏せ字のまま", { intro: good.intro.replace("ゆらぎの湯", "〇〇") }, /伏せ字/);
x = await run([Object.assign({}, good, { intro: good.intro.replace("空間づくり", "3万人を動員した空間づくり") }), good]); ok(x.r.intro === good.intro, "2回目で直れば使う");
x = await run([{ fact: "", kind: "none", case: -1, intro: "" }]); ok(x.r.intro === "" && x.prompts.length === 1, "使える事実が無ければ空");
for (const [i, name] of [[1, "原宿「and ST」のサンリオキャラクターズのポップアップ"], [2, "Minecraft 15周年のフォトブース"], [3, "阪急うめだ本店"], [4, "「マッチ」30周年イベント"], [5, "「ノエスタ怪奇調査」"], [6, "思考実験展"], [7, "悪魔の恋愛診断展"]]) {
  const o = { fact: "ゆらぎの湯 新発売", kind: "product", case: i, intro: `貴社の新発売の「ゆらぎの湯 森の香り」を拝見しました。弊社では${name}をお手伝いしたことがあり、手をかざすと湯気が立ちのぼって森が広がるような見せ方で、お役に立てることがあるのではと考えております。` };
  const y = await run([o]); ok(y.r.intro === o.intro, "事例" + i + " を正しく使った文は通る");
}
x = await run([Object.assign({}, good, { fact: "健康博覧会2027に出展", intro: good.intro.replace("東京インターナショナル・ギフト・ショー春2027", "健康博覧会2027") })], { note: "健康博覧会2027に出展" }); ok(x.r.intro !== "", "リストの「きっかけ」を事実として使える");
{ // 実際に「偉そう」と言われた文
  const off = Object.assign({}, good, { intro: "貴社の東京インターナショナル・ギフト・ショー春2027へのご出展でしたら、弊社に東京ゲームショウ2026のセガ/アトラスブースで5面LEDを使用した事例がありますので、来場者がブースの前に立つと入浴剤の製造工程が目の前に浮かび上がり、その細部を直感的に見渡せる展示といった施策ができます。" });
  x = await run([off, good]); ok(x.r.intro === good.intro && /口調が偉そう/.test(x.prompts[1]), "偉そうな口調なら作り直させる");
  x = await run([off, off]); ok(x.r.intro === off.intro, "2回目も口調だけなら、中身が正しい文を使う");
  x = await run([off, Object.assign({}, good, { fact: "全国に120店舗" })]); ok(x.r.intro === off.intro, "作り直しで中身が悪くなったら、1回目の文を使う");
  for (const w of ["お役に立てます。", "ご提案いたします。", "が可能です。"]) { x = await run([Object.assign({}, good, { intro: good.intro.replace("お力になれるかもしれません。", w) }), good]); ok(x.prompts.length === 2, "言い切り「" + w + "」は作り直させる"); }
  await t("見本の商品名", { intro: good.intro.replace("ゆらぎの湯", "ぱちぱちグミ") }, /見本/);
  x = await run([good]); ok(x.prompts[0].includes("ソラノマ"), "良い例が指示に入る"); x = await run([good], { cases: ["テスト事例の名前：内容です"] }); ok(!x.prompts[0].includes("ぱちぱち"), "自社の事例を書き換えたら、別の事例の見本は出さない"); }
process.exit(bad ? 1 : 0);
