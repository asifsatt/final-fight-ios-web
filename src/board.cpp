// A Capcom CPS-1 board as Final Fight uses it: 68000, Z80, YM2151, OKI M6295 and the two custom video chips.
// Chip emulators: Musashi (68000), superzazu/z80, ymfm (YM2151). How the board fits together was learnt from
// MAME's cps1 driver. This file draws the board's picture as three sheets (behind the sprites, the sprites,
// in front of them) of colour numbers, so that the page can treat each in its own way.
#include <cstdint>
#include <cstring>
#include <cmath>
#include <vector>
#include "ymfm_opm.h"
extern "C" {
#include "m68k.h"
#include "m68kcpu.h"
#include "z80.h"
}
#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#define API extern "C" EMSCRIPTEN_KEEPALIVE
#else
#define API extern "C"
#endif
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32;

static const int W = 384, H = 224, NONE = 0xffff;
static u8 program[0x100000], tiles[0x200000], music[0x18000], samples[0x40000], pens[0x400000];   // pens: one byte a dot

// All that changes while it runs, in one piece, for saving.
struct Voice { u8 on, volume; int base, at, count, signal, step; };
static struct State {
  u8 ram[0x10000], video[0x30000], sound[0x800];
  u16 a[0x20], b[0x20], objects[0x400], colours[0xc00];
  u8 latch[2], bank, pin7; int okiCommand; Voice voice[4];
  int timer[2]; u8 line, vblank; double owed68, owedZ, owedOki, owedOut; int okiNow, okiWas, ym, ymWas; u32 frame;
} s;
static z80 z;
static u8 keys[2], system_ = 0xff, dips[3] = { 0xff, 0xf4, 0x9f };   // the switches as the factory set them
static double speed68 = 1; static int rate = 48000; static bool booted;
static u16 dots[W * H * 4]; static u8 palette[0xc00 * 4]; static short out[4096 * 2]; static int outCount;
static int diff[49 * 16];
static u16 was[0x400], wasA[0x20], now_[0x400], nowA[0x20];     // the last picture's sprites and scrolling, and those to draw

static inline u16 v16(u32 i) { return s.video[i * 2] << 8 | s.video[i * 2 + 1]; }

// ---- the 68000's side
static void colours();
static u32 in16(u32 a) {
  if (a < 0x800008) return (u16)~(keys[1] << 8 | keys[0]);
  if (a >= 0x800018 && a < 0x800020) { int n = (a - 0x800018) >> 1; return (n ? dips[n - 1] : system_) << 8 | 0xff; }
  if (a >= 0x800140 && a < 0x800180) { int n = (a - 0x800140) >> 1; return n == 0x10 ? 4 : s.b[n]; }        // the chip's own number, asked for at the start
  return 0xffff;
}
static void out16(u32 a, u16 d, u16 mask) {
  auto put = [&](u16& r) { r = (r & ~mask) | (d & mask); };
  if (a >= 0x800100 && a < 0x800140) { int n = (a - 0x800100) >> 1; put(s.a[n]); if (n == 5) colours(); }      // writing where the colours are fetches them
  else if (a >= 0x800140 && a < 0x800180) put(s.b[(a - 0x800140) >> 1]);
  else if (a >= 0x800180 && a < 0x800188) s.latch[0] = mask & 0xff ? d : d >> 8;
  else if (a >= 0x800188 && a < 0x800190) { if (mask & 0xff) s.latch[1] = d; }
}
static inline u8* memory(u32 a) {
  if (a < 0x100000) return program + a;
  if (a >= 0xff0000) return s.ram + (a & 0xffff);
  if (a >= 0x900000 && a < 0x930000) return s.video + (a - 0x900000);
  return nullptr;
}
extern "C" unsigned m68k_read_memory_8(unsigned a) { a &= 0xffffff; if (u8* p = memory(a)) return *p; u32 w = in16(a & ~1u); return a & 1 ? w & 0xff : w >> 8; }
extern "C" unsigned m68k_read_memory_16(unsigned a) { a &= 0xffffff; if (u8* p = memory(a)) return p[0] << 8 | p[1]; return in16(a); }
extern "C" unsigned m68k_read_memory_32(unsigned a) { return m68k_read_memory_16(a) << 16 | m68k_read_memory_16(a + 2); }
extern "C" void m68k_write_memory_8(unsigned a, unsigned d) { a &= 0xffffff; if (a < 0x100000) return; if (u8* p = memory(a)) *p = d; else out16(a & ~1u, d * 0x101, a & 1 ? 0xff : 0xff00); }
extern "C" void m68k_write_memory_16(unsigned a, unsigned d) { a &= 0xffffff; if (a < 0x100000) return; if (u8* p = memory(a)) { p[0] = d >> 8; p[1] = d; } else out16(a, d, 0xffff); }
extern "C" void m68k_write_memory_32(unsigned a, unsigned d) { m68k_write_memory_16(a, d >> 16); m68k_write_memory_16(a + 2, d & 0xffff); }
extern "C" unsigned m68k_read_disassembler_16(unsigned a) { return m68k_read_memory_16(a); }
extern "C" unsigned m68k_read_disassembler_32(unsigned a) { return m68k_read_memory_32(a); }
extern "C" int board_ack(int) { m68k_set_irq(0); return M68K_INT_ACK_AUTOVECTOR; }

