/* shim.c: the few runtime-library calls the native port's league maker (romleague: native/rosters.c, art.c ...) makes,
 * for its WebAssembly build (tools/romleague-wasm/build.sh). Making a league folder needs only these two:
 *   mdrt_vdp_rgb            a Genesis colour word as 0x00RRGGBB (the port's curves)
 *   mdrt_png_write_indexed  an indexed PNG (stored deflate blocks: the same pixels as the port's, its own bytes)
 * Reading PNGs or zipped leagues is not needed to make one, so those answer -1. */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

uint32_t mdrt_vdp_rgb(uint16_t colour, int curve)
{
    static const uint8_t linear[8] = { 0, 36, 73, 109, 146, 182, 219, 255 };
    static const uint8_t gpgx[8] = { 0, 34, 68, 102, 136, 170, 204, 238 };
    static const uint8_t console[8] = { 0, 52, 87, 116, 144, 172, 206, 255 };
    const uint8_t *t = curve == 2 ? console : curve == 1 ? gpgx : linear;   /* (MDRT_RGB_LINEAR 0, MDRT_RGB_GPGX 1, MDRT_RGB_CONSOLE 2) */
    return (uint32_t)t[(colour >> 1) & 7] << 16 | (uint32_t)t[(colour >> 5) & 7] << 8 | t[(colour >> 9) & 7];
}

static uint32_t crc_table[256];
static uint32_t crc(uint32_t c, const uint8_t *p, size_t n)
{
    if (!crc_table[1]) for (uint32_t i = 0; i < 256; i++) { uint32_t k = i; for (int j = 0; j < 8; j++) k = k & 1 ? 0xEDB88320u ^ (k >> 1) : k >> 1; crc_table[i] = k; }
    c = ~c;
    while (n--) c = crc_table[(c ^ *p++) & 255] ^ (c >> 8);
    return ~c;
}
struct out { uint8_t *b; size_t n, cap; };
static void put(struct out *o, const void *p, size_t n)
{
    if (o->n + n > o->cap) { size_t c = o->cap ? o->cap : 4096; while (o->n + n > c) c *= 2; o->b = realloc(o->b, c); o->cap = c; }
    memcpy(o->b + o->n, p, n); o->n += n;
}
static void be32(struct out *o, uint32_t v) { uint8_t b[4] = { v >> 24, v >> 16, v >> 8, v }; put(o, b, 4); }
static void chunk(struct out *o, const char *type, const uint8_t *d, size_t n)
{
    be32(o, (uint32_t)n);
    size_t at = o->n;
    put(o, type, 4);
    if (n) put(o, d, n);
    be32(o, crc(0, o->b + at, n + 4));
}

size_t mdrt_png_write_indexed(const uint8_t *index, int width, int height, int pitch, const uint32_t *palette, int colours,
                              int transparent0, uint8_t **out)
{
    struct out o = { 0 };
    static const uint8_t sig[8] = { 137, 80, 78, 71, 13, 10, 26, 10 };
    put(&o, sig, 8);
    uint8_t ih[13] = { width >> 24, width >> 16, width >> 8, width, height >> 24, height >> 16, height >> 8, height, 8, 3, 0, 0, 0 };
    chunk(&o, "IHDR", ih, 13);
    uint8_t pl[768];
    for (int i = 0; i < colours; i++) { pl[3 * i] = palette[i] >> 16; pl[3 * i + 1] = palette[i] >> 8; pl[3 * i + 2] = palette[i]; }
    chunk(&o, "PLTE", pl, (size_t)colours * 3);
    if (transparent0) { uint8_t z = 0; chunk(&o, "tRNS", &z, 1); }
    /* the rows (filter 0 each) as zlib with stored blocks */
    size_t rn = (size_t)height * ((size_t)width + 1);
    uint8_t *raw = malloc(rn ? rn : 1);
    for (int y = 0; y < height; y++) { raw[(size_t)y * (width + 1)] = 0; memcpy(raw + (size_t)y * (width + 1) + 1, index + (size_t)y * pitch, (size_t)width); }
    struct out z = { 0 };
    uint8_t hd[2] = { 0x78, 0x01 };
    put(&z, hd, 2);
    size_t at = 0;
    do {
        size_t n = rn - at > 65535 ? 65535 : rn - at;
        uint8_t bh[5] = { at + n >= rn, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255 };
        put(&z, bh, 5);
        put(&z, raw + at, n);
        at += n;
    } while (at < rn);
    uint32_t a = 1, b = 0;
    for (size_t i = 0; i < rn; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
    be32(&z, b << 16 | a);
    chunk(&o, "IDAT", z.b, z.n);
    chunk(&o, "IEND", NULL, 0);
    free(raw); free(z.b);
    *out = o.b;
    return o.n;
}

/* not used to make a league: a zipped league or a PNG to read answers that it cannot */
typedef struct { int dummy; } any;
int mdrt_png_read(const uint8_t *png, size_t size, void *out, char *why, size_t why_size) { (void)png; (void)size; (void)out; snprintf(why, why_size, "not in this build"); return -1; }
void mdrt_png_free(void *p) { (void)p; }
int mdrt_zip_open(void *z, const uint8_t *data, size_t size, char *why, size_t why_size) { (void)z; (void)data; (void)size; snprintf(why, why_size, "not in this build"); return -1; }
void mdrt_zip_close(void *z) { (void)z; }
int mdrt_zip_find(const void *z, const char *name) { (void)z; (void)name; return -1; }
long mdrt_zip_read(const void *z, int i, uint8_t **out) { (void)z; (void)i; (void)out; return -1; }
