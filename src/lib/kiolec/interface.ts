export const KIOLEC_FACES = [
  'auto',
  'neutral',
  'happy',
  'angry',
  'curious',
  'sleepy',
  'confused',
  'affectionate',
  'focused',
] as const

export type KiolecFacePreset = (typeof KIOLEC_FACES)[number]

export interface TTSAffectScalars {
  /** [-1..1] emotional valence */
  valence?: number
  /** [0..1] physiological arousal */
  arousal?: number
  /** [0..1] interpersonal warmth */
  socialWarmth?: number
  /** [0..1] motor/attentional restlessness */
  restlessness?: number
  /** [0..1] cognitive effort / load */
  cognitiveLoad?: number
}

export interface KiolecConfig {
  /** Formant vocal-tract scale in Q6 (51..80 -> 0.80x..1.25x; default 64 = 1.00x) */
  tractScaleQ6?: number
  /** Per-request audition preset. Normal robot delivery ('auto') tracks the live display face. */
  facePreset?: KiolecFacePreset
  /** Quarter-semitones above MIDI 36 C2 (0..160; default 88 = MIDI 58.0 Bb3 = 233.08 Hz) */
  rootMidiQ2: number
  /** Tempo multiplier in Q6 (32..128 -> 0.50x..2.00x; default 64 = 1.00x) */
  tempoScaleQ6: number
  /** F2 brightness/warmth tilt in Q7 (0..128; default 64) */
  warmthTiltQ7: number
  /** Modulate root pitch, tempo, and warmth from factual HomeostaticAffectState scalars */
  affectModulation: boolean
  outputFormat?: 'wav'
}
