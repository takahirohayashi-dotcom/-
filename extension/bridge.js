/* フォーム入力アシスト: ツールのページ(GitHub Pages)とだけやり取りする小さな橋渡し。
   ・ツールのページから「開く/状態」を受け取り、拡張のバックグラウンドへ渡す
   ・サイドパネルの「済/スキップ/要確認」をツールのページへ渡す
   やり取りは同じ窓の中だけ(ほかのサイトや枠からのメッセージは無視)。 */
(() => {
  const ORIGIN = location.origin, mf = chrome.runtime.getManifest();
  try { document.documentElement.setAttribute("data-ff-ext", String(mf.version_name || mf.version).slice(0, 60)); } catch (e) { /* noop */ }
  window.addEventListener("message", (ev) => {
    if (ev.source !== window || ev.origin !== ORIGIN) return;
    const d = ev.data;
    if (!d || typeof d !== "object" || (d.ffApp !== "open" && d.ffApp !== "state" && d.ffApp !== "wipe")) return;
    try { chrome.runtime.sendMessage({ t: "app", kind: d.ffApp, href: typeof d.href === "string" ? d.href : "", cfg: d.cfg || null, view: d.view || null }).catch(() => {}); } catch (e) { /* 拡張が更新された直後など */ }
  });
  chrome.runtime.onMessage.addListener((m, sender) => {
    if (sender.id !== chrome.runtime.id || !m || m.t !== "cmd" || typeof m.cmd !== "string") return;
    window.postMessage({ ffExt: "cmd", cmd: m.cmd }, ORIGIN);
  });
})();
