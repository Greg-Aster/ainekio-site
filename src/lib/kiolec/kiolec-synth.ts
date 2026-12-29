/**
 * Kiolec v2 ("KLC2") 16 kHz Face-Aware Streaming Melodic-Formant Synthesizer
 *
 * Canonical browser TypeScript single-precision (`Math.fround` / IEEE-754 float32) mirror of
 * `../Ainekio/Slave/software/core/src/kiolec.c` (`rv32imafc` hardware FPU).
 *
 * Voice architecture:
 *   - Osc 1: Band-limited PolyBLEP sawtooth glottal harmonic comb
 *   - Osc 2: Fundamental chest sine + detuned (+0.35%) triangle chorus warmth
 *   - Articulation: Per-cell consonant locus transitions, embedded onset/coda coarticulation,
 *     and manner-colored burst/frication noise (stops, buzz, hiss, dental, breath, palatal)
 *   - Filter: Parallel Direct Form II Transposed resonant formant biquads (F1 + F2) scaled
 *     by vocal-tract size (`tractScaleQ6`) and live face-preset prosody (`setFace`)
 */

import {
  KIOLEC_LOCI,
  type KiolecPhraseVoiceParams,
  MANNER_BREATH,
  MANNER_BUZZ,
  MANNER_DENTAL,
  MANNER_HISS,
  MANNER_LIQUID,
  MANNER_NASAL,
  MANNER_PALATAL,
  MANNER_STOP,
  applyKiolecPhraseProsody,
  embeddedKiolecConsonant,
  planKiolecCells,
  resolveKiolecFacePreset,
} from './kiolec-coalescer.js'
import {
  KIOLEC_FLAG_INNER_MODE,
  KIOLEC_HEADER_BYTES,
  KIOLEC_SAMPLE_RATE_HZ,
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
  validateKiolec,
} from './kiolec-codec.js'

const f32 = Math.fround
const M_PI_F32 = f32(Math.PI)
const TWO_PI_F32 = f32(f32(2) * M_PI_F32)
const FS_F32 = f32(KIOLEC_SAMPLE_RATE_HZ)

interface FormantPreset {
  readonly f1Hz: number
  readonly bw1Hz: number
  readonly f2Hz: number
  readonly bw2Hz: number
  readonly g2Gain: number
}

const FORMANTS: readonly FormantPreset[] = [
  /* 0: /a/ ("ah") */ {
    f1Hz: f32(730),
    bw1Hz: f32(90),
    f2Hz: f32(1090),
    bw2Hz: f32(110),
    g2Gain: f32(0.65),
  },
  /* 1: /e/ ("eh") */ {
    f1Hz: f32(530),
    bw1Hz: f32(80),
    f2Hz: f32(1840),
    bw2Hz: f32(120),
    g2Gain: f32(0.58),
  },
  /* 2: /i/ ("ee") */ {
    f1Hz: f32(290),
    bw1Hz: f32(70),
    f2Hz: f32(2250),
    bw2Hz: f32(130),
    g2Gain: f32(0.5),
  },
  /* 3: /o/ ("oh") */ {
    f1Hz: f32(450),
    bw1Hz: f32(80),
    f2Hz: f32(850),
    bw2Hz: f32(100),
    g2Gain: f32(0.55),
  },
  /* 4: /u/ ("oo") */ {
    f1Hz: f32(320),
    bw1Hz: f32(75),
    f2Hz: f32(890),
    bw2Hz: f32(100),
    g2Gain: f32(0.42),
  },
  /* 5: /@/ ("uh") */ {
    f1Hz: f32(500),
    bw1Hz: f32(85),
    f2Hz: f32(1500),
    bw2Hz: f32(120),
    g2Gain: f32(0.52),
  },
  /* 6: /m/ (hum)  */ {
    f1Hz: f32(280),
    bw1Hz: f32(65),
    f2Hz: f32(1150),
    bw2Hz: f32(140),
    g2Gain: f32(0.22),
  },
  /* 7: /n/ (glide)*/ {
    f1Hz: f32(320),
    bw1Hz: f32(70),
    f2Hz: f32(1620),
    bw2Hz: f32(140),
    g2Gain: f32(0.28),
  },
]

