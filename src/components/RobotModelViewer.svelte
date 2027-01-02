<script lang="ts">
import { url } from '@utils/url-utils'
import { onDestroy, onMount } from 'svelte'
import type * as THREEType from 'three'
import {
  type RobotFaceSuite,
  createRobotFaceSuite,
  resolveMotionFaceName,
} from '../lib/robot-faces'
import {
  type ExplodeEntry,
  type StageBokehCompositor,
  applyExplodeAmount,
  applyStageFade,
  assignStageLayers,
  buildExplodeMap,
  buildFactoryBayStage,
  buildFactoryEnvironmentScene,
  createContactShadowTexture,
  createStageBokehCompositor,
  disposeStageGroup,
} from '../lib/studio-stage'

export type ViewerMode = 'v1' | 'v2' | 'v3' | 'lineup'
export type V2Variant = 'kanzagroth' | 'berkowitz'
export type ShellMode = 'full' | 'xray' | 'core'
export type CameraPreset = 'three-quarter' | 'front' | 'side' | 'rear' | 'top'
type DragMode = 'orbit' | 'pan'
type MotionCategory =
  | 'featured'
  | 'actions'
  | 'gaits'
  | 'emotes'
  | 'poses'
  | 'all'
type LineupTarget = 'v2' | 'v1' | 'v3' | 'all'

export let initialModel: ViewerMode = 'v2'
export let allowModelSwitch = true
export let compact = false
export let eager = false
export let heroEmbed = false
export let caption = ''
export let pageGeneration: 'v1' | 'v2' | 'v3' | '' = ''

type RobotId = 'v1' | 'v2' | 'v3'
type RobotTemplateKey = 'v1' | 'v2' | 'v2_berkowitz' | 'v3'
type AnimatableRobotId = 'v1' | 'v2' | 'v3'

interface RobotMeta {
  id: RobotId
  shortLabel: string
  infoBarModel: string
  title: string
  lineupLabel: string
  lineupSummary: string
  role: string
  sizeWeight: string
  highlights: string
  glbPath: string
  motionPath?: string
  clipCount: number
  guideHref: string
  guideLabel: string
  lineupX: number
}

interface MotionClip {
  id: string
  label: string
  category: 'actions' | 'gaits' | 'poses' | 'emotes'
  featured: boolean
  loop: boolean
  policy?: string
  command?: string
  prompt?: string
  faces?: Array<[number, string]>
  duration: number
  frames: number
  data: string
  decoded?: Int16Array
}

interface MotionLibraryPayload {
  robot: AnimatableRobotId
  version: number
  policyGait?: string
  policyPose?: string
  sampleFps: number
  stride: number
  clips: MotionClip[]
}

interface SoleProbe {
  node: THREEType.Object3D
  x: number
  y: number
  z: number
}

interface RigPoseState {
  initialized: boolean
  activeKey: string
  prevLocalT: number
  yawCarry: number
  carryX: number
  carryZ: number
  curTx: number
  curTy: number
  curTz: number
  curQuat: THREEType.Quaternion
  curJoints: Float32Array
  blendElapsed: number
  blendDuration: number
  snapTx: number
  snapTy: number
  snapTz: number
  snapQuat: THREEType.Quaternion
  snapJoints: Float32Array
  rawQuat: THREEType.Quaternion
  blendedQuat: THREEType.Quaternion
  rawJoints: Float32Array
  blendedJoints: Float32Array
  tmpEuler: THREEType.Euler
}

interface V1LegRig {
  hip: THREEType.Object3D
  knee: THREEType.Object3D
  standHip: number
  standKnee: number
  kneeSign: number
  kneeAxis: THREEType.Vector3
}

interface V1Rig {
  kind: 'v1'
  root: THREEType.Object3D
  restRootPos: THREEType.Vector3
  legs: Record<'FL' | 'FR' | 'RL' | 'RR', V1LegRig>
  soleProbes: SoleProbe[]
}

interface V2LegRig {
  shoulder: THREEType.Object3D
  primary: THREEType.Object3D
  input: THREEType.Object3D
  rod: THREEType.Object3D
  foot: THREEType.Object3D
  restRodPos: THREEType.Vector3
  restFootPos: THREEType.Vector3
  rollSign: number
}

interface V2Rig {
  kind: 'v2'
  linkage: 'studya' | 'original55'
  root: THREEType.Object3D
  restRootPos: THREEType.Vector3
  legs: Record<'FL' | 'FR' | 'RL' | 'RR', V2LegRig>
  soleProbes: SoleProbe[]
}

interface V3LegRig {
  shoulder: THREEType.Object3D
  carrier: THREEType.Object3D
  crank: THREEType.Object3D
  knee: THREEType.Object3D
  rod: THREEType.Object3D
  ankle?: THREEType.Object3D
  ankleS1?: THREEType.Object3D
  ankleIdler?: THREEType.Object3D
  ankleK2?: THREEType.Object3D
  restKneePos: THREEType.Vector3
  restRodPos: THREEType.Vector3
  chBase: number
  rollSign: 1 | -1
  ox: number
  oz: number
  cx: number
  cz: number
  dx0: number
  dz0: number
  px0: number
  pz0: number
  beta0: number
  gamma0: number
}

interface V3Rig {
  kind: 'v3'
  root: THREEType.Object3D
  restRootPos: THREEType.Vector3
  legs: V3LegRig[]
  soleProbes: SoleProbe[]
}

type RobotRig = V1Rig | V2Rig | V3Rig

type ShowcaseInspectionState = 'full' | 'xray' | 'core' | 'explode'

const DEG2RAD = Math.PI / 180

// V2 Kanzagroth Study A 28-16-31-37 four-bar linkage constants
const V2_A0 = -2.589563330529253
const V2_T0 = -3.7982594562326515
const V2_DX0 = 38.74687556847751
const V2_DZ0 = 55.02816812469001
const V2_BETA0 = 2.484875110627394
const V2_PX0 = 37.41523755796805
const V2_PZ0 = 90.97953218263883
const V2_PHI0 = -2.695952349746787

// V2 Berkowitz ("Wireless - Original 55mm Legs") 35-20-28-38 four-bar linkage constants
const BERK_A0 = -2.589563330529253
const BERK_T0 = -4.036908828663838
const BERK_DX0 = 32.78664110558016
const BERK_DZ0 = 51.35725473054806
const BERK_BETA0 = 2.4438832518166476
const BERK_PX0 = 37.58229916785718
const BERK_PZ0 = 96.8199844806734
const BERK_PHI0 = -2.378803594180758

// V3 Killdozer Option A-1 54-22-46-56 four-bar + double-parallelogram crawler-ankle constants
const V3_CARRIER_MM = 54.0
const V3_CRANK_MM = 22.0
const V3_PICKUP_MM = 46.0
const V3_ROD_MM = 56.0
const V3_A0 = -2.202809465985
const V3_T0 = 3.055204643652
const V3_ANKLE_LIMIT_RAD = 0.48

const V3_LEG_DEFS: ReadonlyArray<{
  cadLeg: 'RL' | 'RR' | 'FL' | 'FR'
  jointBase: number
  rollSign: 1 | -1
  ox: number
  oz: number
  cx: number
  cz: number
}> = [
  {
    cadLeg: 'RL',
    jointBase: 0,
    rollSign: -1,
    ox: 36.05,
    oz: -19.75,
    cx: 16.0,
    cz: 0.25,
  },
  {
    cadLeg: 'RR',
    jointBase: 3,
    rollSign: 1,
    ox: 36.05,
    oz: -19.75,
    cx: 16.0,
    cz: 0.25,
  },
  {
    cadLeg: 'FL',
    jointBase: 6,
    rollSign: -1,
    ox: -16.0,
    oz: -19.75,
    cx: -36.05,
    cz: 0.25,
  },
  {
    cadLeg: 'FR',
    jointBase: 9,
    rollSign: 1,
    ox: -16.0,
    oz: -19.75,
    cx: -36.05,
    cz: 0.25,
  },
]

function solveV3FourBar(
  ox: number,
  oz: number,
  cx: number,
  cz: number,
  aRad: number,
  tRad: number,
) {
  const dx = ox + V3_CARRIER_MM * Math.cos(aRad)
  const dz = oz + V3_CARRIER_MM * Math.sin(aRad)
  const px = cx + V3_CRANK_MM * Math.cos(tRad)
  const pz = cz + V3_CRANK_MM * Math.sin(tRad)
  const wx = px - dx
  const wz = pz - dz
  const d = Math.max(1e-9, Math.hypot(wx, wz))
  const along = Math.min(
    V3_PICKUP_MM,
    Math.max(
      -V3_PICKUP_MM,
      (V3_PICKUP_MM * V3_PICKUP_MM - V3_ROD_MM * V3_ROD_MM + d * d) / (2 * d),
    ),
  )
  const h = Math.sqrt(Math.max(0, V3_PICKUP_MM * V3_PICKUP_MM - along * along))
  const ex = dx + (along * wx - h * wz) / d
  const ez = dz + (along * wz + h * wx) / d
  return {
    dx,
    dz,
    px,
    pz,
    beta: Math.atan2(ez - dz, ex - dx),
    gamma: Math.atan2(ez - pz, ex - px),
  }
}

const CROSS_ROBOT_CLIP_FALLBACK: Record<string, readonly string[]> = {
  walk: ['walk_forward'],
  walk_forward: ['walk'],
  lay: ['lay_down'],
  lay_down: ['lay'],
  wave: ['wave_fr', 'wave_fl'],
  wave_fr: ['wave'],
  wave_fl: ['wave'],
  cauldron_stir: ['double_paw_greet', 'wave_fr'],
  biscuits_tea: ['morning_routine', 'bow'],
  demon_stomp: ['patrol_greet', 'bow'],
  cat_stalk: ['scout_scan', 'crouch'],
  shy_peek: ['scout_scan', 'crouch'],
  seated_salute: ['morning_routine', 'sit'],
  fist_bump: ['wave_fr', 'bow'],
  happy_wag_groove: ['double_paw_greet', 'stretch'],
  patrol_greet: ['cauldron_stir', 'walk'],
  scout_scan: ['cat_stalk', 'turn_left'],
  double_paw_greet: ['biscuits_tea', 'wave'],
  morning_routine: ['stretch', 'sit'],
  dance: ['double_paw_greet', 'wave_fr', 'bow'],
  celebrate: ['patrol_greet', 'stretch', 'wave_fr'],
  cute: ['bow', 'sit'],
  pushup: ['crouch', 'bow'],
  shake: ['wave_fl', 'stretch'],
  nod: ['bow'],
  point: ['wave_fr'],
}

const SHOWCASE_CLIPS_V2 = [
  'cauldron_stir',
  'biscuits_tea',
  'demon_stomp',
  'cat_stalk',
  'seated_salute',
  'fist_bump',
  'happy_wag_groove',
  'shy_peek',
  'wave',
  'dance',
  'celebrate',
  'bow',
  'cute',
  'stretch',
] as const

const SHOWCASE_CLIPS_V1 = [
  'double_paw_greet',
  'morning_routine',
  'scout_scan',
  'wave_fr',
  'wave_fl',
  'bow',
  'stretch',
] as const

const SHOWCASE_CLIPS_V3 = [
  'double_paw_greet',
  'scout_scan',
  'morning_routine',
  'wave_fr',
  'wave_fl',
  'bow',
  'stretch',
] as const

const TRAVEL_GAIT_IDS = new Set([
  'walk',
  'walk_forward',
  'walk_fast',
  'walk_backward',
  'strafe_left',
  'strafe_right',
  'walk_arc_left',
  'patrol_greet',
  'turn_left',
  'turn_right',
])

const ALL_SHOWCASE_MODELS: ViewerMode[] = ['lineup', 'v2', 'v1', 'v3']

const TEMPLATE_GLB_PATHS: Record<RobotTemplateKey, string> = {
  v1: '/models/ainekio-v1.glb',
  v2: '/models/ainekio-v2.glb',
  v2_berkowitz: '/models/ainekio-v2-berkowitz.glb',
  v3: '/models/ainekio-v3.glb?v=reva4-closed',
}

const ROBOTS: Record<RobotId, RobotMeta> = {
  v1: {
    id: 'v1',
    shortLabel: 'V1',
    infoBarModel: 'V1 Pocket · 8-Servo ESP32-P4',
    title: 'Ainekio V1: 8-Servo ESP32-P4',
    lineupLabel: 'V1 · 8-Servo ESP32-P4 (~380 g)',
    lineupSummary: 'Sub-$100 8-servo pocket build · ESP32-P4',
    role: 'Compact sub-$100 8-servo pocket build · ESP32-P4',
    sizeWeight: '17 × 16 × 8 cm · ~380 g',
    highlights: 'ESP32-P4, camera, mic, OLED eyes & 1.8 Hz neural gait',
    glbPath: '/models/ainekio-v1.glb',
    motionPath: '/models/ainekio-v1-motions.json',
    clipCount: 20,
    guideHref: '/posts/ainekio-v1/',
    guideLabel: 'V1 Guide',
    lineupX: -0.305,
  },
  v2: {
    id: 'v2',
    shortLabel: 'V2 Kanzagroth',
    infoBarModel: 'V2 "Kanzagroth" · Orange Pi Zero 3W Rev D',
    title: 'Ainekio V2 "Kanzagroth": Orange Pi Zero 3W Rev D',
    lineupLabel: 'V2 Kanzagroth · Orange Pi Zero 3W Rev D (650 g)',
    lineupSummary: '12-servo Zero 3W carrier · NeuralPose v11',
    role: 'Active 12-servo testbed · Orange Pi Zero 3W + Rev D Carrier PCB',
    sizeWeight: '24 × 14 × 13 cm · 650 g',
    highlights:
      'Orange Pi Zero 3W, Rev D carrier PCB, 5-skin visor & NeuralPose v11',
    glbPath: '/models/ainekio-v2.glb',
    motionPath: '/models/ainekio-v2-motions.json',
    clipCount: 30,
    guideHref: '/posts/ainekio-v2/',
    guideLabel: 'V2 Guide',
    lineupX: -0.058,
  },
  v3: {
    id: 'v3',
    shortLabel: 'V3 Killdozer',
    infoBarModel: 'V3 "Killdozer" · Radxa Q6A + Rev-A4 Motherboard',
    title: 'Ainekio V3 "Killdozer": Heavy-Duty Linux SBC Build',
    lineupLabel: 'V3 Killdozer · Radxa Q6A + Rev-A4 PCB (~3 kg)',
    lineupSummary: 'Radxa Q6A + Rev-A4 single PCB · Live in simulator',
    role: 'Heavy-duty onboard-Linux build · Live in simulator, print queued',
    sizeWeight: '41 × 24 × 39 cm · ~3 kg',
    highlights:
      'Radxa Q6A Linux SBC, Rev-A4 single motherboard & Cyclops display',
    glbPath: '/models/ainekio-v3.glb',
    motionPath: '/models/ainekio-v3-motions.json',
    clipCount: 20,
    guideHref: '/posts/ainekio-v3-preview/',
    guideLabel: 'V3 Guide',
    lineupX: 0.278,
  },
}

const V2_BERKOWITZ_META: RobotMeta = {
  id: 'v2',
  shortLabel: 'V2 Berkowitz',
  infoBarModel: 'V2 "Berkowitz" · Original 55mm Legs',
  title: 'Ainekio V2 "Berkowitz": Original 55mm Legs',
  lineupLabel: 'V2 Berkowitz · Original 55mm Legs (640 g)',
  lineupSummary: 'Original 35/20/28/38 four-bar 55mm legs',
  role: 'Earlier wireless V2 build with original 35/20/28/38 55mm legs',
  sizeWeight: '24 × 14 × 11 cm · 640 g',
  highlights: 'ESP32-P4 + PCA9685 + 4th-wire mux + original 55mm legs',
  glbPath: '/models/ainekio-v2-berkowitz.glb',
  motionPath: '/models/ainekio-v2-motions.json',
  clipCount: 30,
  guideHref:
    '/posts/2026-11-25-berkowitz-to-kanzagroth-v2-redesign-study-a-legs-and-full-autonomy/',
  guideLabel: 'Berkowitz → Kanzagroth Log',
  lineupX: -0.058,
}

let activeMode: ViewerMode = initialModel
let v2Variant: V2Variant = 'kanzagroth'
let shellMode: ShellMode = 'full'
let activePreset: CameraPreset = 'three-quarter'
let dragMode: DragMode = 'orbit'
let explodeTarget = 0
let explodeCurrent = 0
let explodeTween: {
  from: number
  to: number
  startMs: number
  durationMs: number
} | null = null
const stageEnvBaseIntensity = 0.68
let autoRotate = true
let userPausedOrbit = false
let idleResumeTimer: ReturnType<typeof setTimeout> | null = null
let wheelZoomArmed = false
let isTouchDevice = false
let touchInteractive = false
let isLoading = true
let loadProgressText = 'Loading 3D viewer…'
let loadError = ''

// Auto-Showcase Director state (single canonical owner for ambient choreography)
let showcaseEnabled = true
let showcasePausedForInteraction = false
let initialPaintReady = false
let showcaseGeneration = 0
let showcaseBeatCount = 0
let showcaseModelBeatsLeft = 3
let lineupSoloTurn: AnimatableRobotId = 'v2'
let showcaseTimer: ReturnType<typeof setTimeout> | null = null
let showcaseResumeTimer: ReturnType<typeof setTimeout> | null = null
let prefersReducedMotion = false

const modelBag: ViewerMode[] = []
const viewBagAnimatable: ShowcaseInspectionState[] = []
const clipBagByRobot: Record<AnimatableRobotId, string[]> = {
  v1: [],
  v2: [],
  v3: [],
}

// Motion & Gait Drawer State
let motionOpen = false
let motionCategory: MotionCategory = 'featured'
let motionQuery = ''
let lineupTarget: LineupTarget = 'v2'
let motionLoading = false
let motionError = ''
let motionLibVersion = 0

let activeClipId = ''
let isPlayingMotion = false
let loopMotion = true
let inPlaceMode = true
let playbackSpeed = 1
let playbackTimeSec = 0
let activeClipDurationSec = 0
let lastTickMs = 0
let poseSettleRemainingSec = 0

let cameraMenuOpen = false
let cameraMenuWrapEl: HTMLDivElement | null = null
let cameraMenuBtnEl: HTMLButtonElement | null = null
let hoveredLineupRobot: RobotId | null = null
let raycaster: THREEType.Raycaster | null = null
let pointerNdc: THREEType.Vector2 | null = null
let pickDownX = 0
let pickDownY = 0
let pickDownPointerId: number | null = null
let lastHoverPickMs = 0

let rootEl: HTMLElement | null = null
let stageEl: HTMLDivElement | null = null
let canvasEl: HTMLCanvasElement | null = null

let THREE: typeof THREEType | null = null
let renderer: THREEType.WebGLRenderer | null = null
let scene: THREEType.Scene | null = null
let camera: THREEType.PerspectiveCamera | null = null
let controls: {
  enabled: boolean
  target: THREEType.Vector3
  autoRotate: boolean
  autoRotateSpeed: number
  enableZoom: boolean
  enablePan: boolean
  enableRotate: boolean
  screenSpacePanning: boolean
  zoomSpeed: number
  panSpeed: number
  enableDamping: boolean
  dampingFactor: number
  minDistance: number
  maxDistance: number
  minPolarAngle: number
  maxPolarAngle: number
  mouseButtons: {
    LEFT: THREEType.MOUSE
    MIDDLE: THREEType.MOUSE
    RIGHT: THREEType.MOUSE
  }
  touches: { ONE: THREEType.TOUCH; TWO: THREEType.TOUCH }
  update: () => boolean
  dispose: () => void
  addEventListener: (type: string, listener: () => void) => void
} | null = null
let modelGroup: THREEType.Group | null = null
let stageGroup: THREEType.Group | null = null
let stageBokeh: StageBokehCompositor | null = null
let envRT: THREEType.WebGLRenderTarget | null = null
let contactShadowTex: THREEType.CanvasTexture | null = null
let contactShadowGeo: THREEType.PlaneGeometry | null = null
let contactShadowMat: THREEType.MeshBasicMaterial | null = null
let stageBgBaseColor: THREEType.Color | null = null
let explodeVoidColor: THREEType.Color | null = null
let robotFaces: RobotFaceSuite | null = null

const modelTemplateCache = new Map<RobotTemplateKey, THREEType.Group>()
const modelInflight = new Map<RobotTemplateKey, Promise<THREEType.Group>>()
const motionLibCache = new Map<AnimatableRobotId, MotionLibraryPayload>()
const motionLibInflight = new Map<
  AnimatableRobotId,
  Promise<MotionLibraryPayload>
>()

let gltfLoaderInstance: {
  parseAsync: (
    data: ArrayBuffer | string,
    path: string,
  ) => Promise<{ scene: THREEType.Group }>
} | null = null