// ---- the sound
static struct Chip : ymfm::ymfm_interface {
  void ymfm_set_timer(uint32_t n, int32_t clocks) override { s.timer[n] = clocks < 0 ? 0 : clocks; }
  void ymfm_update_irq(bool on) override { s.line = on; }
  void tick(int clocks) { for (int n = 0; n < 2; ++n) if (s.timer[n] > 0) { s.timer[n] -= clocks; if (s.timer[n] <= 0) { int late = s.timer[n]; s.timer[n] = 0; m_engine->engine_timer_expired(n); if (s.timer[n] > 0) s.timer[n] = s.timer[n] + late > 0 ? s.timer[n] + late : 1; } } }
} host;
static ymfm::ym2151 chip(host);

static void oki(u8 d) {
  static const u8 level[16] = { 32, 22, 16, 11, 8, 6, 4, 3, 2 };
  if (s.okiCommand >= 0) {
    for (int n = 0; n < 4; ++n) if (d >> 4 >> n & 1) {
      Voice& v = s.voice[n]; if (v.on) continue;
      const u8* p = samples + s.okiCommand * 8;
      int from = (p[0] << 16 | p[1] << 8 | p[2]) & 0x3ffff, to = (p[3] << 16 | p[4] << 8 | p[5]) & 0x3ffff;
      if (from < to) v = { 1, level[d & 15], from, 0, 2 * (to - from + 1), 0, 0 };
    }
    s.okiCommand = -1;
  } else if (d & 0x80) s.okiCommand = d & 0x7f;
  else for (int n = 0; n < 4; ++n) if (d >> 3 >> n & 1) s.voice[n].on = 0;
}
static int okiSample() {
  static const int shift[8] = { -1, -1, -1, -1, 2, 4, 6, 8 };
  int sum = 0;
  for (Voice& v : s.voice) if (v.on) {
    int k = samples[(v.base + v.at / 2) & 0x3ffff] >> (v.at & 1 ? 0 : 4) & 15;
    v.signal += diff[v.step * 16 + k]; v.signal = v.signal > 2047 ? 2047 : v.signal < -2048 ? -2048 : v.signal;
    v.step += shift[k & 7]; v.step = v.step < 0 ? 0 : v.step > 48 ? 48 : v.step;
    sum += v.signal * v.volume / 2;                                            // full volume: 15 bits
    if (++v.at >= v.count) v.on = 0;
  }
  return sum;
}
static u8 zRead(void*, u16 a) {
  if (a < 0x8000) return music[a];
  if (a < 0xc000) return music[0x10000 + (s.bank ? 0x4000 : 0) + (a & 0x3fff)];
  if (a >= 0xd000 && a < 0xd800) return s.sound[a & 0x7ff];
  if (a == 0xf000 || a == 0xf001) return chip.read_status();
  if (a == 0xf002) { u8 r = 0xf0; for (int n = 0; n < 4; ++n) r |= s.voice[n].on << n; return r; }
  if (a == 0xf008) return s.latch[0];
  if (a == 0xf00a) return s.latch[1];
  return 0xff;
}
static void zWrite(void*, u16 a, u8 d) {
  if (a >= 0xd000 && a < 0xd800) s.sound[a & 0x7ff] = d;
  else if (a == 0xf000) chip.write_address(d);
  else if (a == 0xf001) chip.write_data(d);
  else if (a == 0xf002) oki(d);
  else if (a == 0xf004) s.bank = d & 1;
  else if (a == 0xf006) s.pin7 = d & 1;
}
static void hook() { z.read_byte = zRead; z.write_byte = zWrite; z.port_in = [](z80*, u8) -> u8 { return 0xff; }; z.port_out = [](z80*, u8, u8) {}; z.userdata = nullptr; }

