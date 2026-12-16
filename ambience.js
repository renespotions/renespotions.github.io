// Optional relaxing garden sounds: soft wind, wind chimes, distant birds, an occasional bee.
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

  let ctx, master, windGain, windFilter, beeGain, beeOscs = [];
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

    // Wind: looping soft noise through a moving band-pass filter.
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; data[i] = last * 3.5; } // brown-ish noise
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    windFilter = ctx.createBiquadFilter(); windFilter.type = "bandpass"; windFilter.frequency.value = 500; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0.25;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master); noise.start();

    // Bee: two detuned saw waves with a wing flutter, normally silent.
    beeGain = ctx.createGain(); beeGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 900;
    lp.connect(beeGain); beeGain.connect(panner(rand(-0.6, 0.6)));
    [196, 201.5].forEach((f) => { const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.connect(lp); o.start(); beeOscs.push(o); });
  }

  // Wind gusts rise and fall slowly.
  function gust() {
    if (!on) return;
    const t = ctx.currentTime, d = rand(4, 9);
    windGain.gain.setTargetAtTime(rand(0.3, 0.75), t, d * 0.35);
    windFilter.frequency.setTargetAtTime(rand(320, 900), t, d * 0.4);
    later(gust, d);
  }

  // Wind chimes: soft bell tones from a pentatonic scale, slightly inharmonic, long decay.
  const SCALE = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0, 2093.0];
  function bell(freq, when, vol) {
    const out = panner(rand(-0.7, 0.7));
    [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol * amp, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + rand(2.5, 4.5) / mult ** 0.3);
      o.connect(g); g.connect(out); o.start(when); o.stop(when + 5);
    });
  }
  function chimes() {
    if (!on) return;
    const t = ctx.currentTime + 0.05, n = Math.random() < 0.6 ? 1 : Math.floor(rand(2, 4));
    for (let i = 0; i < n; i++) bell(SCALE[Math.floor(Math.random() * SCALE.length)], t + i * rand(0.18, 0.6), rand(0.025, 0.05));
    later(chimes, rand(3, 8));
  }

  // A distant bird: a few quick soft chirps.
  function bird() {
    if (!on) return;
    const out = panner(rand(-0.8, 0.8)), base = rand(2600, 3600), n = Math.floor(rand(2, 5));
    let t = ctx.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), d = rand(0.06, 0.12);
      o.type = "sine";
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * rand(1.15, 1.4), t + d);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.012, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
      t += d + rand(0.05, 0.15);
    }
    later(bird, rand(9, 22));
  }

  // An occasional light bee passing by.
  function bee() {
    if (!on) return;
    const t = ctx.currentTime, d = rand(2.5, 4), bend = rand(-15, 15);
    beeGain.gain.setTargetAtTime(rand(0.006, 0.012), t, d * 0.25);
    beeGain.gain.setTargetAtTime(0, t + d * 0.6, d * 0.2);
    beeOscs.forEach((o, i) => o.frequency.setTargetAtTime((i ? 201.5 : 196) + bend, t, d * 0.4));
    later(bee, rand(14, 30));
  }

  function start() {
    if (!ctx) build();
    ctx.resume();
    on = true; updateButton();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(1.0, ctx.currentTime, 0.8);   // gentle fade in
    gust(); later(chimes, 1.5); later(bird, rand(4, 9)); later(bee, rand(6, 12));
  }
  function stop() {
    on = false; updateButton();
    timers.forEach(clearTimeout); timers.length = 0;
    if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);  // gentle fade out
  }

  // Lets the garden interaction ring a soft chime when sound is on (pan: -1 left … 1 right).
  window.gardenChime = function (pan) {
    if (!on || !ctx) return;
    const f = SCALE[Math.floor(Math.random() * SCALE.length)];
    bell(f, ctx.currentTime + 0.01, 0.04);
  };

  btn.addEventListener("click", () => (on ? stop() : start()));
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { timers.forEach(clearTimeout); timers.length = 0; ctx.suspend(); }
    else if (on) { ctx.resume(); gust(); later(chimes, 1); later(bird, 5); later(bee, 10); }
  });
  new MutationObserver(updateButton).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  updateButton();
})();
