import type * as THREEType from 'three'
import facePreviewWasmUrl from '../assets/face-preview.wasm?url'
import { url } from '../utils/url-utils'

export type RobotDisplayModelId = 'v1' | 'v2' | 'v3'
export type RobotFaceStyleId =
  | 'visor'
  | 'cyclops'
  | 'retro_oled'
  | 'mecha_slit'
  | 'aperture'

export interface RobotFaceStyleMeta {
  readonly id: RobotFaceStyleId
  readonly index: number
  readonly label: string
  readonly shortLabel: string
  readonly spec: string
  readonly lineage?: RobotDisplayModelId
  readonly defaultMonoHue: number
}

export const ROBOT_FACE_STYLES: readonly RobotFaceStyleMeta[] = [
  {
    id: 'visor',
    index: 0,
    label: 'Visor (V2)',
    shortLabel: 'Visor',
    spec: '1.9" · 320×170 · V2',
    lineage: 'v2',
    defaultMonoHue: 190,
  },
  {
    id: 'cyclops',
    index: 1,
    label: 'Cyclops (V3)',
    shortLabel: 'Cyclops',
    spec: '2.8" · 320×170 · V3',
    lineage: 'v3',
    defaultMonoHue: 190,
  },
  {
    id: 'retro_oled',
    index: 2,
    label: 'Retro OLED (V1)',
    shortLabel: 'Retro OLED',
    spec: '0.96" · 128×64 @ 2×',
    lineage: 'v1',
    defaultMonoHue: 38,
  },
  {
    id: 'mecha_slit',
    index: 3,
    label: 'Mecha Slit',
    shortLabel: 'Mecha Slit',
    spec: '320×170 · Dual-Optic',
    defaultMonoHue: 350,
  },
  {
    id: 'aperture',
    index: 4,
    label: 'Aperture',
    shortLabel: 'Aperture',
    spec: '320×170 · 6-Blade Iris',
    defaultMonoHue: 138,
  },
]

const STYLE_BY_ID = new Map<RobotFaceStyleId, RobotFaceStyleMeta>(
  ROBOT_FACE_STYLES.map(style => [style.id, style]),
)

export interface FaceThemeOptions {
  readonly style: RobotFaceStyleId
  readonly hueDeg: number
  readonly tintAll: boolean
  readonly talking?: boolean
}

type EyeShape =
  | 'DOT'
  | 'CHEER'
  | 'SAD'
  | 'SLANT'
  | 'RING'
  | 'FLAT'
  | 'HEART'
  | 'STAR'
  | 'CHEVRON'
  | 'CROSS'
  | 'SPIRAL'

type AnimKind =
  | 'STILL'
  | 'BREATHE'
  | 'BLINK'
  | 'BOB'
  | 'SPEAK'
  | 'PULSE'
  | 'TILT'
  | 'LOOK'
  | 'SWAY'
  | 'WINK'
  | 'THINK'
  | 'INQUIRE'
  | 'ATTEND'

type AccentKind =
  | 'NONE'
  | 'SMILE'
  | 'TEAR'
  | 'FROWN'
  | 'OOH'
  | 'SLEEP'
  | 'QUESTION'
  | 'ELLIPSIS'
  | 'FLAT_MOUTH'
  | 'SPEED'
  | 'BUBBLES'
  | 'NOTES'
  | 'BLUSH'
  | 'SWEAT'
  | 'ZIGZAG'

type FaceColorKey =
  | 'CYAN'
  | 'BLUE'
  | 'RED'
  | 'GOLD'
  | 'INDIGO'
  | 'PINK'
  | 'VIOLET'
  | 'TEAL'

export interface FaceRecipeMeta {
  readonly name: string
  readonly left: EyeShape
  readonly right: EyeShape
  readonly color: FaceColorKey
  readonly anim: AnimKind
  readonly accent: AccentKind
  readonly periodMs: number
}