let resizeObserver: ResizeObserver | null = null
let intersectionObserver: IntersectionObserver | null = null
let coarsePointerMql: MediaQueryList | null = null
let reducedMotionMql: MediaQueryList | null = null
let isInViewport = false
let engineReady = false
let engineInitPromise: Promise<void> | null = null
let rafId = 0
let requestToken = 0
let sampleScratch = new Float32Array(20)
let needsRender = true
let isOrbitActive = false
let inRenderTick = false
let lastRenderMs = 0
let dampingCooldownFrames = 0

function shuffleCopy<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

function drawNextFromBag<T>(bag: T[], source: readonly T[], avoid?: T): T {
  if (bag.length === 0) {
    bag.push(...shuffleCopy(source))
  }
  if (avoid !== undefined && bag.length > 1 && bag[0] === avoid) {
    const swapIdx = bag.findIndex(item => item !== avoid)
    if (swapIdx > 0) {
      const tmp = bag[0]
      bag[0] = bag[swapIdx]
      bag[swapIdx] = tmp
    }
  }
  return bag.shift() ?? source[0]
}

function randomBetweenMs(minMs: number, maxMs: number): number {
  return Math.round(minMs + Math.random() * (maxMs - minMs))
}

function requestRenderFrame() {
  needsRender = true
  syncRenderLoop()
}

let camTween: {
  fromPos: THREEType.Vector3
  toPos: THREEType.Vector3
  fromTarget: THREEType.Vector3
  toTarget: THREEType.Vector3
  startMs: number
  durationMs: number
} | null = null

const CAMERA_PRESET_LABELS: Record<CameraPreset, string> = {
  'three-quarter': '3/4 View',
  front: 'Front',
  side: 'Side',
  rear: 'Rear',
  top: 'Top',
}

const SHELL_MODE_LABELS: Record<ShellMode, string> = {
  full: 'Full Shell',
  xray: 'X-Ray Cutaway',
  core: 'Internals Only',
}

$: currentMeta =
  activeMode === 'lineup'
    ? null
    : activeMode === 'v2' && v2Variant === 'berkowitz'
      ? V2_BERKOWITZ_META
      : ROBOTS[activeMode]
$: effectiveMotionRobot = (
  activeMode === 'lineup'
    ? lineupTarget === 'all'
      ? 'v2'
      : lineupTarget
    : activeMode
) as AnimatableRobotId | null

$: currentMotionLib =
  motionLibVersion >= 0 && effectiveMotionRobot
    ? motionLibCache.get(effectiveMotionRobot) ?? null
    : null

$: allClips = currentMotionLib ? currentMotionLib.clips : []
$: actionCount = allClips.filter(c => c.category === 'actions').length
$: gaitCount = allClips.filter(c => c.category === 'gaits').length
$: emoteCount = allClips.filter(c => c.category === 'emotes').length
$: poseCount = allClips.filter(c => c.category === 'poses').length

$: filteredClips = allClips.filter(clip => {
  if (motionQuery.trim()) {
    const q = motionQuery.trim().toLowerCase()
    return (
      clip.label.toLowerCase().includes(q) ||
      clip.id.toLowerCase().includes(q) ||
      (clip.command && clip.command.toLowerCase().includes(q)) ||
      (clip.prompt && clip.prompt.toLowerCase().includes(q))
    )
  }
  if (motionCategory === 'featured') return clip.featured
  if (motionCategory === 'all') return true
  return clip.category === motionCategory
})

$: activeClipObj = allClips.find(c => c.id === activeClipId) ?? null
$: infoBarModelReadout =
  activeMode === 'lineup'
    ? 'All 3 · 1:1 Scale Lineup (V1 / V2 Rev D / V3)'
    : currentMeta
      ? currentMeta.infoBarModel
      : ROBOTS.v2.infoBarModel
$: infoBarExplodePct = Math.round(Math.max(explodeCurrent, explodeTarget) * 100)
$: infoBarViewReadout = `${SHELL_MODE_LABELS[shellMode]}${
  infoBarExplodePct >= 2 ? ` · Exploded ${infoBarExplodePct}%` : ''
} · ${CAMERA_PRESET_LABELS[activePreset]}`
$: infoBarMotionPrefix =
  activeMode === 'lineup' && activeClipObj
    ? lineupTarget === 'all'
      ? 'ALL 3: '
      : `${lineupTarget.toUpperCase()}: `
    : ''
$: infoBarMotionReadout = activeClipObj
  ? `${infoBarMotionPrefix}${activeClipObj.label}${
      activeClipObj.policy ? ` (${activeClipObj.policy})` : ''
    }${!isPlayingMotion ? ' · Paused' : ''}`
  : infoBarExplodePct >= 2
    ? 'Exploded CAD Assembly Inspection'
    : 'Standing Neutral Pose'
$: canCycleModelsInShowcase = allowModelSwitch && !pageGeneration
$: isShowcaseRunning =
  showcaseEnabled && !showcasePausedForInteraction && !motionOpen
$: isInteractiveCanvas = !isTouchDevice || touchInteractive

function syncControlsMode() {
  if (!THREE || !controls || !canvasEl) return
  const interactive = !isTouchDevice || touchInteractive
  controls.enabled = interactive
  controls.enableZoom = true
  controls.enablePan = true
  controls.enableRotate = true
  controls.screenSpacePanning = true

  if (dragMode === 'pan') {
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    }
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_PAN,
    }
  } else {
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    }
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    }
  }

  canvasEl.style.touchAction = interactive ? 'none' : 'pan-y'
  canvasEl.style.pointerEvents = interactive ? 'auto' : 'none'
}

function onCanvasWheelCapture(e: WheelEvent) {
  // Allow 2-finger trackpad pinch (ctrlKey) and armed viewport wheel zoom;
  // let normal unarmed mouse wheel scroll the page without ever disabling OrbitControls touch zoom.
  if (!wheelZoomArmed && !e.ctrlKey) {
    e.stopImmediatePropagation()
  }
}

function clearShowcaseTimers() {
  if (showcaseTimer) {
    clearTimeout(showcaseTimer)
    showcaseTimer = null
  }
  if (showcaseResumeTimer) {
    clearTimeout(showcaseResumeTimer)
    showcaseResumeTimer = null
  }
}

function noteUserInteraction() {
  showcaseGeneration += 1
  clearShowcaseTimers()
  if (!showcaseEnabled) return
  showcasePausedForInteraction = true
  if (!motionOpen) {
    showcaseResumeTimer = setTimeout(() => {
      showcaseResumeTimer = null
      if (showcaseEnabled && !motionOpen && !isOrbitActive) {
        showcasePausedForInteraction = false
        scheduleShowcaseBeat(1600)
      }
    }, 32000)
  }
}

function scheduleShowcaseBeat(delayMs: number) {
  if (showcaseTimer) {
    clearTimeout(showcaseTimer)
    showcaseTimer = null
  }
  if (
    !showcaseEnabled ||
    showcasePausedForInteraction ||
    motionOpen ||
    !engineReady ||
    !isInViewport ||
    (typeof document !== 'undefined' && document.hidden)
  ) {
    return
  }
  const scheduledGen = showcaseGeneration
  showcaseTimer = setTimeout(() => {
    showcaseTimer = null
    if (scheduledGen !== showcaseGeneration) return
    void runShowcaseBeat(scheduledGen)
  }, delayMs)
}

async function playShowcaseActionForCurrentMode(
  beatGen: number,
): Promise<number> {
  // In 1:1 Lineup, animate one robot at a time (rotating V2 -> V1 -> V3)
  // while the other robots stand calmly in neutral CAD pose with live expressions.
  let primaryRobot: AnimatableRobotId
  if (activeMode === 'lineup') {
    primaryRobot = lineupSoloTurn
    lineupSoloTurn =
      lineupSoloTurn === 'v2' ? 'v1' : lineupSoloTurn === 'v1' ? 'v3' : 'v2'
    lineupTarget = primaryRobot
  } else {
    primaryRobot = activeMode
  }

  try {
    await fetchMotionLibrary(primaryRobot)
  } catch (err) {
    console.error('Showcase motion preload failed:', err)
    return randomBetweenMs(10400, 13600)
  }

  if (beatGen !== showcaseGeneration) return 0

  const lib = motionLibCache.get(primaryRobot)
  if (!lib || lib.clips.length === 0) return randomBetweenMs(10400, 13600)

  const sourcePool =
    primaryRobot === 'v1'
      ? SHOWCASE_CLIPS_V1
      : primaryRobot === 'v3'
        ? SHOWCASE_CLIPS_V3
        : SHOWCASE_CLIPS_V2
  const bag = clipBagByRobot[primaryRobot]
  const nextId = drawNextFromBag(bag, sourcePool, activeClipId)
  const clip =
    lib.clips.find(c => c.id === nextId) ??
    lib.clips.find(c => c.featured) ??
    lib.clips[0]
  if (!clip) return randomBetweenMs(10400, 13600)

  // Keep ambient showcase routines grounded in place with local foot-anchor weight shift
  inPlaceMode = true

  activeClipId = clip.id
  loopMotion = true
  playbackTimeSec = 0
  activeClipDurationSec = clip.duration
  playbackSpeed = 1
  isPlayingMotion = true
  poseSettleRemainingSec = 0.75
  lastTickMs = performance.now()

  if (!userPausedOrbit && controls) {
    autoRotate = true
    controls.autoRotate = true
    controls.autoRotateSpeed = activeMode === 'lineup' ? 0.4 : 0.48
  }

  updateSceneMotionPose(0, 0, false)
  requestRenderFrame()
  return randomBetweenMs(11500, 16500)
}

function startExplodeTween(to: number, durationMs: number) {
  explodeTarget = to
  explodeTween = {
    from: explodeCurrent,
    to,
    startMs: performance.now(),
    durationMs,
  }
  if (camera && controls && THREE) {
    const base = computeCameraFraming(activeMode, activePreset)
    if (base) {
      if (to > 0.5) {
        const offset = base.pos.clone().sub(base.target).multiplyScalar(1.58)
        const liftTarget = base.target.clone()
        liftTarget.y += activeMode === 'v3' ? 0.065 : 0.038
        camTween = {
          fromPos: camera.position.clone(),
          toPos: liftTarget.clone().add(offset),
          fromTarget: controls.target.clone(),
          toTarget: liftTarget,
          startMs: performance.now(),
          durationMs: Math.min(1100, durationMs),
        }
      } else {
        camTween = {
          fromPos: camera.position.clone(),
          toPos: base.pos,
          fromTarget: controls.target.clone(),
          toTarget: base.target,
          startMs: performance.now(),
          durationMs: Math.min(950, durationMs),
        }
      }
    }
  }
  requestRenderFrame()
}

async function runShowcaseBeat(beatGen: number) {
  if (
    beatGen !== showcaseGeneration ||
    !showcaseEnabled ||
    showcasePausedForInteraction ||
    motionOpen ||
    !engineReady ||
    !isInViewport ||
    document.hidden
  ) {
    return
  }

  // 1. Always reassemble smoothly after an Explode showcase beat before moving on
  if (explodeTarget > 0.05 || explodeCurrent > 0.05) {
    startExplodeTween(0, 2200)
    await new Promise(resolve => setTimeout(resolve, 2300))
    if (beatGen !== showcaseGeneration) return
  }

  showcaseBeatCount += 1

  // 2. Periodically switch between V1, V2, V3, and 1:1 Lineup (when allowed)
  showcaseModelBeatsLeft -= 1
  if (canCycleModelsInShowcase && showcaseModelBeatsLeft <= 0) {
    const nextModel = drawNextFromBag(modelBag, ALL_SHOWCASE_MODELS, activeMode)
    showcaseModelBeatsLeft = randomBetweenMs(3, 4)
    shellMode = 'full'
    await activateModeInternal(nextModel, false)
    if (beatGen !== showcaseGeneration) return
  }

  // 3. Choose cutaway / inspection state (Full Shell, X-Ray, Bare Core, or Explode)
  const nextInspection: ShowcaseInspectionState =
    showcaseBeatCount <= 2
      ? 'full'
      : drawNextFromBag(
          viewBagAnimatable,
          ['full', 'full', 'full', 'xray', 'core', 'explode'] as const,
          explodeTarget > 0.05 ? 'explode' : shellMode,
        )

  if (nextInspection === 'explode') {
    resetPose()
    setShellModeInternal(Math.random() < 0.35 ? 'xray' : 'full')
    if (!userPausedOrbit && controls) {
      autoRotate = true
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.45
    }
    if (Math.random() < 0.4) {
      moveToPreset(Math.random() < 0.5 ? 'three-quarter' : 'top')
    }
    startExplodeTween(1, 2800)
    scheduleShowcaseBeat(10800)
    return
  }

  setShellModeInternal(nextInspection)

  // Occasional subtle camera angle glide while keeping gentle orbit active
  if (activeMode === 'v3' || Math.random() < 0.28) {
    const camChoices: readonly CameraPreset[] =
      nextInspection === 'core'
        ? ['three-quarter', 'side', 'top']
        : ['three-quarter', 'three-quarter', 'front', 'side']
    const nextPreset = camChoices[Math.floor(Math.random() * camChoices.length)]
    if (nextPreset !== activePreset) {
      moveToPreset(nextPreset)
    }
  } else if (activePreset !== 'three-quarter' && Math.random() < 0.65) {
    moveToPreset('three-quarter')
  }

  const holdMs = await playShowcaseActionForCurrentMode(beatGen)
  if (beatGen !== showcaseGeneration) return
  scheduleShowcaseBeat(holdMs || 12800)
}

function toggleShowcase() {
  showcaseGeneration += 1
  clearShowcaseTimers()
  showcaseEnabled = !showcaseEnabled
  showcasePausedForInteraction = false
  if (showcaseEnabled) {
    if (motionOpen) motionOpen = false
    if (!userPausedOrbit && controls) {
      autoRotate = true
      controls.autoRotate = true
    }
    void runShowcaseBeat(showcaseGeneration)
  }
  requestRenderFrame()
}

async function ensureEngine() {
  if (engineReady) return
  if (engineInitPromise) return engineInitPromise

  engineInitPromise = (async () => {
    if (!canvasEl || !stageEl) return
    loadProgressText = 'Loading Three.js WebGL engine…'

    const [threeMod, { GLTFLoader }, { OrbitControls }, { MeshoptDecoder }] =
      await Promise.all([
        import('three'),
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/controls/OrbitControls.js'),
        import('three/examples/jsm/libs/meshopt_decoder.module.js'),
      ])

    if (!canvasEl || !stageEl) return
    THREE = threeMod

    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      antialias: true,
      alpha: false,
      powerPreference: 'default',
    })
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isTouchDevice ? 1.25 : 1.5),
    )
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.shadowMap.enabled = false

    scene = new THREE.Scene()
    stageBgBaseColor = new THREE.Color('#090f15')
    explodeVoidColor = new THREE.Color('#d6dee6')
    scene.background = stageBgBaseColor.clone()
    scene.fog = new THREE.Fog('#090f15', 2.8, 10.8)

    const pmrem = new THREE.PMREMGenerator(renderer)
    const factoryEnv = buildFactoryEnvironmentScene(THREE)
    envRT = pmrem.fromScene(factoryEnv, 0.04)
    scene.environment = envRT.texture
    scene.environmentIntensity = stageEnvBaseIntensity
    factoryEnv.traverse(obj => {
      const m = obj as THREEType.Mesh
      if (m.isMesh) {
        m.geometry?.dispose?.()
        ;(m.material as THREEType.Material)?.dispose?.()
      }
    })
    pmrem.dispose()

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x0b121a, 0.72)
    hemiLight.layers.enableAll()
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight(0xfff6eb, 1.5)
    keyLight.position.set(1.1, 1.85, 1.2)
    keyLight.layers.enableAll()
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.6)
    fillLight.position.set(-1.3, 0.85, 0.75)
    fillLight.layers.enableAll()
    scene.add(fillLight)

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.85)
    rimLight.position.set(-0.3, 1.05, -1.45)
    rimLight.layers.enableAll()
    scene.add(rimLight)

    contactShadowTex = createContactShadowTexture(THREE)
    if (contactShadowTex) {
      contactShadowGeo = new THREE.PlaneGeometry(1, 1)
      contactShadowGeo.rotateX(-Math.PI / 2)
      contactShadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
      })
    }
    robotFaces = createRobotFaceSuite(THREE, requestRenderFrame)

    stageGroup = buildFactoryBayStage(THREE)
    assignStageLayers(stageGroup)
    scene.add(stageGroup)

    modelGroup = new THREE.Group()
    modelGroup.name = 'ActiveRobots'
    scene.add(modelGroup)

    const rect = stageEl.getBoundingClientRect()
    const w = Math.max(240, Math.floor(rect.width))
    const h = Math.max(240, Math.floor(rect.height))
    camera = new THREE.PerspectiveCamera(32, w / h, 0.01, 28)
    camera.position.set(0.28, 0.14, 0.36)
    renderer.setSize(w, h, false)
    const dpr = renderer.getPixelRatio()
    stageBokeh = createStageBokehCompositor(
      THREE,
      renderer,
      Math.round(w * dpr),
      Math.round(h * dpr),
      isTouchDevice,
    )

    // Register capture-phase wheel guard BEFORE OrbitControls so unarmed mouse-wheel scrolls
    // pass straight to the page while OrbitControls.enableZoom stays true for touch & pinch.
    canvasEl.addEventListener('wheel', onCanvasWheelCapture, {
      capture: true,
      passive: true,
    })

    const orbit = new OrbitControls(camera, canvasEl)
    orbit.enableDamping = true
    orbit.dampingFactor = 0.06
    orbit.enableZoom = true
    orbit.enablePan = true
    orbit.screenSpacePanning = true
    orbit.zoomSpeed = 0.95
    orbit.panSpeed = 0.85
    orbit.minDistance = 0.09
    orbit.maxDistance = 4.2
    orbit.minPolarAngle = 0.02
    orbit.maxPolarAngle = Math.PI - 0.05
    orbit.autoRotate = autoRotate
    orbit.autoRotateSpeed = 0.6
    orbit.target.set(0, 0.08, 0)
    orbit.addEventListener('start', () => {
      isOrbitActive = true
      dampingCooldownFrames = 24
      camTween = null
      noteUserInteraction()
      if (idleResumeTimer) {
        clearTimeout(idleResumeTimer)
        idleResumeTimer = null
      }
      if (orbit.autoRotate) {
        orbit.autoRotate = false
        autoRotate = false
      }
      requestRenderFrame()
    })
    orbit.addEventListener('change', () => {
      if (inRenderTick) return
      dampingCooldownFrames = Math.max(dampingCooldownFrames, 12)
      requestRenderFrame()
    })
    orbit.addEventListener('end', () => {
      isOrbitActive = false
      dampingCooldownFrames = 28
      requestRenderFrame()
      if (userPausedOrbit) return
      if (idleResumeTimer) clearTimeout(idleResumeTimer)
      idleResumeTimer = setTimeout(() => {
        if (!userPausedOrbit && controls) {
          autoRotate = true
          controls.autoRotate = true
          requestRenderFrame()
        }
      }, 6000)
    })
    controls = orbit
    syncControlsMode()

    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    gltfLoaderInstance = loader

    let prevAspectBucket = w < h * 1.35 ? 'narrow' : 'wide'
    resizeObserver = new ResizeObserver(entries => {
      const entry = entries[0]
      if (!entry || !renderer || !camera) return
      const rw = Math.max(220, Math.floor(entry.contentRect.width))
      const rh = Math.max(220, Math.floor(entry.contentRect.height))
      camera.aspect = rw / rh
      camera.updateProjectionMatrix()
      renderer.setSize(rw, rh, false)
      const nextDpr = renderer.getPixelRatio()
      stageBokeh?.setSize(
        Math.round(rw * nextDpr),
        Math.round(rh * nextDpr),
        isTouchDevice,
      )
      requestRenderFrame()
      const nextBucket = rw < rh * 1.35 ? 'narrow' : 'wide'
      if (nextBucket !== prevAspectBucket && !isOrbitActive) {
        prevAspectBucket = nextBucket
        moveToPreset(activePreset, true)
      }
    })
    resizeObserver.observe(stageEl)

    engineReady = true
    syncRenderLoop()
  })()

  return engineInitPromise
}

