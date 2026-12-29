/**
 * Kiolec v2 ("KLC2") Cell Articulation & Face-Aware Phrase Prosody Planner
 *
 * Canonical browser TypeScript mirror of `plan()`, `face_preset()`, and `phrase()` in
 * `../Ainekio/Slave/software/core/src/kiolec.c`.
 */

import {
  KIOLEC_FLAG_AFFECT_ACTIVE,
  KIOLEC_FLAG_INNER_MODE,
  KIOLEC_HEADER_BYTES,
  KIOLEC_SYL_BREAK,
  KIOLEC_SYL_CODA,
  KIOLEC_SYL_CONSONANT,
  KIOLEC_SYL_END,
  KIOLEC_SYL_PAYLOAD,
  KIOLEC_SYL_SIGN,
  KIOLEC_SYL_STRESS,
  KIOLEC_SYL_VOWEL,
  type KiolecHeader,
  type KiolecSyllable,
  unpackKiolecCell,
  validateKiolec,
} from './kiolec-codec.js'

const f32 = Math.fround

export const KIOLEC_PRESET_AUTO = 0
export const KIOLEC_PRESET_NEUTRAL = 1
export const KIOLEC_PRESET_HAPPY = 2
export const KIOLEC_PRESET_ANGRY = 3
export const KIOLEC_PRESET_CURIOUS = 4
export const KIOLEC_PRESET_SLEEPY = 5
export const KIOLEC_PRESET_CONFUSED = 6
export const KIOLEC_PRESET_AFFECTIONATE = 7
export const KIOLEC_PRESET_FOCUSED = 8

export const MANNER_STOP = 0
export const MANNER_BUZZ = 1
export const MANNER_NASAL = 2
export const MANNER_LIQUID = 3
export const MANNER_HISS = 4
export const MANNER_BREATH = 5
export const MANNER_DENTAL = 6
export const MANNER_PALATAL = 7

export interface TractLocus {
  readonly f1: number
  readonly f2: number
  readonly ms: number
  readonly manner: number
}

export const KIOLEC_LOCI: Readonly<Record<number, TractLocus>> = {
  6: { f1: 255, f2: 930, ms: 26, manner: MANNER_NASAL },
  7: { f1: 310, f2: 1750, ms: 24, manner: MANNER_NASAL },
  13: { f1: 435, f2: 1540, ms: 24, manner: MANNER_DENTAL },
  14: { f1: 405, f2: 1210, ms: 26, manner: MANNER_LIQUID },
  15: { f1: 465, f2: 1430, ms: 28, manner: MANNER_LIQUID },
  16: { f1: 310, f2: 760, ms: 22, manner: MANNER_BUZZ },
  22: { f1: 325, f2: 690, ms: 24, manner: MANNER_LIQUID },
  23: { f1: 290, f2: 2410, ms: 24, manner: MANNER_PALATAL },
  24: { f1: 420, f2: 2150, ms: 22, manner: MANNER_STOP },
  26: { f1: 330, f2: 1830, ms: 18, manner: MANNER_BUZZ },
  27: { f1: 460, f2: 1130, ms: 24, manner: MANNER_DENTAL },
  28: { f1: 360, f2: 2040, ms: 26, manner: MANNER_BUZZ },
  30: { f1: 660, f2: 1350, ms: 28, manner: MANNER_BREATH },
  31: { f1: 365, f2: 2290, ms: 26, manner: MANNER_PALATAL },
  255: { f1: 0, f2: 0, ms: 0, manner: 0 },
  32: { f1: 380, f2: 1960, ms: 26, manner: MANNER_STOP },
  33: { f1: 285, f2: 690, ms: 20, manner: MANNER_STOP },
  34: { f1: 450, f2: 1580, ms: 28, manner: MANNER_STOP },
  35: { f1: 355, f2: 2600, ms: 26, manner: MANNER_HISS },
  36: { f1: 350, f2: 1800, ms: 16, manner: MANNER_STOP },
  37: { f1: 330, f2: 2350, ms: 28, manner: MANNER_HISS },
  38: { f1: 385, f2: 1050, ms: 22, manner: MANNER_DENTAL },
  39: { f1: 290, f2: 1650, ms: 28, manner: MANNER_NASAL },
  40: { f1: 430, f2: 2230, ms: 24, manner: MANNER_HISS },
  41: { f1: 350, f2: 2450, ms: 22, manner: MANNER_HISS },
}

