// The picture, by WebGL. The board core hands over three sheets of colour numbers (the scenery, the fighters, and the
// lettering in front of them), and each is treated in its own way before they are laid over each other.
//   classic   the board's own dots and colours, evenly sized
//   hd        every sheet redrawn at four times the dots, with its slanted and curved outlines made smooth
//   enhanced  hd, with the shades between the board's 16 a figure melted in, light and roundness on the fighters, the
//             colour of the place falling on them, shadows on the ground, glowing lamps and sparks, trails behind fast moves
"use strict";
const Screen = (() => {
  const W = 384, H = 224, PEOPLE = 16;
  const TOP = `#version 300 es
precision highp float; precision highp int; precision highp usampler2D;
in vec2 at;
`;
  const ONE = TOP + "out vec4 o;\n";
  const VERTEX = `#version 300 es
out vec2 at; void main(){ at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(at * 2. - 1., 0, 1); }`;

  // Colour numbers to colours, one picture for each sheet. Everything is upside down from here on, top row first, until SHOW.
  const PAINT = TOP + `
layout(location=0) out vec4 a; layout(location=1) out vec4 b; layout(location=2) out vec4 c;
uniform usampler2D dots; uniform sampler2D palette;
vec4 colour(uint n) { return n > 0xbffu ? vec4(0) : vec4(texelFetch(palette, ivec2(n & 63u, n >> 6), 0).rgb, 1); }
void main() { uvec4 d = texelFetch(dots, ivec2(gl_FragCoord.xy), 0); a = colour(d.r); b = colour(d.g); c = colour(d.b); }`;

  // Outlines redrawn smoothly. After xBR level 2 by Hyllian (MIT licence): at each corner of a dot it weighs which way an
  // edge runs through the 21 dots around, and cuts the corner at 45, 30 or 60 degrees.
  const SMOOTH = ONE + `
uniform sampler2D from; uniform float scale;
ivec2 p; 
vec4 t(int x, int y) { return texelFetch(from, clamp(p + ivec2(x, y), ivec2(0), ivec2(${W - 1}, ${H - 1})), 0); }
float l(vec4 c) { return dot(c, vec4(14.352, 28.176, 5.472, 34.)); }
vec4 df(vec4 a, vec4 b) { return abs(a - b); }
bvec4 eq(vec4 a, vec4 b) { return lessThan(df(a, b), vec4(4.)); }
bvec4 ne(vec4 a, vec4 b) { return greaterThan(df(a, b), vec4(.005)); }
bvec4 and(bvec4 a, bvec4 b) { return bvec4(a.x && b.x, a.y && b.y, a.z && b.z, a.w && b.w); }
bvec4 or(bvec4 a, bvec4 b) { return bvec4(a.x || b.x, a.y || b.y, a.z || b.z, a.w || b.w); }
vec4 wd(vec4 a, vec4 b, vec4 c, vec4 d, vec4 e, vec4 f, vec4 g, vec4 h) { return df(a, b) + df(a, c) + df(d, e) + df(d, f) + 4. * df(g, h); }
void main() {
  vec2 q = at * vec2(${W}, ${H}); p = ivec2(q); vec2 fp = fract(q);
  vec4 E = t(0, 0), B = t(0, -1), D = t(-1, 0), F = t(1, 0), G_ = t(0, 1);
  if (E == B && E == D && E == F && E == G_) { o = E; return; }
  vec4 A = t(-1, -1), C = t(1, -1), G = t(-1, 1), I = t(1, 1);
  vec4 b = vec4(l(B), l(D), l(G_), l(F)), c = vec4(l(C), l(A), l(G), l(I)), e = vec4(l(E));
  vec4 d = b.yzwx, f = b.wxyz, g = c.zwxy, h = b.zwxy, i = c.wxyz;
  vec4 i4 = vec4(l(t(2, 1)), l(t(1, -2)), l(t(-2, -1)), l(t(-1, 2))), i5 = vec4(l(t(1, 2)), l(t(2, -1)), l(t(-1, -2)), l(t(-2, 1))), h5 = vec4(l(t(0, 2)), l(t(2, 0)), l(t(0, -2)), l(t(-2, 0))), f4 = h5.yzwx;
  const vec4 Ao = vec4(1, -1, -1, 1), Bo = vec4(1, 1, -1, -1), Co = vec4(1.5, .5, -.5, .5), Bx = vec4(.5, 2, -.5, -2), Cx = vec4(1, 1, -.5, 0), By = vec4(2, .5, -2, -.5), Cy = vec4(2, 0, -1, .5);
  vec4 s = vec4(.7 / scale);
  vec4 fx45 = smoothstep(Co - s, Co + s, Ao * fp.y + Bo * fp.x), fx30 = smoothstep(Cx - s, Cx + s, Ao * fp.y + Bx * fp.x), fx60 = smoothstep(Cy - s, Cy + s, Ao * fp.y + By * fp.x);
  bvec4 one = and(and(ne(e, f), ne(e, h)), or(or(and(not(eq(f, b)), not(eq(f, c))), and(not(eq(h, d)), not(eq(h, g)))), or(and(eq(e, i), or(and(not(eq(f, f4)), not(eq(f, i4))), and(not(eq(h, h5)), not(eq(h, i5))))), or(eq(e, g), eq(e, c)))));
  bvec4 edge = and(lessThan(wd(e, c, g, i, h5, f4, h, f), wd(h, d, i5, f, i4, b, e, i)), one);
  bvec4 left = and(and(lessThanEqual(2. * df(f, g), df(h, c)), and(ne(e, g), ne(d, g))), edge), up = and(and(greaterThanEqual(df(f, g), 2. * df(h, c)), and(ne(e, c), ne(b, c))), edge);
  vec4 m = max(max(vec4(edge) * fx45, vec4(left) * fx30), vec4(up) * fx60);
  bvec4 px = lessThanEqual(df(e, f), df(e, h));
  vec4 r1 = mix(mix(E, px.x ? F : G_, m.x), px.z ? D : B, m.z), r2 = mix(mix(E, px.y ? B : F, m.y), px.w ? G_ : D, m.w);
  o = abs(l(E) - l(r1)) < abs(l(E) - l(r2)) ? r2 : r1;
}`;

  // The steps between shades of a like colour run together, along one way and then the other. Lines and outlines stay.
  const MELT = ONE + `
uniform sampler2D from; uniform ivec2 way; uniform float reach;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = textureSize(from, 0) - 1; vec4 c = texelFetch(from, p, 0);
  if (c.a < .01) { o = c; return; }
  vec4 sum = c; float all = 1.;
  for (int i = 1; i <= 4; ++i) for (int k = -1; k <= 1; k += 2) {
    vec4 n = texelFetch(from, clamp(p + way * i * k, ivec2(0), most), 0); vec4 d = n - c;
    float w = exp(-dot(d * d, vec4(1., 1.5, .7, 4.)) * reach - float(i * i) * .07); sum += n * w; all += w;
  }
  o = sum / all;
}`;

  // Shadows: each fighter's own outline, laid flat on the ground behind, leaning away from the light. Softer further from the feet.
  const SHADOW = ONE + `
uniform sampler2D who; uniform vec4 people[${PEOPLE}]; uniform int count;
void main() {
  vec2 p = at * vec2(${W}, ${H}); float dark = 0.;
  for (int i = 0; i < count; ++i) {
    vec4 q = people[i]; vec2 d = p - q.xy; float up = -d.y / .30;       // how high on the body this part of the shadow comes from
    float foot = exp(-dot(d * d, vec2(.0042, .055))) * .85 / (1. + q.z * .035);
    dark = max(dark, foot);
    if (up < -4. || up > 105. || abs(d.x) > 90.) continue;
    float lean = up * .42, soft = 1. + max(up, 0.) * .035, a = 0.;
    for (int k = 0; k < 6; ++k) { vec2 j = vec2(float(k % 3) - 1., float(k / 3) - .5) * soft * vec2(1.3, 2.4); vec2 s = vec2(p.x - lean, q.y - q.z - up) + j; if (abs(s.x - q.x) < 52.) a += texture(who, s / vec2(${W}, ${H})).a; }
    dark = max(dark, a / 6. * mix(1., .42, clamp(up / 100., 0., 1.)) * smoothstep(-4., 1., up) / (1. + q.z * .008));
  }
  o = vec4(dark);
}`;

  // What the fighters leave behind them: the last pictures of the sheet, fading, moved along with the scenery.
  const TRAIL = ONE + `
uniform sampler2D who, old; uniform vec2 moved;
void main() { vec4 c = texture(who, at), h = moved.x > 2. ? vec4(0) : texture(old, at + moved) * .60 - .004; o = c + max(h, vec4(0)) * (1. - c.a); }`;

  // Everything laid together, lit.
  const LIGHT = ONE + `
uniform sampler2D back, who, sharp, shadow, trail; uniform vec3 air;
const vec3 L = vec3(.3, .6, .1);
vec4 w(vec2 d) { return texture(who, at + d / vec2(${W}, ${H})); }
void main() {
  vec3 v = texture(back, at).rgb;
  // The scenery: a touch calmer and deeper than what moves before it, and lit where its own drawing faces up.
  vec2 px = vec2(1. / ${W}., 1. / ${H}.);
  float relief = dot(texture(back, at + px * vec2(-.5, .6)).rgb - texture(back, at - px * vec2(-.5, .6)).rgb, L);
  v *= 1. - clamp(relief, -.35, .35) * .28;
  float g = dot(v, L); v = mix(vec3(g), v, 1.04) * mix(.90, 1., smoothstep(.0, .55, g));
  float dark = texture(shadow, at).r;
  v *= mix(vec3(1), vec3(.16, .17, .26), dark);
  vec4 t = texture(trail, at); v = mix(v, t.a > .01 ? t.rgb / t.a : v, t.a * .42);
  vec4 c = texture(who, at);
  if (c.a > .01) {
    vec3 k = c.rgb / c.a; float l = dot(k, L);
    // Roundness: which way the nearest outline is, at three distances, and the drawing's own light and dark.
    vec2 n = vec2(0);
    for (int i = 0; i < 3; ++i) { float r = float(1 << i) * 1.6; n += vec2(w(vec2(-r, 0)).a - w(vec2(r, 0)).a, w(vec2(0, -r)).a - w(vec2(0, r)).a) * -(.55 - .1 * float(i)); }
    vec2 m = vec2(dot(w(vec2(-.8, 0)).rgb - w(vec2(.8, 0)).rgb, L), dot(w(vec2(0, -.8)).rgb - w(vec2(0, .8)).rgb, L));
    vec3 N = normalize(vec3(n - m * .9, 1.1)), S = normalize(vec3(-.55, -.72, .62));
    float day = dot(N, S) - S.z;
    k *= 1. + clamp(day, -.5, .7) * .62 * mix(vec3(1.1, 1., .86), air, .35);
    k *= mix(vec3(1), .62 + .5 * air, .30);
    float rim = smoothstep(.25, .95, dot(n, S.xy)) * (1. - w(vec2(-2.2, -2.6)).a);
    k += (air * .5 + vec3(.5, .46, .38)) * rim * (.10 + .34 * l);
    k += vec3(1., .96, .88) * pow(max(dot(N, normalize(S + vec3(0, 0, 1))), 0.), 28.) * .16 * l * l;
    vec3 fine = texture(sharp, at).rgb; k += (fine - c.rgb) * .35;       // the small drawing kept crisp
    v = mix(v, clamp(k, 0., 1.), c.a);
  }
  o = vec4(v, c.a);
}`;
  const BRIGHT = ONE + `
uniform sampler2D from;
void main() {
  vec4 c = texture(from, at); float most = max(c.r, max(c.g, c.b)), least = min(c.r, min(c.g, c.b));
  // Lamps, neon and sparks glow; a white shirt or pale wall doesn't.
  o = vec4(c.rgb * smoothstep(.72, 1., most) * mix(.16, 1., smoothstep(.12, .6, most - least)) * mix(1., .6, c.a), 1);
}`;
  const SPREAD = ONE + `
uniform sampler2D from; uniform vec2 way;
void main() { o = texture(from, at) * .227 + (texture(from, at + way * 1.385) + texture(from, at - way * 1.385)) * .316 + (texture(from, at + way * 3.231) + texture(from, at - way * 3.231)) * .0703; }`;

  const SHOW = ONE + `
uniform sampler2D a, b, c, glow; uniform int look; uniform vec2 ratio; uniform float glowing;
vec4 even(sampler2D s, vec2 uv) {                                     // evenly sized dots: mixed only on the line between two
  vec2 n = vec2(textureSize(s, 0)), p = uv * n, f = fract(p) - .5, soft = clamp(1. / ratio * vec2(n.x / ${W}., n.y / ${H}.), .001, 1.);
  return texture(s, (floor(p) + .5 + clamp(abs(f) - (.5 - soft * .5), 0., 1.) / soft * sign(f)) / n);
}
void main() {
  vec2 uv = vec2(at.x, 1. - at.y);
  vec4 f; vec3 v;
  if (look == 2) {
    v = texture(a, uv).rgb;
    vec3 g = texture(glow, uv).rgb; v = 1. - (1. - v) * (1. - g * glowing);
    // As on film: fuller darks, warm lights, cool shade, more colour where there is some.
    float l = dot(v, vec3(.25, .62, .13)), d = max(v.r, max(v.g, v.b)) - min(v.r, min(v.g, v.b));
    v = mix(vec3(l), v, 1. + .26 * (1. - d)); v = clamp(v, 0., 1.);
    v = mix(v, v * v * (3. - 2. * v), .34);
    v *= mix(vec3(.93, .98, 1.10), vec3(1.05, 1.01, .95), smoothstep(.06, .6, l));
    vec2 k = at - .5; v *= 1. - dot(k, k) * .30;
  } else { v = even(a, uv).rgb; f = even(b, uv); v = v * (1. - f.a) + f.rgb; }
  f = look == 0 ? even(c, uv) : texture(c, uv); v = v * (1. - f.a) + f.rgb;
  if (look == 2) v += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.;
  o = vec4(v, 1);
}`;

  function make(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    if (!gl) return null;
    let lost = false, P, tex, T = {}, big = 0, turn = 0, scroll = null, count = -1;
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; });
    canvas.addEventListener("webglcontextrestored", () => { lost = false; start(); });
    function program(text) {
      const p = gl.createProgram();
      for (const [type, s] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, text]]) { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map((x) => gl.getShaderInfoLog(x)).join());
      const u = {};
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
      return { p, u };
    }
    function texture(filter) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    function target(w, h, sheets = 1, filter = gl.LINEAR) {
      const f = gl.createFramebuffer(), t = []; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      for (let i = 0; i < sheets; ++i) { t.push(texture(filter)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t[i], 0); }
      gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      return { t: t[0], all: t, f, w, h };
    }
    const drop = (k) => { if (T[k]) { T[k].all.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(T[k].f); delete T[k]; } };
    function start() {
      P = {}; for (const [k, s] of Object.entries({ PAINT, SMOOTH, MELT, SHADOW, TRAIL, LIGHT, BRIGHT, SPREAD, SHOW })) P[k] = program(s);
      gl.bindVertexArray(gl.createVertexArray()); gl.disable(gl.BLEND); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      tex = { dots: texture(gl.NEAREST) }; gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16UI, W, H);
      tex.palette = texture(gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 64, 48);
      T = { paint: target(W, H, 3) }; big = 0; scroll = null;
    }
    // One pass: program k to target `to` (null: the screen), from textures by name, with set() giving the rest.
    function pass(k, to, from, set) {
      const { p, u } = P[k]; gl.useProgram(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
      Object.keys(from).forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, from[n]); gl.uniform1i(u[n], i); });
      if (set) set(u);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // The bigger pictures are made when a look first needs them, and again when their size changes.
    function room(look, n) {
      if (big !== n) { for (const k of Object.keys(T)) if (k !== "paint") drop(k); big = n; scroll = null; }
      for (const k of ["A", "B", "C"]) T[k] ||= target(W * n, H * n);
      if (look < 2) return;
      for (const k of ["A2", "B2", "m", "lit"]) T[k] ||= target(W * n, H * n);
      T.shade ||= target(W * 2, H * 2); T.old0 ||= target(W, H); T.old1 ||= target(W, H);
      for (const k of ["g0", "g1"]) T[k] ||= target(W, H);
    }
    // The board's colours, once for each of its pictures, strobing lights and all. Also finds the light of the place: the
    // colour of the scenery all round, which turns slowly, so that fighters don't change colour as they walk.
    const shown = new Uint8Array(3072 * 4), air = new Float32Array([1, 1, 1]), mean = [0, 0, 0];
    let seen = -1;
    function colours(c, d) {
      const tick = c._ticks(), from = c._palette_(); if (tick === seen) return;
      const jump = seen < 0 || Math.abs(tick - seen) > 8; seen = tick;
      shown.set(c.HEAPU8.subarray(from, from + 12288));
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < W * H; i += 61) { const q = c.HEAPU16[d + i * 4] * 4; if (q < 12288) { r += shown[q]; g += shown[q + 1]; b += shown[q + 2]; ++n; } }
      if (!n || r + g + b < n * 12) return;                                  // a black screen says nothing
      const k = jump || !mean[0] && !mean[1] && !mean[2] ? 1 : .006; [r, g, b].forEach((v, i) => { mean[i] += (v / n / 255 - mean[i]) * k; });
      const l = mean[0] * .3 + mean[1] * .6 + mean[2] * .1, a = mean.map((v) => l + (v - l) * 1.35), most = Math.max(...a, .25); a.forEach((v, i) => { air[i] = Math.max(0, v) / most; });
    }
    start();
    return {
      // c: the core. look: 0 classic, 1 hd, 2 enhanced. cw, ch: the canvas in screen pixels. fine: dots each way. glow, step: has the game moved on.
      draw(c, look, cw, ch, fine = 4, glow = true, part = 1) {
        if (lost) return;
        c._draw(part);
        if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
        gl.activeTexture(gl.TEXTURE0);
        const d = c._dots_() >> 1; colours(c, d);
        gl.bindTexture(gl.TEXTURE_2D, tex.dots); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA_INTEGER, gl.UNSIGNED_SHORT, c.HEAPU16, d);
        gl.bindTexture(gl.TEXTURE_2D, tex.palette); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 48, gl.RGBA, gl.UNSIGNED_BYTE, shown);
        pass("PAINT", T.paint, { dots: tex.dots, palette: tex.palette });
        const [a, b, f] = T.paint.all, ratio = (u) => { gl.uniform1i(u.look, look); gl.uniform2f(u.ratio, cw / W, ch / H); gl.uniform1f(u.glowing, glow ? .55 : 0); };
        if (!look) { pass("SHOW", null, { a, b, c: f, glow: a }, ratio); return; }
        room(look, fine);
        const scale = (u) => gl.uniform1f(u.scale, fine);
        pass("SMOOTH", T.A, { from: a }, scale); pass("SMOOTH", T.B, { from: b }, scale); pass("SMOOTH", T.C, { from: f }, scale);
        if (look === 1) { pass("SHOW", null, { a: T.A.t, b: T.B.t, c: T.C.t, glow: a }, ratio); return; }
        for (const [from, to, reach] of [["A", "A2", 70], ["B", "B2", 42]]) {
          pass("MELT", T.m, { from: T[from].t }, (u) => { gl.uniform2i(u.way, 1, 0); gl.uniform1f(u.reach, reach); });
          pass("MELT", T[to], { from: T.m.t }, (u) => { gl.uniform2i(u.way, 0, 1); gl.uniform1f(u.reach, reach); });
        }
        const people = c.HEAP16.subarray(c._people() >> 1, (c._people() >> 1) + PEOPLE * 4); let n = 0; while (n < PEOPLE && people[n * 4 + 3]) ++n;
        pass("SHADOW", T.shade, { who: b }, (u) => { gl.uniform1i(u.count, n); gl.uniform4fv(u.people, Float32Array.from(people)); });
        // The trail takes one picture for each that the board makes, however many the screen shows.
        const r = c._regs(0) >> 1, sx = c.HEAP16[r + 8], sy = c.HEAP16[r + 9], tick = c._ticks();
        if (tick !== count) {
          let dx = scroll ? sx - scroll[0] : 999, dy = scroll ? sy - scroll[1] : 0; const cut = Math.abs(dx) > 24 || Math.abs(dy) > 24 || Math.abs(tick - count) > 8;
          pass("TRAIL", T["old" + (turn ^ 1)], { who: b, old: T["old" + turn].t }, (u) => gl.uniform2f(u.moved, cut ? 9 : dx / W, cut ? 9 : dy / H));
          turn ^= 1; scroll = [sx, sy]; count = tick;
        }
        pass("LIGHT", T.lit, { back: T.A2.t, who: T.B2.t, sharp: T.B.t, shadow: T.shade.t, trail: T["old" + turn].t }, (u) => gl.uniform3fv(u.air, air));
        if (glow) {
          pass("BRIGHT", T.g0, { from: T.lit.t });
          for (const k of [1, 2.6]) {
            pass("SPREAD", T.g1, { from: T.g0.t }, (u) => gl.uniform2f(u.way, k / W, 0));
            pass("SPREAD", T.g0, { from: T.g1.t }, (u) => gl.uniform2f(u.way, 0, k / H));
          }
        }
        pass("SHOW", null, { a: T.lit.t, b: T.B.t, c: T.C.t, glow: glow ? T.g0.t : a }, ratio);
      },
    };
  }
  return { make };
})();
