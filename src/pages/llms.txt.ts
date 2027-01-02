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
    '- **Active physical & CAD bodies**: 8-servo V1 (~376 g CAD `ESP32-P4` clock-spring baseline supporting standard 3-wire or optional 4th-wire servos + earlier `ESP32-S3` carpet prototype), `650 g` 12-servo V2 "Kanzagroth" (`Waveshare ESP32-P4-WIFI6` / `ESP32-P4-WIFI6-DB` `ESP32-C5`, Study A four-bar legs, 4th-wire servo feedback with OBD-II diagnostics & `8–10 s` per-joint `I²t` thermal fuse, `2S 21700 5000 mAh` power spine, `1.9"` `ST7789` LCD, `OV5647` CSI chin camera, on-chip `Kiolec` inner speech, plus `Orange Pi Zero 3W` Rev D carrier study), and V3 "Killdozer" (`12× DS3225 PRO` HV, Option A-1 self-leveling crawler ankles, `2.8"` `ILI9341` TFT, dual-track `Radxa Dragon Q6A` + `ESP32-P4` breakout baseline and 6-layer `162 × 64 mm` Rev A4 single motherboard)—all sharing a 5-skin, 59-expression zero-heap C procedural face engine with NVS-persisted phosphor themes and WebAssembly parity.',
    '- **Three-path 50 Hz neural motion & OBD-II diagnostics**: (1) on-chip `50 Hz` `MicroDuck` neural walking, (2) `< 2 ms` parameterized four-bar posture and 6-DoF gaze intents preserving seated or standing stances with ordered multi-beat speech coarticulation, and (3) `freestyle-dsl-v1` choreography (`15,000`-example physics-filtered curriculum) compiled into C1 Hermite `pose_program` envelopes executed on-chip at `50 Hz` by `NeuralPose v11`, backed by Body Control OBD-II trouble codes (fault-onset 12-joint freeze-frames, readiness/wiggle/stand self-tests, 5 warning lights) and a guided 12-joint Calibration Workbench.',
    '- **Ainekio OS cognitive stack**: 21 live-editable cognitive workflows in a downward-only Layer 0–3 core, `5 Hz` CPU `SubconsciousCore` neural governor with learned human-presence restraint (40-second stillness timer retired, stationary `MoGe-2` depth auto-paused, `0%` idle GPU), one resident `unsloth/Qwen4-35B-A3B` Mixture-of-Experts model across `24 GB` of local dual-GPU VRAM (plus `16 GB` `Qwen3.5-9B` preset) mounting Persona, Task, and Self-Coding LoRAs, silent scratchpads capped at `25%` of inner memory with deliberate `Kiolec` thoughts sequenced ahead of spoken replies, 8-lane voice routing with a 6-slider live audio mixer, zero-token-when-healthy OBD-II fault projection, and a 10-stage `02:00` Sleep cycle.',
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
    `- [Photos, Floor Walking Videos & Wiring Gallery](${abs('/gallery/')}): Hardware photos, carpet walking videos, 59-expression LCD/OLED sheets, and pinout schematics.`,
    `- [System Changelog & Version History](${abs('/changelog/')}): Dated revision history across Ainekio V1, V2 "Kanzagroth", V3 "Killdozer", Body Control, and Ainekio OS.`,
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
