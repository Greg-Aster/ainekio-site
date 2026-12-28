Browser subset of MetaHuman packages/core/src/tts at 750b203e (see LICENSE).
The codec uses TextEncoder, TextDecoder and Uint8Array in place of Node Buffer.
The browser uses signed samples directly, so Base64 and WAV helpers are omitted.
The coalescer and synthesis math are unchanged.
