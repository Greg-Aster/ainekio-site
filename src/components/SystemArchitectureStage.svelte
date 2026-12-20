<script lang="ts">
import { onDestroy, onMount } from 'svelte'
import {
  ROBOT_FACE_CATALOG,
  type FaceRecipeMeta,
  type RobotDisplayModelId,
  type RobotFacePreviewRenderer,
  createRobotFacePreview,
} from '../lib/robot-faces'
import { url } from '../utils/url-utils'

type ScenarioId = 'voice-walk' | 'jam-reflex' | 'room-greet' | 'nightly-memory'
type LayerTag = 'ON THE ROBOT' | 'HOME PC BRIDGE' | 'LOCAL AI'
type FaceCategory = 'all' | 'cognitive' | 'social' | 'gaits' | 'gestures'

interface LoopStep {
  layer: LayerTag
  title: string
  detail: string
  face: string
}

interface ScenarioSpec {
  id: ScenarioId
  code: string
  label: string
  trigger: string
  constraint: string
  href: string
  linkLabel: string
  steps: readonly LoopStep[]
}

const SCENARIOS: readonly ScenarioSpec[] = [
  {
    id: 'voice-walk',
    code: '01',
    label: 'Voice → Walk',
    trigger: 'You say “Come over here” across the room',
    constraint: 'The home PC plans what to do; the robot handles its own balance and walking.',
    href: '/posts/three-system-neural-architecture/',
    linkLabel: 'walking & voice guide',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Hear the wake word & voice',
        detail: "The robot's mic streams your voice to the home PC without interrupting its balance.",
        face: 'listening',
      },
      {
        layer: 'LOCAL AI',
        title: 'Understand what you asked',
        detail: 'Ainekio OS checks recent context and picks a spoken reply plus where to walk.',
        face: 'thinking',
      },
      {
        layer: 'HOME PC BRIDGE',
        title: 'Check safety limits',
        detail: 'The host bridge verifies the move is safe and sends it to the robot or the browser simulator.',
        face: 'talk_happy',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Walk across the floor',
        detail: 'The robot walks itself across carpet, confirms it arrived, and reports back.',
        face: 'walk',
      },
    ],
  },
  {
    id: 'jam-reflex',
    code: '02',
    label: 'Snagged Leg',
    trigger: 'A front leg catches on carpet mid-stride',
    constraint: 'Motor safety runs directly on the robot so it never waits on Wi-Fi or the AI.',
    href: '/posts/jam-protection-and-thermal-safety/',
    linkLabel: 'jam protection & motor safety',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Spot the stuck leg',
        detail: 'The robot notices a leg stopped moving where it was told to go.',
        face: 'surprised',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Cut power to that motor',
        detail: 'Onboard protection turns off the stalled motor immediately so it cannot overheat or strip gears.',
        face: 'angry',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Rebalance on the other legs',
        detail: 'The onboard tilt sensor helps the remaining legs shift weight and steady the body.',
        face: 'upright',
      },
      {
        layer: 'LOCAL AI',
        title: 'Tell the AI what happened',
        detail: 'The robot sends back a fault report so Ainekio OS knows the walk stopped early.',
        face: 'confused',
      },
    ],
  },
  {
    id: 'room-greet',
    code: '03',
    label: 'Room Greeting',
    trigger: 'Someone walks in front of the camera',
    constraint: "Camera vision runs on the home PC so the robot's motors never stutter.",
    href: '/posts/vision-loop/',
    linkLabel: 'vision, face & voice guide',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Snap a camera frame',
        detail: 'The robot looks toward movement and sends a live camera image over Wi-Fi.',
        face: 'curious',
      },
      {
        layer: 'HOME PC BRIDGE',
        title: 'See who and what is there',
        detail: 'The home PC inspects the frame for people and objects without blocking voice audio.',
        face: 'listening',
      },
      {
        layer: 'LOCAL AI',
        title: 'Recall context & pick a greeting',
        detail: 'Ainekio OS checks recent conversations and pairs a spoken hello with a wave.',
        face: 'wave',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Wave and smile back',
        detail: 'The robot lifts a front leg to wave while switching its face screen to match.',
        face: 'happy',
      },
    ],
  },
  {
    id: 'nightly-memory',
    code: '04',
    label: 'Overnight Rest',
    trigger: 'The room goes quiet at night',
    constraint: "What actually happened in the room stays separate from the AI's own notes.",
    href: '/posts/ainekio-os/',
    linkLabel: 'Ainekio OS memory & sleep cycle',
    steps: [
      {
        layer: 'HOME PC BRIDGE',
        title: 'Wind down to idle',
        detail: 'Once the room stays quiet for a while, the host pauses movement and switches to rest mode.',
        face: 'bored',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Lie down and cool off',
        detail: 'The robot lowers its legs to relax the motors and shifts its face to a slow sleep animation.',
        face: 'sleepy',
      },
      {
        layer: 'LOCAL AI',
        title: "Review the day's events",
        detail: "Ainekio OS reviews the day's conversations, camera moments, and actions to organize memory.",
        face: 'thinking',
      },
      {
        layer: 'LOCAL AI',
        title: 'Train updates for tomorrow',
        detail: 'Overnight training updates local weights and checks that personality and behavior stayed on track.',
        face: 'rest',
      },
    ],
  },
]