const PENTATONIC_RATIOS = new Float32Array([
  f32(1.0), // +0  st
  f32(1.12246205), // +2  st
  f32(1.25992105), // +4  st
  f32(1.49830708), // +7  st
  f32(1.68179283), // +9  st
  f32(2.0), // +12 st
  f32(2.2449241), // +14 st
  f32(2.5198421), // +16 st
])

function computeBiquadCoeffs(
  fcHz: number,
  bwHz: number,
): { b0: number; a1: number; a2: number } {
  let fc = f32(fcHz)
  let bw = f32(bwHz)
  if (fc < f32(120)) fc = f32(120)
  if (fc > f32(3600)) fc = f32(3600)
  if (bw < f32(40)) bw = f32(40)
  const r = f32(Math.exp(f32(f32(-M_PI_F32 * bw) / FS_F32)))
  const r2 = f32(r * r)
  const theta = f32(f32(TWO_PI_F32 * fc) / FS_F32)
  const a1 = f32(f32(f32(-2) * r) * f32(Math.cos(theta)))
  const a2 = r2
  const b0 = f32(f32(0.5) * f32(f32(1) - r2))
  return { b0, a1, a2 }
}

function polyblep(t: number, dt: number): number {
  if (dt <= 0) return 0
  if (t < dt) {
    const x = f32(t / dt)
    return f32(f32(f32(x + x) - f32(x * x)) - f32(1))
  }
  const oneMinusDt = f32(f32(1) - dt)
  if (t > oneMinusDt) {
    const x = f32(f32(t - f32(1)) / dt)
    return f32(f32(f32(x * x) + x) + f32(x + f32(1)))
  }
  return 0
}

/** C `lroundf` semantics: round halfway cases away from zero. */
function lroundf(x: number): number {
  return x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5)
}

export class KiolecSynth {
  readonly header: KiolecHeader
  syllables: KiolecSyllable[]
  durationMs: number
  totalSamples: number

  private readonly packed: Uint8Array
  private currentSyllable = 0
  private syllableSamplePos = 0
  private totalSamplesRendered = 0
  private lfsr = 0xa1e410c1 >>> 0
  private initializedVoice = false
  private isFinished: boolean

  private voice: KiolecPhraseVoiceParams
  private readonly rootHz: number
  private readonly gainScale: number

  private low = 0
  private mid = 0
  private phase1 = 0
  private phase2 = 0
  private vibPhase = 0
  private currentF0 = 0
  private currentF1 = 0
  private currentBw1 = 0
  private currentF2 = 0
  private currentBw2 = 0
  private currentG2 = 0
  private currentEnv = 0

  private b0_1: number
  private a1_1: number
  private a2_1: number
  private z1_1 = 0
  private z2_1 = 0

  private b0_2: number
  private a1_2: number
  private a2_2: number
  private z1_2 = 0
  private z2_2 = 0

  constructor(packet: Uint8Array, face?: string) {
    this.header = validateKiolec(packet)
    this.packed = packet.slice(KIOLEC_HEADER_BYTES)
    this.syllables = planKiolecCells(this.packed, 0, this.header)
    const phrased = applyKiolecPhraseProsody(
      this.header,
      this.header.expressiveState >>> 4,
      this.syllables,
    )
    this.durationMs = phrased.durationMs
    this.totalSamples = phrased.durationMs * 16
    this.voice = phrased.voice
    this.isFinished = this.syllables.length === 0

    const expArg = f32(f32(f32(this.header.rootMidiQ2) - f32(84)) / f32(48))
    this.rootHz = f32(f32(220) * f32(Math.pow(f32(2), expArg)))
    this.gainScale =
      (this.header.flags & KIOLEC_FLAG_INNER_MODE) !== 0 ? f32(0.72) : f32(1)

    const c1 = computeBiquadCoeffs(f32(500), f32(90))
    this.b0_1 = c1.b0
    this.a1_1 = c1.a1
    this.a2_1 = c1.a2

    const c2 = computeBiquadCoeffs(f32(1500), f32(120))
    this.b0_2 = c2.b0
    this.a1_2 = c2.a1
    this.a2_2 = c2.a2

    if (face !== undefined) {
      this.setFace(face)
    }
  }

