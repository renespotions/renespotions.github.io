// Small self-contained WebGL viewer for 3D product models (no libraries).
// Every model is a surface of revolution (jar, tube, pump bottle) built from simple
// profiles, with a label drawn on a canvas and wrapped around it.
// Drag to rotate, scroll / pinch to zoom; it turns slowly on its own when idle.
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
  // Profile: [r, y] points, or {corner:[r, y], rad} for a rounded corner.
  function profile(spec) {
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
  function disc(r, y) {
    return { pos: [-r, y, -r, r, y, -r, r, y, r, -r, y, r], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
             uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 2, 1, 0, 3, 2] };
  }
  function band(r, y0, y1) {
    const pts = []; for (let i = 0; i <= 8; i++) pts.push([r, y0 + (y1 - y0) * i / 8]);
    return lathe(pts, 128);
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
    uniform vec3 uColor; uniform float uMetal, uShine, uEnv, uMode, uGlassTint;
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
      c *= 1.0 - 0.5 * exp(-pow((az - 0.1) * 4.0, 2.0)) * smoothstep(0.05, 0.45, up);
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
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 col; float a = base.a;
      if (uMetal > 0.5) {
        col = base.rgb * env(R) * uEnv + mix(base.rgb, vec3(1.0), 0.4) * spec * 0.9;
        col = col / (1.0 + col * 0.18);
      } else {
        col = base.rgb * dif + env(R) * (0.04 + fres) * uEnv + vec3(spec) * 0.3;
      }
      if (uMode > 0.5) {                       // glass: see-through, shiny at the edges, optional tint
        col = mix(env(R) * 0.9, uTint, uGlassTint * 0.6) + vec3(spec) * 0.9;
        a = clamp(0.08 + uGlassTint * 0.35 + fres * 0.7 + spec * 0.6, 0.0, 0.92);
      }
      gl_FragColor = vec4(col, a);
    }`;

  // ---------- label artwork ----------
  function leafy(ctx, r, color) {
    ctx.strokeStyle = "#8aa37a"; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(-r, r * 0.4); ctx.quadraticCurveTo(0, -r * 0.2, r, -r * 0.5); ctx.stroke();
    ctx.fillStyle = color || "rgba(125,160,110,.85)";
    for (let i = 0; i < 4; i++) { const t = -0.7 + i * 0.5; ctx.beginPath(); ctx.ellipse(t * r, -t * r * 0.35 + (i % 2 ? -1 : 1) * r * 0.18, r * 0.28, r * 0.12, (i % 2 ? -0.6 : 0.6), 0, 6.283); ctx.fill(); }
  }
  function petals(ctx, n, r, len, wid, fill, center, centerR) {
    ctx.fillStyle = fill;
    for (let i = 0; i < n; i++) { ctx.rotate(6.283 / n); ctx.beginPath(); ctx.ellipse(0, -r * len, r * wid, r * len * 0.85, 0, 0, 6.283); ctx.fill(); }
    ctx.fillStyle = center; ctx.beginPath(); ctx.arc(0, 0, r * centerR, 0, 6.283); ctx.fill();
  }
  function drawFlower(ctx, x, y, r, kind) {
    ctx.save(); ctx.translate(x, y);
    switch (kind) {
      case "rose": {
        const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
        g.addColorStop(0, "#c2566b"); g.addColorStop(1, "#ee9fac");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
        ctx.strokeStyle = "rgba(150,50,70,.55)"; ctx.lineWidth = r * 0.12;
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.3 + i * 0.22), i, i + 4.2); ctx.stroke(); }
        break;
      }
      case "calendula": petals(ctx, 14, r, 0.6, 0.2, "#f0a830", "#b0662a", 0.32); break;
      case "blossom": petals(ctx, 5, r, 0.5, 0.32, "#f7d9de", "#e8b04a", 0.2); break;
      case "pinkflower": petals(ctx, 6, r, 0.55, 0.3, "#f2a7b8", "#f0a830", 0.25); break;
      case "bluebloom": petals(ctx, 6, r, 0.55, 0.28, "#7fa7d6", "#f3d36b", 0.22); break;
      case "sunflower": petals(ctx, 12, r, 0.62, 0.22, "#f6c445", "#8a5a2b", 0.36); break;
      case "lemon": {
        ctx.rotate(-0.4);
        const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        g.addColorStop(0, "#fff3a0"); g.addColorStop(1, "#f2cc3a");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.72, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = "#e5b92e"; ctx.beginPath(); ctx.ellipse(r * 0.98, 0, r * 0.14, r * 0.1, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = "rgba(125,160,110,.9)"; ctx.beginPath(); ctx.ellipse(-r * 0.9, -r * 0.55, r * 0.45, r * 0.16, -0.6, 0, 6.283); ctx.fill();
        break;
      }
      case "aloe": {
        ctx.fillStyle = "rgba(120,170,120,.9)"; ctx.strokeStyle = "rgba(70,110,70,.6)"; ctx.lineWidth = r * 0.04;
        [-0.9, -0.5, -0.15, 0.15, 0.5, 0.9].forEach((a, i) => {
          const L = r * (i === 2 || i === 3 ? 1.5 : 1.1);
          ctx.save(); ctx.rotate(a * 0.7); ctx.beginPath(); ctx.moveTo(-r * 0.12, r * 0.5); ctx.quadraticCurveTo(-r * 0.1, -L * 0.3, 0, -L); ctx.quadraticCurveTo(r * 0.1, -L * 0.3, r * 0.12, r * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
        });
        break;
      }
      case "honey": {
        ctx.fillStyle = "rgba(232,170,50,.75)"; ctx.strokeStyle = "rgba(180,120,30,.6)"; ctx.lineWidth = r * 0.06;
        [[0, 0], [r * 0.9, 0], [r * 0.45, r * 0.78], [-r * 0.45, r * 0.78]].forEach(([hx, hy]) => {
          ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.lineTo(hx + r * 0.5 * Math.cos(a), hy + r * 0.5 * Math.sin(a)); } ctx.closePath(); ctx.fill(); ctx.stroke();
        });
        break;
      }
      case "mint": leafy(ctx, r, "rgba(110,170,120,.9)"); break;
      case "blueblob": { ctx.fillStyle = "rgba(110,150,210,.55)"; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.6, 0.5, 0, 6.283); ctx.fill(); break; }
      default: leafy(ctx, r);
    }
    ctx.restore();
  }
  function drawCow(ctx, x, y, s, color) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0, 0, 34, 18, 0, 0, 6.283); ctx.fill();            // body
    ctx.beginPath(); ctx.ellipse(36, -8, 13, 10, -0.3, 0, 6.283); ctx.fill();       // head
    ctx.fillRect(40, -22, 3, 8); ctx.fillRect(30, -22, 3, 8);                          // horns
    [[-26, 12], [-14, 12], [14, 12], [24, 12]].forEach(([lx, ly]) => ctx.fillRect(lx, ly, 5, 18));  // legs
    ctx.lineWidth = 2.5; ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(-33, -6); ctx.quadraticCurveTo(-44, 4, -40, 18); ctx.stroke(); // tail
    ctx.restore();
  }

  function labelTexture(cfg) {
    const L = cfg.label, W = 4096, H = L.canvasH || 512;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    ctx.scale(1, H / L.logicalH);
    const h = L.logicalH, cx = W * 0.5, clear = L.clear == null ? 470 : L.clear;
    const panels = (L.panels || [[L.start, L.end]]).map(([a, b]) => [W * a, W * b]);
    const rnd = (s) => { const x = Math.sin(s * 99.13 + 7.7) * 43758.5; return x - Math.floor(x); };
    const inPanel = (x) => panels.some(([a, b]) => x > a + 10 && x < b - 10);
    panels.forEach(([a, b]) => { ctx.fillStyle = L.paper; ctx.fillRect(a, 0, b - a, h); });
    if (L.texture) {
      panels.forEach(([a, b], pi) => {
        for (let i = 0; i < (b - a) * 0.8; i++) {
          ctx.globalAlpha = 0.05 + rnd(i * 3 + pi) * 0.06; ctx.fillStyle = rnd(i + pi * 7) < 0.5 ? L.speck || "#000" : "#fff";
          ctx.fillRect(a + rnd(i + 0.3 + pi) * (b - a), rnd(i + 0.7 + pi) * h, 2 + rnd(i) * 2, 2);
        }
      });
      ctx.globalAlpha = 1;
    }
    if (L.wash) {
      L.wash.forEach((col, k) => {
        for (let i = 0; i < 12; i++) {
          const x = W * ((i * 0.083 + k * 0.03) % 1), y = L.pattern ? rnd(i * 5 + k) * h : ((i + k) % 2 ? h * 0.15 : h * 0.85);
          if (!inPanel(x) || Math.abs(x - cx) < clear - 30) continue;
          const R = L.pattern ? 160 : 90, g = ctx.createRadialGradient(x, y, 4, x, y, R);
          g.addColorStop(0, col); g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
        }
      });
    }
    if (L.flowers) {
      const kinds = L.flowers;
      if (L.pattern) {                          // scattered all over (e.g. lip balm wrap)
        for (let i = 0; i < 420; i++) {
          const x = rnd(i) * W, y = rnd(i + 0.5) * h;
          if (!inPanel(x) || Math.abs(x - cx) < clear) continue;
          drawFlower(ctx, x, y, 34 + rnd(i + 2) * 40, kinds[i % kinds.length]);
        }
      } else {                                  // along the top and bottom edges
        panels.forEach(([a, b]) => {
          const n = Math.max(2, Math.round((b - a) / 85));
          for (let i = 0; i < n; i++) {
            const x = a + 40 + (i / (n - 1)) * (b - a - 80), top = i % 2 === 0;
            if (Math.abs(x - cx) < clear) continue;
            drawFlower(ctx, x + (rnd(i) - 0.5) * 30, top ? 26 + rnd(i + 3) * 20 : h - 26 - rnd(i + 7) * 20, 16 + rnd(i + 1) * 12, kinds[i % kinds.length]);
          }
        });
      }
      if (L.clusters !== false) {               // a bouquet on each side of the front text
        [[cx - clear - 50, h * 0.5], [cx + clear + 50, h * 0.5]].forEach(([x, y], k) => {
          if (!inPanel(x)) return;
          const s = k ? 1 : -1;
          drawFlower(ctx, x + s * 30, y - 95, 26, "leaf"); drawFlower(ctx, x - s * 20, y + 95, 28, "leaf");
          drawFlower(ctx, x, y - 40, 40, kinds[0]); drawFlower(ctx, x + s * 55, y + 35, 32, kinds[1 % kinds.length]);
          drawFlower(ctx, x - s * 35, y + 55, 22, kinds[2 % kinds.length]); drawFlower(ctx, x + s * 70, y - 70, 20, kinds[2 % kinds.length]);
        });
      }
    }
    if (L.frame) {                              // thin double frame around the front panel
      ctx.strokeStyle = L.ink; ctx.globalAlpha = 0.7;
      const fw = L.frame.w, fh = h * L.frame.h, fy = (h - fh) / 2;
      ctx.lineWidth = 4; ctx.strokeRect(cx - fw / 2, fy, fw, fh);
      ctx.lineWidth = 1.5; ctx.strokeRect(cx - fw / 2 + 12, fy + 12, fw - 24, fh - 24);
      ctx.globalAlpha = 1;
    }

    // front text (and optional emblem)
    ctx.save();
    if (L.vertical) { ctx.translate(cx, h / 2); ctx.rotate(-Math.PI / 2); ctx.translate(-cx, -h / 2); }
    if (L.oval) {
      ctx.fillStyle = L.oval; ctx.beginPath(); ctx.ellipse(cx, h / 2, L.ovalW / 2, L.ovalH / 2, 0, 0, 6.283); ctx.fill();
    }
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = L.ink;
    const fam = '"Cormorant Garamond", Georgia, serif';
    if (L.emblem === "aloe") drawFlower(ctx, cx, h * (L.emblemY || 0.2), L.emblemSize || 70, "aloe");
    if (L.emblem === "cow") drawCow(ctx, cx, h * (L.emblemY || 0.4), L.emblemSize || 1, L.ink);
    ctx.font = `italic 600 ${L.brandSize}px ${fam}`;
    ctx.fillText(L.brand, cx, h * (L.brandY || 0.3));
    let y = h * (L.titleY || 0.52);
    (L.title || []).forEach((line) => {
      const big = typeof line === "object";
      const txt = big ? line.t : line, size = big ? line.size : L.titleSize;
      ctx.font = big && line.italic ? `italic 700 ${size}px ${fam}` : `700 ${size}px ${fam}`;
      ctx.fillText(big && line.keepCase ? txt : txt.toUpperCase(), cx, y);
      y += size * 1.12;
    });
    if (L.sub) { ctx.font = `italic 600 ${L.subSize}px ${fam}`; ctx.fillText(L.sub, cx, y + L.subSize * 0.2); }
    ctx.restore();

    // back panel: ingredients
    if (cfg.ingredients) {
      const [ia, ib] = (L.ingredientsAt || [L.start + 0.015, L.start + 0.2]).map((u) => u * W);
      const w = ib - ia, size = L.ingSize || 24;
      ctx.textAlign = "left"; ctx.fillStyle = L.ink; ctx.textBaseline = "middle";
      ctx.font = `700 ${size * 1.25}px ${fam}`; ctx.fillText("Ingredients:", ia, h * (L.ingY || 0.2));
      ctx.font = `500 ${size}px "Nunito Sans", Arial, sans-serif`;
      let line = "", yy = h * (L.ingY || 0.2) + size * 1.6;
      cfg.ingredients.split(" ").forEach((wd) => {
        const t = line ? line + " " + wd : wd;
        if (ctx.measureText(t).width > w) { ctx.fillText(line, ia, yy); line = wd; yy += size * 1.25; } else line = t;
      });
      if (line) ctx.fillText(line, ia, yy);
    }
    return cv;
  }

  // ---------- models (sizes in body-radius units; y up, bottom at 0) ----------
  function jarModel(J) {
    const H = J.height, R = 1;
    return { height: H + J.lidH, parts: [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: J.fill, shine: 30, env: 0.15,
        geo: lathe(profile([[0, J.base], [R - 0.05, J.base], { corner: [R - 0.05, H - 0.02], rad: 0.03 }, [0.9, H - 0.02], [0, H - 0.02]]), 96) },
      { kind: "solid", color: J.lid, metal: J.lidMetal, shine: J.lidShine || (J.lidMetal ? 90 : 60), env: J.lidEnv || (J.lidMetal ? 1.15 : 0.35),
        geo: lathe(profile([[0.9, H - 0.03], [R + 0.012, H - 0.03], { corner: [R + 0.012, H + J.lidH], rad: J.lidRound || 0.06 }, [0, H + J.lidH]]), 96) },
      { kind: "glass", tint: J.glassTint, tintAmt: J.glassTintAmt,
        geo: lathe(profile([[0, 0], { corner: [R, 0], rad: 0.08 }, { corner: [R, H - 0.03], rad: 0.02 }, [0.96, H + 0.02]]), 96) },
      { kind: "label", geo: band(R + 0.006, J.labelY0, J.labelY1) },
    ] };
  }
  function tubeModel(T) {            // lip balm stick
    return { height: T.capTop, parts: [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: T.body, shine: 50, env: 0.3,
        geo: lathe(profile([[0, 0], { corner: [1, 0], rad: 0.18 }, [1, T.split], [0.97, T.split + 0.02], [0, T.split + 0.02]]), 72) },
      { kind: "solid", color: T.cap, shine: 60, env: 0.35,
        geo: lathe(profile([[0.97, T.split + 0.05], [1.03, T.split + 0.05], { corner: [1.03, T.capTop], rad: 0.3 }, [0, T.capTop]]), 72) },
      { kind: "label", geo: band(1.007, T.labelY0, T.labelY1) },
    ] };
  }
  function pumpModel(P) {            // airless pump bottle with a clear cap
    const B = P.bodyTop;
    return { height: P.capTop, parts: [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: P.body, shine: 45, env: 0.3,
        geo: lathe(profile([[0, 0], { corner: [0.96, 0], rad: 0.12 }, { corner: [1, 0.3], rad: 0.1 }, [1, B], [0.9, B + 0.04], [0, B + 0.04]]), 72) },
      { kind: "solid", color: P.collar, shine: 70, env: 0.4,
        geo: lathe(profile([[0.9, B], [1.025, B], [1.025, B + 0.18], [0.62, B + 0.18]]), 72) },
      { kind: "solid", color: P.pump, shine: 50, env: 0.3,
        geo: lathe(profile([[0, B + 0.18], [0.6, B + 0.18], { corner: [0.6, P.capTop - 0.3], rad: 0.18 }, [0, P.capTop - 0.3]]), 64) },
      { kind: "glass",
        geo: lathe(profile([[1.0, B + 0.18], { corner: [1.0, P.capTop], rad: 0.22 }, [0, P.capTop]]), 72) },
      { kind: "label", geo: band(1.007, P.labelY0, P.labelY1) },
    ] };
  }
  const BUILD = { jar: (c) => jarModel(c.jar), tube: (c) => tubeModel(c.tube), pump: (c) => pumpModel(c.pump) };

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

  function mount(canvas, cfg) {
    const gl = canvas.getContext("webgl", { antialias: true, premultipliedAlpha: false, alpha: true });
    if (!gl) { const p = document.createElement("p"); p.textContent = "3D view isn't supported on this device."; canvas.replaceWith(p); return { stop() {} }; }
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    const A = (n) => gl.getAttribLocation(prog, n), U = (n) => gl.getUniformLocation(prog, n);
    const loc = { pos: A("aPos"), nor: A("aNor"), uv: A("aUv") };
    const model = BUILD[cfg.type || "jar"](cfg);
    const parts = model.parts.map((p) => Object.assign(p, { buf: upload(gl, p.geo) }));

    const tex = gl.createTexture();
    function makeTexture() {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, labelTexture(cfg));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension("EXT_texture_filter_anisotropic");
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    makeTexture();
    if (document.fonts && document.fonts.load) {
      Promise.all(['italic 600 40px "Cormorant Garamond"', '700 40px "Cormorant Garamond"', '500 20px "Nunito Sans"'].map((f) => document.fonts.load(f)))
        .then(makeTexture).catch(() => {});
    }

    // framing: fit the whole object comfortably
    const extent = Math.max(model.height, 2.0);
    const baseDist = 2.4 * extent + 0.9, minD = baseDist * 0.6, maxD = baseDist * 1.6;
    let yaw = cfg.startYaw == null ? -0.55 : cfg.startYaw, pitch = model.height > 2 ? 0.16 : 0.32, dist = baseDist, vy = 0;
    let lastInput = -1e9, dragging = false, lx = 0, ly = 0, pinchD = 0;
    canvas.style.touchAction = "none";
    const ac = new AbortController(), opt = (o) => Object.assign({ signal: ac.signal }, o || {});
    canvas.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); lastInput = performance.now(); }, opt());
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      yaw += dx * 0.01; pitch = Math.max(-0.5, Math.min(1.2, pitch + dy * 0.008)); vy = dx * 0.01; lastInput = performance.now();
    }, opt());
    const end = () => { dragging = false; lastInput = performance.now(); };
    canvas.addEventListener("pointerup", end, opt()); canvas.addEventListener("pointercancel", end, opt());
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); dist = Math.max(minD, Math.min(maxD, dist * (1 + e.deltaY * 0.001))); lastInput = performance.now(); }, opt({ passive: false }));
    canvas.addEventListener("touchstart", (e) => { if (e.touches.length === 2) pinchD = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, opt({ passive: true }));
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 2) return;
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchD) dist = Math.max(minD, Math.min(maxD, dist * pinchD / d));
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
      gl.uniform1f(U("uEnv"), part.env == null ? 0.3 : part.env);
      gl.uniform1f(U("uUseTex"), part.kind === "label" ? 1 : 0);
      gl.uniform1f(U("uMode"), part.kind === "glass" ? 1 : part.kind === "shadow" ? 2 : 0);
      gl.drawElements(gl.TRIANGLES, b.n, gl.UNSIGNED_SHORT, 0);
    }

    let last = performance.now(), alive = true;
    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!dragging) { vy *= 0.92; yaw += vy; if (now - lastInput > 2500) yaw += dt * 0.35; }
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const proj = M.persp(0.55, w / h, 0.1, 100);
      const view = M.mul(M.trans(0, 0, -dist), M.mul(M.rotX(pitch), M.trans(0, -model.height / 2, 0)));
      const mdl = M.rotY(yaw);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U("uTex"), 0);
      gl.depthMask(false); draw(parts[0], proj, view, mdl); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      parts.filter((p) => p.kind === "solid").forEach((p) => draw(p, proj, view, mdl));
      parts.filter((p) => p.kind === "label").forEach((p) => draw(p, proj, view, mdl));
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CW);
      gl.depthMask(false); parts.filter((p) => p.kind === "glass").forEach((p) => draw(p, proj, view, mdl)); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      if (cfg.type === "jar" || !cfg.type) parts.filter((p) => p.kind === "label").forEach((p) => draw(p, proj, view, mdl)); // jar labels sit on the glass
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { stop() { alive = false; ac.abort(); const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); } };
  }

  // ---------- the products ----------
  const INK = "#3d3a33";
  window.PRODUCTS_3D = {
    "calendula-rose": {
      type: "jar",
      jar: { height: 0.66, lidH: 0.34, base: 0.1, labelY0: 0.12, labelY1: 0.55, fill: [0.97, 0.95, 0.88], lid: [1.0, 0.76, 0.36], lidMetal: true },
      label: { start: 0.07, end: 0.93, logicalH: 300, paper: "#fbf7ec", ink: INK, texture: true,
               brand: "Rene's Potions & Lotions", brandSize: 72, title: ["Calendula Rose & Vitamin E", "Facial & Body Moisturizer"], titleSize: 44,
               flowers: ["rose", "calendula", "blossom", "leaf"], wash: ["rgba(240,170,180,.35)", "rgba(245,200,120,.3)", "rgba(170,200,160,.25)"] },
      ingredients: "Organic rose water, organic extra virgin olive oil infused with calendula flowers, emulsifying wax, organic vitamin E oil, preservative (for freshness)",
    },
    "lemon-aloe-honey": {
      type: "jar",
      jar: { height: 0.66, lidH: 0.34, base: 0.1, labelY0: 0.12, labelY1: 0.55, fill: [0.97, 0.96, 0.9], lid: [0.86, 0.88, 0.92], lidMetal: true },
      label: { start: 0.07, end: 0.93, logicalH: 300, paper: "#fbf8ee", ink: INK, texture: true,
               brand: "Rene's Potions & Lotions", brandSize: 72, title: ["Lemon Aloe Honey", "Facial & Body Moisturizer"], titleSize: 44,
               flowers: ["lemon", "aloe", "honey", "blossom", "leaf"], wash: ["rgba(245,220,120,.35)", "rgba(170,205,150,.3)", "rgba(240,190,170,.22)"] },
      ingredients: "Freshly harvested aloe vera gel, sunflower seed oil, vegetable glycerin, raw unpasteurized manuka honey, organic lemon peel extract, organic vitamin E oil, emulsifying wax, preservative (for freshness)",
    },
    "tallow-balm": {
      type: "jar", startYaw: -0.45,
      jar: { height: 0.8, lidH: 0.4, base: 0.1, labelY0: 0.2, labelY1: 0.66, fill: [0.2, 0.1, 0.04],
             lid: [0.05, 0.05, 0.055], lidMetal: false, lidShine: 120, lidEnv: 0.9, lidRound: 0.08,
             glassTint: [0.45, 0.22, 0.06], glassTintAmt: 0.5 },
      label: { panels: [[0.36, 0.64], [0.02, 0.2]], start: 0.36, end: 0.64, logicalH: 300, paper: "#d8c6a3", speck: "#5a4630", ink: "#2b2620",
               texture: true, clusters: false, clear: 9999,
               brand: "René's Potions & Lotions", brandSize: 44, brandY: 0.17, emblem: "cow", emblemY: 0.36, emblemSize: 0.9,
               title: [{ t: "Tallow Moisturizing Balm", size: 64, italic: true, keepCase: true }], titleY: 0.6,
               sub: "with Sunscreen Estimated 30", subSize: 38, ingredientsAt: [0.03, 0.19], ingSize: 22 },
      ingredients: "Grass-fed beef tallow, organic virgin coconut oil, non-nano zinc oxide, carrot seed oil, organic red raspberry seed oil, beeswax, organic vitamin E oil",
    },
    "aloe-mint": {
      type: "pump",
      pump: { bodyTop: 5.0, capTop: 6.5, labelY0: 1.3, labelY1: 4.5, body: [0.97, 0.97, 0.96], collar: [0.9, 0.9, 0.9], pump: [0.98, 0.98, 0.98] },
      label: { start: 0.18, end: 0.82, logicalH: 2080, canvasH: 2048, paper: "#ffffff", ink: "#3b3b3e", clusters: false, clear: 9999,
               frame: { w: 1100, h: 0.94 }, emblem: "aloe", emblemY: 0.33, emblemSize: 270,
               brand: "Rene's Potions & Lotions", brandSize: 118, brandY: 0.11,
               title: [{ t: "ALOE MINT", size: 200 }, { t: "AFTER SUN LOTION", size: 112 }], titleY: 0.56,
               ingredientsAt: [0.2, 0.34], ingY: 0.3, ingSize: 46 },
      ingredients: "Distilled water, fresh homegrown aloe vera gel, sunflower seed oil infused with spearmint, emulsifying wax, peppermint essential oil, preservative (for freshness)",
    },
    "lip-moisturizer": {
      type: "tube",
      tube: { split: 4.4, capTop: 6.4, labelY0: 0.35, labelY1: 4.25, body: [0.98, 0.98, 0.97], cap: [0.98, 0.98, 0.97] },
      label: { start: 0.0, end: 1.0, logicalH: 2550, canvasH: 2048, paper: "#fdf6f0", ink: "#2f3a55", pattern: true, clusters: false, clear: 420,
               flowers: ["pinkflower", "sunflower", "bluebloom", "blueblob", "leaf"], wash: ["rgba(120,160,215,.3)", "rgba(245,170,180,.3)"],
               vertical: true, oval: "rgba(150,185,230,.95)", ovalW: 1900, ovalH: 560,
               brand: "Rene's Potions & Lotions", brandSize: 150, brandY: 0.455, title: ["Lip moisturizer"].map((t) => ({ t, size: 120, italic: true, keepCase: true })), titleY: 0.54 },
    },
  };
  window.Viewer3D = { mount };
})();
