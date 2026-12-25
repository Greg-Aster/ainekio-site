<script lang="ts">
import { getDefaultHue, getHue, setHue } from '@/utils/setting-utils'
import Icon from '@iconify/svelte/dist/Icon.svelte'
import { onMount } from 'svelte'

export let themeColorLabel = 'Interface Accent Hue'
export let resetButtonLabel = 'Reset accent to 190° Visor Cyan'

const PRESETS: readonly {
  hue: number
  code: string
  label: string
  swatch: string
}[] = [
  { hue: 190, code: '190°', label: 'Visor Cyan', swatch: '#20cfff' },
  { hue: 220, code: '220°', label: 'V1 Cobalt', swatch: '#3b82f6' },
  { hue: 350, code: '350°', label: 'V2 Crimson', swatch: '#e11d48' },
  { hue: 38, code: '38°', label: 'V3 Amber', swatch: '#f59e0b' },
]

let hue = 190
let defaultHue = 190
let mounted = false

onMount(() => {
  defaultHue = getDefaultHue()
  hue = getHue()
  mounted = true
})

function selectHue(next: number) {
  hue = next
}

function resetHue() {
  hue = defaultHue
}

$: if (mounted && (hue || hue === 0)) {
  setHue(hue)
}
</script>

<div
  id="display-setting"
  class="accent-popover float-panel float-panel-closed"
  role="region"
  aria-label={themeColorLabel}
  hidden
>
  <div class="accent-header">
    <span class="accent-readout">
      ACCENT <span class="accent-sep" aria-hidden="true">//</span>
      <strong id="hueValue">{hue}°</strong>
    </span>
    <button
      type="button"
      aria-label={resetButtonLabel}
      title={resetButtonLabel}
      class="accent-reset"
      class:is-hidden={hue === defaultHue}
      disabled={hue === defaultHue}
      on:click={resetHue}
    >
      <Icon icon="fa6-solid:arrow-rotate-left" class="text-[0.72rem]" />
      <span>Reset</span>
    </button>
  </div>

  <div class="accent-presets" role="group" aria-label="Hardware lineage accent presets">
    {#each PRESETS as preset (preset.hue)}
      <button
        type="button"
        class="preset-chip"
        class:is-active={hue === preset.hue}
        aria-pressed={hue === preset.hue}
        on:click={() => selectHue(preset.hue)}
      >
        <span class="preset-key" style={`background:${preset.swatch}`} aria-hidden="true"></span>
        <span class="preset-label">{preset.label}</span>
        <span class="preset-code">{preset.code}</span>
      </button>
    {/each}
  </div>

  <label class="accent-slider-wrap" for="colorSlider">
    <span class="sr-only">{themeColorLabel}</span>
    <input
      id="colorSlider"
      aria-label={themeColorLabel}
      type="range"
      min="0"
      max="360"
      step="2"
      bind:value={hue}
    />
  </label>
</div>

<style>
  .accent-popover {
    position: absolute;
    right: 0;
    width: 15.25rem;
    max-width: calc(100vw - 1rem);
    padding: 0.75rem;
    border-radius: var(--radius-card);
    border: 1px solid var(--hairline-strong);
    background: rgb(10 16 23 / 0.98);
    box-shadow: var(--rim-top), 0 18px 36px rgb(0 0 0 / 0.6);
    z-index: 65;
  }

  .accent-popover.float-panel-closed {
    visibility: hidden;
  }

  .accent-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding-bottom: 0.5rem;
    margin-bottom: 0.625rem;
    border-bottom: 1px solid var(--hairline);
  }

  .accent-readout {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: 0.6875rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--text-color-muted);
  }

  .accent-sep {
    color: rgb(255 255 255 / 0.24);
    margin: 0 0.15rem;
  }

  .accent-readout strong {
    color: var(--primary);
    font-weight: 700;
  }

  .accent-reset {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.2rem 0.45rem;
    min-height: 1.65rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: var(--surface-inset);
    color: rgb(226 232 240 / 0.85);
    font-family: var(--font-mono-tech);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    cursor: pointer;
    transition: border-color 140ms ease, color 140ms ease, opacity 140ms ease;
  }

  .accent-reset:hover:not(:disabled) {
    color: var(--primary);
    border-color: var(--hairline-accent);
  }

  .accent-reset:focus-visible,
  .preset-chip:focus-visible,
  .accent-slider-wrap input[type="range"]:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }

  .accent-reset.is-hidden {
    opacity: 0;
    pointer-events: none;
  }

  .accent-presets {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.375rem;
    margin-bottom: 0.625rem;
  }

  .preset-chip {
    display: grid;
    grid-template-columns: 0.45rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.4rem;
    min-height: 2.15rem;
    padding: 0.3rem 0.48rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: rgb(14 22 31 / 0.85);
    color: rgb(226 232 240 / 0.84);
    font-size: 0.72rem;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition: border-color 130ms ease, color 130ms ease, background-color 130ms ease;
  }

  .preset-chip:hover {
    border-color: var(--hairline-strong);
    color: #f8fafc;
  }

  .preset-chip.is-active {
    border-color: var(--primary);
    background: color-mix(in srgb, var(--primary) 14%, rgb(14 22 31));
    color: #f8fafc;
    font-weight: 600;
  }

  .preset-key {
    width: 0.4375rem;
    height: 0.4375rem;
    flex-shrink: 0;
  }

  .preset-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .preset-code {
    font-family: var(--font-mono-tech);
    font-variant-numeric: tabular-nums;
    font-size: 0.62rem;
    color: var(--text-color-muted);
  }

  .preset-chip.is-active .preset-code {
    color: var(--primary);
  }

  .accent-slider-wrap {
    display: flex;
    align-items: center;
    min-height: 2rem;
    padding: 0 0.25rem;
    border-radius: 2px;
    border: 1px solid var(--hairline);
    background: var(--surface-inset);
    cursor: pointer;
  }

  .accent-slider-wrap input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 0.45rem;
    border-radius: 1px;
    background-image: var(--color-selection-bar);
    cursor: pointer;
  }

  .accent-slider-wrap input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    height: 1rem;
    width: 0.45rem;
    border-radius: 1px;
    border: 1px solid rgb(7 11 16 / 0.9);
    background: #f8fafc;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.55);
  }

  .accent-slider-wrap input[type="range"]::-moz-range-thumb {
    height: 1rem;
    width: 0.45rem;
    border-radius: 1px;
    border: 1px solid rgb(7 11 16 / 0.9);
    background: #f8fafc;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.55);
  }

  @media (max-width: 767px) {
    .accent-popover {
      width: 17.5rem;
    }

    .preset-chip {
      min-height: 44px;
    }

    .accent-slider-wrap {
      min-height: 44px;
    }

    .accent-reset {
      min-height: 44px;
      padding: 0.25rem 0.65rem;
    }
  }
</style>
