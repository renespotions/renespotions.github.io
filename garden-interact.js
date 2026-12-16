// Makes the garden respond to the cursor (or a finger):
//  - plants lean away as you brush past them
//  - bees dart away when the cursor gets close
//  - clicking / tapping on the background scatters a few petals (and rings a chime if sound is on)
(function () {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const R = 230;            // reach of the cursor, in px
  const MAX = 11;           // strongest lean, in degrees
  let px = -9999, py = -9999, pending = false;

  function plantsInView() {
    const vh = window.innerHeight;
    return [...document.querySelectorAll(".garden.in-view .plant")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.bottom > -50 && r.top < vh + 50;
    });
  }

  function update() {
    pending = false;
    plantsInView().forEach((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = px - cx, dy = py - cy, dist = Math.hypot(dx, dy);
      const near = Math.max(0, 1 - dist / (R + Math.max(r.width, r.height) * 0.35));
      let angle = 0;
      if (near > 0) {
        const hanging = el.classList.contains("sway-top");
        const dir = Math.sign(dx) || 1;
        angle = (hanging ? 1 : -1) * dir * MAX * near * near;  // lean away from the cursor
        if (el.closest(".mirror")) angle = -angle;              // mirrored plants are flipped
      }
      el.style.rotate = angle ? angle.toFixed(2) + "deg" : "";
    });

    document.querySelectorAll(".garden.in-view .bee").forEach((bee) => {
      if (bee._fleeing) return;
      const r = bee.getBoundingClientRect();
      const dx = r.left + r.width / 2 - px, dy = r.top + r.height / 2 - py, dist = Math.hypot(dx, dy);
      if (dist < 110) {
        const k = 90 / (dist || 1);
        bee.style.translate = `${(dx * k).toFixed(0)}px ${(dy * k - 20).toFixed(0)}px`;
        bee._fleeing = true;
        setTimeout(() => { bee.style.translate = ""; bee._fleeing = false; }, 1800);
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
  window.addEventListener("scroll", () => { if (!pending) { pending = true; requestAnimationFrame(update); } }, { passive: true });

  // Petal burst on click / tap (not on links, buttons or product cards).
  const COLORS = ["#b5764f", "#e8a032", "#d98c9a", "#7d8f6a", "#a493c4", "#ffffff"];
  document.addEventListener("click", (e) => {
    if (e.target.closest("a, button, .card, input, textarea")) return;
    const n = 7;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span");
      p.className = "petal-burst";
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.6;
      const dist = 40 + Math.random() * 50;
      p.style.left = e.clientX + "px";
      p.style.top = e.clientY + "px";
      p.style.background = COLORS[Math.floor(Math.random() * COLORS.length)];
      const tx = Math.cos(a) * dist, ty = Math.sin(a) * dist * 0.6 + 70, rot = Math.random() * 360 - 180;
      document.body.appendChild(p);
      p.animate([
        { transform: "translate(0,0) rotate(0deg) scale(.4)", opacity: 0 },
        { transform: `translate(${tx * 0.3}px,${ty * 0.1}px) rotate(${rot * 0.2}deg) scale(.9)`, opacity: 0.95, offset: 0.15 },
        { transform: `translate(${tx}px,${ty}px) rotate(${rot}deg) scale(1)`, opacity: 0 },
      ], { duration: 1600, easing: "cubic-bezier(.2,.7,.4,1)", fill: "forwards" });
      setTimeout(() => p.remove(), 1700);
    }
    if (window.gardenChime) window.gardenChime((e.clientX / window.innerWidth) * 2 - 1);
  });
})();