const DISPLAYS: readonly { id: RobotDisplayModelId; label: string; shortLabel: string; spec: string }[] = [
  { id: 'v1', label: 'V1 Screen', shortLabel: 'V1', spec: '0.96" OLED' },
  { id: 'v2', label: 'V2 Screen', shortLabel: 'V2', spec: '1.9" LCD' },
  { id: 'v3', label: 'V3 Screen', shortLabel: 'V3', spec: '2.8" Display' },
]

const COGNITIVE_FACES = new Set([
  'default',
  'idle_blink',
  'listening',
  'thinking',
  'curious',
  'confused',
  'bored',
  'sleepy',
  'talk_happy',
])
const SOCIAL_FACES = new Set([
  'happy',
  'excited',
  'love',
  'surprised',
  'sad',
  'angry',
  'cute',
  'celebrate',
  'freaky',
])
const GAIT_FACES = new Set([
  'walk',
  'walk_slow',
  'run',
  'crawl',
  'crab',
  'turn_left_90',
  'turn_right_90',
])

function categoryOf(name: string): Exclude<FaceCategory, 'all'> {
  if (COGNITIVE_FACES.has(name)) return 'cognitive'
  if (SOCIAL_FACES.has(name)) return 'social'
  if (GAIT_FACES.has(name)) return 'gaits'
  return 'gestures'
}

function formatFaceLabel(name: string): string {
  return name
    .replace(/_90$/, ' 90°')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase())
}

const FACE_BY_NAME = new Map<string, FaceRecipeMeta>(
  ROBOT_FACE_CATALOG.map(recipe => [recipe.name, recipe]),
)

const CATEGORY_TABS: readonly { id: FaceCategory; label: string; count: number }[] = [
  { id: 'all', label: 'All', count: ROBOT_FACE_CATALOG.length },
  {
    id: 'cognitive',
    label: 'Thinking',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'cognitive').length,
  },
  {
    id: 'social',
    label: 'Moods',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'social').length,
  },
  {
    id: 'gaits',
    label: 'Walking',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'gaits').length,
  },
  {
    id: 'gestures',
    label: 'Actions',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'gestures').length,
  },
]

let activeScenarioId: ScenarioId = 'voice-walk'
let activeStepIdx = 0
let activeDisplay: RobotDisplayModelId = 'v2'
let activeCategory: FaceCategory = 'all'
let activeFace = SCENARIOS[0].steps[0].face

