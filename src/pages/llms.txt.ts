import { getCollection } from 'astro:content'
import type { APIRoute } from 'astro'
import { getReading } from '../lib/reading'

export const GET: APIRoute = async ({ site }) => {
  const origin = site ?? new URL('https://ainek.io')
  const abs = (path: string) => new URL(path, origin).href

  const posts = (await getCollection('posts', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.published.getTime() - a.data.published.getTime(),
  )

  const references = posts.filter(p => getReading(p).kind === 'reference')
  const theories = posts.filter(p => getReading(p).kind === 'theory')
  const journals = posts.filter(p => getReading(p).kind === 'journal')
  const others = posts.filter(
    p => !['reference', 'theory', 'journal'].includes(getReading(p).kind),
  )

  const formatEntry = (p: (typeof posts)[number]) => {
    const cleanDesc = (p.data.description || '').replace(/\s+/g, ' ').trim()
    return `- [${p.data.title}](${abs(`/posts/${p.id}/`)})${cleanDesc ? `: ${cleanDesc}` : ''}`
  }

  const refByTopic = (topics: string[]) =>
    references.filter(p => topics.includes(getReading(p).topic))

  const lines: string[] = [
    '# Ainekio',
    '',
    '> Ainekio is an open hardware and local-AI research project pairing source-available 3D-printed quadruped robot companions—8-servo V1, active 650 g 12-servo V2 "Kanzagroth" (~$85–$95 parts BOM), and heavy-duty ~3 kg V3 "Killdozer" with an onboard Radxa Dragon Q6A SBC—with a browser MuJoCo WASM simulator (https://simulator.ainek.io) and Ainekio OS (https://github.com/Greg-Aster/ainekio-os), a local-first personal AI operating system.',
    '',
    'Key technical facts and licensing:',
    '- **Active physical bodies**: 8-servo V1 (~376 g CAD `ESP32-P4` clock-spring baseline supporting standard 3-wire or optional 4th-wire servos + earlier `ESP32-S3` carpet prototype), `650 g` 12-servo V2 "Kanzagroth" (`Waveshare ESP32-P4-WIFI6` / `ESP32-P4-WIFI6-DB` `ESP32-C5`, Study A four-bar legs, 4th-wire servo feedback with calibrated-range walk gating, `2S 21700 5000 mAh` power spine, `8–10 s` per-joint `I²t` thermal fuse, `1.9"` `ST7789` LCD, `OV5647` CSI chin camera, `microWakeWord` + WebRTC VAD), and V3 "Killdozer" (`DS3225 PRO` HV, self-leveling crawler ankles, `2.8"` `ILI9341` TFT, onboard Linux SBC, live in simulator with initial test STLs exported)—all sharing a 5-skin, 59-expression zero-heap C procedural face engine (`visor`, `cyclops`, `retro_oled`, `mecha_slit`, `aperture`) with NVS-persisted HSV/monochrome phosphor themes and `83 KB` WebAssembly parity.',
    '- **Three-path 50 Hz neural motion**: (1) on-chip `50 Hz` `MicroDuck` neural walking (`ESP32-P4` L2 cache), (2) `< 2 ms` parameterized four-bar posture and 6-DoF gaze intents (`orient`, `head_tilt`, `nod`, `wave`, `bow`, `stretch`, `shrug`) preserving seated or standing stances and ordered multi-beat speech coarticulation (`UtteranceCoarticulator`, background speech-shiver retired), and (3) 12-primitive `freestyle-dsl-v1` choreography (`freestyle-dsl-v1-qwen3.5-0.8b.Q4_K_M.gguf` `504.8 MiB` or pure-CPU `Granite-4.0-H-350m` `Q4_K_M` `212.3 MiB`, plus direct `dsl` passthrough and standalone simulator `@freestyle` routing via `sim_router_v1`) compiled in `< 2 ms` into single-frame Fritsch-Carlson C1 Hermite `pose_program` envelopes executed natively at `50 Hz` on `ESP32-P4` Core 1 by `NeuralPose v10` (`838.5 KiB` `int8` PSRAM, `~1.05 ms/tick` RISC-V PIE SIMD, zero `50 Hz` Wi-Fi streaming), backed by `8–10 s` `I²t` locked-rotor cutoff and `3 min` idle Lay-Down.',
    '- **Ainekio OS cognitive stack**: 21 live-editable cognitive workflows in a downward-only Layer 0–3 core (`0` upward layer inversions), `5 Hz` CPU `SubconsciousCore` neural governor (`0%` idle GPU), one resident `unsloth/Qwen4-35B-A3B` Mixture-of-Experts model (`35B` total / `3B` active parameters + `20.5B` CPU Engram table + vision) across `24 GB` of local dual-GPU VRAM (`16 GB + 8 GB`)—plus a maintained `16 GB` single-GPU `Qwen3.5-9B` preset—mounting three plug-in LoRAs (4-stage Persona, Embodied Tasks, and Self-Coding fitted via local `gguf_packed` training) with KV-cache-preserving zero-thinking prefill on `body_event`/mid-loop steps, ordered multi-beat TTS coarticulation, `requestId`-correlated `650 ms` browser-TTS echo suppression (`90 s` socket-scoped gateway leases) + external-speech `ESP32-P4` LCD talking sync, per-robot AI fencing, dormant bridge mute, systemd user units, `24/7` `body.ainek.io` Cloud Uplink, and a 10-stage `02:00` Sleep cycle (including Reactive mode) with automatic VRAM unloading.',
    '- **Licensing**: Hardware, CAD, and docs under `CC BY-NC-SA 4.0`; firmware, policies, and Ainekio OS under `PolyForm-Noncommercial-1.0.0` (free for personal, hobbyist, and academic builds); shared 3D ECS engine `@ainekio/engine` under `MIT`.',
    '',
    '## Live Applications & Source Repositories',
    '',
    `- [Ainekio Project Homepage & 1:1 3D CAD Studio](${abs('/')}): Interactive millimeter-scale Three.js CAD studio (V1, V2 "Kanzagroth", and V3 "Killdozer" with 54 MuJoCo Neural Gait & Neural Pose clips) and system directory.`,
    '- [Ainekio 3D Web Robot Simulator (simulator.ainek.io)](https://simulator.ainek.io/): Zero-install browser 500 Hz MuJoCo WASM + compiled ESP32-P4 firmware digital twin for Ainekio V1, V2 "Kanzagroth", and V3 "Killdozer" across interactive 3D worlds (plus optional sandbox robot models and test terrains), with PS4/Xbox gamepad support and moderated PeerJS multiplayer.',
    '- [Ainekio YouTube Channel (@Ainekio)](https://www.youtube.com/@Ainekio): Floor walking trials, neural gait demos, simulator runs, and hardware build videos.',
    '- [Greg-Aster/Ainekio-bot (GitHub)](https://github.com/Greg-Aster/Ainekio-bot): Quadruped CAD/STLs, ESP32-P4 & ESP32-S3 firmware, MuJoCo/MJX RL pipelines, Body Control gateway, and browser simulator.',
    '- [Greg-Aster/ainekio-os (GitHub)](https://github.com/Greg-Aster/ainekio-os): Local-first AI companion operating system—durable cognitive workflows, episodic vector memory, Whisper/Kokoro voice I/O, LoRA training, and embodied bridge.',
    '- [Greg-Aster/ainekio-engine (GitHub, MIT)](https://github.com/Greg-Aster/ainekio-engine): Framework-neutral TypeScript 3D simulation & game ECS engine with Three.js, Rapier3D, and PeerJS multiplayer adapters.',
    `- [Mind & Theory (Ainekio OS Philosophy & Cognition)](${abs('/mind/')}): Dedicated hub for essays on companion consciousness, intentional agency, local weight evolution, and Ainekio OS architecture.`,
    `- [Photos, Floor Walking Videos & Wiring Gallery](${abs('/gallery/')}): Hardware photos, carpet walking videos, 59-expression LCD/OLED sheets, and pinout schematics.`,
    `- [Build Journal & Workbench Status](${abs('/updates/')}): Chronological engineering milestones and current workbench status.`,
    `- [Full Article Archive](${abs('/archive/')}): Searchable library of all ${posts.length} technical guides and build reports.`,
    `- [About & Licensing](${abs('/about/')}): Project provenance, hardware/software licensing, and contact details.`,
    '',
    '## Overview & Architecture Reference Guides',
    '',
    ...refByTopic(['overview', 'metahuman']).map(formatEntry),
    '',
    '## Hardware, Mechanics, Firmware & Safety Reference Guides',
    '',
    ...refByTopic(['body', 'v1', 'legs', 'control', 'perception']).map(
      formatEntry,
    ),
    '',
    '## Mind & Theory Essays (Companion Cognition & Philosophy)',
    '',
    ...theories.map(formatEntry),
    '',
    '## Chronological Build Journal Milestones',
    '',
    ...journals.map(formatEntry),
  ]

  if (others.length > 0) {
    lines.push(
      '',
      '## Historical & Early Design Records',
      '',
      ...others.map(formatEntry),
    )
  }

  lines.push('')

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
    },
  })
}
