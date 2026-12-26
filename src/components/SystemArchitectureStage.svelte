<script lang="ts">
import { onDestroy, onMount } from 'svelte'
import {
  type FaceRecipeMeta,
  ROBOT_FACE_CATALOG,
  ROBOT_FACE_STYLES,
  type RobotFacePreviewRenderer,
  type RobotFaceStyleId,
  createRobotFacePreview,
} from '../lib/robot-faces'
import { url } from '../utils/url-utils'

type ScenarioId =
  | 'room-greet'
  | 'jam-reflex'
  | 'improvised-action'
  | 'memory-recall'
  | 'nightly-memory'
type LayerTag = 'ON THE ROBOT' | 'HOME PC BRIDGE' | 'AINEKIO OS'
type CapabilityStatus = 'demonstrated' | 'active-rd'
type FaceCategory =
  | 'cognitive'
  | 'social'
  | 'speaking'
  | 'gaits'
  | 'gestures'
  | 'all'

interface LoopStep {
  layer: LayerTag
  title: string
  detail: string
  face: string
}

interface ScenarioSpec {
  id: ScenarioId
  label: string
  status: CapabilityStatus
  statusText: string
  summary: string
  physicalReaction: string
  href: string
  linkLabel: string
  steps: readonly LoopStep[]
}

interface HuePreset {
  readonly hue: number
  readonly label: string
  readonly swatch?: string
}

const HUE_PRESETS: readonly HuePreset[] = [
  { hue: -1, label: 'Auto' },
  { hue: 190, label: 'Cyan', swatch: 'hsl(190 95% 55%)' },
  { hue: 38, label: 'Amber', swatch: 'hsl(38 95% 55%)' },
  { hue: 138, label: 'Phosphor', swatch: 'hsl(138 86% 52%)' },
  { hue: 215, label: 'Cobalt', swatch: 'hsl(215 95% 60%)' },
  { hue: 350, label: 'Crimson', swatch: 'hsl(350 90% 58%)' },
]

const SKIN_TAB_LABELS: Record<RobotFaceStyleId, string> = {
  visor: 'Visor',
  cyclops: 'Cyclops',
  retro_oled: 'OLED',
  mecha_slit: 'Mecha',
  aperture: 'Aperture',
}