const NUCLEUS_TABLE: Readonly<Record<number, readonly [number, number]>> = {
  0: [0, 4], // "a"
  1: [1, 4], // "e"
  2: [2, 4], // "i"
  3: [3, 4], // "o"
  4: [4, 4], // "u"
  5: [5, 3], // "the"
  8: [0, 5], // "an"
  9: [1, 5], // "er"
  10: [2, 5], // "in"
  11: [3, 5], // "on"
  12: [4, 5], // "ou"
  17: [1, 5], // "ea"
  18: [2, 5], // "ing"
  19: [3, 5], // "or"
  20: [4, 3], // "to"
  21: [5, 4], // "he"
  23: [2, 4], // "y"
  25: [1, 5], // "en"
  29: [5, 4], // "re"
}

export function embeddedKiolecConsonant(c: number, end: boolean): number {
  if (end) {
    switch (c) {
      case 8:
      case 10:
      case 11:
      case 25:
        return 7
      case 18:
        return 39
      case 9:
      case 19:
        return 15
      default:
        return -1
    }
  }
  switch (c) {
    case 5:
      return 13
    case 20:
      return 36
    case 21:
      return 30
    case 29:
      return 15
    default:
      return -1
  }
}

export function resolveKiolecFacePreset(expression?: string): number {
  if (!expression) return KIOLEC_PRESET_NEUTRAL
  const name = expression.startsWith('talk_') ? expression.slice(5) : expression
  switch (name) {
    case 'happy':
    case 'excited':
    case 'celebrate':
      return KIOLEC_PRESET_HAPPY
    case 'angry':
      return KIOLEC_PRESET_ANGRY
    case 'curious':
    case 'surprised':
    case 'surprised_motion':
      return KIOLEC_PRESET_CURIOUS
    case 'sad':
    case 'sad_motion':
    case 'sleepy':
    case 'bored':
      return KIOLEC_PRESET_SLEEPY
    case 'confused':
      return KIOLEC_PRESET_CONFUSED
    case 'love':
    case 'cute':
    case 'affectionate':
      return KIOLEC_PRESET_AFFECTIONATE
    case 'thinking':
    case 'listening':
    case 'focused':
      return KIOLEC_PRESET_FOCUSED
    default:
      return KIOLEC_PRESET_NEUTRAL
  }
}

export interface KiolecPhraseVoiceParams {
  livePreset: number
  tract: number
  edge: number
  attack: number
  pitchAlpha: number
  warmthScale: number
}

const PRESET_COLOR: readonly {
  readonly valence: number
  readonly energy: number
  readonly warmth: number
  readonly restless: number
  readonly load: number
}[] = [
  /* 0: AUTO (unused; falls back to NEUTRAL) */
  {
    valence: f32(0),
    energy: f32(0),
    warmth: f32(0),
    restless: f32(0),
    load: f32(0),
  },
  /* 1: NEUTRAL */
  {
    valence: f32(0),
    energy: f32(0),
    warmth: f32(0),
    restless: f32(0),
    load: f32(0),
  },
  /* 2: HAPPY */
  {
    valence: f32(0.93),
    energy: f32(0.61),
    warmth: f32(0.08),
    restless: f32(0.34),
    load: f32(-0.11),
  },
  /* 3: ANGRY */
  {
    valence: f32(-0.95),
    energy: f32(0.35),
    warmth: f32(-0.23),
    restless: f32(0.1),
    load: f32(0.02),
  },
  /* 4: CURIOUS */
  {
    valence: f32(0.23),
    energy: f32(0.16),
    warmth: f32(0.05),
    restless: f32(0.71),
    load: f32(0.03),
  },
  /* 5: SLEEPY */
  {
    valence: f32(-0.22),
    energy: f32(-0.34),
    warmth: f32(0.09),
    restless: f32(-0.13),
    load: f32(0),
  },
  /* 6: CONFUSED */
  {
    valence: f32(-0.28),
    energy: f32(0.09),
    warmth: f32(-0.07),
    restless: f32(0.21),
    load: f32(0.77),
  },
  /* 7: AFFECTIONATE */
  {
    valence: f32(0.62),
    energy: f32(-0.07),
    warmth: f32(0.45),
    restless: f32(-0.1),
    load: f32(-0.08),
  },
  /* 8: FOCUSED */
  {
    valence: f32(0),
    energy: f32(-0.05),
    warmth: f32(-0.05),
    restless: f32(-0.13),
    load: f32(0.37),
  },
]

