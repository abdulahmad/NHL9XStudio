/* shim.c: the few runtime-library calls the native port's league maker (romleague: native/rosters.c, art.c ...) makes,
 * for its WebAssembly build (tools/romleague-wasm/build.sh): mdrt_vdp_rgb, a Genesis colour word as 0x00RRGGBB (the
 * port's curves). PNGs and zips are the runtime library's own (its src/platform/png.c and zip.c, built in beside this). */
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
