/* Gemini への接続(「AIの窓」と、窓を使わない設定のブックマークで共用) */
var GEMINI = (function () {
  var MODELS_DEFAULT = ["gemini-3.5-flash-lite", "gemini-flash-lite-latest", "gemini-3.8-flash", "gemini-2.5-flash-lite", "gemini-flash-latest"];
  // Gemini のエラー内容から、利用者に分かる理由を作る
  function reason(status, msg) {
    msg = String(msg || "");
    if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(msg)) return "Geminiの無料枠の上限に達しました(しばらく待つか、翌日に再度お試しください)";
    if (/API[ _]?key|API_KEY|credential|UNAUTHENTICATED|unregistered callers/i.test(msg) || status === 401) return "Geminiのキーが正しくないか、使えない状態です";
    if (status === 404 || /models\/\S+ is not|model\S* (is )?not (found|supported|available)|not found for API version|no access to model/i.test(msg)) return "MODEL";
    if (status === 403) return "このキーではGeminiを使う権限がありません(Google AI Studio でキーを作り直してください)";
    if (status >= 500) return "Geminiが混み合っています(少し待って再度お試しください)";
    return "Geminiがエラーを返しました(" + status + (msg ? ": " + msg.slice(0, 60) : "") + ")";
  }
  // 応答からJSONを取り出す(考えた過程の部分は使わない・```json の囲みにも対応)
  function json(d) {
    var c = d && d.candidates && d.candidates[0], parts = (c && c.content && c.content.parts) || [];
    var t = parts.filter(function (p) { return p && typeof p.text === "string" && !p.thought; }).map(function (p) { return p.text; }).join("");
    t = t.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "");
    var a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b < a) throw new Error("Geminiの返事を読み取れませんでした");
    return JSON.parse(t.slice(a, b + 1));
  }
  function one(key, model, prompt, schema, f) {
    var ctl = new AbortController(), tm = setTimeout(function () { ctl.abort(); }, 30000);
    // 新しいモデルは答える前に「考える」ため、その分も出力の上限に数えられる。上限を小さくすると答えが空になるので余裕を持たせる
    return (f || fetch)("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
      method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema, maxOutputTokens: 8192 } })
    }).then(function (r) {
      clearTimeout(tm);
      if (!r.ok) return r.text().then(function (tx) { var m = ""; try { var j = JSON.parse(tx); m = (j.error && (j.error.message + " " + (j.error.status || ""))) || ""; } catch (e) { m = ""; } throw new Error(reason(r.status, m)); });
      return r.json().then(json);
    }, function (e) { clearTimeout(tm); throw new Error(e && e.name === "AbortError" ? "Geminiの返事が遅すぎました" : "Geminiに接続できませんでした(ネットワークを確認してください)"); });
  }
  // call(prompt, schema): 使えないモデルなら次のモデルに切り替える
  function make(key, model, f) {
    var models = [String(model || "").replace(/[^\w.-]/g, "")].concat(MODELS_DEFAULT).filter(function (m, i, a) { return m && a.indexOf(m) === i; });
    return function call(prompt, schema) {
      var i = 0;
      function go() { return one(key, models[i], prompt, schema, f).catch(function (e) { if (e.message === "MODEL" && i + 1 < models.length) { i++; return go(); } throw new Error(e.message === "MODEL" ? "使えるGeminiのモデルが見つかりません" : e.message); }); }
      return go();
    };
  }
  return { make: make, reason: reason, json: json };
})();
