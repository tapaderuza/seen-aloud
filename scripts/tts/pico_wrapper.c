/*
 * Minimal WebAssembly wrapper over SVOX Pico (Apache-2.0, SVOX AG).
 * One call turns UTF-8 text into 16 kHz mono 16-bit PCM. No file or network access
 * beyond the two voice files the page puts in the in-memory file system.
 */
#include <stdlib.h>
#include <string.h>
#include <emscripten.h>
#include "picoapi.h"
#include "picodefs.h"

#define MEM_SIZE 2500000

static pico_System sys = NULL;
static pico_Resource ta = NULL, sg = NULL;
static pico_Engine engine = NULL;
static void *mem = NULL;
static short *pcm = NULL;
static int samples = 0, capacity = 0;

static void close_all(void) {
  if (engine) pico_disposeEngine(sys, &engine);
  if (sys) pico_releaseVoiceDefinition(sys, (const pico_Char *)"voice");
  if (sg) pico_unloadResource(sys, &sg);
  if (ta) pico_unloadResource(sys, &ta);
  if (sys) pico_terminate(&sys);
  sys = NULL; ta = sg = NULL; engine = NULL;
  free(mem); mem = NULL;
}

/* Returns 0 when the voice is ready, or the failing step. */
EMSCRIPTEN_KEEPALIVE int voice_open(const char *ta_path, const char *sg_path) {
  pico_Char ta_name[PICO_MAX_RESOURCE_NAME_SIZE], sg_name[PICO_MAX_RESOURCE_NAME_SIZE];
  close_all();
  mem = malloc(MEM_SIZE);
  if (!mem || pico_initialize(mem, MEM_SIZE, &sys)) return 1;
  if (pico_loadResource(sys, (const pico_Char *)ta_path, &ta)) return 2;
  if (pico_loadResource(sys, (const pico_Char *)sg_path, &sg)) return 3;
  if (pico_getResourceName(sys, ta, (char *)ta_name) || pico_getResourceName(sys, sg, (char *)sg_name)) return 4;
  if (pico_createVoiceDefinition(sys, (const pico_Char *)"voice")) return 5;
  if (pico_addResourceToVoiceDefinition(sys, (const pico_Char *)"voice", ta_name)) return 6;
  if (pico_addResourceToVoiceDefinition(sys, (const pico_Char *)"voice", sg_name)) return 7;
  if (pico_newEngine(sys, (const pico_Char *)"voice", &engine)) return 8;
  return 0;
}

static int append(const short *data, int count) {
  if (samples + count > capacity) {
    int next = capacity ? capacity * 2 : 160000;
    while (next < samples + count) next *= 2;
    short *grown = realloc(pcm, next * sizeof(short));
    if (!grown) return 0;
    pcm = grown; capacity = next;
  }
  memcpy(pcm + samples, data, count * sizeof(short));
  samples += count;
  return 1;
}

/* Returns the number of samples, or a negative number on error. */
EMSCRIPTEN_KEEPALIVE int voice_say(const char *text) {
  int left = (int)strlen(text) + 1; /* the final zero flushes the engine */
  const pico_Char *cursor = (const pico_Char *)text;
  short buffer[64];
  samples = 0;
  if (!engine) return -1;
  while (left > 0) {
    pico_Int16 sent = 0;
    if (pico_putTextUtf8(engine, cursor, left > 32000 ? 32000 : left, &sent)) return -2;
    left -= sent; cursor += sent;
    for (;;) {
      pico_Int16 bytes = 0, type = 0;
      pico_Status status = pico_getData(engine, buffer, sizeof(buffer), &bytes, &type);
      if (bytes > 0 && !append(buffer, bytes / 2)) return -4;
      if (status == PICO_STEP_IDLE) break;
      if (status != PICO_STEP_BUSY) return -3;
    }
  }
  return samples;
}

EMSCRIPTEN_KEEPALIVE short *voice_pcm(void) { return pcm; }
