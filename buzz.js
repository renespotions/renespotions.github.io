// Optional bee-buzz sound. Off until the visitor taps the bee button.
// To remove the feature entirely, delete the <script src="buzz.js"> line in index.html.
(function () {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "buzz-toggle";
  btn.innerHTML = '<svg viewBox="0 0 26 20" aria-hidden="true"><ellipse cx="9" cy="6" rx="4.2" ry="2.8" fill="#fff" stroke="#3e4a35" stroke-width=".6" opacity=".7"/><ellipse cx="12" cy="5.5" rx="4.2" ry="2.8" fill="#fff" stroke="#3e4a35" stroke-width=".6"/><ellipse cx="12" cy="12" rx="7" ry="5" fill="#e3b23c"/><path d="M10 7.4v9.2M13.6 7.2v9.6" stroke="#3e4a35" stroke-width="1.7"/><circle cx="19.6" cy="11.2" r="2.7" fill="#3e4a35"/></svg><span class="buzz-waves" aria-hidden="true"></span>';
  document.body.appendChild(btn);

  const labels = {
    en: ["Turn bee sound on", "Turn bee sound off"],
    zh: ["開啟蜜蜂嗡嗡聲", "關閉蜜蜂嗡嗡聲"],
  };
  function updateLabel() {
    const l = document.documentElement.lang.startsWith("zh") ? labels.zh : labels.en;
    const text = l[on ? 1 : 0];
    btn.setAttribute("aria-label", text);
    btn.title = text;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.classList.toggle("on", on);
  }

  let ctx = null, master = null, oscs = [], timer = null, on = false;

  function build() {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = 1100; filter.Q.value = 0.7;
    const body = ctx.createBiquadFilter();
    body.type = "peaking"; body.frequency.value = 420; body.gain.value = 6;
    filter.connect(body); body.connect(master); master.connect(ctx.destination);

    // Two slightly detuned saw waves = the wing hum; a fast LFO adds flutter.
    const tremolo = ctx.createGain(); tremolo.gain.value = 0.75;
    tremolo.connect(filter);
    [196, 201.5].forEach((f) => {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f;
      o.connect(tremolo); o.start(); oscs.push(o);
    });
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23;
    const lfoDepth = ctx.createGain(); lfoDepth.gain.value = 0.25;
    lfo.connect(lfoDepth); lfoDepth.connect(tremolo.gain); lfo.start(); oscs.push(lfo);
  }

  // Every few seconds a bee "flies by": volume swells and fades, pitch drifts slightly.
  function flyBy() {
    if (!on) return;
    const t = ctx.currentTime;
    const peak = 0.018 + Math.random() * 0.022;
    const dur = 2.5 + Math.random() * 3;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(peak, t, dur * 0.25);
    master.gain.setTargetAtTime(0.004, t + dur * 0.6, dur * 0.2);
    const bend = (Math.random() - 0.5) * 30;
    oscs.slice(0, 2).forEach((o, i) => {
      const base = i ? 201.5 : 196;
      o.frequency.setTargetAtTime(base + bend, t, dur * 0.3);
      o.frequency.setTargetAtTime(base - bend * 0.6, t + dur * 0.5, dur * 0.3);
    });
    timer = setTimeout(flyBy, (dur + 1 + Math.random() * 4) * 1000);
  }

  function start() {
    if (!ctx) build();
    ctx.resume();
    on = true; updateLabel(); flyBy();
  }
  function stop() {
    on = false; updateLabel(); clearTimeout(timer);
    if (ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, 0.15); }
  }

  btn.addEventListener("click", () => (on ? stop() : start()));
  // Pause when the tab is hidden; carry on when it comes back.
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.hidden) { clearTimeout(timer); ctx.suspend(); }
    else if (on) { ctx.resume(); flyBy(); }
  });
  // Keep the label in the current language when EN / 中文 is switched.
  new MutationObserver(updateLabel).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  updateLabel();
})();
