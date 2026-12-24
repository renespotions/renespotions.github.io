// Makes the garden come alive. Each kind of plant reacts in its own way when the
// cursor (or a finger) brushes past it, and more strongly when it is clicked/tapped:
//   flowers  - shed a petal or two          leafy plants - drop a leaf and rustle
//   lavender - scatters a few buds          lemons       - swing on their stalks
//   aloe     - lets a dewdrop fall          grass        - shivers
//   bees     - flutter away from the cursor
// Every so often a gentle breeze passes through a section: wind lines drift across,
// plants lean one after another, and a few petals and leaves blow loose.
(function () {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!Element.prototype.animate) return;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const R = 230, MAX = 10;
  let px = -9999, py = -9999, pending = false;

  // ---------- falling bits ----------
  // Petals, leaves and lemons fall inside this page-sized layer, which clips them at the page
  // edges so they can never make a phone screen scroll sideways or the page grow taller.
  const layer = document.createElement("div");
  layer.className = "bits"; layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  const SHAPES = {
    petal: (c) => `<svg viewBox="0 0 10 14"><ellipse cx="5" cy="7" rx="4.2" ry="6.4" fill="${c}" stroke="#3e4a35" stroke-opacity=".25" stroke-width=".6"/></svg>`,
    leaf: (c) => `<svg viewBox="0 0 20 20"><path d="M10 1Q19 9 10 19Q1 9 10 1Z" fill="${c}" stroke="#3e4a35" stroke-opacity=".4" stroke-width=".8"/><path d="M10 3L10 17" stroke="#3e4a35" stroke-width=".7" opacity=".5"/></svg>`,
    bud: (c) => `<svg viewBox="0 0 8 12"><ellipse cx="4" cy="6" rx="3" ry="5" fill="${c}" stroke="#6d5a8f" stroke-opacity=".5" stroke-width=".6"/></svg>`,
    drop: () => `<svg viewBox="0 0 10 14"><path d="M5 1C7 5 9 7.5 9 9.5A4 4 0 0 1 1 9.5C1 7.5 3 5 5 1Z" fill="rgba(200,230,240,.75)" stroke="#7d9aa6" stroke-width=".7"/><circle cx="3.6" cy="9" r="1" fill="#fff"/></svg>`,
  };
  const SIZES = { petal: [10, 14], leaf: [15, 15], bud: [7, 10], drop: [9, 12] };

  function fall(x, y, shape, color, opts) {
    opts = opts || {};
    const el = document.createElement("span");
    el.className = "bit";
    const [w, h] = SIZES[shape];
    el.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`;
    el.innerHTML = SHAPES[shape](color);
    layer.appendChild(el);
    const dist = opts.dist || rand(150, 260), wind = opts.wind || 0;
    const sway = shape === "drop" ? 0 : rand(14, 32), spin = shape === "drop" ? 0 : rand(-260, 260);
    const dur = opts.dur || (shape === "drop" ? rand(900, 1200) : rand(2400, 3600));
    const kf = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5;
      kf.push({
        transform: `translate(${(wind * t + Math.sin(t * Math.PI * 2.5) * sway).toFixed(1)}px, ${(dist * (shape === "drop" ? t * t : t)).toFixed(1)}px) rotate(${(spin * t).toFixed(0)}deg)`,
        opacity: i === 0 ? 0 : i === 5 ? 0 : 0.95,
        offset: i === 0 ? 0 : i === 5 ? 1 : t,
      });
    }
    kf[1].offset = 0.08;
    el.animate(kf, { duration: dur, easing: "linear", fill: "forwards" }).onfinish = () => el.remove();
  }

  const page = (r) => ({ x: r.left + r.width / 2 + window.scrollX, y: r.top + r.height / 2 + window.scrollY });
  const isDark = (pl) => !!pl.closest(".garden-about");

  // ---------- per-plant reactions ----------
  function flowerColor(g) {
    if (g.classList.contains("bloom")) return "#e7a2ae";
    if (g.classList.contains("calendula")) return pick(["#e8a032", "#f0b44c"]);
    return "#ffffff";
  }
  const REACT = {
    flowers(pl, strong) {
      const heads = pl.querySelectorAll(".flower, .bloom");
      if (!heads.length) return;
      for (let i = 0; i < (strong ? 3 : 1); i++) {
        const g = pick(heads), p = page(g.getBoundingClientRect());
        fall(p.x + rand(-4, 4), p.y + rand(-4, 4), "petal", flowerColor(g));
      }
      nod(pl, strong ? 5 : 2.5);
    },
    leafy(pl, strong) {
      const leaves = pl.querySelectorAll(".leaf");
      if (!leaves.length) return;
      for (let i = 0; i < (strong ? 2 : 1); i++) {
        const p = page(pick(leaves).getBoundingClientRect());
        fall(p.x, p.y, "leaf", isDark(pl) ? "rgba(246,241,231,.5)" : "rgba(125,143,106,.75)");
      }
      rustle(pl, strong ? 4 : 2);
    },
    lavender(pl, strong) {
      const buds = pl.querySelectorAll(".bud");
      for (let i = 0; i < (strong ? 6 : 3); i++) {
        const p = page(pick(buds).getBoundingClientRect());
        fall(p.x, p.y, "bud", "#a493c4", { dist: rand(90, 170), wind: rand(-30, 30) });
      }
      nod(pl, strong ? 5 : 3);
    },
    lemon(pl, strong) {
      pl.querySelectorAll(".fruit").forEach((f, i) => {
        if (f._gone) return;
        f.style.transformOrigin = "50% -40%";
        f.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${strong ? 22 : 13}deg)` }, { transform: "rotate(-10deg)" },
                   { transform: "rotate(5deg)" }, { transform: "rotate(-2deg)" }, { transform: "rotate(0deg)" }],
                  { duration: 1800, delay: i * 120, easing: "ease-out" });
      });
      if (strong) {
        const ripe = [...pl.querySelectorAll(".fruit")].filter((f) => !f._gone);
        if (ripe.length) dropLemon(pl, pick(ripe));
        REACT.leafy(pl, false);
      }
    },
    chime(pl, strong) { swingChime(pl, strong ? 1 : 0.45); },
    aloe(pl, strong) {
      const blades = [...pl.querySelectorAll(".blade")];
      for (let i = 0; i < (strong ? 2 : 1); i++) {
        const r = pick(blades).getBoundingClientRect();
        fall(r.left + r.width / 2 + window.scrollX, r.top + r.height * 0.25 + window.scrollY, "drop", null, { dist: rand(120, 200) });
      }
      rustle(pl, strong ? 3 : 1.5);
    },
    grass(pl, strong) {
      pl.querySelector("svg").animate([{ rotate: "0deg" }, { rotate: "6deg" }, { rotate: "-5deg" }, { rotate: "3deg" }, { rotate: "-1deg" }, { rotate: "0deg" }],
                                      { duration: 700, easing: "ease-out" });
      const head = pl.querySelector(".flower");
      if (head && (strong || Math.random() < 0.4)) { const p = page(head.getBoundingClientRect()); fall(p.x, p.y, "petal", "#ffffff"); }
    },
  };

  // A lemon falls, bounces once, rolls a little and fades; a new one grows back later.
  function dropLemon(pl, fruit) {
    const r = fruit.getBoundingClientRect(), sec = pl.closest("section").getBoundingClientRect();
    fruit._gone = true; fruit.style.visibility = "hidden";
    const D = Math.max(120, sec.bottom - (r.top + r.height / 2) - 22), dx = rand(-40, 40), rot = rand(-200, 200);
    const el = document.createElement("span");
    el.className = "bit";
    el.style.cssText = `left:${r.left + window.scrollX}px;top:${r.top + window.scrollY}px;width:${r.width}px;height:${r.height}px`;
    el.innerHTML = '<svg viewBox="0 0 20 26"><ellipse cx="10" cy="13" rx="9" ry="12" fill="rgba(247,214,70,.95)" stroke="#c9a227" stroke-width="1"/><ellipse cx="7" cy="9" rx="2.2" ry="3.5" fill="#fff6c0" opacity=".7"/></svg>';
    layer.appendChild(el);
    const dur = 900 + D * 1.1;
    el.animate([
      { transform: "translate(0,0) rotate(0deg)", offset: 0, easing: "cubic-bezier(.45,0,1,1)" },
      { transform: `translate(${dx * 0.6}px,${D}px) rotate(${rot}deg)`, offset: 0.6, easing: "cubic-bezier(0,0,.35,1)" },
      { transform: `translate(${dx * 0.85}px,${D - 34}px) rotate(${rot * 1.2}deg)`, offset: 0.72, easing: "cubic-bezier(.6,0,1,1)" },
      { transform: `translate(${dx}px,${D}px) rotate(${rot * 1.4}deg)`, offset: 0.84 },
      { transform: `translate(${dx + 40 * Math.sign(dx || 1)}px,${D}px) rotate(${rot * 1.4 + 160 * Math.sign(dx || 1)}deg)`, opacity: 1, offset: 0.95 },
      { transform: `translate(${dx + 44 * Math.sign(dx || 1)}px,${D}px) rotate(${rot * 1.4 + 170 * Math.sign(dx || 1)}deg)`, opacity: 0, offset: 1 },
    ], { duration: dur, fill: "forwards" }).onfinish = () => el.remove();
    const x = r.left + r.width / 2;
    setTimeout(() => sound("thud", x, 1), dur * 0.6);
    setTimeout(() => sound("thud", x, 0.35), dur * 0.84);
    setTimeout(() => {                                   // a new lemon grows back
      fruit.style.visibility = "";
      fruit.animate([{ transform: "scale(0.2)", opacity: 0 }, { transform: "scale(1)", opacity: 1 }], { duration: 1200, easing: "cubic-bezier(.2,.7,.3,1)" });
      fruit._gone = false;
    }, 7000 + rand(0, 3000));
  }

  // Wind chime: each tube swings on its string, a little out of step with the others.
  function swingChime(pl, k) {
    pl.querySelectorAll(".tube").forEach((tb, i) => {
      const a = (rand(6, 14) * k) * (i % 2 ? -1 : 1);
      tb.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${a}deg)` }, { transform: `rotate(${-a * 0.7}deg)` },
                  { transform: `rotate(${a * 0.4}deg)` }, { transform: `rotate(${-a * 0.15}deg)` }, { transform: "rotate(0deg)" }],
                 { duration: 1600 + rand(0, 700), delay: i * 40, easing: "ease-out" });
    });
  }

  function rustle(pl, deg) {
    pl.querySelector("svg").animate([{ rotate: "0deg" }, { rotate: deg + "deg" }, { rotate: -deg * 0.8 + "deg" }, { rotate: deg * 0.4 + "deg" }, { rotate: "0deg" }],
                                    { duration: 900, easing: "ease-out" });
  }
  function nod(pl, deg) {
    pl.querySelector("svg").animate([{ rotate: "0deg" }, { rotate: deg + "deg" }, { rotate: "0deg" }], { duration: 1100, easing: "ease-in-out" });
  }

  function sound(kind, x, strength, variant) { if (window.gardenSound) window.gardenSound(kind, (x / window.innerWidth) * 2 - 1, strength, variant); }
  // every object cycles through its three sound variations
  function nextVariant(el) { el._sv = el._sv == null ? 0 : (el._sv + 1) % 3; return el._sv; }

  // ---------- hover / brush ----------
  const plants = () => [...document.querySelectorAll(".garden.in-view .pl")];
  function hit(pl, x, y, pad) {
    const r = pl.querySelector("svg").getBoundingClientRect();
    return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
  }

  function update() {
    pending = false;
    const vh = window.innerHeight, now = performance.now();
    plants().forEach((pl) => {
      const svg = pl.querySelector("svg"), r = svg.getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50) return;
      // lean away from the cursor
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = px - cx, dist = Math.hypot(dx, py - cy);
      const near = Math.max(0, 1 - dist / (R + Math.max(r.width, r.height) * 0.35));
      let angle = 0;
      if (near > 0) {
        angle = (svg.classList.contains("sway-top") ? 1 : -1) * (Math.sign(dx) || 1) * MAX * near * near;
        if (pl.classList.contains("mirror")) angle = -angle;
      }
      svg.style.rotate = angle ? angle.toFixed(2) + "deg" : "";
      // brushing through the plant triggers its own reaction (with a short cooldown)
      if (hit(pl, px, py, 6) && (!pl._next || now > pl._next)) {
        pl._next = now + rand(900, 1500);
        (REACT[pl.dataset.kind] || REACT.leafy)(pl, false);
        sound(pl.dataset.sound || pl.dataset.kind, r.left + r.width / 2, 0.5, nextVariant(pl));
      }
    });

    document.querySelectorAll(".garden.in-view .bee").forEach((bee) => {
      if (bee._fleeing) return;
      const r = bee.getBoundingClientRect();
      const dx = r.left + r.width / 2 - px, dy = r.top + r.height / 2 - py, dist = Math.hypot(dx, dy);
      if (dist < 110) {
        const k = 100 / (dist || 1);
        bee._fleeing = true;
        if (window.gardenBuzz) window.gardenBuzz((r.left + r.width / 2) / window.innerWidth * 2 - 1, nextVariant(bee));
        bee.style.translate = `${(dx * k).toFixed(0)}px ${(dy * k - 30).toFixed(0)}px`;
        bee.querySelector(".bee-flip").animate([{ rotate: "0deg" }, { rotate: "-35deg" }, { rotate: "20deg" }, { rotate: "-10deg" }, { rotate: "0deg" }],
                                               { duration: 900, easing: "ease-out" });
        setTimeout(() => { bee.style.translate = ""; bee._fleeing = false; }, 2000);
      }
    });
  }

  function onMove(e) {
    px = e.clientX; py = e.clientY;
    if (!pending) { pending = true; requestAnimationFrame(update); }
  }
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  document.addEventListener("pointerleave", () => { px = py = -9999; requestAnimationFrame(update); });

  // ---------- click / tap ----------
  const BURST = ["#ffffff", "#e8a032", "#e7a2ae", "#a493c4", "#b5764f"];
  document.addEventListener("click", (e) => {
    if (e.target.closest("a, button, .card, input, textarea")) return;
    const target = plants().find((pl) => hit(pl, e.clientX, e.clientY, 10));
    if (target) { (REACT[target.dataset.kind] || REACT.leafy)(target, true); sound(target.dataset.sound || target.dataset.kind, e.clientX, 1, nextVariant(target)); }
    else { sound("background", e.clientX, 0.7, nextVariant(document.body)); }
    if (!target) for (let i = 0; i < 6; i++) fall(e.pageX + rand(-12, 12), e.pageY + rand(-10, 10), "petal", pick(BURST), { dist: rand(80, 160), wind: rand(-60, 60) });
  });

  // ---------- breezes ----------
  function breeze(garden) {
    const sec = garden.parentElement, sr = sec.getBoundingClientRect();
    if (sr.bottom < 0 || sr.top > window.innerHeight) return;           // only sections on screen
    const W = sr.width, top = (Math.random() < 0.5 ? rand(0.04, 0.16) : rand(0.8, 0.9)) * sr.height, dir = Math.random() < 0.5 ? 1 : -1;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "breeze");
    svg.setAttribute("viewBox", `0 0 ${W} 60`);
    svg.style.top = top + "px";
    [0, 14].forEach((off, k) => {
      const p = document.createElementNS(ns, "path");
      const a = rand(8, 16);
      p.setAttribute("d", `M0 ${22 + off}C${W * 0.2} ${22 + off - a} ${W * 0.3} ${22 + off + a} ${W * 0.5} ${22 + off}S${W * 0.8} ${22 + off - a} ${W} ${22 + off}` +
                          (k === 0 ? `m${-W * 0.42} 0c18 -2 26 -16 14 -20s-18 8 -6 10` : ""));
      svg.appendChild(p);
      const len = W * 1.1, seg = W * 0.22;
      p.style.strokeDasharray = `${seg} ${len}`;
      p.animate([{ strokeDashoffset: dir > 0 ? seg : -len, opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 1, offset: 0.7 },
                 { strokeDashoffset: dir > 0 ? -len : seg, opacity: 0 }],
                { duration: 3200, delay: k * 250, easing: "ease-in-out", fill: "forwards" });
    });
    garden.appendChild(svg);
    setTimeout(() => svg.remove(), 3800);

    // plants lean with the wind one after another, and a couple of bits blow loose
    const pls = [...garden.querySelectorAll(".pl")];
    pls.forEach((pl) => {
      const svgEl = pl.querySelector("svg"), r = svgEl.getBoundingClientRect();
      const x = (r.left + r.width / 2 - sr.left) / W, wait = (dir > 0 ? x : 1 - x) * 1400;
      let a = rand(3, 6) * dir * (svgEl.classList.contains("sway-top") ? -1 : 1);
      if (pl.classList.contains("mirror")) a = -a;
      svgEl.animate([{ rotate: "0deg" }, { rotate: a + "deg" }, { rotate: -a * 0.3 + "deg" }, { rotate: "0deg" }],
                    { duration: 2400, delay: wait, easing: "ease-in-out" });
    });
    pls.filter((pl) => pl.dataset.kind === "chime").forEach((pl) => {
      const r = pl.querySelector("svg").getBoundingClientRect(), x = (r.left + r.width / 2 - sr.left) / W, wait = (dir > 0 ? x : 1 - x) * 1400;
      setTimeout(() => { swingChime(pl, 0.5); sound("chime", r.left + r.width / 2, 0.35, nextVariant(pl)); }, wait + 300);
    });
    const shedders = pls.filter((pl) => ["flowers", "leafy", "lavender"].includes(pl.dataset.kind));
    for (let i = 0; i < Math.min(3, shedders.length); i++) {
      const pl = pick(shedders), parts = pl.querySelectorAll(pl.dataset.kind === "flowers" ? ".flower, .bloom" : pl.dataset.kind === "lavender" ? ".bud" : ".leaf");
      if (!parts.length) continue;
      const g = pick(parts), p = page(g.getBoundingClientRect());
      const shape = pl.dataset.kind === "flowers" ? "petal" : pl.dataset.kind === "lavender" ? "bud" : "leaf";
      const color = shape === "petal" ? flowerColor(g) : shape === "bud" ? "#a493c4" : (isDark(pl) ? "rgba(246,241,231,.5)" : "rgba(125,143,106,.75)");
      setTimeout(() => fall(p.x, p.y, shape, color, { wind: dir * rand(120, 220), dist: rand(120, 220) }), 600 + i * 400);
    }
  }
  function scheduleBreeze() {
    setTimeout(() => {
      if (!document.hidden) document.querySelectorAll(".garden.in-view").forEach(breeze);
      scheduleBreeze();
    }, rand(9000, 16000));
  }
  scheduleBreeze();

  // ---------- a bird flying past (rare) ----------
  // a round little songbird: chubby body, big eye, rosy cheek, tiny beak, flapping wing
  const BIRD_SVG = '<svg viewBox="0 0 64 48" aria-hidden="true">' +
    '<path d="M17 27 Q8 20 2 21 Q6 28 3 35 Q10 33 17 31 Z" fill="#7d9bb0"/>' +                 // tail
    '<g><animateTransform attributeName="transform" type="rotate" values="-35 27 24;25 27 24;-35 27 24" dur="0.36s" repeatCount="indefinite"/>' +   // far wing
      '<ellipse cx="19" cy="19" rx="11" ry="6" transform="rotate(35 19 19)" fill="#9db8ca" stroke="#6f8ea3" stroke-width="1"/></g>' +
    '<ellipse cx="32" cy="28" rx="19" ry="15" fill="#8fb3c9"/>' +                              // body
    '<ellipse cx="34" cy="33" rx="13" ry="9" fill="#f6e6cf"/>' +                               // cream belly
    '<circle cx="45" cy="19" r="11" fill="#8fb3c9"/>' +                                        // head
    '<circle cx="48" cy="18" r="3" fill="#2c2a28"/><circle cx="49" cy="17" r="1" fill="#fff"/>' +  // eye + sparkle
    '<ellipse cx="46.5" cy="24" rx="3" ry="2" fill="#f3a7a7" opacity=".85"/>' +                 // rosy cheek
    '<path d="M55 19 L61 21 L55 23 Z" fill="#f0a540"/>' +                                      // beak
    '<g><animateTransform attributeName="transform" type="rotate" values="-40 31 26;30 31 26;-40 31 26" dur="0.36s" repeatCount="indefinite"/>' +   // near wing
      '<ellipse cx="23" cy="21" rx="12" ry="6.5" transform="rotate(35 23 21)" fill="#b5cddb" stroke="#6f8ea3" stroke-width="1"/></g>' +
    '<path d="M30 43 L29 47 M36 43 L36 47" stroke="#e39a3c" stroke-width="1.6" stroke-linecap="round"/>' +  // tiny feet
    '</svg>';
  function flyBird() {
    const vh = window.innerHeight;
    const gardens = [...document.querySelectorAll(".garden.in-view")].filter((gd) => {
      const r = gd.getBoundingClientRect(); return r.bottom > vh * 0.2 && r.top < vh * 0.8;
    });
    if (!gardens.length || document.hidden) return;
    const gd = pick(gardens), sr = gd.getBoundingClientRect();
    const visTop = Math.max(0, -sr.top), visBottom = Math.min(sr.height, vh - sr.top);
    const y = visTop + (visBottom - visTop) * rand(0.12, 0.4), dir = Math.random() < 0.5 ? 1 : -1, W = sr.width;
    const el = document.createElement("span");
    el.className = "flybird";
    el.style.top = y + "px";
    el.innerHTML = `<span class="flybird-inner" style="transform:scaleX(${dir})">${BIRD_SVG}</span>`;
    gd.appendChild(el);
    const start = dir > 0 ? -80 : W + 20, end = dir > 0 ? W + 20 : -80, dur = rand(6500, 9500), kf = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      kf.push({ transform: `translate(${start + (end - start) * t}px, ${Math.sin(t * Math.PI * 2.2) * 18 - t * 25}px)` });
    }
    el.animate(kf, { duration: dur, easing: "linear", fill: "forwards" }).onfinish = () => el.remove();
    const pan = dir;                                       // heard on the side it's heading to
    setTimeout(() => sound("flyby", window.innerWidth * (0.5 + pan * 0.3), 1, Math.floor(rand(0, 3))), dur * 0.35);
  }
  function scheduleBird(first) {
    setTimeout(() => { flyBird(); scheduleBird(false); }, first ? rand(20000, 40000) : rand(55000, 110000));
  }
  scheduleBird(true);
  window.gardenBird = flyBird;
  window.gardenBreeze = () => document.querySelectorAll(".garden.in-view").forEach(breeze);
})();
