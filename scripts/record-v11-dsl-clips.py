#!/usr/bin/env python3
"""
Record 50 Hz physical MuJoCo rollouts of Ainekio V2 NeuralPose v11
(`neural-pose-v11-expressive` + `freestyle-dsl-v1` preset routines, emotes, and poses)
for `scripts/generate-studio-motions.ts`.

Outputs JSON array of recorded clips with 50 Hz `states` (`rootPosMj`, `rootQuatMjWxyz`,
`jointsDeg`), time-synced `faces` timeline (`[[tSec, faceName], ...]`), `command`
(`freestyle-dsl-v1` inline preset command), and optional natural-language `prompt`.
"""

from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("AINEKIO_POSE_INFERENCE_THREADS", "1")
os.environ.setdefault("CUDA_VISIBLE_DEVICES", "")

REPO_ROOT = Path(__file__).resolve().parents[1]
SIBLING_AINEKIO = REPO_ROOT.parent / "Ainekio"
AINEKIO_ROOT = Path(
    os.environ.get(
        "AINEKIO_ROOT",
        str(SIBLING_AINEKIO if SIBLING_AINEKIO.exists() else Path("/home/greggles/Ainekio")),
    )
)
sys.path.insert(0, str(AINEKIO_ROOT / "Master"))
sys.path.insert(0, str(AINEKIO_ROOT))

import numpy as np
import torch

from experiments.freestyle.dsl_curriculum import (
    HeadlessMuJoCoOracle,
    JOINTS,
    STAND_ANGLES_DEG,
    dsl_to_inline,
)
from experiments.freestyle.neural_pose.contract import (
    PoseObservationHistory,
    assemble_pose_features,
)
from experiments.freestyle.neural_pose.goals import (
    classify_posture_stance,
    compile_freestyle_dsl,
    compile_goal_segments,
    sample_goal_segment_at,
)

V11_POLICY_ONNX = (
    AINEKIO_ROOT
    / "experiments/freestyle/artifacts/neural-pose-v11-expressive/policy.onnx"
)

