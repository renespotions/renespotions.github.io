// Small visit counter in the footer, using the free no-signup service at countapi.mileshilliard.com.
// Each visitor is counted once per browser session (reloads don't add to it).
// If the service is unreachable, the counter simply stays hidden.
// To remove it, delete the <script src="visits.js"> line in index.html.
(function () {
  const KEY = "renespotions-github-io-site-visits";
  const API = "https://countapi.mileshilliard.com/api/v1/";
  const el = document.getElementById("visits");
  if (!el || !window.fetch) return;

  let counted = false;
  try { counted = sessionStorage.getItem("visit-counted") === "1"; } catch (e) {}
  const url = API + (counted ? "get/" : "hit/") + KEY;

  const ctrl = window.AbortController ? new AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), 6000);

  let value = null;
  function render() {
    if (value === null) return;
    const zh = document.documentElement.lang.startsWith("zh");
    const n = value.toLocaleString(zh ? "zh-Hant-TW" : "en-US");
    el.textContent = zh ? `造訪人次：${n}` : `${n} ${value === 1 ? "visit" : "visits"}`;
    el.hidden = false;
  }

  fetch(url, ctrl ? { signal: ctrl.signal } : {})
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      const v = Number(data && data.value);
      if (!isFinite(v) || v < 0) return;
      value = Math.floor(v);
      if (!counted) { try { sessionStorage.setItem("visit-counted", "1"); } catch (e) {} }
      render();
    })
    .catch(() => { /* service unavailable: keep hidden */ })
    .finally(() => clearTimeout(timer));

  // follow the EN / 中文 switch
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
