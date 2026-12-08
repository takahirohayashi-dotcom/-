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
full = "window.__FFB=async function(CFG){\nvar module={exports:{}};\n" + core + "\n;var FC=module.exports;\n" + ai + "\n" + engine + "\n};\n"
wr("build/bookmarklet.full.js", full)
subprocess.run(["npx", "--yes", "terser", "build/bookmarklet.full.js", "--compress", "--mangle", "--comments", "false", "-o", "build/bookmarklet.min.js"], cwd=ROOT, check=True)
bm = rd("build/bookmarklet.min.js")

# 2) 会社のサーバー(Cloudflare Worker)
worker = rd("worker/worker.src.js").replace("//AICORE_HERE\n", ai)
wr("worker/worker.js", worker)

# 3) 公開ページ(index.html は1ファイルで完結)
j = lambda o: json.dumps(o, ensure_ascii=False).replace("<", "\\u003c")
team = json.loads(rd("src/team_templates.json"))
inline = ("<script>window.__BM_MIN = " + j(bm) + ";\nwindow.__TEAM = " + j(team) + ";\nwindow.__WORKER = " + j(worker) + ";</script>\n"
          "<script>\n" + core.replace("</script", "<\\/script") + "\n</script>\n<script>\n" + rd("src/app.js").replace("</script", "<\\/script") + "\n</script>")
wr("index.html", rd("src/index.html").replace("/*INLINE_SCRIPTS*/", inline))
print(f"built: index.html ({os.path.getsize(os.path.join(ROOT,'index.html'))//1024} KB), bookmarklet {len(bm)//1024} KB, worker/worker.js")
