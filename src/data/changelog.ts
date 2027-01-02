export type ChangelogTrackId =
  | 'v1'
  | 'v2'
  | 'v3'
  | 'body-control'
  | 'ainekio-os'

export type ChangelogCategory =
  | 'Hardware'
  | 'Firmware'
  | 'Locomotion'
  | 'Sensors & Face'
  | 'Diagnostics'
  | 'Simulator'
  | 'Cognition & Autonomy'
  | 'Voice & Expression'
  | 'Vision & Embodiment'
  | 'Training & LoRAs'
  | 'Architecture & Tooling'
  | 'Docs'

export interface ChangelogEntry {
  date: string
  tag: string
  category: ChangelogCategory
  title: string
  summary: string
  postHref?: string
  postLabel?: string
}

export interface ChangelogTrack {
  id: ChangelogTrackId
  shortLabel: string
  code: string
  title: string
  lineage?: 'v1' | 'v2' | 'v3'
  statusStamp: string
  guideHref: string
  guideLabel: string
  repoUrl: string
  repoLabel: string
  description: string
  entries: ChangelogEntry[]
}

export const changelogTracks: ChangelogTrack[] = [
  {
    id: 'v1',
    shortLabel: 'Ainekio V1',
    code: '01 // V1 · 8-SERVO POCKET QUADRUPED',
    title: 'Ainekio V1 (8-Servo)',
    lineage: 'v1',
    statusStamp: 'ESP32-P4 + S3 PROTOTYPE · ~376 G',
    guideHref: '/posts/ainekio-v1/',
    guideLabel: 'V1 Systems Guide',
    repoUrl: 'https://github.com/Greg-Aster/Ainekio-bot',
    repoLabel: 'Greg-Aster/Ainekio-bot',
    description:
      'Dated hardware, clock-spring leg, OLED face, ESP32-S3 to ESP32-P4 firmware, and 1.8 Hz neural gait updates for the compact 8-servo quadruped.',
    entries: [
      {
        date: '2026-12-31',
        tag: 'f026dbc · v1-motion-guard',
        category: 'Firmware',
        title: 'Map-1 protocol guard and modular S3 runtime split',
        summary:
          'Hardened protocol decoding to reject 12-servo target-control motion plans on 8-servo V1 bodies, and split the legacy ESP32-S3 runtime service into focused modules.',
      },
      {
        date: '2026-12-31',
        tag: '7905979 · v1-p4-assembly-docs',
        category: 'Docs',
        title: 'V1-on-ESP32-P4 assembly guide and visual pinout sheets',
        summary:
          'Published board-by-board visual wiring diagrams, chassis placement maps, and the consolidated V1-on-P4 assembly guide while preserving the original ESP32-S3 pinout sheet.',
        postHref: '/posts/ainekio-v1/',
        postLabel: 'V1 guide',
      },
      {
        date: '2026-12-20',
        tag: '93bde88 · face_style_v1',
        category: 'Sensors & Face',
        title: 'Shared 5-skin procedural face engine on 128×64 OLED',
        summary:
          'Connected V1’s 0.96-inch SSD1306 OLED to the zero-heap 5-skin C face renderer with Retro OLED defaults, live downsampling, and NVS-saved theme state.',
        postHref:
          '/posts/2026-12-20-five-skin-procedural-face-engine-and-smallest-fit-vision-compute/',
        postLabel: '5-skin face log',
      },
      {
        date: '2026-12-15',
        tag: '14d1fd1 · v1-stl-cockpit-sync',
        category: 'Hardware',
        title: 'Printable V1 STL sync and 24/7 simulator room parity',
        summary:
          'Updated printable V1 chassis and leg STL exports alongside unified Body Control Cockpit and multiplayer simulator support.',
      },
      {
        date: '2026-12-10',
        tag: '38b3eca · v1-3wire-dropout-p4',
        category: 'Locomotion',
        title:
          '3-wire and 4-wire fault-tolerant neural gait and posture policies',
        summary:
          'Trained V1’s 1.8 Hz walking and posture policies with 50% joint-feedback dropout so unmodified 3-wire servos walk from the IMU and gait clock alone, while 4-wire builds gain direct-ADC shaft telemetry on the same firmware.',
        postHref: '/posts/ainekio-v1/',
        postLabel: '3-wire vs 4-wire benchmarks',
      },
      {
        date: '2026-12-08',
        tag: '042910e · v1-2-stl-jam-guard',
        category: 'Hardware',
        title:
          'Refined clock-spring stator/rotor STLs and jam calibration guard',
        summary:
          'Exported updated STLs for the rear-left hip bearing mount, clock-spring rotor cup, and two-piece R2V10 upper arm, paired with the ESP32-P4 calibration range guard.',
        postHref:
          '/posts/2026-12-08-mars-jezero-crater-open-robots-and-hardware-fixes/',
        postLabel: 'Dec 8 hardware log',
      },
      {
        date: '2026-12-03',
        tag: 'f6ec028 · frame7-new-frame',
        category: 'Hardware',
        title: 'Frame7 lower tub with corner hip bays and dual 14500 cradles',
        summary:
          'Finalized the 122×92 mm lower chassis STL integrating ESP32-P4 and PCA9685 standoffs with flank cradles for dual 2S 14500 battery packs.',
      },
      {
        date: '2026-12-02',
        tag: 'f595dfe · v1-neural-gait-1.8hz',
        category: 'Locomotion',
        title: 'Retrained 1.8 Hz CPG neural gait and browser simulator twin',
        summary:
          'Trained the 53.7 KB int8 1.8 Hz CPG walking policy against V1’s ~376 g CAD assembly and added hot-switchable V1 driving to simulator.ainek.io.',
      },
      {
        date: '2026-11-26',
        tag: 'c2e08a0 · sdkconfig.v1-8servo',
        category: 'Firmware',
        title: 'Unified ESP32-P4 V1 firmware with direct 8-pin ADC sensing',
        summary:
          'Ported V1 onto the shared ESP32-P4 firmware tree using PCA9685 channels 0–7, eight native P4 ADC pins without an external mux, GY-LSM6DS3 IMU, and OV5647 CSI camera.',
        postHref:
          '/posts/2026-11-23-unified-p4-firmware-v1-v3-simulator-multiplayer-and-auto-calibration/',
        postLabel: 'Unified P4 firmware log',
      },
      {
        date: '2026-11-21',
        tag: 'v1-p4-clockspring-20261121',
        category: 'Hardware',
        title:
          'Enclosed under-arm rotary clock-springs and vertical knee blades',
        summary:
          'Replaced exposed top-routed servo cables with three-part concentric clock-springs beneath each hip, fixed vertical knee servos, 683ZZ counter-bearings, and 4.5 g lower blades.',
        postHref:
          '/posts/2026-11-20-clockspring-arms-phantom-jams-opt-a1-and-megameal-sim/',
        postLabel: 'Clock-spring CAD log',
      },
      {
        date: '2026-11-18',
        tag: '68a325b · v1-p4-revisit',
        category: 'Hardware',
        title:
          'ESP32-P4 deck repackaging and 59-expression monochrome OLED faces',
        summary:
          'Reworked V1’s internal bay for the ESP32-P4 and Frame8 top cap, and converted all 59 V2 facial expressions into 1-bit 128×64 SSD1306 OLED animations.',
        postHref: '/posts/2026-11-18-v1-p4-revisit-neuralpose-v5-and-3d-cad/',
        postLabel: 'V1 P4 revisit log',
      },
      {
        date: '2026-09-20',
        tag: 'c89b132 · v1-v2-model-split',
        category: 'Firmware',
        title: 'Frozen Map-1 8-joint contract and V1/V2 repository split',
        summary:
          'Separated v1-8servo and v2-12servo hardware and model definitions while maintaining shared protocol-v1 WebSocket compatibility.',
      },
      {
        date: '2026-09-05',
        tag: '2763280 · v1-38-amot-library',
        category: 'Locomotion',
        title: '38-clip LittleFS motion library and dynamic keyframe plans',
        summary:
          'Expanded V1’s onboard LittleFS library to 38 keyframe stances, diagonal-trot gaits, turns, and gestures alongside streamed multi-keyframe plans.',
      },
      {
        date: '2026-08-31',
        tag: 'v1-s3-carpet-floor-test',
        category: 'Locomotion',
        title:
          'Untethered ESP32-S3 carpet walking, waves, and voice-vision loop',
        summary:
          'Completed physical floor walking, front-leg waves, spider-stance dances, and spoken room commands on the 8-servo Freenove ESP32-S3 prototype.',
        postHref: '/posts/ainekio-v1/',
        postLabel: 'Floor test video',
      },
      {
        date: '2026-08-27',
        tag: 'v1-s3-chassis-assembly',
        category: 'Hardware',
        title: 'First printed Frame6/Frame7 assembly and octal-PSRAM pin remap',
        summary:
          'Assembled the first custom-printed V1 chassis with front OLED and OV3660 nose pod after moving knee PWM off GPIO33/34 onto GPIO47/48 to clear octal PSRAM.',
      },
      {
        date: '2026-08-04',
        tag: '5e7d3fb · v1-ov3660-16khz',
        category: 'Sensors & Face',
        title: 'Low-blur post-action OV3660 snapshots and 16 kHz I2S audio',
        summary:
          'Tuned 1/60 s post-action camera verification captures alongside full-duplex 16 kHz INMP441 microphone and MAX98357A speaker streaming.',
      },
      {
        date: '2026-07-29',
        tag: '9643755 · v1-s3-bench-bringup',
        category: 'Firmware',
        title: 'ESP32-S3 MCPWM bench bring-up, SoftAP setup, and dual-slot OTA',
        summary:
          'Brought up staggered 8-channel 50 Hz hardware MCPWM timers, animated OLED eyes, SoftAP Wi-Fi provisioning, and rollback-safe OTA partitions.',
      },
      {
        date: '2026-07-13',
        tag: 'bb39ffa · 0.1.0-foundation',
        category: 'Firmware',
        title:
          'Portable C11 core, protocol-v1 WebSocket link, and wake-word audio',
        summary:
          'Established the portable C11 Slave core, Master Python gateway, Ainekio OS environment bridge, and on-device microWakeWord detection following July 4 project genesis.',
      },
    ],
  },
  {
    id: 'v2',
    shortLabel: 'V2 "Kanzagroth"',
    code: '02 // V2 "KANZAGROTH" · 12-SERVO QUADRUPED',
    title: 'Ainekio V2 "Kanzagroth" (12-Servo)',
    lineage: 'v2',
    statusStamp: 'ACTIVE FLOOR ROBOT · 650 G · REV-D STUDY',
    guideHref: '/posts/ainekio-v2/',
    guideLabel: 'V2 Hardware Guide',
    repoUrl: 'https://github.com/Greg-Aster/Ainekio-bot',
    repoLabel: 'Greg-Aster/Ainekio-bot',
    description:
      'Complete evolution of the 650 g 12-servo floor walker: Berkowitz to Study-A four-bar legs, 4th-wire jam and thermal safety, MicroDuck and NeuralPose v11, KLC2 voice, and the Orange Pi Zero 3W Rev-D carrier.',
    entries: [
      {
        date: '2027-01-01',
        tag: 'd493398 · v2-obd2-workbench',
        category: 'Diagnostics',
        title:
          'OBD-II 12-joint live PIDs, Study-A NVS checks, and Calibration Workbench',
        summary:
          'Added per-joint Study-A calibration bounds and mux cross-talk wiggle tests in OBD-II diagnostics, paired with a guided 3-step Calibration Workbench and Rev-D copper tap drop extraction.',
        postHref: '/posts/2027-01-01-obd2-robot-diagnostics/',
        postLabel: 'OBD-II diagnostics post',
      },
      {
        date: '2026-12-31',
        tag: '6584df5 · studya-locomotion-tune',
        category: 'Locomotion',
        title: 'Study-A crawl, walk, and crab trajectory refinements',
        summary:
          'Tuned analytic Study-A crawl crouch depth, full-stride walk height, and crab lateral sweep parameters while aligning host and firmware calibration fixtures.',
      },
      {
        date: '2026-12-31',
        tag: '8d898f0 · vl53l8cx-tof-28b',
        category: 'Sensors & Face',
        title:
          'VL53L8CX 8×8 nose ToF study, 28-byte I2C burst driver, and WASM sim parity',
        summary:
          'Added the V2 nose 8×8 dToF level-translation study, ESP32-P4 ULD driver sized to 28-byte bursts so shared 400 kHz I2C0 stays under the 2 ms IMU window, 152-byte 0x04 wire frames, and simulator support.',
      },
      {
        date: '2026-12-31',
        tag: '3e0e367 · rev-d-audit-and-linux',
        category: 'Hardware',
        title:
          'Rev-D 1,515-run SPICE/copper audit and native C11 revd Linux runtime',
        summary:
          'Ran finite-element copper-mesh and 1,515 ngspice transient audits on the 94×49 mm Orange Pi Zero 3W carrier (holding fab on HOST5 droop and warm-reset gates) while shipping the in-process C11 libainekio_revd.so Linux body driver.',
        postHref: '/posts/2026-12-28-moving-forward/',
        postLabel: 'Custom PCBs & SPICE update',
      },
      {
        date: '2026-12-31',
        tag: 'af022c3 · v2-structural-stls',
        category: 'Hardware',
        title:
          'Front crossbar, camera retainer, rear tray STLs, and component pinouts',
        summary:
          'Added three updated structural STLs and reorganized the V2 assembly guide around component-level PCB pinout sheets and chassis placement diagrams.',
      },
      {
        date: '2026-12-28',
        tag: '9e5e33a · 0.8.168-p4-klc2',
        category: 'Sensors & Face',
        title: 'Face-coupled KLC2 on-chip inner voice and physical floor trial',
        summary:
          'Upgraded ESP32-P4 audio from KLC1 to KLC2 (6,096 B static RAM, 0 B heap) with 24 consonant loci, vocal-tract personality scaling, and live 20 ms visor-linked emotional cadence.',
        postHref: '/posts/2026-12-28-kiolec/',
        postLabel: 'Kiolec KLC2 post',
      },
      {
        date: '2026-12-28',
        tag: 'a7e68ae · carrier-rev-d-opi3w',
        category: 'Hardware',
        title:
          'Rev-D custom carrier design for inverted 4 GB Orange Pi Zero 3W',
        summary:
          'Designed the 4-layer 94×49 mm Rev-D carrier consolidating PCA9685, STM32G030 4th-wire ADC scanner, LSM6DSVETR IMU, ES8311 + LPA2010MSF audio, INA219 monitor, and dual 5 A bucks beneath an Orange Pi Zero 3W.',
        postHref: '/posts/2026-12-28-moving-forward/',
        postLabel: 'Custom PCB roadmap',
      },
      {
        date: '2026-12-26',
        tag: '94d779d · neural-pose-v11-15k',
        category: 'Locomotion',
        title:
          'NeuralPose v11 dual-sheet kinematics and 15,000-example Freestyle DSL',
        summary:
          'Added dual-sheet four-bar inverse kinematics for 0–90 mm overhead paw reach and distilled a 15,000-example MuJoCo-filtered Freestyle DSL curriculum running in ~190 ms.',
        postHref: '/posts/2026-12-27-neuralpose-v11/',
        postLabel: 'NeuralPose v11 post',
      },
      {
        date: '2026-12-26',
        tag: 'af004c1..181aa9f · carrier-rev-a1-c',
        category: 'Hardware',
        title:
          'Zero 2 W carrier PCB progression (Rev A.1 → Rev B → Rev C) and KLC1',
        summary:
          'Iterated three Raspberry Pi Zero 2 W carrier layouts to fit stock V2 shoulder sweeps without servo collision, and shipped the initial KLC1 6-bit on-chip formant synthesizer.',
      },
      {
        date: '2026-12-22',
        tag: 'edb42bb · 0.8.161-165-p4-simd',
        category: 'Locomotion',
        title:
          '50 Hz on-chip NeuralPose v10 via RISC-V PIE SIMD and walk-feedback gating',
        summary:
          'Ported NeuralPose v10 (838.5 KiB int8) onto ESP32-P4 Core 1 PIE SIMD (~1.05 ms/tick) to run C1 Hermite pose splines without Wi-Fi streaming, plus calibrated-range walk gating and pickup wrench detection.',
        postHref: '/posts/three-system-neural-architecture/',
        postLabel: 'Three-system motion guide',
      },
      {
        date: '2026-12-20',
        tag: '7c5e8a0 · 5-skin-face-duplex',
        category: 'Sensors & Face',
        title:
          '5-skin procedural ST7789 face engine, phosphor themes, and sub-2 ms posture',
        summary:
          'Expanded the C/WASM visor renderer to five skins with flash-saved HSV and monochrome phosphor themes, added ESP32-C5 DB board support, and replaced speech-shiver bobbing with sub-2 ms sit-aware posture intents.',
        postHref:
          '/posts/2026-12-20-five-skin-procedural-face-engine-and-smallest-fit-vision-compute/',
        postLabel: '5-skin face log',
      },
      {
        date: '2026-12-16',
        tag: '07d4b34 · microduck-v22-pure-turn',
        category: 'Locomotion',
        title:
          'MicroDuck v21/v22 pure-turn neural gait and Keeper Bridge spacers',
        summary:
          'Trained pure in-place yaw turning without forward drift on carpet and added 1.5 mm Wireless Keeper Bridge spacer STLs.',
        postHref:
          '/posts/2026-12-14-stage-3-persona-lora-floor-qualification-and-unified-mind/',
        postLabel: 'Floor qualification log',
      },
      {
        date: '2026-11-25',
        tag: 'c2e08a0 · 0.8.159-p4-kanzagroth',
        category: 'Hardware',
        title:
          'Berkowitz → Kanzagroth redesign: Study-A 2.31:1 legs, CS5 shell, and MicroDuck v20',
        summary:
          'Rebuilt V2 around Study-A four-bar legs (28/16/37/31/55 mm, +65% knee leverage), the Crimson Scout faceted carapace with raised visor, automated servo calibration, and 2.6× faster MicroDuck v20 walking.',
        postHref:
          '/posts/2026-11-25-berkowitz-to-kanzagroth-v2-redesign-study-a-legs-and-full-autonomy/',
        postLabel: 'Berkowitz → Kanzagroth log',
      },
      {
        date: '2026-11-20',
        tag: 'a0bc818 · neural-pose-v8',
        category: 'Locomotion',
        title:
          'Phantom carpet-jam root-cause fixes and 500 Hz WASM digital twin',
        summary:
          'Fixed seven interacting causes of false carpet jams across NeuralPose v5–v8 and launched V2’s compiled-firmware browser twin at simulator.ainek.io.',
        postHref:
          '/posts/2026-11-20-clockspring-arms-phantom-jams-opt-a1-and-megameal-sim/',
        postLabel: 'Phantom jams & sim log',
      },
      {
        date: '2026-11-16',
        tag: 'f85c5ff · jam-i2t-fuse-v18',
        category: 'Firmware',
        title:
          'Per-joint I²t winding thermal fuse and 1.8 s reverse carpet-unsnag',
        summary:
          'Added two-stage 4th-wire stall protection—1,000 ms no-progress jam reporting plus an 8–10 s per-channel I²t thermal cutoff that relaxes only the locked servo while healthy legs keep standing.',
        postHref: '/posts/2026-11-16-cockpit-stream-jam-fuse-and-v3-armor/',
        postLabel: 'Jam fuse & Cockpit log',
      },
      {
        date: '2026-11-09',
        tag: '90b6577 · 0.8.155-p4-microduck-v12',
        category: 'Locomotion',
        title: 'First on-chip 50 Hz MicroDuck int8 neural gait on ESP32-P4',
        summary:
          'Compiled MicroDuck v12 (107.8 KB int8) straight into ESP32-P4 L2 cache, eliminating Wi-Fi control-loop jitter during untethered carpet walks and introducing NeuralPose v1 on Nov 12.',
        postHref: '/posts/2026-11-11-on-chip-neural-gait-and-ainekio-os/',
        postLabel: 'On-chip neural gait log',
      },
      {
        date: '2026-10-21',
        tag: '8e1ec00 · 0.8.116-p4-21700-spine',
        category: 'Hardware',
        title:
          'Integrated 2S 21700 5000 mAh power spine, Keeper Bridge, and 4th-wire arrival',
        summary:
          'Dropped external USB-PD power banks for an internal 2S 21700 rear spine with Mini560 5 V buck and USB-C boost charger (650 g total), followed by measured 4th-wire Stand arrival on Oct 25.',
        postHref: '/posts/2026-10-21-body-face-and-standing/',
        postLabel: 'Oct 21 body & power log',
      },
      {
        date: '2026-10-18',
        tag: 'a6f84e2 · 0.8.71-p4-feedback',
        category: 'Firmware',
        title:
          '12-channel CD74HC4067 4th-wire potentiometer feedback and 208 Hz IMU leveling',
        summary:
          'Commissioned 50 Hz 4th-wire analog wiper sensing across all 12 MG90S servos (C4–C15 → GPIO49) with One-Euro filtering, 3-point NVS curves, and LSM6DS3 roll/pitch leveling.',
        postHref: '/posts/2026-10-18-servo-feedback-and-chassis/',
        postLabel: '4th-wire feedback log',
      },
      {
        date: '2026-10-07',
        tag: '28abaa3 · 0.8.12-16-p4-berkowitz',
        category: 'Sensors & Face',
        title:
          'Berkowitz floor assembly, ST7789 visor, ES8311 voice, and ISO 3200 OV5647 ISP',
        summary:
          'Assembled the original 55 mm Berkowitz four-bar chassis with 1.9-inch ST7789 visor faces, onboard ES8311 + NS4150B wake-word audio, anti-blur OV5647 chin camera tuning, and dual-slot Wi-Fi OTA.',
        postHref: '/posts/2026-10-08-standing-walking/',
        postLabel: 'Standing & walking log',
      },
      {
        date: '2026-09-20',
        tag: 'c89b132 · 0.4.0-p4-v2-genesis',
        category: 'Hardware',
        title:
          'ESP32-P4 + PCA9685 12-servo bring-up and September four-bar leg studies',
        summary:
          'Launched the Waveshare ESP32-P4-WIFI6 + ESP32-C6 firmware and Map-2 12-joint contract alongside September’s planar four-bar leg and compact body prototypes.',
        postHref: '/posts/2026-09-09-leg-mechanism-study/',
        postLabel: 'Sept 9 leg study',
      },
    ],
  },
  {
    id: 'v3',
    shortLabel: 'V3 "Killdozer"',
    code: '03 // V3 "KILLDOZER" · DS3225 PRO & RADXA Q6A',
    title: 'Ainekio V3 "Killdozer" (HV 12-Servo + Q6A)',
    lineage: 'v3',
    statusStamp: 'SIMULATED & CAD · REV-A4 PCB · ~2.97 KG EST',
    guideHref: '/posts/ainekio-v3-preview/',
    guideLabel: 'V3 Killdozer Guide',
    repoUrl: 'https://github.com/Greg-Aster/Ainekio-bot',
    repoLabel: 'Greg-Aster/Ainekio-bot',
    description:
      'Heavy-duty ~2.97 kg quadruped combining 12× DS3225 PRO 2S HV servos, Option A-1 self-leveling crawler legs, onboard Radxa Dragon Q6A Linux compute, and the 6-layer Rev-A4 custom motherboard.',
    entries: [
      {
        date: '2027-01-01',
        tag: 'b6e40c3 · rev-a4-6layer-pcb',
        category: 'Hardware',
        title:
          'Rev-A4 6-layer 162×64 mm KiCad placement PCB, 49 footprints, and full ngspice pass',
        summary:
          'Resolved all five Rev-A1 hold gates with a TPS48110-Q1 -8.40 V reverse-hot-plug front-end, 3× D2TO35 regen OVP dump bank, unified 170 MHz STM32G474RET6 MCU, STWD100 latched watchdog (TP10 SWD override), autonomous BQ25792 USB-C PD charging, and 0-error KiCad ERC/DRC.',
        postHref: '/posts/2026-12-28-moving-forward/',
        postLabel: 'Custom PCBs & SPICE update',
      },
      {
        date: '2026-12-31',
        tag: '7905979 · v3-dual-track-docs',
        category: 'Docs',
        title:
          'Dual-track V3 assembly guide, visual Q6A pinouts, and Rev-A1 SPICE study',
        summary:
          'Published V3’s Track A (buildable ESP32-P4 + 14 AWG busbar PCA9685 + Radxa Q6A) vs. Track B (single motherboard) specifications, printable BOM, and 13 visual wiring/pinout sheets alongside the initial Rev-A1 electrical audit.',
        postHref: '/posts/ainekio-v3-preview/',
        postLabel: 'V3 Killdozer guide',
      },
      {
        date: '2026-12-28',
        tag: 'a7e68ae · q6a-compute-class',
        category: 'Hardware',
        title:
          'Standalone Radxa Dragon Q6A compute tier in three-class roadmap',
        summary:
          'Formalized V3 Killdozer as the standalone full-Linux quadruped class pairing an onboard Qualcomm QCS6490 SBC with local LLM/voice capability and optional remote Ainekio OS offload.',
        postHref: '/posts/2026-12-28-moving-forward/',
        postLabel: 'Three-class roadmap',
      },
      {
        date: '2026-12-20',
        tag: '7c5e8a0 · v3-5skin-ili9341',
        category: 'Sensors & Face',
        title:
          'Shared 5-skin procedural face engine and phosphor themes on 2.8" ILI9341',
        summary:
          'Upgraded V3’s recessed 320×240 MSP2807 vault display to run all five zero-heap procedural skins (Cyclops default) with NVS-persisted HSV and monochrome CRT phosphor themes.',
        postHref:
          '/posts/2026-12-20-five-skin-procedural-face-engine-and-smallest-fit-vision-compute/',
        postLabel: '5-skin face log',
      },
      {
        date: '2026-12-01',
        tag: '85b5968 · v3-sim-heavyweight',
        category: 'Simulator',
        title:
          'Articulated CAD mesh sync and heavyweight 1.65 kg simulator trials',
        summary:
          'Fixed mirrored V3 part exports, wired live procedural Cyclops eyes into the 3D studio, and added size-specific physics challenges in simulator.ainek.io.',
        postHref:
          '/posts/2026-12-01-simulator-proving-grounds-gamepad-and-usability-push/',
        postLabel: 'Simulator proving grounds',
      },
      {
        date: '2026-11-23',
        tag: 'c2e08a0 · optA1-ankle-p4-rl',
        category: 'Locomotion',
        title:
          'Self-leveling crawler ankles, sdkconfig.v3-12servo firmware, and native V3 RL',
        summary:
          'Added 1:1 double-parallelogram self-leveling crawler feet, PETG spiral knee springs, 22 N servo-saver rods, unified ESP32-P4 V3 firmware, and trained v3-microduck-p4 (0.31 m/s) + reflection-equivariant neural_pose_v3 live in simulator.ainek.io.',
        postHref:
          '/posts/2026-11-23-unified-p4-firmware-v1-v3-simulator-multiplayer-and-auto-calibration/',
        postLabel: 'V3 crawler & RL log',
      },
      {
        date: '2026-11-20',
        tag: 'v3-option-a1-monocoque',
        category: 'Hardware',
        title:
          '5,000-linkage sweep → Option A-1 legs, sealed belly tub, and Clip 26 clamshell',
        summary:
          'Selected Option A-1 (54/22/46/56/135 mm) for +120% vertical lift and -48.6 mm shorter rear overhang, and merged 21 underside parts into a sealed belly tub with dorsal isogrid and 72 mm rear piano hinge.',
        postHref:
          '/posts/2026-11-20-clockspring-arms-phantom-jams-opt-a1-and-megameal-sim/',
        postLabel: 'Option A-1 optimization',
      },
      {
        date: '2026-11-16',
        tag: 'v3-komatsu-armor-vault',
        category: 'Hardware',
        title:
          'Komatsu industrial armor, ROPS bull-bar, recessed 2.8" vault, and 4× 21700 bay',
        summary:
          'Replaced the exposed 5-inch nose tablet with a recessed 2.8-inch TFT vault behind a swept ROPS bull-bar, pairing a dorsal Radxa Dragon Q6A + Armor 7056A heatsink above four transverse 21700 belly cells.',
        postHref: '/posts/2026-11-16-cockpit-stream-jam-fuse-and-v3-armor/',
        postLabel: 'V3 armor redesign log',
      },
      {
        date: '2026-11-13',
        tag: 'v3-initial-concept',
        category: 'Hardware',
        title:
          'Initial 12-servo HV DS3225/DS3235 and onboard Linux SBC packaging study',
        summary:
          'Drafted the first heavy-duty quadruped assembly around twelve 25–35 kg HV servos and an onboard Radxa Q6A SBC to move beyond micro-servo payload limits.',
        postHref: '/posts/ainekio-v3-preview/',
        postLabel: 'V3 concept history',
      },
      {
        date: '2026-09-30',
        tag: 'a4da0a8 · q6a-hotspot-precursor',
        category: 'Firmware',
        title:
          'Radxa Dragon Q6A onboard hotspot trial (Ainekio-Robot 10.42.77.1)',
        summary:
          'Built the private Q6A WPA2 robot hotspot and onboard Body Control stack originally tested on V2, establishing the compute architecture later adopted by V3.',
        postHref: '/posts/q6a-chassis-and-active-loop/',
        postLabel: 'Q6A chassis study',
      },
    ],
  },
  {
    id: 'body-control',
    shortLabel: 'Body Control & Sim',
    code: '04 // BODY CONTROL, FIRMWARE CORE & SIMULATOR',
    title: 'Body Control, Protocol & Web Simulator',
    statusStamp: 'GATEWAY · COCKPIT HUD · SIMULATOR.AINEK.IO',
    guideHref: '/posts/gateway-and-simulator/',
    guideLabel: 'Gateway & Simulator Guide',
    repoUrl: 'https://github.com/Greg-Aster/Ainekio-bot',
    repoLabel: 'Greg-Aster/Ainekio-bot',
    description:
      'Host gateway, Cockpit operator HUD, OBD-II diagnostics, Calibration Workbench, protocol-v1 C11 firmware core, and the 500 Hz MuJoCo + WebAssembly simulator.',
    entries: [
      {
        date: '2027-01-01',
        tag: 'd493398 · obd2-and-calibration-ui',
        category: 'Diagnostics',
        title:
          'OBD-II diagnostics cluster, freeze-frames, self-tests, and Calibration Workbench',
        summary:
          'Shipped single-owner OBD-II fault tracking (64 stored A/S/M/C trouble codes, Mode $01 live PIDs, Mode $02 fault-onset freeze-frames, Mode $06/$08 readiness/wiggle/stand self-tests, and 5 cluster warning icons) plus the 2-column 12-joint Calibration Workbench.',
        postHref: '/posts/2027-01-01-obd2-robot-diagnostics/',
        postLabel: 'OBD-II diagnostics post',
      },
      {
        date: '2026-12-31',
        tag: 'b20e833..73366d0 · stack-decomposition',
        category: 'Architecture & Tooling',
        title:
          'Full-stack decomposition, revd Linux peer, 0x04 ToF frames, and NavBench CI',
        summary:
          'Split the 5,275-line dashboard JS into 12 modules, decomposed gateway/adapter/firmware monoliths, wired the in-process revd Linux peer and 152-byte 0x04 ToF frames, and added headless WASM NavBench CI workflows.',
      },
      {
        date: '2026-12-28',
        tag: 'df9ab19..d28259a · bearer-klc2-coartic',
        category: 'Firmware',
        title:
          'Bearer HMAC /environment auth, KLC2 streaming, and coarticulated locomotion',
        summary:
          'Added constant-time Bearer HMAC authentication on /environment (retiring the legacy Cloudflare TCP relay), streamed face-coupled KLC2 packets across P4/host/WASM, and staged coarticulated walk updates concurrently with speech.',
      },
      {
        date: '2026-12-24',
        tag: 'c351557..7549cf5 · sim-router-wifi',
        category: 'Simulator',
        title:
          'Standalone simulator @freestyle router, AI fencing, and discovery-first Wi-Fi',
        summary:
          'Added virtual-only sim_router_v1 so simulator chat runs @freestyle choreography without dashboard cookies, per-robot AI fencing, clean exit hotspot teardown, and DNS-SD discovery-first Wi-Fi rotation.',
      },
      {
        date: '2026-12-20',
        tag: '94cfdc4..2ad5110 · pie-simd-wasm-face',
        category: 'Firmware',
        title:
          'On-chip C1 pose_program compiler, UtteranceCoarticulator, and 83 KB WASM faces',
        summary:
          'Built the <2 ms Fritsch-Carlson C1 Hermite spline compiler for on-chip NeuralPose, speech-onset gesture barriers, socket-scoped external-speech mic leases, 2.5 s camera freshness checks, and bit-exact 83 KB WASM 5-skin face previews.',
        postHref: '/posts/three-system-neural-architecture/',
        postLabel: 'Three-system motion guide',
      },
      {
        date: '2026-12-16',
        tag: '847fc64 · body-ainek-io-transit',
        category: 'Simulator',
        title:
          '24/7 body.ainek.io Cloudflare Worker uplink and World Transit portals',
        summary:
          'Deployed the login-gated Body Control Online Worker + Durable Object for headless Cloud Uplink alongside hub-and-spoke World Transit portals across simulator levels.',
      },
      {
        date: '2026-12-06',
        tag: '04e44e6 · mars-jezero-13-robots',
        category: 'Simulator',
        title:
          '1:1 Mars Jezero Crater terrain and 13 open-source MuJoCo sandbox robots',
        summary:
          'Added streamed 960×960 m HiRISE Mars terrain with 3.721 m/s² gravity and lazy-loaded open-source quadrupeds, humanoids, rovers, and rotorcraft alongside Ainekio V1–V3.',
        postHref:
          '/posts/2026-12-08-mars-jezero-crater-open-robots-and-hardware-fixes/',
        postLabel: 'Mars & sandbox robots log',
      },
      {
        date: '2026-12-01',
        tag: '1b76022..7772469 · proving-grounds',
        category: 'Simulator',
        title:
          'Nine 3D proving grounds, PS4/Xbox gamepads, room moderation, and simctl CLI',
        summary:
          'Expanded simulator.ainek.io to nine interactive worlds with plug-and-play gamepads, terrain-matched footsteps, passcode/kick/ban multiplayer moderation, and the Master/simctl headless runner.',
        postHref:
          '/posts/2026-12-01-simulator-proving-grounds-gamepad-and-usability-push/',
        postLabel: 'Simulator usability log',
      },
      {
        date: '2026-11-23',
        tag: '9ec4f13 · wasm-sim-autocal',
        category: 'Simulator',
        title:
          '500 Hz MuJoCo + compiled P4 WASM simulator and Jacobian auto-calibration',
        summary:
          'Launched simulator.ainek.io running real compiled ESP32-P4 firmware inside a browser Web Worker with PeerJS multiplayer, plus AutoCalibrationManager for floor and legs-free 12-servo trim solving.',
        postHref:
          '/posts/2026-11-23-unified-p4-firmware-v1-v3-simulator-multiplayer-and-auto-calibration/',
        postLabel: 'WASM sim & auto-cal log',
      },
      {
        date: '2026-11-16',
        tag: 'f85c5ff · cockpit-hud-rt-detr',
        category: 'Diagnostics',
        title:
          'Full-viewport Cockpit HUD, Tap-to-Talk, and Apache-2.0 RT-DETRv2 perception',
        summary:
          'Added the zero-scroll Cockpit camera overlay with translucent Ainekio OS live stream and Tap-to-Talk, followed on Nov 19 by Apache-2.0 RT-DETRv2 + YuNet/SFace host perception.',
        postHref: '/posts/ainekio-cockpit/',
        postLabel: 'Cockpit HUD guide',
      },
      {
        date: '2026-10-29',
        tag: '2727ce2..600e83d · mujoco-warp-trainer',
        category: 'Locomotion',
        title:
          '4,096-env GPU MuJoCo trainer, VirtualBody parity, and legacy stack retirement',
        summary:
          'Integrated the :8796 GPU PPO gait trainer and VirtualBody harness, then retired 2.1M lines of early analytical/emulator prototypes once on-chip MicroDuck and NeuralPose matured.',
      },
      {
        date: '2026-09-26',
        tag: '13e51a4..c843f0c · dashboard-pairing',
        category: 'Firmware',
        title:
          'Body Control :8791 web workbench, portable pairing bundles, and 4-slot Wi-Fi',
        summary:
          'Shipped the Body Control operator web UI, 4-second control-silence PWM disarm failsafe, continuous walk steering, and DNS-SD multi-gateway credential bundles.',
      },
      {
        date: '2026-07-04',
        tag: 'ca4f0ab..bb39ffa · protocol-v1-core',
        category: 'Architecture & Tooling',
        title:
          'Master/Slave protocol-v1 JSON + 5-byte binary media framing and SQLite outbox',
        summary:
          'Created the crash-safe SQLite command/receipt adapter on :8790, control-v1 JSON schemas, and 5-byte binary camera/audio WebSocket framing.',
        postHref: '/posts/protocol-and-safety/',
        postLabel: 'Protocol & safety guide',
      },
    ],
  },
  {
    id: 'ainekio-os',
    shortLabel: 'Ainekio OS',
    code: '05 // AINEKIO OS · PERSISTENT MIND & TRAINING',
    title: 'Ainekio OS (The Mind)',
    statusStamp: 'QWEN4-35B MOE · 5 HZ SUBCONSCIOUS · SLEEP LORAS',
    guideHref: '/posts/ainekio-os/',
    guideLabel: 'Ainekio OS Guide',
    repoUrl: 'https://github.com/Greg-Aster/ainekio-os',
    repoLabel: 'Greg-Aster/ainekio-os',
    description:
      'Local-first AI companion operating system: provenance-tagged episodic memory, 21 visual cognitive workflows, 5 Hz SubconsciousCore autonomy, Kiolec/Kokoro voice routing, and nightly LoRA self-training.',
    entries: [
      {
        date: '2027-01-01',
        tag: '4d3a03ea · zero-token-obd2-jam-doc',
        category: 'Vision & Embodiment',
        title:
          'Zero-token-healthy OBD-II fault projection and V2 Servo Jam Diagnosis Guide',
        summary:
          'Projected Body Control OBD-II lamps and DTCs into Robot Status and sense_environment while emitting 0 prompt tokens when healthy, and added the 5-step V2 4th-wire jam diagnosis guide.',
        postHref: '/posts/2027-01-01-obd2-robot-diagnostics/',
        postLabel: 'OBD-II diagnostics post',
      },
      {
        date: '2027-01-01',
        tag: '3134966b · bin-gate-surface-lock',
        category: 'Architecture & Tooling',
        title:
          'Scientific-Method ./bin/gate harness and 2,363-export Core surface lock',
        summary:
          'Added ./bin/gate enforcing isolated /tmp experiment worktrees, single-plane commit isolation, subtraction-first core file rules, an AST lock across 2,363 @metahuman/core exports, and an adversarial Qwen4-35B Bible Judge.',
      },
      {
        date: '2026-12-31',
        tag: '064602b1..c6387d63 · 194-file-core-drain',
        category: 'Architecture & Tooling',
        title:
          'Drained 194 root Core files into 19 domain folders and split 11 monoliths <600 lines',
        summary:
          'Moved every loose module and spec out of packages/core/src/ root (leaving only index.ts), decomposed 11 core/agent/UI monoliths below 600 lines, and retired 5,343 lines of legacy salience-replay nodes.',
      },
      {
        date: '2026-12-30',
        tag: '6f93f897 · qwen4-35b-coding-lora',
        category: 'Training & LoRAs',
        title:
          'Qwen4-35B Coding-LoRA pipeline, :48416 proxy, worktree benchmark, and embodied curation',
        summary:
          'Built secret-scrubbed 64k-token coding trajectory extraction, a localhost :48416 per-request LoRA proxy onto shared llama-server :8080, a locked-test detached-worktree benchmark, RunPod QLoRA launcher, and receipt-verified embodied Stage-3/4 Persona curation.',
      },
      {
        date: '2026-12-30',
        tag: 'f98f3412 · per-feature-tts-mixer',
        category: 'Voice & Expression',
        title:
          '8-lane per-feature TTS routing and 6-slider Web Audio GainNode mixer',
        summary:
          'Added independent Kokoro / Kiolec (KLC2) / Piper / Muted routing across 8 cognitive features (skipping Kokoro daemon startup when unused) plus a 6-channel Web Audio GainNode and robot-speaker volume mixer.',
        postHref: '/posts/2026-12-28-kiolec/',
        postLabel: 'Kiolec & voice mixer post',
      },
      {
        date: '2026-12-30',
        tag: '4251cee1 · watchful-familiar-restraint',
        category: 'Cognition & Autonomy',
        title:
          'Removed stillness boredom timer for watchful restraint and stationary MoGe-2 pause',
        summary:
          'Deleted the 40 s stillness boredom clock from ForegroundMind, retrained SubconsciousCore on raw human-presence and unanswered-speech state for quiet watchful company, and paused MoGe-2 GPU depth demand while stationary.',
        postHref: '/posts/bounded-autonomy/',
        postLabel: 'Bounded autonomy guide',
      },
      {
        date: '2026-12-29',
        tag: '85abd2c6..d069a2ab · purposeful-reasoning',
        category: 'Cognition & Autonomy',
        title:
          'Purposeful Reasoning, two-tier inner dialogue (≤25% cap), and standalone Kiolec SDK',
        summary:
          'Gated active thinking strictly to deliberation and sensor/motion evaluation, capped transient <think> scratchpads at ≤25% of the inner buffer while sequencing deliberate KLC2 thoughts FIFO ahead of outward speech, unblocked concurrent speech + walking, and open-sourced Greg-Aster/kiolec.',
        postHref: '/posts/2026-12-28-kiolec/',
        postLabel: 'Kiolec SDK & cadence',
      },
      {
        date: '2026-12-28',
        tag: '44896f0b..32857de2 · bearer-bridge-klc2',
        category: 'Voice & Expression',
        title:
          'Native Bearer WS + mDNS bridge, system buffer separation, and face-driven KLC2',
        summary:
          'Replaced SSH/Cloudflare bridge wrappers with native Bearer WebSocket and .local mDNS discovery, routed operational logs exclusively to system_buffer, and added face-coupled KLC2 synthesis with Speak Inner Dialogue Aloud gating (after Dec 26 KLC1 launch).',
        postHref: '/posts/2026-12-28-kiolec/',
        postLabel: 'Kiolec KLC2 post',
      },
      {
        date: '2026-12-24',
        tag: 'fa47be9a..215a60c0 · gguf-packed-coartic',
        category: 'Training & LoRAs',
        title:
          'Local gguf_packed Qwen 4 LoRA training, ordered coarticulation, and dormant bridge mute',
        summary:
          'Added safe llama-server unload/reload orchestration for local gguf_packed LoRA fits, ordered multi-beat speech-gesture tokens, dormant bridge mute when disabled, and portable systemd user units.',
      },
      {
        date: '2026-12-20',
        tag: '4fb48bda..d066208e · duplex-echo-layer03',
        category: 'Vision & Embodiment',
        title:
          'Sub-2 ms sit-aware posture, 650 ms browser echo guard, 2.5 s photo honesty, and Layer 0–3 core',
        summary:
          'Added +650 ms room-reverb browser playback guards (passing ≥900 ms human barge-in), rejected offline/stale cached camera JPEGs, auto-placed Whisper/Kokoro on smallest-fit GPUs, and enforced 0 upward inversions across Layer 0–3.',
        postHref:
          '/posts/2026-12-20-parameterized-neuralpose-duplex-voice-and-modular-core/',
        postLabel: 'Duplex voice & modular core',
      },
      {
        date: '2026-12-15',
        tag: '62ef02ad · qwen4-35b-moe-10stage-sleep',
        category: 'Training & LoRAs',
        title:
          'Single resident 24 GB Qwen4-35B-A3B MoE brain, self-coding LoRA, and 10-stage Sleep',
        summary:
          'Retired separate 9B and 0.8B GPU models for one resident 35B MoE multimodal model mounting request-local Persona, Task, and Self-Coding LoRAs, backed by a 10-stage 02:00 AM Sleep cycle with automatic VRAM unloading.',
        postHref:
          '/posts/2026-12-15-one-24gb-moe-brain-self-coding-lora-and-nightly-self-sufficiency/',
        postLabel: '24 GB MoE & Sleep post',
      },
      {
        date: '2026-12-14',
        tag: 'stage3-persona-6tier-mind',
        category: 'Cognition & Autonomy',
        title:
          'First Stage-3 Persona LoRA graduation and 6-tier mind architecture',
        summary:
          'Graduated live Stage-3 Persona weights overnight (turning static persona prompt injection off), unified wake/jolt/stall events into one Environment Mode workspace, and defined the 6-tier unconscious-to-conscious mind taxonomy.',
        postHref:
          '/posts/2026-12-14-from-code-churn-to-consciousness-refinement/',
        postLabel: 'Consciousness refinement essay',
      },
      {
        date: '2026-12-08',
        tag: '286be79e · promptless-v6-direct-vision',
        category: 'Vision & Embodiment',
        title:
          'Promptless 1-line headers, OWLv2 retirement, and MoGe-2 3D floor pointing',
        summary:
          'Replaced multi-kilobyte prompts with distilled v6 specialist LoRAs and clean TTS normalization, retired OWLv2 (-944 MiB VRAM) for direct 448×336 Qwen vision + 2D pointing into MoGe-2 depth, and scoped Big Brother strictly to sandboxed self-repair (Dec 10).',
        postHref:
          '/posts/2026-12-07-retiring-owlv2-direct-vision-and-moge2-pointing/',
        postLabel: 'Direct vision & MoGe-2 post',
      },
      {
        date: '2026-12-05',
        tag: '93e4b3b5 · 5hz-subconscious-core',
        category: 'Cognition & Autonomy',
        title:
          '15M-parameter 5 Hz CPU SubconsciousCore and retiring Active Operator',
        summary:
          'Moved from a 1 Hz scalar GRU (Dec 2) to a 15.05M-parameter 5 Hz CPU neural governor (0% idle GPU) handling homeostatic affect, parallel social reflexes, park-and-resume goals, and three intent horizons.',
        postHref:
          '/posts/2026-12-05-subconscious-core-and-retiring-active-operator/',
        postLabel: 'SubconsciousCore essay',
      },
      {
        date: '2026-11-28',
        tag: '2cdd0674..aeec5605 · ainekio-os-kv-cache',
        category: 'Architecture & Tooling',
        title:
          'Rebrand to Ainekio OS, zero-pinning bridge, and 47 → 23 workflow 99.7% KV cache',
        summary:
          'Rebranded MetaHuman OS to Ainekio OS (Nov 11), added Cockpit HUD live streaming (Nov 16), zero-pinning physical/virtual robot auto-following (Nov 20), and unified 47 node graphs into 23 workflows with 99.7% KV-cache reuse.',
        postHref:
          '/posts/2026-11-28-autonomous-node-workflow-refactor-kv-caching-and-specialists/',
        postLabel: 'Workflow & KV-cache log',
      },
      {
        date: '2026-07-06',
        tag: 'b889a445..7f51dfba · foundations-bridge',
        category: 'Architecture & Tooling',
        title:
          'MetaHuman OS foundations (Nov 2025) and first Embodied Environment Bridge (Jul–Oct 2026)',
        summary:
          'Built local-first episodic vector memory, AES-encrypted profiles, Kokoro/Whisper voice, Svelte Flow visual graphs, and overnight LoRA curation (Nov 2025 – Jan 2026), then wired Reactive/Semi/Full robot Environment Mode across Jul–Oct 2026.',
        postHref: '/posts/metahuman-integration/',
        postLabel: 'Embodied integration guide',
      },
    ],
  },
]

export const totalChangelogEntries = changelogTracks.reduce(
  (sum, track) => sum + track.entries.length,
  0,
)