let rootEl: HTMLDivElement | null = null
let canvasEl: HTMLCanvasElement | null = null
let renderer: RobotFacePreviewRenderer | null = null
let rafId = 0
let observer: IntersectionObserver | null = null
let isVisible = true
let faceStartMs = 0
let lastPaintMs = -1000
let reducedMotion = false

$: currentScenario = SCENARIOS.find(s => s.id === activeScenarioId) ?? SCENARIOS[0]
$: currentDisplay = DISPLAYS.find(d => d.id === activeDisplay) ?? DISPLAYS[1]
$: currentRecipe = FACE_BY_NAME.get(activeFace) ?? ROBOT_FACE_CATALOG[0]
$: visibleFaces =
  activeCategory === 'all'
    ? ROBOT_FACE_CATALOG
    : ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === activeCategory)

function selectScenario(id: ScenarioId) {
  activeScenarioId = id
  activeStepIdx = 0
  const scenario = SCENARIOS.find(s => s.id === id)
  if (scenario) {
    setFace(scenario.steps[0].face)
  }
}

function selectStep(idx: number) {
  activeStepIdx = idx
  const step = currentScenario.steps[idx]
  if (step) setFace(step.face)
}

function advanceStep() {
  const nextIdx = (activeStepIdx + 1) % currentScenario.steps.length
  selectStep(nextIdx)
}

function selectDisplay(id: RobotDisplayModelId) {
  activeDisplay = id
  paintOnce(typeof performance !== 'undefined' ? performance.now() - faceStartMs : 0)
}

function setFace(name: string) {
  activeFace = name
  faceStartMs = typeof performance !== 'undefined' ? performance.now() : 0
  paintOnce(0)
}

function paintOnce(elapsedMs: number) {
  if (!renderer) return
  renderer.paint(activeDisplay, activeFace, Math.max(0, elapsedMs))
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
  rafId = requestAnimationFrame(tick)
}

function startLoop() {
  if (reducedMotion || !isVisible || rafId) return
  lastPaintMs = -1000
  rafId = requestAnimationFrame(tick)
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

onMount(() => {
  if (!canvasEl) return
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  renderer = createRobotFacePreview(canvasEl)
  faceStartMs = performance.now()
  paintOnce(0)

  if (rootEl && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      entries => {
        isVisible = entries.some(entry => entry.isIntersecting)
        if (isVisible) startLoop()
        else stopLoop()
      },
      { rootMargin: '120px' },
    )
    observer.observe(rootEl)
  } else {
    startLoop()
  }
})

onDestroy(() => {
  stopLoop()
  observer?.disconnect()
  observer = null
  renderer = null
})
</script>

