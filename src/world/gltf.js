import * as THREE from 'three';
import { worldAssets } from './assetLoading.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Shared GLTFLoader instance for world models and characters.
 * Avoids spinning up a separate GLTFLoader per building or character file.
 */
let sharedLoader = null;

export function getGltfLoader() {
  if (!sharedLoader) sharedLoader = new GLTFLoader(worldAssets);
  return sharedLoader;
}

const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'bumpMap'];

/**
 * Sharpen every texture in a loaded GLB/glTF scene with high anisotropic
 * filtering so downloaded props, buildings, vehicles and furniture stay crisp
 * at oblique angles instead of smearing into a low-anisotropy blur.
 */
export function sharpenGltfTextures(gltf, anisotropy = 16) {
  const root = gltf && gltf.scene ? gltf.scene : gltf;
  if (!root || typeof root.traverse !== 'function') return gltf;
  root.traverse((obj) => {
    if (!obj || !obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const slot of TEX_SLOTS) {
        const tex = mat[slot];
        if (!tex) continue;
        if ((tex.anisotropy || 1) < anisotropy) {
          tex.anisotropy = anisotropy;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.needsUpdate = true;
        }
      }
    }
  });
  return gltf;
}

/**
 * Load a GLB/glTF asset through the shared loader.
 * Supports callback style `loadGltf(url, onLoad, onError)` or Promise style `loadGltf(url)`.
 */
export function loadGltf(url, onLoad, onError) {
  const loader = getGltfLoader();
  if (typeof onLoad === 'function') {
    loader.load(url, (gltf) => onLoad(sharpenGltfTextures(gltf)), undefined, onError);
    return null;
  }
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => resolve(sharpenGltfTextures(gltf)), undefined, reject);
  });
}