// Authoritative 59-expression catalog matching Slave/software/faces/faces.def
export const ROBOT_FACE_CATALOG: readonly FaceRecipeMeta[] = [
  {
    name: 'default',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 5200,
  },
  {
    name: 'idle',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 5200,
  },
  {
    name: 'stand',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 5200,
  },
  {
    name: 'neutral',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 5200,
  },
  {
    name: 'idle_blink',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BLINK',
    accent: 'NONE',
    periodMs: 450,
  },
  {
    name: 'happy',
    left: 'CHEER',
    right: 'CHEER',
    color: 'CYAN',
    anim: 'BOB',
    accent: 'SMILE',
    periodMs: 1800,
  },
  {
    name: 'talk_happy',
    left: 'CHEER',
    right: 'CHEER',
    color: 'CYAN',
    anim: 'SPEAK',
    accent: 'SMILE',
    periodMs: 900,
  },
  {
    name: 'sad',
    left: 'SAD',
    right: 'SAD',
    color: 'BLUE',
    anim: 'BREATHE',
    accent: 'TEAR',
    periodMs: 4200,
  },
  {
    name: 'talk_sad',
    left: 'SAD',
    right: 'SAD',
    color: 'BLUE',
    anim: 'SPEAK',
    accent: 'TEAR',
    periodMs: 1200,
  },
  {
    name: 'angry',
    left: 'SLANT',
    right: 'SLANT',
    color: 'RED',
    anim: 'PULSE',
    accent: 'FROWN',
    periodMs: 1600,
  },
  {
    name: 'talk_angry',
    left: 'SLANT',
    right: 'SLANT',
    color: 'RED',
    anim: 'SPEAK',
    accent: 'FROWN',
    periodMs: 800,
  },
  {
    name: 'surprised',
    left: 'RING',
    right: 'RING',
    color: 'GOLD',
    anim: 'PULSE',
    accent: 'OOH',
    periodMs: 1600,
  },
  {
    name: 'talk_surprised',
    left: 'RING',
    right: 'RING',
    color: 'GOLD',
    anim: 'SPEAK',
    accent: 'OOH',
    periodMs: 800,
  },
  {
    name: 'sleepy',
    left: 'FLAT',
    right: 'FLAT',
    color: 'INDIGO',
    anim: 'BREATHE',
    accent: 'SLEEP',
    periodMs: 4500,
  },
  {
    name: 'talk_sleepy',
    left: 'FLAT',
    right: 'FLAT',
    color: 'INDIGO',
    anim: 'SPEAK',
    accent: 'SLEEP',
    periodMs: 1700,
  },
  {
    name: 'love',
    left: 'HEART',
    right: 'HEART',
    color: 'PINK',
    anim: 'PULSE',
    accent: 'NONE',
    periodMs: 1500,
  },
  {
    name: 'talk_love',
    left: 'HEART',
    right: 'HEART',
    color: 'PINK',
    anim: 'SPEAK',
    accent: 'NONE',
    periodMs: 900,
  },
  {
    name: 'excited',
    left: 'STAR',
    right: 'STAR',
    color: 'GOLD',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 900,
  },
  {
    name: 'talk_excited',
    left: 'STAR',
    right: 'STAR',
    color: 'GOLD',
    anim: 'SPEAK',
    accent: 'NONE',
    periodMs: 650,
  },
  {
    name: 'confused',
    left: 'DOT',
    right: 'FLAT',
    color: 'VIOLET',
    anim: 'INQUIRE',
    accent: 'QUESTION',
    periodMs: 4200,
  },
  {
    name: 'talk_confused',
    left: 'DOT',
    right: 'FLAT',
    color: 'VIOLET',
    anim: 'SPEAK',
    accent: 'QUESTION',
    periodMs: 1000,
  },
  {
    name: 'thinking',
    left: 'FLAT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'THINK',
    accent: 'ELLIPSIS',
    periodMs: 7200,
  },
  {
    name: 'talk_thinking',
    left: 'FLAT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'SPEAK',
    accent: 'ELLIPSIS',
    periodMs: 1400,
  },
  {
    name: 'bored',
    left: 'FLAT',
    right: 'FLAT',
    color: 'BLUE',
    anim: 'LOOK',
    accent: 'FLAT_MOUTH',
    periodMs: 4200,
  },
  {
    name: 'listening',
    left: 'RING',
    right: 'DOT',
    color: 'CYAN',
    anim: 'ATTEND',
    accent: 'ELLIPSIS',
    periodMs: 2400,
  },
  {
    name: 'walk',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 1100,
  },
  {
    name: 'walk_slow',
    left: 'DOT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 2100,
  },
  {
    name: 'run',
    left: 'CHEVRON',
    right: 'CHEVRON',
    color: 'CYAN',
    anim: 'BOB',
    accent: 'SPEED',
    periodMs: 620,
  },
  {
    name: 'crawl',
    left: 'FLAT',
    right: 'FLAT',
    color: 'TEAL',
    anim: 'LOOK',
    accent: 'NONE',
    periodMs: 2400,
  },
  {
    name: 'crab',
    left: 'DOT',
    right: 'CHEVRON',
    color: 'TEAL',
    anim: 'SWAY',
    accent: 'NONE',
    periodMs: 1400,
  },
  {
    name: 'rest',
    left: 'FLAT',
    right: 'FLAT',
    color: 'INDIGO',
    anim: 'BREATHE',
    accent: 'SLEEP',
    periodMs: 5200,
  },
  {
    name: 'lay_down',
    left: 'FLAT',
    right: 'FLAT',
    color: 'INDIGO',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 4400,
  },
  {
    name: 'crouch',
    left: 'DOT',
    right: 'DOT',
    color: 'TEAL',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 2800,
  },
  {
    name: 'sit',
    left: 'FLAT',
    right: 'DOT',
    color: 'CYAN',
    anim: 'LOOK',
    accent: 'NONE',
    periodMs: 3800,
  },
  {
    name: 'swim',
    left: 'CHEER',
    right: 'CHEER',
    color: 'TEAL',
    anim: 'SWAY',
    accent: 'BUBBLES',
    periodMs: 1700,
  },
  {
    name: 'dance',
    left: 'STAR',
    right: 'CHEER',
    color: 'PINK',
    anim: 'SWAY',
    accent: 'NOTES',
    periodMs: 1200,
  },
  {
    name: 'wave',
    left: 'CHEER',
    right: 'DOT',
    color: 'CYAN',
    anim: 'WINK',
    accent: 'SMILE',
    periodMs: 1800,
  },
  {
    name: 'point',
    left: 'DOT',
    right: 'CHEVRON',
    color: 'CYAN',
    anim: 'LOOK',
    accent: 'NONE',
    periodMs: 2400,
  },
  {
    name: 'cute',
    left: 'CHEER',
    right: 'CHEER',
    color: 'PINK',
    anim: 'TILT',
    accent: 'BLUSH',
    periodMs: 2400,
  },
  {
    name: 'pushup',
    left: 'CHEVRON',
    right: 'CHEVRON',
    color: 'TEAL',
    anim: 'BOB',
    accent: 'SWEAT',
    periodMs: 1700,
  },
  {
    name: 'freaky',
    left: 'SPIRAL',
    right: 'CROSS',
    color: 'VIOLET',
    anim: 'TILT',
    accent: 'ZIGZAG',
    periodMs: 800,
  },
  {
    name: 'bow',
    left: 'CHEER',
    right: 'CHEER',
    color: 'CYAN',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 3200,
  },
  {
    name: 'worm',
    left: 'CHEVRON',
    right: 'CHEER',
    color: 'TEAL',
    anim: 'SWAY',
    accent: 'ZIGZAG',
    periodMs: 1400,
  },
  {
    name: 'shake',
    left: 'CROSS',
    right: 'CROSS',
    color: 'GOLD',
    anim: 'SWAY',
    accent: 'NONE',
    periodMs: 750,
  },
  {
    name: 'shrug',
    left: 'FLAT',
    right: 'DOT',
    color: 'VIOLET',
    anim: 'TILT',
    accent: 'FLAT_MOUTH',
    periodMs: 2000,
  },
  {
    name: 'dead',
    left: 'CROSS',
    right: 'CROSS',
    color: 'RED',
    anim: 'STILL',
    accent: 'NONE',
    periodMs: 2000,
  },
  {
    name: 'nod',
    left: 'CHEER',
    right: 'CHEER',
    color: 'CYAN',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 1500,
  },
  {
    name: 'celebrate',
    left: 'STAR',
    right: 'STAR',
    color: 'GOLD',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 1000,
  },
  {
    name: 'stretch',
    left: 'CHEVRON',
    right: 'CHEVRON',
    color: 'TEAL',
    anim: 'BREATHE',
    accent: 'OOH',
    periodMs: 3200,
  },
  {
    name: 'macarena',
    left: 'CHEER',
    right: 'STAR',
    color: 'VIOLET',
    anim: 'SWAY',
    accent: 'NOTES',
    periodMs: 1100,
  },
  {
    name: 'salsa',
    left: 'STAR',
    right: 'CHEER',
    color: 'GOLD',
    anim: 'SWAY',
    accent: 'NOTES',
    periodMs: 900,
  },
  {
    name: 'surprised_motion',
    left: 'RING',
    right: 'RING',
    color: 'GOLD',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 1100,
  },
  {
    name: 'sad_motion',
    left: 'SAD',
    right: 'SAD',
    color: 'BLUE',
    anim: 'BREATHE',
    accent: 'TEAR',
    periodMs: 4800,
  },
  {
    name: 'curious',
    left: 'RING',
    right: 'DOT',
    color: 'CYAN',
    anim: 'INQUIRE',
    accent: 'QUESTION',
    periodMs: 4800,
  },
  {
    name: 'turn_left_90',
    left: 'DOT',
    right: 'CHEVRON',
    color: 'CYAN',
    anim: 'LOOK',
    accent: 'NONE',
    periodMs: 2200,
  },
  {
    name: 'turn_right_90',
    left: 'CHEVRON',
    right: 'DOT',
    color: 'CYAN',
    anim: 'LOOK',
    accent: 'NONE',
    periodMs: 2200,
  },
  {
    name: 'number_one',
    left: 'DOT',
    right: 'FLAT',
    color: 'GOLD',
    anim: 'WINK',
    accent: 'NONE',
    periodMs: 2000,
  },
  {
    name: 'number_two',
    left: 'CHEER',
    right: 'CHEER',
    color: 'PINK',
    anim: 'BOB',
    accent: 'NONE',
    periodMs: 1600,
  },
  {
    name: 'upright',
    left: 'STAR',
    right: 'RING',
    color: 'GOLD',
    anim: 'BREATHE',
    accent: 'NONE',
    periodMs: 2000,
  },
]

