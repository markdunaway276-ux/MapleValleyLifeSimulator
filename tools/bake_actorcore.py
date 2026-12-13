"""
Bake Reallusion ActorCore FBX animations (CC_Base_* 101-bone rig) into Maple Lane's
compact world-space-delta JSON format consumed by src/world/mixamoRetarget.js.

Usage:
  blender --background --python tools/bake_actorcore.py -- <input_fbx_dir> <output_json_dir>
"""

import json
import math
import os
import sys
import bpy
from mathutils import Matrix, Quaternion, Vector

# Mixamo bone name -> ActorCore CC_Base_* bone name.
MIXAMO_TO_ACTORCORE = {
    "Hips": "CC_Base_Hip",
    "Spine": "CC_Base_Waist",
    "Spine1": "CC_Base_Spine01",
    "Spine2": "CC_Base_Spine02",
    "Neck": "CC_Base_NeckTwist01",
    "Head": "CC_Base_Head",
    "LeftShoulder": "CC_Base_L_Clavicle",
    "LeftArm": "CC_Base_L_Upperarm",
    "LeftForeArm": "CC_Base_L_Forearm",
    "LeftHand": "CC_Base_L_Hand",
    "RightShoulder": "CC_Base_R_Clavicle",
    "RightArm": "CC_Base_R_Upperarm",
    "RightForeArm": "CC_Base_R_Forearm",
    "RightHand": "CC_Base_R_Hand",
    "LeftUpLeg": "CC_Base_L_Thigh",
    "LeftLeg": "CC_Base_L_Calf",
    "LeftFoot": "CC_Base_L_Foot",
    "LeftToeBase": "CC_Base_L_ToeBase",
    "RightUpLeg": "CC_Base_R_Thigh",
    "RightLeg": "CC_Base_R_Calf",
    "RightFoot": "CC_Base_R_Foot",
    "RightToeBase": "CC_Base_R_ToeBase",
}

FILE_MAP = {
    "pull-knob-door-f.fbx": "door-pull.json",
    "push-knob-door-f.fbx": "door-push.json",
    "toggle-light-switch-m.fbx": "light-switch.json",
    "grab-tv-remote-m.fbx": "tv-remote.json",
    "kitchen_refrigerator_f.fbx": "fridge.json",
    "kitchen_opendrawer_f.fbx": "drawer.json",
    "eat-one-hand-bites.fbx": "eat-standing.json",
    "eat-at-dinner-table-f.fbx": "eat-table.json",
    "stand-lookarounddrink-f.fbx": "drink-standing.json",
    "desk_drink_m.fbx": "drink-desk.json",
    "drink-beverage-on-sofa-f.fbx": "drink-sofa.json",
    "typing-deliberately-1s.fbx": "typing-start.json",
    "typing-deliberately-2l.fbx": "typing-loop.json",
    "typing-deliberately-3e.fbx": "typing-end.json",
    "04-groundleft-heavylift-toworkbench-r.fbx": "heavy-lift.json",
    "05-lowbend-lifttolowshelf-rh.fbx": "low-lift-shelf.json",
    "15-midheight-tomidshelf-rh.fbx": "mid-shelf.json",
    "17-midheight-tolowshelf-rh.fbx": "low-shelf.json",
    "market_sales_sortout_m.fbx": "market-sort.json",
    "livingroom_dochoresandsquat_f.fbx": "chores-squat.json",
    "room_ironclothes_m.fbx": "iron-clothes.json",
    "fall-reachingout-1s.fbx": "fall-start.json",
    "fall-reachingout-2l.fbx": "fall-loop.json",
    "fall-reachingout-3e.fbx": "fall-end.json",
}

# Blender (X=left, Y=-forward, Z=up) -> Maple Lane / Three.js (X=left, Y=up, Z=+forward).
# Pure +90 deg / -90 deg rotation around X: (x, y, z) -> (x, z, -y), det = +1.
BLENDER_TO_GAME = Matrix((
    (1.0, 0.0, 0.0, 0.0),
    (0.0, 0.0, 1.0, 0.0),
    (0.0, -1.0, 0.0, 0.0),
    (0.0, 0.0, 0.0, 1.0),
))
BLENDER_TO_GAME_3 = BLENDER_TO_GAME.to_3x3()


def to_game_quat(mat4):
    """Convert a 4x4 Blender world matrix into a normalized game-space Quaternion."""
    rot3 = mat4.to_3x3().normalized()
    game_rot = BLENDER_TO_GAME_3 @ rot3
    return game_rot.to_quaternion().normalized()


def to_game_vec(v):
    return Vector((v.x, v.z, -v.y))


