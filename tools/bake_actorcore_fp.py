"""
Bake camera-space first-person hand & finger motion tracks from Reallusion ActorCore FBX
animations into compact JSON files under assets/characters/fp-actions/.

Each output JSON stores:
  - fps, frames, both (whether left hand is actively used)
  - R, L: flat arrays of [px, py, pz, rx, ry, rz] per frame in playerActions.js camera space
  - dip: camera vertical dip (m) per frame
  - fR, fL: flat arrays of [index, middle, ring, pinky, thumb] finger curls (0..1) per frame

Usage:
  blender --background --python tools/bake_actorcore_fp.py -- <input_fbx_dir> <output_json_dir>
"""

import json
import math
import os
import sys
import bpy
from mathutils import Euler, Matrix, Vector

FP_CLIPS = {
    "pull-knob-door-f.fbx": ("door-pull.json", False),
    "push-knob-door-f.fbx": ("door-push.json", False),
    "toggle-light-switch-m.fbx": ("light-switch.json", False),
    "grab-tv-remote-m.fbx": ("tv-remote.json", False),
    "kitchen_refrigerator_f.fbx": ("fridge.json", False),
    "kitchen_opendrawer_f.fbx": ("drawer.json", False),
    "eat-one-hand-bites.fbx": ("eat-standing.json", False),
    "stand-lookarounddrink-f.fbx": ("drink-standing.json", False),
    "04-groundleft-heavylift-toworkbench-r.fbx": ("heavy-lift.json", True),
    "05-lowbend-lifttolowshelf-rh.fbx": ("low-lift-shelf.json", True),
    "15-midheight-tomidshelf-rh.fbx": ("mid-shelf.json", True),
    "17-midheight-tolowshelf-rh.fbx": ("low-shelf.json", True),
    "market_sales_sortout_m.fbx": ("market-sort.json", True),
    "room_ironclothes_m.fbx": ("iron-clothes.json", True),
    "livingroom_dochoresandsquat_f.fbx": ("chores-squat.json", True),
    "typing-deliberately-2l.fbx": ("typing-loop.json", True),
}

# Blender (X=left, Y=-forward, Z=up) -> FP camera space (X=right, Y=up, Z=-forward).
# det = +1 (pure right-handed rotation).
BLENDER_TO_CAM_3 = Matrix((
    (-1.0, 0.0, 0.0),
    (0.0, 0.0, 1.0),
    (0.0, 1.0, 0.0),
))


def to_cam_vec(v):
    return Vector((-v.x, v.z, v.y))


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def finger_curls(eval_arm, eval_mw, side):
    """Estimate 0..1 curl for [index, middle, ring, pinky, thumb] from ActorCore finger bones."""
    p = f"CC_Base_{side}_"
    hand = eval_arm.pose.bones.get(p + "Hand")
    if not hand:
        return [0.25, 0.28, 0.30, 0.34, 0.20]
    h_head = eval_mw @ hand.head
    h_tail = eval_mw @ hand.tail
    palm_dir = (h_tail - h_head)
    if palm_dir.length < 1e-5:
        return [0.25, 0.28, 0.30, 0.34, 0.20]
    palm_dir.normalize()

    def curl_for(prefix, max_rad=2.2):
        b1 = eval_arm.pose.bones.get(p + prefix + "1")
        b2 = eval_arm.pose.bones.get(p + prefix + "2")
        b3 = eval_arm.pose.bones.get(p + prefix + "3")
        if not (b1 and b2):
            return 0.25
        v1 = (eval_mw @ b1.tail) - (eval_mw @ b1.head)
        v2 = (eval_mw @ b2.tail) - (eval_mw @ b2.head)
        if v1.length < 1e-5 or v2.length < 1e-5:
            return 0.25
        v1.normalize()
        v2.normalize()
        ang = v1.angle(v2)
        if b3:
            v3 = (eval_mw @ b3.tail) - (eval_mw @ b3.head)
            if v3.length > 1e-5:
                v3.normalize()
                ang += v2.angle(v3)
        return round(clamp(ang / max_rad, 0.02, 0.98), 3)

    return [
        curl_for("Index"),
        curl_for("Mid"),
        curl_for("Ring"),
        curl_for("Pinky"),
        curl_for("Thumb", max_rad=1.5),
    ]


def hand_euler_cam(eval_arm, eval_mw, side):
    """Compute a compact wrist rotation [rx, ry, rz] in FP camera space relative to neutral palm-forward."""
    pb = eval_arm.pose.bones.get(f"CC_Base_{side}_Hand")
    if not pb:
        return [0.0, 0.0, 0.0]
    # Hand forward axis in Blender bone space is +Y (head -> tail).
    rot3 = (eval_mw @ pb.matrix).to_3x3().normalized()
    cam_rot = BLENDER_TO_CAM_3 @ rot3
    # In fp-hands.js, neutral hand has fingers along -Z, palm down (-Y), back of hand +Y.
    # Extract small pitch/yaw/roll from the hand forward vector and palm roll.
    fwd = (cam_rot @ Vector((0.0, 1.0, 0.0))).normalized()
    up_hint = (cam_rot @ Vector((0.0, 0.0, 1.0))).normalized()
    pitch = clamp(math.asin(clamp(fwd.y, -0.95, 0.95)), -1.1, 1.1)
    yaw = clamp(math.atan2(-fwd.x, max(0.15, -fwd.z)), -0.9, 0.9)
    roll = clamp(math.atan2(up_hint.x, max(0.15, abs(up_hint.y))), -1.1, 1.1)
    if side == "L":
        roll = -roll
    return [round(pitch * 0.65, 3), round(yaw * 0.55, 3), round(roll * 0.65, 3)]