const FACE_BY_NAME = new Map<string, FaceRecipeMeta>(
  ROBOT_FACE_CATALOG.map(f => [f.name, f]),
)

const AMBIENT_FACE_POOL: readonly string[] = [
  'default',
  'happy',
  'curious',
  'thinking',
  'wave',
  'love',
  'excited',
  'surprised',
  'cute',
  'listening',
  'confused',
  'sleepy',
  'dance',
  'angry',
  'bored',
  'shrug',
  'freaky',
  'celebrate',
  'talk_happy',
]

const MOTION_TO_FACE_ALIAS: Record<string, string> = {
  walk_forward: 'walk',
  walk_fast: 'run',
  walk_arc_left: 'walk',
  walk_backward: 'walk_slow',
  strafe_left: 'crab',
  strafe_right: 'crab',
  crawl_forward: 'crawl',
  crab_right: 'crab',
  turn_left: 'turn_left_90',
  turn_right: 'turn_right_90',
  lay: 'lay_down',
  wave_fr: 'wave',
  wave_fl: 'wave',
  sad_motion: 'sad',
  surprised_motion: 'surprised',
  stand: 'default',
  idle: 'default',
  neutral: 'default',
}

export function resolveMotionFaceName(clipId: string): string | null {
  if (!clipId) return null
  if (FACE_BY_NAME.has(clipId)) return clipId
  const mapped = MOTION_TO_FACE_ALIAS[clipId]
  if (mapped && FACE_BY_NAME.has(mapped)) return mapped
  return null
}

