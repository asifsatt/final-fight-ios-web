// The page: the player's ROMs, the board, the picture, the sound, the controls, saving and the menu.
"use strict";
const App = (() => {
  // Some private modes throw on any storage access. Treat that as "no storage" so the game still runs.
  for (const k of ["localStorage", "indexedDB"]) { let ok = false; try { ok = !!window[k]; } catch {} if (!ok) try { Object.defineProperty(window, k, { value: undefined, configurable: true }); } catch {} }
  const $ = (id) => document.getElementById(id);
  const app = { core: null, ready: false, paused: false, steps: 0, drawn: 0 };

  // ---- what is kept on this device
  const db = () => new Promise((yes, no) => { const r = indexedDB.open("finalfight", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
  const store = async (mode, f) => { const d = await db(); return new Promise((yes, no) => { const t = d.transaction("f", mode), q = f(t.objectStore("f")); t.oncomplete = () => { yes(q && q.result); d.close(); }; t.onerror = t.onabort = () => no(t.error); }); };
  const keep = (k, v) => store("readwrite", (s) => s.put(v, k));
  const kept = (k) => store("readonly", (s) => s.get(k)).catch(() => null);
  const setting = (k, v) => { try { if (v === undefined) return localStorage.getItem("finalfight-" + k); localStorage.setItem("finalfight-" + k, v); } catch {} return null; };
  let roms = null, saved = null;

  // ---- the settings: what each can be, first the one to begin with
  const SET = {
    look: { of: ["enhanced", "hd", "classic"] },
    shape: { name: "Picture", of: ["arcade 4:3", "wide", "whole screen"] },
    attack: { name: "Attack held", of: ["keeps hitting", "one hit"] },
    feel: { name: "Stick", of: ["normal", "quick", "gentle"] },
    hands: { name: "Stick side", of: ["left", "right"] },
    size: { name: "Buttons", of: ["normal", "large"] },
    sound: { name: "Sound", of: ["on", "off"] },
    level: { name: "Difficulty", of: ["normal", "hard", "hardest", "easiest", "easy"], dip: 1, to: [0xf4, 0xea, 0xe0, 0xff, 0xfe], next: true },
    lives: { name: "Lives", of: ["2", "3", "4", "1"], dip: 2, to: [0x9f, 0x9e, 0x9d, 0x9c], next: true },
  };
  const now = {};
  for (const k in SET) { const v = setting(k); now[k] = SET[k].of.includes(v) ? v : SET[k].of[0]; }
  const NOTES = {
    classic: "The arcade board’s own pixels, colours and 60 pictures a second.",
    hd: "Four times the detail with smooth outlines, in the game’s own colours. Extra in-between pictures on screens faster than 60 Hz.",
    enhanced: "HD with far more shades, light and roundness on the fighters, real shadows, glowing lamps and sparks, and trails behind fast moves.",
  };
  function set(k, v) {
    if (k === "look") { level = 0; app.settled = false; $("shown").hidden = true; }
    now[k] = v; setting(k, v); labels(); fitted = ""; fit(); draw(1);
    if (k === "sound") volume();
    $("note").textContent = SET[k].next ? "Counts from the next new game" : "";
  }
  for (const k in SET) if (SET[k].name) {
    const b = document.createElement("button");
    b.id = "set-" + k;
    b.addEventListener("click", () => { const s = SET[k]; set(k, s.of[(s.of.indexOf(now[k]) + 1) % s.of.length]); });
    $("settings").append(b);
  }
  // When the picture is not what was asked for, it says so.
  const reason = () => now.look === "classic" ? "" : !screenGL ? "This browser can’t draw the graphics modes, so all of them look alike here." : "";
  function say(t) { const s = $("shown"); s.textContent = t; s.hidden = !t; clearTimeout(say.t); say.t = setTimeout(() => s.hidden = true, 5000); }
  function labels() {
    for (const b of document.querySelectorAll("[data-look]")) b.setAttribute("aria-pressed", b.dataset.look === now.look);
    for (const p of document.querySelectorAll(".lookNote")) p.textContent = reason() || NOTES[now.look];
    for (const k in SET) if (SET[k].name) $("set-" + k).textContent = SET[k].name + ": " + now[k];
    $("game").classList.toggle("swap", now.hands === "right");
    $("game").classList.toggle("large", now.size === "large");
  }
  for (const b of document.querySelectorAll("[data-look]")) b.addEventListener("click", () => set("look", b.dataset.look));

  // ---- the picture
  // Too slow: fewer dots, then fewer still. The colours and the light never change with it.
  const LOOK = { classic: 0, hd: 1, enhanced: 2 }, FINE = [4, 3, 2];
  let canvas = $("screen"), screenGL = null, paint = null, image = null, size = [384, 224], level = 0, first = 0;
  try { screenGL = Screen.make(canvas); } catch (e) { console.warn("No WebGL:", e); }
  if (!screenGL) { const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; paint = c.getContext("2d", { alpha: false }); }
  function draw(part) {
    const c = app.core;
    if (!app.ready) return;
    ++app.drawn;
    if (screenGL) {
      const k = Math.min(1, 2400 / size[0]) * (level > 1 && now.look !== "classic" ? 0.7 : 1);
      screenGL.draw(c, LOOK[now.look], Math.round(size[0] * k), Math.round(size[1] * k), FINE[level], true, part);
      return;
    }
    c._draw(1);
    image ||= (canvas.width = 384, canvas.height = 224, new ImageData(384, 224));
    const d = c._dots_() >> 1, p = c._palette_(), out = image.data;
    for (let i = 0; i < 384 * 224; ++i) {
      let n = c.HEAPU16[d + i * 4]; for (let k = 1; k < 3; ++k) { const q = c.HEAPU16[d + i * 4 + k]; if (q !== 0xffff) n = q; }
      out[i * 4] = c.HEAPU8[p + n * 4]; out[i * 4 + 1] = c.HEAPU8[p + n * 4 + 1]; out[i * 4 + 2] = c.HEAPU8[p + n * 4 + 2]; out[i * 4 + 3] = 255;
    }
    paint.putImageData(image, 0, 0);
  }
  // As big as it goes: what can be seen of the window, bars and notch allowed for.
  const standalone = () => navigator.standalone || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
  let fitted = "";
  function fit() {
    const g = $("game"), v = window.visualViewport;
    if (g.hidden) return;
    if (scrollX || scrollY) scrollTo(0, 0);
    let x = 0, y = 0, w = innerWidth, h = innerHeight;
    if (v) { x = Math.max(0, v.offsetLeft); y = Math.max(0, v.offsetTop); w = v.width; h = v.height; }
    // On its side, Safari can lay its bar over the top without saying so. What is left is the least height a page can have.
    const least = $("least").offsetHeight, room = h - least;
    if ((!v || Math.abs(v.scale - 1) < 0.02) && innerWidth > innerHeight && matchMedia("(pointer:coarse)").matches && !document.fullscreenElement && !standalone() && room > 4 && room < 140) { y += room; h = least; }
    const all = [x, y, w, h, now.shape, now.look].join();
    if (all === fitted) return;
    fitted = all;
    Object.assign(g.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" });
    const shape = now.shape === "arcade 4:3" ? 4 / 3 : 384 / 224, wide = w > h;
    let cw = Math.min(w, h * shape), ch = cw / shape;
    if (now.shape === "whole screen" && wide) { cw = w; ch = h; }
    const pad = parseFloat(getComputedStyle($("menu")).paddingTop), top = wide ? (h - ch) / 2 : pad > 20 ? pad : 0;
    Object.assign(canvas.style, { width: cw + "px", height: ch + "px", left: (w - cw) / 2 + "px", top: top + "px", imageRendering: paint && now.look === "classic" ? "pixelated" : "" });
    size = [cw * devicePixelRatio, ch * devicePixelRatio];
    g.style.setProperty("--under", top + ch + "px");
  }
  for (const o of [window, window.visualViewport]) if (o) for (const e of ["resize", "scroll", "orientationchange", "pageshow"]) o.addEventListener(e, () => { fit(); setTimeout(fit, 150); setTimeout(fit, 700); });
  setInterval(fit, 500);                                       // Safari doesn't always say when its bars move

  // ---- the sound
  let audio = null, player = null, gain = null;
  async function openSound() {
    const Context = window.AudioContext || window.webkitAudioContext;
    try { audio = new Context({ sampleRate: 48000, latencyHint: "interactive" }); } catch { audio = new Context(); }
    audio.resume().catch(() => {});
    gain = audio.createGain();
    gain.connect(audio.destination);
    await audio.audioWorklet.addModule("sound.js");
    player = new AudioWorkletNode(audio, "steps", { numberOfInputs: 0, outputChannelCount: [2] });
    player.port.onmessage = (e) => { app.waiting = e.data; };
    player.connect(gain);
    volume();
  }
  const volume = () => { if (gain) gain.gain.value = now.sound === "on" ? 0.9 : 0; };
  // iOS stops the sound for calls and other apps, and only starts it again from a touch.
  for (const t of ["pointerdown", "touchend", "keydown"]) document.addEventListener(t, () => { if (audio && !app.paused && audio.state !== "running") audio.resume().catch(() => {}); }, { capture: true, passive: true });

  // ---- the clock: 60 steps a second, however many pictures the screen shows
  let last = 0, owed = 0, beat = 1000 / 60, usual = 1000 / 60, slow = 0, each = 1, between = true, late = 0;
  // A screen that runs at 60 a second, or 120, gets one step for each picture, or for each second one, never two or
  // none because a timer was a hair off: that is what makes smooth scrolling stutter. The sound follows (see sound.js).
  function due(t) {
    const d = last ? Math.min(100, t - last) : 1000 / 60;
    last = t;
    if (d < beat * 1.8) beat += (d - beat) * 0.05;       // the screen's own beat, missed pictures left out
    usual += (d - usual) * 0.05;
    const hz = 1000 / beat, n = Math.round(hz / 60), even = n > 0 && Math.abs(hz / 60 / n - 1) < 0.015;
    each = even ? n : hz / 60;
    // A fast screen that the in-between pictures are too much for goes without them.
    if (between && each > 1.4 && now.look !== "classic") { late += d > beat * 1.8 ? 1 : -late / 120; if (late > 40) between = false; }
    if (!even) return d * 0.06;
    const turns = Math.max(1, Math.round(d / beat));
    if (n === 1) owed = Math.round(owed);
    return turns / n;
  }
  // A phone that saves power shows 30 a second whatever is drawn: if fewer dots don't help, it is that, and they all come back.
  function watch(t) {
    if (!screenGL || app.settled || now.look === "classic" || usual < 19.5) { slow = t; return; }
    if (t - slow < 1200) return;
    if (!level) first = usual;
    if (level < FINE.length - 1) ++level; else { if (usual > first * 0.9) level = 0; app.settled = true; }
    slow = t; usual = 1000 / 60;
  }
  function loop(t) {
    requestAnimationFrame(loop);
    if (!app.ready || app.paused) { last = 0; return; }
    const running = player && audio.state === "running";
    owed = Math.min(5, owed + due(t));
    const go = owed >= 0.999;
    for (; owed >= 0.999; --owed) {
      controls();
      app.core._step();
      ++app.steps;
      if (running) { const at = app.core._sound_() >> 1, s = app.core.HEAP16.slice(at, at + app.core._sound_count() * 2); player.port.postMessage(s, [s.buffer]); }
    }
    const more = between && each > 1.4 && now.look !== "classic";
    if (go || more) draw(more ? Math.min(1, Math.max(0, owed) + 1 / each) : 1);
    if (go) { phase(); watch(t); if (app.steps % 1200 === 0) keepPlace(); }
  }

  // ---- the controls
  const RIGHT = 1, LEFT = 2, DOWN = 4, UP = 8, ATTACK = 16, JUMP = 32, COIN = 1, START = [16, 32];
  const KEYS = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: UP, KeyW: UP, ArrowDown: DOWN, KeyS: DOWN, KeyZ: ATTACK, KeyJ: ATTACK, KeyX: JUMP, KeyK: JUMP, Space: JUMP, KeyC: ATTACK | JUMP, KeyL: ATTACK | JUMP };
  const touch = { attack: false, jump: false, special: false }, keys = new Set(), queue = [];
  let stick = 0, pads = [0, 0], padStart = [false, false], at = -1, held = [0, 0];
  // The board wants a coin before Start. Both are given with one press.
  function join(who) {
    if (queue.length) return;
    if (!app.core._credits()) queue.push([6, COIN], [24, 0]);
    queue.push([8, START[who]], [30, 0]);
  }
  const WORD = ["Start", "Go on", "Choose", "Attack"];
  function phase() {
    const p = app.core._phase();
    if (p === at) return;
    at = app.phase = p; $("attack").textContent = WORD[p]; $("game").classList.toggle("waiting", p < 3);
  }
  // Held down, Attack taps itself at the pace the combos want.
  function hits(who, bits) {
    if ((bits & (ATTACK | JUMP)) !== ATTACK || now.attack === "one hit" || at !== 3) { held[who] = 0; return bits; }
    return held[who]++ % 9 < 5 ? bits : bits & ~ATTACK;
  }
  function controls() {
    readPads();
    let one = stick | (touch.attack ? ATTACK : 0) | (touch.jump ? JUMP : 0) | (touch.special ? ATTACK | JUMP : 0) | pads[0];
    for (const k of keys) one |= KEYS[k];
    if ((one & 3) === 3) one &= ~3; if ((one & 12) === 12) one &= ~12;
    if (at < 2) { if (one & (ATTACK | JUMP) && !app.still) join(0); app.still = !!(one & (ATTACK | JUMP)); one = 0; }
    else if (app.still) { if (one & (ATTACK | JUMP)) one &= 15; else app.still = false; }          // the press that started doesn't also choose
    app.core._input(0, hits(0, one)); app.core._input(1, hits(1, pads[1]));
    let panel = 0; if (queue.length) { panel = queue[0][1]; if (!--queue[0][0]) queue.shift(); }
    app.core._panel(panel);
  }
  function readPads() {
    const all = [...(navigator.getGamepads?.() ?? [])].filter((p) => p && p.connected);
    for (let i = 0; i < 2; ++i) {
      const p = all[i]; if (!p) { pads[i] = 0; continue; }
      const b = (n) => !!p.buttons[n]?.pressed, x = p.axes[0] || 0, y = p.axes[1] || 0; let v = way(x, y, 0.35, pads[i] & 15);
      if (b(12)) v |= UP; if (b(13)) v |= DOWN; if (b(14)) v |= LEFT; if (b(15)) v |= RIGHT;
      if (b(2) || b(3)) v |= ATTACK; if (b(0)) v |= JUMP; if (b(1) || b(5)) v |= ATTACK | JUMP;
      pads[i] = v;
      if (v && !i) $("game").classList.add("keys");
      if (b(9) && !padStart[i]) { if (i ? !app.core.HEAPU8[app.core._ram() + 0x8628] : at < 2) join(i); else if (at === 3) pause(); }
      padStart[i] = b(9);
    }
  }
  // Paused, the clock stands still, so the controller's Start is looked for here.
  setInterval(() => { if (app.ready && app.paused) { const p = [...(navigator.getGamepads?.() ?? [])].find(Boolean), on = !!p?.buttons[9]?.pressed; if (on && !padStart[0]) resume(); padStart[0] = on; } }, 60);

  // A direction from how far a stick is pushed. Left and right get the widest share, as a street is walked along more than
  // across; and the way it points now is kept a little beyond its border, so a thumb at rest doesn't flicker between two.
  const SHARE = [[0, 30, RIGHT], [45, 16, RIGHT | DOWN], [90, 30, DOWN], [135, 16, LEFT | DOWN], [180, 30, LEFT], [-135, 16, LEFT | UP], [-90, 30, UP], [-45, 16, RIGHT | UP]];
  function way(x, y, dead, was) {
    if (Math.hypot(x, y) < dead * (was ? 0.75 : 1)) return 0;
    const a = Math.atan2(y, x) * 180 / Math.PI; let best = 0, least = Infinity;
    for (const [to, half, bits] of SHARE) { const off = Math.abs(((a - to) % 360 + 540) % 360 - 180) - half - (bits === was ? 5 : 0); if (off < least) { least = off; best = bits; } }
    return best;
  }

  for (const type of ["keydown", "keyup"]) window.addEventListener(type, (e) => {
    if (!app.ready) return;
    const down = type === "keydown";
    if (e.code === "Escape") { if (down && !e.repeat) if (app.paused) resume(); else pause(); return; }
    if (app.paused) return;
    if (e.code === "Enter") { e.preventDefault(); if (down && !e.repeat && at < 2) join(0); return; }
    if (!KEYS[e.code]) return;
    e.preventDefault();
    $("game").classList.add("keys");
    if (down) keys.add(e.code); else keys.delete(e.code);
  });

  {
    // The stick: the thumb goes down anywhere on its side, and that is the middle.
    const zone = $("left"), base = $("stick"), knob = $("knob"), REACH = { gentle: 60, normal: 44, quick: 30 };
    let finger = null, fx = 0, fy = 0;
    $("hint2").hidden = setting("steered") === "yes";
    const move = (e) => {
      const reach = REACH[now.feel]; let x = e.clientX - fx, y = e.clientY - fy; const d = Math.hypot(x, y);
      // Pushed past its reach, the middle comes along, so turning round is quick.
      if (d > reach) { fx += x * (1 - reach / d); fy += y * (1 - reach / d); x *= reach / d; y *= reach / d; put(); }
      stick = way(x, y, reach * 0.28, stick);
      knob.style.transform = `translate(${x}px,${y}px)`;
      if (stick && !$("hint2").hidden) { $("hint2").hidden = true; setting("steered", "yes"); }
    };
    const put = () => { const b = zone.getBoundingClientRect(); Object.assign(base.style, { left: fx - b.left + "px", top: fy - b.top + "px" }); };
    const drop = () => { finger = null; stick = 0; base.classList.remove("on"); base.removeAttribute("style"); knob.style.transform = ""; };
    zone.addEventListener("pointerdown", (e) => {
      $("game").classList.remove("keys");
      finger = e.pointerId; fx = e.clientX; fy = e.clientY; stick = 0; put(); base.classList.add("on");
      try { zone.setPointerCapture(finger); } catch {}
    });
    zone.addEventListener("pointermove", (e) => { if (e.pointerId === finger) move(e); });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) zone.addEventListener(t, (e) => { if (e.pointerId === finger) drop(); });

    // The buttons: the nearer of Attack and Jump answers wherever the thumb lands, and it can roll from one to the other.
    // Special costs health, so it takes a press on it.
    const right = $("right"), fingers = new Map(), names = ["attack", "jump", "special"];
    const count = () => { for (const n of names) { const on = [...fingers.values()].includes(n); touch[n] = on; $(n).classList.toggle("on", on); } };
    const which = (e) => {
      let best = null, near = Infinity;
      for (const n of names) {
        const b = $(n).getBoundingClientRect(); if (!b.width) continue;
        const d = Math.hypot(e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2) - b.width / 2;
        if (n === "special") { if (d < 2) return n; continue; }
        if (d < near) { near = d; best = n; }
      }
      return best;
    };
    right.addEventListener("pointerdown", (e) => { if (e.target.closest("#pause")) return; $("game").classList.remove("keys"); fingers.set(e.pointerId, which(e)); try { right.setPointerCapture(e.pointerId); } catch {} count(); });
    right.addEventListener("pointermove", (e) => { const was = fingers.get(e.pointerId); if (!was || was === "special") return; const n = which(e); if (n !== was && n !== "special") { fingers.set(e.pointerId, n); count(); } });
    for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) right.addEventListener(t, (e) => { fingers.delete(e.pointerId); count(); });

    // iOS doesn't always say that a finger has gone: every touch is checked against the fingers really there.
    const check = (e) => {
      const on = (z) => [...e.touches].filter((t) => z.contains(t.target)).length;
      if (finger !== null && !on(zone)) drop();
      if (fingers.size && !on(right)) { fingers.clear(); count(); }
    };
    for (const t of ["touchstart", "touchend", "touchcancel"]) document.addEventListener(t, check, { capture: true, passive: true });
    for (const z of [zone, right]) for (const t of ["touchstart", "touchmove"]) z.addEventListener(t, (e) => { if (e.cancelable && !e.target.closest("#pause")) e.preventDefault(); }, { passive: false });
    app.letGo = () => { fingers.clear(); count(); drop(); keys.clear(); };
    for (const t of ["blur", "pagehide", "orientationchange"]) addEventListener(t, app.letGo);
  }

  // ---- saving: the whole board, as it stands
  const take = () => { const c = app.core, n = c._save(), p = c._blob_(0); return c.HEAPU8.slice(p, p + n); };
  const give = (d) => { const c = app.core; c.HEAPU8.set(d, c._blob_(d.length)); queue.length = 0; at = -1; return !!c._load(); };
  function keepPlace() { if (app.ready && app.core._phase() >= 2) { saved = take(); keep("place", saved).catch(() => {}); } }
  let mark = null;
  $("save").addEventListener("click", () => { if (app.core._phase() < 2) { $("note").textContent = "Start a game first"; return; } mark = take(); $("back").disabled = false; keep("mark", mark).then(() => { $("note").textContent = "Saved"; }, () => { $("note").textContent = "Saved until this page is closed"; }); });
  $("back").addEventListener("click", () => { if (mark && give(mark)) resume(); else $("note").textContent = "That save is from another version of this page"; });

  // ---- the menu
  function pause() {
    if (!app.ready || app.paused) return;
    app.paused = true;
    app.letGo();
    keepPlace();
    audio?.suspend().catch(() => {});
    $("note").textContent = "";
    $("menu").hidden = false;
    $("menu").scrollTop = 0;
    $("resume").focus({ preventScroll: true });
  }
  function resume() {
    if (!app.paused) return;
    app.paused = false;
    $("menu").hidden = true;
    player?.port.postMessage(null);
    audio?.resume().catch(() => {});
  }
  $("pause").addEventListener("click", pause);
  $("resume").addEventListener("click", resume);
  $("again").addEventListener("click", () => { begin(); resume(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  addEventListener("pagehide", keepPlace);
  // A new game: past the notices at the board's start, a coin in, and on to the choice of fighter.
  function begin() {
    const c = app.core; for (const k in SET) if (SET[k].dip) c._dip(SET[k].dip, SET[k].to[SET[k].of.indexOf(now[k])]);
    c._reset(); c._input(0, 0); c._input(1, 0); c._panel(0); queue.length = 0; at = -1;
    for (let i = 0; i < 900; ++i) c._step();
    join(0); app.still = true;
  }

  // ---- the player's files
  const problem = (t) => { $("problem").hidden = !t; $("problem").textContent = t || ""; };
  function ready() {
    $("play").textContent = !roms ? "Choose your ROM file" : saved ? "Carry on" : "Start";
    $("fresh").hidden = !(roms && saved);
    $("hint").hidden = !!roms;
    $("gameState").textContent = roms ? "Final Fight arcade, World version" : "";
  }
  $("gameFile").addEventListener("change", async (e) => {
    const files = [...e.target.files];
    if (!files.length) return;
    problem(); $("gameState").textContent = "Checking the file";
    try {
      roms = await Files.find(files);
      ready();
      keep("roms", roms).catch(() => { $("gameState").textContent += ". The browser would not store it, so choose it again next time."; });
      navigator.storage?.persist?.().catch(() => {});
    } catch (x) { ready(); problem(x.message); }
    e.target.value = "";
  });
  $("change").addEventListener("click", () => $("gameFile").click());
  $("play").addEventListener("click", () => { if (roms) launch(saved); else $("gameFile").click(); });
  $("fresh").addEventListener("click", () => launch(null));

  // ---- off we go
  const script = (src) => new Promise((yes, no) => { const s = document.createElement("script"); s.src = src; s.onload = yes; s.onerror = () => no(new Error("Could not load " + src + ".")); document.head.append(s); });
  async function launch(from) {
    problem();
    $("play").disabled = $("fresh").disabled = true;
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}     // heard with the ring switch on silent
    if (!standalone() && matchMedia("(pointer:coarse)").matches) document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    const sounding = openSound().catch((e) => { console.warn("No sound:", e); });              // only a tap may start it, so before any waiting
    $("setup").hidden = true;
    $("game").hidden = false;
    document.documentElement.style.overflow = "hidden";
    document.body.style.background = "#000";
    fit();
    try {
      await Promise.all([script("core/board.js"), sounding]);
      const core = app.core = await Board({ locateFile: (f) => "core/" + f });
      Files.place(core, roms);
      core._boot(audio ? audio.sampleRate : 48000);
      mark = await kept("mark"); $("back").disabled = !mark;
      await new Promise((r) => setTimeout(r, 30));             // let the words on the screen be seen first
      if (!(from && give(from))) begin();
      app.ready = true;
      $("wait").hidden = true;
      phase();
      requestAnimationFrame(loop);
    } catch (e) { console.error(e); $("wait").textContent = (e.message || "Could not start.") + " Reload the page to try again."; }
  }

  labels();
  $("home").hidden = !!standalone();
  Promise.all([kept("roms"), kept("place")]).then(([d, p]) => { if (p) saved = p; if (d && !roms) roms = d; ready(); });
  if ("serviceWorker" in navigator && /^http/.test(location.protocol) && !/claude/.test(location.hostname)) navigator.serviceWorker.register("sw.js").then(async () => {
    // The first visit's files were fetched before the worker was there: have it keep them all, for offline.
    await navigator.serviceWorker.ready;
    const c = await caches.open("finalfight");
    if (!await c.match("app.js") || !await c.match("core/board.wasm")) await c.addAll(["./", "app.js", "screen.js", "files.js", "sound.js", "manifest.webmanifest", "icon.png", "core/board.js", "core/board.wasm"]);
  }).catch(() => {});
  return Object.assign(app, { set, now, touch, way, stick: () => stick, level: () => level, each: () => each, gl: !!screenGL });
})();
window.App = App;
