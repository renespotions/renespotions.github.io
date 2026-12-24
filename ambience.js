// Optional relaxing garden sounds: random bird calls, soft crickets and little breezes that come and go,
// plus a soft sweep for each plant you touch (like brushing through grass), a dewdrop for the aloe,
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
  // smooth, rounded building blocks (no crackly noise grains)
  let brownBuf = null;
  function brown() {
    if (!brownBuf) {
      const len = ctx.sampleRate * 2; brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = brownBuf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
    }
    return brownBuf;
  }
  function puff(out, t, dur, freq, vol, q) {     // a soft breath of air that swells and fades
    const src = ctx.createBufferSource(); src.buffer = brown(); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q || 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(vol, t, dur * 0.18); g.gain.setTargetAtTime(0, t + dur * 0.4, dur * 0.2);
    src.connect(f); f.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + dur * 1.6);
  }
  function pluck(out, t, f, vol, decay, bright) { // kalimba / harp-like note
    [[1, 1], [2, 0.18 * (bright || 1)], [3.01, 0.06 * (bright || 1)]].forEach(([m, amp]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay / m);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + decay + 0.05);
    });
  }
  function tok(out, t, f, vol) {                   // hollow wooden tap (marimba-ish)
    [[1, 1], [3.9, 0.25]].forEach(([m, amp]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f * m * 1.04, t); o.frequency.exponentialRampToValueAtTime(f * m, t + 0.03);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (m === 1 ? 0.28 : 0.08));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.32);
    });
  }
  // soft sweep: a breath of filtered air whose pitch glides (like brushing through grass)
  function sweep(out, t, dur, f0, f1, vol) {
    const src = ctx.createBufferSource(); src.buffer = brown(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.6;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800; lp.Q.value = 0.3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(vol, t, dur * 0.22); g.gain.setTargetAtTime(0, t + dur * 0.5, dur * 0.18);
    src.connect(bp); bp.connect(lp); lp.connect(g); g.connect(out); src.start(t, Math.random()); src.stop(t + dur * 1.8);
  }
  const SWEEPS = {   // per plant: three variations of [delay, duration, from Hz, to Hz, volume]
    vine:        [[[0, .45, 500, 1100, .16]], [[0, .4, 1100, 550, .15]], [[0, .3, 450, 900, .12], [.2, .35, 600, 1000, .1]]],
    heart:       [[[0, .5, 700, 1300, .13]], [[0, .5, 1300, 700, .13]], [[0, .25, 800, 1200, .1], [.18, .3, 900, 1400, .09]]],
    fern:        [[[0, .7, 300, 700, .18]], [[0, .7, 700, 300, .17]], [[0, .5, 350, 650, .14], [.3, .6, 400, 750, .12]]],
    mint:        [[[0, .35, 900, 1600, .12]], [[0, .35, 1600, 900, .12]], [[0, .2, 1000, 1500, .1], [.15, .22, 1100, 1700, .09]]],
    daisies:     [[[0, .4, 800, 1500, .13]], [[0, .4, 1500, 800, .13]], [[0, .22, 900, 1400, .1], [.16, .25, 1000, 1600, .09]]],
    rose:        [[[0, .55, 600, 1000, .14]], [[0, .55, 1000, 600, .14]], [[0, .7, 550, 950, .13]]],
    calendula:   [[[0, .45, 650, 1250, .14]], [[0, .45, 1250, 650, .14]], [[0, .3, 700, 1100, .11], [.2, .3, 800, 1300, .1]]],
    blossomvine: [[[0, .5, 1200, 700, .12]], [[0, .5, 700, 1200, .12]], [[0, .3, 900, 1300, .1], [.2, .35, 800, 1200, .09]]],
    lavender:    [[[0, .35, 1000, 1700, .11], [.15, .35, 900, 1500, .08]], [[0, .45, 1600, 900, .12]], [[0, .25, 1100, 1600, .09], [.12, .25, 1000, 1500, .08], [.24, .25, 900, 1400, .07]]],
    grass:       [[[0, .4, 600, 1100, .15]], [[0, .45, 1000, 550, .15]], [[0, .25, 650, 1000, .12], [.18, .3, 700, 1150, .1]]],
  };
  function playSweeps(out, t, k, v, name) {
    SWEEPS[name][v % 3].forEach(([dl, dur, f0, f1, vol]) => sweep(out, t + dl, dur, f0, f1, vol * (0.5 + 0.5 * k)));
  }
  const PENTA = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1174.7, 1318.5, 1568.0];
  const pickN = (arr, lo, hi) => arr[Math.floor(rand(lo, hi))];
  // Each plant has three variations (v = 0, 1, 2); the page cycles through them on every touch.
  const SFX = {
    chime(out, t, k, v) {                     // the wind chime / background click
      const n = k > 0.8 ? Math.floor(rand(3, 6)) : Math.floor(rand(1, 3)), lo = [0, 2, 1][v % 3];
      for (let i = 0; i < n; i++) bell(out, SCALE[lo + Math.floor(Math.random() * (SCALE.length - lo))], t + i * rand(0.09, 0.28), rand(0.04, 0.07) * (0.5 + 0.5 * k));
    },
    // leafy plants
    vine(out, t, k, v) { playSweeps(out, t, k, v, "vine"); },
    heart(out, t, k, v) { playSweeps(out, t, k, v, "heart"); },
    fern(out, t, k, v) { playSweeps(out, t, k, v, "fern"); },
    mint(out, t, k, v) { playSweeps(out, t, k, v, "mint"); },
    // flowers
    daisies(out, t, k, v) { playSweeps(out, t, k, v, "daisies"); },
    rose(out, t, k, v) { playSweeps(out, t, k, v, "rose"); },
    calendula(out, t, k, v) { playSweeps(out, t, k, v, "calendula"); },
    blossomvine(out, t, k, v) { playSweeps(out, t, k, v, "blossomvine"); },
    lavender(out, t, k, v) { playSweeps(out, t, k, v, "lavender"); },
    grass(out, t, k, v) { playSweeps(out, t, k, v, "grass"); },
    aloe(out, t, k, v) {                      // aloe dewdrop: round water "bloops"
      const drop = (tt, f0, f1, vol) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f0, tt); o.frequency.exponentialRampToValueAtTime(f1, tt + 0.08);
        g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(vol, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.16);
        o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.2);
      };
      const s = 0.6 + 0.4 * k;
      if (v === 0) drop(t, 380, 1050, 0.07 * s);
      else if (v === 1) drop(t, 520, 1400, 0.06 * s);
      else { drop(t, 420, 1150, 0.06 * s); drop(t + 0.19, 480, 1250, 0.04 * s); }
    },
    lemon(out, t, k, v) {                     // lemon: hollow wooden knocks
      const s = 0.6 + 0.4 * k;
      if (v === 0) { tok(out, t, 330, 0.08 * s); tok(out, t + 0.22, 294, 0.04 * s); }
      else if (v === 1) tok(out, t, 392, 0.08 * s);
      else [330, 392, 349].forEach((f, i) => tok(out, t + i * 0.12, f, (0.07 - i * 0.015) * s));
    },
    thud(out, t, k) {                         // a lemon landing: a soft, round thump
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.32 * (0.4 + 0.6 * k), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35);
      puff(out, t, 0.12, 220, 0.12 * (0.4 + 0.6 * k), 0.7);
    },
    flyby(out, t, k, v) {                     // a bird flying past: a call and a few soft wing flaps
      CALLS[v % CALLS.length](out, t + 0.2, rand(0.012, 0.018));
      for (let i = 0; i < 4; i++) puff(out, t + i * 0.13, 0.1, 500, 0.05, 1.2);
    },
    cricket(out, t, k, v) {                   // a hopping cricket: a tiny "cri-cri"
      const vol = 0.011 * (0.4 + 0.6 * k), pulse = (tt, f, a) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f, tt); o.frequency.linearRampToValueAtTime(f * 1.03, tt + 0.03);
        g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(vol * a, tt + 0.009); g.gain.linearRampToValueAtTime(0, tt + 0.03);
        o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.04);
      };
      const cri = (tt, f, n, a) => { for (let i = 0; i < n; i++) pulse(tt + i * 0.034, f, a); };
      if (v === 0) { cri(t, 4100, 3, 1); cri(t + 0.19, 4100, 3, 0.8); }                          // cri-cri
      else if (v === 1) cri(t, 4400, 6, 0.9);                                                    // one longer trill
      else { cri(t, 3900, 2, 1); cri(t + 0.14, 4100, 2, 0.9); cri(t + 0.28, 4300, 3, 0.8); }     // three quick ones, rising
    },
  };
  const KIND_SFX = { leafy: "vine", flowers: "daisies", background: "chime" };   // fallbacks by reaction type
  // called by garden-interact.js; strength 0..1 (brushing past is softer than a tap)
  window.gardenSound = function (kind, pan, strength, variant) {
    if (!on || !ctx) return;
    const name = SFX[kind] ? kind : (KIND_SFX[kind] || "vine"), fx = SFX[name];
    let out = panner(Math.max(-1, Math.min(1, pan || 0)));
    if (name !== "chime" && name !== "cricket") {   // keep plant sounds warm and round
      const soft = ctx.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 3500; soft.Q.value = 0.5;
      soft.connect(out); out = soft;
    }
    fx(out, ctx.currentTime + 0.01, strength == null ? 1 : strength, (variant || 0) % 3);
  };

  // Bee buzzes when a bee darts away (pan: -1 left … 1 right); three variations, cycled per bee.
  function buzz(t, d, base, up, down, vol, flutter, pan) {
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.06); g.gain.setTargetAtTime(0, t + d * 0.55, d * 0.15);
    const trem = ctx.createGain(); trem.gain.value = 0.7;            // wing flutter
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = flutter; depth.gain.value = 0.3; lfo.connect(depth); depth.connect(trem.gain);
    [base, base * 1.02].forEach((f) => {
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * up, t + d * 0.4); o.frequency.linearRampToValueAtTime(f * down, t + d);
      o.connect(trem); o.start(t); o.stop(t + d + 0.3);
    });
    trem.connect(lp); lp.connect(g); g.connect(panner(pan));
    lfo.start(t); lfo.stop(t + d + 0.3);
  }
  window.gardenBuzz = function (pan, variant) {
    if (!on || !ctx) return;
    const t = ctx.currentTime + 0.01, p = Math.max(-1, Math.min(1, pan || 0));
    const v = (variant || 0) % 3;
    if (v === 0) buzz(t, rand(0.45, 0.7), rand(210, 250), 1.18, 0.92, 0.035, 28, p);        // zips up and away
    else if (v === 1) buzz(t, rand(0.7, 0.95), rand(165, 190), 1.05, 0.78, 0.032, 22, p);   // lower, droning off
    else { buzz(t, 0.22, rand(250, 280), 1.1, 1.0, 0.03, 32, p); buzz(t + 0.3, 0.28, rand(260, 290), 1.15, 0.95, 0.03, 32, p); } // quick double buzz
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