static const double ZCLOCK = 3579545, YMRATE = ZCLOCK / 64;
static void soundRun(double cycles) {
  s.owedZ += cycles;
  while (s.owedZ >= 64) {
    s.owedZ -= 64;
    static thread_local long spare = 0;
    unsigned long from = z.cyc; long want = 64 - spare;
    while ((long)(z.cyc - from) < want) { z.int_pending = s.line; z.int_data = 0xff; z80_step(&z); }
    spare = (long)(z.cyc - from) - want;
    host.tick(64);
    ymfm::ym2151::output_data o; chip.generate(&o);
    s.owedOki += 1e6 / (s.pin7 ? 132 : 165) / YMRATE;
    if (s.owedOki >= 1) { s.owedOki -= 1; s.okiWas = s.okiNow; s.okiNow = okiSample(); }
    int drum = s.okiWas + (int)((s.okiNow - s.okiWas) * s.owedOki);
    s.ymWas = s.ym; s.ym = (int)((o.data[0] + o.data[1]) * .35 + drum * .30);
    // To the page's own rate.
    s.owedOut += rate / YMRATE;
    while (s.owedOut >= 1) {
      s.owedOut -= 1;
      double part = 1 - s.owedOut / (rate / YMRATE); part = part < 0 ? 0 : part;
      int v = (int)(s.ymWas + (s.ym - s.ymWas) * part); v = v > 32767 ? 32767 : v < -32768 ? -32768 : v;
      if (outCount < 4096) { out[outCount * 2] = out[outCount * 2 + 1] = v; ++outCount; }
    }
  }
}