const LCD_W = 320
const LCD_H = 170
const ILI_W = 320
const ILI_H = 240
const ILI_Y_OFF = 35 // (240 - 170) / 2 matching display_ili9341.c
const OLED_OUT_W = 256 // 128x64 @ 2x integer scale matching face_retro_oled.c
const OLED_OUT_H = 128
const OLED_SRC_X0 = 32 // (320 - 256) / 2
const OLED_SRC_Y0 = 21 // (170 - 128) / 2

interface FacePreviewWasmExports {
  readonly memory: WebAssembly.Memory
  readonly _initialize?: () => void
  readonly face_preview_width: () => number
  readonly face_preview_height: () => number
  readonly face_preview_count: () => number
  readonly face_preview_style_count: () => number
  readonly face_preview_rgba_ptr: () => number
  readonly face_preview_name_ptr: (index: number) => number
  readonly face_preview_render: (
    faceIndex: number,
    elapsedMs: number,
    talking: number,
    style: number,
    hueDeg: number,
    tintAll: number,
  ) => number
}

interface FacePreviewWasmEngine {
  renderRgba(
    faceName: string,
    elapsedMs: number,
    theme: FaceThemeOptions,
  ): Uint8ClampedArray | null
}

let wasmEngine: FacePreviewWasmEngine | null = null
let wasmInflight: Promise<FacePreviewWasmEngine | null> | null = null