def bake_fp(fbx_path, out_path, both=False, max_samples=32):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=fbx_path)

    arms = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    if not arms:
        raise RuntimeError(f"No armature in {fbx_path}")
    arm = arms[0]
    act = arm.animation_data.action if arm.animation_data else None
    if not act:
        raise RuntimeError(f"No action in {fbx_path}")

    f_start = int(round(act.frame_range[0]))
    f_end = int(round(act.frame_range[1]))
    src_fps = float(bpy.context.scene.render.fps or 30.0)

    arm_world = arm.matrix_world.copy()
    rest_head_z = (arm_world @ arm.data.bones["CC_Base_Head"].head_local).z + 0.06

    scene = bpy.context.scene
    depsgraph = bpy.context.evaluated_depsgraph_get()

    # Pass 1: sample every 2nd frame to locate the active hand-forward window.
    raw = []
    step_scan = max(1, (f_end - f_start) // 120)
    for f in range(f_start, f_end + 1, step_scan):
        scene.frame_set(f)
        depsgraph.update()
        ev = arm.evaluated_get(depsgraph)
        mw = ev.matrix_world
        hips = mw @ ev.pose.bones["CC_Base_Hip"].head
        head = mw @ ev.pose.bones["CC_Base_Head"].head
        eye = Vector((hips.x, hips.y, head.z + 0.06))
        pR = to_cam_vec((mw @ ev.pose.bones["CC_Base_R_Hand"].head) - eye)
        pL = to_cam_vec((mw @ ev.pose.bones["CC_Base_L_Hand"].head) - eye)
        # Activity score: how far forward (-z) and raised (y) the active hand(s) are.
        score_r = (-pR.z) + max(0.0, pR.y + 0.55)
        score_l = (-pL.z) + max(0.0, pL.y + 0.55)
        score = max(score_r, score_l) if both else score_r
        raw.append((f, score))

    peak = max(s for _, s in raw)
    lo_thresh = peak * 0.42
    active_idx = [i for i, (_, s) in enumerate(raw) if s >= lo_thresh]
    if active_idx:
        i0 = max(0, active_idx[0] - 2)
        i1 = min(len(raw) - 1, active_idx[-1] + 2)
        win_start, win_end = raw[i0][0], raw[i1][0]
    else:
        win_start, win_end = f_start, f_end

    if win_end - win_start < 10:
        win_start, win_end = f_start, f_end

    # Pass 2: sample up to `max_samples` evenly across the active window.
    n = min(max_samples, max(12, (win_end - win_start) // 2 + 1))
    sample_frames = [
        int(round(win_start + (win_end - win_start) * (i / max(1, n - 1))))
        for i in range(n)
    ]

    R_out, L_out, dip_out, fR_out, fL_out = [], [], [], [], []
    for f in sample_frames:
        scene.frame_set(f)
        depsgraph.update()
        ev = arm.evaluated_get(depsgraph)
        mw = ev.matrix_world
        hips = mw @ ev.pose.bones["CC_Base_Hip"].head
        head = mw @ ev.pose.bones["CC_Base_Head"].head
        eye = Vector((hips.x, hips.y, head.z + 0.06))

        pR = to_cam_vec((mw @ ev.pose.bones["CC_Base_R_Hand"].head) - eye)
        pL = to_cam_vec((mw @ ev.pose.bones["CC_Base_L_Hand"].head) - eye)

        # Frame smoothly into comfortable FP viewport bounds (matching playerActions.js scale).
        def frame_hand(p, is_right):
            x = clamp(p.x * 0.85, -0.02 if is_right else -0.36, 0.36 if is_right else 0.02)
            # Lift slightly so chest-height mocap stays visible in the lower-middle of the 60-deg FOV.
            y = clamp(p.y * 0.78 + 0.06, -0.54, -0.05)
            z = clamp(p.z * 0.92 - 0.14, -0.68, -0.22)
            return [round(x, 3), round(y, 3), round(z, 3)]

        rR = hand_euler_cam(ev, mw, "R")
        rL = hand_euler_cam(ev, mw, "L")
        R_out.extend(frame_hand(pR, True) + rR)
        L_out.extend(frame_hand(pL, False) + rL)

        dip = clamp((head.z + 0.06 - rest_head_z) * 0.55, -0.36, 0.06)
        dip_out.append(round(dip, 3))
        fR_out.extend(finger_curls(ev, mw, "R"))
        fL_out.extend(finger_curls(ev, mw, "L"))

    dur_sec = max(0.45, (win_end - win_start) / src_fps)
    eff_fps = (n - 1) / dur_sec if n > 1 else 15.0
    payload = {
        "fps": round(eff_fps, 3),
        "frames": n,
        "both": both,
        "R": R_out,
        "L": L_out,
        "dip": dip_out,
        "fR": fR_out,
        "fL": fL_out,
    }
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, separators=(",", ":"))
    kb = os.path.getsize(out_path) / 1024.0
    print(f"FP baked {os.path.basename(fbx_path)} -> {os.path.basename(out_path)} "
          f"({n} frames, win {win_start}..{win_end}, {kb:.1f} KB)")


def main():
    argv = sys.argv
    args = argv[argv.index("--") + 1:]
    in_dir, out_dir = args[0], args[1]
    count = 0
    for fbx_name, (json_name, both) in FP_CLIPS.items():
        src = os.path.join(in_dir, fbx_name)
        if not os.path.exists(src):
            print(f"SKIP missing: {src}")
            continue
        bake_fp(src, os.path.join(out_dir, json_name), both=both)
        count += 1
    print(f"Total FP baked: {count}/{len(FP_CLIPS)}")


if __name__ == "__main__":
    main()
