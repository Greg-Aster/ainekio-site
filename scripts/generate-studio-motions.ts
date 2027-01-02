/**
 * Generate authoritative 3D Studio motion libraries (`ainekio-v{1,2,3}-motions.json`)
 * directly from:
 *   1. 500 Hz MuJoCo WASM + ESP32-P4 Firmware WASM + MicroDuck v22 / V1 / V3 neural gaits
 *   2. 500 Hz HeadlessMuJoCoOracle + NeuralPose v11 (`neural-pose-v11-expressive` + `freestyle-dsl-v1`
 *      preset routines, emotes, and poses) via `scripts/record-v11-dsl-clips.py`
 *
 * Usage:
 *   pnpm prepare:motions
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as THREE from 'three'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const REPO_ROOT = path.resolve(__dirname, '..')
const SIBLING_AINEKIO = path.resolve(REPO_ROOT, '../Ainekio')
const AINEKIO_ROOT =
  process.env.AINEKIO_ROOT ||
  (fs.existsSync(SIBLING_AINEKIO) ? SIBLING_AINEKIO : '/home/greggles/Ainekio')
const AINEKIO_PYTHON = path.join(
  AINEKIO_ROOT,
  'build/microduck-training-env/bin/python',
)
const V11_RECORDER_PY = path.resolve(__dirname, 'record-v11-dsl-clips.py')
const SIM_PUBLIC_DIR = path.join(AINEKIO_ROOT, 'apps/simulator/public')
const SIM_WORKER_PATH = path.join(
  AINEKIO_ROOT,
  'apps/simulator/src/sim/mujocoWorker.ts',
)
const OUT_MODELS_DIR = path.resolve(REPO_ROOT, 'public/models')

function readGlbRootY(glbFile: string, nodeName: string): number {
  const buf = fs.readFileSync(glbFile)
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
    nodes?: Array<{ name?: string; translation?: [number, number, number] }>
  }
  const node = gltf.nodes?.find(n => n.name === nodeName)
  return node?.translation?.[1] ?? 0
}

const V1_REST_ROOT_Y = readGlbRootY(
  path.join(OUT_MODELS_DIR, 'ainekio-v1.glb'),
  'RobotRoot',
)
const V2_REST_ROOT_Y = readGlbRootY(
  path.join(OUT_MODELS_DIR, 'ainekio-v2.glb'),
  'RobotRoot',
)
const V3_REST_ROOT_Y = readGlbRootY(
  path.join(OUT_MODELS_DIR, 'ainekio-v3.glb'),
  'V3_RobotRoot',
)
const V2_GLB_BASE_HEIGHT_M = 0.065

interface WorkerState {
  simTimeS: number
  rootPosMj: [number, number, number]
  rootQuatMjWxyz: [number, number, number, number]
  jointsDeg: number[]
  face?: { name: string }
  neural?: {
    activeRole: string
    activeMotionId?: string
  }
}

export type ClipCategory = 'actions' | 'gaits' | 'emotes' | 'poses'

interface MotionClipOut {
  id: string
  label: string
  category: ClipCategory
  featured: boolean
  loop: boolean
  policy?: string
  command?: string
  prompt?: string
  faces?: Array<[number, string]>
  duration: number
  frames: number
  data: string
}

interface RecordedV11Clip {
  id: string
  label: string
  category: ClipCategory
  featured: boolean
  loop: boolean
  policy: string
  command: string
  prompt?: string
  faces?: Array<[number, string]>
  states: WorkerState[]
}

// Minimal Web Worker global shim driving mujocoWorker.ts synchronously at 50 Hz
let workerMsgListener: ((event: { data: unknown }) => void) | null = null
let stepControlFrameFn: (() => void) | null = null
let lastState: WorkerState | null = null
let readyResolved = false
let robotReadyModel: string | null = null
let workerError: string | null = null

const origSetInterval = globalThis.setInterval
;(globalThis as Record<string, unknown>).setInterval = ((
  fn: () => void,
  ms?: number,
) => {
  if (ms === 20 && !stepControlFrameFn) {
    stepControlFrameFn = fn
    return 1 as unknown as ReturnType<typeof setInterval>
  }
  return origSetInterval(fn, ms)
}) as typeof setInterval

const g = globalThis as Record<string, unknown>
g.window = globalThis
g.self = globalThis
g.location = {
  href: pathToFileURL(path.join(SIM_PUBLIC_DIR, 'sim/mujocoWorker.js')).href,
}
g.addEventListener = (
  type: string,
  fn: (event: { data: unknown }) => void,
) => {
  if (type === 'message') workerMsgListener = fn
}
g.postMessage = (msg: Record<string, unknown>) => {
  if (msg.type === 'state') {
    lastState = msg.state as WorkerState
  } else if (msg.type === 'ready') {
    readyResolved = true
  } else if (msg.type === 'robot-ready') {
    robotReadyModel = String(msg.robotModel)
  } else if (msg.type === 'error') {
    workerError = String(msg.message)
  }
}

const origFetch = globalThis.fetch
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.href
        : input.url
  if (urlStr.startsWith('file://')) {
    const cleanUrl = urlStr.split('?')[0] ?? urlStr
    const filePath = fileURLToPath(cleanUrl)
    const bytes = fs.readFileSync(filePath)
    const contentType = filePath.endsWith('.wasm')
      ? 'application/wasm'
      : filePath.endsWith('.json')
        ? 'application/json'
        : 'application/octet-stream'
    return new Response(bytes, {
      status: 200,
      headers: { 'Content-Type': contentType },
    })
  }
  return origFetch(input, init)
}) as typeof fetch

function sendToWorker(msg: Record<string, unknown>) {
  if (!workerMsgListener) throw new Error('Worker listener not attached')
  workerMsgListener({ data: msg })
}

function stepFrames(count50Hz: number): WorkerState[] {
  if (!stepControlFrameFn) throw new Error('stepControlFrame not captured')
  const captured: WorkerState[] = []
  for (let i = 0; i < count50Hz; i++) {
    lastState = null
    stepControlFrameFn()
    if (workerError) throw new Error(`Worker error: ${workerError}`)
    if (lastState) captured.push(lastState)
  }
  return captured
}

async function waitUntil(pred: () => boolean, timeoutMs = 15000) {
  const t0 = Date.now()
  while (!pred()) {
    if (workerError) throw new Error(`Worker error: ${workerError}`)
    if (Date.now() - t0 > timeoutMs)
      throw new Error('Timed out waiting for worker')
    await new Promise(r => setTimeout(r, 15))
  }
}

const tmpQuat = new THREE.Quaternion()
const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ')

function clampInt16(val: number): number {
  return Math.max(-32768, Math.min(32767, Math.round(val)))
}

function packFramesToClip(
  robot: 'v1' | 'v2' | 'v3',
  states50Hz: WorkerState[],
  meta: Omit<MotionClipOut, 'duration' | 'frames' | 'data'>,
): MotionClipOut {
  const sampled: WorkerState[] = []
  for (let i = 0; i < states50Hz.length; i += 2) {
    sampled.push(states50Hz[i]!)
  }
  if (sampled.length < 2 && states50Hz.length > 0) {
    sampled.push(states50Hz[states50Hz.length - 1]!)
  }

  const stride = robot === 'v1' ? 14 : 18
  const out = new Int16Array(sampled.length * stride)

  const originX = sampled[0]!.rootPosMj[0]
  const originY = sampled[0]!.rootPosMj[1]
  const [w0, x0, y0, z0] = sampled[0]!.rootQuatMjWxyz
  tmpQuat.set(y0, z0, x0, w0)
  tmpEuler.setFromQuaternion(tmpQuat, 'YXZ')
  const yaw0 = tmpEuler.y
  const invYawQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    -yaw0,
  )
  const cosY = Math.cos(-yaw0)
  const sinY = Math.sin(-yaw0)

  let prevYaw = 0
  for (let f = 0; f < sampled.length; f++) {
    const st = sampled[f]!
    const base = f * stride

    const rawDxM = st.rootPosMj[0] - originX
    const rawDyM = st.rootPosMj[1] - originY
    const relFwdMm = (rawDxM * cosY - rawDyM * sinY) * 1000
    const relLatMm = (rawDxM * sinY + rawDyM * cosY) * 1000
    const mz = st.rootPosMj[2]

    let tyMeters = 0
    if (robot === 'v2') {
      tyMeters = mz - V2_GLB_BASE_HEIGHT_M - V2_REST_ROOT_Y
    } else if (robot === 'v1') {
      tyMeters = mz - V1_REST_ROOT_Y
    } else {
      tyMeters = mz - V3_REST_ROOT_Y
    }

    const [qw, qx, qy, qz] = st.rootQuatMjWxyz
    tmpQuat.set(qy, qz, qx, qw)
    tmpQuat.premultiply(invYawQuat)
    tmpEuler.setFromQuaternion(tmpQuat, 'YXZ')

    let yawUnwrapped = tmpEuler.y
    while (yawUnwrapped - prevYaw > Math.PI) yawUnwrapped -= Math.PI * 2
    while (yawUnwrapped - prevYaw < -Math.PI) yawUnwrapped += Math.PI * 2
    prevYaw = yawUnwrapped

    out[base + 0] = clampInt16(relFwdMm / 0.2)
    out[base + 1] = clampInt16(relLatMm / 0.2)
    out[base + 2] = clampInt16((tyMeters * 1000) / 0.2)
    out[base + 3] = clampInt16(tmpEuler.z * 1000)
    out[base + 4] = clampInt16(tmpEuler.x * 1000)
    out[base + 5] = clampInt16(yawUnwrapped * 1000)

    if (robot === 'v1') {
      const j = st.jointsDeg
      const flHip = 45 - (j[2] ?? 0)
      const flKnee = j[6] ?? 0
      const frHip = 135 + (j[0] ?? 0)
      const frKnee = 180 - (j[5] ?? 0)
      const rlHip = 135 - (j[3] ?? 0)
      const rlKnee = 180 - (j[7] ?? 0)
      const rrHip = 45 + (j[1] ?? 0)
      const rrKnee = j[4] ?? 0

      out[base + 6] = clampInt16(flHip * 10)
      out[base + 7] = clampInt16(flKnee * 10)
      out[base + 8] = clampInt16(frHip * 10)
      out[base + 9] = clampInt16(frKnee * 10)
      out[base + 10] = clampInt16(rlHip * 10)
      out[base + 11] = clampInt16(rlKnee * 10)
      out[base + 12] = clampInt16(rrHip * 10)
      out[base + 13] = clampInt16(rrKnee * 10)
    } else {
      for (let k = 0; k < 12; k++) {
        out[base + 6 + k] = clampInt16((st.jointsDeg[k] ?? 0) * 10)
      }
    }
  }

  const sampleFps = 25
  const duration = Math.round(((sampled.length - 1) / sampleFps) * 100) / 100
  const bytes = Buffer.from(out.buffer, out.byteOffset, out.byteLength)
  return {
    ...meta,
    duration,
    frames: sampled.length,
    data: bytes.toString('base64'),
  }
}

interface GaitSpec {
  id: string
  label: string
  forward: number
  lateral: number
  turn: number
  speed: number
  featured: boolean
  warmupSec: number
  recordSec: number
  command: string
}

const GAIT_SPECS_V2: GaitSpec[] = [
  { id: 'walk', label: 'Neural Walk Forward', forward: 100, lateral: 0, turn: 0, speed: 100, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=100 spd=100' },
  { id: 'walk_fast', label: 'Neural Brisk Trot', forward: 100, lateral: 0, turn: 0, speed: 135, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=100 spd=135' },
  { id: 'walk_backward', label: 'Neural Walk Reverse', forward: -100, lateral: 0, turn: 0, speed: 100, featured: false, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=-100 spd=100' },
  { id: 'strafe_left', label: 'Neural Strafe Left', forward: 0, lateral: 100, turn: 0, speed: 100, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk lat=100 spd=100' },
  { id: 'strafe_right', label: 'Neural Strafe Right', forward: 0, lateral: -100, turn: 0, speed: 100, featured: false, warmupSec: 1.2, recordSec: 4.8, command: 'walk lat=-100 spd=100' },
  { id: 'turn_left', label: 'Pure Turn Left', forward: 0, lateral: 0, turn: 100, speed: 100, featured: true, warmupSec: 1.0, recordSec: 5.2, command: 'walk turn=100 spd=100' },
  { id: 'turn_right', label: 'Pure Turn Right', forward: 0, lateral: 0, turn: -100, speed: 100, featured: false, warmupSec: 1.0, recordSec: 5.2, command: 'walk turn=-100 spd=100' },
  { id: 'walk_arc_left', label: 'Curved Walk Left', forward: 85, lateral: 0, turn: 65, speed: 100, featured: false, warmupSec: 1.0, recordSec: 5.2, command: 'walk fwd=85 turn=65 spd=100' },
]

const GAIT_SPECS_V1_V3: GaitSpec[] = [
  { id: 'walk_forward', label: 'Neural Walk Forward', forward: 100, lateral: 0, turn: 0, speed: 100, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=100 spd=100' },
  { id: 'walk_fast', label: 'Neural Brisk Trot', forward: 100, lateral: 0, turn: 0, speed: 130, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=100 spd=130' },
  { id: 'walk_backward', label: 'Neural Walk Reverse', forward: -100, lateral: 0, turn: 0, speed: 100, featured: false, warmupSec: 1.2, recordSec: 4.8, command: 'walk fwd=-100 spd=100' },
  { id: 'strafe_left', label: 'Neural Strafe Left', forward: 0, lateral: 100, turn: 0, speed: 100, featured: true, warmupSec: 1.2, recordSec: 4.8, command: 'walk lat=100 spd=100' },
  { id: 'strafe_right', label: 'Neural Strafe Right', forward: 0, lateral: -100, turn: 0, speed: 100, featured: false, warmupSec: 1.2, recordSec: 4.8, command: 'walk lat=-100 spd=100' },
  { id: 'turn_left', label: 'Neural Turn Left', forward: 0, lateral: 0, turn: 100, speed: 100, featured: true, warmupSec: 1.0, recordSec: 5.2, command: 'walk turn=100 spd=100' },
  { id: 'turn_right', label: 'Neural Turn Right', forward: 0, lateral: 0, turn: -100, speed: 100, featured: false, warmupSec: 1.0, recordSec: 5.2, command: 'walk turn=-100 spd=100' },
  { id: 'walk_arc_left', label: 'Curved Walk Left', forward: 85, lateral: 0, turn: 65, speed: 100, featured: false, warmupSec: 1.0, recordSec: 5.2, command: 'walk fwd=85 turn=65 spd=100' },
]

const V1_V3_POSE_META: Array<{
  id: string
  label: string
  category: 'poses' | 'emotes'
  featured: boolean
  loop: boolean
  holdSec: number
  returnToStand: boolean
  command: string
}> = [
  { id: 'stand', label: 'Stand (Calibrated)', category: 'poses', featured: false, loop: false, holdSec: 1.0, returnToStand: false, command: 'stance stand' },
  { id: 'sit', label: 'Sit', category: 'poses', featured: true, loop: false, holdSec: 2.2, returnToStand: false, command: 'stance sit' },
  { id: 'lay_down', label: 'Lay Down', category: 'poses', featured: true, loop: false, holdSec: 2.2, returnToStand: false, command: 'stance lay_down' },
  { id: 'crouch', label: 'Crouch', category: 'poses', featured: true, loop: false, holdSec: 2.0, returnToStand: false, command: 'stance crouch' },
  { id: 'wave_fr', label: 'Wave Right Paw', category: 'emotes', featured: true, loop: true, holdSec: 3.5, returnToStand: true, command: 'wave fr; stance stand' },
  { id: 'wave_fl', label: 'Wave Left Paw', category: 'emotes', featured: true, loop: true, holdSec: 3.5, returnToStand: true, command: 'wave fl; stance stand' },
  { id: 'bow', label: 'Play Bow', category: 'emotes', featured: true, loop: true, holdSec: 2.4, returnToStand: true, command: 'bow; stance stand' },
  { id: 'stretch', label: 'Full Stretch', category: 'emotes', featured: true, loop: true, holdSec: 2.6, returnToStand: true, command: 'stretch; stance stand' },
]

interface V1V3ComboStep {
  kind: 'walk' | 'pose'
  motionId?: string
  forward?: number
  lateral?: number
  turn?: number
  speed?: number
  sec: number
  face: string
}

const V1_V3_ACTION_COMBOS: Array<{
  id: string
  label: string
  prompt: string
  command: string
  steps: V1V3ComboStep[]
}> = [
  {
    id: 'patrol_greet',
    label: 'Walk Up, Bow & Wave',
    prompt: 'Walk forward to greet me, bow politely, and wave.',
    command: 'step fwd n=2; bow; wave fr; stance stand',
    steps: [
      { kind: 'walk', forward: 100, lateral: 0, turn: 0, speed: 100, sec: 2.2, face: 'walk' },
      { kind: 'pose', motionId: 'stand', sec: 0.7, face: 'curious' },
      { kind: 'pose', motionId: 'bow', sec: 2.0, face: 'bow' },
      { kind: 'pose', motionId: 'wave_fr', sec: 2.8, face: 'happy' },
      { kind: 'pose', motionId: 'stand', sec: 1.1, face: 'stand' },
    ],
  },
  {
    id: 'scout_scan',
    label: 'Scout Turn & Crouch Scan',
    prompt: 'Turn to check the room, crouch low, then wave.',
    command: 'step turn_l deg=60; stance crouch; stance stand; wave fl',
    steps: [
      { kind: 'walk', forward: 0, lateral: 0, turn: 100, speed: 100, sec: 1.8, face: 'curious' },
      { kind: 'pose', motionId: 'crouch', sec: 1.7, face: 'crouch' },
      { kind: 'pose', motionId: 'stand', sec: 0.9, face: 'surprised' },
      { kind: 'pose', motionId: 'wave_fl', sec: 2.6, face: 'wave' },
      { kind: 'pose', motionId: 'stand', sec: 1.0, face: 'happy' },
    ],
  },
  {
    id: 'double_paw_greet',
    label: 'Double-Paw Greeting & Bow',
    prompt: 'Wave with both front paws in turn and take a bow.',
    command: 'wave fr; wave fl; bow; stance stand',
    steps: [
      { kind: 'pose', motionId: 'wave_fr', sec: 2.6, face: 'wave' },
      { kind: 'pose', motionId: 'stand', sec: 0.6, face: 'happy' },
      { kind: 'pose', motionId: 'wave_fl', sec: 2.6, face: 'excited' },
      { kind: 'pose', motionId: 'bow', sec: 2.0, face: 'bow' },
      { kind: 'pose', motionId: 'stand', sec: 1.0, face: 'love' },
    ],
  },
  {
    id: 'morning_routine',
    label: 'Morning Stretch & Sit',
    prompt: 'Do a big morning stretch, bow, and sit calmly.',
    command: 'stretch; bow; stance sit; hold 1.2; stance stand',
    steps: [
      { kind: 'pose', motionId: 'stretch', sec: 2.4, face: 'stretch' },
      { kind: 'pose', motionId: 'bow', sec: 1.8, face: 'happy' },
      { kind: 'pose', motionId: 'sit', sec: 2.2, face: 'love' },
      { kind: 'pose', motionId: 'stand', sec: 1.2, face: 'stand' },
    ],
  },
]

async function switchRobot(model: 'v1' | 'v2' | 'v3', spawnZ: number) {
  robotReadyModel = null
  sendToWorker({
    type: 'set-robot',
    robotModel: model,
    obstaclesMj: [],
    spawnMj: [0, 0, spawnZ],
    collidersMj: [],
    useDefaultFloorPlane: true,
    dynamicProps: [],
  })
  await waitUntil(() => robotReadyModel === model)
}

function resetAndSettle(spawnZ: number, settleFrames = 40) {
  sendToWorker({ type: 'reset-pose', spawnMj: [0, 0, spawnZ] })
  if (settleFrames > 0) stepFrames(settleFrames)
}

async function warmupPosePolicy(firstMotionId: string, spawnZ: number) {
  resetAndSettle(spawnZ, 25)
  sendToWorker({ type: 'neural-pose', motionId: firstMotionId })
  await new Promise(r => setTimeout(r, 80))
  stepFrames(10)
}

function recordV1V3Combos(
  robot: 'v1' | 'v3',
  spawnZ: number,
  policyLabel: string,
): MotionClipOut[] {
  const out: MotionClipOut[] = []
  for (const combo of V1_V3_ACTION_COMBOS) {
    resetAndSettle(spawnZ, 42)
    const recorded: WorkerState[] = []
    const faces: Array<[number, string]> = []
    for (const st of combo.steps) {
      const tSec = Math.round(recorded.length * 0.02 * 100) / 100
      faces.push([tSec, st.face])
      if (st.kind === 'walk') {
        sendToWorker({
          type: 'neural-walk',
          forward: st.forward ?? 0,
          lateral: st.lateral ?? 0,
          turn: st.turn ?? 0,
          speed: st.speed ?? 100,
        })
      } else {
        sendToWorker({ type: 'neural-pose', motionId: st.motionId ?? 'stand' })
      }
      recorded.push(...stepFrames(Math.max(1, Math.round(st.sec * 50))))
    }
    out.push(
      packFramesToClip(robot, recorded, {
        id: combo.id,
        label: combo.label,
        category: 'actions',
        featured: true,
        loop: true,
        policy: policyLabel,
        command: combo.command,
        prompt: combo.prompt,
        faces,
      }),
    )
  }
  return out
}

function recordNeuralPoseV11Clips(): RecordedV11Clip[] {
  const tmpFile = path.join(
    os.tmpdir(),
    `ainekio-v11-studio-${process.pid}.json`,
  )
  console.log('Recording 500 Hz MuJoCo NeuralPose v11 + freestyle-dsl-v1 clips...')
  execFileSync(AINEKIO_PYTHON, [V11_RECORDER_PY, tmpFile], {
    stdio: 'inherit',
  })
  const raw = JSON.parse(fs.readFileSync(tmpFile, 'utf8')) as RecordedV11Clip[]
  fs.unlinkSync(tmpFile)
  return raw
}

async function main() {
  const v11Recorded = recordNeuralPoseV11Clips()

  await import(pathToFileURL(SIM_WORKER_PATH).href)

  const baseFileUrl = pathToFileURL(SIM_PUBLIC_DIR).href
  sendToWorker({
    type: 'init',
    baseUrl: baseFileUrl,
    obstaclesMj: [],
    spawnMj: [0, 0, 0.066],
    collidersMj: [],
    useDefaultFloorPlane: true,
    dynamicProps: [],
  })
  await waitUntil(() => readyResolved)
  console.log('Initialized 500 Hz MuJoCo + Firmware + MicroDuck v22 runtime.')

  // --- 1. GENERATE V2 ("Kanzagroth" & "Berkowitz": microduck-v22-pure-turn-p4 + neural-pose-v11-expressive) ---
  await warmupPosePolicy('stand', 0.066)
  const v2Clips: MotionClipOut[] = []

  // Pack NeuralPose v11 multi-step preset actions first so Featured showcases v11 choreography immediately
  for (const c of v11Recorded.filter(x => x.category === 'actions')) {
    v2Clips.push(
      packFramesToClip('v2', c.states, {
        id: c.id,
        label: c.label,
        category: 'actions',
        featured: c.featured,
        loop: c.loop,
        policy: c.policy,
        command: c.command,
        prompt: c.prompt,
        faces: c.faces,
      }),
    )
  }

  // Pack MicroDuck v22 pure-turn & omni walking gaits
  for (const g of GAIT_SPECS_V2) {
    resetAndSettle(0.066, 45)
    sendToWorker({
      type: 'neural-walk',
      forward: g.forward,
      lateral: g.lateral,
      turn: g.turn,
      speed: g.speed,
    })
    stepFrames(Math.round(g.warmupSec * 50))
    const recorded = stepFrames(Math.round(g.recordSec * 50))
    v2Clips.push(
      packFramesToClip('v2', recorded, {
        id: g.id,
        label: g.label,
        category: 'gaits',
        featured: g.featured,
        loop: true,
        policy: 'MicroDuck v22',
        command: g.command,
      }),
    )
  }

  // Pack NeuralPose v11 emotes and postures
  for (const c of v11Recorded.filter(x => x.category !== 'actions')) {
    v2Clips.push(
      packFramesToClip('v2', c.states, {
        id: c.id,
        label: c.label,
        category: c.category,
        featured: c.featured,
        loop: c.loop,
        policy: c.policy,
        command: c.command,
        prompt: c.prompt,
        faces: c.faces,
      }),
    )
  }

  const v2Payload = {
    robot: 'v2',
    version: 4,
    policyGait: 'microduck-v22-pure-turn-p4',
    policyPose: 'neural-pose-v11-expressive',
    sampleFps: 25,
    stride: 18,
    clips: v2Clips,
  }
  const v2Path = path.join(OUT_MODELS_DIR, 'ainekio-v2-motions.json')
  fs.writeFileSync(v2Path, JSON.stringify(v2Payload))
  console.log(
    `Wrote ${v2Path} (${v2Clips.length} clips, ${(fs.statSync(v2Path).size / 1024).toFixed(1)} KB)`,
  )

  // --- 2. GENERATE V1 (8-Servo ESP32-P4: v1-microduck-p4 + neural_pose_v1 + preset sequences) ---
  await switchRobot('v1', 0.058)
  await warmupPosePolicy('stand', 0.058)
  const v1Clips: MotionClipOut[] = []

  v1Clips.push(
    ...recordV1V3Combos('v1', 0.058, 'MicroDuck P4 + NeuralPose V1'),
  )

  for (const g of GAIT_SPECS_V1_V3) {
    resetAndSettle(0.058, 40)
    sendToWorker({
      type: 'neural-walk',
      forward: g.forward,
      lateral: g.lateral,
      turn: g.turn,
      speed: g.speed,
    })
    stepFrames(Math.round(g.warmupSec * 50))
    const recorded = stepFrames(Math.round(g.recordSec * 50))
    v1Clips.push(
      packFramesToClip('v1', recorded, {
        id: g.id,
        label: g.label,
        category: 'gaits',
        featured: g.featured,
        loop: true,
        policy: 'MicroDuck V1 (1.8 Hz)',
        command: g.command,
      }),
    )
  }

  for (const p of V1_V3_POSE_META) {
    resetAndSettle(0.058, 40)
    sendToWorker({ type: 'neural-pose', motionId: p.id })
    const recorded = stepFrames(Math.round(p.holdSec * 50))
    if (p.returnToStand) {
      sendToWorker({ type: 'neural-pose', motionId: 'stand' })
      recorded.push(...stepFrames(60))
    }
    v1Clips.push(
      packFramesToClip('v1', recorded, {
        id: p.id,
        label: p.label,
        category: p.category,
        featured: p.featured,
        loop: p.loop,
        policy: 'NeuralPose V1',
        command: p.command,
      }),
    )
  }

  const v1Payload = {
    robot: 'v1',
    version: 4,
    policyGait: 'v1-microduck-p4',
    policyPose: 'neural_pose_v1',
    sampleFps: 25,
    stride: 14,
    clips: v1Clips,
  }
  const v1Path = path.join(OUT_MODELS_DIR, 'ainekio-v1-motions.json')
  fs.writeFileSync(v1Path, JSON.stringify(v1Payload))
  console.log(
    `Wrote ${v1Path} (${v1Clips.length} clips, ${(fs.statSync(v1Path).size / 1024).toFixed(1)} KB)`,
  )

  // --- 3. GENERATE V3 ("Killdozer" Option A-1 + Crawler Ankles: v3-microduck-p4 + neural_pose_v3 + preset sequences) ---
  await switchRobot('v3', 0.182)
  await warmupPosePolicy('stand', 0.182)
  const v3Clips: MotionClipOut[] = []

  v3Clips.push(
    ...recordV1V3Combos('v3', 0.182, 'MicroDuck V3 + NeuralPose V3'),
  )

  for (const g of GAIT_SPECS_V1_V3) {
    resetAndSettle(0.182, 45)
    sendToWorker({
      type: 'neural-walk',
      forward: g.forward,
      lateral: g.lateral,
      turn: g.turn,
      speed: g.speed,
    })
    stepFrames(Math.round(g.warmupSec * 50))
    const recorded = stepFrames(Math.round(g.recordSec * 50))
    v3Clips.push(
      packFramesToClip('v3', recorded, {
        id: g.id,
        label: g.label,
        category: 'gaits',
        featured: g.featured,
        loop: true,
        policy: 'MicroDuck V3',
        command: g.command,
      }),
    )
  }

  for (const p of V1_V3_POSE_META) {
    resetAndSettle(0.182, 45)
    sendToWorker({ type: 'neural-pose', motionId: p.id })
    const recorded = stepFrames(Math.round(p.holdSec * 50))
    if (p.returnToStand) {
      sendToWorker({ type: 'neural-pose', motionId: 'stand' })
      recorded.push(...stepFrames(65))
    }
    v3Clips.push(
      packFramesToClip('v3', recorded, {
        id: p.id,
        label: p.label,
        category: p.category,
        featured: p.featured,
        loop: p.loop,
        policy: 'NeuralPose V3',
        command: p.command,
      }),
    )
  }

  const v3Payload = {
    robot: 'v3',
    version: 4,
    policyGait: 'v3-microduck-p4',
    policyPose: 'neural_pose_v3',
    sampleFps: 25,
    stride: 18,
    clips: v3Clips,
  }
  const v3Path = path.join(OUT_MODELS_DIR, 'ainekio-v3-motions.json')
  fs.writeFileSync(v3Path, JSON.stringify(v3Payload))
  console.log(
    `Wrote ${v3Path} (${v3Clips.length} clips, ${(fs.statSync(v3Path).size / 1024).toFixed(1)} KB)`,
  )

  process.exit(0)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
