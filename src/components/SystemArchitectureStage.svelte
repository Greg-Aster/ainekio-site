<script lang="ts">
import { onDestroy, onMount } from 'svelte'
import {
  type BoxRect,
  DEFAULT_SVG_H,
  DEFAULT_SVG_W,
  type EdgeId,
  FALLBACK_HUB,
  FALLBACK_RECTS,
  type MacroStage,
  type RobotStance,
  SCENARIOS,
  type ScenarioId,
  type ScenarioSpec,
  STAGES,
  type StageId,
  VISOR_SKIN_BUTTON_LABELS,
  computeCircuitEdges,
  makeRect,
} from '../lib/architecture-loop'
import {
  ROBOT_FACE_STYLES,
  type RobotFacePreviewRenderer,
  type RobotFaceStyleId,
  createRobotFacePreview,
} from '../lib/robot-faces'
import { url } from '../utils/url-utils'

type TourMode = 'auto-tour' | 'locked-flow'
type KiolecSubTab = 'synth' | 'packet'

const STAGE_BY_ID = new Map<StageId, MacroStage>(STAGES.map(s => [s.id, s]))
const SCENARIO_BY_ID = new Map<ScenarioId, ScenarioSpec>(
  SCENARIOS.map(sc => [sc.id, sc]),
)

let rootEl: HTMLElement | null = null
let stadiumEl: HTMLElement | null = null
let visorHubEl: HTMLElement | null = null
let canvasEl: HTMLCanvasElement | null = null
let synthHostEl: HTMLElement | null = null
const stageEls: Partial<Record<StageId, HTMLButtonElement | null>> = {}

let renderer: RobotFacePreviewRenderer | null = null
let observer: IntersectionObserver | null = null
let resizeObserver: ResizeObserver | null = null
let reducedMotionMql: MediaQueryList | null = null

let activeScenarioId: ScenarioId = 'voice-turn'
let activeBeatIdx = 0
let inspectedStageId: StageId | null = null
let tourMode: TourMode = 'auto-tour'
let isPlaying = true
let wireJsonExpanded = false
let kiolecSubTab: KiolecSubTab = 'synth'
let kiolecPlaying = false
let kiolecFocused = false

let activeStyleIdx = 0
let activeFace = SCENARIOS[0].beats[0].face
let activeStance: RobotStance = SCENARIOS[0].beats[0].stance
let talkingPreview = Boolean(SCENARIOS[0].beats[0].talking)

let faceStartMs = 0
let lastPaintMs = -1000
let lastTourTickMs = 0
let beatElapsedMs = 0
let beatProgress01 = 0
let rafId = 0
let isVisible = false
let reducedMotion = false

let svgW = DEFAULT_SVG_W
let svgH = DEFAULT_SVG_H
let stageRects: Record<StageId, BoxRect> = FALLBACK_RECTS
let hubRect: BoxRect = FALLBACK_HUB

$: currentScenario = SCENARIO_BY_ID.get(activeScenarioId) ?? SCENARIOS[0]
$: currentBeat =
  currentScenario.beats[activeBeatIdx] ?? currentScenario.beats[0]
$: inspectedStage = inspectedStageId
  ? (STAGE_BY_ID.get(inspectedStageId) ?? null)
  : null
$: currentStyle = ROBOT_FACE_STYLES[activeStyleIdx] ?? ROBOT_FACE_STYLES[0]

$: hasKiolecDeck = inspectedStage
  ? Boolean(inspectedStage.hasKiolecToggle)
  : Boolean(currentScenario.hasKiolecToggle)
$: showSynthNow = hasKiolecDeck && kiolecSubTab === 'synth'

$: participatingStageSet = new Set<StageId>(
  inspectedStage
    ? STAGES.map(s => s.id)
    : currentScenario.participatingStages,
)
$: activeStageSet = new Set<StageId>(
  inspectedStage ? [inspectedStage.id] : currentBeat.activeStages,
)
$: activeEdgeSet = new Set<EdgeId>(
  inspectedStage ? inspectedStage.connectedEdges : currentBeat.activeEdges,
)
$: loopEdgeSet = new Set<EdgeId>(
  inspectedStage ? inspectedStage.connectedEdges : currentScenario.loopEdges,
)

$: tourAdvancing =
  isPlaying &&
  !inspectedStage &&
  !reducedMotion &&
  isVisible &&
  !kiolecPlaying &&
  !kiolecFocused
$: tabProgress01 =
  tourMode === 'auto-tour'
    ? (activeBeatIdx + beatProgress01) / currentScenario.beats.length
    : beatProgress01

$: edges = computeCircuitEdges(stageRects, hubRect, svgW)
$: equatorY = hubRect.cy
$: tap02D = `M ${stageRects['02'].cx} ${stageRects['02'].bottom} L ${hubRect.cx} ${hubRect.top}`
$: tap06D = `M ${stageRects['06'].right - 10} ${stageRects['06'].top} L ${hubRect.left + 14} ${hubRect.bottom}`

function measureStadiumLayout() {
  if (!stadiumEl || !visorHubEl) return
  const base = stadiumEl.getBoundingClientRect()
  if (base.width < 320 || base.height < 200) return

  const nextRects = { ...stageRects }
  for (const stage of STAGES) {
    const el = stageEls[stage.id]
    if (!el) return
    const b = el.getBoundingClientRect()
    if (b.width === 0 || b.height === 0) return
    nextRects[stage.id] = makeRect(
      b.left - base.left,
      b.top - base.top,
      b.width,
      b.height,
    )
  }

  const hb = visorHubEl.getBoundingClientRect()
  svgW = Math.round(base.width)
  svgH = Math.round(base.height)
  stageRects = nextRects
  hubRect = makeRect(hb.left - base.left, hb.top - base.top, hb.width, hb.height)
}

function nowElapsed(): number {
  return typeof performance === 'undefined'
    ? 0
    : Math.max(0, performance.now() - faceStartMs)
}

function applyVisorState(
  face: string,
  talking: boolean,
  stance?: RobotStance,
) {
  const faceChanged = activeFace !== face
  activeFace = face
  talkingPreview = talking
  if (stance) activeStance = stance
  if (faceChanged) {
    faceStartMs = typeof performance !== 'undefined' ? performance.now() : 0
    paintOnce(0)
  } else {
    paintOnce(nowElapsed())
  }
}

function paintOnce(elapsedMs: number) {
  if (!renderer) return
  const styleMeta = ROBOT_FACE_STYLES[activeStyleIdx] ?? ROBOT_FACE_STYLES[0]
  renderer.paint(activeFace, Math.max(0, elapsedMs), {
    style: styleMeta.id as RobotFaceStyleId,
    hueDeg: -1,
    tintAll: false,
    talking: talkingPreview,
  })
}

function advanceBeatOnTimer() {
  const totalBeats = currentScenario.beats.length
  if (activeBeatIdx + 1 < totalBeats) {
    activeBeatIdx += 1
    const beat = currentScenario.beats[activeBeatIdx]
    if (beat) applyVisorState(beat.face, Boolean(beat.talking), beat.stance)
    return
  }

  if (tourMode === 'auto-tour') {
    const curIdx = SCENARIOS.findIndex(s => s.id === activeScenarioId)
    const nextScenario = SCENARIOS[(curIdx + 1) % SCENARIOS.length]
    activeScenarioId = nextScenario.id
    activeBeatIdx = 0
    if (nextScenario.hasKiolecToggle) kiolecSubTab = 'synth'
    const beat = nextScenario.beats[0]
    applyVisorState(beat.face, Boolean(beat.talking), beat.stance)
  } else {
    activeBeatIdx = 0
    const beat = currentScenario.beats[0]
    if (beat) applyVisorState(beat.face, Boolean(beat.talking), beat.stance)
  }
}