function readCString(bytes: Uint8Array, ptr: number): string {
  if (!ptr) return ''
  let end = ptr
  while (end < bytes.length && bytes[end] !== 0) end++
  return new TextDecoder('utf-8').decode(bytes.subarray(ptr, end))
}

function loadFacePreviewWasm(): Promise<FacePreviewWasmEngine | null> {
  if (wasmEngine) return Promise.resolve(wasmEngine)
  if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') {
    return Promise.resolve(null)
  }
  if (wasmInflight) return wasmInflight

  wasmInflight = (async () => {
    try {
      const wasmHref = facePreviewWasmUrl.startsWith('/')
        ? url(facePreviewWasmUrl)
        : facePreviewWasmUrl
      let instance: WebAssembly.Instance
      if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
          const streamed = await WebAssembly.instantiateStreaming(
            fetch(wasmHref),
            {},
          )
          instance = streamed.instance
        } catch {
          const buf = await fetch(wasmHref).then(r => r.arrayBuffer())
          const instantiated = await WebAssembly.instantiate(buf, {})
          instance = instantiated.instance
        }
      } else {
        const buf = await fetch(wasmHref).then(r => r.arrayBuffer())
        const instantiated = await WebAssembly.instantiate(buf, {})
        instance = instantiated.instance
      }

      const exports = instance.exports as unknown as FacePreviewWasmExports
      exports._initialize?.()

      const width = exports.face_preview_width()
      const height = exports.face_preview_height()
      const count = exports.face_preview_count()
      const memBytes = new Uint8Array(exports.memory.buffer)
      const indexByName = new Map<string, number>()
      for (let i = 0; i < count; i++) {
        const name = readCString(memBytes, exports.face_preview_name_ptr(i))
        if (name) indexByName.set(name, i)
      }

      wasmEngine = {
        renderRgba(faceName, elapsedMs, theme) {
          const faceIdx = indexByName.get(faceName) ?? 0
          const styleIdx = STYLE_BY_ID.get(theme.style)?.index ?? 0
          const hue =
            theme.hueDeg < 0
              ? -1
              : ((Math.round(theme.hueDeg) % 360) + 360) % 360
          const ok = exports.face_preview_render(
            faceIdx,
            Math.max(0, Math.round(elapsedMs)) >>> 0,
            theme.talking ? 1 : 0,
            styleIdx,
            hue,
            theme.tintAll ? 1 : 0,
          )
          if (!ok) return null
          const ptr = exports.face_preview_rgba_ptr()
          return new Uint8ClampedArray(
            exports.memory.buffer,
            ptr,
            width * height * 4,
          )
        },
      }
      return wasmEngine
    } catch {
      wasmInflight = null
      return null
    }
  })()

  return wasmInflight
}

export interface RobotFaceSuite {
  bindInstance: (
    instance: THREEType.Group,
    modelId: RobotDisplayModelId,
  ) => void
  tick: (
    nowMs: number,
    motionFaceByRobot: Partial<Record<RobotDisplayModelId, string | null>>,
  ) => boolean
  dispose: () => void
}

interface SingleFaceChannel {
  readonly modelId: RobotDisplayModelId
  readonly style: RobotFaceStyleId
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D | null
  readonly img: ImageData | null
  readonly texture: THREEType.CanvasTexture
  readonly mat: THREEType.MeshBasicMaterial
  ambientFace: string
  ambientSwitchAtMs: number
  ambientStartMs: number
  bag: string[]
  lastPaintedMs: number
}