  get finished(): boolean {
    return this.isFinished
  }

  /** Mirrors `ainekio_kiolec_synth_face` for automatic (`expressiveState >> 4 === 0`) packets. */
  setFace(expression?: string): void {
    if (this.isFinished || this.header.expressiveState >>> 4 !== 0) return
    const preset = resolveKiolecFacePreset(expression)
    if (this.voice.livePreset === preset) return

    const current = { ...this.syllables[this.currentSyllable]! }
    const replanned = planKiolecCells(this.packed, 0, this.header)
    const phrased = applyKiolecPhraseProsody(this.header, preset, replanned, {
      totalSamplesRendered: this.totalSamplesRendered,
      syllableSamplePos: this.syllableSamplePos,
      currentSyllable: this.currentSyllable,
    })
    this.syllables = replanned
    this.voice = phrased.voice

    if (this.syllableSamplePos > 0) {
      const now = this.syllables[this.currentSyllable]!
      const adjustment = now.ms + now.pause - current.ms - current.pause
      now.ms = current.ms
      now.pause = current.pause
      if (this.currentSyllable + 1 < this.syllables.length) {
        const last = this.syllables[this.syllables.length - 1]!
        last.pause = (last.pause + (((adjustment % 20) + 20) % 20)) & 0xff
      }
    }

    let ms = Math.floor(
      (this.totalSamplesRendered - this.syllableSamplePos) / 16,
    )
    for (let i = this.currentSyllable; i < this.syllables.length; i += 1) {
      ms += this.syllables[i]!.ms + this.syllables[i]!.pause
    }
    this.durationMs = ms
    this.totalSamples = ms * 16
  }

