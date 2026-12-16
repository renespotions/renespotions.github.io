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
    return (lang === "zh" && p[key + "_zh"]) || p[key] || "";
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
      .map((c) => `<button type="button" class="${c === currentCat ? "active" : ""}" data-cat="${escapeHTML(c)}">${escapeHTML(label(c))}</button>`)
      .join("");
  }

  filters.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    currentCat = btn.dataset.cat;
    renderFilters();
    renderProducts();
  });

  function applyLang(newLang) {
    lang = newLang === "zh" ? "zh" : "en";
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
  if (PRODUCTS.length <= 3) grid.classList.add("few");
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
