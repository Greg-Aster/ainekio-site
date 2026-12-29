export type StageId = '01' | '02' | '03' | '04' | '05' | '06'
export type ScenarioId = 'voice-turn' | 'curiosity' | 'kiolec' | 'body-reflex'
export type ScenarioPipKind = 'primary' | 'amber' | 'waveform' | 'live'
export type EdgeId =
  | 'e01-02'
  | 'e02-03'
  | 'e01-03'
  | 'e03-04'
  | 'e04-05'
  | 'e05-06'
  | 'e06-01'
  | 'e06-05-ret'
  | 'e05-02-ret'
  | 'e06-03-ret'
export type SignalKind = 'forward' | 'return'
export type RobotStance = 'stand' | 'sit' | 'crouch' | 'prone'

export interface SourceLink {
  readonly repo: 'ainekio-os' | 'Ainekio-bot'
  readonly path: string
  readonly href: string
}

export interface NoteLink {
  readonly label: string
  readonly href: string
}

export interface MacroStage {
  readonly id: StageId
  readonly hemisphere: 'mind' | 'body'
  readonly shortTitle: string
  readonly fullTitle: string
  readonly microRole: string
  readonly protocolTag: string
  readonly mobileFlowHint: string
  readonly where: string
  readonly cadence: string
  readonly role: string
  readonly subsystems: readonly string[]
  readonly contractIn: string
  readonly contractOut: string
  readonly face: string
  readonly talking?: boolean
  readonly stance: RobotStance
  readonly hasKiolecToggle?: boolean
  readonly connectedEdges: readonly EdgeId[]
  readonly notes: readonly NoteLink[]
  readonly github: readonly SourceLink[]
}

export interface TraceBeat {
  readonly shortLabel: string
  readonly stageFlowLabel: string
  readonly summary: string
  readonly activeStages: readonly StageId[]
  readonly primaryStage: StageId
  readonly activeEdges: readonly EdgeId[]
  readonly signal: SignalKind
  readonly face: string
  readonly talking?: boolean
  readonly stance: RobotStance
  readonly visorNote: string
}

export interface ScenarioSpec {
  readonly id: ScenarioId
  readonly tabLabel: string
  readonly pipKind: ScenarioPipKind
  readonly title: string
  readonly summary: string
  readonly wireSummary: string
  readonly payloadHeader: string
  readonly payloadJson: string
  readonly noteLabel: string
  readonly noteHref: string
  readonly hasKiolecToggle?: boolean
  readonly fastPulse?: boolean
  readonly beatDurationMs: number
  readonly participatingStages: readonly StageId[]
  readonly loopEdges: readonly EdgeId[]
  readonly beats: readonly TraceBeat[]
}

export interface BoxRect {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  readonly cx: number
  readonly cy: number
  readonly width: number
  readonly height: number
}

export interface EdgePath {
  readonly id: EdgeId
  readonly d: string
  readonly kind: SignalKind
}

export const VISOR_SKIN_BUTTON_LABELS: Record<string, string> = {
  visor: 'Visor',
  cyclops: 'Cyclops',
  retro_oled: 'OLED',
  mecha_slit: 'Mecha',
  aperture: 'Aperture',
}

const GH_OS = 'https://github.com/Greg-Aster/ainekio-os/blob/main/'
const GH_BOT = 'https://github.com/Greg-Aster/Ainekio-bot/blob/main/'

export const KLC2_SAMPLE_WIRE_JSON = `{
  "t": "tts", "op": "kiolec", "seq": 81,
  "klc": "S0xDMiBYQEAqABkz8eBOOD208C5G08AKBgCD408eDW0Ad0XM0aDS0UaAX3A=",
  "_decoded_klc2": {
    "magic": "KLC2", "packet_bytes": 44, "cell_count_6bit": 42,
    "header_hex": "4b4c4332205840402a001933",
    "text": "Hello, I'm Ainekio! How are you doing today?",
    "duration_ms": 2140
  }
}`