async function fetchRobotTemplate(
  key: RobotTemplateKey,
): Promise<THREEType.Group> {
  const cached = modelTemplateCache.get(key)
  if (cached) return cached

  const existing = modelInflight.get(key)
  if (existing) return existing

  const promise = (async () => {
    const assetUrl = url(TEMPLATE_GLB_PATHS[key])
    const resourcePath = assetUrl.slice(0, assetUrl.lastIndexOf('/') + 1)
    const [rawBuffer] = await Promise.all([
      fetch(assetUrl, { credentials: 'same-origin' }).then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status} for ${assetUrl}`)
        return res.arrayBuffer()
      }),
      ensureEngine(),
    ])
    if (!gltfLoaderInstance) throw new Error('3D loader unavailable')
    const gltf = await gltfLoaderInstance.parseAsync(rawBuffer, resourcePath)
    modelTemplateCache.set(key, gltf.scene)
    modelInflight.delete(key)
    return gltf.scene
  })().catch(err => {
    modelInflight.delete(key)
    throw err
  })

  modelInflight.set(key, promise)
  return promise
}

async function fetchMotionLibrary(
  id: AnimatableRobotId,
): Promise<MotionLibraryPayload> {
  const cached = motionLibCache.get(id)
  if (cached) return cached

  const existing = motionLibInflight.get(id)
  if (existing) return existing

  const pathStr = ROBOTS[id].motionPath
  if (!pathStr) throw new Error(`No motion library for ${id}`)

  const promise = (async () => {
    const res = await fetch(url(pathStr))
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const payload = (await res.json()) as MotionLibraryPayload
    motionLibCache.set(id, payload)
    motionLibInflight.delete(id)
    motionLibVersion += 1
    return payload
  })().catch(err => {
    motionLibInflight.delete(id)
    throw err
  })

  motionLibInflight.set(id, promise)
  return promise
}

function decodeClipInt16(clip: MotionClip): Int16Array {
  if (clip.decoded) return clip.decoded
  const bin = atob(clip.data)
  const byteLen = bin.length
  const bytes = new Uint8Array(byteLen)
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  const view = new DataView(bytes.buffer)
  const count = byteLen >> 1
  const out = new Int16Array(count)
  for (let i = 0; i < count; i++) {
    out[i] = view.getInt16(i * 2, true)
  }
  clip.decoded = out
  return out
}

function isExteriorMesh(obj: THREEType.Object3D): boolean {
  if (!(obj as THREEType.Mesh).isMesh) return false
  if (obj.name.startsWith('Ext_') || obj.name.startsWith('ExteriorShell'))
    return true
  let cur = obj.parent
  while (cur) {
    if (cur.name === 'ExteriorShell') return true
    cur = cur.parent
  }
  return false
}

function extractNodeBottomProbes(
  T: typeof THREEType,
  instance: THREEType.Group,
  invInstMat: THREEType.Matrix4,
  targetNode: THREEType.Object3D,
  bandMeters: number,
  directChildrenOnly = false,
): SoleProbe[] {
  const meshes: THREEType.Mesh[] = []
  if (directChildrenOnly) {
    for (const ch of targetNode.children) {
      const m = ch as THREEType.Mesh
      if (m.isMesh && !m.userData.isContactShadow && m.geometry) {
        meshes.push(m)
      }
    }
  } else {
    targetNode.traverse(obj => {
      const m = obj as THREEType.Mesh
      if (m.isMesh && !m.userData.isContactShadow && m.geometry) {
        meshes.push(m)
      }
    })
  }
  if (meshes.length === 0) return []

  const relMat = new T.Matrix4()
  let minY = Number.POSITIVE_INFINITY

  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position')
    if (!pos) continue
    relMat.multiplyMatrices(invInstMat, m.matrixWorld)
    const e = relMat.elements
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const iy = e[1] * vx + e[5] * vy + e[9] * vz + e[13]
      if (iy < minY) minY = iy
    }
  }
  if (!Number.isFinite(minY)) return []

  const ceilingY = minY + bandMeters
  let bestLow: [number, number, number] | null = null
  let bestMinX: [number, number, number] | null = null
  let bestMaxX: [number, number, number] | null = null
  let bestMinZ: [number, number, number] | null = null
  let bestMaxZ: [number, number, number] | null = null

  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position')
    if (!pos) continue
    relMat.multiplyMatrices(invInstMat, m.matrixWorld)
    const e = relMat.elements
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i)
      const vy = pos.getY(i)
      const vz = pos.getZ(i)
      const iy = e[1] * vx + e[5] * vy + e[9] * vz + e[13]
      if (iy > ceilingY) continue
      const ix = e[0] * vx + e[4] * vy + e[8] * vz + e[12]
      const iz = e[2] * vx + e[6] * vy + e[10] * vz + e[14]
      if (!bestLow || iy < bestLow[1]) bestLow = [ix, iy, iz]
      if (!bestMinX || ix < bestMinX[0]) bestMinX = [ix, iy, iz]
      if (!bestMaxX || ix > bestMaxX[0]) bestMaxX = [ix, iy, iz]
      if (!bestMinZ || iz < bestMinZ[2]) bestMinZ = [ix, iy, iz]
      if (!bestMaxZ || iz > bestMaxZ[2]) bestMaxZ = [ix, iy, iz]
    }
  }

  const candidates = [bestLow, bestMinX, bestMaxX, bestMinZ, bestMaxZ].filter(
    (pt): pt is [number, number, number] => pt !== null,
  )
  const instToTarget = targetNode.matrixWorld
    .clone()
    .invert()
    .multiply(instance.matrixWorld)
  const te = instToTarget.elements
  const probes: SoleProbe[] = []

  for (const [ix, iy, iz] of candidates) {
    const lx = te[0] * ix + te[4] * iy + te[8] * iz + te[12]
    const ly = te[1] * ix + te[5] * iy + te[9] * iz + te[13]
    const lz = te[2] * ix + te[6] * iy + te[10] * iz + te[14]
    const dup = probes.some(
      p => Math.hypot(p.x - lx, p.y - ly, p.z - lz) < 0.0015,
    )
    if (!dup) {
      probes.push({ node: targetNode, x: lx, y: ly, z: lz })
    }
  }
  return probes
}

function bindRobotRig(
  instance: THREEType.Group,
  id: RobotId,
  templateKey?: RobotTemplateKey,
): RobotRig | null {
  if (!THREE) return null
  const T = THREE
  instance.updateMatrixWorld(true)
  const invInstMat = instance.matrixWorld.clone().invert()

  if (id === 'v3') {
    const root = instance.getObjectByName('V3_RobotRoot')
    if (!root) return null
    const legs: V3LegRig[] = []
    const soleProbes: SoleProbe[] = []
    for (const def of V3_LEG_DEFS) {
      const shoulder = instance.getObjectByName(`V3_${def.cadLeg}_Shoulder`)
      const carrier = instance.getObjectByName(`V3_${def.cadLeg}_Carrier`)
      const crank = instance.getObjectByName(`V3_${def.cadLeg}_Crank`)
      const knee = instance.getObjectByName(`V3_${def.cadLeg}_Knee`)
      const rod = instance.getObjectByName(`V3_${def.cadLeg}_Rod`)
      if (!shoulder || !carrier || !crank || !knee || !rod) return null
      const ankle =
        instance.getObjectByName(`V3_${def.cadLeg}_Ankle`) ?? undefined
      const ankleS1 =
        instance.getObjectByName(`V3_${def.cadLeg}_AnkleS1`) ?? undefined
      const ankleIdler =
        instance.getObjectByName(`V3_${def.cadLeg}_AnkleIdler`) ?? undefined
      const ankleK2 =
        instance.getObjectByName(`V3_${def.cadLeg}_AnkleK2`) ?? undefined
      const sol0 = solveV3FourBar(def.ox, def.oz, def.cx, def.cz, V3_A0, V3_T0)
      legs.push({
        shoulder,
        carrier,
        crank,
        knee,
        rod,
        ankle,
        ankleS1,
        ankleIdler,
        ankleK2,
        restKneePos: knee.position.clone(),
        restRodPos: rod.position.clone(),
        chBase: 6 + def.jointBase,
        rollSign: def.rollSign,
        ox: def.ox,
        oz: def.oz,
        cx: def.cx,
        cz: def.cz,
        dx0: sol0.dx,
        dz0: sol0.dz,
        px0: sol0.px,
        pz0: sol0.pz,
        beta0: sol0.beta,
        gamma0: sol0.gamma,
      })
      soleProbes.push(
        ...extractNodeBottomProbes(
          T,
          instance,
          invInstMat,
          ankle ?? knee,
          0.008,
          false,
        ),
      )
    }
    soleProbes.push(
      ...extractNodeBottomProbes(T, instance, invInstMat, root, 0.006, true),
    )
    return {
      kind: 'v3',
      root,
      restRootPos: root.position.clone(),
      legs,
      soleProbes,
    }
  }

  const root = instance.getObjectByName('RobotRoot')
  if (!root) return null

  if (id === 'v1') {
    const specs: Record<
      'FL' | 'FR' | 'RL' | 'RR',
      [number, number, number, number]
    > = {
      FL: [45, 0, 45, -1],
      FR: [135, 180, -45, 1],
      RL: [135, 180, 135, 1],
      RR: [45, 0, -135, -1],
    }
    const legs = {} as Record<'FL' | 'FR' | 'RL' | 'RR', V1LegRig>
    const soleProbes: SoleProbe[] = []
    for (const leg of ['FL', 'FR', 'RL', 'RR'] as const) {
      const hip = instance.getObjectByName(`${leg}_Hip`)
      const knee = instance.getObjectByName(`${leg}_Knee`)
      if (!hip || !knee) return null
      const [standHip, standKnee, rzStand, kneeSign] = specs[leg]
      const rzRad = rzStand * DEG2RAD
      legs[leg] = {
        hip,
        knee,
        standHip,
        standKnee,
        kneeSign,
        kneeAxis: new T.Vector3(Math.cos(rzRad), 0, -Math.sin(rzRad)),
      }
      soleProbes.push(
        ...extractNodeBottomProbes(T, instance, invInstMat, knee, 0.006, false),
      )
    }
    soleProbes.push(
      ...extractNodeBottomProbes(T, instance, invInstMat, root, 0.005, true),
    )
    return {
      kind: 'v1',
      root,
      restRootPos: root.position.clone(),
      legs,
      soleProbes,
    }
  }

  const legs = {} as Record<'FL' | 'FR' | 'RL' | 'RR', V2LegRig>
  const soleProbes: SoleProbe[] = []
  for (const leg of ['FL', 'FR', 'RL', 'RR'] as const) {
    const shoulder = instance.getObjectByName(`${leg}_Shoulder`)
    const primary = instance.getObjectByName(`${leg}_Primary`)
    const input = instance.getObjectByName(`${leg}_Input`)
    const rod = instance.getObjectByName(`${leg}_Rod`)
    const foot = instance.getObjectByName(`${leg}_Foot`)
    if (!shoulder || !primary || !input || !rod || !foot) return null
    legs[leg] = {
      shoulder,
      primary,
      input,
      rod,
      foot,
      restRodPos: rod.position.clone(),
      restFootPos: foot.position.clone(),
      rollSign: leg === 'FL' || leg === 'RL' ? -1 : 1,
    }
    soleProbes.push(
      ...extractNodeBottomProbes(T, instance, invInstMat, foot, 0.007, false),
    )
  }
  soleProbes.push(
    ...extractNodeBottomProbes(T, instance, invInstMat, root, 0.006, true),
  )
  return {
    kind: 'v2',
    linkage: templateKey === 'v2_berkowitz' ? 'original55' : 'studya',
    root,
    restRootPos: root.position.clone(),
    legs,
    soleProbes,
  }
}

function wrapAnglePi(rad: number): number {
  return Math.atan2(Math.sin(rad), Math.cos(rad))
}

function softClampMeters(val: number, limit: number): number {
  if (limit <= 0) return 0
  return limit * Math.tanh(val / limit)
}

function fillNeutralJoints(rig: RobotRig, out: Float32Array) {
  if (rig.kind === 'v1') {
    const keys = ['FL', 'FR', 'RL', 'RR'] as const
    for (let i = 0; i < 4; i++) {
      const l = rig.legs[keys[i]]
      out[i * 2] = l.standHip
      out[i * 2 + 1] = l.standKnee
    }
  } else {
    out.fill(0)
  }
}

function createRigPoseState(T: typeof THREEType, rig: RobotRig): RigPoseState {
  const jointCount = rig.kind === 'v1' ? 8 : 12
  const curJoints = new Float32Array(jointCount)
  const snapJoints = new Float32Array(jointCount)
  const rawJoints = new Float32Array(jointCount)
  const blendedJoints = new Float32Array(jointCount)
  fillNeutralJoints(rig, curJoints)
  snapJoints.set(curJoints)
  rawJoints.set(curJoints)
  blendedJoints.set(curJoints)
  return {
    initialized: false,
    activeKey: '__neutral__',
    prevLocalT: 0,
    yawCarry: 0,
    carryX: 0,
    carryZ: 0,
    curTx: 0,
    curTy: 0,
    curTz: 0,
    curQuat: new T.Quaternion(),
    curJoints,
    blendElapsed: 0,
    blendDuration: 0,
    snapTx: 0,
    snapTy: 0,
    snapTz: 0,
    snapQuat: new T.Quaternion(),
    snapJoints,
    rawQuat: new T.Quaternion(),
    blendedQuat: new T.Quaternion(),
    rawJoints,
    blendedJoints,
    tmpEuler: new T.Euler(0, 0, 0, 'YXZ'),
  }
}

let groundInvInstScratch: THREEType.Matrix4 | null = null
let groundRelNodeScratch: THREEType.Matrix4 | null = null

function pinRigSolesToFloor(instance: THREEType.Object3D, rig: RobotRig) {
  if (!THREE || rig.soleProbes.length === 0) return
  const pinWeight = Math.max(0, 1 - explodeCurrent * 8)
  if (pinWeight <= 0.001) return

  if (!groundInvInstScratch) groundInvInstScratch = new THREE.Matrix4()
  if (!groundRelNodeScratch) groundRelNodeScratch = new THREE.Matrix4()

  instance.updateMatrixWorld(true)
  groundInvInstScratch.copy(instance.matrixWorld).invert()

  let minY = Number.POSITIVE_INFINITY
  let cachedNode: THREEType.Object3D | null = null

  for (const probe of rig.soleProbes) {
    if (probe.node !== cachedNode) {
      cachedNode = probe.node
      groundRelNodeScratch.multiplyMatrices(
        groundInvInstScratch,
        cachedNode.matrixWorld,
      )
    }
    const e = groundRelNodeScratch.elements
    const iy = e[1] * probe.x + e[5] * probe.y + e[9] * probe.z + e[13]
    if (iy < minY) minY = iy
  }

  if (Number.isFinite(minY)) {
    rig.root.position.y -= minY * pinWeight
  }
}

function resetRigToNeutral(
  rig: RobotRig | null | undefined,
  instance?: THREEType.Object3D,
) {
  if (!rig) return
  rig.root.position.copy(rig.restRootPos)
  rig.root.quaternion.identity()
  if (rig.kind === 'v1') {
    for (const leg of ['FL', 'FR', 'RL', 'RR'] as const) {
      rig.legs[leg].hip.quaternion.identity()
      rig.legs[leg].knee.quaternion.identity()
    }
  } else if (rig.kind === 'v3') {
    for (const l of rig.legs) {
      l.shoulder.quaternion.identity()
      l.carrier.quaternion.identity()
      l.crank.quaternion.identity()
      l.rod.position.copy(l.restRodPos)
      l.rod.quaternion.identity()
      l.knee.position.copy(l.restKneePos)
      l.knee.quaternion.identity()
      l.ankle?.quaternion.identity()
      l.ankleS1?.quaternion.identity()
      l.ankleIdler?.quaternion.identity()
      l.ankleK2?.quaternion.identity()
    }
  } else {
    for (const leg of ['FL', 'FR', 'RL', 'RR'] as const) {
      const l = rig.legs[leg]
      l.shoulder.quaternion.identity()
      l.primary.quaternion.identity()
      l.input.quaternion.identity()
      l.rod.position.copy(l.restRodPos)
      l.rod.quaternion.identity()
      l.foot.position.copy(l.restFootPos)
      l.foot.quaternion.identity()
    }
  }
  if (instance) {
    pinRigSolesToFloor(instance, rig)
    const shadow = instance.userData.contactShadowMesh as
      | THREEType.Mesh
      | undefined
    if (shadow) {
      shadow.position.x = 0
      shadow.position.z = 0
    }
    const ps = instance.userData.poseState as RigPoseState | undefined
    if (ps) {
      ps.initialized = true
      ps.activeKey = '__neutral__'
      ps.prevLocalT = 0
      ps.yawCarry = 0
      ps.carryX = 0
      ps.carryZ = 0
      ps.curTx = 0
      ps.curTy = 0
      ps.curTz = 0
      ps.curQuat.identity()
      fillNeutralJoints(rig, ps.curJoints)
      ps.blendElapsed = 0
      ps.blendDuration = 0
    }
  }
}

function sampleClipAtTime(
  clip: MotionClip,
  stride: number,
  sampleFps: number,
  tSec: number,
  out: Float32Array,
) {
  const arr = decodeClipInt16(clip)
  const maxIdx = Math.max(0, clip.frames - 1)
  const fExact = Math.max(0, Math.min(maxIdx, tSec * sampleFps))
  const i0 = Math.min(maxIdx, Math.floor(fExact))
  const i1 = Math.min(maxIdx, i0 + 1)
  const frac = fExact - i0
  const base0 = i0 * stride
  const base1 = i1 * stride
  for (let c = 0; c < stride; c++) {
    const v0 = arr[base0 + c] ?? 0
    const v1 = arr[base1 + c] ?? v0
    out[c] = v0 + (v1 - v0) * frac
  }
}

function applyRigKinematicsAndGroundPin(
  instance: THREEType.Object3D,
  rig: RobotRig,
  tx: number,
  ty: number,
  tz: number,
  quat: THREEType.Quaternion,
  joints: Float32Array,
) {
  rig.root.position.set(
    rig.restRootPos.x + tx,
    rig.restRootPos.y + ty,
    rig.restRootPos.z + tz,
  )
  rig.root.quaternion.copy(quat)

  if (rig.kind === 'v1') {
    const keys = ['FL', 'FR', 'RL', 'RR'] as const
    for (let i = 0; i < 4; i++) {
      const leg = rig.legs[keys[i]]
      const hipDeg = joints[i * 2]
      const kneeDeg = joints[i * 2 + 1]
      leg.hip.rotation.set(0, (hipDeg - leg.standHip) * DEG2RAD, 0)
      leg.knee.quaternion.setFromAxisAngle(
        leg.kneeAxis,
        leg.kneeSign * (kneeDeg - leg.standKnee) * DEG2RAD,
      )
    }
  } else if (rig.kind === 'v3') {
    for (let i = 0; i < rig.legs.length; i++) {
      const leg = rig.legs[i]
      const base = i * 3
      const hDeg = joints[base]
      const aDeg = joints[base + 1]
      const tDeg = joints[base + 2]

      leg.shoulder.rotation.set(0, 0, leg.rollSign * hDeg * DEG2RAD)
      const a = V3_A0 + aDeg * DEG2RAD
      const t = V3_T0 + tDeg * DEG2RAD
      const sol = solveV3FourBar(leg.ox, leg.oz, leg.cx, leg.cz, a, t)

      leg.carrier.rotation.set(-(a - V3_A0), 0, 0)
      leg.crank.rotation.set(-(t - V3_T0), 0, 0)
      leg.rod.position.set(
        leg.restRodPos.x,
        leg.restRodPos.y + 0.001 * (sol.pz - leg.pz0),
        leg.restRodPos.z + 0.001 * (sol.px - leg.px0),
      )
      leg.rod.rotation.set(-(sol.gamma - leg.gamma0), 0, 0)
      const kneePitchDelta = sol.beta - leg.beta0
      leg.knee.position.set(
        leg.restKneePos.x,
        leg.restKneePos.y + 0.001 * (sol.dz - leg.dz0),
        leg.restKneePos.z + 0.001 * (sol.dx - leg.dx0),
      )
      leg.knee.rotation.set(-kneePitchDelta, 0, 0)
      if (leg.ankle) {
        const anklePitch = Math.max(
          -V3_ANKLE_LIMIT_RAD,
          Math.min(V3_ANKLE_LIMIT_RAD, kneePitchDelta),
        )
        leg.ankle.rotation.set(anklePitch, 0, 0)
      }
      if (leg.ankleS1) {
        leg.ankleS1.rotation.set(-(a - V3_A0), 0, 0)
      }
      if (leg.ankleIdler) {
        leg.ankleIdler.rotation.set(kneePitchDelta, 0, 0)
      }
      if (leg.ankleK2) {
        leg.ankleK2.rotation.set(-kneePitchDelta, 0, 0)
      }
    }
  } else {
    const isOrig55 = rig.linkage === 'original55'
    const a0 = isOrig55 ? BERK_A0 : V2_A0
    const t0 = isOrig55 ? BERK_T0 : V2_T0
    const lCar = isOrig55 ? 35 : 28
    const lCrk = isOrig55 ? 20 : 16
    const lPk = isOrig55 ? 28 : 37
    const lPk2 = lPk * lPk
    const lPk2MinusRod2 = isOrig55 ? 784 - 1444 : 1369 - 961
    const dx0 = isOrig55 ? BERK_DX0 : V2_DX0
    const dz0 = isOrig55 ? BERK_DZ0 : V2_DZ0
    const px0 = isOrig55 ? BERK_PX0 : V2_PX0
    const pz0 = isOrig55 ? BERK_PZ0 : V2_PZ0
    const beta0 = isOrig55 ? BERK_BETA0 : V2_BETA0
    const phi0 = isOrig55 ? BERK_PHI0 : V2_PHI0

    const keys = ['FL', 'FR', 'RL', 'RR'] as const
    for (let i = 0; i < 4; i++) {
      const leg = rig.legs[keys[i]]
      const base = i * 3
      const hDeg = joints[base]
      const aDeg = joints[base + 1]
      const tDeg = joints[base + 2]

      leg.shoulder.rotation.set(0, 0, leg.rollSign * hDeg * DEG2RAD)

      const a = a0 + aDeg * DEG2RAD
      const t = t0 + tDeg * DEG2RAD
      const dx = 62.58781342006688 + lCar * Math.cos(a)
      const dz = 69.71182170125783 + lCar * Math.sin(a)
      const px = 50.08774121717073 + lCrk * Math.cos(t)
      const pz = 81.2118481681196 + lCrk * Math.sin(t)
      const wx = px - dx
      const wz = pz - dz
      const d = Math.max(1e-9, Math.hypot(wx, wz))
      const along = Math.min(
        lPk,
        Math.max(-lPk, (lPk2MinusRod2 + d * d) / (2 * d)),
      )
      const height = Math.sqrt(Math.max(0, lPk2 - along * along))
      const ex = dx + (along * wx - height * wz) / d
      const ez = dz + (along * wz + height * wx) / d
      const beta = Math.atan2(ez - dz, ex - dx)
      const phi = Math.atan2(ez - pz, ex - px)

      leg.primary.rotation.set(-(a - a0), 0, 0)
      leg.input.rotation.set(-(t - t0), 0, 0)
      leg.rod.position.set(
        leg.restRodPos.x,
        leg.restRodPos.y + 0.001 * (pz - pz0),
        leg.restRodPos.z + 0.001 * (px - px0),
      )
      leg.rod.rotation.set(-(phi - phi0), 0, 0)
      leg.foot.position.set(
        leg.restFootPos.x,
        leg.restFootPos.y + 0.001 * (dz - dz0),
        leg.restFootPos.z + 0.001 * (dx - dx0),
      )
      leg.foot.rotation.set(-(beta - beta0), 0, 0)
    }
  }

  pinRigSolesToFloor(instance, rig)

  const shadowMesh = instance.userData.contactShadowMesh as
    | THREEType.Mesh
    | undefined
  if (shadowMesh) {
    shadowMesh.position.x = tx
    shadowMesh.position.z = tz
  }
}

function stepRobotInstancePose(
  instance: THREEType.Object3D,
  rig: RobotRig,
  clip: MotionClip | null,
  lib: MotionLibraryPayload | null,
  tSec: number,
  dt: number,
  isLineup: boolean,
  immediate: boolean,
) {
  if (!THREE) return
  let state = instance.userData.poseState as RigPoseState | undefined
  if (!state) {
    state = createRigPoseState(THREE, rig)
    instance.userData.poseState = state
  }

  const nextKey = clip && lib ? clip.id : '__neutral__'
  const localT =
    clip && lib
      ? loopMotion && clip.duration > 0
        ? tSec % clip.duration
        : Math.min(tSec, clip.duration)
      : 0

  if (!state.initialized || immediate) {
    state.activeKey = nextKey
    state.prevLocalT = localT
    state.yawCarry = 0
    state.carryX = 0
    state.carryZ = 0
    state.blendElapsed = 0
    state.blendDuration = 0
  } else if (nextKey !== state.activeKey) {
    state.snapTx = state.curTx
    state.snapTy = state.curTy
    state.snapTz = state.curTz
    state.snapQuat.copy(state.curQuat)
    state.snapJoints.set(state.curJoints)
    state.activeKey = nextKey
    state.prevLocalT = localT
    state.yawCarry = 0
    state.carryX = 0
    state.carryZ = 0
    state.blendElapsed = 0
    state.blendDuration = nextKey === '__neutral__' ? 0.52 : 0.42
  } else if (
    clip &&
    lib &&
    loopMotion &&
    localT < state.prevLocalT - Math.min(0.3, clip.duration * 0.35)
  ) {
    state.snapTx = state.curTx
    state.snapTy = state.curTy
    state.snapTz = state.curTz
    state.snapQuat.copy(state.curQuat)
    state.snapJoints.set(state.curJoints)

    const arr = decodeClipInt16(clip)
    const stride = lib.stride
    const lastBase = Math.max(0, clip.frames - 1) * stride
    const yaw0 = (arr[5] ?? 0) * 0.001
    const yawEnd = (arr[lastBase + 5] ?? 0) * 0.001
    const oldYaw = state.yawCarry
    state.yawCarry = wrapAnglePi(oldYaw + (yawEnd - yaw0))

    if (TRAVEL_GAIT_IDS.has(clip.id) && !inPlaceMode) {
      const dxStep = ((arr[lastBase] ?? 0) - (arr[0] ?? 0)) * 0.0002
      const dyStep = ((arr[lastBase + 1] ?? 0) - (arr[1] ?? 0)) * 0.0002
      const cy = Math.cos(oldYaw)
      const sy = Math.sin(oldYaw)
      const rxStep = dyStep * cy + dxStep * sy
      const rzStep = -dyStep * sy + dxStep * cy
      const nextCX = state.carryX + rxStep
      const nextCZ = state.carryZ + rzStep
      const halfX = isLineup ? 0.09 : 0.54
      const halfZ = isLineup ? 0.35 : 0.54
      if (Math.abs(nextCX) > halfX || Math.abs(nextCZ) > halfZ) {
        const stepNorm = Math.max(1e-4, Math.hypot(rxStep, rzStep))
        const entryDist = Math.min(halfX, halfZ) * 0.65
        state.carryX = -(rxStep / stepNorm) * entryDist
        state.carryZ = -(rzStep / stepNorm) * entryDist
        state.snapTx = state.carryX
        state.snapTz = state.carryZ
        state.curTx = state.carryX
        state.curTz = state.carryZ
      } else {
        state.carryX = nextCX
        state.carryZ = nextCZ
      }
    } else {
      state.carryX = 0
      state.carryZ = 0
    }

    state.prevLocalT = localT
    state.blendElapsed = 0
    state.blendDuration = 0.44
  } else {
    state.prevLocalT = localT
  }

  let rawTx = 0
  let rawTy = 0
  let rawTz = 0

  if (!clip || !lib || nextKey === '__neutral__') {
    state.rawQuat.identity()
    fillNeutralJoints(rig, state.rawJoints)
  } else {
    sampleClipAtTime(clip, lib.stride, lib.sampleFps, localT, sampleScratch)
    const arr = decodeClipInt16(clip)
    const dx0M = (arr[0] ?? 0) * 0.0002
    const dy0M = (arr[1] ?? 0) * 0.0002
    const rz0 = (arr[5] ?? 0) * 0.001

    const dxRelM = sampleScratch[0] * 0.0002 - dx0M
    const dyRelM = sampleScratch[1] * 0.0002 - dy0M
    const dzM = sampleScratch[2] * 0.0002
    const rx = sampleScratch[3] * 0.001
    const ry = sampleScratch[4] * 0.001
    const rzRel = sampleScratch[5] * 0.001 - rz0

    const cy = Math.cos(state.yawCarry)
    const sy = Math.sin(state.yawCarry)
    const rotX = dyRelM * cy + dxRelM * sy
    const rotZ = -dyRelM * sy + dxRelM * cy

    if (!TRAVEL_GAIT_IDS.has(clip.id)) {
      const limitX = isLineup ? 0.068 : 0.175
      const limitZ = isLineup ? 0.14 : 0.175
      rawTx = softClampMeters(rotX, limitX)
      rawTz = softClampMeters(rotZ, limitZ)
    } else if (!inPlaceMode) {
      const halfX = isLineup ? 0.095 : 0.58
      const halfZ = isLineup ? 0.36 : 0.58
      rawTx = Math.max(-halfX, Math.min(halfX, state.carryX + rotX))
      rawTz = Math.max(-halfZ, Math.min(halfZ, state.carryZ + rotZ))
    } else {
      rawTx = 0
      rawTz = 0
    }
    rawTy = dzM

    state.tmpEuler.set(ry, rzRel + state.yawCarry, rx, 'YXZ')
    state.rawQuat.setFromEuler(state.tmpEuler)

    if (rig.kind === 'v1') {
      for (let i = 0; i < 8; i++) {
        state.rawJoints[i] = sampleScratch[6 + i] * 0.1
      }
    } else if (rig.kind === 'v3') {
      for (let i = 0; i < rig.legs.length; i++) {
        const chBase = rig.legs[i].chBase
        state.rawJoints[i * 3] = sampleScratch[chBase] * 0.1
        state.rawJoints[i * 3 + 1] = sampleScratch[chBase + 1] * 0.1
        state.rawJoints[i * 3 + 2] = sampleScratch[chBase + 2] * 0.1
      }
    } else {
      for (let i = 0; i < 12; i++) {
        state.rawJoints[i] = sampleScratch[6 + i] * 0.1
      }
    }
  }

  let blendedTx = rawTx
  let blendedTy = rawTy
  let blendedTz = rawTz
  if (!state.initialized || immediate || state.blendDuration <= 0) {
    state.blendedQuat.copy(state.rawQuat)
    state.blendedJoints.set(state.rawJoints)
    state.blendDuration = 0
  } else {
    state.blendElapsed += Math.max(0, dt)
    const s = Math.min(1, state.blendElapsed / state.blendDuration)
    const u = s * s * (3 - 2 * s)
    blendedTx = state.snapTx + (rawTx - state.snapTx) * u
    blendedTy = state.snapTy + (rawTy - state.snapTy) * u
    blendedTz = state.snapTz + (rawTz - state.snapTz) * u
    state.blendedQuat.copy(state.snapQuat).slerp(state.rawQuat, u)
    for (let i = 0; i < state.blendedJoints.length; i++) {
      state.blendedJoints[i] =
        state.snapJoints[i] + (state.rawJoints[i] - state.snapJoints[i]) * u
    }
    if (s >= 1) {
      state.blendDuration = 0
    }
  }

  if (!state.initialized || immediate) {
    state.curTx = blendedTx
    state.curTy = blendedTy
    state.curTz = blendedTz
    state.curQuat.copy(state.blendedQuat)
    state.curJoints.set(state.blendedJoints)
    state.initialized = true
  } else {
    const effDt = dt > 0 ? dt : 0.016
    const alpha = 1 - Math.exp(-effDt / 0.038)
    state.curTx += (blendedTx - state.curTx) * alpha
    state.curTy += (blendedTy - state.curTy) * alpha
    state.curTz += (blendedTz - state.curTz) * alpha
    state.curQuat.slerp(state.blendedQuat, alpha)
    for (let i = 0; i < state.curJoints.length; i++) {
      state.curJoints[i] +=
        (state.blendedJoints[i] - state.curJoints[i]) * alpha
    }
  }

  applyRigKinematicsAndGroundPin(
    instance,
    rig,
    state.curTx,
    state.curTy,
    state.curTz,
    state.curQuat,
    state.curJoints,
  )
}

function updateSceneMotionPose(tSec: number, dt = 0, immediate = false) {
  if (!modelGroup) return
  const isLineup = activeMode === 'lineup'

  for (const child of modelGroup.children) {
    const rId = child.userData.robotId as RobotId | undefined
    const rig = child.userData.rig as RobotRig | null | undefined
    if (!rig || !rId) continue

    let shouldAnimate = false
    if (activeClipId) {
      if (!isLineup) {
        shouldAnimate = rId === activeMode
      } else if (lineupTarget === 'all') {
        shouldAnimate = true
      } else {
        shouldAnimate = rId === lineupTarget
      }
    }

    if (!shouldAnimate) {
      stepRobotInstancePose(child, rig, null, null, 0, dt, isLineup, immediate)
      continue
    }

    const lib = motionLibCache.get(rId)
    if (!lib) {
      stepRobotInstancePose(child, rig, null, null, 0, dt, isLineup, immediate)
      continue
    }
    let clip = lib.clips.find(c => c.id === activeClipId)
    if (!clip && CROSS_ROBOT_CLIP_FALLBACK[activeClipId]) {
      for (const candidate of CROSS_ROBOT_CLIP_FALLBACK[activeClipId]) {
        const found = lib.clips.find(c => c.id === candidate)
        if (found) {
          clip = found
          break
        }
      }
    }
    if (!clip) {
      stepRobotInstancePose(child, rig, null, null, 0, dt, isLineup, immediate)
      continue
    }

    stepRobotInstancePose(child, rig, clip, lib, tSec, dt, isLineup, immediate)
  }
}

function cloneWithIsolatedShellMaterials(
  source: THREEType.Group,
  id: RobotId,
  templateKey?: RobotTemplateKey,
): THREEType.Group {
  if (!THREE) return source
  const instance = source.clone(true)
  const extMeshes: THREEType.Mesh[] = []

  instance.traverse(obj => {
    const mesh = obj as THREEType.Mesh
    if (!mesh.isMesh || !mesh.material) return
    if (!isExteriorMesh(mesh)) return
    extMeshes.push(mesh)
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(m => {
        const c = m.clone()
        c.userData.__origOpacity = m.opacity
        c.userData.__origTransparent = m.transparent
        return c
      })
    } else {
      const c = mesh.material.clone()
      c.userData.__origOpacity = mesh.material.opacity
      c.userData.__origTransparent = mesh.material.transparent
      mesh.material = c
    }
  })

  if (contactShadowGeo && contactShadowMat) {
    const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat)
    const [sx, sz] =
      id === 'v3' ? [0.46, 0.34] : id === 'v2' ? [0.28, 0.21] : [0.23, 0.2]
    shadow.scale.set(sx, 1, sz)
    shadow.position.y = 0.0008
    shadow.renderOrder = -1
    shadow.userData.isContactShadow = true
    instance.userData.contactShadowMesh = shadow
    instance.add(shadow)
  }

  robotFaces?.bindInstance(instance, id)
  instance.userData.robotId = id
  instance.userData.extMeshes = extMeshes
  const boundRig = bindRobotRig(instance, id, templateKey)
  instance.userData.rig = boundRig
  if (boundRig) {
    resetRigToNeutral(boundRig, instance)
  }
  instance.userData.explodeEntries = buildExplodeMap(THREE, instance, id)
  return instance
}

function disposeInstanceClones(group: THREEType.Group | null) {
  if (!group) return
  group.traverse(obj => {
    const mesh = obj as THREEType.Mesh
    if (!mesh.isMesh) return
    if (mesh.geometry?.userData?.__ownedClone) {
      mesh.geometry.dispose()
    }
    if (!mesh.material) return
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const m of mats) {
      if (m?.userData && '__origOpacity' in m.userData) {
        m.dispose()
      }
    }
  })
}

function applyShellModeToScene() {
  if (!modelGroup || !THREE) return
  const T = THREE
  for (const robotInstance of modelGroup.children) {
    const extMeshes =
      (robotInstance.userData.extMeshes as THREEType.Mesh[] | undefined) ?? []
    for (const mesh of extMeshes) {
      if (shellMode === 'core') {
        mesh.visible = false
        continue
      }
      mesh.visible = true
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      for (const m of mats) {
        if (shellMode === 'xray') {
          m.transparent = true
          m.opacity = 0.17
          m.depthWrite = false
          m.side = T.DoubleSide
        } else {
          m.transparent = Boolean(m.userData.__origTransparent)
          m.opacity = Number(m.userData.__origOpacity ?? 1)
          m.depthWrite = true
          m.side = T.FrontSide
        }
        m.needsUpdate = true
      }
    }
  }
}

function computeCameraFraming(
  mode: ViewerMode,
  preset: CameraPreset,
): { pos: THREEType.Vector3; target: THREEType.Vector3 } | null {
  if (!THREE || !modelGroup) return null
  const T = THREE
  const box = new T.Box3()
  modelGroup.updateMatrixWorld(true)
  modelGroup.traverse(obj => {
    const mesh = obj as THREEType.Mesh
    if (!mesh.isMesh || mesh.userData.isContactShadow) return
    box.expandByObject(mesh)
  })
  if (box.isEmpty()) {
    return {
      pos: new T.Vector3(0.24, 0.1, 0.3),
      target: new T.Vector3(0, 0.08, 0),
    }
  }

  const size = box.getSize(new T.Vector3())
  const center = box.getCenter(new T.Vector3())
  const target = new T.Vector3(
    center.x,
    mode === 'lineup'
      ? center.y * 0.92
      : mode === 'v3'
        ? center.y * 0.94
        : center.y * 1.05,
    center.z,
  )
  const maxDim = Math.max(size.x, size.y, size.z)
  const aspect = Math.max(0.55, camera?.aspect || 1.6)
  const refAspect = mode === 'lineup' ? 1.72 : 1.18
  const aspectScale = Math.max(1, refAspect / aspect)
  const baseMult =
    mode === 'lineup'
      ? 1.02
      : mode === 'v1'
        ? 1.48
        : mode === 'v3'
          ? 1.42
          : 1.18
  const dist = maxDim * baseMult * aspectScale

  const pos = new T.Vector3()
  if (preset === 'front') {
    pos.set(
      target.x,
      mode === 'v1'
        ? target.y + dist * 0.16
        : Math.max(0.026, target.y - dist * 0.04),
      target.z + dist * 0.96,
    )
  } else if (preset === 'side') {
    pos.set(
      target.x + dist * 0.96,
      Math.max(0.026, target.y - dist * 0.03),
      target.z + 0.001,
    )
  } else if (preset === 'rear') {
    pos.set(
      target.x - dist * 0.44,
      Math.max(0.032, target.y + dist * 0.04),
      target.z - dist * 0.88,
    )
  } else if (preset === 'top') {
    pos.set(target.x, target.y + dist * 1.18, target.z + 0.04)
  } else {
    if (mode === 'lineup') {
      pos.set(
        target.x - dist * 0.46,
        Math.max(0.042, target.y - dist * 0.11),
        target.z + dist * 0.86,
      )
    } else if (mode === 'v1') {
      pos.set(
        target.x - dist * 0.56,
        target.y + dist * 0.24,
        target.z + dist * 0.8,
      )
    } else {
      pos.set(
        target.x - dist * 0.62,
        Math.max(0.024, target.y - dist * 0.09),
        target.z + dist * 0.78,
      )
    }
  }

  return { pos, target }
}

function moveToPreset(
  preset: CameraPreset,
  immediate = false,
  heroReveal = false,
) {
  activePreset = preset
  if (!camera || !controls || !THREE) return
  const framing = computeCameraFraming(activeMode, preset)
  if (!framing) return

  if (heroReveal) {
    const revealOffset = framing.pos.clone().sub(framing.target)
    revealOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.22)
    revealOffset.multiplyScalar(1.2)
    const startPos = framing.target.clone().add(revealOffset)
    startPos.y = Math.max(0.028, framing.pos.y + revealOffset.length() * 0.05)
    camera.position.copy(startPos)
    controls.target.copy(framing.target)
    controls.update()
    camTween = {
      fromPos: startPos,
      toPos: framing.pos,
      fromTarget: framing.target.clone(),
      toTarget: framing.target,
      startMs: performance.now(),
      durationMs: 850,
    }
  } else if (immediate) {
    camTween = null
    camera.position.copy(framing.pos)
    controls.target.copy(framing.target)
    controls.update()
  } else {
    camTween = {
      fromPos: camera.position.clone(),
      toPos: framing.pos,
      fromTarget: controls.target.clone(),
      toTarget: framing.target,
      startMs: performance.now(),
      durationMs: 420,
    }
  }
  requestRenderFrame()
}

function handlePresetClick(preset: CameraPreset) {
  noteUserInteraction()
  moveToPreset(preset)
}

async function ensureMotionDataForCurrentContext() {
  motionError = ''
  const needed: AnimatableRobotId[] = []
  if (activeMode === 'lineup') {
    if (lineupTarget === 'all') needed.push('v2', 'v1', 'v3')
    else needed.push(lineupTarget)
  } else {
    needed.push(activeMode)
  }
  const missing = needed.filter(id => !motionLibCache.has(id))
  if (missing.length === 0) return

  motionLoading = true
  try {
    await Promise.all(missing.map(id => fetchMotionLibrary(id)))
  } catch (err) {
    console.error('Motion library load error:', err)
    motionError = 'Could not load motion library data.'
  } finally {
    motionLoading = false
  }
}

function resetPose(immediate = false) {
  isPlayingMotion = false
  activeClipId = ''
  playbackTimeSec = 0
  activeClipDurationSec = 0
  lastTickMs = 0
  if (!modelGroup) {
    poseSettleRemainingSec = 0
    return
  }
  if (immediate || prefersReducedMotion) {
    poseSettleRemainingSec = 0
    for (const child of modelGroup.children) {
      resetRigToNeutral(
        child.userData.rig as RobotRig | null | undefined,
        child,
      )
    }
  } else {
    poseSettleRemainingSec = 0.75
    updateSceneMotionPose(0, 0, false)
  }
  requestRenderFrame()
}

async function selectAndPlayClip(clip: MotionClip) {
  noteUserInteraction()
  if (
    activeMode === 'lineup' &&
    lineupTarget === 'all' &&
    (!motionLibCache.has('v1') ||
      !motionLibCache.has('v2') ||
      !motionLibCache.has('v3'))
  ) {
    await ensureMotionDataForCurrentContext()
  }
  activeClipId = clip.id
  loopMotion = clip.loop
  playbackTimeSec = 0
  activeClipDurationSec = clip.duration
  isPlayingMotion = true
  poseSettleRemainingSec = 0.75
  lastTickMs = performance.now()

  if (explodeTween || explodeTarget > 0 || explodeCurrent > 0.001) {
    explodeTween = null
    explodeTarget = 0
    explodeCurrent = 0
    applyExplodeToScene(0)
  }
  updateSceneMotionPose(0, 0, false)
  requestRenderFrame()
}

function toggleMotionPlayPause() {
  noteUserInteraction()
  if (!activeClipObj) {
    const first = filteredClips[0] || allClips[0]
    if (first) void selectAndPlayClip(first)
    return
  }
  if (!isPlayingMotion && playbackTimeSec >= activeClipDurationSec - 0.02) {
    playbackTimeSec = 0
  }
  isPlayingMotion = !isPlayingMotion
  poseSettleRemainingSec = 0.75
  lastTickMs = performance.now()
  requestRenderFrame()
}

function handleScrubInput(e: Event) {
  noteUserInteraction()
  const val = Number((e.currentTarget as HTMLInputElement).value)
  playbackTimeSec = val
  isPlayingMotion = false
  poseSettleRemainingSec = 0
  updateSceneMotionPose(playbackTimeSec, 0, true)
  requestRenderFrame()
}

async function toggleMotionDrawer() {
  motionOpen = !motionOpen
  if (motionOpen) {
    cameraMenuOpen = false
    noteUserInteraction()
    await ensureMotionDataForCurrentContext()
  } else if (showcaseEnabled) {
    showcasePausedForInteraction = false
    scheduleShowcaseBeat(1500)
  }
}

async function setLineupTarget(next: LineupTarget) {
  noteUserInteraction()
  lineupTarget = next
  resetPose()
  await ensureMotionDataForCurrentContext()
}

async function activateModeInternal(mode: ViewerMode, heroReveal = false) {
  const prevMode = activeMode
  activeMode = mode
  if (prevMode !== mode) {
    resetPose(true)
  }
  const token = ++requestToken
  isLoading = true
  loadError = ''

  try {
    if (mode === 'lineup') {
      loadProgressText = 'Loading all 3 robots…'
      const [v1Tpl, v2Tpl, v3Tpl] = await Promise.all([
        fetchRobotTemplate('v1'),
        fetchRobotTemplate('v2'),
        fetchRobotTemplate('v3'),
        ensureEngine(),
      ])
      if (token !== requestToken || !modelGroup || !THREE) return

      disposeInstanceClones(modelGroup)
      modelGroup.clear()

      for (const [id, tpl] of [
        ['v1', v1Tpl],
        ['v2', v2Tpl],
        ['v3', v3Tpl],
      ] as const) {
        const inst = cloneWithIsolatedShellMaterials(tpl, id)
        inst.position.set(ROBOTS[id].lineupX, 0, 0)
        inst.userData.restX = ROBOTS[id].lineupX
        modelGroup.add(inst)
      }
    } else {
      const v2TplKey: RobotTemplateKey =
        mode === 'v2' && v2Variant === 'berkowitz' ? 'v2_berkowitz' : mode
      const labelForLoad =
        mode === 'v2' && v2Variant === 'berkowitz'
          ? V2_BERKOWITZ_META.shortLabel
          : ROBOTS[mode].shortLabel
      loadProgressText = `Loading ${labelForLoad}…`
      const [tpl] = await Promise.all([
        fetchRobotTemplate(v2TplKey),
        ensureEngine(),
      ])
      if (token !== requestToken || !modelGroup || !THREE) return

      disposeInstanceClones(modelGroup)
      modelGroup.clear()

      const inst = cloneWithIsolatedShellMaterials(tpl, mode, v2TplKey)
      inst.position.set(0, 0, 0)
      inst.userData.restX = 0
      modelGroup.add(inst)
      if (activeClipId) {
        updateSceneMotionPose(playbackTimeSec, 0, true)
      }
    }

    applyShellModeToScene()
    if (explodeCurrent > 0.001) {
      applyExplodeToScene(explodeCurrent)
    }
    if (controls) {
      controls.autoRotateSpeed = mode === 'lineup' ? 0.48 : 0.62
      if (!userPausedOrbit) {
        autoRotate = true
        controls.autoRotate = true
      }
    }
    moveToPreset(activePreset, false, heroReveal)
    requestRenderFrame()
    isLoading = false

    if (motionOpen) {
      void ensureMotionDataForCurrentContext()
    }
  } catch (err) {
    if (token !== requestToken) return
    console.error('RobotModelViewer load error:', err)
    loadError = 'Could not load 3D model. Check WebGL support or reload.'
    isLoading = false
  }
}

async function handleSelectMode(mode: ViewerMode) {
  noteUserInteraction()
  hoveredLineupRobot = null
  if (mode === 'v2' && activeMode !== 'v2') {
    // Always default V2 to Kanzagroth Rev D when entering V2 from another tab
    v2Variant = 'kanzagroth'
  }
  if (explodeTween || explodeTarget > 0 || explodeCurrent > 0.01) {
    explodeTween = null
    explodeTarget = 0
    explodeCurrent = 0
    applyExplodeToScene(0)
  }
  await activateModeInternal(mode, false)
}

async function handleSelectV2Variant(nextVariant: V2Variant) {
  if (v2Variant === nextVariant && activeMode === 'v2') return
  noteUserInteraction()
  v2Variant = nextVariant
  activeMode = 'v2'
  await activateModeInternal('v2', false)
}

function applyExplodeToScene(amount: number) {
  if (!modelGroup) return
  const clamped = Math.max(0, Math.min(1, amount))
  const isLineup = activeMode === 'lineup'
  for (const child of modelGroup.children) {
    const entries = child.userData.explodeEntries as ExplodeEntry[] | undefined
    if (entries) applyExplodeAmount(entries, clamped)

    const id = child.userData.robotId as RobotId | undefined
    const restX = Number(child.userData.restX ?? 0)
    const liftY = id === 'v3' ? 0.095 : 0.052
    const spreadX = !isLineup
      ? 0
      : id === 'v1'
        ? -0.16
        : id === 'v3'
          ? 0.18
          : -0.02
    child.position.set(restX + spreadX * clamped, liftY * clamped, 0)
  }
  requestRenderFrame()
}

function toggleExplode() {
  noteUserInteraction()
  if (explodeTarget > 0.05) {
    startExplodeTween(0, 1800)
    return
  }
  if (isPlayingMotion || activeClipId) {
    resetPose()
  }
  startExplodeTween(1, 2600)
}

function handleExplodeInput(e: Event) {
  noteUserInteraction()
  const val = Number((e.currentTarget as HTMLInputElement).value) / 100
  if (val > 0 && (isPlayingMotion || activeClipId)) {
    resetPose(true)
  }
  explodeTween = null
  explodeTarget = Math.max(0, Math.min(1, val))
  explodeCurrent = explodeTarget
  applyExplodeToScene(explodeCurrent)
}

function setShellModeInternal(next: ShellMode) {
  shellMode = next
  applyShellModeToScene()
  requestRenderFrame()
}

function handleSelectShellMode(next: ShellMode) {
  noteUserInteraction()
  setShellModeInternal(next)
}

function toggleDragMode() {
  noteUserInteraction()
  dragMode = dragMode === 'orbit' ? 'pan' : 'orbit'
  syncControlsMode()
}

function toggleAutoRotate() {
  noteUserInteraction()
  autoRotate = !autoRotate
  userPausedOrbit = !autoRotate
  if (idleResumeTimer) {
    clearTimeout(idleResumeTimer)
    idleResumeTimer = null
  }
  if (controls) {
    controls.autoRotate = autoRotate
  }
  requestRenderFrame()
}

function zoomBy(factor: number) {
  noteUserInteraction()
  if (!camera || !controls || !THREE) return
  camTween = null
  const offset = camera.position.clone().sub(controls.target)
  const nextLen = Math.min(3.4, Math.max(0.15, offset.length() * factor))
  offset.setLength(nextLen)
  camera.position.copy(controls.target).add(offset)
  controls.update()
  requestRenderFrame()
}

function handleStagePointerDown(e: PointerEvent) {
  if (e.pointerType === 'touch') {
    if (!isTouchDevice) {
      isTouchDevice = true
      syncControlsMode()
    }
    return
  }
  wheelZoomArmed = true
}

function handleStagePointerLeave(e: PointerEvent) {
  if (e.pointerType === 'mouse') {
    wheelZoomArmed = false
    hoveredLineupRobot = null
  }
}

function toggleCameraMenu() {
  cameraMenuOpen = !cameraMenuOpen
}

function isHierarchyVisible(obj: THREEType.Object3D | null): boolean {
  let cur = obj
  while (cur) {
    if (!cur.visible) return false
    if (cur === modelGroup) break
    cur = cur.parent
  }
  return true
}

function pickLineupRobotAtClientPoint(
  clientX: number,
  clientY: number,
): RobotId | null {
  if (
    activeMode !== 'lineup' ||
    !THREE ||
    !camera ||
    !modelGroup ||
    !canvasEl ||
    isLoading ||
    Boolean(loadError)
  ) {
    return null
  }
  const rect = canvasEl.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1
  const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1
  if (!raycaster) raycaster = new THREE.Raycaster()
  if (!pointerNdc) pointerNdc = new THREE.Vector2()
  pointerNdc.set(ndcX, ndcY)
  camera.updateMatrixWorld()
  modelGroup.updateMatrixWorld(true)
  raycaster.setFromCamera(pointerNdc, camera)
  const hits = raycaster.intersectObjects(modelGroup.children, true)
  for (const hit of hits) {
    if (hit.object.userData?.isContactShadow) continue
    if (!isHierarchyVisible(hit.object)) continue
    let cur: THREEType.Object3D | null = hit.object
    while (cur) {
      const rId = cur.userData?.robotId as RobotId | undefined
      if (rId === 'v1' || rId === 'v2' || rId === 'v3') return rId
      if (cur === modelGroup) break
      cur = cur.parent
    }
  }
  return null
}

function handleCanvasPointerDown(e: PointerEvent) {
  if (
    activeMode !== 'lineup' ||
    (e.pointerType === 'mouse' && e.button !== 0)
  ) {
    pickDownPointerId = null
    return
  }
  pickDownPointerId = e.pointerId
  pickDownX = e.clientX
  pickDownY = e.clientY
}

function handleCanvasPointerMove(e: PointerEvent) {
  if (e.pointerType !== 'mouse') return
  if (activeMode !== 'lineup' || isOrbitActive || isLoading || loadError) {
    if (hoveredLineupRobot !== null) hoveredLineupRobot = null
    return
  }
  const now = performance.now()
  if (now - lastHoverPickMs < 32) return
  lastHoverPickMs = now
  hoveredLineupRobot = pickLineupRobotAtClientPoint(e.clientX, e.clientY)
}

function handleCanvasPointerUp(e: PointerEvent) {
  if (pickDownPointerId !== e.pointerId) return
  const travel = Math.hypot(e.clientX - pickDownX, e.clientY - pickDownY)
  pickDownPointerId = null
  if (travel >= 5 || activeMode !== 'lineup') return
  const hitRobot = pickLineupRobotAtClientPoint(e.clientX, e.clientY)
  if (hitRobot) {
    void selectRobotFromCanvasPick(hitRobot)
  }
}

async function selectRobotFromCanvasPick(id: RobotId) {
  hoveredLineupRobot = null
  await handleSelectMode(id)
  if (prefersReducedMotion || activeMode !== id) return
  try {
    const lib = await fetchMotionLibrary(id)
    if (activeMode !== id || !lib.clips.length) return
    const preferredIds =
      id === 'v2'
        ? ['cauldron_stir', 'wave', 'biscuits_tea']
        : ['double_paw_greet', 'wave_fr', 'morning_routine']
    const clip =
      preferredIds
        .map(cid => lib.clips.find(c => c.id === cid))
        .find(Boolean) ??
      lib.clips.find(c => c.featured) ??
      lib.clips[0]
    if (!clip) return
    inPlaceMode = true
    activeClipId = clip.id
    loopMotion = true
    playbackTimeSec = 0
    activeClipDurationSec = clip.duration
    playbackSpeed = 1
    isPlayingMotion = true
    poseSettleRemainingSec = 0.75
    lastTickMs = performance.now()
    if (!userPausedOrbit && controls) {
      autoRotate = true
      controls.autoRotate = true
    }
    updateSceneMotionPose(0, 0, false)
    requestRenderFrame()
  } catch (err) {
    console.error('Signature motion load failed:', err)
  }
}

function resolveClipFaceAtTime(
  robotId: AnimatableRobotId,
  clipId: string,
  tSec: number,
): string {
  const lib = motionLibCache.get(robotId)
  if (lib && clipId) {
    let clip = lib.clips.find(c => c.id === clipId)
    if (!clip && CROSS_ROBOT_CLIP_FALLBACK[clipId]) {
      for (const candidate of CROSS_ROBOT_CLIP_FALLBACK[clipId]) {
        const found = lib.clips.find(c => c.id === candidate)
        if (found) {
          clip = found
          break
        }
      }
    }
    if (clip?.faces && clip.faces.length > 0) {
      const localT =
        loopMotion && clip.duration > 0
          ? tSec % clip.duration
          : Math.min(tSec, clip.duration)
      let activeFace = clip.faces[0]![1]
      for (const [ft, fname] of clip.faces) {
        if (ft <= localT + 0.005) activeFace = fname
        else break
      }
      if (activeFace) return activeFace
    }
  }
  return resolveMotionFaceName(clipId)
}
function toggleTouchInteractive() {
  touchInteractive = !touchInteractive
  if (touchInteractive) {
    noteUserInteraction()
  } else {
    cameraMenuOpen = false
  }
  syncControlsMode()
}

function renderTick(now: number) {
  rafId = 0
  if (
    !engineReady ||
    !isInViewport ||
    document.hidden ||
    !renderer ||
    !scene ||
    !camera ||
    !controls
  ) {
    return
  }

  inRenderTick = true
  try {
    const isExploding =
      Boolean(explodeTween) || Math.abs(explodeTarget - explodeCurrent) > 0.0005
    const isHighRateActive = Boolean(
      isPlayingMotion ||
        poseSettleRemainingSec > 0 ||
        isExploding ||
        camTween ||
        isOrbitActive ||
        dampingCooldownFrames > 0,
    )

    const idleIntervalMs = autoRotate ? 33 : 66
    if (
      !isHighRateActive &&
      !needsRender &&
      now - lastRenderMs < idleIntervalMs
    ) {
      if (!rafId) rafId = requestAnimationFrame(renderTick)
      return
    }

    const dt = lastTickMs > 0 ? Math.min(0.1, (now - lastTickMs) * 0.001) : 0
    lastTickMs = now

    if (isPlayingMotion && activeClipId && activeClipDurationSec > 0) {
      const nextT = playbackTimeSec + dt * playbackSpeed
      if (nextT >= activeClipDurationSec) {
        if (loopMotion) {
          playbackTimeSec = nextT % activeClipDurationSec
        } else {
          playbackTimeSec = activeClipDurationSec
          isPlayingMotion = false
        }
      } else {
        playbackTimeSec = nextT
      }
      poseSettleRemainingSec = 0.75
      updateSceneMotionPose(playbackTimeSec, dt, false)
    } else if (poseSettleRemainingSec > 0) {
      poseSettleRemainingSec = Math.max(0, poseSettleRemainingSec - dt)
      updateSceneMotionPose(playbackTimeSec, dt, false)
    }

    if (robotFaces && !prefersReducedMotion) {
      const v1Moving =
        isPlayingMotion &&
        (activeMode === 'v1' ||
          (activeMode === 'lineup' &&
            (lineupTarget === 'v1' || lineupTarget === 'all')))
      const v2Moving =
        isPlayingMotion &&
        (activeMode === 'v2' ||
          (activeMode === 'lineup' &&
            (lineupTarget === 'v2' || lineupTarget === 'all')))
      const v3Moving =
        isPlayingMotion &&
        (activeMode === 'v3' ||
          (activeMode === 'lineup' &&
            (lineupTarget === 'v3' || lineupTarget === 'all')))
      robotFaces.tick(now, {
        v1: v1Moving
          ? resolveClipFaceAtTime('v1', activeClipId, playbackTimeSec)
          : null,
        v2: v2Moving
          ? resolveClipFaceAtTime('v2', activeClipId, playbackTimeSec)
          : null,
        v3: v3Moving
          ? resolveClipFaceAtTime('v3', activeClipId, playbackTimeSec)
          : null,
      })
    }

    if (isExploding) {
      if (explodeTween) {
        const tRaw = Math.min(
          1,
          Math.max(0, (now - explodeTween.startMs) / explodeTween.durationMs),
        )
        const ease =
          tRaw < 0.5
            ? 4 * tRaw * tRaw * tRaw
            : 1 - Math.pow(-2 * tRaw + 2, 3) / 2
        explodeCurrent =
          explodeTween.from + (explodeTween.to - explodeTween.from) * ease
        if (tRaw >= 1) {
          explodeCurrent = explodeTween.to
          explodeTween = null
        }
      } else {
        const alpha = 1 - Math.exp(-12 * Math.max(dt, 0.016))
        explodeCurrent += (explodeTarget - explodeCurrent) * alpha
        if (Math.abs(explodeTarget - explodeCurrent) <= 0.001) {
          explodeCurrent = explodeTarget
        }
      }
      applyExplodeToScene(explodeCurrent)
    }

    if (camTween) {
      const tRaw = (now - camTween.startMs) / camTween.durationMs
      if (tRaw >= 1) {
        camera.position.copy(camTween.toPos)
        controls.target.copy(camTween.toTarget)
        camTween = null
      } else {
        const ease = 1 - Math.pow(1 - tRaw, 3)
        camera.position.lerpVectors(camTween.fromPos, camTween.toPos, ease)
        controls.target.lerpVectors(
          camTween.fromTarget,
          camTween.toTarget,
          ease,
        )
      }
    }

    const controlsChanged = controls.update()
    if (dampingCooldownFrames > 0) dampingCooldownFrames -= 1

    const showFloor = camera.position.y >= 0.014
    const stageFade = Math.max(0, 1 - explodeCurrent * 1.45)
    applyStageFade(stageGroup, stageFade, showFloor)

    if (
      scene.background instanceof THREE.Color &&
      stageBgBaseColor &&
      explodeVoidColor
    ) {
      const bgBlend = Math.min(1, explodeCurrent * 1.25)
      scene.background.copy(stageBgBaseColor).lerp(explodeVoidColor, bgBlend)
      scene.environmentIntensity = stageEnvBaseIntensity + 0.16 * bgBlend
    }
    if (contactShadowMat) {
      contactShadowMat.opacity = stageFade
    }
    if (modelGroup) {
      for (const inst of modelGroup.children) {
        const shadowMesh = inst.userData.contactShadowMesh as
          | THREEType.Mesh
          | undefined
        if (shadowMesh) shadowMesh.visible = showFloor && stageFade > 0.01
      }
    }

    if (stageBokeh && stageGroup && stageGroup.visible) {
      const focusDist = camera.position.distanceTo(controls.target)
      stageBokeh.renderStageWithBokeh(
        renderer,
        scene,
        camera,
        focusDist,
        renderer.toneMappingExposure,
      )
      const prevBg = scene.background
      const prevAuto = renderer.autoClear
      scene.background = null
      renderer.autoClear = false
      camera.layers.set(0)
      renderer.render(scene, camera)
      scene.background = prevBg
      renderer.autoClear = prevAuto
    } else {
      camera.layers.set(0)
      renderer.render(scene, camera)
    }
    lastRenderMs = now
    needsRender = false

    const stillAnimating = Boolean(
      autoRotate ||
        !prefersReducedMotion ||
        isPlayingMotion ||
        poseSettleRemainingSec > 0 ||
        explodeTween ||
        Math.abs(explodeTarget - explodeCurrent) > 0.0005 ||
        camTween ||
        isOrbitActive ||
        dampingCooldownFrames > 0 ||
        controlsChanged,
    )

    if (stillAnimating && !rafId) {
      rafId = requestAnimationFrame(renderTick)
    }
  } finally {
    inRenderTick = false
  }
}

function syncRenderLoop() {
  if (!engineReady) return
  if (isInViewport && !document.hidden) {
    if (!rafId && !inRenderTick) {
      lastTickMs = performance.now()
      rafId = requestAnimationFrame(renderTick)
    }
    if (
      initialPaintReady &&
      !isLoading &&
      showcaseEnabled &&
      !showcasePausedForInteraction &&
      !motionOpen &&
      !showcaseTimer
    ) {
      scheduleShowcaseBeat(showcaseBeatCount === 0 ? 1100 : 1200)
    }
  } else {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (showcaseTimer) {
      clearTimeout(showcaseTimer)
      showcaseTimer = null
    }
  }
}

function handleVisibilityChange() {
  syncRenderLoop()
}

function handleCoarsePointerChange(e: MediaQueryListEvent) {
  isTouchDevice = e.matches
  if (!isTouchDevice) {
    touchInteractive = false
  }
  if (renderer && stageEl) {
    const nextDpr = Math.min(
      window.devicePixelRatio || 1,
      isTouchDevice ? 1.25 : 1.5,
    )
    renderer.setPixelRatio(nextDpr)
    const rect = stageEl.getBoundingClientRect()
    const rw = Math.max(220, Math.floor(rect.width))
    const rh = Math.max(220, Math.floor(rect.height))
    renderer.setSize(rw, rh, false)
    stageBokeh?.setSize(
      Math.round(rw * nextDpr),
      Math.round(rh * nextDpr),
      isTouchDevice,
    )
    requestRenderFrame()
  }
  syncControlsMode()
}

function handleReducedMotionChange(e: MediaQueryListEvent) {
  prefersReducedMotion = e.matches
  if (prefersReducedMotion) {
    showcaseGeneration += 1
    clearShowcaseTimers()
    showcaseEnabled = false
    userPausedOrbit = true
    autoRotate = false
    if (controls) controls.autoRotate = false
    resetPose()
  }
}

async function bootInitialScene() {
  await activateModeInternal(activeMode, true)
  // Wait until the first WebGL frame has compiled shaders and painted on screen
  // so initial shader compilation never eats into the calm observation pause.
  await new Promise<void>(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  })
  initialPaintReady = true
  if (showcaseEnabled && !prefersReducedMotion) {
    scheduleShowcaseBeat(randomBetweenMs(900, 1300))
  }
}

function handleDocumentPointerDown(e: PointerEvent) {
  if (!cameraMenuOpen) return
  const target = e.target as Node | null
  if (target && cameraMenuWrapEl?.contains(target)) return
  cameraMenuOpen = false
}

function handleDocumentKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && cameraMenuOpen) {
    cameraMenuOpen = false
    cameraMenuBtnEl?.focus()
  }
}

onMount(() => {
  if (typeof window === 'undefined' || !rootEl) return
  coarsePointerMql = window.matchMedia('(pointer: coarse)')
  reducedMotionMql = window.matchMedia('(prefers-reduced-motion: reduce)')
  isTouchDevice = coarsePointerMql.matches
  prefersReducedMotion = reducedMotionMql.matches
  if (prefersReducedMotion) {
    showcaseEnabled = false
    autoRotate = false
    userPausedOrbit = true
  }

  coarsePointerMql.addEventListener('change', handleCoarsePointerChange)
  reducedMotionMql.addEventListener('change', handleReducedMotionChange)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeyDown)

  if (eager) {
    isInViewport = true
    void bootInitialScene()
  }

  intersectionObserver = new IntersectionObserver(
    entries => {
      const entry = entries[0]
      if (!entry) return
      isInViewport = entry.isIntersecting
      if (!isInViewport && isTouchDevice && touchInteractive) {
        touchInteractive = false
        syncControlsMode()
      }
      if (isInViewport && !engineInitPromise) {
        void bootInitialScene()
      }
      syncRenderLoop()
    },
    { rootMargin: '260px 0px' },
  )
  intersectionObserver.observe(rootEl)

  return () => {
    coarsePointerMql?.removeEventListener('change', handleCoarsePointerChange)
    reducedMotionMql?.removeEventListener('change', handleReducedMotionChange)
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    document.removeEventListener('pointerdown', handleDocumentPointerDown)
    document.removeEventListener('keydown', handleDocumentKeyDown)
  }
})

onDestroy(() => {
  showcaseGeneration += 1
  clearShowcaseTimers()
  if (rafId) cancelAnimationFrame(rafId)
  rafId = 0
  intersectionObserver?.disconnect()
  resizeObserver?.disconnect()
  canvasEl?.removeEventListener('wheel', onCanvasWheelCapture, {
    capture: true,
  })
  controls?.dispose()

  disposeInstanceClones(modelGroup)
  for (const tpl of modelTemplateCache.values()) {
    tpl.traverse(obj => {
      const mesh = obj as THREEType.Mesh
      if (!mesh.isMesh) return
      mesh.geometry?.dispose?.()
      const mats = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      for (const m of mats) {
        if (!m) continue
        for (const val of Object.values(m)) {
          if (
            val &&
            typeof val === 'object' &&
            'isTexture' in val &&
            val.isTexture
          ) {
            val.dispose()
          }
        }
        m.dispose?.()
      }
    })
  }
  modelTemplateCache.clear()

  if (idleResumeTimer) clearTimeout(idleResumeTimer)
  disposeStageGroup(stageGroup)
  stageGroup = null

  contactShadowGeo?.dispose()
  contactShadowMat?.dispose()
  contactShadowTex?.dispose()
  robotFaces?.dispose()
  robotFaces = null
  stageBokeh?.dispose()
  stageBokeh = null
  envRT?.dispose()
  renderer?.dispose()
})
</script>

<section
  bind:this={rootEl}
  class="robot-viewer not-prose"
  class:is-compact={compact}
  class:is-hero-embed={heroEmbed}
  class:has-motion-open={motionOpen}
  aria-label="Interactive 3D Ainekio robot viewer"
  data-robot-viewer
>
  <!-- Top Control Bar -->
  <div class="rv-topbar">
    <div class="rv-title-block">
      <span class="rv-eyebrow">
        Interactive 3D{#if activeClipObj && isPlayingMotion}&nbsp;· {#if activeMode === 'lineup' && lineupTarget !== 'all'}{lineupTarget.toUpperCase()}:&nbsp;{/if}{activeClipObj.label}{:else if explodeTarget > 0.05}&nbsp;· Exploded{/if}
      </span>
      {#if activeMode === 'lineup'}
        <h3 class="rv-heading">Size Comparison: V1, V2 &amp; V3</h3>
      {:else if currentMeta}
        <div class="rv-heading-row">
          <h3 class="rv-heading">{currentMeta.title}</h3>
          {#if activeMode === 'v2'}
            <div class="rv-variant-switch" role="group" aria-label="V2 hardware revision">
              <button
                type="button"
                class="rv-variant-btn"
                class:is-active={v2Variant === 'kanzagroth'}
                aria-pressed={v2Variant === 'kanzagroth'}
                title="Active V2 Kanzagroth — Orange Pi Zero 3W + Rev D Carrier PCB"
                on:click={() => void handleSelectV2Variant('kanzagroth')}
              >
                Kanzagroth Rev D
              </button>
              <button
                type="button"
                class="rv-variant-btn"
                class:is-active={v2Variant === 'berkowitz'}
                aria-pressed={v2Variant === 'berkowitz'}
                title="Earlier V2 Berkowitz — ESP32-P4 multi-board breakout chassis"
                on:click={() => void handleSelectV2Variant('berkowitz')}
              >
                Berkowitz (Early V2)
              </button>
            </div>
          {/if}
          {#if allowModelSwitch && initialModel === 'lineup'}
            <button
              type="button"
              class="rv-back-lineup"
              on:click={() => void handleSelectMode('lineup')}
            >
              ← All 3
            </button>
          {/if}
        </div>
      {/if}
    </div>

    <div class="rv-topbar-actions">
      {#if allowModelSwitch}
        <div class="rv-segmented" role="tablist" aria-label="Select robot generation">
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'v1'}
            class:is-active={activeMode === 'v1'}
            on:click={() => void handleSelectMode('v1')}
          >
            V1
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'v2'}
            class:is-active={activeMode === 'v2'}
            on:click={() => void handleSelectMode('v2')}
          >
            V2
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'v3'}
            class:is-active={activeMode === 'v3'}
            on:click={() => void handleSelectMode('v3')}
          >
            V3
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'lineup'}
            class:is-active={activeMode === 'lineup'}
            title="Compare V1, V2, and V3 side by side at actual scale"
            on:click={() => void handleSelectMode('lineup')}
          >
            All 3
          </button>
        </div>
      {:else}
        <div class="rv-segmented" role="group" aria-label="Compare scale">
          <button
            type="button"
            class:is-active={activeMode === initialModel}
            on:click={() => void handleSelectMode(initialModel)}
          >
            {ROBOTS[initialModel === 'lineup' ? 'v2' : initialModel].shortLabel}
          </button>
          <button
            type="button"
            class:is-active={activeMode === 'lineup'}
            on:click={() => void handleSelectMode('lineup')}
          >
            All 3
          </button>
        </div>
      {/if}

      <button
        type="button"
        class="rv-motion-toggle"
        class:is-open={motionOpen}
        class:is-playing={isPlayingMotion}
        aria-expanded={motionOpen}
        aria-label="Toggle motions library"
        title={activeClipObj && isPlayingMotion ? `Playing: ${activeClipObj.label} (Motions)` : 'Motions library'}
        on:click={() => void toggleMotionDrawer()}
      >
        <span class="rv-motion-dot" aria-hidden="true"></span>
        <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 12h3l2.5-6 4 12 3-8 2.5 2H21" />
        </svg>
        <span class="rv-motion-label">Motions</span>
        <span class="rv-chevron" aria-hidden="true">{motionOpen ? '▾' : '▸'}</span>
      </button>
    </div>
  </div>

  <!-- Split Workspace: 3D WebGL Viewport + Expandable Motion & Gait Side Menu -->
  <div class="rv-workspace" class:is-drawer-open={motionOpen}>
    <div class="rv-viewport-wrap">
      <div
        bind:this={stageEl}
        class="rv-stage"
        role="presentation"
        class:is-scroll-passthrough={!isInteractiveCanvas}
        class:is-touch-interactive={touchInteractive}
        on:pointerdown={handleStagePointerDown}
        on:pointerleave={handleStagePointerLeave}
      >
        <canvas
          bind:this={canvasEl}
          class="rv-canvas"
          class:is-pan-mode={dragMode === 'pan'}
          class:is-pickable={activeMode === 'lineup' && hoveredLineupRobot !== null && !isOrbitActive}
          class:is-scroll-passthrough={!isInteractiveCanvas}
          class:is-touch-interactive={touchInteractive}
          on:pointerdown={handleCanvasPointerDown}
          on:pointermove={handleCanvasPointerMove}
          on:pointerup={handleCanvasPointerUp}
        ></canvas>

        {#if isInteractiveCanvas}
          <!-- Top-Left Icon HUD: Full Shell · X-Ray · Bare Core · Explode -->
          <div class="rv-hud-cluster rv-hud-top-left" role="group" aria-label="Shell cutaway and exploded view">
          <button
            type="button"
            class="rv-icon-btn"
            class:is-active={shellMode === 'full'}
            aria-label="Full Shell"
            aria-pressed={shellMode === 'full'}
            title="Full Shell"
            on:click={() => handleSelectShellMode('full')}
          >
            <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2.6 20 7.2v9.6L12 21.4 4 16.8V7.2Z" fill="currentColor" fill-opacity="0.22" />
              <path d="M12 2.6 20 7.2 12 11.8 4 7.2Z" />
              <path d="M12 11.8v9.6" />
              <path d="M20 7.2v9.6L12 21.4 4 16.8V7.2" />
            </svg>
          </button>

          <button
            type="button"
            class="rv-icon-btn"
            class:is-active={shellMode === 'xray'}
            aria-label="X-Ray View"
            aria-pressed={shellMode === 'xray'}
            title="X-Ray View"
            on:click={() => handleSelectShellMode('xray')}
          >
            <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2.6 20 7.2v9.6L12 21.4 4 16.8V7.2Z" stroke-dasharray="2.4 2.4" />
              <rect x="8.5" y="8.5" width="7" height="7" rx="1.2" fill="currentColor" fill-opacity="0.26" />
            </svg>
          </button>

          <button
            type="button"
            class="rv-icon-btn"
            class:is-active={shellMode === 'core'}
            aria-label="Internals Only"
            aria-pressed={shellMode === 'core'}
            title="Internals Only"
            on:click={() => handleSelectShellMode('core')}
          >
            <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="7" y="7" width="10" height="10" rx="1.8" fill="currentColor" fill-opacity="0.18" />
              <path d="M9.5 3.5v3.5M14.5 3.5v3.5M9.5 17v3.5M14.5 17v3.5M3.5 9.5H7M3.5 14.5H7M17 9.5h3.5M17 14.5h3.5" />
            </svg>
          </button>

          <span class="rv-hud-sep" aria-hidden="true"></span>

          <button
            type="button"
            class="rv-icon-btn"
            class:is-active={explodeTarget > 0.05}
            aria-label={explodeTarget > 0.05 ? 'Reassemble' : 'Exploded View'}
            aria-pressed={explodeTarget > 0.05}
            title={explodeTarget > 0.05 ? 'Reassemble' : 'Exploded View'}
            on:click={toggleExplode}
          >
            <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              {#if explodeTarget > 0.05}
                <path d="M4 4l5 5M9 5v4H5" />
                <path d="M20 4l-5 5M15 5v4h4" />
                <path d="M4 20l5-5M9 19v-4H5" />
                <path d="M20 20l-5-5M15 19v-4h4" />
              {:else}
                <rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1" />
                <path d="M8.5 8.5 4 4M4 8V4h4" />
                <path d="M15.5 8.5 20 4M20 8V4h-4" />
                <path d="M8.5 15.5 4 20M4 16v4h4" />
                <path d="M15.5 15.5 20 20M20 16v4h-4" />
              {/if}
            </svg>
          </button>

          {#if explodeTarget > 0 || explodeCurrent > 0.01}
            <label class="rv-explode-slider" aria-label="Exploded view separation">
              <input
                type="range"
                min="0"
                max="100"
                step="1"
                value={Math.round(explodeCurrent * 100)}
                on:input={handleExplodeInput}
              />
            </label>
          {/if}
        </div>

        {#if heroEmbed}
          {#if !isLoading && !loadError}
            <div bind:this={cameraMenuWrapEl} class="rv-camera-menu-wrap">
              <button
                bind:this={cameraMenuBtnEl}
                type="button"
                class="rv-camera-trigger"
                class:is-open={cameraMenuOpen}
                aria-expanded={cameraMenuOpen}
                aria-haspopup="true"
                aria-label="Camera views and orbit controls"
                on:click={toggleCameraMenu}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3 20 7.5v9L12 21 4 16.5v-9Z" />
                  <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />
                </svg>
                <span>Camera</span>
                <span class="rv-chevron" aria-hidden="true">{cameraMenuOpen ? '▴' : '▾'}</span>
              </button>

              {#if cameraMenuOpen}
                <div class="rv-camera-popover" role="group" aria-label="Camera views and viewport controls">
                  <div class="rv-cp-section">
                    <span class="rv-cp-label">Camera angle</span>
                    <div class="rv-cp-presets" role="group" aria-label="Camera views">
                      <button
                        type="button"
                        class="rv-cp-chip"
                        class:is-active={activePreset === 'three-quarter'}
                        aria-label="Three-quarter perspective view"
                        on:click={() => handlePresetClick('three-quarter')}
                      >
                        3/4
                      </button>
                      <button
                        type="button"
                        class="rv-cp-chip"
                        class:is-active={activePreset === 'front'}
                        aria-label="Front view"
                        on:click={() => handlePresetClick('front')}
                      >
                        Front
                      </button>
                      <button
                        type="button"
                        class="rv-cp-chip"
                        class:is-active={activePreset === 'side'}
                        aria-label="Side profile view"
                        on:click={() => handlePresetClick('side')}
                      >
                        Side
                      </button>
                      <button
                        type="button"
                        class="rv-cp-chip"
                        class:is-active={activePreset === 'rear'}
                        aria-label="Rear view"
                        on:click={() => handlePresetClick('rear')}
                      >
                        Rear
                      </button>
                      <button
                        type="button"
                        class="rv-cp-chip"
                        class:is-active={activePreset === 'top'}
                        aria-label="Top-down view"
                        on:click={() => handlePresetClick('top')}
                      >
                        Top
                      </button>
                    </div>
                  </div>

                  <div class="rv-cp-section">
                    <span class="rv-cp-label">Orbit &amp; zoom</span>
                    <div class="rv-cp-toggles">
                      <button
                        type="button"
                        class="rv-cp-btn"
                        class:is-active={dragMode === 'pan'}
                        aria-pressed={dragMode === 'pan'}
                        on:click={toggleDragMode}
                      >
                        Move / Pan
                      </button>
                      <button
                        type="button"
                        class="rv-cp-btn"
                        class:is-active={autoRotate}
                        aria-pressed={autoRotate}
                        on:click={toggleAutoRotate}
                      >
                        {autoRotate ? 'Pause Orbit' : 'Resume Orbit'}
                      </button>
                      <button
                        type="button"
                        class="rv-cp-btn"
                        class:is-active={isShowcaseRunning}
                        aria-pressed={showcaseEnabled}
                        on:click={toggleShowcase}
                      >
                        {showcaseEnabled ? 'Showcase On' : 'Showcase Off'}
                      </button>
                      <div class="rv-cp-zoom">
                        <button
                          type="button"
                          class="rv-cp-btn"
                          aria-label="Zoom in"
                          on:click={() => zoomBy(0.8)}
                        >
                          Zoom +
                        </button>
                        <button
                          type="button"
                          class="rv-cp-btn"
                          aria-label="Zoom out"
                          on:click={() => zoomBy(1.25)}
                        >
                          Zoom −
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              {/if}
            </div>
          {/if}
        {:else}
          <!-- Top-Right Scene Controls: Move/Pan · Orbit · Auto-Showcase · Zoom · Touch Lock -->
          <div class="rv-hud-cluster rv-hud-top-right" role="group" aria-label="Viewport controls">
            <button
              type="button"
              class="rv-icon-btn"
              class:is-active={dragMode === 'pan'}
              aria-label={dragMode === 'pan' ? 'Move mode active (tap for Orbit)' : 'Switch drag to Move / Pan'}
              aria-pressed={dragMode === 'pan'}
              title={dragMode === 'pan' ? 'Move / Pan Active (click for Orbit)' : 'Move / Pan Camera'}
              on:click={toggleDragMode}
            >
              <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 3v18M3 12h18" />
                <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
              </svg>
            </button>

            <button
              type="button"
              class="rv-icon-btn"
              class:is-active={autoRotate}
              aria-label={autoRotate ? 'Pause turntable orbit' : 'Resume turntable orbit'}
              aria-pressed={autoRotate}
              title={autoRotate ? 'Pause Orbit' : 'Resume Orbit'}
              on:click={toggleAutoRotate}
            >
              <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                {#if autoRotate}
                  <rect x="7" y="6" width="3.5" height="12" rx="0.8" fill="currentColor" fill-opacity="0.25" />
                  <rect x="13.5" y="6" width="3.5" height="12" rx="0.8" fill="currentColor" fill-opacity="0.25" />
                {:else}
                  <path d="M20.4 11A8.5 8.5 0 1 0 18 17.6" />
                  <path d="M21 6.5v4.5h-4.5" />
                {/if}
              </svg>
            </button>

            <button
              type="button"
              class="rv-icon-btn"
              class:is-active={isShowcaseRunning}
              aria-label={showcaseEnabled ? 'Pause automatic showcase' : 'Start automatic showcase'}
              aria-pressed={showcaseEnabled}
              title={showcaseEnabled ? 'Auto-Showcase On (click to pause)' : 'Start Auto-Showcase'}
              on:click={toggleShowcase}
            >
              <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M16 3h5v5" />
                <path d="M4 20 21 3" />
                <path d="M21 16v5h-5" />
                <path d="m15 15 6 6" />
                <path d="M4 4l5 5" />
              </svg>
            </button>

            <button
              type="button"
              class="rv-icon-btn rv-zoom-btn"
              aria-label="Zoom in"
              title="Zoom In"
              on:click={() => zoomBy(0.8)}
            >
              <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 6v12M6 12h12" />
              </svg>
            </button>

            <button
              type="button"
              class="rv-icon-btn rv-zoom-btn"
              aria-label="Zoom out"
              title="Zoom Out"
              on:click={() => zoomBy(1.25)}
            >
              <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M6 12h12" />
              </svg>
            </button>
          </div>

          <!-- Bottom-Right Compact Camera View Icon Presets: 3/4 · Front · Side · Rear · Top -->
          {#if !isLoading && !loadError}
            <div class="rv-hud-cluster rv-camera-bar" role="group" aria-label="Camera views">
              <button
                type="button"
                class="rv-icon-btn"
                class:is-active={activePreset === 'three-quarter'}
                aria-label="Three-quarter perspective view"
                title="3/4 View"
                on:click={() => handlePresetClick('three-quarter')}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3 20 7.5 12 12 4 7.5Z" fill="currentColor" fill-opacity="0.28" />
                  <path d="M4 7.5 12 12v9L4 16.5Z" fill="currentColor" fill-opacity="0.16" />
                  <path d="M12 3 20 7.5v9L12 21 4 16.5v-9Z" />
                  <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />
                </svg>
              </button>

              <button
                type="button"
                class="rv-icon-btn"
                class:is-active={activePreset === 'front'}
                aria-label="Front view"
                title="Front View"
                on:click={() => handlePresetClick('front')}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="5" y="7" width="11" height="11" rx="1.2" fill="currentColor" fill-opacity="0.34" />
                  <path d="M8 4h11v11" opacity="0.55" />
                  <path d="m5 7 3-3M16 7l3-3M16 18l3-3" opacity="0.55" />
                </svg>
              </button>

              <button
                type="button"
                class="rv-icon-btn"
                class:is-active={activePreset === 'side'}
                aria-label="Side profile view"
                title="Side View"
                on:click={() => handlePresetClick('side')}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 12 20 7.5v9L12 21Z" fill="currentColor" fill-opacity="0.36" />
                  <path d="M12 3 20 7.5v9L12 21 4 16.5v-9Z" />
                  <path d="M4 7.5 12 12 20 7.5M12 12v9" opacity="0.6" />
                </svg>
              </button>

              <button
                type="button"
                class="rv-icon-btn"
                class:is-active={activePreset === 'rear'}
                aria-label="Rear view"
                title="Rear View"
                on:click={() => handlePresetClick('rear')}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="8" y="4" width="11" height="11" rx="1.2" fill="currentColor" fill-opacity="0.34" />
                  <rect x="5" y="8" width="11" height="11" rx="1.2" stroke-dasharray="2.2 2.2" opacity="0.65" />
                </svg>
              </button>

              <button
                type="button"
                class="rv-icon-btn"
                class:is-active={activePreset === 'top'}
                aria-label="Top-down view"
                title="Top View"
                on:click={() => handlePresetClick('top')}
              >
                <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 3 20 7.5 12 12 4 7.5Z" fill="currentColor" fill-opacity="0.4" />
                  <path d="M12 3 20 7.5v9L12 21 4 16.5v-9Z" />
                  <path d="M12 12v9" opacity="0.55" />
                </svg>
              </button>
            </div>
          {/if}
        {/if}
        {/if}

        <!-- Touch Scroll-Safe Toggle: lets mobile visitors scroll freely until they opt in -->
        {#if isTouchDevice && !isLoading && !loadError}
          <button
            type="button"
            class="rv-touch-toggle"
            class:is-active={touchInteractive}
            aria-pressed={touchInteractive}
            aria-label={touchInteractive ? 'Lock 3D controls and resume normal page scrolling' : 'Enable 3D touch controls to rotate and zoom'}
            on:click={toggleTouchInteractive}
          >
            <svg class="rv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              {#if touchInteractive}
                <rect x="5" y="11" width="14" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              {:else}
                <path d="M12 11V4.5a1.5 1.5 0 0 1 3 0V10" />
                <path d="M15 9.5a1.5 1.5 0 0 1 3 0V12" />
                <path d="M18 11a1.5 1.5 0 0 1 3 0v4.5a5.5 5.5 0 0 1-5.5 5.5h-2.8a5.5 5.5 0 0 1-4.4-2.2L5.6 15a1.6 1.6 0 0 1 2.4-2.1L10 14.5V6.5a1.5 1.5 0 0 1 2-1.4" />
              {/if}
            </svg>
            <span>{touchInteractive ? 'Done · Scroll' : 'Interact with 3D'}</span>
          </button>
        {/if}

        <!-- Loading / Error Overlay -->
        {#if isLoading}
          <div class="rv-overlay" role="status" aria-live="polite">
            <span class="rv-spinner" aria-hidden="true"></span>
            <span>{loadProgressText}</span>
          </div>
        {:else if loadError}
          <div class="rv-overlay is-error" role="alert">
            <span>{loadError}</span>
          </div>
        {/if}
      </div>
    </div>

    <!-- Expandable Motion, Emote & Gait Side Menu -->
    {#if motionOpen}
      <aside class="rv-motion-drawer" aria-label="Motion, gait, and emote playback menu">
        <div class="rv-md-header">
          <div>
            <span class="rv-md-eyebrow">
              {#if activeMode === 'v1'}
                Ainekio V1 · {ROBOTS.v1.clipCount} motions
              {:else if activeMode === 'v2'}
                {v2Variant === 'berkowitz' ? 'V2 Berkowitz' : 'V2 Kanzagroth'} · {ROBOTS.v2.clipCount} motions (NeuralPose v11 + MicroDuck v22)
              {:else if activeMode === 'lineup'}
                All 3 Robots · Side by Side
              {:else}
                Ainekio V3 · {ROBOTS.v3.clipCount} motions
              {/if}
            </span>
            <h4 class="rv-md-title">
              Preset Actions, Gaits &amp; Emotes
            </h4>
          </div>
          <button
            type="button"
            class="rv-md-close"
            aria-label="Collapse motion menu"
            title="Collapse menu"
            on:click={() => void toggleMotionDrawer()}
          >
            ✕
          </button>
        </div>

        {#if activeMode === 'lineup'}
          <div class="rv-md-lineup-target" role="group" aria-label="Choose robot to animate in lineup">
            <span class="rv-md-sublabel">Animate:</span>
            <button
              type="button"
              class:is-active={lineupTarget === 'v2'}
              on:click={() => void setLineupTarget('v2')}
            >
              V2
            </button>
            <button
              type="button"
              class:is-active={lineupTarget === 'v1'}
              on:click={() => void setLineupTarget('v1')}
            >
              V1
            </button>
            <button
              type="button"
              class:is-active={lineupTarget === 'v3'}
              on:click={() => void setLineupTarget('v3')}
            >
              V3
            </button>
            <button
              type="button"
              class:is-active={lineupTarget === 'all'}
              on:click={() => void setLineupTarget('all')}
            >
              All 3
            </button>
          </div>
        {/if}

        <!-- Transport & Bench Controls -->
        <div class="rv-md-transport">
            <div class="rv-md-transport-top">
              <button
                type="button"
                class="rv-md-play-btn"
                class:is-playing={isPlayingMotion}
                disabled={motionLoading || allClips.length === 0}
                on:click={toggleMotionPlayPause}
              >
                {isPlayingMotion ? '⏸ Pause' : '▶ Play'}
              </button>
              <button
                type="button"
                class="rv-md-util-btn"
                disabled={!activeClipId}
                on:click={() => {
                  noteUserInteraction()
                  resetPose()
                }}
                title="Stop motion and return to standing pose"
              >
                Reset
              </button>
              <button
                type="button"
                class="rv-md-util-btn"
                class:is-active={loopMotion}
                on:click={() => {
                  noteUserInteraction()
                  loopMotion = !loopMotion
                }}
                title="Loop active clip"
              >
                Loop
              </button>
              <button
                type="button"
                class="rv-md-util-btn"
                class:is-active={!inPlaceMode}
                on:click={() => {
                  noteUserInteraction()
                  inPlaceMode = !inPlaceMode
                  poseSettleRemainingSec = 0.75
                  if (activeClipId)
                    updateSceneMotionPose(playbackTimeSec, 0, false)
                }}
                title="Toggle between centered in-place motion and floor travel across the grid"
              >
                {inPlaceMode ? 'In-Place' : 'Travel'}
              </button>
            </div>

            {#if activeClipObj}
              <div class="rv-md-scrubber-row">
                <input
                  type="range"
                  class="rv-md-scrubber"
                  min="0"
                  max={Math.max(0.05, activeClipDurationSec)}
                  step="0.02"
                  value={playbackTimeSec}
                  aria-label="Motion timeline scrubber"
                  on:input={handleScrubInput}
                />
                <span class="rv-md-time">
                  {playbackTimeSec.toFixed(1)}s / {activeClipDurationSec.toFixed(1)}s
                </span>
              </div>
              {#if activeClipObj.command}
                <div class="rv-md-cmd" title={activeClipObj.command}>
                  <span class="rv-md-cmd-tag">{activeClipObj.policy ?? 'CMD'}</span>
                  <code>{activeClipObj.command}</code>
                </div>
              {/if}
            {/if}

            <div class="rv-md-speed-row">
              <span class="rv-md-sublabel">Speed:</span>
              {#each [0.5, 1, 2] as spd}
                <button
                  type="button"
                  class="rv-md-speed-chip"
                  class:is-active={playbackSpeed === spd}
                  on:click={() => {
                    noteUserInteraction()
                    playbackSpeed = spd
                  }}
                >
                  {spd}×
                </button>
              {/each}
            </div>
          </div>

          <!-- Category Filter Tabs + Search -->
          <div class="rv-md-filters">
            <div class="rv-md-tabs" role="tablist" aria-label="Motion categories">
              <button
                type="button"
                role="tab"
                aria-selected={motionCategory === 'featured'}
                class:is-active={motionCategory === 'featured' && !motionQuery}
                on:click={() => {
                  motionCategory = 'featured'
                  motionQuery = ''
                }}
              >
                Featured
              </button>
              {#if actionCount > 0}
                <button
                  type="button"
                  role="tab"
                  aria-selected={motionCategory === 'actions'}
                  class:is-active={motionCategory === 'actions' && !motionQuery}
                  on:click={() => {
                    motionCategory = 'actions'
                    motionQuery = ''
                  }}
                >
                  Actions ({actionCount})
                </button>
              {/if}
              <button
                type="button"
                role="tab"
                aria-selected={motionCategory === 'gaits'}
                class:is-active={motionCategory === 'gaits' && !motionQuery}
                on:click={() => {
                  motionCategory = 'gaits'
                  motionQuery = ''
                }}
              >
                Gaits ({gaitCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={motionCategory === 'emotes'}
                class:is-active={motionCategory === 'emotes' && !motionQuery}
                on:click={() => {
                  motionCategory = 'emotes'
                  motionQuery = ''
                }}
              >
                Emotes ({emoteCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={motionCategory === 'poses'}
                class:is-active={motionCategory === 'poses' && !motionQuery}
                on:click={() => {
                  motionCategory = 'poses'
                  motionQuery = ''
                }}
              >
                Poses ({poseCount})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={motionCategory === 'all'}
                class:is-active={motionCategory === 'all' && !motionQuery}
                on:click={() => {
                  motionCategory = 'all'
                  motionQuery = ''
                }}
              >
                All ({allClips.length})
              </button>
            </div>

            <input
              type="search"
              class="rv-md-search"
              placeholder="Filter motions (walk, strafe, wave, bow…)"
              bind:value={motionQuery}
              aria-label="Filter motions"
            />
          </div>

          <!-- Clip Grid -->
          <div class="rv-md-list">
            {#if motionLoading}
              <div class="rv-md-status">
                <span class="rv-spinner" aria-hidden="true"></span>
                <span>Loading motions…</span>
              </div>
            {:else if motionError}
              <div class="rv-md-status is-error">{motionError}</div>
            {:else if filteredClips.length === 0}
              <div class="rv-md-status">No matching motions found.</div>
            {:else}
              <div class="rv-md-grid">
                {#each filteredClips as clip (clip.id)}
                  <button
                    type="button"
                    class="rv-clip-btn"
                    class:is-selected={activeClipId === clip.id}
                    on:click={() => void selectAndPlayClip(clip)}
                  >
                    <span class="rv-clip-name">
                      {#if activeClipId === clip.id && isPlayingMotion}
                        <span class="rv-clip-live" aria-hidden="true">▶</span>
                      {/if}
                      {clip.label}
                    </span>
                    <span class="rv-clip-meta">
                      {clip.duration.toFixed(1)}s{clip.loop ? ' · ↻' : ''}
                    </span>
                  </button>
                {/each}
              </div>
            {/if}
          </div>
      </aside>
    {/if}
  </div>

  <!-- Live Bottom Telemetry & Inspection Info Bar -->
  <div class="rv-infobar" role="status" aria-live="off" data-rv-infobar>
    <div class="rv-ib-cell">
      <span class="rv-ib-label">ROBOT</span>
      <span class="rv-ib-val">
        {#if activeMode === 'lineup'}
          <span class="rv-ib-pips" aria-hidden="true">
            <i class="is-v1"></i><i class="is-v2"></i><i class="is-v3"></i>
          </span>
        {:else}
          <span class="rv-ib-pip is-{activeMode}" aria-hidden="true"></span>
        {/if}
        <span>{infoBarModelReadout}</span>
      </span>
    </div>

    <div class="rv-ib-cell">
      <span class="rv-ib-label">VIEW</span>
      <span
        class="rv-ib-val"
        class:is-accent={shellMode !== 'full' || infoBarExplodePct >= 2}
      >
        {infoBarViewReadout}
      </span>
    </div>

    <div class="rv-ib-cell rv-ib-motion">
      <span class="rv-ib-label">MOTION</span>
      <span class="rv-ib-val">
        <span
          class="rv-ib-state-dot"
          class:is-playing={Boolean(activeClipObj && isPlayingMotion)}
          class:is-paused={Boolean(activeClipObj && !isPlayingMotion)}
          aria-hidden="true"
        ></span>
        <span class="rv-ib-motion-text">{infoBarMotionReadout}</span>
        {#if activeClipObj?.command}
          <code class="rv-ib-cmd" title={activeClipObj.command}>{activeClipObj.command}</code>
        {/if}
      </span>
    </div>

    {#if !heroEmbed}
      <div class="rv-ib-links">
        {#if activeMode === 'lineup'}
          {#if pageGeneration !== 'v1'}<a href={url('/posts/ainekio-v1/')}>V1 →</a>{/if}
          {#if pageGeneration !== 'v2'}<a href={url('/posts/ainekio-v2/')}>V2 →</a>{/if}
          {#if pageGeneration !== 'v3'}<a href={url('/posts/ainekio-v3-preview/')}>V3 →</a>{/if}
        {:else if currentMeta && allowModelSwitch}
          {#if pageGeneration === currentMeta.id && v2Variant !== 'berkowitz'}
            <button
              type="button"
              class="rv-link-btn"
              on:click={() => void handleSelectMode('lineup')}
            >
              Compare all 3 →
            </button>
          {:else}
            <a href={url(currentMeta.guideHref)}>{currentMeta.guideLabel} →</a>
          {/if}
        {/if}
      </div>
    {/if}
  </div>

  {#if caption}
    <p class="rv-caption">{caption}</p>
  {/if}
</section>

<style>
  .robot-viewer {
    margin: 1.25rem 0;
    border-radius: var(--radius-card, 0.3125rem);
    overflow: hidden;
    background: #060b10;
    border: 1px solid var(--hairline-accent, rgb(255 255 255 / 0.1));
    color: #e2e8f0;
    min-width: 0;
  }

  .robot-viewer.is-hero-embed {
    margin: 0;
    border-radius: 0;
    border: 0;
    box-shadow: none;
  }

  .rv-topbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.55rem 0.9rem;
    padding: 0.64rem 0.95rem;
    background: linear-gradient(180deg, rgb(9 15 21 / 0.96), rgb(6 10 14 / 0.98));
    border-bottom: 1px solid var(--hairline, rgb(255 255 255 / 0.08));
    min-width: 0;
  }

  .rv-title-block {
    min-width: 0;
  }

  .rv-eyebrow {
    display: block;
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 600;
    letter-spacing: var(--tracking-eyebrow, 0.09em);
    text-transform: uppercase;
    color: var(--primary, #22d3ee);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rv-heading-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.12rem;
  }

  .rv-heading {
    margin: 0.12rem 0 0;
    font-size: var(--text-base, 1rem);
    font-weight: 600;
    letter-spacing: -0.01em;
    line-height: 1.25;
    color: var(--text-color, #f1f5f9);
  }

  .rv-heading-row .rv-heading {
    margin: 0;
  }

  .rv-back-lineup {
    display: inline-flex;
    align-items: center;
    padding: 0.15rem 0.5rem;
    border-radius: 3px;
    border: 1px solid var(--hairline-accent, rgb(255 255 255 / 0.16));
    background: color-mix(in srgb, var(--primary, #22d3ee) 10%, transparent);
    color: var(--primary, #22d3ee);
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease;
    white-space: nowrap;
  }

  .rv-back-lineup:hover {
    background: color-mix(in srgb, var(--primary, #22d3ee) 18%, transparent);
  }

  .rv-variant-switch {
    display: inline-flex;
    align-items: center;
    gap: 0.14rem;
    padding: 0.12rem;
    border-radius: 3px;
    background: rgb(4 9 14 / 0.9);
    border: 1px solid var(--hairline, rgb(255 255 255 / 0.1));
  }

  .rv-variant-btn {
    padding: 0.16rem 0.48rem;
    border-radius: 2px;
    border: 0;
    background: transparent;
    color: var(--text-color-muted, #94a3b8);
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.6875rem;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    transition: color 130ms ease, background-color 130ms ease;
  }

  .rv-variant-btn:hover {
    color: #f1f5f9;
    background: rgb(255 255 255 / 0.05);
  }

  .rv-variant-btn.is-active {
    color: #f8fafc;
    font-weight: 600;
    background: color-mix(in srgb, var(--lineage-v2, #e11d48) 24%, rgb(15 23 32));
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--lineage-v2, #e11d48) 55%, transparent);
  }

  .rv-variant-btn:focus-visible {
    outline: 2px solid var(--primary, #22d3ee);
    outline-offset: 2px;
  }

  .rv-topbar-actions {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-shrink: 0;
  }

  .rv-segmented {
    display: inline-flex;
    gap: 0.14rem;
    padding: 0.16rem;
    border-radius: var(--radius-control, 0.25rem);
    background: rgb(3 7 11 / 0.85);
    border: 1px solid var(--hairline, rgb(255 255 255 / 0.08));
  }

  .rv-segmented button {
    padding: 0.3rem 0.58rem;
    border-radius: 3px;
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 500;
    color: var(--text-color-secondary, #cbd5e1);
    background: transparent;
    border: 0;
    cursor: pointer;
    transition: background-color 140ms ease, color 140ms ease;
    white-space: nowrap;
  }

  .rv-segmented button:hover {
    color: #f1f5f9;
    background: rgb(255 255 255 / 0.05);
  }

  .rv-segmented button.is-active {
    color: var(--primary, #22d3ee);
    font-weight: 600;
    background: color-mix(in srgb, var(--primary, #22d3ee) 14%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--primary, #22d3ee) 28%, transparent);
  }

  .rv-motion-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.34rem;
    height: 2rem;
    padding: 0 0.6rem;
    border-radius: var(--radius-control, 0.25rem);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 600;
    color: var(--text-color, #f1f5f9);
    background: rgb(5 10 15 / 0.9);
    border: 1px solid var(--hairline-accent, rgb(255 255 255 / 0.14));
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    white-space: nowrap;
  }

  .rv-motion-toggle:hover {
    background: color-mix(in srgb, var(--primary, #22d3ee) 10%, rgb(5 10 15));
    border-color: var(--primary, #22d3ee);
    color: #ffffff;
  }

  .rv-motion-toggle.is-open {
    background: color-mix(in srgb, var(--primary, #22d3ee) 14%, transparent);
    border-color: var(--primary, #22d3ee);
    color: var(--primary, #22d3ee);
  }

  .rv-motion-toggle.is-playing {
    border-color: rgb(52 211 153 / 0.55);
    color: #a7f3d0;
  }

  .rv-motion-dot {
    width: 0.38rem;
    height: 0.38rem;
    border-radius: 2px;
    background: var(--primary, #22d3ee);
    flex-shrink: 0;
  }

  .rv-motion-toggle.is-playing .rv-motion-dot {
    background: #34d399;
  }

  .rv-chevron {
    font-size: var(--text-xs-mono, 0.75rem);
    opacity: 0.85;
  }

  .rv-workspace {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .rv-workspace.is-drawer-open {
    grid-template-columns: minmax(0, 1fr) 316px;
  }

  .rv-viewport-wrap {
    position: relative;
    min-width: 0;
  }

  .rv-stage {
    position: relative;
    width: 100%;
    height: clamp(340px, 50vw, 500px);
    background: radial-gradient(circle at 50% 42%, #0e1f29 0%, #070f14 74%);
    user-select: none;
    overflow: hidden;
  }

  .robot-viewer.is-hero-embed .rv-stage,
  .robot-viewer.is-hero-embed .rv-motion-drawer {
    height: clamp(395px, 49vh, 485px);
  }

  .robot-viewer.is-compact .rv-stage {
    height: clamp(320px, 44vw, 440px);
  }

  .rv-stage.is-scroll-passthrough {
    touch-action: pan-y;
  }

  .rv-canvas {
    display: block;
    width: 100%;
    height: 100%;
    cursor: grab;
    touch-action: none;
  }

  .rv-canvas.is-pickable {
    cursor: pointer;
  }

  .rv-canvas.is-pan-mode {
    cursor: move;
  }

  .rv-canvas.is-scroll-passthrough {
    touch-action: pan-y;
    pointer-events: none;
    cursor: default;
  }

  @media (pointer: coarse) {
    .rv-stage:not(.is-touch-interactive) {
      touch-action: pan-y;
    }
    .rv-canvas:not(.is-touch-interactive) {
      touch-action: pan-y;
      pointer-events: none;
      cursor: default;
    }
  }

  /* Compact Hero Camera & Orbit Popover */
  .rv-camera-menu-wrap {
    position: absolute;
    top: 0.6rem;
    right: 0.65rem;
    z-index: 5;
  }

  .rv-camera-trigger {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    height: 2rem;
    padding: 0 0.625rem;
    border-radius: var(--radius-control, 0.25rem);
    background: rgb(6 11 15 / 0.72);
    border: 1px solid rgb(255 255 255 / 0.14);
    color: var(--text-color, #f1f5f9);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 600;
    cursor: pointer;
    transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
    white-space: nowrap;
  }

  .rv-camera-trigger:hover,
  .rv-camera-trigger.is-open {
    border-color: var(--primary, #22d3ee);
    background: color-mix(in srgb, var(--primary, #22d3ee) 14%, rgb(6 11 15 / 0.92));
    color: #f8fafc;
  }

  .rv-camera-popover {
    position: absolute;
    top: calc(100% + 0.4rem);
    right: 0;
    width: 15.25rem;
    padding: 0.7rem;
    border-radius: var(--radius-card, 0.3125rem);
    background: rgb(8 14 20 / 0.96);
    border: 1px solid rgb(255 255 255 / 0.16);
    box-shadow: 0 16px 32px rgb(0 0 0 / 0.55);
    display: grid;
    gap: 0.65rem;
  }

  .rv-cp-section {
    display: grid;
    gap: 0.35rem;
  }

  .rv-cp-label {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: var(--text-xs-mono, 0.75rem);
    font-weight: 600;
    letter-spacing: var(--tracking-eyebrow, 0.09em);
    text-transform: uppercase;
    color: var(--text-color-muted, #94a3b8);
  }

  .rv-cp-presets {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.25rem;
  }

  .rv-cp-toggles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.3rem;
  }

  .rv-cp-zoom {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.3rem;
  }

  .rv-cp-chip,
  .rv-cp-btn {
    min-height: 1.85rem;
    padding: 0.25rem 0.35rem;
    border-radius: 3px;
    border: 1px solid rgb(255 255 255 / 0.1);
    background: rgb(15 24 34 / 0.85);
    color: #cbd5e1;
    font-size: 0.75rem;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 130ms ease, color 130ms ease, background-color 130ms ease;
    white-space: nowrap;
  }

  .rv-cp-chip:hover,
  .rv-cp-btn:hover {
    border-color: rgb(255 255 255 / 0.22);
    color: #f8fafc;
  }

  .rv-cp-chip.is-active,
  .rv-cp-btn.is-active {
    border-color: var(--primary, #22d3ee);
    background: color-mix(in srgb, var(--primary, #22d3ee) 16%, rgb(15 24 34));
    color: var(--primary, #22d3ee);
    font-weight: 600;
  }

  .rv-touch-toggle {
    position: absolute;
    left: 0.65rem;
    bottom: 0.6rem;
    z-index: 4;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    min-height: 2.75rem;
    padding: 0 0.85rem;
    border-radius: var(--radius-control, 0.25rem);
    border: 1px solid rgb(255 255 255 / 0.22);
    background: rgb(6 11 15 / 0.84);
    color: var(--text-color, #f1f5f9);
    font-size: var(--text-sm, 0.875rem);
    font-weight: 600;
    letter-spacing: -0.01em;
    pointer-events: auto;
    cursor: pointer;
    transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .rv-touch-toggle:hover {
    border-color: color-mix(in srgb, var(--primary, #22d3ee) 55%, transparent);
    color: #fff;
  }

  .rv-touch-toggle:focus-visible {
    outline: 2px solid var(--primary, #22d3ee);
    outline-offset: 2px;
  }

  .rv-touch-toggle.is-active {
    min-height: 2.35rem;
    padding: 0 0.65rem;
    font-size: 0.74rem;
    background: color-mix(in srgb, var(--primary, #22d3ee) 22%, rgb(6 11 15 / 0.88));
    border-color: color-mix(in srgb, var(--primary, #22d3ee) 72%, transparent);
    color: #f8fafc;
  }

  .rv-canvas:active {
    cursor: grabbing;
  }

  /* Compact Translucent Icon HUD Clusters */
  .rv-hud-cluster {
    position: absolute;
    display: inline-flex;
    align-items: center;
    gap: 0.22rem;
    padding: 0.2rem;
    border-radius: var(--radius-control, 0.25rem);
    background: rgb(6 11 15 / 0.56);
    border: 1px solid rgb(255 255 255 / 0.1);
    z-index: 3;
  }

  .rv-hud-top-left {
    top: 0.6rem;
    left: 0.65rem;
  }

  .rv-hud-top-right {
    top: 0.6rem;
    right: 0.65rem;
  }

  .rv-camera-bar {
    bottom: 0.6rem;
    right: 0.65rem;
  }

  .rv-icon-btn {
    width: 1.9rem;
    height: 1.9rem;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 3px;
    color: rgb(203 213 225 / 0.8);
    background: transparent;
    border: 1px solid transparent;
    cursor: pointer;
    transition: color 130ms ease, background-color 130ms ease, border-color 130ms ease;
    flex-shrink: 0;
  }

  .rv-icon-btn:hover {
    color: #f8fafc;
    background: rgb(255 255 255 / 0.08);
    border-color: rgb(255 255 255 / 0.14);
  }

  .rv-icon-btn.is-active {
    color: var(--primary, #22d3ee);
    background: color-mix(in srgb, var(--primary, #22d3ee) 16%, rgb(6 11 15 / 0.85));
    border-color: color-mix(in srgb, var(--primary, #22d3ee) 40%, transparent);
  }

  .rv-icon-btn:focus-visible {
    outline: 2px solid var(--primary, #22d3ee);
    outline-offset: 1px;
  }

  .rv-icon {
    width: 0.98rem;
    height: 0.98rem;
    flex-shrink: 0;
  }

  .rv-hud-sep {
    width: 1px;
    height: 1.15rem;
    margin: 0 0.08rem;
    background: rgb(255 255 255 / 0.14);
  }

  .rv-explode-slider {
    display: inline-flex;
    align-items: center;
    padding: 0 0.35rem;
  }

  .rv-explode-slider input[type='range'] {
    width: 4.4rem;
    height: 4px;
    accent-color: var(--primary, #22d3ee);
    cursor: pointer;
  }

  .rv-overlay {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    background: rgb(7 15 20 / 0.74);
    font-size: 0.84rem;
    font-weight: 600;
    color: #e2e8f0;
    z-index: 4;
  }

  .rv-overlay.is-error {
    color: #fca5a5;
  }

  .rv-spinner {
    width: 1.05rem;
    height: 1.05rem;
    border-radius: 999px;
    border: 2px solid color-mix(in srgb, var(--primary, #22d3ee) 25%, transparent);
    border-top-color: var(--primary, #22d3ee);
    animation: rv-spin 0.75s linear infinite;
    flex-shrink: 0;
  }

  @keyframes rv-spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* Expandable Side Menu Styles */
  .rv-motion-drawer {
    display: flex;
    flex-direction: column;
    height: clamp(340px, 50vw, 500px);
    background: #08131a;
    border-left: 1px solid rgb(255 255 255 / 0.1);
    overflow: hidden;
  }

  .robot-viewer.is-compact .rv-motion-drawer {
    height: clamp(320px, 44vw, 440px);
  }

  .rv-md-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.68rem 0.8rem;
    background: #0b1922;
    border-bottom: 1px solid rgb(255 255 255 / 0.08);
    flex-shrink: 0;
  }

  .rv-md-eyebrow {
    display: block;
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.62rem;
    font-weight: 600;
    letter-spacing: 0.07em;
    text-transform: uppercase;
    color: var(--primary, #22d3ee);
  }

  .rv-md-title {
    margin: 0.08rem 0 0;
    font-size: 0.88rem;
    font-weight: 650;
    color: #f8fafc;
  }

  .rv-md-close {
    width: 1.85rem;
    height: 1.85rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 0.3rem;
    font-size: 0.8rem;
    color: #94a3b8;
    background: rgb(255 255 255 / 0.05);
    border: 1px solid rgb(255 255 255 / 0.1);
    cursor: pointer;
    flex-shrink: 0;
  }

  .rv-md-close:hover {
    color: #ffffff;
    background: rgb(255 255 255 / 0.12);
  }

  .rv-md-lineup-target {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.45rem 0.75rem;
    background: #060e14;
    border-bottom: 1px solid rgb(255 255 255 / 0.07);
    flex-shrink: 0;
  }

  .rv-md-sublabel {
    font-size: 0.68rem;
    font-weight: 600;
    color: #94a3b8;
    margin-right: 0.15rem;
  }

  .rv-md-lineup-target button,
  .rv-md-speed-chip {
    padding: 0.22rem 0.52rem;
    border-radius: 0.28rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: #cbd5e1;
    background: rgb(255 255 255 / 0.05);
    border: 1px solid rgb(255 255 255 / 0.1);
    cursor: pointer;
  }

  .rv-md-lineup-target button.is-active,
  .rv-md-speed-chip.is-active {
    color: #031217;
    background: var(--primary, #22d3ee);
    border-color: var(--primary, #22d3ee);
  }

  .rv-md-transport {
    padding: 0.55rem 0.75rem;
    background: #09151d;
    border-bottom: 1px solid rgb(255 255 255 / 0.08);
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
    flex-shrink: 0;
  }

  .rv-md-transport-top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .rv-md-play-btn {
    padding: 0.32rem 0.65rem;
    border-radius: 0.3rem;
    font-size: 0.73rem;
    font-weight: 650;
    color: #05130d;
    background: #34d399;
    border: 0;
    cursor: pointer;
  }

  .rv-md-play-btn.is-playing {
    color: #061015;
    background: #fbbf24;
  }

  .rv-md-play-btn:disabled,
  .rv-md-util-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .rv-md-util-btn {
    padding: 0.3rem 0.5rem;
    border-radius: 0.3rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: #cbd5e1;
    background: rgb(255 255 255 / 0.05);
    border: 1px solid rgb(255 255 255 / 0.12);
    cursor: pointer;
  }

  .rv-md-util-btn.is-active {
    color: #fde68a;
    border-color: rgb(251 191 36 / 0.6);
    background: rgb(245 158 11 / 0.16);
  }

  .rv-md-scrubber-row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .rv-md-scrubber {
    flex: 1;
    min-width: 0;
    accent-color: var(--primary, #22d3ee);
    height: 4px;
    cursor: pointer;
  }

  .rv-md-time {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.66rem;
    color: #94a3b8;
    white-space: nowrap;
  }

  .rv-md-cmd {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.25rem 0.42rem;
    border-radius: 3px;
    background: #050b10;
    border: 1px solid rgb(255 255 255 / 0.08);
    min-width: 0;
  }

  .rv-md-cmd-tag {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--primary, #22d3ee);
    flex-shrink: 0;
  }

  .rv-md-cmd code {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.64rem;
    color: #cbd5e1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rv-md-speed-row {
    display: flex;
    align-items: center;
    gap: 0.28rem;
  }

  .rv-md-filters {
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid rgb(255 255 255 / 0.08);
    display: flex;
    flex-direction: column;
    gap: 0.42rem;
    flex-shrink: 0;
  }

  .rv-md-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.24rem;
  }

  .rv-md-tabs button {
    padding: 0.24rem 0.46rem;
    border-radius: 0.28rem;
    font-size: 0.68rem;
    font-weight: 600;
    color: #94a3b8;
    background: rgb(255 255 255 / 0.04);
    border: 1px solid transparent;
    cursor: pointer;
  }

  .rv-md-tabs button:hover {
    color: #f1f5f9;
  }

  .rv-md-tabs button.is-active {
    color: var(--primary, #22d3ee);
    background: color-mix(in srgb, var(--primary, #22d3ee) 14%, transparent);
    border-color: color-mix(in srgb, var(--primary, #22d3ee) 45%, transparent);
  }

  .rv-md-search {
    width: 100%;
    padding: 0.34rem 0.55rem;
    border-radius: 0.3rem;
    font-size: 0.74rem;
    color: #f1f5f9;
    background: #050b0f;
    border: 1px solid rgb(255 255 255 / 0.13);
  }

  .rv-md-search:focus,
  .rv-md-search:focus-visible {
    border-color: var(--primary, #22d3ee);
    outline: 2px solid var(--primary, #22d3ee);
    outline-offset: 1px;
  }

  .rv-md-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0.55rem 0.75rem 0.75rem;
  }

  .rv-md-status {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1.5rem 0.5rem;
    font-size: 0.76rem;
    color: #94a3b8;
    text-align: center;
  }

  .rv-md-status.is-error {
    color: #fca5a5;
  }

  .rv-md-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.35rem;
  }

  .rv-clip-btn {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.14rem;
    min-height: 2.5rem;
    padding: 0.38rem 0.5rem;
    border-radius: 0.34rem;
    text-align: left;
    color: #e2e8f0;
    background: rgb(255 255 255 / 0.04);
    border: 1px solid rgb(255 255 255 / 0.09);
    cursor: pointer;
    transition: background 0.14s ease, border-color 0.14s ease;
  }

  .rv-clip-btn:hover {
    background: color-mix(in srgb, var(--primary, #22d3ee) 10%, transparent);
    border-color: color-mix(in srgb, var(--primary, #22d3ee) 42%, transparent);
  }

  .rv-clip-btn.is-selected {
    background: rgb(52 211 153 / 0.15);
    border-color: rgb(52 211 153 / 0.65);
    color: #ecfdf5;
  }

  .rv-clip-name {
    font-size: 0.73rem;
    font-weight: 600;
    line-height: 1.2;
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .rv-clip-live {
    font-size: 0.62rem;
    color: #34d399;
  }

  .rv-clip-meta {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.62rem;
    color: #94a3b8;
  }

  /* Live Bottom Telemetry & Inspection Info Bar */
  .rv-infobar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1.25rem;
    padding: 0.55rem 0.95rem;
    background: linear-gradient(180deg, rgb(8 14 20 / 0.98), rgb(5 10 15 / 0.99));
    border-top: 1px solid var(--hairline, rgb(255 255 255 / 0.09));
    min-width: 0;
  }

  .rv-ib-cell {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
  }

  .rv-ib-motion {
    flex: 1 1 18rem;
    min-width: 0;
  }

  .rv-ib-label {
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: var(--text-color-muted, #94a3b8);
    flex-shrink: 0;
  }

  .rv-ib-val {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.75rem;
    font-weight: 500;
    color: #e2e8f0;
    min-width: 0;
  }

  .rv-ib-val.is-accent {
    color: var(--primary, #22d3ee);
  }

  .rv-ib-pip {
    width: 0.35rem;
    height: 0.75rem;
    border-radius: 1px;
    flex-shrink: 0;
  }
  .rv-ib-pip.is-v1,
  .rv-ib-pips i.is-v1 {
    background: var(--lineage-v1, #3b82f6);
  }
  .rv-ib-pip.is-v2,
  .rv-ib-pips i.is-v2 {
    background: var(--lineage-v2, #e11d48);
  }
  .rv-ib-pip.is-v3,
  .rv-ib-pips i.is-v3 {
    background: var(--lineage-v3, #f59e0b);
  }

  .rv-ib-pips {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex-shrink: 0;
  }
  .rv-ib-pips i {
    display: block;
    width: 0.25rem;
    height: 0.75rem;
    border-radius: 1px;
  }

  .rv-ib-state-dot {
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: rgb(148 163 184 / 0.55);
    flex-shrink: 0;
  }
  .rv-ib-state-dot.is-playing {
    background: var(--signal-live, #34d399);
    box-shadow: 0 0 0 2px rgb(52 211 153 / 0.18);
  }
  .rv-ib-state-dot.is-paused {
    background: #fbbf24;
  }

  .rv-ib-motion-text {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rv-ib-cmd {
    max-width: 17rem;
    padding: 0.1rem 0.38rem;
    border-radius: 2px;
    background: rgb(15 24 34 / 0.85);
    border: 1px solid rgb(255 255 255 / 0.09);
    font-family: var(--font-mono-tech, ui-monospace, monospace);
    font-size: 0.675rem;
    color: #94a3b8;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .rv-ib-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.78rem;
    font-weight: 600;
    flex-shrink: 0;
  }

  .rv-ib-links a,
  .rv-link-btn {
    color: var(--primary, #22d3ee);
    text-decoration: none;
    white-space: nowrap;
    background: transparent;
    border: 0;
    padding: 0;
    font: inherit;
    cursor: pointer;
  }

  .rv-segmented button:focus-visible,
  .rv-motion-toggle:focus-visible,
  .rv-camera-trigger:focus-visible,
  .rv-cp-chip:focus-visible,
  .rv-cp-btn:focus-visible,
  .rv-back-lineup:focus-visible,
  .rv-md-close:focus-visible,
  .rv-md-lineup-target button:focus-visible,
  .rv-md-speed-chip:focus-visible,
  .rv-md-play-btn:focus-visible,
  .rv-md-util-btn:focus-visible,
  .rv-md-tabs button:focus-visible,
  .rv-clip-btn:focus-visible,
  .rv-ib-links a:focus-visible,
  .rv-link-btn:focus-visible,
  .rv-explode-slider input[type='range']:focus-visible,
  .rv-md-scrubber:focus-visible {
    outline: 2px solid var(--primary, #22d3ee);
    outline-offset: 2px;
  }

  .rv-ib-links a:hover,
  .rv-link-btn:hover {
    text-decoration: underline;
  }

  .rv-caption {
    margin: 0;
    padding: 0.55rem 1rem 0.7rem;
    background: #070f14;
    border-top: 1px solid rgb(255 255 255 / 0.06);
    font-size: 0.78rem;
    line-height: 1.45;
    color: #94a3b8;
  }

  @media (max-width: 860px) {
    .rv-workspace.is-drawer-open {
      grid-template-columns: minmax(0, 1fr);
    }
    .rv-motion-drawer {
      height: auto;
      max-height: 360px;
      border-left: 0;
      border-top: 1px solid rgb(255 255 255 / 0.1);
    }
    .robot-viewer.is-compact .rv-motion-drawer {
      height: auto;
      max-height: 350px;
    }
  }

  @media (max-width: 767px), (pointer: coarse) {
    .rv-segmented button,
    .rv-variant-btn,
    .rv-motion-toggle,
    .rv-camera-trigger,
    .rv-cp-chip,
    .rv-cp-btn,
    .rv-back-lineup,
    .rv-touch-toggle,
    .rv-touch-toggle.is-active,
    .rv-md-play-btn,
    .rv-md-util-btn,
    .rv-md-tabs button,
    .rv-md-speed-chip,
    .rv-md-lineup-target button,
    .rv-clip-btn,
    .rv-md-search {
      min-height: 44px;
    }
    .rv-icon-btn,
    .rv-md-close {
      min-width: 44px;
      min-height: 44px;
    }
  }

  @media (max-width: 680px) {
    .robot-viewer.is-hero-embed .rv-stage {
      height: clamp(290px, 39vh, 350px);
    }
    .robot-viewer.is-hero-embed .rv-motion-drawer {
      height: auto;
      max-height: 350px;
    }
    .rv-camera-menu-wrap {
      top: 0.45rem;
      right: 0.45rem;
    }
    .rv-camera-popover {
      width: min(15.5rem, calc(100vw - 2.5rem));
    }
    .rv-cp-presets {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .rv-topbar {
      padding: 0.6rem 0.75rem;
      gap: 0.45rem;
    }
    .rv-topbar-actions {
      width: 100%;
      justify-content: space-between;
    }
    .rv-segmented {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.25fr);
    }
    .rv-segmented button {
      min-height: 44px;
      padding: 0.25rem 0.2rem;
      font-size: var(--text-xs-mono, 0.75rem);
      text-align: center;
      white-space: nowrap;
    }
    .rv-motion-toggle {
      min-height: 44px;
      padding: 0 0.7rem;
    }
    .rv-motion-label {
      display: none;
    }
    .rv-hud-top-left {
      top: 0.45rem;
      left: 0.45rem;
    }
    .rv-hud-top-right {
      top: 0.45rem;
      right: 0.45rem;
    }
    .rv-camera-bar {
      bottom: 0.45rem;
      right: 0.45rem;
    }
    .rv-touch-toggle {
      bottom: 0.45rem;
      left: 0.45rem;
      min-height: 44px;
    }
    .rv-touch-toggle.is-active {
      min-height: 44px;
      padding: 0 0.65rem;
      gap: 0.32rem;
      font-size: 0.74rem;
    }
    .rv-icon-btn {
      width: 44px;
      height: 44px;
    }
    .rv-zoom-btn {
      display: none;
    }
    .rv-explode-slider input[type='range'] {
      width: 3.3rem;
    }
    .rv-md-play-btn,
    .rv-md-util-btn,
    .rv-md-tabs button,
    .rv-md-speed-chip {
      min-height: 44px;
    }
    .rv-infobar {
      padding: 0.5rem 0.75rem;
      gap: 0.35rem 0.9rem;
    }
    .rv-ib-cmd {
      display: none;
    }
  }
</style>
