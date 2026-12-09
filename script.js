// Builds the product cards and category filters from products.js.
// You shouldn't need to edit this file. Edit products.js instead.

(function () {
  const grid = document.getElementById("grid");
  const filters = document.getElementById("filters");
  const PLACEHOLDER = "images/placeholder.svg";

  function escapeHTML(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function render(category) {
    const list = category === "All"
      ? PRODUCTS
      : PRODUCTS.filter((p) => p.category === category);

    grid.innerHTML = list.map((p) => `
      <article class="card">
        <div class="card-img">
          <img src="${escapeHTML(p.image || PLACEHOLDER)}" alt="${escapeHTML(p.name)}"
               loading="lazy" onerror="this.onerror=null;this.src='${PLACEHOLDER}'">
        </div>
        <div class="card-body">
          ${p.category ? `<p class="tag">${escapeHTML(p.category)}</p>` : ""}
          <h3>${escapeHTML(p.name)}</h3>
          <p>${escapeHTML(p.description)}</p>
          ${p.ingredients ? `<p class="ingredients"><strong>Ingredients:</strong> ${escapeHTML(p.ingredients)}</p>` : ""}
        </div>
      </article>`).join("");
  }

  const categories = ["All", ...new Set(PRODUCTS.map((p) => p.category).filter(Boolean))];
  if (PRODUCTS.length > 3 && categories.length > 2) {
    filters.innerHTML = categories
      .map((c, i) => `<button type="button" class="${i === 0 ? "active" : ""}" data-cat="${escapeHTML(c)}">${escapeHTML(c)}</button>`)
      .join("");
    filters.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      filters.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
      render(btn.dataset.cat);
    });
  }

  if (PRODUCTS.length <= 3) grid.classList.add("few");
  render("All");
  document.getElementById("year").textContent = new Date().getFullYear();
})();