PRESET_V11_CLIPS: list[dict] = [
    # --- Multi-step Freestyle DSL v11 Preset Action Routines ---
    {
        "id": "cauldron_stir",
        "label": "Stir Cauldron & Wipe Brow",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Act like a witch stirring a cauldron, then wipe your brow.",
        "dsl": (
            "face curious\n"
            "stir fr x=30 y=-7 z=54 r=12 n=4 hz=1.2 spd=70\n"
            "face sleepy\n"
            "paw fr x=20 y=6 z=68 pitch=9 dz=3 spd=62 via\n"
            "paw fr x=20 y=-12 z=66 pitch=8 dz=3 spd=60\n"
            "hold 0.35\n"
            "face stand\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    {
        "id": "biscuits_tea",
        "label": "Make Biscuits & Tea",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Pretend like you are making biscuits and tea.",
        "dsl": (
            "face happy\n"
            "knead amp=18 n=3 hz=1.6 spd=72\n"
            "face curious\n"
            "stir fr x=26 y=-8 z=34 r=10 pitch=-4 n=3 hz=1.5 spd=72\n"
            "paw fr x=18 y=4 z=46 pitch=9 dz=4 spd=65\n"
            "hold 0.35\n"
            "face love\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    {
        "id": "demon_stomp",
        "label": "Kanzagroth Demon Stomp",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Stomp fiercely like an ancient demon.",
        "dsl": (
            "face angry\n"
            "lean dz=-24 pitch=-11 wid=14 spd=82 via\n"
            "lean dz=12 pitch=14 wid=14 spd=90\n"
            "stomp fl z=38 n=2 hz=2.0 spd=90\n"
            "stomp fr z=38 n=2 hz=2.0 spd=90\n"
            "face surprised_motion\n"
            "arch amp=22 spd=85 via\n"
            "lean dz=13 pitch=16 wid=12 spd=86\n"
            "hold 0.35\n"
            "lean dz=0 pitch=0 wid=0 spd=72"
        ),
    },
    {
        "id": "cat_stalk",
        "label": "Stalk Like a Cat",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Drop low and stalk cautiously like a cat.",
        "dsl": (
            "face curious\n"
            "stance crouch spd=65 via\n"
            "lean dx=-8 dy=-9 dz=-6 pitch=-4 yaw=-8 wid=8 spd=55 via\n"
            "paw fl x=32 z=8 pitch=-4 dz=-5 spd=55 via\n"
            "lean dx=10 dy=9 dz=-6 pitch=-5 yaw=8 wid=8 spd=55 via\n"
            "paw fr x=32 z=8 pitch=-4 dz=-5 spd=55 via\n"
            "stance stand spd=66"
        ),
    },
    {
        "id": "shy_peek",
        "label": "Shy Nervous Peek",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Act shy and peek around nervously.",
        "dsl": (
            "face sad_motion\n"
            "lean dx=-14 dz=-20 pitch=-9 wid=-6 spd=65 via\n"
            "lean dx=-10 dy=10 dz=-16 yaw=15 roll=-8 pitch=3 wid=-4 spd=55 via\n"
            "lean dx=-10 dy=-10 dz=-16 yaw=-15 roll=8 pitch=3 wid=-4 spd=55\n"
            "face curious\n"
            "groove shiver amp=4 n=3 hz=3.2 spd=70\n"
            "lean dz=0 yaw=0 roll=0 pitch=0 wid=0 spd=65"
        ),
    },
    {
        "id": "seated_salute",
        "label": "Seated Formal Salute",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Sit down and give a crisp formal right-paw salute.",
        "dsl": (
            "stance sit spd=70\n"
            "face number_one\n"
            "paw fr x=28 y=-4 z=88 pitch=8 spd=78\n"
            "hold 0.55\n"
            "face happy\n"
            "stance stand spd=68"
        ),
    },
    {
        "id": "fist_bump",
        "label": "Fist Bump & Nod",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Give me a fist bump and an approving nod.",
        "dsl": (
            "face happy\n"
            "paw fr x=38 y=-4 z=54 pitch=8 dz=6 spd=74\n"
            "hold 0.45\n"
            "groove nod amp=7 n=2 hz=1.8 spd=72\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    {
        "id": "happy_wag_groove",
        "label": "Happy Wag & Bounce",
        "category": "actions",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "prompt": "Wag happily and bounce with excitement.",
        "dsl": (
            "face excited\n"
            "groove wag amp=12 n=4 hz=2.4 spd=78\n"
            "groove bounce amp=12 n=3 hz=2.0 spd=76\n"
            "face happy\n"
            "lean dz=0 yaw=0 spd=68"
        ),
    },
    # --- NeuralPose v11 Classic Emotes ---
    {
        "id": "wave",
        "label": "Wave Hello",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face wave\n"
            "wave fr z=62 amp=18 n=3 hz=1.7 spd=74\n"
            "face happy\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    {
        "id": "bow",
        "label": "Play Bow",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face bow\n"
            "bow amp=24 spd=72\n"
            "hold 0.45\n"
            "face happy\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    {
        "id": "dance",
        "label": "Freestyle Dance",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face dance\n"
            "groove sway amp=14 n=3 hz=1.5 spd=76\n"
            "groove wiggle amp=12 n=4 hz=2.2 spd=80\n"
            "groove bounce amp=12 n=2 hz=2.0 spd=78\n"
            "lean dz=0 yaw=0 roll=0 spd=70"
        ),
    },
    {
        "id": "celebrate",
        "label": "Celebrate",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face celebrate\n"
            "groove bounce amp=14 n=3 hz=2.2 spd=82\n"
            "wave fr z=66 amp=18 n=2 hz=1.9 spd=80\n"
            "face excited\n"
            "lean dz=0 pitch=0 spd=70"
        ),
    },
    {
        "id": "cute",
        "label": "Cute Head Tilt",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face cute\n"
            "lean roll=14 pitch=8 yaw=10 dz=4 spd=62\n"
            "hold 0.45\n"
            "lean roll=-14 pitch=8 yaw=-10 dz=4 spd=62\n"
            "hold 0.45\n"
            "lean roll=0 pitch=0 yaw=0 dz=0 spd=64"
        ),
    },
    {
        "id": "pushup",
        "label": "Push-Ups",
        "category": "emotes",
        "featured": False,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face pushup\n"
            "lean dz=-26 pitch=-6 spd=76\n"
            "lean dz=12 pitch=4 spd=80\n"
            "lean dz=-26 pitch=-6 spd=76\n"
            "lean dz=12 pitch=4 spd=80\n"
            "lean dz=0 pitch=0 spd=70"
        ),
    },
    {
        "id": "stretch",
        "label": "Morning Stretch",
        "category": "emotes",
        "featured": True,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face stretch\n"
            "stretch amp=22 spd=62\n"
            "hold 0.4\n"
            "arch amp=18 spd=62\n"
            "hold 0.35\n"
            "lean pitch=0 dz=0 spd=65"
        ),
    },
    {
        "id": "shake",
        "label": "Full-Body Shake",
        "category": "emotes",
        "featured": False,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face shake\n"
            "groove wiggle amp=14 n=4 hz=2.8 spd=86\n"
            "groove headshake amp=12 n=3 hz=2.4 spd=82\n"
            "lean yaw=0 roll=0 spd=70"
        ),
    },
    {
        "id": "nod",
        "label": "Affirmative Nod",
        "category": "emotes",
        "featured": False,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face nod\n"
            "groove nod amp=10 n=3 hz=1.8 spd=72\n"
            "lean pitch=0 spd=66"
        ),
    },
    {
        "id": "point",
        "label": "Point Forward",
        "category": "emotes",
        "featured": False,
        "loop": True,
        "stance": "stand",
        "dsl": (
            "face point\n"
            "paw fr x=42 y=-2 z=44 pitch=6 dz=4 spd=72\n"
            "hold 0.65\n"
            "lean pitch=0 dz=0 spd=68"
        ),
    },
    # --- NeuralPose v11 Core Postures ---
    {
        "id": "sit",
        "label": "Sit",
        "category": "poses",
        "featured": True,
        "loop": False,
        "stance": "stand",
        "dsl": "face sit\nstance sit spd=68\nhold 0.6",
    },
    {
        "id": "lay",
        "label": "Lay Down",
        "category": "poses",
        "featured": True,
        "loop": False,
        "stance": "stand",
        "dsl": "face sleepy\nstance lay_down spd=64\nhold 0.6",
    },
    {
        "id": "crouch",
        "label": "Crouch",
        "category": "poses",
        "featured": False,
        "loop": False,
        "stance": "stand",
        "dsl": "face crouch\nstance crouch spd=68\nhold 0.5",
    },
    {
        "id": "stand",
        "label": "Stand (Calibrated)",
        "category": "poses",
        "featured": False,
        "loop": False,
        "stance": "stand",
        "dsl": "face stand\nstance stand spd=70\nhold 0.5",
    },
]


