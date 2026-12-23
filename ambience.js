// Optional relaxing garden sounds: random bird calls, soft crickets and little breezes that come and go,
// plus a different little sound for each plant you touch (rustling leaves, falling petals, dewdrops…),
// wind-chime bells when you click the chime or the background, and a thud when a lemon drops.
// Everything is generated in the browser (no audio files). Off until the visitor taps the speaker.
// To remove the feature entirely, delete the <script src="ambience.js"> line in index.html.
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="wave1" d="M16 9.2a4 4 0 0 1 0 5.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path class="wave2" d="M18.6 6.6a7.6 7.6 0 0 1 0 10.8" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "sound-toggle";
  const langBtn = document.getElementById("langSwitch");
  (langBtn ? langBtn.parentNode : document.body).appendChild(btn);

  const labels = { en: ["Play garden sounds", "Mute garden sounds"], zh: ["播放花園音效", "關閉花園音效"] };
  let on = false;
  function updateButton() {
    const l = document.documentElement.lang.startsWith("zh") ? labels.zh : labels.en;
    btn.innerHTML = on ? ICON_ON : ICON_OFF;
    btn.title = l[on ? 1 : 0];
    btn.setAttribute("aria-label", l[on ? 1 : 0]);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("on", on);
  }

  let ctx, master;
  const timers = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  function later(fn, sec) { timers.push(setTimeout(fn, sec * 1000)); }

  function panner(value) {
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = value; p.connect(master); return p; }
    return master;
  }

  function build() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);

  }




  // Birds: a few different calls, from random directions, at random times.
  function note(out, t, f0, f1, d, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, d / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
    return t + d;
  }
  const CALLS = [
    function chirps(out, t, v) {             // quick rising chirps
      const base = rand(2600, 3600), n = Math.floor(rand(2, 5));
      for (let i = 0; i < n; i++) t = note(out, t, base, base * rand(1.15, 1.4), rand(0.06, 0.11), v) + rand(0.05, 0.14);
    },
    function tweetTweet(out, t, v) {         // two-note "tee-dee", repeated
      const hi = rand(3000, 3800), lo = hi * rand(0.7, 0.8), reps = Math.floor(rand(1, 4));
      for (let i = 0; i < reps; i++) {
        t = note(out, t, hi, hi * 0.97, 0.13, v) + 0.04;
        t = note(out, t, lo, lo * 1.02, 0.17, v * 0.9) + rand(0.18, 0.3);
      }
    },
    function trill(out, t, v) {              // fast fluttering trill
      const base = rand(3800, 4600), n = Math.floor(rand(8, 15));
      for (let i = 0; i < n; i++) t = note(out, t, base, base * 0.88, 0.035, v * 0.8) + 0.018;
    },
    function warble(out, t, v) {            // soft falling whistle
      const f = rand(2200, 2900);
      t = note(out, t, f, f * 1.25, 0.12, v);
      note(out, t + 0.02, f * 1.3, f * 0.85, 0.35, v * 0.9);
    },
  ];
  function bird() {
    if (!on) return;
    const out = panner(rand(-0.85, 0.85)), vol = rand(0.008, 0.016);
    CALLS[Math.floor(Math.random() * CALLS.length)](out, ctx.currentTime + 0.05, vol);
    // sometimes a second bird answers from the other side
    if (Math.random() < 0.3) {
      const out2 = panner(rand(-0.85, 0.85));
      CALLS[Math.floor(Math.random() * CALLS.length)](out2, ctx.currentTime + rand(1.2, 2.2), vol * 0.8);
    }
    later(bird, rand(4, 13));
  }


  // Crickets: short soft bursts of high pulsed chirps, now and then.
  function crickets() {
    if (!on) return;
    const out = panner(rand(-0.9, 0.9)), f = rand(4200, 5200), vol = rand(0.004, 0.008);
    let t = ctx.currentTime + 0.05;
    const groups = Math.floor(rand(2, 6));
    for (let g = 0; g < groups; g++) {
      for (let p = 0; p < 3; p++) {            // each chirp = 3 quick pulses
        const o = ctx.createOscillator(), gn = ctx.createGain();
        o.type = "sine"; o.frequency.value = f;
        gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(vol, t + 0.006); gn.gain.linearRampToValueAtTime(0, t + 0.022);
        o.connect(gn); gn.connect(out); o.start(t); o.stop(t + 0.03);
        t += 0.032;
      }
      t += rand(0.35, 0.6);
    }
    later(crickets, rand(6, 16));
  }

  // Little breezes: a soft whoosh of filtered noise that swells and fades.
  let noiseBuf = null;
  function breeze() {
    if (!on) return;
    if (!noiseBuf) {
      const len = ctx.sampleRate * 4; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.7;
    const g = ctx.createGain(), t = ctx.currentTime, d = rand(1.2, 2.2), peak = rand(0.07, 0.13);
    bp.frequency.setValueAtTime(rand(350, 450), t);
    bp.frequency.linearRampToValueAtTime(rand(550, 750), t + d * 0.5);
    bp.frequency.linearRampToValueAtTime(rand(350, 450), t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(peak, t, d * 0.18);
    g.gain.setTargetAtTime(0, t + d * 0.45, d * 0.18);
    src.connect(bp); bp.connect(g); g.connect(panner(rand(-0.6, 0.6)));
    src.start(t, Math.random() * 3); src.stop(t + d + 0.6);
    later(breeze, rand(10, 22));
  }

  function start() {
    if (!ctx) build();
    ctx.resume();
    on = true; updateButton();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(1.0, ctx.currentTime, 0.8);   // gentle fade in
    later(bird, rand(1.5, 4)); later(crickets, rand(3, 7)); later(breeze, rand(4, 9));
  }
  function stop() {
    on = false; updateButton();
    timers.forEach(clearTimeout); timers.length = 0;
    if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);  // gentle fade out
  }


  // ---------- interaction sounds: each kind of plant has its own ----------
  let whiteBuf = null;
  function white() {
    if (!whiteBuf) {
      whiteBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = whiteBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return whiteBuf;
  }
  // a tiny burst of filtered noise (the building block for rustles, ticks and swishes)
  function grain(out, t, dur, freq, q, vol, type) {
    const src = ctx.createBufferSource(); src.buffer = white();
    const f = ctx.createBiquadFilter(); f.type = type || "bandpass"; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.006, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random() * 0.8); src.stop(t + dur + 0.02);
  }
  function tone(out, t, f0, f1, dur, vol, type) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
  }
  // bell tone for chimes: pentatonic, slightly inharmonic, long gentle decay
  const SCALE = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0, 2349.3];
  function bell(out, freq, when, vol) {
    [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol * amp, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + rand(2.5, 4.5) / Math.pow(mult, 0.3));
      o.connect(g); g.connect(out); o.start(when); o.stop(when + 5);
    });
  }
  const SFX = {
    chime(out, t, k) {                        // a clicked chime: a short cascade of bells
      const n = k > 0.8 ? Math.floor(rand(3, 6)) : Math.floor(rand(1, 3));
      for (let i = 0; i < n; i++) bell(out, SCALE[Math.floor(Math.random() * SCALE.length)], t + i * rand(0.09, 0.28), rand(0.04, 0.07) * (0.5 + 0.5 * k));
    },
    rustle(out, t, k) {                       // leaves: a crisp crackle of many tiny grains
      const n = Math.round(10 + 9 * k);
      for (let i = 0; i < n; i++) grain(out, t + rand(0, 0.32 + 0.25 * k), rand(0.02, 0.05), rand(1700, 3600), 0.9, rand(0.08, 0.16) * (0.5 + k * 0.5));
      grain(out, t, 0.32 + 0.2 * k, 2200, 0.5, 0.04 * k);
    },
    grass(out, t, k) {                        // grass: a softer, lower swish
      for (let i = 0; i < 10; i++) grain(out, t + rand(0, 0.24), rand(0.03, 0.09), rand(1200, 2200), 0.7, rand(0.06, 0.12) * (0.5 + k * 0.5));
    },
    petals(out, t, k) {                       // petals: an airy hush with a few feather-light ticks
      grain(out, t, 0.4 + 0.15 * k, 5000, 0.4, 0.065 * (0.5 + k * 0.5), "highpass");
      for (let i = 0; i < 2 + Math.round(k * 3); i++) tone(out, t + rand(0.05, 0.45), rand(2400, 3200), rand(2200, 3000), 0.06, 0.022);
    },
    buds(out, t, k) {                         // lavender buds: little seeds pattering down
      let tt = t;
      for (let i = 0; i < 7 + Math.round(k * 6); i++) { grain(out, tt, 0.014, rand(3500, 5500), 1.4, rand(0.08, 0.14) * (1 - i * 0.045)); tt += rand(0.03, 0.09); }
    },
    drop(out, t, k) {                         // aloe dewdrop: a "plip"
      tone(out, t, 800, 1500, 0.1, 0.085 * (0.6 + 0.4 * k));
      if (k > 0.6) tone(out, t + 0.16, 1000, 1800, 0.08, 0.04);
    },
    lemon(out, t, k) {                        // lemons: a wooden knock, then a little leaf rustle
      tone(out, t, 240, 200, 0.24, 0.11 * (0.6 + 0.4 * k)); tone(out, t, 480, 420, 0.13, 0.03, "triangle");
      SFX.rustle(out, t + 0.05, 0.3);
    },
    thud(out, t, k) {                         // a lemon landing on the ground
      tone(out, t, 140, 70, 0.22, 0.14 * (0.6 + 0.4 * k)); grain(out, t, 0.09, 320, 0.8, 0.09, "lowpass");
    },
  };
  const KIND_SFX = { leafy: "rustle", grass: "grass", flowers: "petals", lavender: "buds", aloe: "drop", lemon: "lemon", chime: "chime", thud: "thud", background: "chime" };
  // called by garden-interact.js; strength 0..1 (brushing past is softer than a tap)
  window.gardenSound = function (kind, pan, strength) {
    if (!on || !ctx) return;
    const name = KIND_SFX[kind] || "rustle", fx = SFX[name];
    let out = panner(Math.max(-1, Math.min(1, pan || 0)));
    if (name !== "chime") {                    // round off the harsh highs on plant sounds
      const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 4500; soft.Q.value = 0.5;
      soft.connect(out); out = soft;
    }
    fx(out, ctx.currentTime + 0.01, strength == null ? 1 : strength);
  };

  // A short little buzz when a bee darts away (pan: -1 left … 1 right).
  window.gardenBuzz = function (pan) {
    if (!on || !ctx) return;
    const t = ctx.currentTime + 0.01, d = rand(0.45, 0.75), base = rand(210, 250);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.06); g.gain.setTargetAtTime(0, t + d * 0.55, d * 0.15);
    const trem = ctx.createGain(); trem.gain.value = 0.7;            // wing flutter
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 28; depth.gain.value = 0.3; lfo.connect(depth); depth.connect(trem.gain);
    [base, base * 1.02].forEach((f) => {
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.18, t + d * 0.4); o.frequency.linearRampToValueAtTime(f * 0.92, t + d);
      o.connect(trem); o.start(t); o.stop(t + d + 0.3);
    });
    trem.connect(lp); lp.connect(g); g.connect(panner(Math.max(-1, Math.min(1, pan || 0))));
    lfo.start(t); lfo.stop(t + d + 0.3);
  };

  btn.addEventListener("click", () => (on ? stop() : start()));
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { timers.forEach(clearTimeout); timers.length = 0; ctx.suspend(); }
    else if (on) { ctx.resume(); later(bird, 3); later(crickets, 6); later(breeze, 8); }
  });
  new MutationObserver(updateButton).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  updateButton();
})();