export function planKiolecCells(
  packedBuf: Uint8Array,
  packedOffset: number,
  h: KiolecHeader,
): KiolecSyllable[] {
  const out: KiolecSyllable[] = new Array(h.cellCount)
  let hash = 5381
  let beat = 0
  let raw = 0
  let vowel = -1
  let word = 0
  let caps = false
  let stress = false

  for (let i = 0; i < h.cellCount; i += 1) {
    const c = unpackKiolecCell(packedBuf, packedOffset, i)
    let f = 5
    let b = 0
    const x: KiolecSyllable = {
      pitchDegree: 1,
      formant: 5,
      cell: c,
      flags: 0,
      ms: 0,
      bend: 0,
      pause: 0,
    }
    out[i] = x

    let ms = 0
    if (raw > 0) {
      raw -= 1
      x.flags = KIOLEC_SYL_PAYLOAD
      ms = 8 + (c % 5)
    } else if (c >= 60) {
      x.flags = KIOLEC_SYL_SIGN
      ms = c === 61 ? 18 : 12
      if (c === 60) stress = true
      if (c === 61) caps = !caps
      if (c === 62) raw = 1
      if (c === 63) {
        const lead = unpackKiolecCell(packedBuf, packedOffset, i + 1)
        raw = lead < 48 ? 2 : lead < 56 ? 3 : lead < 60 ? 4 : 6
      }
    } else if (c >= 52) {
      caps = false
      stress = false
      const pause = (c >= 53 && c <= 56) || c === 59
      x.flags = pause ? KIOLEC_SYL_BREAK : KIOLEC_SYL_SIGN
      ms = pause
        ? c === 54
          ? 92
          : c === 59
            ? 212
            : c === 56
              ? 146
              : 170
        : c === 52
          ? 14
          : c === 57
            ? 9
            : 20
      for (
        let j = i - 1;
        j >= word && (out[j]!.flags & KIOLEC_SYL_VOWEL) === 0;
        j -= 1
      ) {
        if ((out[j]!.flags & KIOLEC_SYL_CONSONANT) !== 0) {
          out[j]!.flags |= KIOLEC_SYL_CODA
        }
      }
      if (pause) {
        if (vowel >= 0) {
          out[vowel]!.pitchDegree =
            c === 55 ? 5 : c === 56 ? 4 : c === 54 ? 2 : 0
          out[vowel]!.ms += c === 54 ? 12 : 32
        }
        vowel = -1
        beat = 0
      }
      word = i + 1
      hash = 5381
    } else {
      hash = (hash * 33 + c) & 65535
      const digit = c >= 42
      if (digit) {
        caps = false
        f = (c - 42) % 6
        b = 4
      }
      const yConsonant =
        c === 23 &&
        i + 1 < h.cellCount &&
        unpackKiolecCell(packedBuf, packedOffset, i + 1) < 5
      const nuc = !digit && !yConsonant ? NUCLEUS_TABLE[c] : undefined
      if (digit || nuc !== undefined) {
        if (nuc !== undefined) {
          f = nuc[0]
          b = nuc[1]
        }
        const accent = stress || caps || digit ? 1 : 0
        x.flags = KIOLEC_SYL_VOWEL | (accent ? KIOLEC_SYL_STRESS : 0)
        x.formant = f
        x.pitchDegree =
          (beat ? (beat < 4 ? 2 : 1) + (hash % 3) : 1 + (hash & 1)) + accent
        ms = 16 * b + 4 + ((c * 7) % 9) + 16 * accent
        vowel = i
        beat += 1
        hash = 5381
        stress = false
      } else {
        x.flags = KIOLEC_SYL_CONSONANT
        ms = (KIOLEC_LOCI[c]?.ms ?? 0) + (c === 37 || c === 39 ? 10 : 0)
      }
    }
    x.ms = Math.floor(
      (ms * 64 + Math.floor(h.tempoScaleQ6 / 2)) / h.tempoScaleQ6,
    )
  }

  for (
    let j = h.cellCount - 1;
    j >= word && (out[j]!.flags & KIOLEC_SYL_VOWEL) === 0;
    j -= 1
  ) {
    if ((out[j]!.flags & KIOLEC_SYL_CONSONANT) !== 0) {
      out[j]!.flags |= KIOLEC_SYL_CODA
    }
  }

  let next = -1
  let prev = -1
  for (let i = h.cellCount - 1; i >= 0; i -= 1) {
    if ((out[i]!.flags & KIOLEC_SYL_BREAK) !== 0) next = -1
    if ((out[i]!.flags & KIOLEC_SYL_VOWEL) !== 0) {
      if (next < 0) out[i]!.flags |= KIOLEC_SYL_END
      next = i
    } else if (next >= 0) {
      out[i]!.pitchDegree = out[next]!.pitchDegree
    }
  }

  for (let i = 0; i < h.cellCount; i += 1) {
    if ((out[i]!.flags & KIOLEC_SYL_VOWEL) !== 0) prev = i
    if (prev >= 0 && (out[i]!.flags & KIOLEC_SYL_CODA) !== 0) {
      out[i]!.pitchDegree = out[prev]!.pitchDegree
    }
    if ((out[i]!.flags & KIOLEC_SYL_BREAK) !== 0) prev = -1
    if (i === h.cellCount - 1 && (out[i]!.flags & KIOLEC_SYL_BREAK) !== 0) {
      out[i]!.ms = 40
    }
  }

  return out
}