  renderInto(
    outPcm: Int16Array,
    outOffset: number,
    maxSamples: number,
  ): number {
    if (maxSamples <= 0 || this.isFinished) return 0

    const vibInc = f32(f32(5.4) / FS_F32)
    let written = 0

    while (
      written < maxSamples &&
      this.currentSyllable < this.syllables.length
    ) {
      const syl = this.syllables[this.currentSyllable]!
      const active = syl.ms * 16
      const sylTotalSamples = active + syl.pause * 16
      const offset = this.syllableSamplePos
      const subOffset = offset & 15
      let chunk = 16 - subOffset
      if (chunk > sylTotalSamples - offset) chunk = sylTotalSamples - offset
      if (chunk > maxSamples - written) chunk = maxSamples - written

      const c = syl.cell
      const t = f32(f32(f32(offset - subOffset) + f32(8)) / f32(active))
      let isRest = offset >= active
      const vowel = (syl.flags & KIOLEC_SYL_VOWEL) !== 0
      const sign =
        (syl.flags &
          (KIOLEC_SYL_SIGN | KIOLEC_SYL_BREAK | KIOLEC_SYL_PAYLOAD)) !==
        0

      let id = -1
      let w = f32(0)
      if ((syl.flags & KIOLEC_SYL_CONSONANT) !== 0) {
        id = c
        w = f32(1)
      }
      if (vowel && !isRest) {
        const end = t > f32(0.5)
        id = embeddedKiolecConsonant(c, end)
        if (id >= 0) {
          const locus = KIOLEC_LOCI[id]!
          const span = end ? f32(f32(1) - t) : t
          const rawW = f32(
            f32(1) - f32(f32(span * f32(syl.ms)) / f32(locus.ms)),
          )
          w = rawW > f32(0) ? rawW : f32(0)
        }
      }

      const place = id >= 0 ? KIOLEC_LOCI[id] : undefined
      const manner = place ? place.manner : -1
      const fp = FORMANTS[syl.formant & 7]!
      let f1 = fp.f1Hz
      let f2 = fp.f2Hz
      let gain = (syl.flags & KIOLEC_SYL_STRESS) !== 0 ? f32(0.96) : f32(0.84)
      let noise = f32(0)
      let bend = f32(
        f32(f32(1) + f32(f32(0.005) * f32(syl.bend))) +
          f32(f32(0.0012) * f32(((c * 19) % 31) - 15)),
      )
      if (vowel) {
        bend = f32(bend + f32(f32(0.022) * f32(t - f32(0.5))))
        if ((syl.flags & KIOLEC_SYL_END) !== 0) {
          bend = f32(
            bend + f32(f32(f32(0.004) * f32(syl.bend)) * f32(t - f32(0.5))),
          )
        }
      }

      if (sign) {
        gain = f32(0.085)
        f1 = f32(f32(280) + f32(f32(2) * f32(c)))
        f2 = f32(f32(900) + f32(f32(18) * f32(c)))
        noise = f32(0.014)
        bend = f32(bend + f32(f32(0.001) * f32(c - 32)))
        if ((syl.flags & KIOLEC_SYL_BREAK) !== 0 && offset >= 256) {
          isRest = true
        }
      } else if (place) {
        f1 = f32(f1 + f32(w * f32(f32(place.f1) - f1)))
        f2 = f32(f2 + f32(w * f32(f32(place.f2) - f2)))
        const local =
          (syl.flags & KIOLEC_SYL_CONSONANT) !== 0 ? t : f32(f32(1) - w)
        const release =
          (syl.flags & KIOLEC_SYL_CODA) !== 0 ? f32(0.65) : f32(0.29)
        const rawBurst = f32(
          f32(1) - f32(f32(Math.abs(f32(local - release))) * f32(4.5)),
        )
        const burst = rawBurst > f32(0) ? rawBurst : f32(0)
        let voiceAmt = f32(0.45)
        switch (manner) {
          case MANNER_STOP:
            voiceAmt = f32(0.075)
            noise = f32(f32(0.15) * burst)
            break
          case MANNER_BUZZ:
            voiceAmt = f32(0.37)
            noise = f32(f32(0.07) * burst)
            break
          case MANNER_HISS:
            voiceAmt = c === 41 ? f32(0.37) : f32(0.09)
            noise =
              c === 37 ? f32(f32(0.063) + f32(f32(0.08) * burst)) : f32(0.083)
            break
          case MANNER_DENTAL:
            voiceAmt = c === 38 ? f32(0.39) : f32(0.18)
            noise = f32(0.084)
            break
          case MANNER_NASAL:
            voiceAmt = f32(0.66)
            break
          case MANNER_LIQUID:
            voiceAmt = f32(0.77)
            break
          case MANNER_PALATAL:
            voiceAmt = f32(0.68)
            noise = c === 31 ? f32(0.052) : f32(0.006)
            break
          case MANNER_BREATH:
            voiceAmt = f32(0.24)
            noise = f32(0.095)
            break
        }
        gain = f32(
          gain *
            f32(
              f32(1) -
                f32(
                  f32(w * f32(f32(1) - voiceAmt)) *
                    f32(f32(0.62) + f32(f32(0.38) * this.voice.edge)),
                ),
            ),
        )
        noise = f32(noise * w)
        bend = f32(
          bend +
            f32(
              f32(f32(0.035) * w) *
                ((syl.flags & KIOLEC_SYL_CODA) !== 0 ? f32(-1) : f32(1)),
            ),
        )
      }

      if (isRest) {
        gain = f32(0)
        noise = f32(0)
      }

      const targetF0 = f32(
        f32(this.rootHz * PENTATONIC_RATIOS[syl.pitchDegree & 7]!) * bend,
      )
      f1 = f32(f1 * this.voice.tract)
      f2 = f32(f2 * this.voice.tract)
      const targetG2 = f32(
        f32(fp.g2Gain * this.voice.warmthScale) *
          (manner === MANNER_NASAL ? f32(0.36) : f32(1)),
      )

      if (!this.initializedVoice) {
        this.currentF0 = targetF0
        this.currentF1 = f1
        this.currentF2 = f2
        this.currentBw1 = fp.bw1Hz
        this.currentBw2 = fp.bw2Hz
        this.currentG2 = targetG2
        this.initializedVoice = true
      }

      if (subOffset === 0) {
        const c1 = computeBiquadCoeffs(this.currentF1, this.currentBw1)
        this.b0_1 = c1.b0
        this.a1_1 = c1.a1
        this.a2_1 = c1.a2

        const c2 = computeBiquadCoeffs(this.currentF2, this.currentBw2)
        this.b0_2 = c2.b0
        this.a1_2 = c2.a1
        this.a2_2 = c2.a2
      }

      const alphaEnvUp = this.voice.attack
      const alphaEnvDown = f32(0.018)

      for (let n = 0; n < chunk; n += 1) {
        const pos = this.syllableSamplePos + n
        const rem = sylTotalSamples - pos

        const targetEnv = gain
        if (!isRest) {
          this.currentF0 = f32(
            this.currentF0 +
              f32(this.voice.pitchAlpha * f32(targetF0 - this.currentF0)),
          )
          this.currentF1 = f32(
            this.currentF1 + f32(f32(0.01) * f32(f1 - this.currentF1)),
          )
          this.currentF2 = f32(
            this.currentF2 + f32(f32(0.01) * f32(f2 - this.currentF2)),
          )
          this.currentBw1 = f32(
            this.currentBw1 + f32(f32(0.006) * f32(fp.bw1Hz - this.currentBw1)),
          )
          this.currentBw2 = f32(
            this.currentBw2 + f32(f32(0.006) * f32(fp.bw2Hz - this.currentBw2)),
          )
          this.currentG2 = f32(
            this.currentG2 + f32(f32(0.008) * f32(targetG2 - this.currentG2)),
          )
        }
        const envAlpha = targetEnv > this.currentEnv ? alphaEnvUp : alphaEnvDown
        this.currentEnv = f32(
          this.currentEnv + f32(envAlpha * f32(targetEnv - this.currentEnv)),
        )

        let vibDepth = f32(0)
        if (!isRest && pos > 1440) {
          const ramp = f32(f32(pos - 1440) / f32(800))
          vibDepth = f32(f32(0.007) * (ramp > f32(1) ? f32(1) : ramp))
        }
        this.vibPhase = f32(this.vibPhase + vibInc)
        if (this.vibPhase >= f32(1)) this.vibPhase = f32(this.vibPhase - f32(1))
        const vibSin = f32(Math.sin(f32(TWO_PI_F32 * this.vibPhase)))
        const baseF0 = this.currentF0 > f32(60) ? this.currentF0 : f32(220)
        const fInst = f32(baseF0 * f32(f32(1) + f32(vibDepth * vibSin)))

        const dt1 = f32(fInst / FS_F32)
        const dt2 = f32(f32(fInst * f32(1.0035)) / FS_F32)
        this.phase1 = f32(this.phase1 + dt1)
        if (this.phase1 >= f32(1)) this.phase1 = f32(this.phase1 - f32(1))
        this.phase2 = f32(this.phase2 + dt2)
        if (this.phase2 >= f32(1)) this.phase2 = f32(this.phase2 - f32(1))

        const oscSaw = f32(
          f32(f32(f32(2) * this.phase1) - f32(1)) - polyblep(this.phase1, dt1),
        )
        const fundSin = f32(Math.sin(f32(TWO_PI_F32 * this.phase1)))
        const tri2 = f32(
          f32(f32(4) * f32(Math.abs(f32(this.phase2 - f32(0.5))))) - f32(1),
        )
        const oscWarm = f32(fundSin + f32(f32(0.35) * tri2))

        let air = f32(0)
        if (noise > f32(0)) {
          let z = this.lfsr
          z = (z ^ (z << 13)) >>> 0
          z = (z ^ (z >>> 17)) >>> 0
          z = (z ^ (z << 5)) >>> 0
          this.lfsr = z
          const white = f32(f32(f32(z & 0xffff) / f32(32768)) - f32(1))
          this.low = f32(this.low + f32(f32(0.18) * f32(white - this.low)))
          this.mid = f32(this.mid + f32(f32(0.65) * f32(white - this.mid)))
          let color = f32(this.mid - this.low)
          if (manner === MANNER_HISS || id === 36) {
            color = f32(white - f32(f32(0.85) * this.mid))
          } else if (id === 33 || id === 16) {
            color = f32(f32(1.6) * this.low)
          } else if (manner === MANNER_BREATH) {
            color = this.mid
          } else if (manner === MANNER_DENTAL) {
            color = f32(white - this.mid)
          }
          let distance = pos < active - pos ? pos : active - pos
          if ((syl.flags & KIOLEC_SYL_BREAK) !== 0 && 256 - pos < distance) {
            distance = 256 - pos
          }
          const envRamp = distance < 64 ? f32(f32(distance) / f32(64)) : f32(1)
          air = f32(f32(f32(noise * color) * this.voice.edge) * envRamp)
        }

        const excitation = f32(
          f32(f32(f32(0.55) * oscSaw) + f32(f32(0.45) * oscWarm)) +
            f32(air * f32(1.6)),
        )

        const y1 = f32(f32(this.b0_1 * excitation) + this.z1_1)
        this.z1_1 = f32(f32(-this.a1_1 * y1) + this.z2_1)
        this.z2_1 = f32(f32(-this.b0_1 * excitation) - f32(this.a2_1 * y1))

        const y2 = f32(f32(this.b0_2 * excitation) + this.z1_2)
        this.z1_2 = f32(f32(-this.a1_2 * y2) + this.z2_2)
        this.z2_2 = f32(f32(-this.b0_2 * excitation) - f32(this.a2_2 * y2))

        const formantsSum = f32(
          f32(f32(f32(1.15) * y1) + f32(this.currentG2 * y2)) +
            f32(f32(0.2) * fundSin),
        )
        const voicedMix = f32(
          f32(f32(this.currentEnv * this.gainScale) * formantsSum) +
            f32(this.gainScale * air),
        )
        const preClip = f32(voicedMix * f32(1.45))
        const clipped = f32(
          preClip / f32(f32(1) + f32(f32(0.45) * f32(Math.abs(preClip)))),
        )
        let pcm = lroundf(f32(clipped * f32(28000)))
        if (pcm > 32767) pcm = 32767
        if (pcm < -32768) pcm = -32768
        if (this.currentSyllable + 1 === this.syllables.length && rem < 112) {
          pcm = Math.trunc((pcm * rem) / 112)
        }
        outPcm[outOffset + written + n] = pcm
      }

      written += chunk
      this.syllableSamplePos += chunk
      this.totalSamplesRendered += chunk
      if (this.syllableSamplePos >= sylTotalSamples) {
        this.syllableSamplePos = 0
        this.currentSyllable += 1
      }
    }

    if (this.currentSyllable >= this.syllables.length) {
      this.isFinished = true
    }
    return written
  }
}

export function synthesizeKiolecSamples(
  packet: Uint8Array,
  face?: string,
): Int16Array {
  const synth = new KiolecSynth(packet, face)
  if (synth.totalSamples === 0) return new Int16Array(0)
  const samples = new Int16Array(synth.totalSamples)
  const written = synth.renderInto(samples, 0, synth.totalSamples)
  return written === samples.length ? samples : samples.subarray(0, written)
}
