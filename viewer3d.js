// Small self-contained WebGL viewer for 3D product models (no libraries).
// Each product is a surface of revolution (jar, tube, pump bottle) with labels painted on
// canvases to match the real products' photos. Drag to rotate (tilt a jar up to see the
// sticker underneath), scroll / pinch to zoom; it turns slowly on its own when idle.
//
//   const v = Viewer3D.mount(canvasElement, PRODUCTS_3D["calendula-rose"]);   v.stop();
(function () {
  "use strict";

  // ---------- tiny matrix helpers (column-major, like WebGL) ----------
  const M = {
    persp(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
      return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
    },
    mul(a, b) {
      const o = new Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
      return o;
    },
    trans(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; },
    rotX(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    rotY(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    normal3(m) { return [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]; },
  };

  // ---------- geometry ----------
  function fillet(a, c, b, n) {
    const out = [];
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
    return out;
  }
  function profile(spec) {            // [r, y] points, or {corner:[r, y], rad} for a rounded corner
    const pts = [];
    for (let i = 0; i < spec.length; i++) {
      const p = spec[i];
      if (Array.isArray(p)) { pts.push(p); continue; }
      const prev = pts[pts.length - 1], next = Array.isArray(spec[i + 1]) ? spec[i + 1] : spec[i + 1].corner;
      const c = p.corner, rad = p.rad;
      const d1 = Math.hypot(c[0] - prev[0], c[1] - prev[1]), d2 = Math.hypot(next[0] - c[0], next[1] - c[1]);
      const a = [c[0] + (prev[0] - c[0]) * Math.min(rad / d1, 0.5), c[1] + (prev[1] - c[1]) * Math.min(rad / d1, 0.5)];
      const b = [c[0] + (next[0] - c[0]) * Math.min(rad / d2, 0.5), c[1] + (next[1] - c[1]) * Math.min(rad / d2, 0.5)];
      pts.push(a, ...fillet(a, c, b, 8), b);
    }
    return pts;
  }
  // u goes around (u = 0.5 faces the camera at rotation 0), v along the profile.
  function lathe(pts, seg) {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = lens[lens.length - 1] || 1;
    const pos = [], nor = [], uv = [], idx = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      let nr = p1[1] - p0[1], ny = -(p1[0] - p0[0]);
      const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l;
      for (let j = 0; j <= seg; j++) {
        const u = j / seg, th = u * Math.PI * 2 - Math.PI, s = Math.sin(th), c = Math.cos(th);
        pos.push(pts[i][0] * s, pts[i][1], pts[i][0] * c);
        nor.push(nr * s, ny, nr * c);
        uv.push(u, lens[i] / total);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return { pos, nor, uv, idx };
  }
  function disc(r, y, down) {         // flat square (used for the shadow and the bottom sticker)
    const n = down ? -1 : 1;
    return { pos: [-r, y, -r, r, y, -r, r, y, r, -r, y, r], nor: [0, n, 0, 0, n, 0, 0, n, 0, 0, n, 0],
             uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 2, 1, 0, 3, 2] };
  }
  function band(r, y0, y1) {
    const pts = []; for (let i = 0; i <= 8; i++) pts.push([r, y0 + (y1 - y0) * i / 8]);
    return lathe(pts, 160);
  }

  // ---------- shaders ----------
  const VS = `
    attribute vec3 aPos; attribute vec3 aNor; attribute vec2 aUv;
    uniform mat4 uProj, uView, uModel; uniform mat3 uNormal;
    varying vec3 vN; varying vec3 vP; varying vec2 vUv;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vP = (uView * wp).xyz; vN = uNormal * aNor; vUv = aUv;
      gl_Position = uProj * uView * wp;
    }`;
  const FS = `
    precision mediump float;
    varying vec3 vN; varying vec3 vP; varying vec2 vUv;
    uniform vec3 uColor; uniform float uMetal, uShine, uEnv, uMode, uGlassTint, uSatin;
    uniform vec3 uTint;
    uniform sampler2D uTex; uniform float uUseTex;
    vec3 env(vec3 r) {
      float up = r.y * 0.5 + 0.5, az = atan(r.x, r.z);
      vec3 c = mix(vec3(0.58, 0.55, 0.51), vec3(0.95, 0.94, 0.92), smoothstep(0.3, 0.85, up));
      c += vec3(0.9) * exp(-pow((r.y + 0.02) * 5.0, 2.0));
      c += vec3(1.6) * exp(-pow((az - 2.2) * 3.0, 2.0)) * smoothstep(0.05, 0.5, up);
      c += vec3(1.2) * exp(-pow((az + 2.4) * 3.5, 2.0)) * smoothstep(0.05, 0.55, up);
      c += vec3(1.0) * exp(-pow((az - 0.9) * 6.0, 2.0)) * smoothstep(0.1, 0.6, up);
      c += vec3(0.8) * exp(-pow((az + 0.7) * 7.0, 2.0)) * smoothstep(0.1, 0.6, up);
      c *= 1.0 - 0.55 * exp(-pow((az - 0.1) * 4.0, 2.0)) * smoothstep(0.05, 0.45, up);
      return c;
    }
    void main() {
      if (uMode > 1.5) {
        float d = length(vUv - 0.5) * 2.0;
        gl_FragColor = vec4(0.18, 0.15, 0.12, (1.0 - smoothstep(0.35, 1.0, d)) * 0.35);
        return;
      }
      vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
      vec3 V = normalize(-vP);
      vec4 base = vec4(uColor, 1.0);
      if (uUseTex > 0.5) { base = texture2D(uTex, vUv); if (base.a < 0.35) discard; }
      vec3 L1 = normalize(vec3(-0.5, 0.9, 0.7)), L2 = normalize(vec3(0.8, 0.3, 0.4));
      float dif = min(1.12, 0.62 + 0.42 * max(dot(N, L1), 0.0) + 0.2 * max(dot(N, L2), 0.0));
      float spec = pow(max(dot(N, normalize(L1 + V)), 0.0), uShine) + 0.5 * pow(max(dot(N, normalize(L2 + V)), 0.0), uShine);
      vec3 R = reflect(-V, N);
      // satin (brushed) top surfaces blur the reflection toward an average
      vec3 envc = mix(env(R), vec3(0.85, 0.83, 0.8), uSatin * smoothstep(0.6, 0.95, N.y));
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 col; float a = base.a;
      if (uMetal > 0.5) {
        col = base.rgb * envc * uEnv + mix(base.rgb, vec3(1.0), 0.4) * spec * 0.9;
        col = col / (1.0 + col * 0.18);
      } else {
        col = base.rgb * dif + envc * (0.04 + fres) * uEnv + vec3(spec) * 0.3;
      }
      if (uMode > 2.5) {                       // lotion: soft, bright, slightly glowing
        float facing = max(dot(N, V), 0.0);
        float lit = 0.74 + 0.3 * facing + 0.12 * max(dot(N, L1), 0.0);
        col = base.rgb * lit + vec3(spec) * 0.12;
      } else if (uMode > 0.5) {               // glass: clear in the middle, shiny at the edges
        col = mix(envc * 0.95, uTint, uGlassTint * 0.6) + vec3(spec) * 0.9;
        a = clamp(0.03 + uGlassTint * 0.4 + fres * 0.6 + spec * 0.55, 0.0, 0.92);
      }
      float peak = max(col.r, max(col.g, col.b));   // very bright spots pale gently, keeping their own color
      if (peak > 1.0) col = mix(col / peak, vec3(1.0), clamp((peak - 1.0) * 0.6, 0.0, 0.75));
      gl_FragColor = vec4(col, a);
    }`;

  // ---------- painting helpers ----------
  const F = {
    script: '"Pinyon Script", "Great Vibes", "Snell Roundhand", cursive',
    title: '"Cinzel", "Cormorant Garamond", Georgia, serif',
    rustic: '"Parisienne", "Pinyon Script", cursive',
    hand: '"Patrick Hand", "Nunito Sans", sans-serif',
    sans: '"Nunito Sans", Arial, sans-serif',
  };
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  // soft watercolor stroke: draw slightly blurred and translucent
  function wc(ctx, alpha, blur, fn) { ctx.save(); ctx.globalAlpha = alpha; fn(); ctx.restore(); }   // translucent layers give the watercolor feel (no costly blur)
  function rnd(seed) { const x = Math.sin(seed * 91.17 + 3.3) * 43758.5453; return x - Math.floor(x); }

  function wcRose(ctx, x, y, r, deep, light) {
    wc(ctx, 0.9, 0.8, () => {
      ctx.translate(x, y);
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.3, g = ctx.createRadialGradient(0, 0, r * 0.1, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r);
        g.addColorStop(0, deep); g.addColorStop(1, light);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.32, r * 0.62, r * 0.48, a, 0, 6.283); ctx.fill();
      }
      ctx.strokeStyle = deep; ctx.lineWidth = r * 0.09; ctx.globalAlpha = 0.6;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(r * 0.05, -r * 0.05, r * (0.18 + i * 0.17), 0.4 + i, 3.8 + i); ctx.stroke(); }
    });
  }
  function wcPetals(ctx, x, y, r, n, petal, center, len, wid) {
    wc(ctx, 0.85, 0.7, () => {
      ctx.translate(x, y);
      for (let i = 0; i < n; i++) {
        ctx.rotate(6.283 / n);
        const g = ctx.createLinearGradient(0, 0, 0, -r);
        g.addColorStop(0, center); g.addColorStop(0.35, petal); g.addColorStop(1, petal);
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -r * (len || 0.55), r * (wid || 0.22), r * (len || 0.55), 0, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = center; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, 6.283); ctx.fill();
    });
  }
  function wcSprig(ctx, x, y, len, ang, color, leafColor, n) {
    wc(ctx, 0.75, 0.6, () => {
      ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -len * 0.12, len, 0); ctx.stroke();
      ctx.fillStyle = leafColor;
      for (let i = 1; i <= (n || 5); i++) {
        const t = i / ((n || 5) + 0.5), lx = len * t, ly = -len * 0.12 * 4 * t * (1 - t) * 0.5;
        [-1, 1].forEach((s) => { ctx.beginPath(); ctx.ellipse(lx, ly + s * len * 0.07, len * 0.1, len * 0.035, s * 0.6, 0, 6.283); ctx.fill(); });
      }
    });
  }
  function wcAloeSpears(ctx, x, y, h, color) {
    wc(ctx, 0.8, 0.6, () => {
      ctx.translate(x, y);
      [[-0.25, 1.0], [-0.08, 1.2], [0.1, 1.05], [0.28, 0.8], [-0.4, 0.7]].forEach(([a, k]) => {
        const g = ctx.createLinearGradient(0, 0, 0, -h * k);
        g.addColorStop(0, "#6fa86a"); g.addColorStop(1, color);
        ctx.fillStyle = g; ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-h * 0.05, 0); ctx.quadraticCurveTo(-h * 0.04, -h * k * 0.6, 0, -h * k); ctx.quadraticCurveTo(h * 0.04, -h * k * 0.6, h * 0.05, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      });
    });
  }
  function wcLemon(ctx, x, y, r, ang) {
    wc(ctx, 0.85, 0.6, () => {
      ctx.translate(x, y); ctx.rotate(ang || -0.4);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.25, r * 0.1, 0, 0, r);
      g.addColorStop(0, "#fff6b8"); g.addColorStop(1, "#ecd25a");
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.74, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#e3c84c"; ctx.beginPath(); ctx.ellipse(r * 0.97, 0, r * 0.13, r * 0.1, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(120,165,110,.85)"; ctx.beginPath(); ctx.ellipse(-r * 0.85, -r * 0.55, r * 0.5, r * 0.18, -0.5, 0, 6.283); ctx.fill();
    });
  }
  function wcHoney(ctx, x, y, r) {
    wc(ctx, 0.85, 0.4, () => {
      ctx.translate(x, y); ctx.fillStyle = "rgba(244,214,120,.9)"; ctx.strokeStyle = "rgba(205,160,70,.8)"; ctx.lineWidth = 2;
      [[0, 0], [r * 0.9, 0], [-r * 0.9, 0], [r * 0.45, r * 0.78], [-r * 0.45, r * 0.78], [r * 0.45, -r * 0.78], [-r * 0.45, -r * 0.78]].forEach(([hx, hy]) => {
        ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; ctx.lineTo(hx + r * 0.5 * Math.cos(a), hy + r * 0.5 * Math.sin(a)); } ctx.closePath(); ctx.fill(); ctx.stroke();
      });
    });
  }
  function paper(ctx, x, y, w, h, color, speck, rad) {
    ctx.fillStyle = color;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, rad || 0); else ctx.rect(x, y, w, h); ctx.fill();
    if (speck) {
      ctx.save(); ctx.clip();
      for (let i = 0; i < w * h / 120; i++) {
        ctx.globalAlpha = 0.08 + rnd(i) * 0.12; ctx.strokeStyle = rnd(i + 2) < 0.6 ? speck : "#fff";
        const sx = x + rnd(i + 0.1) * w, sy = y + rnd(i + 0.7) * h, a = rnd(i + 3) * 6.28, l = 2 + rnd(i + 4) * 9;
        ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * l, sy + Math.sin(a) * l); ctx.stroke();
      }
      ctx.restore();
    }
  }
  function textLines(ctx, text, x, y, maxW, lineH) {
    let line = "", yy = y; const out = [];
    text.split(" ").forEach((wd) => { const t = line ? line + " " + wd : wd; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = wd; } else line = t; });
    if (line) out.push(line);
    out.forEach((l) => { ctx.fillText(l, x, yy); yy += lineH; });
    return yy;
  }
  function dotted(ctx, x0, x1, y, color) { ctx.fillStyle = color; for (let x = x0; x <= x1; x += 16) { ctx.beginPath(); ctx.arc(x, y, 3.2, 0, 6.283); ctx.fill(); } }
  function arcText(ctx, text, cx, cy, radius, a0, a1, font, color) {
    ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const chars = [...text], widths = chars.map((c) => ctx.measureText(c).width), total = widths.reduce((s, w) => s + w, 0);
    let a = a0 + ((a1 - a0) - total / radius) / 2;
    chars.forEach((c, i) => {
      const am = a + widths[i] / radius / 2;
      ctx.save(); ctx.translate(cx + Math.cos(am) * radius, cy + Math.sin(am) * radius); ctx.rotate(am + Math.PI / 2); ctx.fillText(c, 0, 0); ctx.restore();
      a += widths[i] / radius;
    });
    ctx.restore();
  }

  // ---------- label painters (W = full circumference; u = 0.5 is the front) ----------
  // jar wrap labels: logical height h maps to the label band
  function jarWrap(cfg, paint) {
    const W = 4096, H = 512, h = cfg.labelH || 440, c = canvas(W, H), ctx = c.getContext("2d");
    ctx.scale(1, H / h);
    paint(ctx, W, h, W / 2);
    return c;
  }
  const PAINT = {
    calendula(cfg) {
      return jarWrap(cfg, (ctx, W, h, cx) => {
        paper(ctx, W * 0.03, 0, W * 0.94, h, "#f8efda");
        const P = (px, py) => [cx + (px - 335) * 1.95, (py - 20) / 260 * h];  // positions read off the photo
        [[30, 45, 30], [70, 40, 20], [40, 115, 22]].forEach(([x, y, r]) => wcPetals(ctx, ...P(x, y), r * 1.6, 12, "#f2b48a", "#e98a5a", 0.55, 0.24));
        wcSprig(ctx, ...P(85, 120), 140, -0.5, "#7f9b86", "rgba(120,155,135,.75)", 5);
        wcSprig(ctx, ...P(485, 95), 120, -2.7, "#7f9b86", "rgba(120,155,135,.75)", 5);
        [[220, 60, 18], [270, 70, 22]].forEach(([x, y, r]) => wcRose(ctx, ...P(x, y), r * 1.5, "rgba(232,150,165,.55)", "rgba(250,215,220,.4)"));
        wcPetals(ctx, ...P(600, 60), 54, 14, "#f6c24a", "#d9852a", 0.6, 0.2);
        [[565, 42], [585, 100], [520, 60]].forEach(([x, y]) => wcPetals(ctx, ...P(x, y), 16, 5, "#8fa6d8", "#f0d070", 0.5, 0.3));
        wcRose(ctx, ...P(605, 165), 52, "#c24a5a", "#f1a1aa"); wcRose(ctx, ...P(585, 220), 42, "#cf5867", "#f5b3ba");
        wcRose(ctx, ...P(305, 255), 38, "#c95b72", "#f3b1bf"); wcRose(ctx, ...P(352, 255), 36, "#c95b72", "#f3b1bf");
        [[60, 210], [110, 222]].forEach(([x, y]) => wcRose(ctx, ...P(x, y), 30, "rgba(220,120,140,.7)", "rgba(248,200,210,.5)"));
        wcSprig(ctx, ...P(460, 250), 90, -0.3, "#94ad9a", "rgba(140,170,150,.6)", 4);
        // sides & back: a lighter scatter so the wrap continues around
        for (let i = 0; i < 44; i++) {                 // the pattern continues evenly around the jar
          const x = W * 0.05 + ((i + 0.5) / 44) * W * 0.9 + (rnd(i) - 0.5) * 60; if (Math.abs(x - cx) < 720) continue;
          const y = (i % 2 ? 0.25 : 0.75) * h + (rnd(i + 0.5) - 0.5) * h * 0.35, k = i % 3;
          if (k === 0) wcRose(ctx, x, y, 22 + rnd(i) * 14, "rgba(205,95,115,.7)", "rgba(245,190,200,.5)");
          else if (k === 1) wcPetals(ctx, x, y, 26, 12, "#f3bd5a", "#d88a2c", 0.55, 0.22);
          else wcSprig(ctx, x, y, 90, rnd(i) * 6, "#86a08c", "rgba(130,160,140,.65)", 4);
        }
        ctx.fillStyle = "#3a3632"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `86px ${F.script}`; ctx.fillText("Rene's Potions & Lotions", cx, h * 0.42);
        ctx.font = `700 44px ${F.title}`; ctx.fillText("CALENDULA ROSE & VITAMIN E", cx, h * 0.6);
        ctx.fillText("FACIAL & BODY MOISTURIZER", cx, h * 0.72);
      });
    },
    lemon(cfg) {
      return jarWrap(cfg, (ctx, W, h, cx) => {
        paper(ctx, W * 0.03, 0, W * 0.94, h, "#f9f2d9");
        const P = (px, py) => [cx + (px - 310) * 2.1, (py - 20) / 260 * h];
        wcAloeSpears(ctx, ...P(65, 250), 190, "#b9dca7"); wcAloeSpears(ctx, ...P(550, 240), 180, "#b9dca7");
        wcPetals(ctx, ...P(42, 90), 34, 6, "#fbf5e6", "#e8d9a8", 0.5, 0.32);
        wcSprig(ctx, ...P(120, 95), 110, -0.3, "#9fb89a", "rgba(150,180,145,.6)", 4);
        wcLemon(ctx, ...P(275, 85), 46, -0.2); wcLemon(ctx, ...P(350, 95), 44, 0.3);
        wcPetals(ctx, ...P(215, 98), 10, 6, "#c0606a", "#9a4050", 0.5, 0.3);
        [[560, 45], [575, 85]].forEach(([x, y]) => wcPetals(ctx, ...P(x, y), 26, 6, "#f0c45a", "#c98a30", 0.55, 0.3));
        wcSprig(ctx, ...P(505, 70), 100, -2.4, "#9fb89a", "rgba(150,180,145,.6)", 4);
        wcPetals(ctx, ...P(140, 200), 20, 6, "#fbf1c8", "#e2b24a", 0.5, 0.3); wcPetals(ctx, ...P(172, 238), 18, 6, "#f2a0a8", "#e0b050", 0.5, 0.3);
        wcHoney(ctx, ...P(275, 250), 30);
        wcPetals(ctx, ...P(238, 252), 20, 6, "#e98a9a", "#f0c050", 0.5, 0.3); wcPetals(ctx, ...P(312, 254), 20, 6, "#e98a9a", "#f0c050", 0.5, 0.3);
        wcLemon(ctx, ...P(385, 240), 34, 0.2);
        for (let i = 0; i < 40; i++) {
          const x = W * 0.05 + ((i + 0.5) / 40) * W * 0.9 + (rnd(i + 9) - 0.5) * 60; if (Math.abs(x - cx) < 720) continue;
          const y = (i % 2 ? 0.28 : 0.72) * h + (rnd(i + 4.5) - 0.5) * h * 0.3, k = i % 3;
          if (k === 0) wcLemon(ctx, x, y, 30, rnd(i) * 3); else if (k === 1) wcAloeSpears(ctx, x, Math.max(y, h * 0.6), 120, "#b9dca7"); else wcHoney(ctx, x, y, 20);
        }
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#6a5a4e"; ctx.font = `84px ${F.script}`; ctx.fillText("Rene's Potions & Lotions", cx, h * 0.43);
        ctx.fillStyle = "#2f2d2a"; ctx.font = `700 44px ${F.title}`; ctx.fillText("LEMON ALOE HONEY", cx, h * 0.6);
        ctx.fillText("FACIAL & BODY MOISTURIZER", cx, h * 0.72);
      });
    },
    tallow(cfg) {
      return jarWrap(cfg, (ctx, W, h, cx) => {
        // front label (rounded kraft paper)
        const fw = W * 0.29;
        paper(ctx, cx - fw / 2, 4, fw, h - 8, "#d6c4a1", "#6b5638", 34);
        ctx.fillStyle = "#26211c"; ctx.strokeStyle = "#26211c"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `52px ${F.rustic}`; ctx.fillText("René's Potions & Lotions", cx, h * 0.2);
        drawCow(ctx, cx + 50, h * 0.45, 1.45, "#1d1a17");
        ctx.font = `84px ${F.rustic}`; ctx.fillText("Tallow Moisturizing Balm", cx, h * 0.6);
        ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(cx - 420, h * 0.69); ctx.quadraticCurveTo(cx, h * 0.66, cx + 430, h * 0.68); ctx.stroke();
        ctx.font = `54px ${F.rustic}`; ctx.fillText("with Sunscreen Estimated 30", cx, h * 0.84);
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 330, h * 0.91); ctx.lineTo(cx + 340, h * 0.9); ctx.stroke();
        // back label: ingredients
        const bx = W * 0.02, bw = W * 0.24;
        paper(ctx, bx, h * 0.12, bw, h * 0.76, "#d6c4a1", "#6b5638", 30);
        ctx.textAlign = "left"; ctx.fillStyle = "#2a2520";
        ctx.font = `700 34px ${F.sans}`; ctx.fillText("Ingredients:", bx + 40, h * 0.26);
        ctx.fillRect(bx + 40, h * 0.26 + 20, ctx.measureText("Ingredients:").width, 2.5);
        ctx.font = `500 30px ${F.sans}`;
        textLines(ctx, cfg.ingredients, bx + 40, h * 0.42, bw - 80, 40);
      });
    },
    // pump bottle label: front panel framed like the real one, ingredients printed on the front
    pump(cfg) {
      const W = 4096, H = 2048, h = 2350, c = canvas(W, H), ctx = c.getContext("2d");
      ctx.scale(1, H / h);
      const cx = W / 2, ink = "#3c3b3f";
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, h);
      // arched double frame (top and bottom)
      ctx.strokeStyle = ink; ctx.lineCap = "round";
      const fw = 600;
      [[8, 0], [3.5, 26]].forEach(([lw, off]) => {
        ctx.lineWidth = lw;
        ctx.beginPath(); ctx.moveTo(cx - fw - 20, 230 + off); ctx.lineTo(cx - fw + 40, 230 + off); ctx.quadraticCurveTo(cx - fw + 120, 120 + off, cx, 110 + off); ctx.quadraticCurveTo(cx + fw - 120, 120 + off, cx + fw - 40, 230 + off); ctx.lineTo(cx + fw + 20, 230 + off); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx - fw - 20, h - 230 - off); ctx.lineTo(cx - fw + 40, h - 230 - off); ctx.quadraticCurveTo(cx - fw + 120, h - 120 - off, cx, h - 110 - off); ctx.quadraticCurveTo(cx + fw - 120, h - 120 - off, cx + fw - 40, h - 230 - off); ctx.lineTo(cx + fw + 20, h - 230 - off); ctx.stroke();
      });
      // watercolor aloe rosette
      wc(ctx, 0.9, 0.8, () => {
        ctx.translate(cx, 900);
        [[-1.35, 0.75], [-1.0, 0.95], [-0.62, 1.1], [-0.25, 1.25], [0.12, 1.25], [0.5, 1.1], [0.88, 0.95], [1.25, 0.75], [-0.05, 0.9]].forEach(([a, k], i) => {
          const L = 330 * k, g = ctx.createLinearGradient(0, 0, 0, -L);
          g.addColorStop(0, i % 2 ? "#5f8f5a" : "#6d9c66"); g.addColorStop(1, i % 2 ? "#c7dfae" : "#b6d79f");
          ctx.save(); ctx.rotate(a * 0.75); ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(-34, 30); ctx.quadraticCurveTo(-30, -L * 0.55, 0, -L); ctx.quadraticCurveTo(30, -L * 0.55, 34, 30); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = "rgba(70,110,70,.5)"; ctx.lineWidth = 3; ctx.stroke();
          ctx.fillStyle = "rgba(255,255,255,.55)"; for (let s = 0.2; s < 0.9; s += 0.15) { ctx.beginPath(); ctx.arc(-24 * (1 - s), -L * s, 3, 0, 6.283); ctx.arc(24 * (1 - s), -L * s, 3, 0, 6.283); ctx.fill(); }
          ctx.restore();
        });
      });
      arcText(ctx, "Rene's Potions & Lotions", cx, 900, 470, Math.PI * 1.08, Math.PI * 1.92, `118px ${F.script}`, ink);
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink;
      dotted(ctx, cx - 560, cx + 560, 1060, ink);
      ctx.font = `700 210px ${F.title}`; ctx.fillText("ALOE MINT", cx, 1180);
      dotted(ctx, cx - 560, cx + 560, 1300, ink);
      ctx.font = `700 104px ${F.title}`; ctx.fillText(":AFTER SUN LOTION:", cx, 1370);
      dotted(ctx, cx - 560, cx + 560, 1440, ink);
      ctx.font = `700 70px ${F.title}`; ctx.fillText("INGREDIENTS:", cx, 1530);
      ctx.font = `700 46px ${F.title}`;
      const yEnd = textLines(ctx, cfg.ingredients.toUpperCase(), cx, 1610, 1180, 58);
      ctx.font = `700 64px ${F.title}`; ctx.fillText("1.76 oz.", cx, yEnd + 60);
      ctx.font = `78px ${F.script}`; ctx.fillText("Handcrafted in Anthem, Arizona", cx, yEnd + 170);
      return c;
    },
    pumpSticker() {                    // "With refillable airless pump" sticker on the clear cap
      const W = 4096, H = 256, c = canvas(W, H), ctx = c.getContext("2d"), cx = W / 2;
      ctx.fillStyle = "rgba(255,255,255,.96)"; ctx.fillRect(cx - 330, 20, 660, 216);
      ctx.fillStyle = "#222"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `500 74px ${F.sans}`;
      ctx.fillText("With refillable", cx, 85); ctx.fillText("airless pump", cx, 170);
      return c;
    },
    // lip balm wrap: pink flowers, blue teardrops and fern sprigs, orange flowers, a blue panel with the text
    lip(cfg) {
      const W = 4096, H = 2048, h = 3060, c = canvas(W, H), ctx = c.getContext("2d");
      ctx.scale(1, H / h);
      const cx = W / 2;
      ctx.fillStyle = "#fdf8f4"; ctx.fillRect(0, 0, W, h);
      // big, dense pattern like the real wrap (motifs about the width of the tube)
      const motifs = [];
      for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < 9; gx++) {
        const x = (gx + 0.5 + (gy % 2) * 0.5) / 9 * W + (rnd(gx * 7 + gy) - 0.5) * 120, y = (gy + 0.5) / 7 * h + (rnd(gx + gy * 13) - 0.5) * 160;
        if (Math.abs(x - cx) < 560) continue;
        motifs.push([x, y, (gx + gy * 2) % 5, gx * 31 + gy]);
      }
      motifs.forEach(([x, y, k, i]) => {
        if (k === 0) {                 // pink flower with a ring of orange dots
          wc(ctx, 1, 0, () => {
            ctx.translate(x, y); ctx.rotate(rnd(i) * 1.2); const r = 300 + rnd(i) * 90;
            for (let p = 0; p < 6; p++) { ctx.rotate(6.283 / 6); ctx.fillStyle = "#f3b3c0"; ctx.beginPath(); ctx.ellipse(0, -r * 0.55, r * 0.34, r * 0.5, 0, 0, 6.283); ctx.fill();
              ctx.strokeStyle = "#e0707f"; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(0, -r * 0.22); ctx.lineTo(0, -r * 0.72); ctx.stroke(); }
            ctx.fillStyle = "#f6f0e6"; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, 6.283); ctx.fill();
            ctx.fillStyle = "#e8913c"; for (let d = 0; d < 12; d++) { const a = d * 0.5236; ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2, 14, 0, 6.283); ctx.fill(); }
          });
        } else if (k === 1) {          // big blue teardrop / leaf
          wc(ctx, 0.95, 0, () => { ctx.translate(x, y); ctx.rotate(rnd(i) * 1.4 - 0.7); ctx.fillStyle = "#6c98cf"; ctx.beginPath(); ctx.moveTo(0, -520); ctx.quadraticCurveTo(300, 40, 0, 300); ctx.quadraticCurveTo(-300, 40, 0, -520); ctx.fill(); });
        } else if (k === 2) {          // blue fern sprig
          ctx.save(); ctx.translate(x, y); ctx.rotate(rnd(i) * 6);
          ctx.strokeStyle = "#5f8fca"; ctx.lineWidth = 14; ctx.beginPath(); ctx.moveTo(-320, 0); ctx.lineTo(320, 0); ctx.stroke();
          ctx.fillStyle = "#5f8fca"; for (let l = -250; l <= 250; l += 85) [-1, 1].forEach((sd) => { ctx.beginPath(); ctx.ellipse(l, sd * 60, 70, 26, sd * 0.7, 0, 6.283); ctx.fill(); });
          ctx.restore();
        } else if (k === 3) {          // orange flower
          wcPetals(ctx, x, y, 280, 16, "#f3a33f", "#f6d36a", 0.55, 0.2);
          wcPetals(ctx, x, y, 150, 14, "#f6d36a", "#e8913c", 0.5, 0.2);
        } else {                       // a few tiny orange crosses
          ctx.strokeStyle = "#e8913c"; ctx.lineWidth = 14;
          for (let q = 0; q < 3; q++) { const qx = x + (rnd(i + q) - 0.5) * 300, qy = y + (rnd(i + q + 9) - 0.5) * 300;
            ctx.beginPath(); ctx.moveTo(qx - 34, qy - 34); ctx.lineTo(qx + 34, qy + 34); ctx.moveTo(qx + 34, qy - 34); ctx.lineTo(qx - 34, qy + 34); ctx.stroke(); }
        }
      });
      // light-blue panel running along the tube, text written along it
      ctx.save(); ctx.translate(cx, h / 2); ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#8fb4df"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-1250, -400, 2500, 800, 400); else ctx.rect(-1250, -400, 2500, 800); ctx.fill();
      ctx.fillStyle = "#24365a"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `150px ${F.hand}`; ctx.fillText("Rene's Potions &", 0, -250); ctx.fillText("Lotions", 0, -100);
      ctx.font = `130px ${F.hand}`; ctx.fillText("Lip moisturizer", 0, 50);
      ctx.fillRect(-ctx.measureText("Lip moisturizer").width / 2, 120, ctx.measureText("Lip moisturizer").width, 8);
      ctx.font = `86px ${F.hand}`; textLines(ctx, "Ingredient: " + cfg.ingredients, 0, 220, 2200, 96);
      ctx.restore();
      return c;
    },
    lipSeal() {                        // blue "SAFETY SEAL" strip over the cap seam
      const W = 4096, H = 256, c = canvas(W, H), ctx = c.getContext("2d"), cx = W / 2;
      ctx.fillStyle = "#6f9fd6"; ctx.fillRect(cx - 1500, 0, 1800, H);
      ctx.fillStyle = "#ffffff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `700 120px ${F.sans}`;
      ctx.fillText("SAFETY SEAL", cx - 600, H / 2);
      return c;
    },
    // round ingredients sticker under the cream jars
    bottomSticker(cfg) {
      const S = 1024, c = canvas(S, S), ctx = c.getContext("2d");
      // drawn as-is: this reads correctly when the jar is tilted up to look underneath
      ctx.fillStyle = "#f7efdb"; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.47, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2f2a24"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = `600 64px ${F.sans}`; ctx.fillText("Ingredients:", S / 2, S * 0.27);
      const w = ctx.measureText("Ingredients:").width; ctx.fillRect(S / 2 - w / 2, S * 0.27 + 38, w, 4);
      ctx.font = `500 44px ${F.sans}`; textLines(ctx, cfg.ingredients, S / 2, S * 0.4, S * 0.72, 56);
      return c;
    },
  };
  function drawCow(ctx, x, y, s, color) {      // rubber-stamp cow facing left, as on the label
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color; ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(-34, -22);                                              // withers
    ctx.quadraticCurveTo(-42, -19, -47, -13);                          // neck dips toward the lowered head
    ctx.lineTo(-48, -21); ctx.lineTo(-51, -13);                        // horn
    ctx.lineTo(-56, -19); ctx.lineTo(-55, -11);                        // second horn
    ctx.quadraticCurveTo(-61, -8, -64, 0);                             // forehead
    ctx.quadraticCurveTo(-67, 7, -64, 10);                             // nose
    ctx.quadraticCurveTo(-58, 12, -53, 8);                             // muzzle / chin
    ctx.quadraticCurveTo(-49, 4, -45, 6);                              // throat
    ctx.quadraticCurveTo(-38, 11, -32, 13);                            // dewlap / chest
    ctx.lineTo(-31, 27); ctx.lineTo(-26, 27); ctx.lineTo(-25, 16);     // front legs
    ctx.lineTo(-22, 16); ctx.lineTo(-21, 27); ctx.lineTo(-16, 27); ctx.lineTo(-15, 15);
    ctx.quadraticCurveTo(10, 19, 30, 14);                              // belly
    ctx.lineTo(31, 27); ctx.lineTo(36, 27); ctx.lineTo(38, 16);        // hind legs
    ctx.lineTo(40, 17); ctx.lineTo(41, 27); ctx.lineTo(46, 27); ctx.lineTo(48, 8);
    ctx.quadraticCurveTo(51, -4, 50, -16);                             // rump
    ctx.quadraticCurveTo(49, -24, 41, -24);
    ctx.quadraticCurveTo(4, -25, -34, -22); ctx.closePath(); ctx.fill();   // flat back
    ctx.lineWidth = 2.4; ctx.lineCap = "round";                        // tail hanging down the rump
    ctx.beginPath(); ctx.moveTo(49, -18); ctx.quadraticCurveTo(54, 0, 52, 17); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(52, 19, 2.4, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-46, -9, 5, 2.3, -0.3, 0, Math.PI * 2); ctx.fill();   // ear
    ctx.globalCompositeOperation = "destination-out";                  // worn stamp-ink speckles
    for (let i = 0; i < 160; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12345.678;
      const px = -60 + (a - Math.floor(a)) * 108, py = -22 + (b - Math.floor(b)) * 36;
      ctx.globalAlpha = 0.25 + 0.35 * ((a * 7) % 1 + 1) % 1;
      ctx.beginPath(); ctx.arc(px, py, 0.35 + ((b * 3) % 1 + 1) % 1 * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- models (body radius 1; y up, bottom at 0) ----------
  function jarModel(c) {
    const J = c.jar, H = J.height, R = 1, parts = [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", cream: !J.glassTint, color: J.fill, shine: 20, env: 0.1,
        geo: lathe(profile([[0, J.base], { corner: [R - 0.07, J.base], rad: 0.05 }, { corner: [R - 0.07, H - 0.05], rad: 0.03 }, [0.88, H - 0.05], [0, H - 0.05]]), 96) },
      { kind: "solid", color: J.lid, metal: J.lidMetal, satin: J.lidSatin || 0, shine: J.lidShine || (J.lidMetal ? 90 : 60), env: J.lidEnv || (J.lidMetal ? 1.15 : 0.35),
        geo: lathe(profile([[0.93, H - 0.05], [R + 0.018, H - 0.05], { corner: [R + 0.018, H + J.lidH], rad: J.lidRound || 0.06 }, [0, H + J.lidH]]), 120) },
      { kind: "glass", tint: J.glassTint, tintAmt: J.glassTintAmt,
        geo: lathe(profile([[0, 0], { corner: [R, 0], rad: 0.07 }, { corner: [R, H - 0.04], rad: 0.03 }, [0.95, H], [0.95, H + 0.04]]), 120) },
      { kind: "label", onGlass: true, paint: c.paint, geo: band(R + 0.006, J.labelY0, J.labelY1) },
    ];
    if (c.bottom) parts.push({ kind: "label", onGlass: true, belowOnly: true, paint: "bottomSticker", geo: disc(0.74, -0.004, true) });
    return { height: H + J.lidH, parts, canSeeBottom: !!c.bottom };
  }
  function tubeModel(c) {
    const T = c.tube;
    return { height: T.capTop, parts: [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: T.body, shine: 50, env: 0.3,
        geo: lathe(profile([[0, 0], { corner: [1, 0], rad: 0.16 }, [1, T.split], [0.97, T.split + 0.02], [0, T.split + 0.02]]), 72) },
      { kind: "solid", color: T.cap, shine: 60, env: 0.35,
        geo: lathe(profile([[0.97, T.split + 0.05], [1.03, T.split + 0.05], { corner: [1.03, T.capTop], rad: 0.18 }, [0, T.capTop]]), 72) },
      { kind: "label", paint: c.paint, geo: band(1.007, T.labelY0, T.labelY1) },
      { kind: "label", paint: "lipSeal", geo: band(1.04, T.split - 0.35, T.split + 0.45) },
    ] };
  }
  function pumpModel(c) {
    const P = c.pump, B = P.bodyTop;
    return { height: P.capTop, parts: [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: P.body, shine: 45, env: 0.3,
        geo: lathe(profile([[0, 0], { corner: [0.97, 0], rad: 0.1 }, { corner: [1, 0.3], rad: 0.1 }, [1, B], [0.86, B + 0.04], [0, B + 0.04]]), 72) },
      { kind: "solid", color: P.pump, shine: 50, env: 0.3,                     // wide inner sleeve
        geo: lathe(profile([[0, B], [0.86, B], { corner: [0.86, P.sleeveTop], rad: 0.08 }, [0.58, P.sleeveTop], [0, P.sleeveTop]]), 64) },
      { kind: "solid", color: P.pump, shine: 50, env: 0.3,                     // narrow actuator on top
        geo: lathe(profile([[0, P.sleeveTop], [0.56, P.sleeveTop], { corner: [0.56, P.capTop - 0.22], rad: 0.12 }, [0, P.capTop - 0.22]]), 64) },
      { kind: "glass", geo: lathe(profile([[1.0, B - 0.02], { corner: [1.0, P.capTop], rad: 0.16 }, [0, P.capTop]]), 72) },
      { kind: "label", paint: c.paint, geo: band(1.006, P.labelY0, P.labelY1) },
      { kind: "label", onGlass: true, paint: "pumpSticker", geo: band(1.012, P.stickerY0, P.stickerY1) },
    ] };
  }
  const BUILD = { jar: jarModel, tube: tubeModel, pump: pumpModel };

  // ---------- GL plumbing ----------
  function compile(gl, type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function upload(gl, geo) {
    const mk = (data, target, T) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, new T(data), gl.STATIC_DRAW); return b; };
    return { pos: mk(geo.pos, gl.ARRAY_BUFFER, Float32Array), nor: mk(geo.nor, gl.ARRAY_BUFFER, Float32Array),
             uv: mk(geo.uv, gl.ARRAY_BUFFER, Float32Array), idx: mk(geo.idx, gl.ELEMENT_ARRAY_BUFFER, Uint16Array), n: geo.idx.length };
  }

  function mount(cv, cfg) {
    const gl = cv.getContext("webgl", { antialias: true, premultipliedAlpha: false, alpha: true });
    if (!gl) { const p = document.createElement("p"); p.textContent = "3D view isn't supported on this device."; cv.replaceWith(p); return { stop() {} }; }
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    const A = (n) => gl.getAttribLocation(prog, n), U = (n) => gl.getUniformLocation(prog, n);
    const loc = { pos: A("aPos"), nor: A("aNor"), uv: A("aUv") };
    const model = BUILD[cfg.type](cfg);
    const parts = model.parts.map((p) => Object.assign(p, { buf: upload(gl, p.geo) }));
    const an = gl.getExtension("EXT_texture_filter_anisotropic");
    let alive = true;

    function paintAll() {
      parts.forEach((p) => {
        if (!p.paint) return;
        if (!p.tex) p.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, p.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, PAINT[p.paint](cfg));
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      });
    }
    // paint the labels once the label fonts are ready (or after a short wait, whichever comes first)
    let painted = false;
    const paintOnce = () => { if (!painted && alive) { painted = true; paintAll(); } };
    if (document.fonts && document.fonts.load) {
      Promise.all(['48px "Pinyon Script"', '700 40px "Cinzel"', '48px "Parisienne"', '40px "Patrick Hand"', '500 20px "Nunito Sans"'].map((f) => document.fonts.load(f)))
        .then(paintOnce, paintOnce);
      setTimeout(paintOnce, 1500);
    } else paintOnce();

    // framing + controls
    const FOV = 0.55, extent = Math.max(model.height, 2.0), baseDist = 2.4 * extent + 0.9;
    // on narrow (phone) screens the camera backs up until the full width fits, with a little room to spare
    const fitDist = (aspect) => { const t = Math.tan(FOV / 2) * aspect * 0.86; return Math.max(baseDist, 1.03 * Math.sqrt(1 + 1 / (t * t))); };
    const clampZoom = (z) => Math.max(0.6, Math.min(1.6, z));
    const minPitch = model.canSeeBottom ? -1.25 : -0.5;
    let yaw = cfg.startYaw == null ? -0.5 : cfg.startYaw, pitch = cfg.startPitch != null ? cfg.startPitch : model.height > 2.5 ? 0.14 : 0.3, zoom = 1, vy = 0;
    let lastInput = -1e9, dragging = false, lx = 0, ly = 0, pinchD = 0;
    cv.style.touchAction = "none";
    const ac = new AbortController(), opt = (o) => Object.assign({ signal: ac.signal }, o || {});
    cv.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; cv.setPointerCapture(e.pointerId); lastInput = performance.now(); }, opt());
    cv.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      yaw += dx * 0.01; pitch = Math.max(minPitch, Math.min(1.2, pitch + dy * 0.008)); vy = dx * 0.01; lastInput = performance.now();
    }, opt());
    const end = () => { dragging = false; lastInput = performance.now(); };
    cv.addEventListener("pointerup", end, opt()); cv.addEventListener("pointercancel", end, opt());
    cv.addEventListener("wheel", (e) => { e.preventDefault(); zoom = clampZoom(zoom * (1 + e.deltaY * 0.001)); lastInput = performance.now(); }, opt({ passive: false }));
    cv.addEventListener("touchstart", (e) => { if (e.touches.length === 2) pinchD = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, opt({ passive: true }));
    cv.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 2) return;
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchD) zoom = clampZoom(zoom * pinchD / d);
      pinchD = d; dragging = false;
    }, opt({ passive: true }));

    function draw(part, proj, view, mdl) {
      const b = part.buf;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.nor); gl.enableVertexAttribArray(loc.nor); gl.vertexAttribPointer(loc.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.enableVertexAttribArray(loc.uv); gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx);
      const m = part.kind === "shadow" ? M.rotY(0) : mdl;
      gl.uniformMatrix4fv(U("uProj"), false, proj); gl.uniformMatrix4fv(U("uView"), false, view);
      gl.uniformMatrix4fv(U("uModel"), false, m); gl.uniformMatrix3fv(U("uNormal"), false, M.normal3(M.mul(view, m)));
      gl.uniform3fv(U("uColor"), part.color || [1, 1, 1]);
      gl.uniform3fv(U("uTint"), part.tint || [1, 1, 1]); gl.uniform1f(U("uGlassTint"), part.tintAmt || 0);
      gl.uniform1f(U("uMetal"), part.metal ? 1 : 0); gl.uniform1f(U("uShine"), part.shine || 40);
      gl.uniform1f(U("uSatin"), part.satin || 0);
      gl.uniform1f(U("uEnv"), part.env == null ? 0.3 : part.env);
      gl.uniform1f(U("uUseTex"), part.tex ? 1 : 0);
      if (part.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, part.tex); gl.uniform1i(U("uTex"), 0); }
      gl.uniform1f(U("uMode"), part.kind === "glass" ? 1 : part.kind === "shadow" ? 2 : part.cream ? 3 : 0);
      gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    }

    let last = performance.now();
    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!dragging) { vy *= 0.92; yaw += vy; if (now - lastInput > 2500) yaw += dt * 0.35; }
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = cv.clientWidth || 1, h = cv.clientHeight || 1;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const proj = M.persp(FOV, w / h, 0.1, 100), dist = fitDist(w / h) * zoom;
      const view = M.mul(M.trans(0, 0, -dist), M.mul(M.rotX(pitch), M.trans(0, -model.height / 2, 0)));
      const mdl = M.rotY(yaw);
      if (pitch > -0.05) { gl.depthMask(false); draw(parts[0], proj, view, mdl); gl.depthMask(true); }
      gl.disable(gl.CULL_FACE);
      parts.filter((p) => p.kind === "solid").forEach((p) => draw(p, proj, view, mdl));
      parts.filter((p) => p.kind === "label" && !p.onGlass).forEach((p) => draw(p, proj, view, mdl));
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CW);
      gl.depthMask(false); parts.filter((p) => p.kind === "glass").forEach((p) => draw(p, proj, view, mdl)); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      parts.filter((p) => p.kind === "label" && p.onGlass && (!p.belowOnly || pitch < -0.02)).forEach((p) => draw(p, proj, view, mdl));
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { stop() { alive = false; ac.abort(); const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); } };
  }

  // ---------- the products (proportions measured from the product photos) ----------
  window.PRODUCTS_3D = {
    "calendula-rose": {
      type: "jar", paint: "calendula", bottom: true,
      jar: { height: 1.0, lidH: 0.72, base: 0.05, labelY0: 0.23, labelY1: 0.83, fill: [1.0, 0.995, 0.985],
             lid: [1.0, 0.77, 0.36], lidMetal: true, lidSatin: 0.55, lidRound: 0.05 },
      ingredients: "Organic rose water, calendula flower infused organic extra virgin olive oil, emulsifying wax, organic vitamin E oil, preservative (for freshness)",
    },
    "lemon-aloe-honey": {
      type: "jar", paint: "lemon", bottom: true,
      jar: { height: 1.0, lidH: 0.72, base: 0.05, labelY0: 0.23, labelY1: 0.83, fill: [1.0, 0.995, 0.985],
             lid: [0.86, 0.88, 0.92], lidMetal: true, lidSatin: 0.3, lidRound: 0.05 },
      ingredients: "Freshly harvested aloe vera gel, sunflower seed oil, vegetable glycerin, raw unpasteurized manuka honey, organic lemon peel extract, organic vitamin E oil, emulsifying wax, preservative (for freshness)",
    },
    "tallow-balm": {
      type: "jar", paint: "tallow", startYaw: -0.4, labelH: 380,
      jar: { height: 1.0, lidH: 0.66, base: 0.12, labelY0: 0.16, labelY1: 0.84, fill: [0.13, 0.065, 0.03],
             lid: [0.035, 0.035, 0.04], lidMetal: false, lidShine: 140, lidEnv: 1.0, lidRound: 0.1,
             glassTint: [0.32, 0.15, 0.05], glassTintAmt: 0.6 },
      ingredients: "Grass-fed beef tallow, organic virgin coconut oil, non-nano zinc oxide, carrot seed oil, organic red raspberry seed oil, beeswax, organic vitamin E oil",
    },
    "aloe-mint": {
      type: "pump", paint: "pump",
      pump: { bodyTop: 4.75, sleeveTop: 5.75, capTop: 7.2, labelY0: 0.45, labelY1: 4.45, stickerY0: 5.75, stickerY1: 6.55,
              body: [0.97, 0.97, 0.96], pump: [0.98, 0.98, 0.98] },
      ingredients: "Distilled water, fresh homegrown aloe vera gel, spearmint infused sunflower seed oil, emulsifying wax, peppermint essential oil, preservative (for freshness)",
    },
    "lip-moisturizer": {
      type: "tube", paint: "lip",
      tube: { split: 5.3, capTop: 8.0, labelY0: 0.25, labelY1: 5.05, body: [0.97, 0.97, 0.95], cap: [0.97, 0.97, 0.95] },
      ingredients: "Avocado oil, Aloe Vera in Grape seed oil, Beeswax, Mango butter, Carrot seed oil, Vitamin E oil",
    },
  };
  window.Viewer3D = { mount };
})();