// ---- the picture
static inline u32 base(int r, int size) { return ((s.a[r] * 256u) & ~(size - 1u) & 0x3ffff) / 2; }
static void colours() {
  u32 p = base(5, 0x400), first = p; u16 on = s.b[0x15];
  for (int page = 0; page < 6; ++page) {
    if (on >> page & 1) for (int i = 0; i < 0x200; ++i) { if (p < 0x18000) s.colours[page * 0x200 + i] = v16(p); ++p; }
    else if (p != first) p += 0x200;
  }
}
// One layer of tiles over `to` (every 4th u16). high: if given, marks the dots that hide sprites.
static void layer(int n, u16* to, u8* high) {
  static const int mask[3] = { 2, 4, 8 };
  const u16 control = s.b[0x17], video = s.a[0x11];
  if (!(control & mask[n]) || (n && !(video >> (n + 1) & 1))) return;
  const int shift = 3 + n, size = 1 << shift;
  const u32 map = base(1 + n, 0x4000), other = base(4, 0x800);
  const int sx = nowA[6 + n * 2], sy = nowA[7 + n * 2];
  static const int pri[4] = { 0x13, 0x18, 0x14, 0x19 };
  u16 front[4]; for (int i = 0; i < 4; ++i) front[i] = s.b[pri[i]];
  for (int y = 0; y < H; ++y) {
    const int py = y + 16 + sy, row = (py >> shift) & 63, iy = py & (size - 1);
    int px = 64 + sx; if (n == 1 && video & 1) px += v16(other + ((y + 16 + s.a[0x10]) & 0x3ff));
    u16* d = to + y * W * 4; u8* h = high ? high + y * W : nullptr;
    for (int x = -(px & (size - 1)); x < W; x += size) {
      const int col = ((px + x + size - 1) >> shift) & 63;
      const int c = ((px + (x < 0 ? 0 : x)) >> shift) & 63; (void)col;
      u32 i = n == 0 ? (row & 31) + (c << 5) + ((row & 32) << 6) : n == 1 ? (row & 15) + (c << 4) + ((row & 48) << 6) : (row & 7) + (c << 3) + ((row & 56) << 6);
      u32 code = v16(map + i * 2), attr = v16(map + i * 2 + 1);
      const u8* t; int stride;
      // Which of the ROMs' tiles belong to which layer is fixed by a chip on the board.
      if (n == 0) { if (code < 0x4400 || code > 0x4bff) continue; t = pens + code * 128 + (i & 32 ? 8 : 0); stride = 16; }
      else if (n == 1) { code <<= 1; if (code < 0x6000 || code > 0x7fff) continue; t = pens + code * 128; stride = 16; }
      else { code = (code & 0x3fff) << 3; if (code < 0x4c00 || code > 0x5fff) continue; t = pens + code * 128; stride = 32; }
      t += (attr & 0x40 ? size - 1 - iy : iy) * stride;
      const u16 colour = (0x200 * (n + 1)) | (attr & 31) << 4, up = front[attr >> 7 & 3];
      for (int k = 0; k < size; ++k) {
        const int at = x + k; if (at < 0 || at >= W) continue;
        const int pen = t[attr & 0x20 ? size - 1 - k : k];
        if (pen != 15) { d[at * 4] = colour | pen; if (h && up >> pen & 1) h[at] = 1; }
      }
    }
  }
}
static void sprites(u16* to, const u8* high) {
  static u8 done[W * H]; memcpy(done, high, sizeof done);
  for (int i = 0; i < 0x400; i += 4) {
    const u16* o = now_ + i; const int a = o[3];
    if ((a & 0xff00) == 0xff00) break;
    const int nx = (a >> 8 & 15) + 1, ny = (a >> 12) + 1;
    if (o[2] * 2 > 0x43ff) continue;
    for (int j = 0; j < ny; ++j) {
      const int sy = ((o[1] + j * 16) & 0x1ff) - 16; if (sy <= -16 || sy >= H) { if (sy < 480) continue; }
      for (int k = 0; k < nx; ++k) {
        const int sx = ((o[0] + k * 16) & 0x1ff) - 64; if (sx <= -16 || sx >= W) continue;
        const u32 code = (o[2] & ~15) + ((o[2] + (a & 0x20 ? nx - 1 - k : k)) & 15) + 16 * (a & 0x40 ? ny - 1 - j : j);
        const u8* t = pens + (code * 256 & 0x3fffff);
        for (int y = 0; y < 16; ++y) {
          const int py = sy >= 480 ? sy - 512 + y : sy + y; if (py < 0 || py >= H) continue;
          const u8* r = t + (a & 0x40 ? 15 - y : y) * 16;
          for (int x = 0; x < 16; ++x) {
            const int px = sx + x; if (px < 0 || px >= W) continue;
            const int pen = r[a & 0x20 ? 15 - x : x]; if (pen == 15) continue;
            u8& f = done[py * W + px]; if (!f) to[(py * W + px) * 4] = (a & 31) << 4 | pen; f = 1;
          }
        }
      }
    }
  }
}
// part: 1 draws the picture the board shows. Less draws one between the last and this, for screens faster than the
// board: what was there before with the same drawing is placed part of the way, and so is the scenery.
static void between(double part) {
  memcpy(now_, s.objects, sizeof now_); memcpy(nowA, s.a, sizeof nowA);
  if (part >= 1) return;
  for (int r = 6; r < 12; ++r) { const short d = s.a[r] - wasA[r]; if (d && d >= -16 && d <= 16) nowA[r] = s.a[r] - (int)lround(d * (1 - part)); }
  static bool used[0x100]; memset(used, 0, sizeof used);
  for (int i = 0; i < 0x400; i += 4) {
    u16* o = now_ + i; if ((o[3] & 0xff00) == 0xff00) break;
    int best = -1, near = 50, bx = 0, by = 0;
    for (int j = 0; j < 0x400; j += 4) {
      const u16* p = was + j; if ((p[3] & 0xff00) == 0xff00) break;
      if (p[2] != o[2] || p[3] != o[3] || used[j >> 2]) continue;
      const int dx = ((o[0] - p[0] + 256) & 511) - 256, dy = ((o[1] - p[1] + 256) & 511) - 256, d = abs(dx) + abs(dy);
      if (d < near) { near = d; best = j; bx = dx; by = dy; }
    }
    if (best < 0) continue;
    used[best >> 2] = true; o[0] -= (int)lround(bx * (1 - part)); o[1] -= (int)lround(by * (1 - part));
  }
}
API void draw(double part) {
  between(part);
  static u8 high[W * H]; memset(high, 0, sizeof high);
  for (int i = 0; i < W * H; ++i) { dots[i * 4] = 0xbff; dots[i * 4 + 1] = dots[i * 4 + 2] = NONE; dots[i * 4 + 3] = 0; }
  const u16 c = s.b[0x17]; const int order[4] = { c >> 6 & 3, c >> 8 & 3, c >> 10 & 3, c >> 12 & 3 };
  int sheet = 0;
  for (int i = 0; i < 4; ++i) {
    if (order[i] == 0) { if (!sheet) { sprites(dots + 1, high); sheet = 2; } }
    else layer(order[i] - 1, dots + sheet, !sheet && i < 3 && order[i + 1] == 0 ? high : nullptr);
  }
  for (int i = 0; i < 0xc00; ++i) {
    const int p = s.colours[i], bright = 15 + (p >> 12) * 2;
    palette[i * 4] = (p >> 8 & 15) * 17 * bright / 45; palette[i * 4 + 1] = (p >> 4 & 15) * 17 * bright / 45; palette[i * 4 + 2] = (p & 15) * 17 * bright / 45; palette[i * 4 + 3] = 255;
  }
}