function tick(nowMs: number) {
  if (!isVisible || reducedMotion) {
    rafId = 0
    return
  }

  if (nowMs - lastPaintMs >= 66) {
    paintOnce(nowMs - faceStartMs)
    lastPaintMs = nowMs
  }

  if (lastTourTickMs > 0) {
    const dt = Math.min(200, Math.max(0, nowMs - lastTourTickMs))
    if (tourAdvancing) {
      beatElapsedMs += dt
      const dur = currentScenario.beatDurationMs
      if (beatElapsedMs >= dur) {
        beatElapsedMs = 0
        beatProgress01 = 0
        advanceBeatOnTimer()
      } else {
        beatProgress01 = beatElapsedMs / dur
      }
    }
  }
  lastTourTickMs = nowMs

  rafId = requestAnimationFrame(tick)
}

function startLoop() {
  if (reducedMotion || !isVisible || rafId) return
  lastPaintMs = -1000
  lastTourTickMs = typeof performance !== 'undefined' ? performance.now() : 0
  rafId = requestAnimationFrame(tick)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  lastTourTickMs = 0
}

function resetBeatClock() {
  beatElapsedMs = 0
  beatProgress01 = 0
  lastTourTickMs = typeof performance !== 'undefined' ? performance.now() : 0
}

function selectScenarioByUser(id: ScenarioId) {
  const next = SCENARIO_BY_ID.get(id) ?? SCENARIOS[0]
  tourMode = 'locked-flow'
  isPlaying = true
  activeScenarioId = next.id
  activeBeatIdx = 0
  inspectedStageId = null
  if (next.hasKiolecToggle) kiolecSubTab = 'synth'
  resetBeatClock()
  const beat = next.beats[0]
  applyVisorState(beat.face, Boolean(beat.talking), beat.stance)
}

function selectBeatByUser(idx: number) {
  const total = currentScenario.beats.length
  tourMode = 'locked-flow'
  activeBeatIdx = ((idx % total) + total) % total
  inspectedStageId = null
  resetBeatClock()
  const beat = currentScenario.beats[activeBeatIdx]
  if (beat) applyVisorState(beat.face, Boolean(beat.talking), beat.stance)
}

function inspectStage(id: StageId) {
  if (inspectedStageId === id) {
    returnToScenarioTrace()
    return
  }
  tourMode = 'locked-flow'
  inspectedStageId = id
  const stage = STAGE_BY_ID.get(id)
  if (stage?.hasKiolecToggle) kiolecSubTab = 'packet'
  if (stage) applyVisorState(stage.face, Boolean(stage.talking), stage.stance)
}

function returnToScenarioTrace() {
  inspectedStageId = null
  if (currentScenario.hasKiolecToggle) kiolecSubTab = 'synth'
  resetBeatClock()
  applyVisorState(
    currentBeat.face,
    Boolean(currentBeat.talking),
    currentBeat.stance,
  )
}

function resumeAutoTour() {
  inspectedStageId = null
  tourMode = 'auto-tour'
  isPlaying = true
  kiolecFocused = false
  if (currentScenario.hasKiolecToggle) kiolecSubTab = 'synth'
  resetBeatClock()
  applyVisorState(
    currentBeat.face,
    Boolean(currentBeat.talking),
    currentBeat.stance,
  )
}

function togglePlayback() {
  if (inspectedStageId) {
    returnToScenarioTrace()
    isPlaying = true
    return
  }
  if (isPlaying) {
    tourMode = 'locked-flow'
    isPlaying = false
  } else {
    isPlaying = true
    lastTourTickMs = typeof performance !== 'undefined' ? performance.now() : 0
  }
}

function toggleWireJson() {
  tourMode = 'locked-flow'
  wireJsonExpanded = !wireJsonExpanded
}

function selectKiolecSubTab(next: KiolecSubTab) {
  tourMode = 'locked-flow'
  kiolecSubTab = next
}

function selectSkinIdx(idx: number) {
  activeStyleIdx = idx
  paintOnce(nowElapsed())
}

function cycleSkin() {
  activeStyleIdx = (activeStyleIdx + 1) % ROBOT_FACE_STYLES.length
  paintOnce(nowElapsed())
}

function lockOnKiolecInteraction() {
  tourMode = 'locked-flow'
}

function handleSynthFocusIn() {
  tourMode = 'locked-flow'
  kiolecFocused = true
}

function handleSynthFocusOut(e: FocusEvent) {
  const nextTarget = e.relatedTarget as Node | null
  if (!synthHostEl || !nextTarget || !synthHostEl.contains(nextTarget)) {
    kiolecFocused = false
    lastTourTickMs = typeof performance !== 'undefined' ? performance.now() : 0
  }
}

function handleKiolecFace(e: CustomEvent<{ face?: string }>) {
  tourMode = 'locked-flow'
  if (!kiolecPlaying) applyVisorState(e.detail?.face ?? 'thinking', false)
}

function handleKiolecPlay(e: CustomEvent<{ face?: string }>) {
  tourMode = 'locked-flow'
  kiolecPlaying = true
  applyVisorState(e.detail?.face ?? 'talk_happy', true)
}

function handleKiolecStop(e: CustomEvent<{ face?: string }>) {
  kiolecPlaying = false
  lastTourTickMs = typeof performance !== 'undefined' ? performance.now() : 0
  const fallbackFace = inspectedStage ? inspectedStage.face : currentBeat.face
  const fallbackTalk = inspectedStage
    ? Boolean(inspectedStage.talking)
    : Boolean(currentBeat.talking)
  applyVisorState(e.detail?.face ?? fallbackFace, fallbackTalk)
}

function handleReducedMotionChange(event: MediaQueryListEvent) {
  reducedMotion = event.matches
  if (reducedMotion) {
    stopLoop()
    paintOnce(0)
  } else {
    startLoop()
  }
}

onMount(() => {
  if (!canvasEl) return
  reducedMotionMql =
    window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null
  reducedMotion = reducedMotionMql?.matches ?? false
  reducedMotionMql?.addEventListener('change', handleReducedMotionChange)

  faceStartMs = performance.now()
  renderer = createRobotFacePreview(canvasEl, () => paintOnce(nowElapsed()))
  paintOnce(0)

  measureStadiumLayout()
  if (stadiumEl && 'ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(() => measureStadiumLayout())
    resizeObserver.observe(stadiumEl)
  }

  if (rootEl && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      entries => {
        isVisible = entries.some(entry => entry.isIntersecting)
        if (isVisible) {
          measureStadiumLayout()
          startLoop()
        } else {
          stopLoop()
        }
      },
      { rootMargin: '120px' },
    )
    observer.observe(rootEl)
  } else {
    isVisible = true
    startLoop()
  }
})

onDestroy(() => {
  stopLoop()
  reducedMotionMql?.removeEventListener('change', handleReducedMotionChange)
  reducedMotionMql = null
  resizeObserver?.disconnect()
  resizeObserver = null
  observer?.disconnect()
  observer = null
  renderer = null
})
</script>

