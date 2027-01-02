#!/usr/bin/env python3
"""
Export articulated, cutaway- and explode-ready 3D Studio GLBs for ainek.io:
  1. public/models/ainekio-v1.glb           — Scene 'v1' (ESP32-P4 + Frame8 top logo + right-side-up OLED face)
  2. public/models/ainekio-v2.glb           — Scene 'v2 - Kanzagroth - Orange Pi 3W Rev D' (default V2, with 02/03 arch rails & inserts)
  3. public/models/ainekio-v2-berkowitz.glb — Scene 'Wireless - Original 55mm Legs' (selectable historical V2 Berkowitz sub-option)

Read-only on source .blend files: runs in headless --background mode and never modifies .blend files.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
SIBLING_AINEKIO = REPO_ROOT.parent / "Ainekio"
AINEKIO_ROOT = SIBLING_AINEKIO if SIBLING_AINEKIO.exists() else Path("/home/greggles/Ainekio")
DEFAULT_BLEND = AINEKIO_ROOT / "Slave/hardware/v2-12servo/v3-10.blend"
BLENDER_BIN = Path("/home/greggles/blender-5.2.2-linux-x64/blender")
GLTF_TRANSFORM = Path("/home/greggles/Merkin/node_modules/.bin/gltf-transform")
OUT_MODELS_DIR = REPO_ROOT / "public/models"


BLENDER_V1_STUDIO_SCRIPT = r"""
import json, math, sys
from pathlib import Path
import bpy, bmesh, mathutils

raw_glb_path = Path(sys.argv[sys.argv.index("--") + 1])
report_path = Path(sys.argv[sys.argv.index("--") + 2])

sc = bpy.data.scenes["v1"]
if bpy.context.window is not None:
    bpy.context.window.scene = sc
vl = sc.view_layers[0]

# Ensure the exterior top lid (Frame8 Cap) is unhidden in the temporary background copy
top_cap = sc.objects.get("V1 | Top Enclosure (Frame8 Cap)")
if top_cap is not None:
    top_cap.hide_set(False, view_layer=vl)
    top_cap.hide_viewport = False
    top_cap.hide_render = False

# Set all 4 hip empties to exact standing pose (hip_deg = stand_hip_deg, knee_deg = stand_knee_deg)
HIP_JOINTS = {
    "FL": "V1 | Joint L1 (FL Hip)",
    "FR": "V1 | Joint R1 (FR Hip)",
    "RL": "V1 | Joint L2 (RL Hip)",
    "RR": "V1 | Joint R2 (RR Hip)",
}
KNEE_JOINTS = {
    "FL": "V1 | Joint L3 (FL Knee)",
    "FR": "V1 | Joint R3 (FR Knee)",
    "RL": "V1 | Joint L4 (RL Knee)",
    "RR": "V1 | Joint R4 (RR Knee)",
}

for jname in HIP_JOINTS.values():
    jo = sc.objects[jname]
    jo.animation_data_clear()
    jo["hip_deg"] = float(jo["stand_hip_deg"])
    jo["knee_deg"] = float(jo["stand_knee_deg"])
    jo.update_tag()

sc.frame_set(1)
vl.update()
deps = bpy.context.evaluated_depsgraph_get()

root_orig = sc.objects["V1 | Robot Root"]
inv_root = root_orig.evaluated_get(deps).matrix_world.inverted()

M_CAD_TO_BL = mathutils.Matrix((
    ( 0.0,    0.001, 0.0,   0.0),
    (-0.001,  0.0,   0.0,   0.0),
    ( 0.0,    0.0,   0.001, 0.0),
    ( 0.0,    0.0,   0.0,   1.0),
))

def cad_pt_to_bl_m(pt_mm) -> mathutils.Vector:
    return mathutils.Vector((float(pt_mm[1]) * 1e-3, -float(pt_mm[0]) * 1e-3, float(pt_mm[2]) * 1e-3))

exp_sc = bpy.data.scenes.new("V1_Studio_Export")
exp_col = exp_sc.collection

