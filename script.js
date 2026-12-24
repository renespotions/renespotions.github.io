// Builds the product cards, category filters and English / Chinese switch.
// You shouldn't need to edit this file. Edit products.js (products)
// or i18n.js (page text) instead.

(function () {
  const grid = document.getElementById("grid");
  const filters = document.getElementById("filters");
  const PLACEHOLDER = "images/placeholder.svg";
  const EMAIL = "renes.potions.and.lotions@gmail.com";
  let lang = "en";
  let currentCat = "All";

  function escapeHTML(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  // Use the Chinese field when the page is in Chinese and the field exists.
  function field(p, key) {
    const text = (lang === "zh" && p[key + "_zh"]) || p[key] || "";
    return text.replace(/SPF (\d)/g, "SPF\u00a0$1").replace(/vitamin E oil/g, "vitamin\u00a0E\u00a0oil");   // keep these together on one line
  }

  function t(key) {
    return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || "";
  }

  function renderProducts() {
    const list = currentCat === "All"
      ? PRODUCTS
      : PRODUCTS.filter((p) => p.category === currentCat);

    grid.innerHTML = list.map((p) => `
      <article class="card">
        <div class="card-img">
          <img src="${escapeHTML(p.image || PLACEHOLDER)}" alt="${escapeHTML(field(p, "name"))}"
               loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
        </div>
        <div class="card-body">
          ${p.category ? `<p class="tag">${escapeHTML(field(p, "category"))}</p>` : ""}
          <h3>${escapeHTML(field(p, "name"))}</h3>
          <p>${escapeHTML(field(p, "description"))}</p>
          ${p.ingredients ? `<p class="ingredients"><strong>${escapeHTML(t("ingredients"))}</strong> ${escapeHTML(field(p, "ingredients"))}</p>` : ""}
          ${p.model3d && window.PRODUCTS_3D && PRODUCTS_3D[p.model3d] ? `<button type="button" class="view3d" data-model="${escapeHTML(p.model3d)}" data-name="${escapeHTML(field(p, "name"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8.5 4.9v10.2L12 22l-8.5-4.9V6.9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M3.5 6.9L12 11.8l8.5-4.9M12 11.8V22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>${escapeHTML(t("view3d"))}</button>` : ""}
        </div>
      </article>`).join("");
  }

  function renderFilters() {
    const cats = [...new Set(PRODUCTS.map((p) => p.category).filter(Boolean))];
    if (!(PRODUCTS.length > 3 && cats.length > 1)) { filters.innerHTML = ""; return; }
    const label = (c) => {
      if (c === "All") return t("filter_all");
      const p = PRODUCTS.find((x) => x.category === c);
      return field(p, "category");
    };
    filters.innerHTML = ["All", ...cats]
      .map((c) => `<button type="button" class="${c === currentCat ? "active" : ""}" aria-pressed="${c === currentCat}" data-cat="${escapeHTML(c)}">${escapeHTML(label(c))}</button>`)
      .join("");
  }

  // ---------- 3D viewer pop-up ----------
  const modal = document.getElementById("viewer3d");
  let viewer = null, lastFocus = null;
  function open3d(key, name) {
    if (!window.Viewer3D || !modal) return;
    lastFocus = document.activeElement;
    modal.querySelector(".v3d-title").textContent = name;
    modal.querySelector(".v3d-hint").textContent = t("hint3d");
    modal.querySelector(".v3d-close").setAttribute("aria-label", t("close"));
    const old = modal.querySelector("canvas"), cv = document.createElement("canvas");
    cv.className = "v3d-canvas"; cv.setAttribute("aria-label", name);
    old.replaceWith(cv);
    modal.hidden = false; document.body.style.overflow = "hidden";
    requestAnimationFrame(() => { viewer = Viewer3D.mount(cv, PRODUCTS_3D[key]); });
    modal.querySelector(".v3d-close").focus();
  }
  function close3d() {
    if (!modal || modal.hidden) return;
    if (viewer) { viewer.stop(); viewer = null; }
    modal.hidden = true; document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  grid.addEventListener("click", (e) => {
    const b = e.target.closest(".view3d");
    if (b) open3d(b.dataset.model, b.dataset.name);
  });
  if (modal) {
    modal.addEventListener("click", (e) => { if (e.target === modal || e.target.closest(".v3d-close")) close3d(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close3d(); });
  }

  filters.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    currentCat = btn.dataset.cat;
    renderFilters();
    renderProducts();
  });

  // The Chinese fonts are big, so they are only downloaded when the page is shown in Chinese.
  function loadChineseFonts() {
    if (document.getElementById("zhFonts")) return;
    const link = document.createElement("link");
    link.id = "zhFonts"; link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600&family=Noto+Sans+TC:wght@400;600&display=swap";
    document.head.appendChild(link);
  }

  function applyLang(newLang) {
    lang = newLang === "zh" ? "zh" : "en";
    if (lang === "zh") loadChineseFonts();
    document.documentElement.lang = lang === "zh" ? "zh-Hant" : "en";
    document.title = t("title");
    document.getElementById("metaDesc").setAttribute("content", t("meta"));
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-alt]").forEach((el) => { el.alt = t(el.dataset.i18nAlt); });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    document.getElementById("orderButton").href =
      "mailto:" + EMAIL + "?subject=" + encodeURIComponent(t("order_subject"));
    renderFilters();
    renderProducts();
  }

  function saveLang(l) {
    try { localStorage.setItem("lang", l); } catch (e) { /* storage unavailable */ }
  }

  document.getElementById("langSwitch").addEventListener("click", () => {
    const next = lang === "zh" ? "en" : "zh";
    saveLang(next);
    applyLang(next);
  });

  // Start in English unless the link says ?lang=zh / ?lang=en
  // or the visitor picked a language on an earlier visit.
  let start = new URLSearchParams(location.search).get("lang");
  if (start !== "zh" && start !== "en") {
    try { start = localStorage.getItem("lang"); } catch (e) { start = null; }
  }
  document.getElementById("year").textContent = new Date().getFullYear();
  applyLang(start === "zh" ? "zh" : "en");

  // Start each section's garden animation when it scrolls into view.
  const gardens = document.querySelectorAll(".garden");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in-view"); io.unobserve(en.target); } });
    }, { threshold: 0.15 });
    gardens.forEach((g) => io.observe(g));
  } else {
    gardens.forEach((g) => g.classList.add("in-view"));
  }
})();