const SCENARIOS: readonly ScenarioSpec[] = [
  {
    id: 'room-greet',
    label: 'Enters the room',
    status: 'demonstrated',
    statusText: 'Demonstrated on physical V2',
    summary:
      'Someone walks into view — camera vision runs on your home GPU so onboard motor control never stutters.',
    physicalReaction:
      'Pitches head toward movement, shifts into a seated front-paw wave, and holds eye contact.',
    href: '/posts/vision-loop/',
    linkLabel: 'vision, face & voice guide',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Spot motion & snap a camera frame',
        detail:
          'The robot turns toward activity and streams a live chin-camera frame over Wi-Fi.',
        face: 'curious',
      },
      {
        layer: 'HOME PC BRIDGE',
        title: 'Recognize people & open floor space',
        detail:
          'Your home PC inspects the frame for faces, obstacles, and floor depth without interrupting speech.',
        face: 'listening',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Check context & choose a greeting',
        detail:
          'Ainekio OS checks who is home and pairs a natural spoken hello with a gesture.',
        face: 'talk_happy',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Wave and animate the visor',
        detail:
          'V2 executes a smooth three-leg wave while rendering a warm procedural smile at 50 Hz.',
        face: 'happy',
      },
    ],
  },
  {
    id: 'jam-reflex',
    label: 'Trapped leg',
    status: 'demonstrated',
    statusText: 'Demonstrated on physical V2',
    summary:
      'A front leg snags on thick carpet or binds against furniture during a walk.',
    physicalReaction:
      'Shifts weight onto three legs to lift minor snags, or cuts motor torque within seconds and asks for help.',
    href: '/posts/jam-protection-and-thermal-safety/',
    linkLabel: 'jam protection & motor safety',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Feel the stalled joint directly',
        detail:
          '4th-wire analog feedback reveals a servo stopped reaching the angle it was commanded to hold.',
        face: 'surprised',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Shift balance to free carpet drag',
        detail:
          'On-chip 50 Hz posture control leans onto three legs and lifts the caught paw clear.',
        face: 'thinking',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Cut motor power if genuinely pinned',
        detail:
          'If the limb stays locked, onboard thermal protection shuts down that servo before gears or coils cook.',
        face: 'angry',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Pause the errand & ask for a hand',
        detail:
          'The robot reports which leg jammed so Ainekio OS stops walking and tells you it is stuck.',
        face: 'confused',
      },
    ],
  },
  {
    id: 'improvised-action',
    label: 'Unfamiliar request',
    status: 'demonstrated',
    statusText: 'Demonstrated on physical V2 & Sim',
    summary:
      'You ask Ainekio to act out an unscripted scene or perform a gesture that was never hand-animated.',
    physicalReaction:
      'Improvises multi-beat head tilts, crouches, paw-kneading, and timed mouth sync alongside deadpan dialogue.',
    href: '/posts/three-system-neural-architecture/',
    linkLabel: 'improvised choreography & neural gait guide',
    steps: [
      {
        layer: 'ON THE ROBOT',
        title: 'Stream your spoken prompt',
        detail:
          'Open-mic duplex voice captures your request while blocking echo from the robot or browser speaker.',
        face: 'listening',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Compose dialogue & motion primitives',
        detail:
          'A compact choreography model sequences 12 safe body primitives to match the beats of its spoken reply.',
        face: 'thinking',
      },
      {
        layer: 'HOME PC BRIDGE',
        title: 'Fence joint & balance limits',
        detail:
          'The gateway compiles smooth spline keyframes and verifies center-of-mass stability before dispatch.',
        face: 'excited',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Perform speech & motion together',
        detail:
          'ESP32-P4 runs closed-loop balance at 50 Hz while syncing mouth movement and body beats.',
        face: 'celebrate',
      },
    ],
  },
  {
    id: 'memory-recall',
    label: 'Recalls conversation',
    status: 'demonstrated',
    statusText: 'Demonstrated in Ainekio OS',
    summary:
      'Days later, you bring up an earlier project or joke — everything lives locally on your own drive.',
    physicalReaction:
      'Perks up into an attentive listening crouch, shifts gaze toward you, and answers with continuity.',
    href: '/posts/ainekio-os/',
    linkLabel: 'Ainekio OS & memory guide',
    steps: [
      {
        layer: 'AINEKIO OS',
        title: 'Search local episodic memory',
        detail:
          'Retrieves timestamped past conversations and room observations without sending a byte to the cloud.',
        face: 'thinking',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Keep real facts separate from AI notes',
        detail:
          'Verified transcripts and camera events stay strictly separated from the companion’s own reflections.',
        face: 'curious',
      },
      {
        layer: 'HOME PC BRIDGE',
        title: 'Pair spoken tone with posture',
        detail:
          'Selects a matching conversational posture and visor expression in under two milliseconds.',
        face: 'talk_happy',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Respond like the same companion',
        detail:
          'Delivers the reply with familiar personality, expressive eyes, and subtle head orientation.',
        face: 'love',
      },
    ],
  },
  {
    id: 'nightly-memory',
    label: 'Overnight learning',
    status: 'active-rd',
    statusText: 'Active R&D · Nightly GPU cycle',
    summary:
      'When the house goes quiet at night, the body rests while the local GPU consolidates the day into updated weights.',
    physicalReaction:
      'Lowers smoothly onto its belly, powers down all 12 servos to cool off, and dims into a slow sleep pulse.',
    href: '/posts/bounded-autonomy/',
    linkLabel: 'autonomy & sleep-cycle guide',
    steps: [
      {
        layer: 'HOME PC BRIDGE',
        title: 'Detect a quiet room & wind down',
        detail:
          'After sustained quiet, the bridge eases the robot from standing idle into a flat resting posture.',
        face: 'bored',
      },
      {
        layer: 'ON THE ROBOT',
        title: 'Relax servos & enter sleep visor',
        detail:
          'Motor PWM drops to zero heat and the visor shifts into a calm breathing sleep animation.',
        face: 'sleepy',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Distill the day across 10 sleep stages',
        detail:
          'Reviews conversations, failures, and room moments into clean episodic summaries and training pairs.',
        face: 'thinking',
      },
      {
        layer: 'AINEKIO OS',
        title: 'Free the GPU & train overnight adapters',
        detail:
          'Unloads the daytime chat model so the same home GPU can train refreshed LoRA weights before morning.',
        face: 'rest',
      },
    ],
  },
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
const SPEAKING_FACES = new Set([
  'talk_sad',
  'talk_angry',
  'talk_surprised',
  'talk_sleepy',
  'talk_love',
  'talk_excited',
  'talk_confused',
  'talk_thinking',
])
const GAIT_FACES = new Set([
  'idle',
  'stand',
  'neutral',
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
  if (SPEAKING_FACES.has(name)) return 'speaking'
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

const CATEGORY_TABS: readonly {
  id: FaceCategory
  label: string
  count: number
}[] = [
  {
    id: 'cognitive',
    label: 'Thinking',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'cognitive')
      .length,
  },
  {
    id: 'social',
    label: 'Moods',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'social')
      .length,
  },
  {
    id: 'speaking',
    label: 'Speaking',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'speaking')
      .length,
  },
  {
    id: 'gaits',
    label: 'Walking',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'gaits')
      .length,
  },
  {
    id: 'gestures',
    label: 'Actions',
    count: ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === 'gestures')
      .length,
  },
  { id: 'all', label: 'All', count: ROBOT_FACE_CATALOG.length },
]