// ---- running
static void power() {
  memset(&s, 0, sizeof s); s.okiCommand = -1; s.pin7 = 1;
  s.a[0] = 0x9200; s.a[1] = 0x9000; s.a[2] = 0x9040; s.a[3] = 0x9080; s.a[4] = 0x9100;
  memset(s.sound, 0, sizeof s.sound);
  z80_init(&z); hook(); chip.reset(); m68k_pulse_reset(); m68k_set_irq(0);
}
API u8* room(int which) { return which == 0 ? program : which == 1 ? tiles : which == 2 ? music : samples; }
API int boot(int r) {
  rate = r;
  for (u32 i = 0; i < 0x200000; i += 4) for (int x = 0; x < 8; ++x) {
    int b = 7 - x; pens[i * 2 + x] = (tiles[i] >> b & 1) | (tiles[i + 1] >> b & 1) << 1 | (tiles[i + 2] >> b & 1) << 2 | (tiles[i + 3] >> b & 1) << 3;
  }
  for (int st = 0; st <= 48; ++st) { int v = (int)floor(16 * pow(1.1, st)); for (int k = 0; k < 16; ++k) diff[st * 16 + k] = (k & 8 ? -1 : 1) * (v * (k >> 2 & 1) + v / 2 * (k >> 1 & 1) + v / 4 * (k & 1) + v / 8); }
  m68k_init(); m68k_set_cpu_type(M68K_CPU_TYPE_68000); power(); booted = true;
  return 1;
}
API void reset() { power(); }
// One picture's worth: the blanking's interrupt, on to the next blanking, and the sound alongside.
API void step() {
  const int LINES = 262; const double cpu = 1e7 / 59.637 * speed68 / LINES;
  outCount = 0;
  memcpy(was, s.objects, sizeof was); memcpy(wasA, s.a, sizeof wasA);
  m68k_set_irq(2);                                                            // the blanking has just begun
  for (int i = 0; i < LINES; ++i) {
    s.owed68 += cpu;
    if (s.owed68 >= 1) { int n = (int)s.owed68; s.owed68 -= m68k_execute(n); }
    soundRun(ZCLOCK / 60 / LINES);
  }
  u32 o = base(0, 0x800); for (int i = 0; i < 0x400; ++i) s.objects[i] = v16(o + i);
  ++s.frame;
}
API void input(int player, int bits) { keys[player] = bits; }
API void panel(int bits) { system_ = ~bits; }
API void dip(int n, int v) { dips[n] = v; }
API void speed(double k) { speed68 = k; }
// 0: the game waits for a player. 1: player one is out, and asked whether to go on. 2: the choice of fighter. 3: playing.
API int phase() {
  const u8* r = s.ram; if (!r[0x8001] || !r[0x807f]) return 0;
  if (r[0x8001] < 4) return 2;
  return !r[0x8568] && (r[0x856a] == 6 || (r[0x8628] && r[0x856a] != 8)) ? 1 : 3;
}
API int ticks() { return s.frame; }
API int credits() { return s.ram[0x804d]; }
API u16* dots_() { return dots; }
API u8* palette_() { return palette; }
API short* sound_() { return out; }
API int sound_count() { return outCount; }
API u8* ram() { return s.ram; }
API u16* objects() { return s.objects; }
// Who stands where, from the game's own list: how far across, where the ground is under them and how high they are, in dots.
API short* people() {
  static short list[16 * 4]; int n = 0;
  for (int i = 0; i < 15; ++i) {
    const u8* p = s.ram + 0x8568 + i * 0xc0; auto w = [&](int k) { return (short)(p[k] << 8 | p[k + 1]); };
    if (p[0] != 1) continue;
    const int x = (short)(w(6) - s.a[8]) - 64, y = 240 - w(14), up = w(10) - w(14);
    if (x < -60 || x > W + 60 || y < 60 || y > H + 20) continue;
    short* o = list + n++ * 4; o[0] = x; o[1] = y; o[2] = up < 0 || up > 200 ? 0 : up; o[3] = 1;
  }
  for (; n < 16; ++n) list[n * 4 + 3] = 0;
  return list;
}
API u16* regs(int b) { return b ? s.b : s.a; }

