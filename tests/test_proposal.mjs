// 提案の一文(AICORE.intro に自社の事例を渡したとき)の検証。使い方: node tests/test_proposal.mjs
import fs from "node:fs";
const A = new Function(fs.readFileSync(new URL("../src/lib/aicore.js", import.meta.url), "utf8") + ";return AICORE;")();
const cases = JSON.parse(fs.readFileSync(new URL("../src/team_cases.json", import.meta.url), "utf8"));
const b = { company: "株式会社湯けむり製作所", title: "湯けむり製作所", text: "炭酸入浴剤「ゆらぎの湯」シリーズを製造", facts: ["東京インターナショナル・ギフト・ショー春2027に出展します", "ゆらぎの湯 新発売 森の香り"], cases, note: "" };
let bad = 0; const ok = (c, n) => { console.log((c ? "OK  " : "NG  ") + n); if (!c) bad++; };
async function run(outs, extra) { const prompts = []; let i = 0; const r = await A.intro(async p => { prompts.push(p); return outs[Math.min(i++, outs.length - 1)]; }, Object.assign({}, b, extra || {})); return { r, prompts }; }
const good = { fact: "東京インターナショナル・ギフト・ショー春2027に出展", kind: "expo", case: 0, intro: "貴社の東京インターナショナル・ギフト・ショー春2027へのご出展でしたら、弊社に東京ゲームショウ2026のセガ/アトラスブースを5面LEDの没入空間にした事例がありますので、来場者が一歩入ると足もとから泡が立ちのぼり、「ゆらぎの湯」の森に包まれるようなブースといった施策ができます。" };
let x = await run([good]); ok(x.r.intro === good.intro && x.r.case.includes("東京ゲームショウ"), "正しい提案はそのまま通る"); ok(x.prompts.length === 1, "1回で済む");
const t = async (name, ch, re) => { const o = Object.assign({}, good, ch); const y = await run([o, o]); ok(y.r.intro === "", name + " は使わない"); ok(re.test(y.prompts[1] || ""), "  理由を伝えて作り直させる"); };
await t("事例に無い成果", { intro: good.intro.replace("にした事例", "にして3万人を動員した事例") }, /無い数字|成果/);
await t("事例に無い数字", { intro: good.intro.replace("ようなブース", "ような、滞在時間が2倍になるブース") }, /無い数字\(2倍/);
await t("資料に無い催し", { intro: good.intro.replace("へのご出展", "や東京ビューティーフェアへのご出展") }, /無い催し/);
await t("資料に無い事実", { fact: "全国に120店舗を展開" , intro: good.intro }, /factが資料に/);
await t("効果の約束", { intro: good.intro.replace("施策ができます", "施策が必ずできます") }, /約束/);
await t("事例の名前が無い", { intro: "貴社の東京インターナショナル・ギフト・ショー春2027へのご出展でしたら、来場者が一歩入ると足もとから泡が立ちのぼり、「ゆらぎの湯」の森に包まれるようなブースをご提案できます。" }, /事例の名前/);
await t("番号ちがい", { case: 99 }, /番号/);
await t("伏せ字のまま", { intro: good.intro.replace("ゆらぎの湯", "〇〇") }, /伏せ字/);
x = await run([Object.assign({}, good, { intro: good.intro.replace("にした事例", "にして3万人を動員した事例") }), good]); ok(x.r.intro === good.intro, "2回目で直れば使う");
x = await run([{ fact: "", kind: "none", case: -1, intro: "" }]); ok(x.r.intro === "" && x.prompts.length === 1, "使える事実が無ければ空");
for (const [i, name] of [[1, "原宿「and ST」のサンリオキャラクターズのポップアップ"], [2, "Minecraft 15周年のフォトブース"], [3, "阪急うめだ本店"], [4, "「マッチ」30周年イベント"], [5, "「ノエスタ怪奇調査」"], [6, "思考実験展"], [7, "悪魔の恋愛診断展"]]) {
  const o = { fact: "ゆらぎの湯 新発売", kind: "product", case: i, intro: `新発売の「ゆらぎの湯 森の香り」でしたら、弊社が${name}で手がけた仕掛けを応用し、来場者が手をかざすと湯気が立ちのぼり森が広がる体験をご提案できます。` };
  const y = await run([o]); ok(y.r.intro === o.intro, "事例" + i + " を正しく使った文は通る");
}
x = await run([Object.assign({}, good, { fact: "健康博覧会2027に出展", intro: good.intro.replace("東京インターナショナル・ギフト・ショー春2027", "健康博覧会2027") })], { note: "健康博覧会2027に出展" }); ok(x.r.intro !== "", "リストの「きっかけ」を事実として使える");
{ const off = Object.assign({}, good, { intro: good.intro.replace("にした事例がありますので、", "にした経験を生かし、") });
  x = await run([off, good]); ok(x.r.intro === good.intro && /型どおり/.test(x.prompts[1]), "型から外れたら作り直させる");
  x = await run([off, off]); ok(x.r.intro === off.intro, "2回目も型だけ外れるなら、中身が正しい文を使う");
  x = await run([off, Object.assign({}, good, { fact: "全国に120店舗" })]); ok(x.r.intro === off.intro, "作り直しで中身が悪くなったら、1回目の文を使う");
  await t("見本の商品名", { intro: good.intro.replace("ゆらぎの湯", "ぱちぱちグミ") }, /見本/);
  ok(x.prompts[0].includes("ソラノマ"), "見本が指示に入る"); x = await run([good], { cases: ["テスト事例の名前：内容です"] }); ok(!x.prompts[0].includes("ぱちぱち"), "自社の事例を書き換えたら、別の事例の見本は出さない"); }
process.exit(bad ? 1 : 0);
