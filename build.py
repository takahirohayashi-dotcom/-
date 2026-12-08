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
# 公開版の「AIの窓」の場所(claude.ai 版から開くときに使う)
HELPER_URL = "https://takahirohayashi-dotcom.github.io/-/ai.html"
# AIの窓の版: 中身から作る記号。URLに付けて古い窓(ブラウザに残った版)を使わないようにする
import hashlib
_hj = rd("src/lib/gemini.js") + "\n" + ai + "\n" + rd("src/helper.js")
HELPER_VER = hashlib.sha1(_hj.encode("utf-8")).hexdigest()[:8]
HELPER_JS = "var HELPER_VER = " + json.dumps(HELPER_VER) + ";\n" + _hj

# 1) ブックマークレット本体(formcore + aicore + engine を1つの関数にまとめて圧縮)
os.makedirs(os.path.join(ROOT, "build"), exist_ok=True)
# 設定(CFG)は、相手のページのグローバル変数を通さずに、関数へ直接渡す(相手のページに横取りされないため)
full = "!async function(CFG){\nvar module={exports:{}};\n" + core + "\n;var FC=module.exports;\n" + ai + "\n" + rd("src/lib/gemini.js") + "\n" + engine + "\n}(__FF_CFG__);\n"
wr("build/bookmarklet.full.js", full)
subprocess.run(["npx", "--yes", "terser", "build/bookmarklet.full.js", "--compress", "--mangle", "--comments", "false", "-o", "build/bookmarklet.min.js"], cwd=ROOT, check=True)
bm = rd("build/bookmarklet.min.js")
assert bm.count("__FF_CFG__") == 1, "設定の差し込み位置が見つかりません"

# 2) 会社のサーバー(Cloudflare Worker)
worker = rd("worker/worker.src.js").replace("//AICORE_HERE\n", ai)
wr("worker/worker.js", worker)

# 3) 公開ページ(index.html は1ファイルで完結)
j = lambda o: json.dumps(o, ensure_ascii=False).replace("<", "\\u003c")
team = json.loads(rd("src/team_templates.json"))
inline = ("<script>window.__BM_MIN = " + j(bm) + ";\nwindow.__TEAM = " + j(team) + ";\nwindow.__WORKER = " + j(worker) + ";\nwindow.__HELPER_URL = " + j(HELPER_URL) + ";\nwindow.__HELPER_VER = " + j(HELPER_VER) + ";</script>\n"
          "<script>\n" + core.replace("</script", "<\\/script") + "\n</script>\n<script>\n" + rd("src/app.js").replace("</script", "<\\/script") + "\n</script>")
page = rd("src/index.html").replace("/*INLINE_SCRIPTS*/", inline)
# GitHub Pages 版: 外部への通信先を、Gemini・Googleスプレッドシート・会社のサーバー(workers.dev)だけに限る
CSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; "
       "connect-src https://generativelanguage.googleapis.com https://docs.google.com https://*.googleusercontent.com https://*.workers.dev; "
       "form-action 'none'; base-uri 'none'; object-src 'none'")
wr("index.html", page.replace("<!--CSP-->", '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'))
wr("build/artifact.html", page.replace("<!--CSP-->", ""))

# 4) AIの窓(ai.html): キーを持つのはこのページだけ。通信先は Gemini と会社のサーバーだけに限る
HCSP = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; "
        "connect-src https://generativelanguage.googleapis.com https://*.workers.dev; form-action 'none'; base-uri 'none'; object-src 'none'")
helper_js = HELPER_JS
wr("ai.html", rd("src/ai.html").replace("<!--CSP-->", '<meta http-equiv="Content-Security-Policy" content="' + HCSP + '">').replace("/*INLINE_SCRIPTS*/", helper_js.replace("</script", "<\\/script")))   # claude.ai 版(claude.ai 側の仕組みと衝突しないよう CSP なし)
print(f"built: ai.html, index.html ({os.path.getsize(os.path.join(ROOT,'index.html'))//1024} KB), bookmarklet {len(bm)//1024} KB, worker/worker.js")