def bake_fbx(fbx_path, out_path, target_fps=15.0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx_path)

    arms = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    if not arms:
        raise RuntimeError(f"No armature found in {fbx_path}")
    arm = arms[0]
    act = arm.animation_data.action if arm.animation_data else None
    if not act:
        raise RuntimeError(f"No animation action found in {fbx_path}")

    f_start = int(round(act.frame_range[0]))
    f_end = int(round(act.frame_range[1]))
    src_fps = float(bpy.context.scene.render.fps or 30.0)
    total_src_frames = max(1, f_end - f_start + 1)

    # Sample at ~15 fps (keep short clips like 12-frame ends at full rate).
    step = 2 if total_src_frames > 24 else 1
    sample_frames = list(range(f_start, f_end + 1, step))
    if sample_frames[-1] != f_end:
        sample_frames.append(f_end)
    eff_fps = src_fps / step if len(sample_frames) > 1 else src_fps

    # Compute T-pose reference world rotations in game space.
    # ActorCore ships in a ~30 deg A-pose, so lift arms to horizontal T-pose (+X left, -X right)
    # so the baked deltas match Mixamo's T-pose convention expected by mixamoRetarget.js.
    arm_world = arm.matrix_world.copy()
    rest_world = {}
    rest_head = {}
    rest_tail = {}
    for mx_name, cc_name in MIXAMO_TO_ACTORCORE.items():
        b = arm.data.bones.get(cc_name)
        if not b:
            raise RuntimeError(f"Missing bone {cc_name} in {fbx_path}")
        mw = arm_world @ b.matrix_local
        rest_world[mx_name] = to_game_quat(mw)
        rest_head[mx_name] = to_game_vec(arm_world @ b.head_local)
        rest_tail[mx_name] = to_game_vec(arm_world @ b.tail_local)

    ref_world = dict(rest_world)
    for side, tx in (("Left", 1.0), ("Right", -1.0)):
        t_dir = Vector((tx, 0.0, 0.0))
        for seg in ("Arm", "ForeArm", "Hand"):
            key = side + seg
            seg_dir = (rest_tail[key] - rest_head[key])
            if seg_dir.length > 1e-6:
                seg_dir.normalize()
                if abs(seg_dir.y) > 0.05:
                    r_lift = seg_dir.rotation_difference(t_dir)
                    ref_world[key] = (r_lift @ rest_world[key]).normalized()

    rest_hips_pos = rest_head["Hips"]
    hips_height = max(0.2, rest_hips_pos.y)

    # Bake frames.
    bones_out = {mx: [] for mx in MIXAMO_TO_ACTORCORE}
    hips_out = []
    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()

    x0 = None
    z0 = None
    prev_q = {}

    for f in sample_frames:
        scene.frame_set(f)
        depsgraph.update()
        eval_arm = arm.evaluated_get(depsgraph)
        eval_mw = eval_arm.matrix_world

        for mx_name, cc_name in MIXAMO_TO_ACTORCORE.items():
            pb = eval_arm.pose.bones[cc_name]
            pose_mw = eval_mw @ pb.matrix
            q_pose = to_game_quat(pose_mw)
            # World-space delta D such that D * ref_world == q_pose
            q_delta = (q_pose @ ref_world[mx_name].inverted()).normalized()
            # Keep quaternion hemisphere continuous across frames for smooth SLERP.
            if mx_name in prev_q and prev_q[mx_name].dot(q_delta) < 0.0:
                q_delta = -q_delta
            prev_q[mx_name] = q_delta
            # Three.js Quaternion order is [x, y, z, w].
            bones_out[mx_name].extend([
                round(q_delta.x, 4),
                round(q_delta.y, 4),
                round(q_delta.z, 4),
                round(q_delta.w, 4),
            ])

        pb_hips = eval_arm.pose.bones[MIXAMO_TO_ACTORCORE["Hips"]]
        hips_pos = to_game_vec(eval_mw @ pb_hips.head)
        dx = (hips_pos.x - rest_hips_pos.x) / hips_height
        dy = (hips_pos.y - rest_hips_pos.y) / hips_height
        dz = (hips_pos.z - rest_hips_pos.z) / hips_height
        if x0 is None:
            x0, z0 = dx, dz
        # Remove initial horizontal offset so the action starts in place.
        hips_out.extend([
            round(dx - x0, 4),
            round(dy, 4),
            round(dz - z0, 4),
        ])

    payload = {
        "fps": round(eff_fps, 4),
        "frames": len(sample_frames),
        "bones": bones_out,
        "hips": hips_out,
    }
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    size_kb = os.path.getsize(out_path) / 1024.0
    print(f"Baked {os.path.basename(fbx_path)} -> {os.path.basename(out_path)} "
          f"({len(sample_frames)} frames @ {eff_fps:.1f} fps, {size_kb:.1f} KB)")


def main():
    argv = sys.argv
    if "--" not in argv:
        raise SystemExit("Pass -- <input_fbx_dir> <output_json_dir>")
    args = argv[argv.index("--") + 1:]
    if len(args) < 2:
        raise SystemExit("Pass -- <input_fbx_dir> <output_json_dir>")
    in_dir, out_dir = args[0], args[1]

    baked = 0
    for fbx_name, json_name in FILE_MAP.items():
        src = os.path.join(in_dir, fbx_name)
        if not os.path.exists(src):
            print(f"SKIP missing: {src}")
            continue
        dst = os.path.join(out_dir, json_name)
        bake_fbx(src, dst)
        baked += 1
    print(f"Total baked: {baked}/{len(FILE_MAP)}")


if __name__ == "__main__":
    main()