def record_clip(oracle: HeadlessMuJoCoOracle, spec: dict) -> dict:
    stance = str(spec["stance"])
    dsl_text = str(spec["dsl"])
    oracle.reset_to_stance(stance)

    meas0_deg = oracle._read_true_joints_deg()
    quat0 = oracle.sim.data.qpos[3:7].tolist()
    gyro0 = oracle.sim.data.sensor("gyro").data.tolist()
    accel0 = oracle.sim.data.sensor("accel").data.tolist()
    obs = {
        "model": "v2-12servo",
        "joints": {
            j: {
                "model_deg": float(meas0_deg[i]),
                "filtered_model_deg": float(meas0_deg[i]),
                "commanded_model_deg": float(meas0_deg[i]),
                "home_deg": STAND_ANGLES_DEG[i],
                "velocity_deg_s": 0.0,
                "feedback_usable": True,
            }
            for i, j in enumerate(JOINTS)
        },
        "imu": {
            "available": True,
            "fresh": True,
            "orientation_wxyz": quat0,
            "angular_rate_rad_s": gyro0,
            "acceleration_m_s2": accel0,
        },
    }

    compiled = compile_freestyle_dsl(dsl_text, obs, oracle.manifold)
    segments = compile_goal_segments(compiled["program"], obs, oracle.manifold)

    history = PoseObservationHistory()
    init_deg, prev_act = oracle.manifold.project_angles_deg(meas0_deg.tolist())
    cmd_q_t = (
        torch.tensor(init_deg, dtype=torch.float64).reshape(1, 12)
        * (math.pi / 180.0)
    )
    hold_state = (
        list(init_deg),
        list(prev_act),
        oracle.manifold.infer_leg_support(init_deg),
    )

    states: list[dict] = []
    faces: list[list] = []
    total_ticks = 0

    def push_state() -> None:
        qpos = oracle.sim.data.qpos
        j_deg = oracle._read_true_joints_deg()
        states.append(
            {
                "simTimeS": round(total_ticks * 0.02, 4),
                "rootPosMj": [
                    round(float(qpos[0]), 6),
                    round(float(qpos[1]), 6),
                    round(float(qpos[2]), 6),
                ],
                "rootQuatMjWxyz": [
                    round(float(qpos[3]), 6),
                    round(float(qpos[4]), 6),
                    round(float(qpos[5]), 6),
                    round(float(qpos[6]), 6),
                ],
                "jointsDeg": [round(float(x), 2) for x in j_deg],
            }
        )

    push_state()

    for seg in segments:
        kind = seg["kind"]
        if kind == "face":
            face_name = str(seg.get("face") or seg.get("name") or "default")
            t_sec = round(total_ticks * 0.02, 3)
            if not faces or faces[-1][1] != face_name:
                faces.append([t_sec, face_name])
            continue

        if kind == "gait":
            cur_st = classify_posture_stance(oracle._read_true_joints_deg().tolist())
            if cur_st != "stand":
                raise RuntimeError(f"{spec['id']}: gait entered from {cur_st}")
            exec_seg = oracle._build_gait_surrogate_segment(seg)
            exec_kind = "trajectory_goal"
        else:
            exec_seg = seg
            exec_kind = kind

        if exec_kind == "hold":
            dur_s = max(0.02, float(exec_seg["seconds"]))
        elif exec_kind == "trajectory_goal":
            dur_s = float(exec_seg["duration_s"]) + (
                0.28 if exec_seg.get("settle_end", True) else 0.0
            )
        else:
            dur_s = float(exec_seg["duration_s"])

        n_ticks = max(1, int(round(dur_s / 0.02)))
        for k in range(n_ticks):
            elapsed_s = k * 0.02
            g_deg, g_foot, sup, spd = sample_goal_segment_at(
                exec_seg, elapsed_s, oracle.manifold, hold_state=hold_state
            )
            meas_deg = oracle._read_true_joints_deg()
            vel_deg_s = oracle._read_true_vels_deg_s()
            cmd_deg_prev = np.rad2deg(cmd_q_t[0].numpy())
            quat = oracle.sim.data.qpos[3:7].tolist()
            gyro = oracle.sim.data.sensor("gyro").data.tolist()
            accel = oracle.sim.data.sensor("accel").data.tolist()
            feat = assemble_pose_features(
                measured_deg=meas_deg.tolist(),
                commanded_deg=cmd_deg_prev.tolist(),
                velocity_deg_s=vel_deg_s.tolist(),
                usable_flags=[True] * 12,
                orientation_wxyz=quat,
                angular_rate_rad_s=gyro,
                acceleration_m_s2=accel,
                goal_joint_deg=g_deg,
                goal_foot_norm=g_foot,
                leg_support=sup,
                speed_scale=spd,
                previous_action=prev_act,
            )
            obs_vec = history.push_and_project(total_ticks * 0.02, feat)
            act_list, _ = oracle.actor.infer_feet_mm(obs_vec)
            cmd_q_t, prev_act, _ = oracle.manifold.step_host_command(
                act_list, cmd_q_t, speed_scale=spd
            )
            _, q_phys_next = oracle.manifold.body.pwm(cmd_q_t)
            oracle._step_500hz_mg90s(q_phys_next[0].numpy())
            total_ticks += 1

            # Verify upright physical stability (no tip/fall)
            xmat = oracle.sim.data.xmat[oracle._torso_body_id].reshape(3, 3)
            if float(xmat[2, 2]) < 0.35:
                raise RuntimeError(f"Clip '{spec['id']}' tipped over at t={total_ticks*0.02:.2f}s")

            push_state()
            hold_state = (list(g_deg), list(g_foot), list(sup))

    return {
        "id": spec["id"],
        "label": spec["label"],
        "category": spec["category"],
        "featured": bool(spec["featured"]),
        "loop": bool(spec["loop"]),
        "policy": "NeuralPose v11",
        "command": dsl_to_inline(dsl_text).replace("dsl: ", ""),
        "prompt": spec.get("prompt"),
        "faces": faces,
        "states": states,
    }


def main() -> None:
    out_path = Path(sys.argv[1])
    oracle = HeadlessMuJoCoOracle(policy_path=V11_POLICY_ONNX)
    out = []
    for spec in PRESET_V11_CLIPS:
        clip = record_clip(oracle, spec)
        print(
            f"  [NeuralPose v11] {clip['id']:18s} ({clip['category']:7s}): "
            f"{len(clip['states']):3d} frames ({len(clip['states'])*0.02:.2f}s) · {clip['command'][:58]}"
        )
        out.append(clip)
    out_path.write_text(json.dumps(out), encoding="utf-8")
    print(f"Recorded {len(out)} NeuralPose v11 clips -> {out_path}")


if __name__ == "__main__":
    main()