function drawNextAmbientFace(bag: string[], current: string): string {
  if (current !== 'default' && Math.random() < 0.28) {
    return 'default'
  }
  if (bag.length === 0) {
    bag.push(...AMBIENT_FACE_POOL)
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const tmp = bag[i]
      bag[i] = bag[j]
      bag[j] = tmp
    }
  }
  if (bag.length > 1 && bag[bag.length - 1] === current) {
    const last = bag.length - 1
    const tmp = bag[last]
    bag[last] = bag[0]
    bag[0] = tmp
  }
  return bag.pop() ?? 'default'
}

export function createRobotFaceSuite(
  T: typeof THREEType,
  onReady?: () => void,
): RobotFaceSuite | null {
  if (typeof document === 'undefined') return null
  let disposed = false

  const makeChannel = (
    modelId: RobotDisplayModelId,
    style: RobotFaceStyleId,
    initialDelayMs: number,
  ): SingleFaceChannel => {
    const canvas = document.createElement('canvas')
    if (modelId === 'v1') {
      canvas.width = OLED_OUT_W
      canvas.height = OLED_OUT_H
    } else if (modelId === 'v2') {
      canvas.width = LCD_W
      canvas.height = LCD_H
    } else {
      canvas.width = ILI_W
      canvas.height = ILI_H
    }

    const ctx = canvas.getContext('2d')
    let img: ImageData | null = null
    if (ctx) {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      img = ctx.createImageData(canvas.width, canvas.height)
      for (let i = 3; i < img.data.length; i += 4) {
        img.data[i] = 255
      }
    }

    const texture = new T.CanvasTexture(canvas)
    texture.colorSpace = T.SRGBColorSpace
    texture.flipY = false
    texture.magFilter = modelId === 'v1' ? T.NearestFilter : T.LinearFilter
    texture.minFilter = T.LinearFilter

    const mat = new T.MeshBasicMaterial({
      map: texture,
      toneMapped: false,
      side: T.DoubleSide,
    })

    const now = typeof performance !== 'undefined' ? performance.now() : 0
    return {
      modelId,
      style,
      canvas,
      ctx,
      img,
      texture,
      mat,
      ambientFace: 'default',
      ambientSwitchAtMs: now + initialDelayMs,
      ambientStartMs: now,
      bag: [],
      lastPaintedMs: -1000,
    }
  }

  const channels: Record<RobotDisplayModelId, SingleFaceChannel> = {
    v1: makeChannel('v1', 'retro_oled', 3400),
    v2: makeChannel('v2', 'visor', 5200),
    v3: makeChannel('v3', 'cyclops', 2400),
  }

  const paintChannel = (
    ch: SingleFaceChannel,
    faceName: string,
    elapsedMs: number,
  ): boolean => {
    if (!wasmEngine || !ch.ctx || !ch.img) return false
    const rgba = wasmEngine.renderRgba(faceName, elapsedMs, {
      style: ch.style,
      hueDeg: -1,
      tintAll: false,
      talking: false,
    })
    if (!rgba) return false

    if (ch.modelId === 'v2') {
      ch.img.data.set(rgba)
    } else if (ch.modelId === 'v3') {
      ch.img.data.set(rgba, ILI_Y_OFF * ILI_W * 4)
    } else {
      for (let row = 0; row < OLED_OUT_H; row++) {
        const srcOff = ((OLED_SRC_Y0 + row) * LCD_W + OLED_SRC_X0) * 4
        ch.img.data.set(
          rgba.subarray(srcOff, srcOff + OLED_OUT_W * 4),
          row * OLED_OUT_W * 4,
        )
      }
    }

    ch.ctx.putImageData(ch.img, 0, 0)
    ch.texture.needsUpdate = true
    return true
  }

  void loadFacePreviewWasm().then(engine => {
    if (!engine || disposed) return
    paintChannel(channels.v1, 'default', 0)
    paintChannel(channels.v2, 'default', 0)
    paintChannel(channels.v3, 'default', 0)
    channels.v1.lastPaintedMs = -1000
    channels.v2.lastPaintedMs = -1000
    channels.v3.lastPaintedMs = -1000
    onReady?.()
  })

  return {
    bindInstance(instance, modelId) {
      const ch = channels[modelId]
      instance.traverse(obj => {
        const mesh = obj as THREEType.Mesh
        if (!mesh.isMesh || !mesh.material) return

        if (modelId === 'v1' || modelId === 'v2') {
          const singleMat = Array.isArray(mesh.material) ? null : mesh.material
          const isFaceQuad =
            mesh.name === 'Int_Tex_RobotRoot_00' ||
            mesh.name === 'V1_FaceDisplay' ||
            singleMat?.name === 'Mat_Tex_000'
          if (!isFaceQuad) return

          if (modelId === 'v2' && !mesh.geometry.userData.__faceUvNormalized) {
            const g = mesh.geometry.clone()
            const uv = g.getAttribute('uv')
            if (uv && uv.count === 4) {
              for (let i = 0; i < 4; i++) {
                uv.setXY(
                  i,
                  uv.getX(i) < 0.45 ? 0 : 1,
                  uv.getY(i) < 0.45 ? 0 : 1,
                )
              }
              uv.needsUpdate = true
            }
            g.userData.__faceUvNormalized = true
            g.userData.__ownedClone = true
            mesh.geometry = g
          }
          mesh.material = ch.mat
          return
        }

        if (Array.isArray(mesh.material)) {
          if (mesh.material.some(m => m?.name === 'Mat_Tex_000')) {
            mesh.material = mesh.material.map(m =>
              m?.name === 'Mat_Tex_000' ? ch.mat : m,
            )
          }
        } else if (
          mesh.material.name === 'Mat_Tex_000' ||
          mesh.name === 'V3_FaceDisplay'
        ) {
          mesh.material = ch.mat
        }
      })
    },

    tick(nowMs, motionFaceByRobot) {
      if (!wasmEngine) return false
      let updated = false
      for (const id of ['v1', 'v2', 'v3'] as const) {
        const ch = channels[id]
        if (nowMs - ch.lastPaintedMs < 66) continue

        if (nowMs >= ch.ambientSwitchAtMs) {
          ch.ambientFace = drawNextAmbientFace(ch.bag, ch.ambientFace)
          ch.ambientStartMs = nowMs
          const holdMs =
            ch.ambientFace === 'default'
              ? 4600 + Math.random() * 3400
              : 3800 + Math.random() * 4400
          ch.ambientSwitchAtMs = nowMs + holdMs
        }

        const motionFace = motionFaceByRobot[id]
        const activeFace = motionFace || ch.ambientFace
        const elapsed = motionFace
          ? Math.max(0, nowMs)
          : Math.max(0, nowMs - ch.ambientStartMs)

        if (paintChannel(ch, activeFace, elapsed)) {
          ch.lastPaintedMs = nowMs
          updated = true
        }
      }
      return updated
    },

    dispose() {
      disposed = true
      for (const id of ['v1', 'v2', 'v3'] as const) {
        channels[id].texture.dispose()
        channels[id].mat.dispose()
      }
    },
  }
}

