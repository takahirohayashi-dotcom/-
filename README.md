# フォーム自動入力ツール

営業リスト(CSV・貼り付け)の会社ごとに問い合わせフォームを開き、ブックマークを押すと自社情報と本文を自動で入力するツールです。
**送信は自動でしません**(人が内容を確認して送信します)。CAPTCHA も自動では解きません。

- 使い方(社員向け)と管理者向けの説明: [GUIDE.md](GUIDE.md)
- 公開ページ: GitHub Pages で `index.html` をそのまま公開します

## できること

- 入力欄の種類を判定して入力(会社名・部署・姓名・フリガナ・メール・電話・郵便番号・都道府県・住所・建物名・件名・本文・問い合わせ種別 など)
- 電話番号・郵便番号の分割欄、姓/名の2欄、都道府県が別欄の住所、全角/半角・ハイフン有無など、サイトの入力形式に合わせた補正
- 「このリンクは違うかも」の判定、埋め込み(別サイトの枠)フォームへの自動移動
- AI(Gemini・各自の無料キー、任意): 分からない欄の判断、必須の選択肢、相手の会社名の読み取り、相手の協賛・イベントなどを調べた書き出し文
- 会社のサーバー(Cloudflare Worker・任意): 社内で共有する学習、キーを社員に渡さないAI利用

## 構成

```
index.html                 公開ページ(build.py が作る。直接編集しない)
src/index.html, src/app.js 設定・リスト画面
src/bookmarklet/engine.js  ブックマークの本体(相手のページで動く)
src/lib/formcore.js        入力欄の判定と入力計画(画面とブックマークで共用)
src/lib/aicore.js          AIへの指示と答えの検証(ブックマークとサーバーで共用)
src/team_templates.json    会社共通の本文テンプレ
src/team_types.json        会社共通の「営業対象の種類と例文」
src/team_cases.json        会社共通の「自社の事例」(公開済みの内容だけ)
extension/                 Chrome拡張(作業タブ1つで次々に自動入力)。engine.js と manifest.json は build.py が作る
worker/worker.src.js       会社のサーバー(Cloudflare Worker)のもと → worker/worker.js
tests/test_worker.mjs      サーバーのテスト
```

## ビルドとテスト

```
python3 build.py      # index.html と worker/worker.js を作る(Node.js が必要)
node tests/test_worker.mjs
```

`src/` を変えたら必ず `python3 build.py` を実行し、できた `index.html` と `worker/worker.js` も一緒にコミットしてください。
社員はブックマークを作り直す必要があります(設定画面と通知の「版」が同じなら最新です)。

## 公開(GitHub Pages)

リポジトリの Settings → Pages → Source を「Deploy from a branch」、Branch を `main` / `(root)` にします。
無料プランで Pages を使うにはリポジトリを公開(Public)にする必要があります。
このリポジトリにはキーや個人情報は含めません(キーは各社員のブラウザとブックマークにだけ入ります)。
公開する場合、`src/team_*.json`(本文テンプレ・例文・事例)も誰でも読めるので、社外に出してよい内容だけにしてください。

## 安全のための約束

- 送信ボタンは押さない。CAPTCHA は解かない
- AIに送るのは、入力欄の見出し・選択肢・相手ページの公開文章だけ(自分の名前・メール・本文・リストの内容は送らない)
- AIの答えは検証してから使う(ページに無い会社名・事実は使わない)
- APIキーや合言葉をこのリポジトリに書かない