export const STAGES: readonly MacroStage[] = [
  {
    id: '01',
    hemisphere: 'mind',
    shortTitle: 'Sensory & Duplex',
    fullTitle: 'Sensory & Duplex Ingest',
    microRole: 'Wake Mic · Vision · Echo Gate',
    protocolTag: '50 Hz PCM · AIKAUD01 WAV · Whisper STT',
    mobileFlowHint: '→ 02',
    where: 'ESP32-P4 Core 0 → Gateway → Linux Host',
    cadence: '50 Hz Mic PCM · 3 FPS Luma-Gated CSI · Event STT',
    role: 'Captures wake-gated 16 kHz voice, chin-camera frames, and room depth while locking out the robot’s own speaker echo across three layers.',
    subsystems: [
      'ES8311 + microWakeWord (800ms lockout)',
      'OV5647 4KiB CSI Slicer',
      'MoGe-2 8×8 Depth & YuNet/RT-DETRv2',
      'external_speech Lease (650ms reverb guard)',
      'Whisper STT + Smart Turn v3',
    ],
    contractIn: '/robot 0x01 PCM (645 B) + 0x03 JPEG → AIKAUD01 WAV',
    contractOut: 'EnvironmentObservation + spatialCuriosity (8 sectors)',
    face: 'listening',
    stance: 'sit',
    connectedEdges: ['e06-01', 'e01-02', 'e01-03'],
    notes: [
      { label: 'Voice & Conversation guide', href: '/posts/voice-loop/' },
    ],
    github: [
      {
        repo: 'Ainekio-bot',
        path: 'Slave/firmware/esp32p4-wifi6/main/media.c',
        href: `${GH_BOT}Slave/firmware/esp32p4-wifi6/main/media.c`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'Master/gateway/perception.py',
        href: `${GH_BOT}Master/gateway/perception.py`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/tts/local-playback-state.ts',
        href: `${GH_OS}packages/core/src/tts/local-playback-state.ts`,
      },
    ],
  },
  {
    id: '02',
    hemisphere: 'mind',
    shortTitle: '5 Hz Subconscious',
    fullTitle: '5 Hz Subconscious Governor',
    microRole: '200 ms CPU Affect · 0% Idle GPU',
    protocolTag: 'Float32Array(44) · 12 Drive Channels',
    mobileFlowHint: '↘ 03',
    where: 'Linux Host · Pure CPU Recurrent Kernel',
    cadence: '5 Hz (200 ms CPU tick, ~5 ms/tick, 0% idle GPU)',
    role: 'Weighs 44 live sensory, affect, and stillness signals five times a second on CPU to fire instant visor reflexes or wake deeper thought at 0% idle GPU load.',
    subsystems: [
      '44-Float SalienceObservationVector',
      '15.05M-Param SubconsciousCore',
      '6 Homeostatic Drives (τ=40s stillness→curiosity)',
      'parallelReflex Visor Greets',
      'SensorWakeBridge (>=2.5° yaw / <0.35m obstacle)',
    ],
    contractIn: 'Float32Array(44) + 5-Group StateTokenSet',
    contractOut:
      'HomeostaticAffectState → parallelReflex | autonomy_dispatch (system_buffer)',
    face: 'curious',
    stance: 'sit',
    connectedEdges: ['e01-02', 'e05-02-ret', 'e02-03'],
    notes: [
      { label: 'Ainekio OS & Persistent Memory', href: '/posts/ainekio-os/' },
    ],
    github: [
      {
        repo: 'ainekio-os',
        path: 'brain/agents/active-operator/core.ts',
        href: `${GH_OS}brain/agents/active-operator/core.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/subconscious-governor/foreground-mind.ts',
        href: `${GH_OS}packages/core/src/subconscious-governor/foreground-mind.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/environment-interface/parallel-reflex.ts',
        href: `${GH_OS}packages/core/src/environment-interface/parallel-reflex.ts`,
      },
    ],
  },
  {
    id: '03',
    hemisphere: 'mind',
    shortTitle: 'Trained Mind & Memory',
    fullTitle: 'Trained Mind, Buffers & Memory',
    microRole: 'Qwen4 VLM · LoRAs · 4 Buffers',
    protocolTag: 'KV Block Stride 8 · 02:00 Sleep QLoRA',
    mobileFlowHint: '↓ 04',
    where: 'Linux GPU Host · llama-server',
    cadence: 'Streaming VLM Turn · KV Block Stride 8 · 02:00 Sleep QLoRA',
    role: 'Combines conversation, live camera sight, and vector-recalled memories into grounded speech and embodied tool calls while stripping <think> reasoning into a private inner buffer.',
    subsystems: [
      'Qwen4-35B-A3B VLM + Orthogonal Persona/Tool LoRAs',
      'ThinkingStripperNode',
      '4 Isolated Buffers (conversation / inner / system / robot)',
      'qwen3-embedding-0.6b Recall',
      '8-Stage Nightly Sleep Pipeline',
    ],
    contractIn: '24-msg KV Context + Fresh JPEG (<=2.5s) + 6 Embodied Tools',
    contractOut: 'RouterResponse { stripped, thinking } + EmbodiedToolCall[]',
    face: 'thinking',
    stance: 'sit',
    connectedEdges: ['e02-03', 'e01-03', 'e06-03-ret', 'e03-04'],
    notes: [
      { label: 'Ainekio OS & Persistent Memory', href: '/posts/ainekio-os/' },
    ],
    github: [
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/environment-interface/tool-loop.ts',
        href: `${GH_OS}packages/core/src/environment-interface/tool-loop.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/nodes/output/thinking-stripper.node.ts',
        href: `${GH_OS}packages/core/src/nodes/output/thinking-stripper.node.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/conversation-buffer.ts',
        href: `${GH_OS}packages/core/src/conversation-buffer.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/queue/sleep-workflow.ts',
        href: `${GH_OS}packages/core/src/queue/sleep-workflow.ts`,
      },
    ],
  },
  {
    id: '04',
    hemisphere: 'body',
    shortTitle: 'Dual Voice & Leases',
    fullTitle: 'Dual Voice, Coarticulation & Leases',
    microRole: 'PCM + KLC2 · SQLite Leases',
    protocolTag: 'AIKSPK01 · speech_onset (900 ms arm)',
    mobileFlowHint: '← 05',
    where: 'Linux Host ↔ Body Control /environment WS',
    cadence: '20 ms PCM / 13–522 B Inline KLC2 · 900 ms Onset Arm',
    role: 'Coordinates 5 parallel SQLite-fenced body leases—pairing spoken English PCM or compact KLC2 robot-language packets with speech-onset gesture barriers.',
    subsystems: [
      'Kokoro / Piper 16 kHz PCM',
      'KLC2 6-Bit Bijective Codec (innerMode murmurs)',
      'speech_onset Coarticulation Barrier',
      '5-Channel BodyLease',
      'Two-Phase SQLite WAL Fencing',
    ],
    contractIn: 'Speech Chunks + HomeostaticAffectState + Embodied Actions',
    contractOut:
      '/environment AIKSPK01 (pcm_s16le | kiolec_v2) + environment.action (bodyLease)',
    face: 'talk_thinking',
    talking: true,
    stance: 'sit',
    hasKiolecToggle: true,
    connectedEdges: ['e03-04', 'e04-05'],
    notes: [
      {
        label: 'Kiolec (KLC2) robot language',
        href: '/posts/2026-12-28-kiolec/',
      },
    ],
    github: [
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/tts/kiolec-codec.ts',
        href: `${GH_OS}packages/core/src/tts/kiolec-codec.ts`,
      },
      {
        repo: 'ainekio-os',
        path: 'packages/core/src/environment-interface/coarticulation.ts',
        href: `${GH_OS}packages/core/src/environment-interface/coarticulation.ts`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'Master/gateway/environment_adapter/coarticulator.py',
        href: `${GH_BOT}Master/gateway/environment_adapter/coarticulator.py`,
      },
    ],
  },
  {
    id: '05',
    hemisphere: 'body',
    shortTitle: 'Motion Compiler',
    fullTitle: 'Motion Compiler & Freestyle',
    microRole: '< 2 ms 4-Bar IK · Freestyle DSL',
    protocolTag: 'C1 Hermite Spline · pose_program',
    mobileFlowHint: '↖ 06',
    where: 'Body Control Gateway · Radxa Q6A / Host',
    cadence: '< 2 ms Local Compile (0 tokens) · 0.8B GBNF On-Demand',
    role: 'Compiles posture presets and freestyle-dsl-v1 choreography in under 2 ms—or synthesizes unscripted gestures via a 0.8B grammar-locked model—into sit-aware 4-bar splines released on speech onset.',
    subsystems: [
      'UtteranceCoarticulator Hold/Release',
      'Sit-Aware 4-Bar PoseManifold',
      'Fritsch-Carlson C1 Hermite Splines',
      '0.8B / 350M GBNF Freestyle Generator',
      'MoGe-2 <0.30m Depth Brake',
    ],
    contractIn: 'requestMotion (intent | dsl | description) + AIKSPK01 onset',
    contractOut:
      '/robot protocol-v1 pose_program (q_cd[12]), intent:walk, tts:kiolec',
    face: 'wave',
    stance: 'sit',
    connectedEdges: ['e04-05', 'e05-06', 'e06-05-ret', 'e05-02-ret'],
    notes: [
      {
        label: 'Controls, Cockpit & 3D Simulator',
        href: '/posts/gateway-and-simulator/',
      },
    ],
    github: [
      {
        repo: 'Ainekio-bot',
        path: 'Master/gateway/environment_adapter/translation.py',
        href: `${GH_BOT}Master/gateway/environment_adapter/translation.py`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'experiments/freestyle/generator.py',
        href: `${GH_BOT}experiments/freestyle/generator.py`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'experiments/freestyle/freestyle-dsl-v1.gbnf',
        href: `${GH_BOT}experiments/freestyle/freestyle-dsl-v1.gbnf`,
      },
    ],
  },
  {
    id: '06',
    hemisphere: 'body',
    shortTitle: '50 Hz Body & Visor',
    fullTitle: '50 Hz Body, Visor & Physical Receipts',
    microRole: 'ESP32-P4 · 50 Hz Servos & I²t',
    protocolTag: '50 Hz PWM + ADC · 15 FPS ST7789',
    mobileFlowHint: '↑ 01',
    where: 'Waveshare ESP32-P4 Dual-Core RISC-V + WASM Sim Parity',
    cadence: '50 Hz Servo/ADC/IMU · 200 Hz Watchdog · 15 FPS ST7789 Visor',
    role: 'Drives 12 closed-loop servos at 50 Hz on Core 1 while rendering 59 procedural visor faces and FPU KLC2 audio on Core 0—returning 4th-wire shaft-arrival and thermal jam receipts to close the loop.',
    subsystems: [
      'Microduck 720→12 RL Gait',
      'NeuralPose 1290→12 PIE SIMD (~1.05ms)',
      'Staggered PCA9685 PWM + 12-Ch 4th-Wire ADC',
      'I²t 9.0s Thermal Jam Cutoff',
      'Core 0 FPU KLC2 Synth + 59-Face Renderer',
    ],
    contractIn: '/robot pose_program, walk, 0x10 PCM / klc',
    contractOut:
      'Physical Motion + 50 Hz event:imu + done(position_verified:true) → embodied_tool_wait release',
    face: 'walk',
    stance: 'stand',
    connectedEdges: ['e05-06', 'e06-01', 'e06-05-ret', 'e06-03-ret'],
    notes: [
      {
        label: 'Walking & Neural Locomotion',
        href: '/posts/three-system-neural-architecture/',
      },
      {
        label: 'Hardware, Power & Jam Safety',
        href: '/posts/body-design-and-hardware/',
      },
    ],
    github: [
      {
        repo: 'Ainekio-bot',
        path: 'Slave/firmware/esp32p4-wifi6/main/body.c',
        href: `${GH_BOT}Slave/firmware/esp32p4-wifi6/main/body.c`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'Slave/firmware/esp32p4-wifi6/main/servo_feedback.c',
        href: `${GH_BOT}Slave/firmware/esp32p4-wifi6/main/servo_feedback.c`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'Slave/software/core/src/kiolec.c',
        href: `${GH_BOT}Slave/software/core/src/kiolec.c`,
      },
      {
        repo: 'Ainekio-bot',
        path: 'Slave/software/faces/faces.def',
        href: `${GH_BOT}Slave/software/faces/faces.def`,
      },
    ],
  },
]

export const SCENARIOS: readonly ScenarioSpec[] = [
  {
    id: 'voice-turn',
    tabLabel: 'Live Voice Turn',
    pipKind: 'primary',
    title: 'Spoken Request → Coarticulated Reply & Gesture',
    summary:
      'Wake-gated speech flows through Whisper STT and Qwen4 VLM, pairing spoken English with a sit-aware head tilt held until audio onset, then confirmed by 4th-wire shaft arrival.',
    wireSummary:
      'WIRE: environment.action · syncOn: "speech_onset" · arm: 900ms',
    payloadHeader: 'WIRE PAYLOAD · /ENVIRONMENT COARTICULATED ACTION (JSON v1)',
    payloadJson: `{
  "type": "environment.action",
  "version": 1,
  "action": {
    "id": "act-emote-1",
    "type": "requestMotion",
    "intent": { "preset": "head_tilt", "roll_deg": 14, "face": "curious" },
    "bodyLease": { "bodyId": "ainekio-p4-e6ebe5", "generation": 4 },
    "coarticulation": {
      "utteranceId": "exec-1:step:1:beat:0",
      "syncOn": "speech_onset",
      "armTimeoutMs": 900,
      "sustainFaceUntilSpeechEnd": true
    }
  }
}`,
    noteLabel: 'Voice & Conversation guide',
    noteHref: '/posts/voice-loop/',
    beatDurationMs: 2800,
    participatingStages: ['01', '03', '04', '05', '06'],
    loopEdges: ['e01-03', 'e03-04', 'e04-05', 'e05-06', 'e06-03-ret', 'e06-01'],
    beats: [
      {
        shortLabel: 'Wake & STT',
        stageFlowLabel: 'STAGE 01 → 03',
        summary:
          'microWakeWord opens the 16 kHz mic gate, perks front shoulders +6.0°, snaps an utterance-correlated CSI frame, and delivers AIKAUD01 WAV to Whisper STT.',
        activeStages: ['01'],
        primaryStage: '01',
        activeEdges: ['e01-03'],
        signal: 'forward',
        face: 'listening',
        stance: 'sit',
        visorNote: '+6.0° wake perk',
      },
      {
        shortLabel: 'VLM + Strip',
        stageFlowLabel: 'STAGE 03 → 04',
        summary:
          'Qwen4 VLM co-loads Persona + Embodied Tool LoRAs, strips <think> reasoning into the private inner buffer, and plans a spoken reply paired with head_tilt.',
        activeStages: ['03'],
        primaryStage: '03',
        activeEdges: ['e03-04'],
        signal: 'forward',
        face: 'thinking',
        stance: 'sit',
        visorNote: 'processing turn',
      },
      {
        shortLabel: 'Onset Barrier',
        stageFlowLabel: 'STAGE 04 + 05 → 06',
        summary:
          'Stage 04 locks parallel speech + move BodyLeases while Stage 05 compiles a sit-aware 4-bar C1 spline in < 2 ms, armed up to 900 ms for AIKSPK01 audio onset.',
        activeStages: ['04', '05'],
        primaryStage: '05',
        activeEdges: ['e04-05', 'e05-06'],
        signal: 'forward',
        face: 'curious',
        stance: 'sit',
        visorNote: 'speech_onset armed',
      },
      {
        shortLabel: 'Speak & Settle',
        stageFlowLabel: 'STAGE 06 ↺ 03',
        summary:
          'ESP32-P4 plays 16 kHz speech with an 800 ms mic echo lockout while tracking the tilt at 50 Hz; position_verified: true releases embodied_tool_wait in Stage 03.',
        activeStages: ['06', '03'],
        primaryStage: '06',
        activeEdges: ['e06-03-ret', 'e06-01'],
        signal: 'return',
        face: 'talk_happy',
        talking: true,
        stance: 'sit',
        visorNote: 'verified receipt',
      },
    ],
  },
  {
    id: 'curiosity',
    tabLabel: 'Idle Curiosity',
    pipKind: 'amber',
    title: '5 Hz Idle Salience → Inner Musing & Seated Orient',
    summary:
      'During quiet stillness, the 5 Hz CPU Subconscious Governor integrates curiosity at 0% GPU load—logging to system_buffer, writing private inner thoughts, and orienting in place.',
    wireSummary:
      'WIRE: autonomy_dispatch · curiosityDrive: 0.74 · orient: +22°',
    payloadHeader: 'WIRE PAYLOAD · SUBCONSCIOUS AUTONOMY DISPATCH + ORIENT',
    payloadJson: `{
  "origin": "autonomy",
  "systemBufferEvent": "autonomy_dispatch",
  "driveChannel": "spatial_exploration",
  "affect": {
    "valence": 0.14, "arousal": 0.42,
    "curiosityDrive": 0.74, "restlessness": 0.68
  },
  "intent": {
    "preset": "orient", "yaw_deg": 22, "pitch_deg": -8, "face": "curious"
  }
}`,
    noteLabel: 'Ainekio OS & Persistent Memory',
    noteHref: '/posts/ainekio-os/',
    beatDurationMs: 2800,
    participatingStages: ['01', '02', '03', '05', '06'],
    loopEdges: ['e01-02', 'e02-03', 'e03-04', 'e04-05', 'e05-06', 'e05-02-ret'],
    beats: [
      {
        shortLabel: '>15s Stillness',
        stageFlowLabel: 'STAGE 01 → 02',
        summary:
          'Room remains quiet for over 15 s while 8-sector spatialCuriosity reports an uninspected floor sector on the right.',
        activeStages: ['01'],
        primaryStage: '01',
        activeEdges: ['e01-02'],
        signal: 'forward',
        face: 'idle_blink',
        stance: 'sit',
        visorNote: 'resting · 0% GPU',
      },
      {
        shortLabel: '5 Hz CPU Ramp',
        stageFlowLabel: 'STAGE 02 → 03',
        summary:
          'SubconsciousCore ticks every 200 ms on CPU (τ = 40 s), ramping curiosityDrive to 0.74 and recording autonomy_dispatch strictly in system_buffer.',
        activeStages: ['02'],
        primaryStage: '02',
        activeEdges: ['e02-03'],
        signal: 'forward',
        face: 'curious',
        stance: 'sit',
        visorNote: 'parallelReflex perk',
      },
      {
        shortLabel: 'Inner Musing',
        stageFlowLabel: 'STAGE 03 → 04',
        summary:
          'Private wondering writes strictly to conversation-buffer-inner.json (muted by default), keeping internal reflection isolated from outward human chat.',
        activeStages: ['03'],
        primaryStage: '03',
        activeEdges: ['e03-04'],
        signal: 'forward',
        face: 'thinking',
        stance: 'sit',
        visorNote: 'inner ≠ chat buffer',
      },
      {
        shortLabel: '<2ms Orient',
        stageFlowLabel: 'STAGE 05 + 06 ↺ 02',
        summary:
          'PoseManifold compiles a sit-aware orient (yaw_deg: 22, pitch_deg: -8) in < 2 ms without standing up, then decays curiosityDrive (-0.18) on arrival.',
        activeStages: ['05', '06'],
        primaryStage: '06',
        activeEdges: ['e04-05', 'e05-06', 'e05-02-ret'],
        signal: 'return',
        face: 'curious',
        stance: 'sit',
        visorNote: 'seated yaw +22°',
      },
    ],
  },
  {
    id: 'kiolec',
    tabLabel: 'Kiolec Language',
    pipKind: 'waveform',
    title: '44-Byte KLC2 Packet → Face-Coupled FPU Murmur',
    summary:
      'UTF-8 text and live affect pack into a lossless 44-byte KLC2 frame. On the ESP32-P4, Core 0 synthesizes 16 kHz pentatonic formants while polling the visor face every 20 ms.',
    wireSummary:
      'WIRE: /robot tts op:"kiolec" · 44 B (42 6-bit cells) · 16 kHz',
    payloadHeader: 'WIRE PAYLOAD · /ROBOT KLC2 PACKET (44 B · 42 6-BIT CELLS)',
    payloadJson: KLC2_SAMPLE_WIRE_JSON,
    noteLabel: 'Kiolec (KLC2) robot language',
    noteHref: '/posts/2026-12-28-kiolec/',
    hasKiolecToggle: true,
    beatDurationMs: 2800,
    participatingStages: ['03', '04', '05', '06', '01'],
    loopEdges: ['e03-04', 'e04-05', 'e05-06', 'e06-01'],
    beats: [
      {
        shortLabel: 'Text + Affect',
        stageFlowLabel: 'STAGE 03 → 04',
        summary:
          'Stage 03 pairs UTF-8 phrase text with HomeostaticAffectState (or innerMode flag 0x02 for -1 semitone, 0.875× tempo private murmurs).',
        activeStages: ['03'],
        primaryStage: '03',
        activeEdges: ['e03-04'],
        signal: 'forward',
        face: 'thinking',
        stance: 'sit',
        visorNote: 'prosody plan',
      },
      {
        shortLabel: '44 B KLC2 Pack',
        stageFlowLabel: 'STAGE 04 → 05',
        summary:
          'Bijective encoder packs a 12 B KLC2 header + 42 MSB-packed 6-bit cells (44 B total) inline inside binary AIKSPK01 with zero disk staging.',
        activeStages: ['04'],
        primaryStage: '04',
        activeEdges: ['e04-05'],
        signal: 'forward',
        face: 'talk_thinking',
        talking: true,
        stance: 'sit',
        visorNote: 'AIKSPK01 kiolec_v2',
      },
      {
        shortLabel: '/robot Relay',
        stageFlowLabel: 'STAGE 05 → 06',
        summary:
          'Body Control fences the speech receipt in SQLite WAL and forwards base64 op:"kiolec" seq:81 over Wi-Fi 6 WebSocket to the ESP32-P4.',
        activeStages: ['05'],
        primaryStage: '05',
        activeEdges: ['e05-06'],
        signal: 'forward',
        face: 'talk_happy',
        talking: true,
        stance: 'sit',
        visorNote: '0 B PCM stream',
      },
      {
        shortLabel: '20ms Face Synth',
        stageFlowLabel: 'STAGE 06 ↺ 01',
        summary:
          'ESP32-P4 Core 0 FPU renders 16 kHz formant blocks, polling display_face() every 20 ms to recolor timbre live and locking out the mic for 800 ms.',
        activeStages: ['06', '01'],
        primaryStage: '06',
        activeEdges: ['e06-01'],
        signal: 'return',
        face: 'talk_happy',
        talking: true,
        stance: 'sit',
        visorNote: '20 ms visor sync',
      },
    ],
  },
  {
    id: 'body-reflex',
    tabLabel: '50 Hz Reflex Loop',
    pipKind: 'live',
    title: '50 Hz Closed-Loop Balance, I²t Fuse & Stance Sync',
    summary:
      'ESP32-P4 Core 1 runs Microduck RL walking and NeuralPose SIMD at 50 Hz offline, scanning 12-ch 4th-wire shaft feedback and 208 Hz IMU attitude to guard against stalls.',
    wireSummary: 'WIRE: /robot event:imu · 50 Hz 4th-wire · usable_mask: 4095',
    payloadHeader:
      'WIRE PAYLOAD · /ROBOT 50 HZ COMBINED IMU + 4TH-WIRE FEEDBACK',
    payloadJson: `{
  "t": "event", "name": "imu",
  "data": {
    "timestamp_us": 18420000,
    "orientation_wxyz": [0.9998, 0.0041, -0.0122, 0.0145],
    "motion": { "command": "walk", "walk_source": "native", "sequence": 50 },
    "joint_feedback": {
      "usable_mask": 4095, "stalled_joints": 0,
      "filtered_model_deg": [0.0, -5.44, -62.01, 0.0, -5.41, -61.98],
      "commanded_model_deg": [0.0, -5.46, -62.08, 0.0, -5.46, -62.08]
    }
  }
}`,
    noteLabel: 'Walking & Neural Locomotion',
    noteHref: '/posts/three-system-neural-architecture/',
    fastPulse: true,
    beatDurationMs: 2600,
    participatingStages: ['02', '03', '05', '06'],
    loopEdges: ['e05-06', 'e06-05-ret', 'e05-02-ret', 'e06-03-ret'],
    beats: [
      {
        shortLabel: '50 Hz Core 1',
        stageFlowLabel: 'STAGE 05 → 06',
        summary:
          'Core 1 evaluates Microduck (720→12 int8 RL) or NeuralPose (1290→12 PIE SIMD in ~1.05 ms) and bursts staggered 12-ch PCA9685 PWM under a 200 Hz watchdog.',
        activeStages: ['06'],
        primaryStage: '06',
        activeEdges: ['e05-06'],
        signal: 'forward',
        face: 'walk',
        stance: 'stand',
        visorNote: 'staggered PWM',
      },
      {
        shortLabel: '4th-Wire & I²t',
        stageFlowLabel: 'STAGE 06 → 05',
        summary:
          'CD74HC4067 scans 12 potentiometer wipers at 50 Hz alongside 208 Hz LSM6DS3 gyro/accel; per-joint I²t thermal integration cuts PWM if pinned ~9.0 s.',
        activeStages: ['06'],
        primaryStage: '06',
        activeEdges: ['e06-05-ret'],
        signal: 'return',
        face: 'walk',
        stance: 'stand',
        visorNote: 'I²t jam fuse',
      },
      {
        shortLabel: 'Stance & Snag',
        stageFlowLabel: 'STAGE 05 ↺ 02',
        summary:
          'Gateway inspects 50 Hz event:imu for tipped (>60°) or rapid_movement (>0.75 g) and derives factual stand/sit/crouch/prone from 4-bar crank angles.',
        activeStages: ['05'],
        primaryStage: '05',
        activeEdges: ['e06-05-ret', 'e05-02-ret'],
        signal: 'return',
        face: 'surprised',
        stance: 'stand',
        visorNote: '4-bar crank check',
      },
      {
        shortLabel: 'Delta Wake',
        stageFlowLabel: 'STAGE 02 + 03',
        summary:
          'SensorWakeBridge wakes active tasks only on >= 2.5° yaw, >= 0.03 m shift, or < 0.35 m obstacle—or safely parks a stalled objective in ForegroundMind.',
        activeStages: ['02', '03'],
        primaryStage: '02',
        activeEdges: ['e05-02-ret', 'e06-03-ret'],
        signal: 'return',
        face: 'idle_blink',
        stance: 'stand',
        visorNote: 'delta wake only',
      },
    ],
  },
]

export function makeRect(
  left: number,
  top: number,
  width: number,
  height: number,
): BoxRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    cx: left + width / 2,
    cy: top + height / 2,
  }
}

export const DEFAULT_SVG_W = 820
export const DEFAULT_SVG_H = 448

export const FALLBACK_RECTS: Record<StageId, BoxRect> = {
  '01': makeRect(12, 20, 246, 74),
  '02': makeRect(287, 20, 246, 74),
  '03': makeRect(562, 20, 246, 74),
  '04': makeRect(562, 354, 246, 74),
  '05': makeRect(287, 354, 246, 74),
  '06': makeRect(12, 354, 246, 74),
}

export const FALLBACK_HUB = makeRect(280, 126, 260, 196)

function roundedPolyline(
  pts: readonly [number, number][],
  radius = 10,
): string {
  if (pts.length < 2) return ''
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1]
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[i + 1]
    const d1 = Math.hypot(x1 - x0, y1 - y0)
    const d2 = Math.hypot(x2 - x1, y2 - y1)
    const r = Math.min(radius, d1 / 2, d2 / 2)
    if (r < 1) {
      d += ` L ${x1.toFixed(1)} ${y1.toFixed(1)}`
      continue
    }
    const sx = x1 - ((x1 - x0) / d1) * r
    const sy = y1 - ((y1 - y0) / d1) * r
    const ex = x1 + ((x2 - x1) / d2) * r
    const ey = y1 + ((y2 - y1) / d2) * r
    d += ` L ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${x1.toFixed(1)} ${y1.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
  }
  const last = pts[pts.length - 1]
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`
  return d
}

export function computeCircuitEdges(
  r: Record<StageId, BoxRect>,
  hub: BoxRect,
  svgW: number,
): readonly EdgePath[] {
  const r01 = r['01']
  const r02 = r['02']
  const r03 = r['03']
  const r04 = r['04']
  const r05 = r['05']
  const r06 = r['06']

  const topRailY = Math.max(5, Math.min(r01.top, r02.top, r03.top) - 11)
  const midTopY = (r02.bottom + hub.top) / 2
  const midBotY = (hub.bottom + r05.top) / 2
  const gutterLeftX = (r01.right + Math.min(r02.left, hub.left)) / 2
  const gutterRightX = (Math.max(r02.right, hub.right) + r03.left) / 2

  const e01_02 = `M ${r01.right} ${r01.cy} L ${r02.left - 3} ${r02.cy}`
  const e02_03 = `M ${r02.right} ${r02.cy} L ${r03.left - 3} ${r03.cy}`
  const e01_03 = roundedPolyline(
    [
      [r01.right - 22, r01.top],
      [r01.right - 22, topRailY],
      [r03.left + 22, topRailY],
      [r03.left + 22, r03.top - 3],
    ],
    8,
  )

  const rightX = Math.min(svgW - 18, Math.max(r03.cx + 26, r03.right - 28))
  const rightCtrlX = Math.min(svgW - 4, rightX + 26)
  const e03_04 = `M ${rightX} ${r03.bottom} C ${rightCtrlX} ${r03.bottom + 44}, ${rightCtrlX} ${r04.top - 44}, ${rightX} ${r04.top - 3}`

  const botFwdY = r05.cy - 6
  const e04_05 = `M ${r04.left} ${botFwdY} L ${r05.right + 3} ${botFwdY}`
  const e05_06 = `M ${r05.left} ${botFwdY} L ${r06.right + 3} ${botFwdY}`

  const leftX = Math.max(18, Math.min(r06.cx - 26, r06.left + 28))
  const leftCtrlX = Math.max(4, leftX - 26)
  const e06_01 = `M ${leftX} ${r06.top} C ${leftCtrlX} ${r06.top - 44}, ${leftCtrlX} ${r01.bottom + 44}, ${leftX} ${r01.bottom + 3}`

  const botRetY = r05.cy + 8
  const e06_05_ret = `M ${r06.right} ${botRetY} L ${r05.left - 3} ${botRetY}`

  const e05_02_ret = roundedPolyline(
    [
      [r05.left + 22, r05.top],
      [r05.left + 22, midBotY],
      [gutterLeftX, midBotY],
      [gutterLeftX, midTopY],
      [r02.left + 22, midTopY],
      [r02.left + 22, r02.bottom + 3],
    ],
    10,
  )

  const e06_03_ret = roundedPolyline(
    [
      [r06.right - 18, r06.top],
      [r06.right - 18, midBotY + 4],
      [gutterRightX, midBotY + 4],
      [gutterRightX, midTopY],
      [r03.left + 20, midTopY],
      [r03.left + 20, r03.bottom + 3],
    ],
    10,
  )

  return [
    { id: 'e01-02', d: e01_02, kind: 'forward' },
    { id: 'e02-03', d: e02_03, kind: 'forward' },
    { id: 'e01-03', d: e01_03, kind: 'forward' },
    { id: 'e03-04', d: e03_04, kind: 'forward' },
    { id: 'e04-05', d: e04_05, kind: 'forward' },
    { id: 'e05-06', d: e05_06, kind: 'forward' },
    { id: 'e06-01', d: e06_01, kind: 'return' },
    { id: 'e06-05-ret', d: e06_05_ret, kind: 'return' },
    { id: 'e05-02-ret', d: e05_02_ret, kind: 'return' },
    { id: 'e06-03-ret', d: e06_03_ret, kind: 'return' },
  ]
}