export function applyKiolecPhraseProsody(
  h: KiolecHeader,
  rawPreset: number,
  frames: KiolecSyllable[],
  cursor?: {
    totalSamplesRendered: number
    syllableSamplePos: number
    currentSyllable: number
  },
): { durationMs: number; voice: KiolecPhraseVoiceParams } {
  const preset =
    rawPreset >= 1 && rawPreset <= 8 ? rawPreset : KIOLEC_PRESET_NEUTRAL
  const col = PRESET_COLOR[preset]!
  let v = col.valence
  let energy = col.energy
  const aff = col.warmth
  const r = col.restless
  const load = col.load

  if ((h.flags & KIOLEC_FLAG_AFFECT_ACTIVE) !== 0) {
    const depth = preset === KIOLEC_PRESET_NEUTRAL ? f32(0.6) : f32(0.12)
    const valQ = ((h.expressiveState >>> 2) & 3) - 2
    const aroQ = (h.expressiveState & 3) - 1
    v = f32(v + f32(f32(depth * f32(valQ)) * f32(0.5)))
    energy = f32(energy + f32(f32(depth * f32(aroQ)) * f32(0.3)))
  }

  const inner = (h.flags & KIOLEC_FLAG_INNER_MODE) !== 0 ? f32(1) : f32(0)
  const negE3 = f32(-energy * f32(3))
  const sleep = negE3 > f32(0) ? negE3 : f32(0)
  const rMinus = f32(r - f32(f32(0.55) * energy))
  const ask = rMinus > f32(0) ? rMinus : f32(0)

  const posAff = aff > f32(0) ? aff : f32(0)
  const voice: KiolecPhraseVoiceParams = {
    livePreset: preset,
    tract: f32(f32(h.tractScaleQ6) / f32(64)),
    edge: f32(f32(0.38) * f32(f32(1) - f32(f32(0.34) * inner))),
    attack: preset === KIOLEC_PRESET_ANGRY ? f32(0.023) : f32(0.014),
    pitchAlpha: f32(
      f32(0.0048) /
        f32(
          f32(f32(f32(1) + f32(f32(2.5) * posAff)) + sleep) +
            f32(f32(0.6) * inner),
        ),
    ),
    warmthScale: f32(
      f32(
        f32(f32(0.65) + f32(f32(f32(0.7) * f32(h.warmthTiltQ7)) / f32(128))) *
          f32(f32(1) - f32(f32(0.2) * inner)),
      ) * f32(f32(f32(1) - f32(f32(0.58) * aff)) + f32(f32(0.32) * energy)),
    ),
  }

  let start = 0
  for (let end = 0; end <= h.cellCount; end += 1) {
    if (end < h.cellCount && (frames[end]!.flags & KIOLEC_SYL_BREAK) === 0)
      continue

    let last = -1
    let prefinal = -1
    let middle = -1
    const half = Math.trunc((start + end) / 2)
    for (let i = start; i < end; i += 1) {
      if ((frames[i]!.flags & KIOLEC_SYL_VOWEL) !== 0) {
        prefinal = last
        last = i
      }
      if (
        i >= half &&
        middle < 0 &&
        frames[i]!.cell === 52 &&
        frames[i]!.flags === KIOLEC_SYL_SIGN
      ) {
        middle = i
      }
    }

    for (let i = start; i < end; i += 1) {
      const x = frames[i]!
      const u = f32(f32(i - start + 1) / f32(end - start))
      let ratio = f32(f32(1) + f32(f32(0.055) * v))
      ratio = f32(ratio + f32(f32(0.09) * energy))
      ratio = f32(ratio - f32(f32(f32(0.19) * sleep) * u))
      ratio = f32(ratio - f32(f32(f32(0.1) * inner) * u))

      if (preset === KIOLEC_PRESET_ANGRY) {
        ratio = f32(ratio - f32(f32(0.1) + f32(f32(0.13) * u)))
      }
      if (preset === KIOLEC_PRESET_HAPPY) {
        ratio = f32(ratio + ((i & 1) !== 0 ? f32(0.065) : f32(0)))
      }
      if (i === last) {
        ratio = f32(ratio + f32(f32(f32(0.35) * ask) + f32(f32(0.17) * load)))
        if (ask > f32(0.28)) x.pitchDegree = 3
      }
      if (i === prefinal) {
        ratio = f32(ratio - f32(f32(0.12) * load))
      }
      if ((x.flags & KIOLEC_SYL_VOWEL) !== 0) {
        let rate = f32(f32(1) - f32(f32(f32(0.52) * energy) * u))
        rate = f32(rate + f32(f32(0.25) * sleep))
        rate = f32(rate + f32(f32(0.38) * aff))
        rate = f32(rate + f32(f32(0.14) * inner))
        rate = f32(rate + f32(load * ((i & 1) !== 0 ? f32(0.31) : f32(-0.13))))
        x.ms = Math.trunc(f32(f32(f32(x.ms) * rate) + f32(0.5))) & 0xffff
        if (i === prefinal && energy > f32(0.3)) x.pitchDegree = 5
      }
      if ((i === middle || (middle < 0 && i === prefinal)) && load > f32(0)) {
        x.pause = (x.pause + (Math.trunc(f32(f32(210) * load)) & 0xff)) & 0xff
      }
      if (i === prefinal) {
        x.pause = (x.pause + (Math.trunc(f32(f32(152) * ask)) & 0xff)) & 0xff
      }
      x.bend = (Math.trunc(f32(f32(ratio - f32(1)) * f32(200))) << 24) >> 24
    }

    start = end + 1
  }

  let total = cursor
    ? Math.floor((cursor.totalSamplesRendered - cursor.syllableSamplePos) / 16)
    : 0
  for (let i = cursor ? cursor.currentSyllable : 0; i < h.cellCount; i += 1) {
    total += frames[i]!.ms + frames[i]!.pause
  }
  const pad = (20 - (total % 20)) % 20
  if (h.cellCount > 0) {
    frames[h.cellCount - 1]!.pause =
      (frames[h.cellCount - 1]!.pause + pad) & 0xff
  }
  return { durationMs: total + pad, voice }
}

export function coalesceKiolec(packet: Uint8Array): {
  header: KiolecHeader
  syllables: KiolecSyllable[]
  durationMs: number
} {
  const header = validateKiolec(packet)
  const syllables = planKiolecCells(packet, KIOLEC_HEADER_BYTES, header)
  const { durationMs } = applyKiolecPhraseProsody(
    header,
    header.expressiveState >>> 4,
    syllables,
  )
  return { header, syllables, durationMs }
}

export function kiolecDurationMs(packet: Uint8Array): number {
  return coalesceKiolec(packet).durationMs
}
