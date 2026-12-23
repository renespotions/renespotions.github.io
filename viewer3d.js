// Small self-contained WebGL viewer for 3D product models (no libraries).
// Models are surfaces of revolution (jars, tubes, bottles) built from simple profiles,
// with a label texture drawn on a canvas. Drag to rotate, scroll / pinch to zoom.
//
//   Viewer3D.mount(canvasElement, PRODUCTS_3D["calendula-rose"])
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
    normal3(m) { return [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]; }, // rotation-only models
  };

  // ---------- geometry ----------
  function fillet(a, c, b, n) {      // rounded corner: quadratic Bezier from a around c to b
    const out = [];
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
    }
    return out;
  }
  // Profile: list of [r, y] points, or {corner:[r, y], rad} for a rounded corner.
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
  // Surface of revolution. u goes around (u = 0.5 faces the camera at rotation 0), v along the profile.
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
  function disc(r, y) {               // flat quad for the soft shadow
    return { pos: [-r, y, -r, r, y, -r, r, y, r, -r, y, r], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
             uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 2, 1, 0, 3, 2] };
  }
  function band(r, y0, y1) {          // open cylinder for a label
    const pts = []; for (let i = 0; i <= 6; i++) pts.push([r, y0 + (y1 - y0) * i / 6]);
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
    uniform vec3 uColor; uniform float uMetal, uShine, uEnv, uMode;
    uniform sampler2D uTex; uniform float uUseTex;
    // soft studio: bright sky, a few vertical softboxes, darker floor
    vec3 env(vec3 r) {
      float up = r.y * 0.5 + 0.5, az = atan(r.x, r.z);
      vec3 c = mix(vec3(0.52, 0.44, 0.36), vec3(0.95, 0.93, 0.9), smoothstep(0.3, 0.85, up));
      c += vec3(0.9) * exp(-pow((r.y + 0.02) * 5.0, 2.0));
      c += vec3(1.6) * exp(-pow((az - 2.2) * 3.0, 2.0)) * smoothstep(0.05, 0.5, up);
      c += vec3(1.2) * exp(-pow((az + 2.4) * 3.5, 2.0)) * smoothstep(0.05, 0.55, up);
      c += vec3(1.0) * exp(-pow((az - 0.9) * 6.0, 2.0)) * smoothstep(0.1, 0.6, up);
      c += vec3(0.8) * exp(-pow((az + 0.7) * 7.0, 2.0)) * smoothstep(0.1, 0.6, up);
      c *= 1.0 - 0.5 * exp(-pow((az - 0.1) * 4.0, 2.0)) * smoothstep(0.05, 0.45, up);
      return c;
    }
    void main() {
      if (uMode > 1.5) {                       // soft shadow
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
        col = base.rgb * dif + env(R) * fres * uEnv + vec3(spec) * 0.25;
      }
      if (uMode > 0.5) {                       // glass: see-through, shiny at the edges
        col = env(R) * 0.9 + vec3(spec) * 0.9;
        a = clamp(0.08 + fres * 0.75 + spec * 0.6, 0.0, 0.9);
      }
      gl_FragColor = vec4(col, a);
    }`;

  // ---------- label artwork ----------
  function drawFlower(ctx, x, y, r, kind) {
    ctx.save(); ctx.translate(x, y);
    if (kind === "rose") {
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
      g.addColorStop(0, "#c2566b"); g.addColorStop(1, "#ee9fac");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "rgba(150,50,70,.55)"; ctx.lineWidth = r * 0.12;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.3 + i * 0.22), i, i + 4.2); ctx.stroke(); }
    } else if (kind === "calendula") {
      ctx.fillStyle = "#f0a830";
      for (let i = 0; i < 14; i++) { ctx.rotate(6.283 / 14); ctx.beginPath(); ctx.ellipse(0, -r * 0.6, r * 0.2, r * 0.48, 0, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = "#b0662a"; ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, 6.283); ctx.fill();
    } else if (kind === "blossom") {
      ctx.fillStyle = "#f7d9de";
      for (let i = 0; i < 5; i++) { ctx.rotate(6.283 / 5); ctx.beginPath(); ctx.ellipse(0, -r * 0.5, r * 0.32, r * 0.5, 0, 0, 6.283); ctx.fill(); }
      ctx.fillStyle = "#e8b04a"; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 6.283); ctx.fill();
    } else {                                   // leaf sprig
      ctx.strokeStyle = "#8aa37a"; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(-r, r * 0.4); ctx.quadraticCurveTo(0, -r * 0.2, r, -r * 0.5); ctx.stroke();
      ctx.fillStyle = "rgba(125,160,110,.85)";
      for (let i = 0; i < 4; i++) { const t = -0.7 + i * 0.5; ctx.beginPath(); ctx.ellipse(t * r, -t * r * 0.35 + (i % 2 ? -1 : 1) * r * 0.18, r * 0.28, r * 0.12, (i % 2 ? -0.6 : 0.6), 0, 6.283); ctx.fill(); }
    }
    ctx.restore();
  }
  function labelTexture(cfg) {
    const W = 4096, H = 512, cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d"), L = cfg.label;
    ctx.scale(1, H / L.logicalH);           // draw in label proportions, stored in a power-of-two canvas
    const h = L.logicalH, x0 = W * L.start, x1 = W * L.end, cx = W * 0.5;
    const rnd = (s) => { const x = Math.sin(s * 99.13) * 43758.5; return x - Math.floor(x); };
    ctx.fillStyle = L.paper; ctx.fillRect(x0, 0, x1 - x0, h);
    if (L.texture) {
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 2500; i++) { ctx.fillStyle = rnd(i) < 0.5 ? "#000" : "#fff"; ctx.fillRect(x0 + rnd(i + 0.3) * (x1 - x0), rnd(i + 0.7) * h, 2, 2); }
      ctx.globalAlpha = 1;
    }
    if (L.wash) {                              // soft watercolor blooms
      L.wash.forEach((col, k) => {
        for (let i = 0; i < 9; i++) {
          const x = x0 + ((i * 0.11 + k * 0.05) % 1) * (x1 - x0), y = (i + k) % 2 ? h * 0.15 : h * 0.85;
          if (Math.abs(x - cx) < 440) continue;
          const g = ctx.createRadialGradient(x, y, 4, x, y, 90);
          g.addColorStop(0, col); g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g; ctx.fillRect(x - 90, y - 90, 180, 180);
        }
      });
      [cx - 540, cx + 540].forEach((x) => {
        const g = ctx.createRadialGradient(x, h * 0.5, 10, x, h * 0.5, 150);
        g.addColorStop(0, L.wash[0]); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(x - 150, 0, 300, h);
      });
    }
    if (L.flowers) {
      const kinds = L.flowers;
      for (let i = 0; i < 46; i++) {
        const x = x0 + 40 + (i / 45) * (x1 - x0 - 80), top = i % 2 === 0;
        if (Math.abs(x - cx) < 470) continue;   // keep the front text clear
        drawFlower(ctx, x + (rnd(i) - 0.5) * 40, top ? 26 + rnd(i + 3) * 20 : h - 26 - rnd(i + 7) * 20, 16 + rnd(i + 1) * 12, kinds[i % kinds.length]);
      }
      [[cx - 520, h * 0.5], [cx + 520, h * 0.5]].forEach(([x, y], k) => {
        const s = k ? 1 : -1;
        drawFlower(ctx, x + s * 30, y - 95, 26, "leaf"); drawFlower(ctx, x - s * 20, y + 95, 28, "leaf");
        drawFlower(ctx, x, y - 40, 40, kinds[0]); drawFlower(ctx, x + s * 55, y + 35, 32, kinds[1 % kinds.length]);
        drawFlower(ctx, x - s * 35, y + 55, 22, kinds[2 % kinds.length]); drawFlower(ctx, x + s * 70, y - 70, 20, kinds[2 % kinds.length]);
      });
    }
    // front text
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = L.ink;
    ctx.font = `italic 600 ${L.brandSize}px "Cormorant Garamond", Georgia, serif`;
    ctx.fillText(L.brand, cx, h * 0.3);
    ctx.font = `700 ${L.titleSize}px "Cormorant Garamond", Georgia, serif`;
    L.title.forEach((line, i) => ctx.fillText(line.toUpperCase(), cx, h * 0.52 + i * L.titleSize * 1.1));
    // back panel: ingredients, just after where the label starts
    if (cfg.ingredients) {
      const startX = x0 + 60, w = 720;
      ctx.textAlign = "left";
      ctx.font = `700 30px "Cormorant Garamond", Georgia, serif`; ctx.fillText("Ingredients:", startX, h * 0.2);
      ctx.font = `500 24px "Nunito Sans", Arial, sans-serif`;
      let line = "", y = h * 0.36;
      cfg.ingredients.split(" ").forEach((wd) => {
        const t = line ? line + " " + wd : wd;
        if (ctx.measureText(t).width > w) { ctx.fillText(line, startX, y); line = wd; y += 30; } else line = t;
      });
      if (line) ctx.fillText(line, startX, y);
    }
    return cv;
  }

  // ---------- models (sizes in jar-radius units; y up, bottom at 0) ----------
  function jarModel(cfg) {
    const J = cfg.jar, H = J.height, R = 1;
    return [
      { kind: "shadow", geo: disc(1.9, 0.002) },
      { kind: "solid", color: J.fill, shine: 30, env: 0.15,              // cream inside the glass
        geo: lathe(profile([[0, J.base], [R - 0.05, J.base], { corner: [R - 0.05, H - 0.02], rad: 0.03 }, [0.9, H - 0.02], [0, H - 0.02]]), 96) },
      { kind: "solid", color: J.lid, metal: J.lidMetal, shine: J.lidMetal ? 90 : 60, env: J.lidMetal ? 1.15 : 0.35,
        geo: lathe(profile([[0.9, H - 0.03], [R + 0.012, H - 0.03], { corner: [R + 0.012, H + J.lidH], rad: 0.06 }, [0, H + J.lidH]]), 96) },
      { kind: "glass",
        geo: lathe(profile([[0, 0], { corner: [R, 0], rad: 0.08 }, { corner: [R, H - 0.03], rad: 0.02 }, [0.96, H + 0.02]]), 96) },
      { kind: "label", geo: band(R + 0.006, J.labelY0, J.labelY1) },
    ];
  }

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
    if (!gl) { canvas.replaceWith(Object.assign(document.createElement("p"), { textContent: "3D view isn't supported on this device." })); return null; }
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog); gl.useProgram(prog);
    const A = (n) => gl.getAttribLocation(prog, n), U = (n) => gl.getUniformLocation(prog, n);
    const loc = { pos: A("aPos"), nor: A("aNor"), uv: A("aUv") };
    const parts = jarModel(cfg).map((p) => Object.assign(p, { buf: upload(gl, p.geo) }));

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
    if (document.fonts && document.fonts.load) {   // redraw the label once the web fonts arrive
      Promise.all(['italic 600 40px "Cormorant Garamond"', '700 40px "Cormorant Garamond"', '500 20px "Nunito Sans"'].map((f) => document.fonts.load(f)))
        .then(makeTexture).catch(() => {});
    }

    // view state + controls
    let yaw = cfg.startYaw == null ? -0.55 : cfg.startYaw, pitch = 0.32, dist = 5.2, vy = 0;
    let lastInput = -1e9, dragging = false, lx = 0, ly = 0, pinchD = 0;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); lastInput = performance.now(); });
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
      yaw += dx * 0.01; pitch = Math.max(-0.5, Math.min(1.2, pitch + dy * 0.008)); vy = dx * 0.01; lastInput = performance.now();
    });
    const end = () => { dragging = false; lastInput = performance.now(); };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("wheel", (e) => { e.preventDefault(); dist = Math.max(3.2, Math.min(8, dist * (1 + e.deltaY * 0.001))); lastInput = performance.now(); }, { passive: false });
    canvas.addEventListener("touchstart", (e) => { if (e.touches.length === 2) pinchD = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 2) return;
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchD) dist = Math.max(3.2, Math.min(8, dist * pinchD / d));
      pinchD = d; dragging = false;
    }, { passive: true });

    function draw(part, proj, view, model) {
      const b = part.buf;
      gl.bindBuffer(gl.ARRAY_BUFFER, b.pos); gl.enableVertexAttribArray(loc.pos); gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.nor); gl.enableVertexAttribArray(loc.nor); gl.vertexAttribPointer(loc.nor, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, b.uv); gl.enableVertexAttribArray(loc.uv); gl.vertexAttribPointer(loc.uv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idx);
      const mdl = part.kind === "shadow" ? M.rotY(0) : model;
      gl.uniformMatrix4fv(U("uProj"), false, proj); gl.uniformMatrix4fv(U("uView"), false, view);
      gl.uniformMatrix4fv(U("uModel"), false, mdl); gl.uniformMatrix3fv(U("uNormal"), false, M.normal3(M.mul(view, mdl)));
      gl.uniform3fv(U("uColor"), part.color || [1, 1, 1]);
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
      if (!dragging) {
        vy *= 0.92; yaw += vy;
        if (now - lastInput > 2500) yaw += dt * 0.35;           // gentle auto-rotate when idle
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const center = (cfg.jar.height + cfg.jar.lidH) / 2;
      const proj = M.persp(0.55, w / h, 0.1, 50);
      const view = M.mul(M.trans(0, 0, -dist), M.mul(M.rotX(pitch), M.trans(0, -center, 0)));
      const model = M.rotY(yaw);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U("uTex"), 0);
      // order: shadow, solid parts, glass (no depth write), then the label stuck on the glass
      gl.depthMask(false); draw(parts[0], proj, view, model); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      parts.filter((p) => p.kind === "solid").forEach((p) => draw(p, proj, view, model));
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(gl.CW);
      gl.depthMask(false); parts.filter((p) => p.kind === "glass").forEach((p) => draw(p, proj, view, model)); gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      parts.filter((p) => p.kind === "label").forEach((p) => draw(p, proj, view, model));
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return { stop() { alive = false; } };
  }

  // ---------- product models ----------
  window.PRODUCTS_3D = {
    "calendula-rose": {
      jar: { height: 0.66, lidH: 0.34, base: 0.1, labelY0: 0.12, labelY1: 0.55,
             fill: [0.97, 0.95, 0.88], lid: [1.0, 0.76, 0.36], lidMetal: true },
      label: { start: 0.07, end: 0.93, logicalH: 300, paper: "#fbf7ec", ink: "#3d3a33",
               brand: "Rene's Potions & Lotions", brandSize: 72,
               title: ["Calendula Rose & Vitamin E", "Facial & Body Moisturizer"], titleSize: 44,
               flowers: ["rose", "calendula", "blossom", "leaf"],
               wash: ["rgba(240,170,180,.35)", "rgba(245,200,120,.3)", "rgba(170,200,160,.25)"], texture: true },
      ingredients: "Organic rose water, organic extra virgin olive oil infused with calendula flowers, emulsifying wax, organic vitamin E oil, preservative (for freshness)",
    },
  };
  window.Viewer3D = { mount };
})();