def make_empty(name: str, loc_bl, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.empty_display_size = 0.01
    e.location = loc_bl
    if parent is not None:
        e.parent = parent
    exp_col.objects.link(e)
    return e

STANDING_ROOT_HEIGHT_M = 0.0567
robot_root = make_empty("RobotRoot", mathutils.Vector((0.0, 0.0, STANDING_ROOT_HEIGHT_M)), None)

pivot_nodes = {
    "RobotRoot": (robot_root, mathutils.Vector((0.0, 0.0, 0.0))),
}

for leg in ("FL", "FR", "RL", "RR"):
    hip_cad = (inv_root @ sc.objects[HIP_JOINTS[leg]].evaluated_get(deps).matrix_world).translation.copy()
    knee_cad = (inv_root @ sc.objects[KNEE_JOINTS[leg]].evaluated_get(deps).matrix_world).translation.copy()
    hip_empty = make_empty(f"{leg}_Hip", cad_pt_to_bl_m(hip_cad), robot_root)
    knee_empty = make_empty(f"{leg}_Knee", cad_pt_to_bl_m(knee_cad - hip_cad), hip_empty)
    pivot_nodes[f"{leg}_Hip"] = (hip_empty, hip_cad)
    pivot_nodes[f"{leg}_Knee"] = (knee_empty, knee_cad)

EXCLUDED_COLLECTIONS = {
    "V1 | Pre-P4 Backup",
    "V1 | Parked Prototypes",
}

SKIP_MICRO_TOKENS = (
    "output spline",
    "screw head",
    "lead stubs",
    "upper gear cover",
)

def should_skip(obj) -> bool:
    for c in obj.users_collection:
        if c.name in EXCLUDED_COLLECTIONS or c.name.startswith("BACKUP |"):
            return True
    low = obj.name.lower()
    if "(parked)" in low or "pre" in low and ("parked" in low or "backup" in low):
        return True
    return any(tok in low for tok in SKIP_MICRO_TOKENS)

def material_has_image_tex(mat) -> bool:
    if mat is None or not mat.use_nodes or not mat.node_tree:
        return False
    pnode = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if pnode is None or not pnode.inputs["Base Color"].is_linked:
        return False
    return any(n.type == "TEX_IMAGE" and getattr(n, "image", None) is not None for n in mat.node_tree.nodes)

mat_cache = {}
solid_idx = 0
tex_idx = 1

def get_export_material(m) -> bpy.types.Material:
    global solid_idx, tex_idx
    key = f"mat::{m.name}" if m is not None else "__none__"
    if key in mat_cache:
        return mat_cache[key]

    if material_has_image_tex(m):
        out_m = bpy.data.materials.new(name=f"Mat_Tex_{tex_idx:03d}")
        tex_idx += 1
        out_m.use_nodes = True
        nt = out_m.node_tree
        nt.nodes.clear()
        out_n = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
        src_pnode = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Metallic"].default_value = float(src_pnode.inputs["Metallic"].default_value)
        bsdf.inputs["Roughness"].default_value = float(src_pnode.inputs["Roughness"].default_value)
        src_tex = next(n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image is not None)
        if not src_tex.image.packed_file and src_tex.image.filepath:
            try:
                src_tex.image.pack()
            except RuntimeError:
                pass
        tex_n = nt.nodes.new("ShaderNodeTexImage")
        tex_n.image = src_tex.image
        nt.links.new(tex_n.outputs["Color"], bsdf.inputs["Base Color"])
        mat_cache[key] = out_m
        return out_m

    col = [0.14, 0.16, 0.20, 1.0]
    metal, rough = 0.14, 0.52
    emissive = None
    if m is not None:
        col = [float(c) for c in m.diffuse_color[:4]]
        metal = float(m.metallic)
        rough = float(m.roughness)
        if m.use_nodes and m.node_tree:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    bc = n.inputs["Base Color"].default_value
                    col = [float(bc[0]), float(bc[1]), float(bc[2]), 1.0]
                    metal = float(n.inputs["Metallic"].default_value)
                    rough = float(n.inputs["Roughness"].default_value)
                    if "Emission Color" in n.inputs and "Emission Strength" in n.inputs:
                        es = float(n.inputs["Emission Strength"].default_value)
                        if es > 0.01:
                            ec = n.inputs["Emission Color"].default_value
                            scale = min(1.0, es)
                            emissive = [min(1.0, float(ec[i]) * scale) for i in range(3)]
                    break
        if m.name.startswith("0.101961_0.101961_0.101961"):
            col = [0.13, 0.145, 0.175, 1.0]
            metal, rough = 0.12, 0.48
        elif m.name.startswith("1.000000_0.000000_1.000000"):
            col = [0.08, 0.36, 0.78, 1.0]
            metal, rough = 0.08, 0.36

    out_m = bpy.data.materials.new(name=f"Mat_Solid_{solid_idx:03d}")
    solid_idx += 1
    out_m.use_nodes = True
    nt = out_m.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (col[0], col[1], col[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if emissive is not None:
        bsdf.inputs["Emission Color"].default_value = (emissive[0], emissive[1], emissive[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    mat_cache[key] = out_m
    return out_m

KNEE_MAP = {v: k for k, v in KNEE_JOINTS.items()}
HIP_MAP = {v: k for k, v in HIP_JOINTS.items()}

def classify_v1_object(obj):
    chain = []
    cur = obj
    while cur is not None and cur != root_orig:
        chain.append(cur.name)
        cur = cur.parent

    has_tex = any(material_has_image_tex(ms.material) for ms in obj.material_slots if ms.material)

    for kname, leg in KNEE_MAP.items():
        if kname in chain:
            bname = f"Int_Tex_{leg}_Knee" if has_tex else f"Int_{leg}_Knee"
            return bname, f"{leg}_Knee"

    for hname, leg in HIP_MAP.items():
        if hname in chain:
            is_arm_shell = "Upper Leg" in obj.name
            bname = f"Ext_{leg}_Hip" if is_arm_shell else f"Int_{leg}_Hip"
            return bname, f"{leg}_Hip"

    nm = obj.name
    if nm in ("V1 | Top Enclosure (Frame8 Cap)", "V1 | Top Logo - Ainekio"):
        return "Ext_V1_TopCap", "RobotRoot"
    if "Removable Front Camera Plate" in nm:
        return "Ext_V1_FrontPlate", "RobotRoot"
    if "Removable Rear" in nm:
        return "Ext_V1_RearPanels", "RobotRoot"
    if "Bottom Chassis" in nm or "Mount -" in nm:
        return "Int_V1_BottomHull", "RobotRoot"
    if any(k in nm for k in ("Board -", "IMU -", "Camera -", "Display -", "PCA9685")):
        return "Int_V1_Electronics", "RobotRoot"
    return "Int_V1_PowerAndWiring", "RobotRoot"

buckets = {}
kept_parts = 0
total_tris = 0

for obj in sorted(sc.objects, key=lambda o: o.name):
    if obj.type not in ("MESH", "FONT"):
        continue
    if not obj.visible_get(view_layer=vl) or obj.hide_render:
        continue
    if should_skip(obj):
        continue

    eval_obj = obj.evaluated_get(deps)
    tmp_mesh = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=deps)
    if tmp_mesh is None or len(tmp_mesh.polygons) == 0:
        if tmp_mesh is not None:
            bpy.data.meshes.remove(tmp_mesh)
        continue

    group_name, pivot_key = classify_v1_object(obj)
    _, pivot_cad = pivot_nodes[pivot_key]

    m_body_cad = inv_root @ eval_obj.matrix_world
    m_full = M_CAD_TO_BL @ mathutils.Matrix.Translation(-pivot_cad) @ m_body_cad
    tmp_mesh.transform(m_full)
    if m_full.determinant() < 0:
        tmp_mesh.flip_normals()

    poly_cnt = len(tmp_mesh.polygons)
    if poly_cnt > 25000 and not group_name.startswith("Ext_"):
        bm_dec = bmesh.new()
        bm_dec.from_mesh(tmp_mesh)
        dist_m = 0.0005 if poly_cnt > 180000 else 0.00025
        bmesh.ops.remove_doubles(bm_dec, verts=bm_dec.verts[:], dist=dist_m)
        bm_dec.to_mesh(tmp_mesh)
        bm_dec.free()
        tmp_mesh.update()

    orig_slots = [ms.material for ms in obj.material_slots]
    skip_slot_indices = {
        i for i, sm in enumerate(orig_slots)
        if sm is not None and "v1_oled_cyan_glow" in sm.name.lower()
    }
    mapped_mats = (
        [get_export_material(sm) for sm in orig_slots]
        if orig_slots
        else [get_export_material(obj.active_material)]
    )
    buckets.setdefault(group_name, {"pivot_key": pivot_key, "parts": []})["parts"].append(
        (obj.name, tmp_mesh, mapped_mats, skip_slot_indices)
    )
    kept_parts += 1

for group_name, info in sorted(buckets.items()):
    parent_obj, _ = pivot_nodes[info["pivot_key"]]
    bm_merged = bmesh.new()
    bm_merged.loops.layers.uv.new("UVMap")
    group_mats = []
    mat_to_slot = {}

    for orig_name, mdata, part_mats, skip_slots in info["parts"]:
        slot_remap = {}
        for i, emat in enumerate(part_mats):
            if i in skip_slots:
                continue
            if emat.name not in mat_to_slot:
                mat_to_slot[emat.name] = len(group_mats)
                group_mats.append(emat)
            slot_remap[i] = mat_to_slot[emat.name]

        bm_part = bmesh.new()
        bm_part.from_mesh(mdata)
        if skip_slots:
            del_faces = [f for f in bm_part.faces if int(f.material_index) in skip_slots]
            if del_faces:
                bmesh.ops.delete(bm_part, geom=del_faces, context="FACES")
        if len(bm_part.faces) == 0:
            bm_part.free()
            bpy.data.meshes.remove(mdata)
            continue

        uv_src = bm_part.loops.layers.uv.active
        if uv_src is None:
            uv_src = bm_part.loops.layers.uv.new("UVMap")
        elif uv_src.name != "UVMap":
            uv_dst = bm_part.loops.layers.uv.new("UVMap")
            for f in bm_part.faces:
                for l in f.loops:
                    l[uv_dst].uv = l[uv_src].uv
        for f in bm_part.faces:
            f.material_index = slot_remap.get(int(f.material_index), 0)

        tmp_part_mesh = bpy.data.meshes.new("_v1_xfer")
        for gm in group_mats:
            tmp_part_mesh.materials.append(gm)
        bm_part.to_mesh(tmp_part_mesh)
        bm_part.free()
        bm_merged.from_mesh(tmp_part_mesh)
        bpy.data.meshes.remove(tmp_part_mesh)
        bpy.data.meshes.remove(mdata)

    if len(bm_merged.faces) == 0:
        bm_merged.free()
        continue
    bmesh.ops.triangulate(bm_merged, faces=bm_merged.faces[:])
    total_tris += len(bm_merged.faces)
    out_mesh = bpy.data.meshes.new(group_name)
    for gm in group_mats:
        out_mesh.materials.append(gm)
    bm_merged.to_mesh(out_mesh)
    bm_merged.free()
    out_mesh.validate()
    out_mesh.update()

    g_obj = bpy.data.objects.new(group_name, out_mesh)
    g_obj.parent = parent_obj
    exp_col.objects.link(g_obj)

# Dedicated Int_Tex_RobotRoot_00 (Mat_Tex_000) 0.96in SSD1306 OLED quad with RIGHT-SIDE-UP UVs!
# Three.js uses CanvasTexture with flipY=false, so glTF v=0 is canvas top (bl_uv.y = 1.0) and glTF v=1 is canvas bottom (bl_uv.y = 0.0).
# Looking at V1's front from +X CAD (+Z glTF), viewer's LEFT is CAD -Y (x_bl < 0, u=0) and viewer's RIGHT is CAD +Y (x_bl > 0, u=1).
oled = sc.objects["V1 | Display - 0.96in SSD1306 OLED"].evaluated_get(deps)
m_oled_body = inv_root @ oled.matrix_world
m_oled_rot = m_oled_body.to_3x3()

glass_slot_idx = next(
    (i for i, ms in enumerate(oled.material_slots) if ms.material and "oled_glass" in ms.material.name.lower()),
    None,
)
cand_polys = [
    f for f in oled.data.polygons
    if glass_slot_idx is None or f.material_index == glass_slot_idx
]
front_poly = max(
    cand_polys,
    key=lambda f: (m_oled_rot @ f.normal).normalized().x + 0.5 * (m_oled_rot @ f.normal).normalized().z,
)
glass_nrm = (m_oled_rot @ front_poly.normal).normalized()
if glass_nrm.x < 0:
    glass_nrm = -glass_nrm
poly_pts = [m_oled_body @ oled.data.vertices[vi].co for vi in front_poly.vertices]
glass_center = sum(poly_pts, mathutils.Vector((0.0, 0.0, 0.0))) / len(poly_pts)
glass_center.y = 0.0

# Tangent pointing UP along the tilted OLED glass (+Z, -X) and viewer-RIGHT (+Y CAD -> +X glTF)
up_tan = mathutils.Vector((-glass_nrm.z, 0.0, glass_nrm.x)).normalized()
if up_tan.z < 0:
    up_tan = -up_tan
right_vec = mathutils.Vector((0.0, 1.0, 0.0))

hw_y = 11.0
hh_up = 5.5

def oled_pt(sx: float, sy: float):
    p = glass_center + (sx * hw_y) * right_vec + (sy * hh_up) * up_tan + 0.35 * glass_nrm
    return tuple(cad_pt_to_bl_m(p))

# 0: viewer top-left, 1: viewer top-right, 2: viewer bottom-right, 3: viewer bottom-left
f_verts_bl = [
    oled_pt(-1.0, +1.0),
    oled_pt(+1.0, +1.0),
    oled_pt(+1.0, -1.0),
    oled_pt(-1.0, -1.0),
]
f_faces = [(0, 3, 2), (0, 2, 1)]
f_uvs = {
    0: (0.0, 1.0),  # viewer top-left    -> glTF (0, 0) = canvas top-left!
    1: (1.0, 1.0),  # viewer top-right   -> glTF (1, 0) = canvas top-right!
    2: (1.0, 0.0),  # viewer bot-right   -> glTF (1, 1) = canvas bot-right!
    3: (0.0, 0.0),  # viewer bot-left    -> glTF (0, 1) = canvas bot-left!
}

face_mat = bpy.data.materials.new(name="Mat_Tex_000")
face_mat.use_nodes = True
face_mat.use_backface_culling = False
f_bsdf = next(n for n in face_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
f_bsdf.inputs["Base Color"].default_value = (0.02, 0.03, 0.05, 1.0)
f_bsdf.inputs["Metallic"].default_value = 0.0
f_bsdf.inputs["Roughness"].default_value = 0.35

f_mesh = bpy.data.meshes.new("V1_OLED_FaceMesh")
f_mesh.from_pydata(f_verts_bl, [], f_faces)
f_mesh.materials.append(face_mat)
uv_layer = f_mesh.uv_layers.new(name="UVMap")
for poly in f_mesh.polygons:
    for li in poly.loop_indices:
        vi = f_mesh.loops[li].vertex_index
        uv_layer.data[li].uv = f_uvs[vi]
f_mesh.update()
f_obj = bpy.data.objects.new("Int_Tex_RobotRoot_00", f_mesh)
f_obj.parent = robot_root
exp_col.objects.link(f_obj)

for other_sc in list(bpy.data.scenes):
    if other_sc != exp_sc:
        bpy.data.scenes.remove(other_sc)
exp_sc.view_layers[0].update()

raw_glb_path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(raw_glb_path),
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
)

report_path.write_text(json.dumps({
    "scene": "v1",
    "parts_count": kept_parts,
    "buckets": sorted(buckets.keys()),
    "total_tris": total_tris,
}, indent=2), encoding="utf-8")
print(f"Exported V1 Studio GLB: {kept_parts} parts across {len(buckets)} buckets, {total_tris:,} tris")
"""


BLENDER_V2_STUDIO_SCRIPT = r"""
import json, math, os, re, sys, tempfile
from pathlib import Path
import bpy, bmesh, mathutils

raw_glb_path = Path(sys.argv[sys.argv.index("--") + 1])
scene_name = sys.argv[sys.argv.index("--") + 2]
variant_tag = sys.argv[sys.argv.index("--") + 3]  # 'revd' or 'berkowitz'
report_path = Path(sys.argv[sys.argv.index("--") + 4])

sc = bpy.data.scenes[scene_name]
if bpy.context.window is not None:
    bpy.context.window.scene = sc
vl = sc.view_layers[0]

def strip_dup(name: str) -> str:
    s = re.sub(r"\.\d{3}$", "", name)
    if s.startswith("ORIGINAL55 | "):
        s = s[len("ORIGINAL55 | "):]
    if s.startswith("REF_PreToday | "):
        s = s[len("REF_PreToday | "):]
    return s

def find_obj_by_base(base_name: str):
    for prefix in ("", "ORIGINAL55 | "):
        exact = sc.objects.get(prefix + base_name)
        if exact is not None:
            return exact
    cands = [o for o in sc.objects if strip_dup(o.name) == base_name]
    return sorted(cands, key=lambda o: o.name)[0] if cands else None

# Linkage setup:
#   - 'revd' (Kanzagroth Rev D): Study A 28-16-31-37 four-bar linkage
#   - 'berkowitz' (Wireless - Original 55mm Legs): Original 35-20-28-38 four-bar linkage driven by scene drivers
V2_A0 = -2.589563330529253
V2_T0 = -3.7982594562326515
V2_OLD_T0 = 2.129298947791696
L_CAR = 28.0
L_CRK = 16.0
L_PK = 37.0
L_ROD = 31.0

def wrap_pi(rad: float) -> float:
    return math.atan2(math.sin(rad), math.cos(rad))

def solve_v2_at(ox: float, oz: float, cx: float, cz: float, a_rad: float, t_rad: float):
    dx = ox + L_CAR * math.cos(a_rad)
    dz = oz + L_CAR * math.sin(a_rad)
    px = cx + L_CRK * math.cos(t_rad)
    pz = cz + L_CRK * math.sin(t_rad)
    wx = px - dx
    wz = pz - dz
    d = math.hypot(wx, wz)
    along = max(-L_PK, min(L_PK, (L_PK * L_PK - L_ROD * L_ROD + d * d) / (2.0 * max(d, 1e-9))))
    h = math.sqrt(max(0.0, L_PK * L_PK - along * along))
    ex = dx + (along * wx - h * wz) / d
    ez = dz + (along * wz + h * wx) / d
    beta = math.atan2(ez - dz, ex - dx)
    phi = math.atan2(ez - pz, ex - px)
    return dx, dz, px, pz, beta, phi

sc.frame_set(1)
leg_pivots_src = {}
for cad in ("FL", "FR", "RL", "RR"):
    ctrl = find_obj_by_base(f"REFINED | {cad} | h alpha theta")
    ctrl.animation_data_clear()
    ctrl["h_deg"] = 0.0
    ctrl["alpha_deg"] = 0.0
    ctrl["theta_deg"] = -13.673601823752751 if variant_tag == "berkowitz" else 0.0
    ctrl.rotation_euler = (0.0, 0.0, 0.0)
    ctrl.update_tag()
    leg_pivots_src[(cad, "h alpha theta")] = ctrl

vl.update()

SPLINE_OX, SPLINE_OZ = 62.58781342006688, 69.71182170125783
SPLINE_CX, SPLINE_CZ = 50.08774121717073, 81.21184816811960
for cad in ("FL", "FR", "RL", "RR"):
    pr = find_obj_by_base(f"REFINED | {cad} | primary")
    inp = find_obj_by_base(f"REFINED | {cad} | input")
    rod = find_obj_by_base(f"REFINED | {cad} | rod")
    ft = find_obj_by_base(f"REFINED | {cad} | foot")
    leg_pivots_src[(cad, "primary")] = pr
    leg_pivots_src[(cad, "input")] = inp
    leg_pivots_src[(cad, "rod")] = rod
    leg_pivots_src[(cad, "foot")] = ft
    if variant_tag != "berkowitz":
        for o in (pr, inp, rod, ft):
            o.animation_data_clear()
        pr.location = (SPLINE_OX, float(pr.location.y), SPLINE_OZ)
        inp.location = (SPLINE_CX, float(inp.location.y), SPLINE_CZ)
        _, _, _, _, old_beta0, old_phi0 = solve_v2_at(SPLINE_OX, SPLINE_OZ, SPLINE_CX, SPLINE_CZ, V2_A0, V2_OLD_T0)
        dx, dz, px, pz, beta, phi = solve_v2_at(SPLINE_OX, SPLINE_OZ, SPLINE_CX, SPLINE_CZ, V2_A0, V2_T0)

        pr.rotation_euler = (0.0, 0.0, 0.0)
        inp.rotation_euler = (0.0, -wrap_pi(V2_T0 - V2_OLD_T0), 0)
        rod.location = (px, float(rod.location.y), pz)
        rod.rotation_euler = (0.0, -wrap_pi(phi - old_phi0), 0.0)
        ft.location = (dx, float(ft.location.y), dz)
        ft.rotation_euler = (0.0, -wrap_pi(beta - old_beta0), 0.0)
    for o in (pr, inp, rod, ft):
        o.update_tag()

vl.update()
dg = bpy.context.evaluated_depsgraph_get()

DETACHED_BASES = {
    "CARAPACE | Front helmet - extracted 014",
    "CARAPACE | Front helmet - extracted 014.001",
    "REFERENCE | FR outer boot - before clean rebuild",
    "STRUCTURAL | Battery bracket - Front paired",
    "STRUCTURAL | Battery bracket - Rear paired",
    "Face.Rail.L",
    "Face.Rail.R",
    "Face.Rail.L.001",
    "Face.Rail.R.001",
    "STRUCTURAL | Rear panel brace - Right",
    "_bezel_closefit",
    "CARAPACE | Rear helmet - extracted 014",
    "CARAPACE | Rear helmet - extracted 014.002",
    "Crown.Center",
    "Crown.Center.001",
    "Anker Slim",
    "front mask shell",
    "front mask - Chin",
    "TESTS | B0066 - adjacent circuit reference",
    "REFERENCE | LCD default face - centered preview",
    "REFERENCE | LCD default face - centered preview | Concept fit",
    "Active_area_22p695x42p72",
    "Concept LCD | Active_area_22p695x42p72",
    "Concept LCD | Viewing_window_23p695x43p72",
    "Concept LCD | Glass_border",
    "Concept LCD | LCD_package_base_representative_25p8x49p72",
}
for side in ("Left", "Right"):
    for end in ("front", "rear"):
        DETACHED_BASES.add(f"STRUCTURAL | Battery clip - {side} {end} - underside mount")

EXCLUDED_COL_TOKENS = (
    "BACKUP",
    "HUNYUAN 3D 2.1 | Full Robot",
    "CONCEPT_REAR",
    "CONCEPT_ART",
    "TOOLS - Required dependencies",
    "TRAINING |",
    "RECOVERY |",
    "REF |",
)

HORNS_BASE = {
    "TESTS | Part_001_9g": "FL",
    "TESTS | FR - Part_001_9g": "FR",
    "TESTS | RL - Part_001_9g": "RL",
    "TESTS | RR - Part_001_9g": "RR",
}

SHELL_COL_TOKENS = (
    "CS5 | Crimson Scout Shell",
    "Earlier 02 Arch Rails",
    "ROBOT - Shell",
    "CARAPACE | Fitted extracted plates",
    "HUNYUAN 3D 2.1 | Generated Cowl",
)

SHELL_NAME_PREFIXES = (
    "01 •", "02 •", "03 •", "04 •", "05 •", "06 •", "07 •", "07 |",
    "08 •", "08e •", "08f •", "08g •", "09 •", "09a •", "09b •", "09c •", "09d •",
    "10 •", "14 •", "HYB_", "LCD | Faceted visor bezel", "Forked visor cowl",
    "SCALE ASSEMBLY • Crimson Scout", "MOVE FRONT MASK",
    "D | USB-C service door", "D | USB-C rear panel",
    "MASK |", "CARAPACE |", "Temple.", "Side.Guard.", "Cheek.Fang.", "Chin.",
)

def material_has_image_tex(mat) -> bool:
    if mat is None or not mat.use_nodes or not mat.node_tree:
        return False
    pnode = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if pnode is None or not pnode.inputs["Base Color"].is_linked:
        return False
    return any(n.type == "TEX_IMAGE" and getattr(n, "image", None) is not None for n in mat.node_tree.nodes)

def is_exterior_shell_obj(obj) -> bool:
    bname = strip_dup(obj.name)
    if bname.startswith("STRUCTURAL |"):
        return False
    if bname.startswith("REFERENCE | Rocker switch"):
        return False
    for c in obj.users_collection:
        if any(tok in c.name for tok in SHELL_COL_TOKENS):
            return True
    if bname.startswith(SHELL_NAME_PREFIXES):
        return True
    if bname.startswith("Carapace - ") and "Side Protector" in bname:
        return True
    return False

M_CAD_TO_BL = mathutils.Matrix((
    ( 0.0,    0.001, 0.0,   0.0),
    (-0.001,  0.0,   0.0,   0.0),
    ( 0.0,    0.0,   0.001, 0.0),
    ( 0.0,    0.0,   0.0,   1.0),
))

def cad_pt_to_bl_m(pt_mm) -> mathutils.Vector:
    return mathutils.Vector((float(pt_mm[1]) * 1e-3, -float(pt_mm[0]) * 1e-3, float(pt_mm[2]) * 1e-3))

exp_sc = bpy.data.scenes.new("V2_Studio_Export")
exp_col = exp_sc.collection

def make_empty(name: str, loc_bl, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.empty_display_size = 0.01
    e.location = loc_bl
    if parent is not None:
        e.parent = parent
    exp_col.objects.link(e)
    return e

ROOT_LOC_BL = (
    mathutils.Vector((0.0, -0.0034836269915103912, -0.006422))
    if variant_tag == "berkowitz"
    else mathutils.Vector((0.0, -0.0034836269915103912, -0.01415259763598442))
)
robot_root = make_empty("RobotRoot", ROOT_LOC_BL, None)

pivot_nodes = {"RobotRoot": (robot_root, mathutils.Vector((0.0, 0.0, 0.0)))}
leg_roles = {
    "h alpha theta": "Shoulder",
    "mechanism frame": "Shoulder",
    "mount frame": "Shoulder",
    "primary": "Primary",
    "input": "Input",
    "rod": "Rod",
    "foot": "Foot",
}

for cad in ("FL", "FR", "RL", "RR"):
    sh_cad = leg_pivots_src[(cad, "h alpha theta")].evaluated_get(dg).matrix_world.translation.copy()
    sh_bl = cad_pt_to_bl_m(sh_cad)
    sh_empty = make_empty(f"{cad}_Shoulder", sh_bl, robot_root)
    pivot_nodes[f"{cad}_Shoulder"] = (sh_empty, sh_cad)

    for src_role, dst_suffix in (("primary", "Primary"), ("input", "Input"), ("rod", "Rod"), ("foot", "Foot")):
        p_cad = leg_pivots_src[(cad, src_role)].evaluated_get(dg).matrix_world.translation.copy()
        rel_bl = cad_pt_to_bl_m(p_cad - sh_cad)
        p_empty = make_empty(f"{cad}_{dst_suffix}", rel_bl, sh_empty)
        pivot_nodes[f"{cad}_{dst_suffix}"] = (p_empty, p_cad)

mat_cache = {}
solid_counter = 0
tex_counter = 0

def bake_mix_rgb_image(name_tag: str, src_img, color1, color2) -> bpy.types.Image:
    w, h = int(src_img.size[0]), int(src_img.size[1])
    src_px = list(src_img.pixels[:])
    out_px = [1.0] * (w * h * 4)
    c1r, c1g, c1b = float(color1[0]), float(color1[1]), float(color1[2])
    c2r, c2g, c2b = float(color2[0]), float(color2[1]), float(color2[2])
    for i in range(0, w * h * 4, 4):
        fac = max(0.0, min(1.0, 0.2126 * src_px[i] + 0.7152 * src_px[i + 1] + 0.0722 * src_px[i + 2]))
        inv = 1.0 - fac
        out_px[i] = c1r * inv + c2r * fac
        out_px[i + 1] = c1g * inv + c2g * fac
        out_px[i + 2] = c1b * inv + c2b * fac
        out_px[i + 3] = 1.0

    baked = bpy.data.images.new(name=f"Baked_{name_tag}", width=w, height=h, alpha=False, float_buffer=False)
    baked.colorspace_settings.name = "sRGB"
    baked.pixels[:] = out_px
    tmp_png = Path(tempfile.gettempdir()) / f"ainekio_v2_baked_{name_tag}_{os.getpid()}.png"
    baked.filepath_raw = str(tmp_png)
    baked.file_format = "PNG"
    baked.save()
    baked.pack()
    tmp_png.unlink(missing_ok=True)
    return baked

def make_solid_pbr(col, metal: float, rough: float) -> bpy.types.Material:
    global solid_counter
    m = bpy.data.materials.new(name=f"Mat_Solid_{solid_counter:03d}")
    solid_counter += 1
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (float(col[0]), float(col[1]), float(col[2]), 1.0)
    bsdf.inputs["Metallic"].default_value = float(metal)
    bsdf.inputs["Roughness"].default_value = float(rough)
    m.diffuse_color = (float(col[0]), float(col[1]), float(col[2]), 1.0)
    m.metallic = float(metal)
    m.roughness = float(rough)
    return m

def get_fallback_material(obj) -> bpy.types.Material:
    nm = strip_dup(obj.name)
    oc = tuple(round(float(x), 3) for x in obj.color[:3])
    if "Horn_" in nm:
        role_key, spec = "__fallback_horn__", ([0.16, 0.18, 0.20], 0.20, 0.42)
    elif oc == (0.42, 0.46, 0.5) or any(k in nm for k in ("Bearing", "Shim", "Washer", "M3x6", "screw")):
        role_key, spec = "__fallback_steel__", ([0.45, 0.49, 0.53], 0.72, 0.30)
    elif nm.startswith("STRUCTURAL |"):
        role_key, spec = "__fallback_structural_charcoal__", ([0.075, 0.085, 0.105], 0.05, 0.52)
    elif oc != (1.0, 1.0, 1.0):
        role_key, spec = f"__fallback_objcol_{oc[0]:.3f}_{oc[1]:.3f}_{oc[2]:.3f}__", ([oc[0], oc[1], oc[2]], 0.08, 0.45)
    else:
        role_key, spec = "__fallback_dark_graphite__", ([0.20, 0.22, 0.24], 0.10, 0.45)
    if role_key not in mat_cache:
        mat_cache[role_key] = make_solid_pbr(*spec)
    return mat_cache[role_key]

def get_export_material(src_mat, owner_obj=None) -> bpy.types.Material:
    global tex_counter
    if src_mat is None:
        return get_fallback_material(owner_obj) if owner_obj is not None else make_solid_pbr([0.20, 0.22, 0.24], 0.10, 0.45)

    base_mat_name = strip_dup(src_mat.name)
    key = f"mat::{src_mat.name}"
    if key in mat_cache:
        return mat_cache[key]

    if material_has_image_tex(src_mat):
        tex_counter += 1
        m = bpy.data.materials.new(name=f"Mat_Tex_{tex_counter:03d}")
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out_n = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])

        src_pnode = next(n for n in src_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        bsdf.inputs["Metallic"].default_value = float(src_pnode.inputs["Metallic"].default_value)
        bsdf.inputs["Roughness"].default_value = float(src_pnode.inputs["Roughness"].default_value)
        bsdf.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)

        from_node = src_pnode.inputs["Base Color"].links[0].from_node
        baked_img = None
        if from_node.type == "MIX_RGB":
            fac_inp = from_node.inputs["Factor"]
            c1 = from_node.inputs["Color1"].default_value
            c2 = from_node.inputs["Color2"].default_value
            tex_n = fac_inp.links[0].from_node if (fac_inp.is_linked and fac_inp.links[0].from_node.type == "TEX_IMAGE") else None
            if tex_n is not None and tex_n.image is not None:
                baked_img = bake_mix_rgb_image(f"tex_{tex_counter:03d}", tex_n.image, c1, c2)
        if baked_img is None:
            src_tex = next(n for n in src_mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image is not None)
            if not src_tex.image.packed_file and src_tex.image.filepath:
                try:
                    src_tex.image.pack()
                except RuntimeError:
                    pass
            baked_img = src_tex.image

        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = baked_img
        nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
        mat_cache[key] = m
        return m

    diff = [float(c) for c in src_mat.diffuse_color[:3]]
    col = list(diff)
    metal = float(src_mat.metallic)
    rough = float(src_mat.roughness)

    if src_mat.use_nodes and src_mat.node_tree:
        pnode = next((n for n in src_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if pnode is not None:
            bc = [float(c) for c in pnode.inputs["Base Color"].default_value[:3]]
            p_metal = float(pnode.inputs["Metallic"].default_value)
            p_rough = float(pnode.inputs["Roughness"].default_value)
            bc_is_default_grey = all(abs(c - 0.8) < 0.015 for c in bc)
            bc_is_step_white = all(abs(c - 1.0) < 0.015 for c in bc) and "255,255,255" not in src_mat.name
            diff_differs = sum(abs(bc[i] - diff[i]) for i in range(3)) > 0.05

            if (bc_is_default_grey or bc_is_step_white or base_mat_name == "STEP_393939") and diff_differs:
                col = list(diff)
                if src_mat.name.startswith("STEP_FFFFFF.006"):
                    metal, rough = 0.25, 0.32
                elif base_mat_name == "STEP_FFFFFF":
                    metal, rough = 0.08, 0.42
                elif base_mat_name == "STEP_393939":
                    metal, rough = 0.05, 0.45
                elif max(col) < 0.012:
                    col = [0.024, 0.026, 0.030]
                    metal, rough = 0.12, 0.40
                else:
                    metal, rough = 0.10, 0.44
            else:
                col = bc
                metal = p_metal
                rough = p_rough
                if base_mat_name.endswith(".002") and metal >= 0.99 and rough >= 0.99:
                    metal, rough = 0.15, 0.45

    m = make_solid_pbr(col, metal, rough)
    mat_cache[key] = m
    return m

def classify_v2_mesh(obj):
    bname = strip_dup(obj.name)
    if bname in HORNS_BASE:
        cad = HORNS_BASE[bname]
        return f"Int_{cad}_Shoulder", f"{cad}_Shoulder"
    if any(c.name.startswith("BOOT |") for c in obj.users_collection):
        return "Int_FR_Foot", "FR_Foot"

    cur = obj
    while cur is not None:
        parts = strip_dup(cur.name).split(" | ")
        if len(parts) == 3 and parts[0] == "REFINED" and parts[2] in leg_roles:
            cad = parts[1]
            role = leg_roles[parts[2]]
            prefix = "Ext" if (role == "Shoulder" and is_exterior_shell_obj(obj)) else "Int"
            return f"{prefix}_{cad}_{role}", f"{cad}_{role}"
        cur = cur.parent

    has_tex = any(material_has_image_tex(ms.material) for ms in obj.material_slots if ms.material)
    if is_exterior_shell_obj(obj):
        if has_tex:
            return "Ext_Tex_RobotRoot_01", "RobotRoot"
        if any(bname.startswith(p) for p in ("14 •", "LCD | Faceted", "Forked visor", "09 •", "10 •", "MOVE FRONT", "MASK |", "Temple.", "Side.Guard.", "Cheek.Fang.", "Chin.")):
            return "Ext_VisorMask", "RobotRoot"
        if any(bname.startswith(p) for p in ("07 •", "07 |", "08 •", "08e •", "08f •", "08g •", "D | USB-C", "CARAPACE | Rear helmet")):
            return "Ext_TailAssembly", "RobotRoot"
        if ("HYB_03" in bname and "•_L" in bname) or "• L" in bname or bname.endswith("- Left"):
            return "Ext_FlankLeft", "RobotRoot"
        if ("HYB_03" in bname and "•_R" in bname) or "• R" in bname or bname.endswith("- Right"):
            return "Ext_FlankRight", "RobotRoot"
        return "Ext_DorsalShell", "RobotRoot"

    # Modular interior sub-assemblies for clean Exploded View inspection
    if bname.startswith("OPi 3W |") or "Orange Pi" in bname:
        return "Int_OrangePi3W", "RobotRoot"
    if bname.startswith("D |") or re.match(r"^J\d{3}\b", bname) or "Board -" in bname or "CD74HC4067" in bname or "Purple_PCB" in bname:
        return "Int_ComputeCarrier", "RobotRoot"
    if bname.startswith("PC |") or "Battery" in bname or "keeper" in bname.lower() or "Rocker switch" in bname:
        return "Int_PowerSpine", "RobotRoot"
    return "Int_RobotRoot", "RobotRoot"

buckets = {}
kept_parts = 0
total_raw_tris = 0

for obj in sorted(sc.objects, key=lambda x: x.name):
    bname = strip_dup(obj.name)
    if obj.type not in ("MESH", "FONT") or not obj.visible_get(view_layer=vl) or obj.hide_render:
        continue
    if any(any(tok in c.name for tok in EXCLUDED_COL_TOKENS) for c in obj.users_collection):
        continue
    if bname in DETACHED_BASES or bname.startswith(("ORIG_", "PRE_", "BACKUP", "HY21_", "FIT REF")):
        continue
    if ("Radxa" in bname and variant_tag != "berkowitz") or "PCA9685 - 1x6" in bname or "Torsion Spring" in bname:
        continue

    ev = obj.evaluated_get(dg)
    bbox_pts = [ev.matrix_world @ mathutils.Vector(c) for c in ev.bound_box]
    cx = 0.5 * (min(p.x for p in bbox_pts) + max(p.x for p in bbox_pts))
    cy = 0.5 * (min(p.y for p in bbox_pts) + max(p.y for p in bbox_pts))
    cz = 0.5 * (min(p.z for p in bbox_pts) + max(p.z for p in bbox_pts))
    if abs(cx) > 155.0 or abs(cy) > 105.0 or cz < -20.0 or cz > 165.0:
        continue

    group_name, pivot_key = classify_v2_mesh(obj)
    _, pivot_cad_mm = pivot_nodes[pivot_key]

    tmp_mesh = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    if tmp_mesh is None or len(tmp_mesh.polygons) == 0:
        if tmp_mesh is not None:
            bpy.data.meshes.remove(tmp_mesh)
        continue

    T_shift = mathutils.Matrix.Translation(-pivot_cad_mm)
    M_full = M_CAD_TO_BL @ T_shift @ ev.matrix_world
    tmp_mesh.transform(M_full)
    if M_full.determinant() < 0:
        tmp_mesh.flip_normals()

    poly_cnt = len(tmp_mesh.polygons)
    if poly_cnt > 25000 and not group_name.startswith("Ext_"):
        bm_dec = bmesh.new()
        bm_dec.from_mesh(tmp_mesh)
        dist_m = 0.00055 if poly_cnt > 200000 else 0.00028
        bmesh.ops.remove_doubles(bm_dec, verts=bm_dec.verts[:], dist=dist_m)
        bm_dec.to_mesh(tmp_mesh)
        bm_dec.free()
        tmp_mesh.update()

    orig_slots = [ms.material for ms in obj.material_slots]
    mapped_mats = (
        [get_export_material(sm, obj) for sm in orig_slots]
        if orig_slots
        else [get_export_material(obj.active_material, obj)]
    )

    buckets.setdefault(group_name, {"pivot_key": pivot_key, "parts": []})["parts"].append((obj.name, tmp_mesh, mapped_mats))
    kept_parts += 1

total_tris = 0
for group_name, info in sorted(buckets.items()):
    parent_obj, _ = pivot_nodes[info["pivot_key"]]
    bm_merged = bmesh.new()
    bm_merged.loops.layers.uv.new("UVMap")
    group_mats = []
    mat_to_slot = {}

    for orig_name, mdata, part_mats in info["parts"]:
        slot_remap = {}
        for i, emat in enumerate(part_mats):
            if emat.name not in mat_to_slot:
                mat_to_slot[emat.name] = len(group_mats)
                group_mats.append(emat)
            slot_remap[i] = mat_to_slot[emat.name]

        bm_part = bmesh.new()
        bm_part.from_mesh(mdata)
        uv_src = bm_part.loops.layers.uv.active
        if uv_src is None:
            uv_src = bm_part.loops.layers.uv.new("UVMap")
        elif uv_src.name != "UVMap":
            uv_dst = bm_part.loops.layers.uv.new("UVMap")
            for f in bm_part.faces:
                for l in f.loops:
                    l[uv_dst].uv = l[uv_src].uv
        for f in bm_part.faces:
            f.material_index = slot_remap.get(f.material_index, 0)

        tmp_part_mesh = bpy.data.meshes.new("_v2_xfer")
        for gm in group_mats:
            tmp_part_mesh.materials.append(gm)
        bm_part.to_mesh(tmp_part_mesh)
        bm_part.free()
        bm_merged.from_mesh(tmp_part_mesh)
        bpy.data.meshes.remove(tmp_part_mesh)
        bpy.data.meshes.remove(mdata)

    if len(bm_merged.faces) == 0:
        bm_merged.free()
        continue
    bmesh.ops.triangulate(bm_merged, faces=bm_merged.faces[:])
    total_tris += len(bm_merged.faces)
    out_mesh = bpy.data.meshes.new(group_name)
    for gm in group_mats:
        out_mesh.materials.append(gm)
    bm_merged.to_mesh(out_mesh)
    bm_merged.free()
    out_mesh.validate()
    out_mesh.update()

    g_obj = bpy.data.objects.new(group_name, out_mesh)
    g_obj.parent = parent_obj
    exp_col.objects.link(g_obj)

# Live ST7789 320x170 face display quad (Int_Tex_RobotRoot_00 / Mat_Tex_000)
face_mat = bpy.data.materials.new(name="Mat_Tex_000")
face_mat.use_nodes = True
face_mat.use_backface_culling = False
f_nt = face_mat.node_tree
f_bsdf = next(n for n in f_nt.nodes if n.type == "BSDF_PRINCIPLED")
f_bsdf.inputs["Base Color"].default_value = (0.02, 0.025, 0.035, 1.0)
f_bsdf.inputs["Metallic"].default_value = 0.0
f_bsdf.inputs["Roughness"].default_value = 0.75

lcd_ref = (
    find_obj_by_base("REFERENCE | LCD default face - centered preview | Concept fit")
    if variant_tag == "revd"
    else find_obj_by_base("REFERENCE | LCD default face - centered preview")
)
act_area = find_obj_by_base("Active_area_22p695x42p72") if lcd_ref is None else None
if lcd_ref is not None and len(lcd_ref.data.polygons) > 0:
    ev_lcd = lcd_ref.evaluated_get(dg)
    poly0 = ev_lcd.data.polygons[0]
    wnrm = (ev_lcd.matrix_world.to_3x3() @ poly0.normal).normalized()
    uv_src = ev_lcd.data.uv_layers.active.data
    f_verts_local = []
    f_uvs = {}
    for idx, li in enumerate(poly0.loop_indices):
        vi = ev_lcd.data.loops[li].vertex_index
        wco_mm = (ev_lcd.matrix_world @ ev_lcd.data.vertices[vi].co) + (0.45 * wnrm)
        v_bl = cad_pt_to_bl_m(wco_mm)
        f_verts_local.append(tuple(v_bl))
        f_uvs[idx] = (float(uv_src[li].uv[0]), float(uv_src[li].uv[1]))
    f_faces = [(0, 1, 2), (0, 2, 3)]
elif act_area is not None and len(act_area.data.polygons) > 0:
    ev_act = act_area.evaluated_get(dg)
    rot_a = ev_act.matrix_world.to_3x3()
    front_polys = [p for p in ev_act.data.polygons if (rot_a @ p.normal).normalized().x > 0.5]
    wnrm = (rot_a @ front_polys[0].normal).normalized() if front_polys else mathutils.Vector((0.9511, 0.0, 0.309))
    f_pts = [ev_act.matrix_world @ ev_act.data.vertices[vi].co for p in front_polys for vi in p.vertices]
    y_min, y_max = min(p.y for p in f_pts), max(p.y for p in f_pts)
    z_min, z_max = min(p.z for p in f_pts), max(p.z for p in f_pts)
    top_x = sum(p.x for p in f_pts if p.z > 0.5 * (z_min + z_max)) / max(1, len([p for p in f_pts if p.z > 0.5 * (z_min + z_max)]))
    bot_x = sum(p.x for p in f_pts if p.z <= 0.5 * (z_min + z_max)) / max(1, len([p for p in f_pts if p.z <= 0.5 * (z_min + z_max)]))
    c_bl = [
        mathutils.Vector((bot_x, y_min, z_min)) + 0.40 * wnrm,  # 0: viewer bottom-left
        mathutils.Vector((bot_x, y_max, z_min)) + 0.40 * wnrm,  # 1: viewer bottom-right
        mathutils.Vector((top_x, y_max, z_max)) + 0.40 * wnrm,  # 2: viewer top-right
        mathutils.Vector((top_x, y_min, z_max)) + 0.40 * wnrm,  # 3: viewer top-left
    ]
    f_verts_local = [tuple(cad_pt_to_bl_m(c)) for c in c_bl]
    f_faces = [(0, 1, 2), (0, 2, 3)]
    f_uvs = {
        0: (0.0, 0.0),
        1: (1.0, 0.0),
        2: (1.0, 1.0),
        3: (0.0, 1.0),
    }
else:
    f_verts_local = [
        (-0.02136, -0.10681, 0.06844),
        ( 0.02136, -0.10681, 0.06844),
        ( 0.02136, -0.09758, 0.08917),
        (-0.02136, -0.09758, 0.08917),
    ]
    f_faces = [(0, 1, 2), (0, 2, 3)]
    f_uvs = {
        0: (0.0161, 0.1083),
        1: (0.8933, 0.1083),
        2: (0.8933, 0.9855),
        3: (0.0161, 0.9855),
    }

f_mesh = bpy.data.meshes.new("Int_TexMesh_00")
f_mesh.from_pydata(f_verts_local, [], f_faces)
f_mesh.materials.append(face_mat)
uv_layer = f_mesh.uv_layers.new(name="UVMap")
for poly in f_mesh.polygons:
    for li in poly.loop_indices:
        vi = f_mesh.loops[li].vertex_index
        uv_layer.data[li].uv = f_uvs[vi]
f_mesh.update()
f_obj = bpy.data.objects.new("Int_Tex_RobotRoot_00", f_mesh)
f_obj.parent = robot_root
exp_col.objects.link(f_obj)

for other_sc in list(bpy.data.scenes):
    if other_sc != exp_sc:
        bpy.data.scenes.remove(other_sc)
exp_sc.view_layers[0].update()

raw_glb_path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(raw_glb_path),
    export_format="GLB",
    export_yup=True,
    export_apply=False,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
)

report_path.write_text(json.dumps({
    "scene": scene_name,
    "variant": variant_tag,
    "parts_count": kept_parts,
    "buckets": sorted(buckets.keys()),
    "total_tris": total_tris,
}, indent=2), encoding="utf-8")
print(f"Exported V2 ({variant_tag}) Studio GLB: {kept_parts} parts across {len(buckets)} buckets, {total_tris:,} tris")
"""


def optimize_glb(raw_glb: Path, out_glb: Path, td_path: Path) -> None:
    webp_glb = td_path / f"{out_glb.stem}-webp.glb"
    subprocess.run([str(GLTF_TRANSFORM), "webp", str(raw_glb), str(webp_glb)], check=True)
    out_glb.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([str(GLTF_TRANSFORM), "meshopt", str(webp_glb), str(out_glb)], check=True)
    mb = out_glb.stat().st_size / (1024 * 1024)
    print(f"  -> Wrote Meshopt-compressed {out_glb} ({mb:.2f} MB)")


def run_blender_job(blend_file: Path, scene: str, code: str, extra_args: list[str], td_path: Path) -> dict:
    script_file = td_path / "job.py"
    script_file.write_text(code, encoding="utf-8")
    res = subprocess.run(
        [
            str(BLENDER_BIN),
            "--background",
            "--python-exit-code",
            "1",
            "-y",
            str(blend_file),
            "-S",
            scene,
            "--python",
            str(script_file),
            "--",
            *extra_args,
        ],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        print("=== BLENDER STDOUT ===\n", res.stdout[-4000:])
        print("=== BLENDER STDERR ===\n", res.stderr[-4000:])
        raise RuntimeError(f"Blender export for '{scene}' failed ({res.returncode})")
    for ln in res.stdout.splitlines():
        if ln.startswith("Exported "):
            print(" ", ln)
    return json.loads(Path(extra_args[-1]).read_text(encoding="utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Export V1, V2 Kanzagroth Rev D, and V2 Berkowitz Studio GLBs")
    parser.add_argument("--blend", type=Path, default=DEFAULT_BLEND, help="Source .blend file path")
    parser.add_argument("--only", choices=["v1", "v2", "berkowitz", "all"], default="all")
    args = parser.parse_args()

    if not args.blend.exists():
        raise FileNotFoundError(f"Missing .blend file: {args.blend}")

    if args.only in ("v1", "all"):
        with tempfile.TemporaryDirectory(prefix="studio-v1-") as td:
            td_p = Path(td)
            raw = td_p / "v1-raw.glb"
            rep = td_p / "v1-report.json"
            print(f"[1/3] Exporting Ainekio V1 from '{args.blend}' (Scene 'v1')...")
            run_blender_job(args.blend, "v1", BLENDER_V1_STUDIO_SCRIPT, [str(raw), str(rep)], td_p)
            optimize_glb(raw, OUT_MODELS_DIR / "ainekio-v1.glb", td_p)

    if args.only in ("v2", "all"):
        with tempfile.TemporaryDirectory(prefix="studio-v2-revd-") as td:
            td_p = Path(td)
            raw = td_p / "v2-revd-raw.glb"
            rep = td_p / "v2-revd-report.json"
            sc_name = "v2 - Kanzagroth - Orange Pi 3W Rev D"
            print(f"[2/3] Exporting Ainekio V2 Kanzagroth Rev D from '{args.blend}' (Scene '{sc_name}')...")
            run_blender_job(
                args.blend,
                sc_name,
                BLENDER_V2_STUDIO_SCRIPT,
                [str(raw), sc_name, "revd", str(rep)],
                td_p,
            )
            optimize_glb(raw, OUT_MODELS_DIR / "ainekio-v2.glb", td_p)

    if args.only in ("berkowitz", "all"):
        with tempfile.TemporaryDirectory(prefix="studio-v2-berk-") as td:
            td_p = Path(td)
            raw = td_p / "v2-berk-raw.glb"
            rep = td_p / "v2-berk-report.json"
            sc_name = "Wireless - Original 55mm Legs"
            print(f"[3/3] Exporting Ainekio V2 Berkowitz from '{args.blend}' (Scene '{sc_name}')...")
            run_blender_job(
                args.blend,
                sc_name,
                BLENDER_V2_STUDIO_SCRIPT,
                [str(raw), sc_name, "berkowitz", str(rep)],
                td_p,
            )
            optimize_glb(raw, OUT_MODELS_DIR / "ainekio-v2-berkowitz.glb", td_p)


if __name__ == "__main__":
    main()