<div id="architecture" class="arch-shell" bind:this={rootEl}>
  <div class="arch-shell-surface">
    <!-- TOP SCENARIO TOOLBAR -->
    <header class="circuit-topbar">
      <div class="flow-bar-left">
        <span class="flow-eyebrow">SIGNAL FLOW:</span>
        <div class="scenario-tabs" role="tablist" aria-label="Mind and body signal loop scenarios">
          {#each SCENARIOS as sc (sc.id)}
            {@const isCurrent = activeScenarioId === sc.id}
            <button
              type="button"
              role="tab"
              aria-selected={isCurrent && !inspectedStage}
              class="scenario-tab"
              class:is-active={isCurrent}
              on:click={() => selectScenarioByUser(sc.id)}
            >
              {#if sc.pipKind === 'waveform'}
                <svg class="tab-wave-icon" width="11" height="10" viewBox="0 0 11 10" aria-hidden="true">
                  <rect x="0.5" y="3" width="2" height="4" />
                  <rect x="4.5" y="1" width="2" height="8" />
                  <rect x="8.5" y="2.5" width="2" height="5" />
                </svg>
              {:else}
                <span class={`tab-pip is-${sc.pipKind}`} aria-hidden="true"></span>
              {/if}
              <span>{sc.tabLabel}</span>
              {#if isCurrent && !inspectedStage && !reducedMotion}
                <span
                  class="tab-progress-bar"
                  class:is-return={sc.pipKind === 'live'}
                  style={`transform: scaleX(${tabProgress01.toFixed(3)})`}
                  aria-hidden="true"
                ></span>
              {/if}
            </button>
          {/each}
        </div>
      </div>

      <div class="topbar-utilities">
        <span class="trace-status" aria-live="polite">
          <span
            class="status-pip"
            class:is-live={tourAdvancing && tourMode === 'auto-tour'}
            class:is-locked={Boolean(inspectedStage) || (tourAdvancing && tourMode === 'locked-flow')}
            aria-hidden="true"
          ></span>
          {#if inspectedStage}
            <span>STAGE {inspectedStage.id}</span>
          {:else if reducedMotion}
            <span>STATIC</span>
          {:else if !isPlaying}
            <span>PAUSED</span>
          {:else if tourMode === 'auto-tour'}
            <span>AUTO-TOUR</span>
          {:else}
            <span>LOCKED FLOW</span>
          {/if}
        </span>

        {#if tourMode !== 'auto-tour' || inspectedStage}
          <button
            type="button"
            class="util-btn is-accent"
            title="Resume automatic cycling across all four signal flows"
            on:click={resumeAutoTour}
          >
            Auto-Tour
          </button>
        {/if}

        <button
          type="button"
          class="util-btn"
          aria-pressed={!isPlaying && !inspectedStage}
          on:click={togglePlayback}
        >
          {inspectedStage || !isPlaying ? 'Resume' : 'Pause'}
        </button>
      </div>
    </header>

    <!-- SPLIT MAIN STAGE -->
    <div class="circuit-workspace">
      <!-- LEFT ZONE: DUAL-TONE HEMISPHERE CIRCUIT + 5-SKIN TACTILE WASM VISOR HUB -->
      <div class="circuit-canvas-pane">
        <div class="circuit-group">
          <div class="hemisphere-bar is-mind" aria-hidden="true">
            <span class="hemi-label is-mind">AINEKIO OS · LINUX GPU / CPU MIND</span>
            <span class="legend-pair">
              <span class="legend-item"><i class="legend-swatch is-fwd"></i>Forward intent</span>
              <span class="legend-item"><i class="legend-swatch is-ret"></i>Return feedback</span>
            </span>
          </div>

          <div class="loop-stadium" bind:this={stadiumEl}>
            <svg
              class="circuit-svg"
              viewBox={`0 0 ${svgW} ${svgH}`}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <marker id="chev-fwd-dim" viewBox="0 0 9 9" refX="7.2" refY="4.5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                  <path d="M 1.8 1.5 L 7.2 4.5 L 1.8 7.5" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="1.65" stroke-linecap="square" />
                </marker>
                <marker id="chev-fwd" viewBox="0 0 9 9" refX="7.2" refY="4.5" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M 1.8 1.5 L 7.2 4.5 L 1.8 7.5" fill="none" stroke="var(--primary)" stroke-width="2" stroke-linecap="square" />
                </marker>
                <marker id="chev-ret" viewBox="0 0 9 9" refX="7.2" refY="4.5" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M 1.8 1.5 L 7.2 4.5 L 1.8 7.5" fill="none" stroke="var(--signal-live)" stroke-width="2" stroke-linecap="square" />
                </marker>
              </defs>

              <!-- CRISP MIND / BODY EQUATOR DIVIDER FLANKING VISOR HUB -->
              <line x1="8" y1={equatorY} x2={Math.max(14, hubRect.left - 14)} y2={equatorY} class="equator-line" />
              <line x1={Math.min(svgW - 14, hubRect.right + 14)} y1={equatorY} x2={svgW - 8} y2={equatorY} class="equator-line" />

              <path d={tap02D} class="visor-tap" class:is-lit={activeStageSet.has('02')} />
              <path d={tap06D} class="visor-tap is-ret" class:is-lit={activeStageSet.has('06')} />

              {#each edges as edge (edge.id)}
                {@const inScenario = loopEdgeSet.has(edge.id)}
                {@const isFiring = activeEdgeSet.has(edge.id)}
                {#if isFiring}
                  <path
                    d={edge.d}
                    class="conduit-halo"
                    class:is-return={edge.kind === 'return'}
                  />
                {/if}
                <path
                  d={edge.d}
                  class="conduit-base"
                  class:is-scenario={inScenario}
                  class:is-firing={isFiring}
                  class:is-return={edge.kind === 'return'}
                  marker-end={
                    isFiring || inScenario
                      ? edge.kind === 'return'
                        ? 'url(#chev-ret)'
                        : 'url(#chev-fwd)'
                      : 'url(#chev-fwd-dim)'
                  }
                />
                {#if isFiring}
                  <path
                    d={edge.d}
                    pathLength="100"
                    class="comet-tail"
                    class:is-return={edge.kind === 'return'}
                    class:is-fast={Boolean(currentScenario.fastPulse)}
                    class:is-static={!tourAdvancing}
                  />
                  <path
                    d={edge.d}
                    pathLength="100"
                    class="comet-head"
                    class:is-return={edge.kind === 'return'}
                    class:is-fast={Boolean(currentScenario.fastPulse)}
                    class:is-static={!tourAdvancing}
                  />
                {/if}
              {/each}
            </svg>

            <span
              class="bridge-tag is-left"
              class:is-active={activeEdgeSet.has('e06-01') || activeEdgeSet.has('e05-02-ret')}
              aria-hidden="true"
            >
              ↑ WI-FI 6 · 50 Hz IMU
            </span>

            <!-- CENTER WASM VISOR HUB + 5-SKIN HARDWARE PRESET STRIP -->
            <div class="visor-hub" class:is-speaking={talkingPreview} bind:this={visorHubEl}>
              <div class="visor-hud-top" aria-live="polite">
                <span class="visor-hud-label">
                  {#if talkingPreview}
                    <span class="speaking-pip" title="Speaking cadence active" aria-hidden="true"></span>
                  {/if}
                  <strong class="visor-face-key">{activeFace}</strong>
                </span>
                <span class="visor-stance-tag">stance: {activeStance}</span>
              </div>

              <div
                class="visor-screen"
                title="Click to cycle 5 hardware visor skins"
                on:click={cycleSkin}
                aria-hidden="false"
              >
                <canvas
                  bind:this={canvasEl}
                  class="visor-canvas"
                  class:is-pixelated={currentStyle.id === 'retro_oled'}
                  width="320"
                  height="170"
                  aria-label={`Live ${currentStyle.label} WASM robot visor displaying ${activeFace} expression`}
                ></canvas>
              </div>

              <div class="visor-skin-strip" role="group" aria-label="Select hardware visor display skin">
                {#each ROBOT_FACE_STYLES as skin, idx (skin.id)}
                  <button
                    type="button"
                    class="skin-preset-btn"
                    class:is-active={activeStyleIdx === idx}
                    aria-pressed={activeStyleIdx === idx}
                    title={`${skin.label} (${skin.spec})`}
                    on:click={() => selectSkinIdx(idx)}
                  >
                    {VISOR_SKIN_BUTTON_LABELS[skin.id] ?? skin.shortLabel}
                  </button>
                {/each}
              </div>
            </div>

            <span
              class="bridge-tag is-right"
              class:is-active={activeEdgeSet.has('e03-04')}
              aria-hidden="true"
            >
              WS BRIDGE · /env ↓
            </span>

            <!-- 6 DECLUTTERED 2-LINE CIRCUIT NODES WITH ACTIVE SPOTLIGHT -->
            {#each STAGES as stage (stage.id)}
              {@const isActive = activeStageSet.has(stage.id)}
              {@const isLocked = inspectedStageId === stage.id}
              {@const isDimmed = !participatingStageSet.has(stage.id) && !isActive}
              {@const isReturnTone = !inspectedStage && isActive && currentBeat.signal === 'return'}
              <button
                type="button"
                bind:this={stageEls[stage.id]}
                class={`loop-node area-n${stage.id}`}
                class:is-active={isActive}
                class:is-locked={isLocked}
                class:is-dimmed={isDimmed}
                class:is-return={isReturnTone}
                aria-pressed={isLocked}
                on:click={() => inspectStage(stage.id)}
              >
                <span class="node-header-row">
                  <span class="node-badge">
                    <span class="node-led" aria-hidden="true"></span>
                    <span class="node-idx">{stage.id}</span>
                  </span>
                  <span class="node-title">{stage.shortTitle}</span>
                  <span class="node-inspect-icon" aria-hidden="true">
                    <span class="desktop-cue">{isLocked ? '×' : '↗'}</span>
                    <span class="mobile-cue">{stage.mobileFlowHint}</span>
                  </span>
                </span>
                <span class="node-role">{stage.microRole}</span>
              </button>
            {/each}
          </div>

          <div class="hemisphere-bar is-body">
            <span class="hemi-label is-body" aria-hidden="true">AINEKIO BOT · GATEWAY &amp; ESP32-P4 BODY</span>
            <span class="inspect-hint">
              Click any stage 01–06 to inspect internals, contracts &amp; GitHub source
            </span>
          </div>
        </div>
      </div>

      <!-- RIGHT ZONE: 3-LEVEL EYE-PATH INSPECTOR ("HUMAN STORY FIRST, RAW JSON ON DEMAND") -->
      <aside class="inspector-pane" aria-label="Signal trace and subsystem inspector">
        {#if inspectedStage}
          <!-- MODE B: CLICKED STAGE DEEP-DIVE -->
          <div class="inspector-top-stack is-dense">
            <div class="inspector-back-row">
              <button type="button" class="back-trace-btn" on:click={returnToScenarioTrace}>
                ← Back to Live Scenario Trace
              </button>
              <span class="hemisphere-tag">
                {inspectedStage.hemisphere === 'mind' ? 'MIND // HOST' : 'BODY // EDGE'}
              </span>
            </div>

            <div class="stage-heading-group">
              <span class="inspector-eyebrow">STAGE {inspectedStage.id} DEEP-DIVE</span>
              <h3 class="inspector-title">{inspectedStage.fullTitle}</h3>
              <p class="inspector-prose">{inspectedStage.role}</p>
            </div>

            <div class="target-strip">
              <div class="target-row">
                <span class="target-key">RUNS ON</span>
                <span class="target-val">{inspectedStage.where}</span>
              </div>
              <div class="target-row">
                <span class="target-key">CADENCE</span>
                <span class="target-val">{inspectedStage.cadence}</span>
              </div>
              <div class="target-row">
                <span class="target-key">WIRE</span>
                <span class="target-val is-accent">{inspectedStage.protocolTag}</span>
              </div>
            </div>

            {#if hasKiolecDeck}
              <div class="deck-switch-bar">
                <div class="seg-toggle" role="tablist" aria-label="Stage 04 lower view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kiolecSubTab === 'packet'}
                    class="seg-btn"
                    class:is-active={kiolecSubTab === 'packet'}
                    on:click={() => selectKiolecSubTab('packet')}
                  >
                    44-Byte Wire JSON
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kiolecSubTab === 'synth'}
                    class="seg-btn"
                    class:is-active={kiolecSubTab === 'synth'}
                    on:click={() => selectKiolecSubTab('synth')}
                  >
                    KLC2 Synth
                  </button>
                </div>
                <span class="klc-badge">KLC2 · 44 B · 6-bit</span>
              </div>
            {/if}

            {#if !showSynthNow}
              <div class="subsystems-block">
                <span class="block-label">INTERNAL SUBSYSTEMS</span>
                <ul class="subsystem-chips">
                  {#each inspectedStage.subsystems as item (item)}
                    <li class="subsystem-chip">{item}</li>
                  {/each}
                </ul>
              </div>

              <div class="contract-block">
                <div class="contract-line">
                  <span class="contract-dir">IN</span>
                  <code>{inspectedStage.contractIn}</code>
                </div>
                <div class="contract-line is-out">
                  <span class="contract-dir">OUT</span>
                  <code>{inspectedStage.contractOut}</code>
                </div>
              </div>
            {/if}
          </div>
        {:else}
          <!-- MODE A: 3-LEVEL EYE PATH (HEADLINE -> FOCAL STEP CALLOUT -> ON-DEMAND WIRE / LIVE SYNTH) -->
          <div
            class="inspector-top-stack"
            class:is-dense={hasKiolecDeck || wireJsonExpanded}
          >
            <!-- LEVEL 1: SCENARIO HEADLINE & LEAD TAKEAWAY -->
            <div class="stage-heading-group">
              <span class="inspector-eyebrow">
                LIVE SIGNAL TRACE // {currentScenario.tabLabel.toUpperCase()}
              </span>
              <h3 class="inspector-title is-hero">{currentScenario.title}</h3>
              <p class="inspector-prose is-lead">{currentScenario.summary}</p>
            </div>

            <!-- LEVEL 2: FOCAL ACTIVE STEP CARD (PRIMARY READING TARGET) -->
            <div class="beat-timeline" class:is-return={currentBeat.signal === 'return'}>
              <div class="beat-strip" role="group" aria-label={`Trace beats for ${currentScenario.tabLabel}`}>
                {#each currentScenario.beats as beat, idx (beat.shortLabel)}
                  {@const isBeatActive = activeBeatIdx === idx}
                  <button
                    type="button"
                    class="beat-cell"
                    class:is-active={isBeatActive}
                    class:is-return={beat.signal === 'return'}
                    aria-current={isBeatActive ? 'step' : undefined}
                    on:click={() => selectBeatByUser(idx)}
                  >
                    <span class="beat-num">{idx + 1}</span>
                    <span class="beat-lbl">{beat.shortLabel}</span>
                    {#if isBeatActive && !reducedMotion}
                      <span
                        class="beat-progress"
                        style={`transform: scaleX(${beatProgress01.toFixed(3)})`}
                        aria-hidden="true"
                      ></span>
                    {/if}
                  </button>
                {/each}
              </div>

              <div class="beat-hero-body" class:is-return={currentBeat.signal === 'return'}>
                <div class="beat-chip-row">
                  <span class="step-stage-chip">{currentBeat.stageFlowLabel}</span>
                  <span class="step-face-chip">
                    face: {currentBeat.face} · {currentBeat.visorNote}
                  </span>
                </div>
                <p class="beat-hero-copy">{currentBeat.summary}</p>
              </div>
            </div>

            <!-- LEVEL 3: PROGRESSIVE DISCLOSURE WIRE JSON (OR IMMEDIATE KIOLEC SYNTH) -->
            {#if hasKiolecDeck}
              <div class="deck-switch-bar">
                <div class="seg-toggle" role="tablist" aria-label="Kiolec inspector view">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kiolecSubTab === 'synth'}
                    class="seg-btn"
                    class:is-active={kiolecSubTab === 'synth'}
                    on:click={() => selectKiolecSubTab('synth')}
                  >
                    KLC2 Synth
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={kiolecSubTab === 'packet'}
                    class="seg-btn"
                    class:is-active={kiolecSubTab === 'packet'}
                    on:click={() => selectKiolecSubTab('packet')}
                  >
                    44-Byte Wire JSON
                  </button>
                </div>
                <span class="klc-badge">KLC2 · 44 B · 6-bit</span>
              </div>

              {#if kiolecSubTab === 'packet'}
                <pre class="payload-pre"><code>{currentScenario.payloadJson}</code></pre>
              {/if}
            {:else}
              <div class="wire-disclosure">
                <div class="wire-summary-bar">
                  <code class="wire-summary-code">{currentScenario.wireSummary}</code>
                  <button
                    type="button"
                    class="wire-toggle-btn"
                    aria-expanded={wireJsonExpanded}
                    on:click={toggleWireJson}
                  >
                    <span>{wireJsonExpanded ? 'Hide Wire JSON' : 'Inspect Wire JSON'}</span>
                    <span aria-hidden="true">{wireJsonExpanded ? '▴' : '▾'}</span>
                  </button>
                </div>

                {#if wireJsonExpanded}
                  <pre class="payload-pre is-disclosed"><code>{currentScenario.payloadJson}</code></pre>
                {/if}
              </div>
            {/if}
          </div>
        {/if}

        <!-- PERMANENTLY MOUNTED <slot /> (<KiolecPlayer compact />) — NEVER IN {#if} -->
        <div
          bind:this={synthHostEl}
          class="synth-host"
          hidden={!showSynthNow}
          on:pointerdown={lockOnKiolecInteraction}
          on:focusin={handleSynthFocusIn}
          on:focusout={handleSynthFocusOut}
          on:input={lockOnKiolecInteraction}
          on:change={lockOnKiolecInteraction}
          on:kiolec-face={handleKiolecFace}
          on:kiolec-play={handleKiolecPlay}
          on:kiolec-stop={handleKiolecStop}
        >
          <slot />
        </div>

        <!-- FOOTER SOURCE / ARCHITECTURE GUIDE LINKS -->
        <div class="inspector-footer">
          {#if inspectedStage}
            <div class="stage-footer-links">
              <div class="note-links-row">
                {#each inspectedStage.notes as note (note.href)}
                  <a class="note-deep-link" href={url(note.href)}>
                    Read {note.label} →
                  </a>
                {/each}
              </div>
              {#if !showSynthNow}
                <ul class="github-list">
                  {#each inspectedStage.github as src (src.href)}
                    <li>
                      <a
                        class="github-link"
                        href={src.href}
                        title={`${src.repo}/${src.path}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <span class="gh-repo">{src.repo}:</span>
                        <span class="gh-path">{src.path.split('/').slice(-2).join('/')}</span>
                        <span aria-hidden="true">↗</span>
                      </a>
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          {:else}
            <a class="note-deep-link" href={url(currentScenario.noteHref)}>
              Read {currentScenario.noteLabel} →
            </a>
          {/if}
        </div>
      </aside>
    </div>
  </div>
</div>

<style>
  .arch-shell { width: 100%; max-width: 100%; min-width: 0; padding: 1px; margin-bottom: 1.25rem; clip-path: var(--chamfer-outer); background: var(--chamfer-border); }
  .arch-shell-surface { width: 100%; min-width: 0; clip-path: var(--chamfer-inner); background: var(--surface-shell); box-shadow: var(--rim-top); overflow: hidden; }

  /* TOP SCENARIO BAR */
  .circuit-topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.625rem 1rem; padding: 0.625rem 1.125rem; border-bottom: 1px solid var(--hairline); background: rgb(10 16 23 / 0.78); }
  .flow-bar-left { display: flex; flex-wrap: wrap; align-items: center; gap: 0.625rem; min-width: 0; }
  .flow-eyebrow { font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); font-weight: 600; letter-spacing: var(--tracking-eyebrow); color: var(--text-color-muted); white-space: nowrap; }
  .scenario-tabs { display: flex; flex-wrap: wrap; gap: 0.375rem; min-width: 0; }
  .scenario-tab { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 0.4375rem; min-height: 2.1875rem; padding: 0.3125rem 0.75rem; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-inset); color: var(--text-color-secondary); font-size: 0.8125rem; font-weight: 500; white-space: nowrap; cursor: pointer; transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease; }
  .scenario-tab:hover { color: var(--text-color); border-color: var(--hairline-strong); }
  .scenario-tab.is-active { color: #ffffff; border-color: var(--hairline-accent); background: color-mix(in srgb, var(--primary) 15%, var(--surface-inset)); }

  .tab-pip { width: 0.375rem; height: 0.375rem; border-radius: 1px; flex-shrink: 0; }
  .tab-pip.is-primary { background: var(--primary); }
  .tab-pip.is-amber { background: color-mix(in srgb, var(--primary-dimmed) 35%, var(--lineage-v3)); }
  .tab-pip.is-live { background: var(--signal-live); }
  .tab-wave-icon { fill: var(--primary); flex-shrink: 0; }

  .tab-progress-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--primary); transform-origin: left center; pointer-events: none; }
  .tab-progress-bar.is-return { background: var(--signal-live); }

  .topbar-utilities { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4375rem; }
  .trace-status { display: inline-flex; align-items: center; gap: 0.4375rem; padding-right: 0.1875rem; font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; letter-spacing: var(--tracking-mono); color: var(--text-color-muted); white-space: nowrap; }
  .status-pip { width: 0.4375rem; height: 0.4375rem; border-radius: 1px; background: var(--text-color-muted); }
  .status-pip.is-live { background: var(--signal-live); box-shadow: 0 0 8px color-mix(in srgb, var(--signal-live) 70%, transparent); }
  .status-pip.is-locked { background: var(--primary); }

  .util-btn { display: inline-flex; align-items: center; justify-content: center; gap: 0.375rem; min-height: 2.125rem; padding: 0.25rem 0.625rem; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-inset); color: var(--text-color-secondary); font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 500; white-space: nowrap; cursor: pointer; transition: border-color 140ms ease, color 140ms ease; }
  .util-btn:hover { color: var(--text-color); border-color: var(--hairline-accent); }
  .util-btn.is-accent { color: var(--primary); border-color: var(--hairline-accent); }

  /* SPLIT WORKSPACE: ZERO-JUMP LOCKED DESKTOP HEIGHT */
  .circuit-workspace { display: grid; grid-template-columns: minmax(0, 1.58fr) minmax(0, 1fr); align-items: stretch; min-width: 0; }
  @media (min-width: 1120px) {
    .circuit-workspace { height: 35.75rem; }
  }

  /* LEFT CIRCUIT PANE: DUAL-HEMISPHERE TONAL TEMPERATURE (COOL MIND TOP / GROUNDED EMERALD BODY BOTTOM) */
  .circuit-canvas-pane {
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: 0.875rem 1.125rem;
    border-right: 1px solid var(--hairline);
    min-width: 0;
    background:
      linear-gradient(
        180deg,
        oklch(0.75 0.14 var(--hue) / 0.05) 0%,
        oklch(0.75 0.14 var(--hue) / 0.015) 49.5%,
        rgb(52 211 153 / 0.018) 50.5%,
        rgb(52 211 153 / 0.042) 100%
      );
  }
  .circuit-group { display: flex; flex-direction: column; gap: 0.625rem; width: 100%; min-width: 0; }

  .hemisphere-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.375rem 0.75rem; font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); letter-spacing: var(--tracking-eyebrow); color: var(--text-color-muted); }
  .hemi-label { font-weight: 600; }
  .hemi-label.is-mind { color: color-mix(in srgb, var(--primary) 62%, var(--text-color-muted)); }
  .hemi-label.is-body { color: color-mix(in srgb, var(--signal-live) 60%, var(--text-color-muted)); }
  .hemisphere-bar.is-body .inspect-hint { letter-spacing: 0.01em; color: var(--text-color-muted); font-weight: 500; }
  .legend-pair { display: inline-flex; align-items: center; gap: 0.875rem; letter-spacing: var(--tracking-mono); }
  .legend-item { display: inline-flex; align-items: center; gap: 0.375rem; }
  .legend-swatch { display: inline-block; width: 0.75rem; height: 2.5px; }
  .legend-swatch.is-fwd { background: var(--primary); }
  .legend-swatch.is-ret { background: var(--signal-live); }

  .loop-stadium {
    position: relative;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    grid-template-rows: auto minmax(12.75rem, auto) auto;
    grid-template-areas:
      'n01  n02 n03'
      'ltag hub rtag'
      'n06  n05 n04';
    gap: 1.875rem 1.25rem;
    align-items: center;
    padding: 0.875rem 0.25rem 0.5rem;
    min-width: 0;
  }
  .area-n01 { grid-area: n01; }
  .area-n02 { grid-area: n02; }
  .area-n03 { grid-area: n03; }
  .area-n04 { grid-area: n04; }
  .area-n05 { grid-area: n05; }
  .area-n06 { grid-area: n06; }

  /* ENERGIZED PCB SVG CONDUITS & EQUATOR */
  .circuit-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; overflow: visible; }
  .equator-line { stroke: rgb(255 255 255 / 0.24); stroke-width: 1.25; stroke-dasharray: 5 4; }
  .visor-tap { fill: none; stroke: rgb(255 255 255 / 0.16); stroke-width: 1.25; stroke-dasharray: 3 3; transition: stroke 180ms ease; }
  .visor-tap.is-lit { stroke: color-mix(in srgb, var(--primary) 72%, transparent); }
  .visor-tap.is-ret.is-lit { stroke: color-mix(in srgb, var(--signal-live) 72%, transparent); }

  .conduit-halo { fill: none; stroke: var(--primary); stroke-width: 6.5; stroke-opacity: 0.18; stroke-linecap: round; }
  .conduit-halo.is-return { stroke: var(--signal-live); }

  .conduit-base { fill: none; stroke: rgb(255 255 255 / 0.14); stroke-width: 1.75; transition: stroke 180ms ease, stroke-width 180ms ease; }
  .conduit-base.is-scenario { stroke: color-mix(in srgb, var(--primary) 46%, rgb(255 255 255 / 0.14)); stroke-width: 2; }
  .conduit-base.is-scenario.is-return { stroke: color-mix(in srgb, var(--signal-live) 46%, rgb(255 255 255 / 0.14)); stroke-width: 2; }
  .conduit-base.is-firing { stroke: color-mix(in srgb, var(--primary) 90%, #ffffff); stroke-width: 2.5; }
  .conduit-base.is-firing.is-return { stroke: color-mix(in srgb, var(--signal-live) 90%, #ffffff); stroke-width: 2.5; }

  .comet-tail { fill: none; stroke: var(--primary); stroke-width: 4; stroke-opacity: 0.44; stroke-linecap: butt; stroke-dasharray: 14 86; animation: comet-flow 1.45s linear infinite; }
  .comet-head { fill: none; stroke: color-mix(in srgb, var(--primary) 40%, #ffffff); stroke-width: 3.25; stroke-linecap: butt; stroke-dasharray: 4.5 95.5; animation: comet-flow 1.45s linear infinite; }
  .comet-tail.is-return { stroke: var(--signal-live); }
  .comet-head.is-return { stroke: color-mix(in srgb, var(--signal-live) 35%, #ffffff); }
  .comet-tail.is-fast { stroke-dasharray: 10 40; animation-duration: 0.68s; }
  .comet-head.is-fast { stroke-dasharray: 3.5 46.5; animation-duration: 0.68s; }
  .comet-tail.is-static, .comet-head.is-static { animation: none; stroke-dashoffset: 52; }
  @keyframes comet-flow { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } }

  .bridge-tag { position: relative; z-index: 2; padding: 0.2rem 0.5rem; border-radius: 2px; border: 1px solid var(--hairline-strong); background: var(--surface-recessed); font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); color: var(--text-color-muted); pointer-events: none; white-space: nowrap; transition: border-color 160ms ease, color 160ms ease; }
  .bridge-tag.is-left { grid-area: ltag; justify-self: start; }
  .bridge-tag.is-left.is-active { color: var(--signal-live); border-color: color-mix(in srgb, var(--signal-live) 58%, var(--hairline)); }
  .bridge-tag.is-right { grid-area: rtag; justify-self: end; }
  .bridge-tag.is-right.is-active { color: var(--primary); border-color: var(--hairline-accent); }

  /* CENTER WASM VISOR HUB + 5-SKIN HARDWARE PRESET STRIP */
  .visor-hub { grid-area: hub; justify-self: center; position: relative; z-index: 2; width: 100%; max-width: 16.5rem; padding: 0.4375rem; border-radius: 4px; border: 1px solid var(--hairline-strong); background: var(--surface-recessed); transition: border-color 180ms ease, box-shadow 180ms ease; }
  .visor-hub.is-speaking { border-color: var(--hairline-accent); box-shadow: 0 0 20px -6px color-mix(in srgb, var(--primary) 46%, transparent); }
  .visor-hud-top { display: flex; align-items: center; justify-content: space-between; gap: 0.375rem; margin-bottom: 0.3125rem; font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); }
  .visor-hud-label { display: inline-flex; align-items: center; gap: 0.375rem; color: var(--text-color); }
  .visor-face-key { color: var(--primary); font-weight: 600; }
  .visor-stance-tag { color: var(--text-color-muted); }
  .speaking-pip { width: 0.375rem; height: 0.375rem; border-radius: 1px; background: var(--signal-live); box-shadow: 0 0 6px var(--signal-live); }

  .visor-screen { width: 100%; border-radius: 2px; overflow: hidden; background: #030609; border: 1px solid rgb(255 255 255 / 0.08); cursor: pointer; transition: border-color 140ms ease; }
  .visor-screen:hover { border-color: var(--hairline-accent); }
  .visor-canvas { display: block; width: 100%; height: auto; aspect-ratio: 320 / 170; }
  .visor-canvas.is-pixelated { image-rendering: pixelated; }

  .visor-skin-strip { display: flex; gap: 3px; margin-top: 0.375rem; }
  .skin-preset-btn { flex: 1 1 auto; display: inline-flex; align-items: center; justify-content: center; min-height: 1.5625rem; padding: 0.1875rem 0.3125rem; border-radius: 2px; border: 1px solid var(--hairline); background: var(--surface-inset); color: var(--text-color-muted); font-family: var(--font-mono-tech); font-size: 0.6875rem; font-weight: 500; letter-spacing: -0.01em; white-space: nowrap; cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease; }
  .skin-preset-btn:hover { color: var(--text-color); border-color: var(--hairline-strong); }
  .skin-preset-btn.is-active { color: #ffffff; border-color: var(--primary); background: color-mix(in srgb, var(--primary) 22%, var(--surface-inset)); font-weight: 600; }

  /* 6 DECLUTTERED 2-LINE CIRCUIT NODES WITH HIGH-CONTRAST ACTIVE SPOTLIGHT */
  .loop-node {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.3125rem;
    width: 100%;
    min-width: 0;
    padding: 0.75rem 0.8125rem;
    border-radius: 4px;
    border: 1px solid rgb(255 255 255 / 0.07);
    background: var(--surface-elevated);
    opacity: 0.72;
    text-align: left;
    cursor: pointer;
    transition: border-color 160ms ease, background-color 160ms ease, opacity 180ms ease, box-shadow 180ms ease;
  }
  .loop-node.is-dimmed { opacity: 0.45; border-color: rgb(255 255 255 / 0.05); }
  .loop-node:hover, .loop-node:focus-visible { opacity: 1; border-color: var(--hairline-accent); }

  .loop-node.is-active {
    opacity: 1;
    border-color: var(--hairline-accent);
    background: color-mix(in srgb, var(--primary) 12%, var(--surface-elevated));
    box-shadow:
      inset 2px 0 0 var(--primary),
      0 0 22px -6px color-mix(in srgb, var(--primary) 44%, transparent);
  }
  .loop-node.is-active.is-return {
    border-color: color-mix(in srgb, var(--signal-live) 60%, var(--hairline));
    background: color-mix(in srgb, var(--signal-live) 11%, var(--surface-elevated));
    box-shadow:
      inset 2px 0 0 var(--signal-live),
      0 0 22px -6px color-mix(in srgb, var(--signal-live) 44%, transparent);
  }
  .loop-node.is-locked {
    opacity: 1;
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 15%, var(--surface-elevated));
    box-shadow: inset 2px 0 0 var(--primary), 0 0 0 1px color-mix(in srgb, var(--primary) 35%, transparent);
  }

  .node-header-row { display: flex; align-items: center; gap: 0.4375rem; width: 100%; min-width: 0; }
  .node-badge { display: inline-flex; align-items: center; gap: 0.3125rem; padding: 0.0625rem 0.3125rem; border-radius: 2px; background: var(--surface-recessed); flex-shrink: 0; }
  .node-led { width: 0.375rem; height: 0.375rem; border-radius: 1px; background: rgb(255 255 255 / 0.22); }
  .loop-node.is-active .node-led, .loop-node.is-locked .node-led { background: var(--primary); box-shadow: 0 0 6px var(--primary); animation: led-pulse 1.4s ease-in-out infinite; }
  .loop-node.is-active.is-return .node-led { background: var(--signal-live); box-shadow: 0 0 6px var(--signal-live); }
  @keyframes led-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }

  .node-idx { font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; color: var(--text-color-muted); }
  .loop-node.is-active .node-idx, .loop-node.is-locked .node-idx { color: #ffffff; }

  .node-title { flex: 1 1 auto; min-width: 0; font-size: 0.90625rem; font-weight: 650; line-height: 1.22; letter-spacing: -0.015em; color: #f1f5f9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .loop-node.is-active .node-title, .loop-node.is-locked .node-title { color: #ffffff; }

  .node-inspect-icon { flex-shrink: 0; font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); color: rgb(255 255 255 / 0.28); transition: color 140ms ease, transform 140ms ease; }
  .loop-node:hover .node-inspect-icon, .loop-node.is-locked .node-inspect-icon { color: var(--primary); }
  .loop-node:hover .desktop-cue { display: inline-block; transform: translate(1px, -1px); }
  .mobile-cue { display: none; }

  .node-role { font-size: 0.78125rem; line-height: 1.35; color: var(--text-color-muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .loop-node.is-active .node-role, .loop-node.is-locked .node-role { color: var(--text-color-secondary); }

  /* RIGHT ZONE: 3-LEVEL HIERARCHY INSPECTOR */
  .inspector-pane { display: flex; flex-direction: column; justify-content: space-between; gap: 0.5625rem; padding: 0.9375rem 1.1875rem; background: var(--surface-panel); min-width: 0; min-height: 0; overflow-y: auto; }
  .inspector-top-stack { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  .inspector-top-stack.is-dense { gap: 0.4375rem; }

  .inspector-back-row { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
  .back-trace-btn { display: inline-flex; align-items: center; min-height: 1.875rem; padding: 0.1875rem 0.5625rem; border-radius: 3px; border: 1px solid var(--hairline-strong); background: var(--surface-inset); color: var(--primary); font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); font-weight: 500; cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease; }
  .back-trace-btn:hover { border-color: var(--hairline-accent); background: color-mix(in srgb, var(--primary) 10%, var(--surface-inset)); }
  .hemisphere-tag { font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); letter-spacing: var(--tracking-eyebrow); color: var(--text-color-muted); }

  /* LEVEL 1: PROMINENT HEADLINE & LEAD TAKEAWAY */
  .stage-heading-group { display: flex; flex-direction: column; gap: 0.3125rem; }
  .inspector-eyebrow { font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; letter-spacing: var(--tracking-eyebrow); color: var(--primary); }
  .inspector-title { margin: 0; font-size: 1.0625rem; font-weight: 650; line-height: 1.24; letter-spacing: -0.02em; color: #f8fafc; }
  .inspector-title.is-hero { font-size: 1.1875rem; font-weight: 700; line-height: 1.2; letter-spacing: -0.025em; }
  .inspector-prose { margin: 0.0625rem 0 0; font-size: 0.8125rem; line-height: 1.48; color: var(--text-color-secondary); }
  .inspector-prose.is-lead { font-size: 0.875rem; line-height: 1.52; color: #cbd5e1; }
  .inspector-top-stack.is-dense .inspector-title.is-hero { font-size: 1.0625rem; }
  .inspector-top-stack.is-dense .inspector-prose.is-lead { font-size: 0.8125rem; line-height: 1.46; }

  /* LEVEL 2: FOCAL ACTIVE STEP CALLOUT CARD */
  .beat-timeline { border-radius: 3px; border: 1px solid var(--hairline-strong); background: var(--surface-recessed); overflow: hidden; }
  .beat-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border-bottom: 1px solid var(--hairline); background: var(--surface-inset); }
  .beat-cell { position: relative; overflow: hidden; display: flex; align-items: center; gap: 0.3125rem; min-height: 2.25rem; padding: 0.3125rem 0.5rem; border: 0; border-right: 1px solid var(--hairline); background: transparent; color: var(--text-color-muted); text-align: left; cursor: pointer; min-width: 0; transition: background-color 140ms ease, color 140ms ease; }
  .beat-cell:last-child { border-right: 0; }
  .beat-cell:hover { color: var(--text-color); background: rgb(255 255 255 / 0.03); }
  .beat-cell.is-active { color: #ffffff; background: color-mix(in srgb, var(--primary) 15%, transparent); }
  .beat-cell.is-active.is-return { background: color-mix(in srgb, var(--signal-live) 14%, transparent); }
  .beat-num { font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; color: var(--primary); flex-shrink: 0; }
  .beat-cell.is-return .beat-num { color: var(--signal-live); }
  .beat-lbl { font-size: 0.75rem; font-weight: 500; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .beat-progress { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: var(--primary); transform-origin: left center; pointer-events: none; }
  .beat-cell.is-return .beat-progress { background: var(--signal-live); }

  .beat-hero-body {
    padding: 0.8125rem 0.9375rem;
    border-left: 3px solid var(--primary);
    background: linear-gradient(90deg, color-mix(in srgb, var(--primary) 8%, var(--surface-recessed)) 0%, var(--surface-recessed) 70%);
  }
  .beat-hero-body.is-return {
    border-left-color: var(--signal-live);
    background: linear-gradient(90deg, color-mix(in srgb, var(--signal-live) 8%, var(--surface-recessed)) 0%, var(--surface-recessed) 70%);
  }
  .inspector-top-stack.is-dense .beat-hero-body { padding: 0.5625rem 0.75rem; }

  .beat-chip-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.3125rem 0.5rem; margin-bottom: 0.4375rem; }
  .inspector-top-stack.is-dense .beat-chip-row { margin-bottom: 0.25rem; }
  .step-stage-chip { padding: 0.125rem 0.4375rem; border-radius: 2px; background: color-mix(in srgb, var(--primary) 16%, var(--surface-inset)); font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; color: var(--primary); }
  .beat-hero-body.is-return .step-stage-chip { background: color-mix(in srgb, var(--signal-live) 16%, var(--surface-inset)); color: var(--signal-live); }
  .step-face-chip { font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); color: var(--text-color-muted); }

  .beat-hero-copy { margin: 0; font-size: 0.875rem; line-height: 1.54; color: #f1f5f9; }
  .inspector-top-stack.is-dense .beat-hero-copy { font-size: 0.8125rem; line-height: 1.44; }

  /* LEVEL 3: 1-LINE WIRE SUMMARY BAR + ON-DEMAND JSON DISCLOSURE */
  .wire-disclosure { display: flex; flex-direction: column; gap: 0.4375rem; min-width: 0; }
  .wire-summary-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.5rem 0.6875rem; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-recessed); min-width: 0; }
  .wire-summary-code { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); color: var(--text-color-secondary); background: transparent; padding: 0; }
  .wire-toggle-btn { flex-shrink: 0; display: inline-flex; align-items: center; gap: 0.3125rem; min-height: 1.75rem; padding: 0.1875rem 0.5625rem; border-radius: 2px; border: 1px solid var(--hairline-strong); background: var(--surface-inset); color: var(--primary); font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); font-weight: 500; white-space: nowrap; cursor: pointer; transition: border-color 140ms ease, background-color 140ms ease; }
  .wire-toggle-btn:hover { border-color: var(--hairline-accent); background: color-mix(in srgb, var(--primary) 12%, var(--surface-inset)); }

  .deck-switch-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.375rem; }
  .seg-toggle { display: inline-flex; padding: 2px; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-recessed); gap: 2px; }
  .seg-btn { min-height: 1.625rem; padding: 0.15rem 0.5rem; border-radius: 2px; border: 0; background: transparent; color: var(--text-color-muted); font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); font-weight: 500; white-space: nowrap; cursor: pointer; transition: background-color 140ms ease, color 140ms ease; }
  .seg-btn:hover { color: var(--text-color); }
  .seg-btn.is-active { background: color-mix(in srgb, var(--primary) 20%, var(--surface-inset)); color: #ffffff; }
  .klc-badge { font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); color: var(--text-color-muted); white-space: nowrap; }

  .block-label { display: block; font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); font-weight: 600; letter-spacing: var(--tracking-eyebrow); color: var(--text-color-muted); }
  .payload-pre { margin: 0; padding: 0.5625rem 0.6875rem; max-height: 12.25rem; overflow: auto; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-recessed); font-family: var(--font-mono-tech); font-variant-numeric: tabular-nums; font-size: var(--text-xs-mono); line-height: 1.42; color: var(--text-color-secondary); }
  .payload-pre.is-disclosed { max-height: 10.75rem; }

  .target-strip, .contract-block { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.5rem 0.6875rem; border-radius: 3px; border: 1px solid var(--hairline); background: var(--surface-recessed); }
  .target-row, .contract-line { display: grid; grid-template-columns: 4.25rem minmax(0, 1fr); align-items: baseline; gap: 0.5rem; font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); line-height: 1.4; }
  .target-key, .contract-dir { font-weight: 600; color: var(--text-color-muted); }
  .contract-line.is-out .contract-dir { color: var(--signal-live); }
  .target-val, .contract-line code { color: var(--text-color); background: transparent; padding: 0; overflow-wrap: anywhere; }
  .target-val.is-accent { color: var(--primary); }

  .subsystems-block { display: flex; flex-direction: column; gap: 0.3125rem; }
  .subsystem-chips { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.3125rem; }
  .subsystem-chip { padding: 0.125rem 0.4375rem; border-radius: 2px; border: 1px solid var(--hairline); background: var(--surface-recessed); font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); color: var(--text-color-secondary); }

  .synth-host { min-width: 0; }
  .synth-host[hidden] { display: none !important; }

  .inspector-footer { margin-top: auto; padding-top: 0.4375rem; border-top: 1px solid var(--hairline); }
  .stage-footer-links { display: flex; flex-direction: column; gap: 0.3125rem; }
  .note-links-row { display: flex; flex-wrap: wrap; gap: 0.375rem 0.875rem; }
  .note-deep-link { font-size: 0.8125rem; font-weight: 500; color: var(--primary); text-decoration: none; }
  .note-deep-link:hover { text-decoration: underline; }
  .github-list { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.5rem; }
  .github-link { display: inline-flex; align-items: baseline; gap: 0.25rem; padding: 0.125rem 0.375rem; border-radius: 2px; border: 1px solid var(--hairline); background: var(--surface-recessed); font-family: var(--font-mono-tech); font-size: var(--text-xs-mono); color: var(--text-color-secondary); text-decoration: none; }
  .github-link:hover { color: var(--primary); border-color: var(--hairline-accent); }
  .gh-repo { color: var(--text-color-muted); }
  .gh-path { overflow-wrap: anywhere; }

  button:focus-visible, a:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }

  @media (max-width: 1119px) {
    .circuit-workspace { grid-template-columns: minmax(0, 1fr); }
    .circuit-canvas-pane { border-right: none; border-bottom: 1px solid var(--hairline); }
  }

  @media (max-width: 819px) {
    .circuit-svg, .bridge-tag, .desktop-cue { display: none; }
    .mobile-cue { display: inline; }
    .loop-stadium {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: auto;
      grid-template-areas:
        'hub hub'
        'n01 n02'
        'n06 n03'
        'n05 n04';
      gap: 0.625rem;
      padding: 0.25rem 0;
    }
    .visor-hub { max-width: 21rem; margin-bottom: 0.25rem; }
    .node-header-row { flex-wrap: wrap; }
    .node-inspect-icon { margin-left: auto; }
    .node-title { flex: 1 1 100%; order: 3; white-space: normal; overflow: visible; text-overflow: clip; }
    .node-role { white-space: normal; overflow: visible; text-overflow: clip; }
    .beat-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .beat-cell:nth-child(2) { border-right: 0; }
    .beat-cell:nth-child(1), .beat-cell:nth-child(2) { border-bottom: 1px solid var(--hairline); }
    .wire-summary-bar { flex-wrap: wrap; }
  }

  @media (max-width: 767px), (pointer: coarse) {
    .scenario-tab, .util-btn, .skin-preset-btn, .back-trace-btn, .seg-btn, .wire-toggle-btn, .beat-cell, .loop-node { min-height: 44px; }
    .note-deep-link, .github-link { min-height: 44px; display: inline-flex; align-items: center; }
  }

  @media (max-width: 640px) {
    .circuit-topbar, .circuit-canvas-pane, .inspector-pane { padding: 0.875rem; }
    .flow-eyebrow, .hemisphere-bar .legend-pair { display: none; }
    .flow-bar-left { width: 100%; }
    .scenario-tabs { width: 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
    .scenario-tabs::-webkit-scrollbar { display: none; }
  }

  @media (prefers-reduced-motion: reduce) {
    .comet-tail, .comet-head, .node-led { animation: none; }
  }
</style>