// ---- saving
static std::vector<uint8_t> blob;
API int save() {
  blob.clear(); auto put = [](const void* p, size_t n) { const u8* q = (const u8*)p; blob.insert(blob.end(), q, q + n); };
  u32 head[4] = { 0x32464646, sizeof s, sizeof z, 0 }; put(head, 16); put(&s, sizeof s); put(&z, sizeof z);
  u32 r[21]; for (int i = 0; i < 16; ++i) r[i] = m68k_get_reg(nullptr, (m68k_register_t)(M68K_REG_D0 + i));
  r[16] = m68k_get_reg(nullptr, M68K_REG_PC); r[17] = m68k_get_reg(nullptr, M68K_REG_SR); r[18] = m68k_get_reg(nullptr, M68K_REG_USP); r[19] = CPU_STOPPED | CPU_INT_LEVEL << 8; r[20] = m68k_get_reg(nullptr, M68K_REG_ISP); put(r, sizeof r);
  std::vector<uint8_t> y; ymfm::ymfm_saved_state st(y, true); chip.save_restore(st); u32 n = y.size(); put(&n, 4); put(y.data(), n);
  return blob.size();
}
API u8* blob_(int n) { if (n) blob.resize(n); return blob.data(); }
API int load() {
  const u8* p = blob.data(); u32 head[4]; if (blob.size() < 16) return 0; memcpy(head, p, 16);
  if (head[0] != 0x32464646 || head[1] != sizeof s || head[2] != sizeof z) return 0;
  p += 16; memcpy(&s, p, sizeof s); p += sizeof s; memcpy(&z, p, sizeof z); p += sizeof z; hook();
  u32 r[21]; memcpy(r, p, sizeof r); p += sizeof r;
  CPU_INT_LEVEL = 0; m68k_set_reg(M68K_REG_SR, r[17]); for (int i = 0; i < 16; ++i) m68k_set_reg((m68k_register_t)(M68K_REG_D0 + i), r[i]);
  m68k_set_reg(M68K_REG_USP, r[18]); m68k_set_reg(M68K_REG_ISP, r[20]);      // the game's tasks run as user, each on its own stack
  m68k_set_reg(M68K_REG_PC, r[16]); CPU_STOPPED = r[19] & 255; CPU_INT_LEVEL = r[19] >> 8;
  u32 n; memcpy(&n, p, 4); p += 4; std::vector<uint8_t> y(p, p + n); ymfm::ymfm_saved_state st(y, false); chip.save_restore(st); chip.invalidate_caches();
  return 1;
}