<div class="arch-stage" bind:this={rootEl}>
  <!-- LEFT: STEP-BY-STEP BEHAVIOR WALKTHROUGH -->
  <div class="loop-pane">
    <div class="pane-header">
      <span class="pane-tag">STEP-BY-STEP WALKTHROUGH</span>
      <button type="button" class="step-next-btn" on:click={advanceStep}>
        Next step →
      </button>
    </div>

    <div class="scenario-tabs" role="tablist" aria-label="Example robot behaviors">
      {#each SCENARIOS as sc (sc.id)}
        <button
          type="button"
          role="tab"
          aria-selected={activeScenarioId === sc.id}
          class="scenario-tab"
          class:is-active={activeScenarioId === sc.id}
          on:click={() => selectScenario(sc.id)}
        >
          <span class="sc-code">{sc.code}</span>
          <span>{sc.label}</span>
        </button>
      {/each}
    </div>

    <div class="scenario-meta">
      <p class="scenario-trigger"><strong>When:</strong> {currentScenario.trigger}</p>
      <p class="scenario-constraint">{currentScenario.constraint}</p>
    </div>

    <ol class="loop-steps">
      {#each currentScenario.steps as step, idx (step.title)}
        <li>
          <button
            type="button"
            class="loop-step"
            class:is-active={activeStepIdx === idx}
            aria-current={activeStepIdx === idx ? 'step' : undefined}
            on:click={() => selectStep(idx)}
          >
            <span class="step-idx">0{idx + 1}</span>
            <span class="step-body">
              <span class="step-top">
                <span class="step-layer">{step.layer}</span>
                <span class="step-face-tag">Face: {formatFaceLabel(step.face)}</span>
              </span>
              <span class="step-title">{step.title}</span>
              <span class="step-detail">{step.detail}</span>
            </span>
          </button>
        </li>
      {/each}
    </ol>

    <div class="loop-footer">
      <a class="pane-link" href={url(currentScenario.href)}>
        Read {currentScenario.linkLabel} →
      </a>
    </div>
  </div>

  <!-- RIGHT: LIVE ROBOT FACE PREVIEW -->
  <div class="visor-pane">
    <div class="pane-header">
      <span class="pane-tag">LIVE ROBOT FACE · {ROBOT_FACE_CATALOG.length} EXPRESSIONS</span>
      <span class="pane-spec">{currentDisplay.spec}</span>
    </div>

    <div class="visor-bezel">
      <div class={`visor-screen-wrap is-${activeDisplay}`}>
        <canvas
          bind:this={canvasEl}
          class="visor-canvas"
          class:is-pixelated={activeDisplay === 'v1'}
          width="320"
          height="170"
          aria-label={`Live ${currentDisplay.label} display showing ${formatFaceLabel(currentRecipe.name)} expression`}
        ></canvas>
      </div>
    </div>

    <div class="recipe-telemetry" aria-live="polite">
      <span><strong>EXPRESSION</strong> {formatFaceLabel(currentRecipe.name)}</span>
      <span><strong>SCREEN</strong> {currentDisplay.label} ({currentDisplay.spec})</span>
    </div>

    <div class="display-row" role="group" aria-label="Choose robot screen">
      {#each DISPLAYS as disp (disp.id)}
        <button
          type="button"
          class="disp-btn"
          class:is-active={activeDisplay === disp.id}
          aria-pressed={activeDisplay === disp.id}
          on:click={() => selectDisplay(disp.id)}
        >
          <span class={`lineage-key is-${disp.id}`} aria-hidden="true"></span>
          <span class="disp-label-full">{disp.label}</span>
          <span class="disp-label-short">{disp.shortLabel}</span>
        </button>
      {/each}
    </div>

    <div class="cat-tabs" role="tablist" aria-label="Expression categories">
      {#each CATEGORY_TABS as cat (cat.id)}
        <button
          type="button"
          role="tab"
          aria-selected={activeCategory === cat.id}
          class="cat-tab"
          class:is-active={activeCategory === cat.id}
          on:click={() => (activeCategory = cat.id)}
        >
          {cat.label} <span class="cat-count">{cat.count}</span>
        </button>
      {/each}
    </div>

    <div class="face-catalog" role="group" aria-label="Robot face expressions">
      {#each visibleFaces as recipe (recipe.name)}
        <button
          type="button"
          class="face-chip"
          class:is-active={activeFace === recipe.name}
          aria-pressed={activeFace === recipe.name}
          on:click={() => setFace(recipe.name)}
        >
          {formatFaceLabel(recipe.name)}
        </button>
      {/each}
    </div>
  </div>
</div>

<style>
  .arch-stage {
    display: grid;
    grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr);
    gap: 1.5rem;
    margin-bottom: 2rem;
    align-items: stretch;
  }

  .loop-pane,
  .visor-pane {
    display: flex;
    flex-direction: column;
    padding: 1.25rem;
    background: rgb(8 13 19 / 0.8);
    border: 1px solid var(--hairline);
    border-radius: 3px;
    box-shadow: var(--rim-top);
    min-width: 0;
  }

  .pane-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding-bottom: 0.75rem;
    margin-bottom: 0.875rem;
    border-bottom: 1px solid var(--hairline);
  }
  .pane-tag,
  .pane-spec {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: 0.67rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--text-color-muted);
  }
  .step-next-btn {
    padding: 0.25rem 0.6rem;
    border-radius: 2px;
    border: 1px solid var(--hairline-accent);
    background: color-mix(in srgb, var(--primary) 10%, transparent);
    color: var(--primary);
    font-family: var(--font-mono-tech);
    font-size: 0.68rem;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease;
  }
  .step-next-btn:hover {
    background: color-mix(in srgb, var(--primary) 18%, transparent);
  }

  /* SCENARIO SELECTOR */
  .scenario-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.375rem;
    margin-bottom: 0.875rem;
  }
  .scenario-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    padding: 0.45rem 0.45rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: rgb(226 232 240 / 0.8);
    font-size: 0.74rem;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
  }
  .scenario-tab:hover {
    border-color: var(--hairline-strong);
    color: #f8fafc;
  }
  .scenario-tab.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 13%, rgb(14 22 31));
    color: var(--primary);
    font-weight: 600;
  }
  .sc-code {
    font-family: var(--font-mono-tech);
    font-size: 0.65rem;
    opacity: 0.7;
  }

  .scenario-meta {
    margin-bottom: 0.875rem;
    padding: 0.625rem 0.75rem;
    background: rgb(14 22 31 / 0.55);
    border-left: 2px solid var(--primary);
  }
  .scenario-trigger {
    margin: 0;
    font-size: 0.83rem;
    color: #f1f5f9;
    line-height: 1.4;
  }
  .scenario-constraint {
    margin: 0.2rem 0 0;
    font-family: var(--font-mono-tech);
    font-size: 0.68rem;
    color: var(--text-color-muted);
    line-height: 1.45;
  }

  /* 4-STEP REAL EXECUTION CHAIN */
  .loop-steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.45rem;
    flex-grow: 1;
  }
  .loop-step {
    display: grid;
    grid-template-columns: 1.85rem minmax(0, 1fr);
    gap: 0.65rem;
    width: 100%;
    padding: 0.65rem 0.75rem;
    text-align: left;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.52);
    color: inherit;
    cursor: pointer;
    transition: border-color 140ms ease, background-color 140ms ease;
  }
  .loop-step:hover {
    border-color: var(--hairline-strong);
    background: rgb(18 28 39 / 0.72);
  }
  .loop-step.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 10%, rgb(14 22 31));
  }
  .step-idx {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--text-color-muted);
    padding-top: 0.1rem;
  }
  .loop-step.is-active .step-idx { color: var(--primary); }
  .step-body {
    display: grid;
    gap: 0.18rem;
    min-width: 0;
  }
  .step-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 0.75rem;
  }
  .step-layer {
    font-family: var(--font-mono-tech);
    font-size: 0.63rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    color: var(--text-color-muted);
  }
  .loop-step.is-active .step-layer { color: var(--signal-live); }
  .step-face-tag {
    font-family: var(--font-mono-tech);
    font-size: 0.63rem;
    color: var(--text-color-muted);
  }
  .step-title {
    font-size: 0.88rem;
    font-weight: 600;
    color: #f8fafc;
    line-height: 1.3;
  }
  .step-detail {
    font-size: 0.8rem;
    line-height: 1.45;
    color: color-mix(in srgb, var(--text-color) 76%, transparent);
  }

  .loop-footer {
    margin-top: 0.875rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--hairline);
  }
  .pane-link {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--primary);
    text-decoration: none;
  }
  .pane-link:hover { text-decoration: underline; }

  /* FULL 43-EXPRESSION FIRMWARE DISPLAY CONSOLE */
  .visor-bezel {
    padding: 0.75rem;
    background: var(--surface-recessed);
    border: 1px solid var(--hairline-strong);
    clip-path: var(--chamfer-sm-outer);
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 10.5rem;
    margin-bottom: 0.75rem;
  }
  .visor-screen-wrap {
    width: 100%;
    max-width: 19.5rem;
    border-radius: 3px;
    overflow: hidden;
    border: 1px solid rgb(255 255 255 / 0.12);
    background: #000;
  }
  .visor-screen-wrap.is-v1 { max-width: 16.5rem; }
  .visor-screen-wrap.is-v3 { max-width: 14rem; }

  .visor-canvas {
    display: block;
    width: 100%;
    height: auto;
    background: #000;
  }
  .visor-canvas.is-pixelated { image-rendering: pixelated; }

  .recipe-telemetry {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.85rem;
    padding: 0.5rem 0.65rem;
    margin-bottom: 0.75rem;
    background: rgb(4 8 12 / 0.85);
    border: 1px solid var(--hairline);
    border-radius: 2px;
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: 0.64rem;
    color: rgb(226 232 240 / 0.86);
  }
  .recipe-telemetry strong {
    color: var(--text-color-muted);
    font-weight: 600;
    margin-right: 0.25rem;
  }

  .display-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.375rem;
    margin-bottom: 0.75rem;
  }
  .disp-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.38rem 0.5rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: rgb(226 232 240 / 0.84);
    font-size: 0.75rem;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
  }
  .disp-label-short { display: none; }
  .disp-btn:hover { border-color: var(--hairline-strong); color: #f8fafc; }
  .disp-btn.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 13%, rgb(14 22 31));
    color: var(--primary);
    font-weight: 600;
  }

  .cat-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-bottom: 0.625rem;
  }
  .cat-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.25rem 0.55rem;
    border-radius: 2px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-color-muted);
    font-family: var(--font-mono-tech);
    font-size: 0.66rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    cursor: pointer;
    transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
  }
  .cat-tab:hover { color: #f8fafc; }
  .cat-tab.is-active {
    color: var(--primary);
    border-color: var(--hairline-accent);
    background: color-mix(in srgb, var(--primary) 10%, transparent);
  }
  .cat-count { opacity: 0.7; }

  .face-catalog {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0.32rem;
    max-height: 9.75rem;
    overflow-y: auto;
    padding: 0.55rem;
    background: rgb(5 10 15 / 0.7);
    border: 1px solid var(--hairline);
    border-radius: 2px;
    flex-grow: 1;
  }
  .face-chip {
    padding: 0.26rem 0.55rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: rgb(226 232 240 / 0.82);
    font-size: 0.73rem;
    font-weight: 500;
    cursor: pointer;
    transition: border-color 130ms ease, color 130ms ease, background-color 130ms ease;
  }
  .face-chip:hover {
    border-color: var(--hairline-strong);
    color: #f8fafc;
  }
  .face-chip.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 16%, rgb(14 22 31));
    color: var(--primary);
    font-weight: 600;
  }

  button:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }

  .lineage-key {
    width: 0.4375rem;
    height: 0.4375rem;
    flex-shrink: 0;
  }
  .lineage-key.is-v1 { background: var(--lineage-v1); }
  .lineage-key.is-v2 { background: var(--lineage-v2); }
  .lineage-key.is-v3 { background: var(--lineage-v3); }

  @media (max-width: 1020px) {
    .arch-stage { grid-template-columns: 1fr; }
  }
  @media (max-width: 640px) {
    .arch-stage {
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .loop-pane,
    .visor-pane {
      padding: 0.875rem;
    }
    .scenario-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .loop-step:not(.is-active) .step-detail {
      display: none;
    }
    .disp-label-full { display: none; }
    .disp-label-short { display: inline; }
    .cat-tabs {
      flex-wrap: nowrap;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      padding-bottom: 0.15rem;
    }
    .cat-tabs::-webkit-scrollbar { display: none; }
    .cat-tab {
      flex-shrink: 0;
      white-space: nowrap;
    }
    .face-catalog {
      flex-wrap: nowrap;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      max-height: none;
      scrollbar-width: thin;
      padding: 0.45rem;
    }
    .face-chip {
      flex-shrink: 0;
      white-space: nowrap;
      min-height: 2.1rem;
    }
  }
</style>