let activeScenarioId: ScenarioId = 'room-greet'
let activeStepIdx = 0
let activeStyle: RobotFaceStyleId = 'visor'
let hueDeg = -1
let tintAll = false
let talkingPreview = false
let activeCategory: FaceCategory = 'cognitive'
let activeFace = SCENARIOS[0].steps[0].face
let labOpen = false

let rootEl: HTMLDivElement | null = null
let canvasEl: HTMLCanvasElement | null = null
let renderer: RobotFacePreviewRenderer | null = null
let rafId = 0
let observer: IntersectionObserver | null = null
let isVisible = true
let faceStartMs = 0
let lastPaintMs = -1000
let reducedMotion = false
let reducedMotionMql: MediaQueryList | null = null

function handleReducedMotionChange(e: MediaQueryListEvent) {
  reducedMotion = e.matches
  if (reducedMotion) {
    stopLoop()
    paintOnce(0)
  } else {
    startLoop()
  }
}

$: currentScenario =
  SCENARIOS.find(s => s.id === activeScenarioId) ?? SCENARIOS[0]
$: currentStyle =
  ROBOT_FACE_STYLES.find(s => s.id === activeStyle) ?? ROBOT_FACE_STYLES[0]
$: currentRecipe = FACE_BY_NAME.get(activeFace) ?? ROBOT_FACE_CATALOG[0]
$: visibleFaces =
  activeCategory === 'all'
    ? ROBOT_FACE_CATALOG
    : ROBOT_FACE_CATALOG.filter(f => categoryOf(f.name) === activeCategory)

function nowElapsed(): number {
  return typeof performance !== 'undefined'
    ? Math.max(0, performance.now() - faceStartMs)
    : 0
}

function selectScenario(id: ScenarioId) {
  activeScenarioId = id
  activeStepIdx = 0
  const scenario = SCENARIOS.find(s => s.id === id)
  if (scenario) {
    syncStepFace(scenario.steps[0].face)
  }
}

function selectStep(idx: number) {
  activeStepIdx = idx
  const step = currentScenario.steps[idx]
  if (step) syncStepFace(step.face)
}

function syncStepFace(faceName: string) {
  if (activeCategory !== 'all') {
    activeCategory = categoryOf(faceName)
  }
  setFace(faceName)
}

function advanceStep() {
  const nextIdx = (activeStepIdx + 1) % currentScenario.steps.length
  selectStep(nextIdx)
}

function selectStyle(id: RobotFaceStyleId) {
  activeStyle = id
  paintOnce(nowElapsed())
}

function selectHue(nextHue: number) {
  hueDeg = nextHue
  if (nextHue < 0) tintAll = false
  paintOnce(nowElapsed())
}

function selectTintScope(nextTintAll: boolean) {
  tintAll = nextTintAll
  if (hueDeg < 0) {
    hueDeg = currentStyle.defaultMonoHue
  }
  paintOnce(nowElapsed())
}

