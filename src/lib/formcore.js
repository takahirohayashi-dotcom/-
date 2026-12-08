/* フォーム項目の判別・テンプレ描画・CSV解析など、画面に依存しないロジック(拡張とNodeテスト両用) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FormCore = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const COMPANY_COLS = ["会社名", "企業名", "社名", "法人名", "company", "name"];
  const URL_COLS = ["問い合わせurl", "お問い合わせurl", "問合せurl", "問い合わせフォーム",
    "フォームurl", "contact_url", "contact", "公式問い合わせ", "url"];
  const CONTACT_LINK_RE = /お問い?合わせ|問合せ|contact|inquiry|資料請求|ご相談/i;
  const KINDS = ["company", "department", "position", "sei", "mei", "fullname", "kana_sei", "kana_mei",
    "kana", "email", "email_confirm", "phone", "zip", "prefecture", "city", "address", "building", "website",
    "subject", "message", "inquiry_type", "agree", "choice", "none"];

  // ---------------------------------------------------------------- CSV / 列
  function parseCsvRaw(text) {
    const rows = []; let row = [], cur = "", q = false;
    text = text.replace(/^﻿/, "");
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); rows.push(row); row = []; cur = "";
      } else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim() !== ""));
  }

  function pickCol(headers, candidates, override) {
    if (override) return headers.includes(override) ? override : null;
    const norm = headers.map(h => [h.trim().toLowerCase().replace(/[ 　]/g, ""), h]);
    for (const c of candidates) { const hit = norm.find(([k]) => k === c); if (hit) return hit[1]; }
    for (const c of candidates) { const hit = norm.find(([k]) => k.includes(c)); if (hit) return hit[1]; }
    return null;
  }

  /** CSV文字列 -> {headers, rows}。先頭にタイトル行があってもURL列を含む行をヘッダーとみなす */
  function parseCsv(text) {
    const raw = parseCsvRaw(text);
    if (!raw.length) return { headers: [], rows: [] };
    let hi = raw.slice(0, 5).findIndex(r => pickCol(r, URL_COLS));
    if (hi < 0) hi = 0;
    const headers = raw[hi].map((h, j) => h.trim() || `列${j + 1}`);
    const rows = raw.slice(hi + 1).map(r => {
      const o = {}; headers.forEach((h, j) => { o[h] = r[j] ?? ""; }); return o;
    });
    return { headers, rows };
  }

  function decodeBuffer(buf) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch (_) { return new TextDecoder("shift_jis").decode(buf); }
  }

  function cleanUrl(v) {
    const m = String(v || "").trim().match(/https?:\/\/[^\s,;"'<>]+/);
    return m ? m[0] : "";
  }

  function sheetCsvUrl(src) {
    const m = src.match(/\/spreadsheets\/d\/([\w-]+)/);
    if (!m) return null;
    const g = src.match(/[#&?]gid=(\d+)/);
    return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${g ? g[1] : "0"}`;
  }

  // ---------------------------------------------------------------- テンプレ
  const DEFAULT_MESSAGE = "{company} ご担当者様\n\n突然のご連絡失礼いたします。{my_company}の{sei}と申します。\n\n" +
    "(ここに用件を書いてください)\n\nご検討のほど、何卒よろしくお願い申し上げます。\n\n" +
    "{my_company}\n{department} {sei} {mei}\nTEL: {phone}\nMail: {email}";

  function render(text, ctx) {
    return String(text).replace(/\{([^{}]+)\}/g, (m, k) => (Object.prototype.hasOwnProperty.call(ctx, k) ? String(ctx[k]) : m));
  }
  function unresolved(text) {
    return [...new Set([...String(text).matchAll(/\{([^{}]+)\}/g)].map(m => m[1]))].sort();
  }

  function buildValues(cfg, lead) {
    const s = cfg.sender || {};
    const ctx = Object.assign({}, lead, s, { company: lead._company || "", my_company: s.company || "" });
    const message = render(cfg.message ?? DEFAULT_MESSAGE, ctx).trim();
    const subject = render(cfg.subject || "ご提案のご相談", ctx);
    const sei = s.sei || "", mei = s.mei || "";
    // 住所を 市区町村 / それ以降 に分ける(「市区町村」「番地」が別の欄になっているフォーム用)
    const addr = (() => {
      let rest = s.address || ""; const pf = s.prefecture || "";
      if (pf && rest.startsWith(pf)) rest = rest.slice(pf.length);
      else { const m = rest.match(/^(北海道|東京都|(?:京都|大阪)府|.{2,3}県)/); if (m) rest = rest.slice(m[0].length); }
      const cm = rest.match(/^(.+?[市区町村])/), city = cm ? cm[1] : "";
      return { city, street: city ? rest.slice(city.length) : rest };
    })();
    const bld = (() => {
      const full = (s.address || "").trim(), m = full.match(/^(.*?[0-9０-９][0-9０-９\-－−ー‐丁目番地号の]*)[\s　]+(\S.*)$/);
      return m ? { main: m[1], building: m[2].trim() } : { main: full, building: "" };
    })();
    return {
      company: s.company || "", department: s.department || "", position: s.position || "",
      sei, mei, fullname: `${sei} ${mei}`.trim(),
      kana_sei: s.kana_sei || "", kana_mei: s.kana_mei || "",
      kana: `${s.kana_sei || ""} ${s.kana_mei || ""}`.trim(),
      email: s.email || "", email_confirm: s.email || "", phone: s.phone || "",
      zip: s.zip || "", address: s.address || "", prefecture: s.prefecture || "",
      city: addr.city, street: addr.street,
      // 「…1-2-3 〇〇ビル5F」のように、番地のあとの空白以降を建物名とみなす(建物名の欄があるフォームだけで使う)
      building: bld.building, address_nobld: bld.main,
      website: s.website || "", subject, message,
    };
  }

  // ---------------------------------------------------------------- 項目判別
  const SEI_RE = /姓(?!名)|セイ|last.?name|family|surname|(?<![a-z])sei(?![a-z])/;
  const MEI_RE = /first.?name|given|(?<![a-z])mei(?![a-z])|メイ|(?:^|[\s　(（:：\/／\[])名(?:$|[\s　)）:：\/／\]*＊※])/;
  const PREF_RE = /^(北海道|(?:東京|京都|大阪)[都府]|.{2,3}県)$/;

  function classify(f) {
    const hay = [f.label, f.placeholder, f.name, f.id].join(" ").toLowerCase();
    const loc = [f.near || "", f.placeholder, f.name, f.id].join(" ").toLowerCase();
    const t = f.type;
    const has = (re, s = hay) => re.test(s);

    if (t === "checkbox" || t === "radio") {
      if (has(/メルマガ|メールマガジン|ニュースレター|newsletter|配信|お知らせ|subscribe|案内|キャンペーン/) &&
          !has(/個人情報|プライバシー|privacy|規約/)) return "choice";
      if (has(/同意|プライバシー|個人情報|privacy|agree|規約|consent|accept/)) return "agree";
      return "choice";
    }
    if (t === "select") {
      const nPref = (f.options || []).filter(o => PREF_RE.test(o.t.trim())).length;
      if (nPref >= 30 || has(/都道府県|prefecture/, (f.label || "").toLowerCase())) return "prefecture";
      return "inquiry_type";
    }
    if (t === "textarea") return "message";

    if (has(/(mail|メール|ﾒｰﾙ).*(確認|confirm|再入力|retype|verify|again)|(確認|confirm|再入力|retype|verify).*(mail|メール)/))
      return "email_confirm";
    if (t === "email" || has(/mail|メール|ﾒｰﾙ/)) return "email";
    if (has(/fax|ファックス|ＦＡＸ/) && !has(/電話|(?<![a-z])tel(?![a-z])|phone/)) return null;
    // type="tel" でも、見出しや名前が郵便番号なら郵便番号(電話番号の続きを入れない)
    if (has(/郵便|〒|(?<![a-z])zip|postal/) && !has(/電話|(?<![a-z])tel(?![a-z])|phone|携帯/)) return "zip";
    if (t === "tel" || has(/電話|(?<![a-z])tel(?![a-z])|phone|携帯/)) return "phone";

    const seiMei = (sei, mei, both) => {
      // 画面に見えるラベル・入力例を最優先する(サイトによっては name 属性が firstName=姓 のように逆のことがあるため)
      const vis = [f.label || "", f.near || "", f.placeholder || ""].join(" ").toLowerCase();
      const vs = SEI_RE.test(vis), vm = MEI_RE.test(vis);
      if (vs && !vm) return sei;
      if (vm && !vs) return mei;
      if (SEI_RE.test(loc)) return sei;
      if (MEI_RE.test(loc)) return mei;
      const s = SEI_RE.test(hay), m = MEI_RE.test(hay);
      if (s && !m) return sei;
      if (m && !s) return mei;
      return both;
    };
    if (has(/フリガナ|ふりがな|ﾌﾘｶﾞﾅ|kana|カナ|furigana|hurigana|ひらがな|カタカナ/)) return seiMei("kana_sei", "kana_mei", "kana");
    if (has(/部署|部門|department|division/)) return "department";
    if (has(/役職|position|job.?title/)) return "position";
    if (has(/会社|企業|法人|組織|団体|御社|貴社|company|corp|organi[sz]ation|firm/)) return "company";
    if (SEI_RE.test(hay) || MEI_RE.test(hay) ||
        has(/姓名|氏名|お名前|ご氏名|名前|担当|fullname|full.?name|your.?name|(?<![a-z])name(?![a-z])/))
      return seiMei("sei", "mei", "fullname");
    if (has(/郵便|〒|zip|postal/)) return "zip";
    if (has(/市区町村|市町村/) && !has(/住所|所在地|address/) || (/(?<![a-z])city(?![a-z])/.test(hay) && !has(/住所|所在地|address/))) return "city";
    if (has(/建物|ビル|マンション|building|bldg|apartment|(?<![a-z])addr(ess)?_?2(?![0-9])/) && !has(/住所|所在地|番地|市区町村/)) return "building";
    if (has(/住所|address|所在地|市区町村|番地|prefectures/)) return "address";
    if (has(/[都道府県]\s*[市区町村郡]/, (f.placeholder || ""))) return "address";   // 例)東京都 港区 のような入力例
    if (has(/都道府県|prefecture/)) return "prefecture";
    if (has(/(?<![a-z])url(?![a-z])|ホームページ|website|web.?site|サイト|(?<![a-z])hp(?![a-z])/)) return "website";
    if (has(/件名|題名|subject|タイトル|title/)) return "subject";
    if (has(/お問い?合わせ|内容|message|本文|ご質問|ご要望|詳細|comment|body|inquiry/)) return "message";
    return null;
  }

  function looksLikeForm(fields) {
    const kinds = new Set(fields.map(classify));
    return fields.length >= 3 && (kinds.has("email") || kinds.has("message"));
  }

  function pickOption(options, prefer, strict) {
    const opts = options.filter(o => o.v && !/^[-–—\s]*(選択|選んで|please|select)/i.test(o.t));
    for (const p of prefer) {
      const hit = opts.find(o => o.t.toLowerCase().includes(p.toLowerCase()));
      if (hit) return hit;
    }
    return strict ? null : (opts[0] || null);
  }

  // 電話・郵便番号が複数の欄に分かれているフォーム用: 値を欄の数に分割する
  function splitPhone(v, n) {
    const hy = String(v).split(/[-ー‐－―\s]+/).filter(Boolean);
    if (hy.length === n) return hy;
    const d = String(v).replace(/\D/g, "");
    if (n === 2) return [d.slice(0, d.length - 4), d.slice(-4)];
    if (n === 3) {
      const cut = /^(03|06)/.test(d) ? 2 : /^(0120|0800)/.test(d) ? 4 : 3;
      return [d.slice(0, cut), d.slice(cut, d.length - 4), d.slice(-4)];
    }
    return null;
  }
  function splitZip(v, n) {
    const d = String(v).replace(/\D/g, "");
    return n === 2 && d.length === 7 ? [d.slice(0, 3), d.slice(3)] : null;
  }

  /** 項目一覧 + 入力値 -> 実行すべき操作リスト。ブラウザには触れない純粋関数 */
  function planFill(fields, values, cfg, kinds) {
    kinds = kinds || {};
    const prefer = (cfg.inquiry_type_prefer && cfg.inquiry_type_prefer.length) ? cfg.inquiry_type_prefer :
      ["営業", "提案", "協業", "パートナー", "法人", "その他", "other"];
    const actions = [], filled = [], unfilled = [], radioDone = new Set();
    const lab = f => (f.label || f.name || f.id || f.placeholder || "").slice(0, 30);
    const notes = [];
    // 件名の入力欄がないフォームでは、件名の文章そのもの(「件名」などの見出しは付けない)を本文の先頭に入れる
    kinds = Object.assign({}, kinds || {});
    // 「お名前」「フリガナ」の欄が2つ並んでいて、どちらも氏名(1欄)と判定されたら、左(上)を姓・右(下)を名にする
    {
      const txt = f => f.type !== "select" && f.type !== "checkbox" && f.type !== "radio" && f.type !== "textarea";
      for (let i = 0; i + 1 < fields.length; i++) {
        const a = fields[i], b = fields[i + 1];
        if (!txt(a) || !txt(b) || Object.prototype.hasOwnProperty.call(kinds, a.idx) || Object.prototype.hasOwnProperty.call(kinds, b.idx)) continue;
        const ka = classify(a), kb = classify(b);
        const same = (a.name && a.name === b.name) || (a.label && a.label === b.label) || !b.label || !a.label;
        if (!same) continue;
        const pair = ka === "fullname" && kb === "fullname" ? ["sei", "mei"] : ka === "kana" && kb === "kana" ? ["kana_sei", "kana_mei"]
          : ka === "fullname" && kb !== "fullname" && kb !== "kana" && !b.label && /^(例[:：]?\s*)?[一-龥々]{1,3}$/.test((b.placeholder || "").trim()) ? ["sei", "mei"] : null;
        if (!pair) continue;
        // 入力例が「名」を先に示している(例: 太郎 / 山田)ときは逆にする
        const rev = MEI_RE.test([a.placeholder, a.near].join(" ")) && SEI_RE.test([b.placeholder, b.near].join(" "));
        kinds[a.idx] = rev ? pair[1] : pair[0]; kinds[b.idx] = rev ? pair[0] : pair[1]; i++;
      }
    }
    const kindOf = f => { const k = Object.prototype.hasOwnProperty.call(kinds, f.idx) ? kinds[f.idx] : classify(f); return k === "none" ? null : k; };
    const hasSubject = fields.some(f => kindOf(f) === "subject" && f.type !== "select" && f.type !== "checkbox" && f.type !== "radio");
    const hasMessage = fields.some(f => kindOf(f) === "message");
    if (!hasSubject && hasMessage && values.subject && values.message) {
      values = Object.assign({}, values, { message: values.subject + "\n\n" + values.message });
      notes.push("件名欄がないため、件名を本文の先頭に入れました");
    }
    // 本文欄が複数あるときは1つだけ(必須のもの優先、なければ最初)に入れる。「具体的に教えてください」等の補足欄には入れない
    const msgFields = fields.filter(f => kindOf(f) === "message");
    const msgPick = msgFields.length > 1 ? (msgFields.find(f => f.required) || msgFields[0]) : null;
    // 連続して並ぶ同じ種類(電話・郵便)の欄は「分割入力」とみなして、値を分けて入れる
    const parts = new Map();
    for (const [kd, split, maxN] of [["phone", splitPhone, 3], ["zip", splitZip, 2]]) {
      let run = [];
      const flush = () => {
        if (run.length >= 2 && run.length <= maxN && values[kd]) {
          const pv = split(values[kd], run.length);
          if (pv && pv.every(Boolean)) run.forEach((rf, i) => parts.set(rf.idx, pv[i]));
        }
        run = [];
      };
      for (const f of fields) { if (kindOf(f) === kd && f.type !== "select" && f.type !== "checkbox" && f.type !== "radio") run.push(f); else if (run.length) flush(); }
      flush();
    }
    // 住所: フォームに「都道府県」「市区町村」「建物名」の欄があれば、住所欄からその部分を除いて入れる
    {
      const hasPref = fields.some(f => kindOf(f) === "prefecture"), hasCity = fields.some(f => kindOf(f) === "city"), hasBld = fields.some(f => kindOf(f) === "building");
      let base = hasBld ? values.address_nobld : values.address;
      if (hasPref || hasCity) {
        const pf = values.prefecture || "";
        if (pf && base.startsWith(pf)) base = base.slice(pf.length);
        else { const m = base.match(/^(北海道|東京都|(?:京都|大阪)府|.{2,3}県)/); if (m) base = base.slice(m[0].length); }
      }
      if (hasCity && values.city && base.startsWith(values.city)) base = base.slice(values.city.length);
      base = base.trim();
      if (base && base !== values.address) fields.forEach(f => { if (kindOf(f) === "address" && f.type !== "select") parts.set(f.idx, base); });
      if (!hasBld) values = Object.assign({}, values, { building: "" });
    }

    for (const f of fields) {
      let kind = Object.prototype.hasOwnProperty.call(kinds, f.idx) ? kinds[f.idx] : classify(f);
      if (kind === "none") kind = null;
      const isChoice = f.type === "checkbox" || f.type === "radio" || f.type === "select";
      if (kind && Object.prototype.hasOwnProperty.call(values, kind) && !isChoice) {
        if (f.value) continue;
        if (kind === "message" && msgPick && f !== msgPick) continue;
        if (!values[kind]) { if (f.required) unfilled.push(`${kind}:${lab(f)}(設定が空)`); continue; }
        let fv = parts.has(f.idx) ? parts.get(f.idx) : values[kind];
        // 入力例が「0311112222」「1112222」のようにハイフンなしなら、ハイフンなしで入れる
        if ((kind === "phone" || kind === "zip") && !parts.has(f.idx) && /\d{5,}/.test(f.placeholder || "") && !/[-－ー‐−]/.test(f.placeholder || "")) fv = String(fv).replace(/\D/g, "");
        // フリガナ: 見出し・入力例が「ひらがな」ならひらがなに、「カタカナ」ならカタカナにそろえる
        if (/^kana/.test(kind)) {
          const vis = [f.label, f.near, f.placeholder].join(" ");
          const toHira = v => String(v).replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
          const toKata = v => String(v).replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
          if (/ふりがな|ひらがな|平仮名/.test(vis) || (/[ぁ-ゖ]/.test(f.placeholder || "") && !/[ァ-ヶ]/.test(f.placeholder || ""))) fv = toHira(fv);
          else if (/フリガナ|カタカナ|片仮名|[ァ-ヶ]/.test(vis)) fv = toKata(fv);
        }
        actions.push({ idx: f.idx, op: "fill", value: fv }); filled.push(`${kind}:${lab(f)}`);
      } else if (kind === "prefecture" && f.type === "select") {
        const o = values.prefecture && f.options.find(o => o.t.includes(values.prefecture));
        if (o) { actions.push({ idx: f.idx, op: "select", value: o.v }); filled.push(`prefecture:${values.prefecture}`); }
        else if (f.required) unfilled.push(`prefecture:${lab(f)}`);
      } else if (kind === "inquiry_type" && f.type === "select") {
        const inqLike = /問い?合わ?せ|種別|種類|用件|ご用|inquiry|subject|category|topic|件名|相談/.test([f.label, f.name, f.id, f.placeholder].join(" ").toLowerCase());
        const o = pickOption(f.options, prefer, !inqLike);   // 「どこで知りましたか」等、問い合わせ種別でない選択欄に作り話は入れない
        if (o) { actions.push({ idx: f.idx, op: "select", value: o.v }); filled.push(`select:${o.t}`); }
        else if (f.required) unfilled.push(`select:${lab(f)}`);
      } else if (kind === "agree") {
        actions.push({ idx: f.idx, op: "check" }); filled.push(`agree:${lab(f)}`);
      } else if (kind === "choice" && f.type === "checkbox") {
        // 「お問合せ内容をお選びください」のような、問い合わせ種別を選ぶチェックボックスの並び。見出しが問い合わせ種別のものだけ、営業向けのものを1つ選ぶ
        const key = "cb:" + (f.name || f.idx);
        if (radioDone.has(key)) continue;
        const group = f.name ? fields.filter(g => g.type === "checkbox" && g.name === f.name) : [f];
        radioDone.add(key);
        if (group.length >= 2 && /問い?合わ?せ(内容|種別|種類|項目|区分)|ご?用件|ご相談(内容|種別)|inquiry/i.test(f.group || "")) {
          if (group.some(g => g.value && g.checked)) continue;
          let hit = null;
          for (const p of ["打ち合わせ", "打合せ", "相談", "提案", ...prefer, "問い合わせ", "問合せ"]) { hit = group.find(g => g.label.toLowerCase().includes(p.toLowerCase())); if (hit) break; }
          if (hit) { actions.push({ idx: hit.idx, op: "check" }); filled.push(`checkbox:${hit.label.slice(0, 20)}`); }
        } else if (group.length >= 2 && (group.some(g => g.required) || /[※＊*]|必須/.test(f.group || "")) && !group.some(g => g.checked)) {
          // 業態・販売方法・取扱ブランドなど、こちらの事実を答える必須の選択: 作り話はせず、「その他」があればそれを選ぶ(なければ赤枠のまま人が選ぶ)
          const oth = group.find(g => /^(その他|other|該当なし|特になし)/i.test((g.label || "").trim()));
          if (oth) { actions.push({ idx: oth.idx, op: "check" }); filled.push(`checkbox:${oth.label.slice(0, 20)}`); notes.push(`「${((f.group || "").split(/[※＊*]/)[0].trim() || (f.group || "")).slice(0, 16)}」は事実を答える項目のため「その他」を選びました。確認してください`); }
          else unfilled.push(`checkbox:${(f.group || f.label).slice(0, 20)}`);
        }
      } else if (kind === "choice" && f.type === "radio") {
        if (radioDone.has(f.name)) continue;
        const group = fields.filter(g => g.type === "radio" && g.name === f.name);
        let hit = null;
        for (const p of prefer) { hit = group.find(g => g.label.toLowerCase().includes(p.toLowerCase())); if (hit) break; }
        if (hit) { actions.push({ idx: hit.idx, op: "check" }); radioDone.add(f.name); filled.push(`radio:${hit.label.slice(0, 20)}`); }
        else if (group.some(g => g.required)) unfilled.push(`radio:${lab(f)}`);
      } else if (!kind && f.required && !f.value && !isChoice) {
        unfilled.push(`不明:${lab(f)}`);
      }
    }
    return { actions, filled, unfilled, notes };
  }

  // ---------------------------------------------------------------- Gemini
  async function llmClassify(fields, cfg, fetchImpl) {
    const key = cfg.gemini_api_key;
    if (!key) return {};
    const items = fields.map(f => ({
      idx: f.idx, type: f.type, label: (f.label || "").slice(0, 80), near: f.near || "", name: f.name, id: f.id,
      placeholder: f.placeholder, options: (f.options || []).slice(0, 12).map(o => o.t),
    }));
    const prompt =
      "あなたは日本語/英語のWebフォームの項目判別器です。各入力欄が何の情報を入れるべき欄かを分類してください。\n" +
      `選べる分類(これ以外は禁止): ${JSON.stringify(KINDS)}\n` +
      "規則: sei/mei=姓/名の別欄、fullname=氏名1欄、kana_sei/kana_mei/kana=フリガナ、email_confirm=メール確認用、" +
      "inquiry_type=問い合わせ種別などのセレクト、agree=個人情報/規約への同意チェック、choice=その他のラジオ/チェック、" +
      "同じラベルの欄が複数並ぶ場合は near(欄の直前テキスト)で姓/名などを区別する。当てはまらない/迷う場合は none。\n" +
      '出力はJSONのみ: {"<idx>": "<分類>", ...}\n\n' + JSON.stringify(items);
    try {
      const model = cfg.gemini_model || "gemini-2.5-flash";
      const r = await (fetchImpl || fetch)(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0 } }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      const raw = JSON.parse(j.candidates[0].content.parts[0].text);
      const out = {};
      for (const [k, v] of Object.entries(raw)) if (KINDS.includes(v)) out[Number(k)] = v;
      return out;
    } catch (e) {
      return { __error: String(e.message || e).slice(0, 80) };
    }
  }

  return { COMPANY_COLS, URL_COLS, CONTACT_LINK_RE, KINDS, parseCsv, pickCol, decodeBuffer, cleanUrl, sheetCsvUrl,
    DEFAULT_MESSAGE, render, unresolved, buildValues, classify, looksLikeForm, pickOption, planFill, llmClassify };
});
