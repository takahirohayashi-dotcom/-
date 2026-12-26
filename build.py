#!/usr/bin/env python3
"""ビルド: src/ と worker/ から、公開用の index.html と worker/worker.js を作る。
使い方: python3 build.py   (Node.js が必要。圧縮に terser を npx で使います)
"""
import json, os, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
def rd(*p): return open(os.path.join(ROOT, *p), encoding="utf-8").read()
def wr(path, text):
    with open(os.path.join(ROOT, path), "w", encoding="utf-8") as f: f.write(text)

core, ai, engine = rd("src/lib/formcore.js"), rd("src/lib/aicore.js"), rd("src/bookmarklet/engine.js")

# 1) ブックマークレット本体(formcore + aicore + engine を1つの関数にまとめて圧縮)
os.makedirs(os.path.join(ROOT, "build"), exist_ok=True)
# 設定(CFG)は、相手のページのグローバル変数を通さずに、関数へ直接渡す(相手のページに横取りされないため)
full = "!async function(CFG){\nvar module={exports:{}};\n" + core + "\n;var FC=module.exports;\n" + ai + "\n" + engine + "\n}(__FF_CFG__);\n"
wr("build/bookmarklet.full.js", full)
subprocess.run(["npx", "--yes", "terser", "build/bookmarklet.full.js", "--compress", "--mangle", "--comments", "false", "-o", "build/bookmarklet.min.js"], cwd=ROOT, check=True)
bm = rd("build/bookmarklet.min.js")
assert bm.count("__FF_CFG__") == 1, "設定の差し込み位置が見つかりません"

# 1b) Chrome拡張(extension/): 同じエンジンを、相手のページから見えない場所(拡張の隔離された環境)で動かす
import hashlib
ENGINE_VER = hashlib.sha256((core + ai + engine).encode("utf-8")).hexdigest()[:6]
ext_engine = ("/* 自動生成(build.py)。直接編集しないでください。ツールのブックマークと同じ入力エンジンです */\n"
              "window.__ffRun = async function (CFG) {\nvar module = { exports: {} };\n" + core + "\n;var FC = module.exports;\n" + ai + "\n" + engine + "\n};\n")
wr("extension/engine.js", ext_engine)
manifest = {
  "manifest_version": 3, "name": "フォーム入力アシスト", "version": "1.5.0", "version_name": "1.5.0 E-" + ENGINE_VER,
  "description": "営業リストの問い合わせフォームを、作業タブ1つで次々に開いて自動入力します(送信はご自身で)。",
  "minimum_chrome_version": "116",
  "permissions": ["scripting", "storage", "sidePanel"],
  "host_permissions": ["<all_urls>"],
  "background": {"service_worker": "background.js"},
  "side_panel": {"default_path": "sidepanel.html"},
  "action": {"default_title": "フォーム入力アシスト(サイドパネルを開く)", "default_icon": {"16": "icon16.png", "48": "icon48.png", "128": "icon128.png"}},
  "icons": {"16": "icon16.png", "48": "icon48.png", "128": "icon128.png"},
  "content_scripts": [{"matches": ["https://takahirohayashi-dotcom.github.io/-/*"], "js": ["bridge.js"], "run_at": "document_start"}],
}
wr("extension/manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")

# 2) 会社のサーバー(Cloudflare Worker)
worker = rd("worker/worker.src.js").replace("//AICORE_HERE\n", ai)
wr("worker/worker.js", worker)

# 3) 公開ページ(index.html は1ファイルで完結)
j = lambda o: json.dumps(o, ensure_ascii=False).replace("<", "\\u003c")
team = json.loads(rd("src/team_templates.json"))
# これまでに配った共通の例文の目印(手直しなしで保存された古い例文を、画面側が見分けて今のものに置き換えるため)。例文を変えたら自動で追記する
def type_key(x):
    h = 5381
    for u in memoryview(x.encode("utf-16-le")).cast("H"): h = (h * 33 + u) & 0xFFFFFFFF
    d = ""
    while h: h, r = divmod(h, 36); d = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + d
    return d or "0"
seen = json.loads(rd("src/team_types_seen.json"))
seen += [k for k in (type_key(t["x"]) for t in json.loads(rd("src/team_types.json"))) if k not in seen]
wr("src/team_types_seen.json", json.dumps(seen) + "\n")
inline = ("<script>window.__BM_MIN = " + j(bm) + ";\nwindow.__ENGINE_VER = " + j(ENGINE_VER) + ";\nwindow.__TEAM = " + j(team) + ";\nwindow.__TYPES = " + j(json.loads(rd("src/team_types.json"))) + ";\nwindow.__TYPES_OLD = " + j(seen) + ";\nwindow.__CASES = " + j(json.loads(rd("src/team_cases.json"))) + ";\nwindow.__WORKER = " + j(worker) + ";</script>\n"
          "<script>\n" + core.replace("</script", "<\\/script") + "\n</script>\n<script>\n" + rd("src/app.js").replace("</script", "<\\/script") + "\n</script>")
page = rd("src/index.html").replace("/*INLINE_SCRIPTS*/", inline)
# GitHub Pages 版: 外部への通信先を、Gemini・Googleスプレッドシート・会社のサーバー(workers.dev)だけに限る
CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; "
       "connect-src https://generativelanguage.googleapis.com https://docs.google.com https://*.googleusercontent.com https://*.workers.dev; "
       "form-action 'none'; base-uri 'none'; object-src 'none'")
wr("index.html", page.replace("<!--CSP-->", '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'))
wr("build/artifact.html", page.replace("<!--CSP-->", ""))   # claude.ai 版(claude.ai 側の仕組みと衝突しないよう CSP なし)
print(f"extension engine E-{ENGINE_VER}")
print(f"built: index.html ({os.path.getsize(os.path.join(ROOT,'index.html'))//1024} KB), bookmarklet {len(bm)//1024} KB, worker/worker.js")