export interface RobotFacePreviewRenderer {
  paint: (
    faceName: string,
    elapsedMs: number,
    theme: FaceThemeOptions,
  ) => boolean
}

/**
 * Bit-exact 320x170 RGB565 procedural face preview powered by the compiled
 * C firmware WebAssembly module (`face-preview.wasm`).
 */
export function createRobotFacePreview(
  canvas: HTMLCanvasElement,
  onReady?: () => void,
): RobotFacePreviewRenderer | null {
  if (typeof document === 'undefined') return null
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  canvas.width = LCD_W
  canvas.height = LCD_H
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, LCD_W, LCD_H)
  let imageData = ctx.createImageData(LCD_W, LCD_H)

  void loadFacePreviewWasm().then(engine => {
    if (engine) onReady?.()
  })

  return {
    paint(faceName, elapsedMs, theme) {
      if (canvas.width !== LCD_W || canvas.height !== LCD_H) {
        canvas.width = LCD_W
        canvas.height = LCD_H
        imageData = ctx.createImageData(LCD_W, LCD_H)
      }
      if (!wasmEngine) return false
      const rgba = wasmEngine.renderRgba(faceName, elapsedMs, theme)
      if (!rgba) return false
      imageData.data.set(rgba)
      ctx.putImageData(imageData, 0, 0)
      return true
    },
  }
}