function toggleTalking() {
  talkingPreview = !talkingPreview
  paintOnce(nowElapsed())
}

function setFace(name: string) {
  activeFace = name
  faceStartMs = typeof performance !== 'undefined' ? performance.now() : 0
  paintOnce(0)
}

function paintOnce(elapsedMs: number) {
  if (!renderer) return
  renderer.paint(activeFace, Math.max(0, elapsedMs), {
    style: activeStyle,
    hueDeg,
    tintAll,
    talking: talkingPreview,
  })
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
  reducedMotionMql =
    window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null
  reducedMotion = reducedMotionMql?.matches ?? false
  reducedMotionMql?.addEventListener('change', handleReducedMotionChange)
  faceStartMs = performance.now()
  renderer = createRobotFacePreview(canvasEl, () => {
    paintOnce(nowElapsed())
  })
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
  reducedMotionMql?.removeEventListener('change', handleReducedMotionChange)
  reducedMotionMql = null
  observer?.disconnect()
  observer = null
  renderer = null
})
</script>

<div id="architecture" class="arch-stage" bind:this={rootEl}>
  <!-- LEFT: LIVE MIND <-> BODY SCENARIO WALKTHROUGH -->
  <div class="loop-pane">
    <div class="pane-header">
      <div class="pane-header-left">
        <span class="pane-tag">EXPERIENCE A SCENARIO</span>
        <span
          class="capability-badge"
          class:is-demonstrated={currentScenario.status === 'demonstrated'}
          class:is-rd={currentScenario.status === 'active-rd'}
        >
          <span class="cap-dot" aria-hidden="true"></span>
          {currentScenario.statusText}
        </span>
      </div>
      <button type="button" class="step-next-btn" on:click={advanceStep}>
        Next beat →
      </button>
    </div>

    <div class="scenario-tabs" role="tablist" aria-label="Companion scenarios">
      {#each SCENARIOS as sc (sc.id)}
        <button
          type="button"
          role="tab"
          aria-selected={activeScenarioId === sc.id}
          class="scenario-tab"
          class:is-active={activeScenarioId === sc.id}
          on:click={() => selectScenario(sc.id)}
        >
          <span>{sc.label}</span>
        </button>
      {/each}
    </div>

    <p class="scenario-summary">{currentScenario.summary}</p>
    <p class="physical-reaction">
      <strong>Body reaction:</strong> {currentScenario.physicalReaction}
    </p>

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
            <span class="step-idx">{idx + 1}</span>
            <span class="step-body">
              <span class="step-top">
                <span class="step-title">{step.title}</span>
                <span class="step-layer">{step.layer}</span>
              </span>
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

  <!-- RIGHT: BIT-EXACT 5-SKIN C-FIRMWARE WASM FACE PREVIEW -->
  <div class="visor-pane">
    <div class="pane-header">
      <span class="pane-tag">LIVE PROCEDURAL FACE · 5 SKINS</span>
      <span class="pane-active-face" aria-live="polite">{formatFaceLabel(currentRecipe.name)}</span>
    </div>

    <div class="visor-bezel">
      <div class="visor-screen-wrap">
        <canvas
          bind:this={canvasEl}
          class="visor-canvas"
          class:is-pixelated={activeStyle === 'retro_oled'}
          width="320"
          height="170"
          aria-label={`Live ${currentStyle.label} face skin showing ${formatFaceLabel(currentRecipe.name)} expression`}
        ></canvas>
      </div>
    </div>

    <div class="skin-row" role="group" aria-label="Choose procedural face skin">
      {#each ROBOT_FACE_STYLES as skin (skin.id)}
        <button
          type="button"
          class="disp-btn"
          class:is-active={activeStyle === skin.id}
          aria-pressed={activeStyle === skin.id}
          title={skin.label}
          on:click={() => selectStyle(skin.id)}
        >
          {#if skin.lineage}
            <span class={`lineage-key is-${skin.lineage}`} aria-hidden="true"></span>
          {/if}
          <span>{SKIN_TAB_LABELS[skin.id]}</span>
        </button>
      {/each}
    </div>

    {#if labOpen}
      <div class="visor-lab">
        <div class="theme-bar" role="group" aria-label="Color theme and voice animation">
          <div class="hue-presets" role="group" aria-label="Accent hue presets">
            {#each HUE_PRESETS as preset (preset.hue)}
              <button
                type="button"
                class="hue-btn"
                class:is-active={hueDeg === preset.hue}
                aria-pressed={hueDeg === preset.hue}
                title={preset.hue < 0 ? 'Default multi-color palette' : `${preset.label} (${preset.hue}°)`}
                on:click={() => selectHue(preset.hue)}
              >
                {#if preset.swatch}
                  <span class="hue-swatch" style={`background:${preset.swatch}`} aria-hidden="true"></span>
                {/if}
                <span>{preset.label}</span>
              </button>
            {/each}
          </div>

          <div class="mode-toggles">
            <div class="scope-seg" role="group" aria-label="Color tint scope">
              <button
                type="button"
                class="scope-btn"
                class:is-active={hueDeg >= 0 && !tintAll}
                aria-pressed={hueDeg >= 0 && !tintAll}
                title="Tint resting cyan/teal/blue tones while keeping emotion colors"
                on:click={() => selectTintScope(false)}
              >
                Identity
              </button>
              <button
                type="button"
                class="scope-btn"
                class:is-active={hueDeg >= 0 && tintAll}
                aria-pressed={hueDeg >= 0 && tintAll}
                title="Single-color phosphor tint across all expressions"
                on:click={() => selectTintScope(true)}
              >
                Mono
              </button>
            </div>

            <button
              type="button"
              class="talk-btn"
              class:is-active={talkingPreview}
              aria-pressed={talkingPreview}
              title="Preview speaking animation"
              on:click={toggleTalking}
            >
              Talk
            </button>
          </div>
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
    {/if}

    <div class="visor-footer">
      <button
        type="button"
        class="lab-toggle-btn"
        class:is-open={labOpen}
        aria-expanded={labOpen}
        on:click={() => (labOpen = !labOpen)}
      >
        <span>Expression &amp; tint lab ({ROBOT_FACE_CATALOG.length})</span>
        <span aria-hidden="true">{labOpen ? '▴' : '▾'}</span>
      </button>
      <a class="pane-link" href={url('/posts/vision-loop/')}>
        Vision &amp; face guide →
      </a>
    </div>
  </div>
</div>

<style>
  .arch-stage {
    display: grid;
    grid-template-columns: minmax(0, 1.14fr) minmax(0, 1fr);
    gap: 1.5rem;
    margin-bottom: 2rem;
    align-items: stretch;
  }

  .loop-pane,
  .visor-pane {
    display: flex;
    flex-direction: column;
    padding: 1.25rem;
    background: var(--surface-panel);
    border: 1px solid var(--hairline);
    border-radius: var(--radius-card);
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
  .pane-tag {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: var(--text-xs-mono);
    font-weight: 600;
    letter-spacing: var(--tracking-eyebrow);
    color: var(--text-color-muted);
  }
  .pane-active-face {
    padding: 0.2rem 0.55rem;
    border-radius: 2px;
    background: var(--surface-inset);
    border: 1px solid var(--hairline);
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    color: var(--primary);
  }
  .step-next-btn {
    padding: 0.25rem 0.6rem;
    border-radius: 2px;
    border: 1px solid var(--hairline-accent);
    background: color-mix(in srgb, var(--primary) 10%, transparent);
    color: var(--primary);
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    cursor: pointer;
    transition: background-color 140ms ease;
  }
  .step-next-btn:hover {
    background: color-mix(in srgb, var(--primary) 18%, transparent);
  }

  .pane-header-left {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.65rem;
  }

  .capability-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.18rem 0.5rem;
    border-radius: 3px;
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    background: rgb(52 211 153 / 0.12);
    border: 1px solid rgb(52 211 153 / 0.35);
    color: #6ee7b7;
  }
  .capability-badge.is-rd {
    background: rgb(245 158 11 / 0.12);
    border-color: rgb(245 158 11 / 0.38);
    color: #fcd34d;
  }
  .cap-dot {
    width: 0.38rem;
    height: 0.38rem;
    border-radius: 999px;
    background: currentColor;
  }

  /* SCENARIO SELECTOR (5 EXPERIENTIAL SCENARIOS) */
  .scenario-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-bottom: 0.875rem;
  }
  .scenario-tab {
    flex: 1 1 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    padding: 0.45rem 0.65rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: var(--text-color-secondary);
    font-size: var(--text-xs-mono);
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
  }
  .scenario-tab:hover {
    border-color: var(--hairline-strong);
    color: var(--text-color);
  }
  .scenario-tab.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 13%, rgb(14 22 31));
    color: var(--primary);
    font-weight: 600;
  }

  .scenario-summary {
    margin: 0 0 0.45rem;
    font-size: var(--text-base);
    line-height: 1.55;
    color: var(--text-color);
  }

  .physical-reaction {
    margin: 0 0 0.875rem;
    padding-left: 0.7rem;
    border-left: 2px solid var(--lineage-os, var(--primary));
    font-size: 0.9375rem;
    line-height: 1.5;
    color: var(--text-color-secondary);
  }
  .physical-reaction strong {
    color: var(--primary);
    font-weight: 600;
  }

  /* 4-STEP REAL EXECUTION CHAIN */
  .loop-steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.4rem;
    flex-grow: 1;
  }
  .loop-step {
    position: relative;
    display: grid;
    grid-template-columns: 1.4rem minmax(0, 1fr);
    gap: 0.55rem;
    width: 100%;
    padding: 0.58rem 0.65rem;
    text-align: left;
    border-radius: 3px;
    border: 0;
    border-bottom: 1px solid rgb(255 255 255 / 0.07);
    background: transparent;
    color: inherit;
    opacity: 0.74;
    cursor: pointer;
    transition: background-color 140ms ease, opacity 140ms ease;
  }
  .loop-step:hover {
    opacity: 0.95;
    background: rgb(255 255 255 / 0.03);
  }
  .loop-step.is-active {
    opacity: 1;
    box-shadow: inset 2px 0 0 var(--primary);
    background: color-mix(in srgb, var(--primary) 11%, rgb(14 22 31));
  }
  .step-idx {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: var(--text-xs-mono);
    font-weight: 600;
    color: var(--text-color-muted);
    padding-top: 0.08rem;
  }
  .loop-step.is-active .step-idx { color: var(--primary); }
  .step-body {
    display: grid;
    gap: 0.16rem;
    min-width: 0;
  }
  .step-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.25rem 0.75rem;
  }
  .step-layer {
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    letter-spacing: var(--tracking-eyebrow);
    color: var(--text-color-muted);
  }
  .loop-step.is-active .step-layer { color: var(--signal-live); }
  .step-title {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-color);
    line-height: 1.3;
  }
  .step-detail {
    font-size: var(--text-sm);
    line-height: 1.42;
    color: var(--text-color-secondary);
  }

  .loop-footer {
    margin-top: 0.875rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--hairline);
  }
  .pane-link {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--primary);
    text-decoration: none;
  }
  .pane-link:hover { text-decoration: underline; }

  /* 5-SKIN C-FIRMWARE WASM DISPLAY CONSOLE */
  .visor-bezel {
    padding: 1.125rem;
    background: var(--surface-recessed);
    border-radius: var(--radius-control);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-grow: 1;
    min-height: 13.25rem;
    margin-bottom: 0.875rem;
  }
  .visor-screen-wrap {
    width: 100%;
    max-width: 22rem;
    border-radius: 3px;
    overflow: hidden;
    background: #000;
  }

  .visor-canvas {
    display: block;
    width: 100%;
    height: auto;
    aspect-ratio: 320 / 170;
    background: #000;
  }
  .visor-canvas.is-pixelated { image-rendering: pixelated; }

  .skin-row {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.375rem;
    margin-bottom: 0.875rem;
  }
  .disp-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.32rem;
    min-height: 2.125rem;
    padding: 0.32rem 0.35rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: var(--text-color-secondary);
    font-size: var(--text-xs-mono);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
  }
  .disp-btn:hover { border-color: var(--hairline-strong); color: var(--text-color); }
  .disp-btn.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 13%, rgb(14 22 31));
    color: var(--primary);
    font-weight: 600;
  }

  .visor-lab {
    display: grid;
    gap: 0.625rem;
    padding-top: 0.75rem;
    margin-bottom: 0.875rem;
    border-top: 1px solid var(--hairline);
  }

  .theme-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.375rem;
  }
  .hue-presets {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
  }
  .hue-btn,
  .scope-btn,
  .talk-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.28rem;
    min-height: 1.65rem;
    padding: 0.2rem 0.45rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.8);
    color: var(--text-color-secondary);
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    letter-spacing: var(--tracking-mono);
    cursor: pointer;
    transition: border-color 130ms ease, color 130ms ease, background-color 130ms ease;
  }
  .hue-btn:hover,
  .scope-btn:hover,
  .talk-btn:hover {
    border-color: var(--hairline-strong);
    color: var(--text-color);
  }
  .hue-btn.is-active,
  .scope-btn.is-active,
  .talk-btn.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 15%, rgb(14 22 31));
    color: var(--primary);
  }
  .hue-swatch {
    width: 0.42rem;
    height: 0.42rem;
    border-radius: 1px;
    flex-shrink: 0;
  }
  .mode-toggles {
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .scope-seg {
    display: inline-flex;
    gap: 0.18rem;
  }

  .cat-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-bottom: 0.5rem;
  }
  .cat-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    min-height: 1.9rem;
    padding: 0.28rem 0.55rem;
    border-radius: 2px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--text-color-muted);
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: var(--tracking-mono);
    cursor: pointer;
    transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;
  }
  .cat-tab:hover { color: var(--text-color); }
  .cat-tab.is-active {
    color: var(--primary);
    border-color: var(--hairline-accent);
    background: color-mix(in srgb, var(--primary) 10%, transparent);
  }
  .cat-count { color: inherit; }

  .face-catalog {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 0.375rem;
    max-height: 9.5rem;
    overflow-y: auto;
    padding: 0.25rem 0;
  }

  .visor-footer {
    margin-top: auto;
    padding-top: 0.75rem;
    border-top: 1px solid var(--hairline);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }

  .lab-toggle-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.25rem 0.6rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: var(--surface-inset);
    color: var(--text-color-secondary);
    font-family: var(--font-mono-tech);
    font-size: var(--text-xs-mono);
    font-weight: 600;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
  }
  .lab-toggle-btn:hover,
  .lab-toggle-btn.is-open {
    border-color: var(--hairline-accent);
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 10%, var(--surface-inset));
  }
  .face-chip {
    min-height: 1.95rem;
    padding: 0.3rem 0.6rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: var(--text-color-secondary);
    font-size: var(--text-xs-mono);
    font-weight: 500;
    cursor: pointer;
    transition: border-color 130ms ease, color 130ms ease, background-color 130ms ease;
  }
  .face-chip:hover {
    border-color: var(--hairline-strong);
    color: var(--text-color);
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
    width: 0.4rem;
    height: 0.4rem;
    flex-shrink: 0;
  }
  .lineage-key.is-v1 { background: var(--lineage-v1); }
  .lineage-key.is-v2 { background: var(--lineage-v2); }
  .lineage-key.is-v3 { background: var(--lineage-v3); }

  @media (max-width: 1180px) {
    .skin-row {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @media (max-width: 1020px) {
    .arch-stage { grid-template-columns: 1fr; }
    .skin-row {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }
  @media (max-width: 767px), (pointer: coarse) {
    .step-next-btn,
    .scenario-tab,
    .loop-step,
    .disp-btn,
    .lab-toggle-btn,
    .hue-btn,
    .scope-btn,
    .talk-btn,
    .cat-tab,
    .face-chip {
      min-height: 44px;
    }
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
    .step-next-btn {
      min-height: 44px;
      padding: 0.3rem 0.7rem;
    }
    .scenario-tabs {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0.4rem;
    }
    .loop-step:not(.is-active) .step-detail {
      display: none;
    }
    .skin-row {
      display: flex;
      flex-wrap: nowrap;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      gap: 0.35rem;
      padding-bottom: 0.1rem;
    }
    .skin-row::-webkit-scrollbar { display: none; }
    .disp-btn {
      flex-shrink: 0;
      min-height: 44px;
      padding: 0.35rem 0.7rem;
    }
    .hue-btn,
    .scope-btn,
    .talk-btn {
      min-height: 44px;
      padding: 0.25rem 0.6rem;
    }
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
      min-height: 44px;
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
      min-height: 44px;
    }
  }
</style>
