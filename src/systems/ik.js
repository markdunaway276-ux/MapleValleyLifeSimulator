import * as THREE from 'three';

/**
 * Two-bone inverse kinematics: bend a chain like shoulder -> elbow -> wrist
 * (or hip -> knee -> ankle) so its end lands on a world point.
 *
 * Works on any three.js Object3D chain where `mid` is a child of `upper` and
 * `end` is a child of `mid` (directly or not). It keeps the chain's current
 * bend plane, so an elbow that already bends down and out keeps doing so;
 * `pole` (a world direction) is only used when the chain is almost straight.
 *
 * `weight` 0..1 blends from the animated pose (0) to the solved pose (1), so
 * callers can ease a reach in and out over an action.
 *
 * Used by the third-person body to reach for door handles and buttons
 * (world/playerRig.js); the foot placement in a later round uses it too.
 */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _t = new THREE.Vector3();
const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _at = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _ba = new THREE.Vector3();
const _axis0 = new THREE.Vector3();
const _axis1 = new THREE.Vector3();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qaInv = new THREE.Quaternion();
const _qbInv = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const _tmp = new THREE.Quaternion();
const _upperStart = new THREE.Quaternion();
const _midStart = new THREE.Quaternion();
const DEFAULT_POLE = new THREE.Vector3(0, -1, 0);

const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const safeAngle = (u, v) => Math.acos(clamp1(u.dot(v)));

/** Local rotation = local * (inverse(global) * worldRotation * global). */
function rotateInWorld(bone, global, globalInv, worldRot) {
  _tmp.copy(globalInv).multiply(worldRot).multiply(global);
  bone.quaternion.multiply(_tmp);
}

/**
 * Solve and apply. Returns false (and changes nothing) when the chain is
 * degenerate or weight is 0. World matrices of the chain are updated after.
 */
export function solveTwoBoneIK(upper, mid, end, target, { weight = 1, pole = DEFAULT_POLE, eps = 0.01 } = {}) {
  const w = Math.max(0, Math.min(1, Number(weight) || 0));
  if (!upper || !mid || !end || !target || w <= 0) return false;
  upper.updateWorldMatrix(true, true);
  upper.getWorldPosition(_a);
  mid.getWorldPosition(_b);
  end.getWorldPosition(_c);
  _t.set(target.x, target.y, target.z);

  const lab = _a.distanceTo(_b);
  const lcb = _b.distanceTo(_c);
  if (lab < 1e-5 || lcb < 1e-5) return false;
  const lat = Math.max(eps, Math.min(_t.distanceTo(_a), lab + lcb - eps));

  _ab.subVectors(_b, _a).normalize();
  _ac.subVectors(_c, _a);
  if (_ac.lengthSq() < 1e-10) return false;
  _ac.normalize();
  _at.subVectors(_t, _a);
  if (_at.lengthSq() < 1e-10) return false;
  _at.normalize();
  _ba.subVectors(_a, _b).normalize();
  _cb.subVectors(_c, _b).normalize();

  // Current and wanted interior angles at the shoulder and the elbow.
  const acAb0 = safeAngle(_ac, _ab);
  const baBc0 = safeAngle(_ba, _cb);
  const acAb1 = Math.acos(clamp1((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat)));
  const baBc1 = Math.acos(clamp1((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb)));

  // Bend axis: the plane the elbow already bends in, or the pole when straight.
  _axis0.crossVectors(_ac, _ab);
  if (_axis0.lengthSq() < 1e-8) _axis0.crossVectors(_ac, pole);
  if (_axis0.lengthSq() < 1e-8) _axis0.crossVectors(_ac, Math.abs(_ac.y) < 0.9 ? THREE.Object3D.DEFAULT_UP : _ab.set(1, 0, 0));
  if (_axis0.lengthSq() < 1e-8) return false;
  _axis0.normalize();
  _upperStart.copy(upper.quaternion);
  _midStart.copy(mid.quaternion);
  upper.getWorldQuaternion(_qa);
  mid.getWorldQuaternion(_qb);
  _qaInv.copy(_qa).invert();
  _qbInv.copy(_qb).invert();

  // 1) Bend: open or close the shoulder and elbow so the wrist sits at the target's distance.
  _r.setFromAxisAngle(_axis0, acAb1 - acAb0);
  rotateInWorld(upper, _qa, _qaInv, _r);
  _r.setFromAxisAngle(_axis0, baBc1 - baBc0);
  rotateInWorld(mid, _qb, _qbInv, _r);
  upper.updateWorldMatrix(false, true);

  // 2) Swing: turn the whole arm about the shoulder so the wrist line points at the target.
  end.getWorldPosition(_c);
  _ac.subVectors(_c, _a);
  if (_ac.lengthSq() > 1e-10) {
    _ac.normalize();
    _axis1.crossVectors(_ac, _at);
    if (_axis1.lengthSq() > 1e-12) {
      _axis1.normalize();
      upper.getWorldQuaternion(_qa);
      _qaInv.copy(_qa).invert();
      _r.setFromAxisAngle(_axis1, safeAngle(_ac, _at));
      rotateInWorld(upper, _qa, _qaInv, _r);
    }
  }

  if (w < 1) {
    upper.quaternion.copy(_upperStart.slerp(upper.quaternion, w));
    mid.quaternion.copy(_midStart.slerp(mid.quaternion, w));
  }
  upper.updateWorldMatrix(false, true);
  return true;
}

/**
 * 0..1 weight for an action that reaches out and comes back. `window` is
 * [start, fullFrom, fullTo, end] as fractions of the action (0..1): the reach
 * eases in from start to fullFrom, holds, then eases out by end.
 */
export function reachEnvelope(t, window) {
  if (!window || window.length < 4) return 0;
  const [s, f0, f1, e] = window;
  if (!(t > s) || !(t < e)) return 0;
  const ease = (u) => u * u * (3 - 2 * u);
  if (t < f0) return ease((t - s) / Math.max(1e-6, f0 - s));
  if (t <= f1) return 1;
  return ease((e - t) / Math.max(1e-6, e - f1));
}
