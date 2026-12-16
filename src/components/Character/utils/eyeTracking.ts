import * as THREE from "three";

const PIVOT_L = new THREE.Vector3(0.35, 13.3, 0.55);
const PIVOT_R = new THREE.Vector3(-0.35, 13.3, 0.55);

// Measured rest-pose iris directions from PIVOT_L / PIVOT_R in EYEs.001 bind space
const REST_GAZE_L = new THREE.Vector3(0.17, 0.098, 0.981).normalize();
const REST_GAZE_R = new THREE.Vector3(-0.17, 0.098, 0.981).normalize();

// Neutral forward axis in bind space corresponding to world +Z
const BIND_FORWARD_PITCH = Math.asin(0.0971);

// Anatomical eye rotation limits (radians)
const MAX_EYE_YAW = 0.36;
const MAX_EYE_PITCH_UP = 0.24;
const MAX_EYE_PITCH_DOWN = 0.3;

export interface EyeTrackingController {
  update: (
    mouseX: number,
    mouseY: number,
    camera: THREE.PerspectiveCamera,
    delta: number
  ) => void;
  dispose: () => void;
}

interface EyeRegion {
  cx: number;
  cy: number;
  radius: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  minValidX: number;
  maxValidX: number;
}

const isScleraPixel = (r: number, g: number, b: number): boolean =>
  r > 125 && g > 120 && b > 125 && b - g < 28;

/**
 * Generates a clean sclera texture from the original baked eye texture by
 * diffusing surrounding sclera pixels over the static iris/pupil regions.
 * This prevents dark UV-border clipping when the irises rotate dynamically.
 */
function createCleanScleraTexture(
  originalMap: THREE.Texture
): THREE.CanvasTexture | null {
  const image = originalMap.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | undefined;
  if (!image) return null;

  const width = image.width || 1024;
  const height = image.height || 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(image, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const scaleX = width / 1024;
  const scaleY = height / 1024;

  const regions: EyeRegion[] = [
    {
      cx: Math.round(148 * scaleX),
      cy: Math.round(665 * scaleY),
      radius: Math.round(192 * Math.max(scaleX, scaleY)),
      x0: Math.round(98 * scaleX),
      x1: Math.round(360 * scaleX),
      y0: Math.round(455 * scaleY),
      y1: Math.round(870 * scaleY),
      minValidX: Math.round(103 * scaleX),
      maxValidX: Math.round(490 * scaleX),
    },
    {
      cx: Math.round(865 * scaleX),
      cy: Math.round(650 * scaleY),
      radius: Math.round(186 * Math.max(scaleX, scaleY)),
      x0: Math.round(665 * scaleX),
      x1: Math.round(905 * scaleX),
      y0: Math.round(460 * scaleY),
      y1: Math.round(845 * scaleY),
      minValidX: Math.round(520 * scaleX),
      maxValidX: Math.round(896 * scaleX),
    },
  ];

  const totalPixels = width * height;
  const mask = new Uint8Array(totalPixels);
  const bufR = new Float32Array(totalPixels);
  const bufG = new Float32Array(totalPixels);
  const bufB = new Float32Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    bufR[i] = data[p];
    bufG[i] = data[p + 1];
    bufB[i] = data[p + 2];
  }

  for (const reg of regions) {
    const r2 = reg.radius * reg.radius;
    const maskedIndices: number[] = [];

    // Mark pixels inside the baked iris circle that need sclera inpainting
    for (let y = reg.y0; y < reg.y1; y++) {
      for (let x = reg.x0; x < reg.x1; x++) {
        if (x < reg.minValidX || x > reg.maxValidX) continue;
        const dx = x - reg.cx;
        const dy = y - reg.cy;
        if (dx * dx + dy * dy > r2) continue;

        const idx = y * width + x;
        const p = idx * 4;
        if (!isScleraPixel(data[p], data[p + 1], data[p + 2])) {
          mask[idx] = 1;
          maskedIndices.push(idx);
        }
      }
    }

    // Seed masked pixels with a neutral sclera base before harmonic relaxation
    for (const idx of maskedIndices) {
      bufR[idx] = 196;
      bufG[idx] = 192;
      bufB[idx] = 200;
    }

    // 32-iteration Jacobi diffusion on the masked region for seamless sclera shading
    for (let iter = 0; iter < 32; iter++) {
      for (const idx of maskedIndices) {
        const x = idx % width;
        const y = (idx - x) / width;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        if (x > reg.minValidX) {
          const n = idx - 1;
          sumR += bufR[n];
          sumG += bufG[n];
          sumB += bufB[n];
          count++;
        }
        if (x < reg.maxValidX) {
          const n = idx + 1;
          sumR += bufR[n];
          sumG += bufG[n];
          sumB += bufB[n];
          count++;
        }
        if (y > 0) {
          const n = idx - width;
          sumR += bufR[n];
          sumG += bufG[n];
          sumB += bufB[n];
          count++;
        }
        if (y < height - 1) {
          const n = idx + width;
          sumR += bufR[n];
          sumG += bufG[n];
          sumB += bufB[n];
          count++;
        }

        if (count > 0) {
          bufR[idx] = sumR / count;
          bufG[idx] = sumG / count;
          bufB[idx] = sumB / count;
        }
      }
    }

    for (const idx of maskedIndices) {
      const p = idx * 4;
      data[p] = Math.round(bufR[idx]);
      data[p + 1] = Math.round(bufG[idx]);
      data[p + 2] = Math.round(bufB[idx]);
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const scleraTex = new THREE.CanvasTexture(canvas);
  scleraTex.flipY = originalMap.flipY;
  scleraTex.colorSpace = originalMap.colorSpace;
  scleraTex.wrapS = originalMap.wrapS;
  scleraTex.wrapT = originalMap.wrapT;
  scleraTex.anisotropy = originalMap.anisotropy;
  scleraTex.needsUpdate = true;
  return scleraTex;
}

/**
 * Attaches spherical iris/pupil eye tracking to the existing EYEs.001 SkinnedMesh
 * while preserving the original sclera shading, purple iris palette, and PBR lighting.
 */
export function setupEyeTracking(
  character: THREE.Object3D,
  headBone: THREE.Object3D | null
): EyeTrackingController | null {
  const eyeObject = character.getObjectByName("EYEs001");
  if (!eyeObject || !(eyeObject as THREE.SkinnedMesh).isSkinnedMesh) {
    return null;
  }

  const eyeMesh = eyeObject as THREE.SkinnedMesh;
  const material = eyeMesh.material as THREE.MeshStandardMaterial;
  if (!material || !material.isMeshStandardMaterial) {
    return null;
  }

  const originalMap = material.map;
  let cleanScleraMap: THREE.CanvasTexture | null = null;
  if (originalMap) {
    cleanScleraMap = createCleanScleraTexture(originalMap);
    if (cleanScleraMap) {
      material.map = cleanScleraMap;
    }
  }

  const uniforms = {
    uGazeDirL: { value: REST_GAZE_L.clone() },
    uGazeDirR: { value: REST_GAZE_R.clone() },
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGazeDirL = uniforms.uGazeDirL;
    shader.uniforms.uGazeDirR = uniforms.uGazeDirR;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vEyeBindPos;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vEyeBindPos = position;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vEyeBindPos;
        uniform vec3 uGazeDirL;
        uniform vec3 uGazeDirR;`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          bool isLeftEye = vEyeBindPos.x > 0.0;
          vec3 eyePivot = isLeftEye ? vec3(0.35, 13.30, 0.55) : vec3(-0.35, 13.30, 0.55);
          vec3 gazeDir = normalize(isLeftEye ? uGazeDirL : uGazeDirR);
          vec3 eyeDir = normalize(vEyeBindPos - eyePivot);
          float d = distance(eyeDir, gazeDir);

          if (d < 0.43) {
            float irisMask = 1.0 - smoothstep(0.392, 0.415, d);
            float radial = clamp((d - 0.244) / (0.405 - 0.244), 0.0, 1.0);
            vec3 irisCol = mix(
              vec3(0.058, 0.024, 0.138),
              vec3(0.036, 0.012, 0.089),
              smoothstep(0.0, 0.72, radial)
            );
            irisCol = mix(
              irisCol,
              vec3(0.0086, 0.0065, 0.0097),
              smoothstep(0.72, 0.96, radial)
            );
            float pupilMask = 1.0 - smoothstep(0.234, 0.252, d);
            vec3 eyeFeatureCol = mix(
              irisCol,
              vec3(0.0003, 0.0003, 0.0003),
              pupilMask
            );
            float pupilEdge = smoothstep(0.220, 0.244, d) * (1.0 - smoothstep(0.244, 0.270, d));
            eyeFeatureCol = mix(
              eyeFeatureCol,
              vec3(0.005, 0.002, 0.012),
              pupilEdge * 0.65
            );
            float socketShade = clamp(dot(diffuseColor.rgb, vec3(0.333)) * 1.35, 0.72, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb, eyeFeatureCol * socketShade, irisMask);
          }
        }`
      );
  };

  material.customProgramCacheKey = () => "robot-eye-tracking-v1";
  material.needsUpdate = true;

  const headBoneIndex = headBone
    ? eyeMesh.skeleton.bones.indexOf(headBone as THREE.Bone)
    : -1;

  // Reusable math objects to avoid per-frame allocations
  const rayTarget = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  const targetWorld = new THREE.Vector3();
  const targetBind = new THREE.Vector3();
  const dirToTarget = new THREE.Vector3();
  const boneToWorld = new THREE.Matrix4();
  const worldToBind = new THREE.Matrix4();
  const gazeEuler = new THREE.Euler(0, 0, 0, "YXZ");
  const gazeQuat = new THREE.Quaternion();

  // Critically damped spring state for natural eye motion
  let yawL = 0;
  let pitchL = 0;
  let yawVelL = 0;
  let pitchVelL = 0;

  let yawR = 0;
  let pitchR = 0;
  let yawVelR = 0;
  let pitchVelR = 0;

  const stepSpring = (
    current: number,
    velocity: number,
    target: number,
    stiffness: number,
    damping: number,
    dt: number
  ): [number, number] => {
    const accel = (target - current) * stiffness - velocity * damping;
    const nextVel = velocity + accel * dt;
    const nextVal = current + nextVel * dt;
    return [nextVal, nextVel];
  };

  const computeDesiredAngles = (
    pivot: THREE.Vector3
  ): { yaw: number; pitch: number } => {
    dirToTarget.subVectors(targetBind, pivot);
    // Soften horizontal convergence offset so centered gaze stays parallel and natural
    dirToTarget.x = targetBind.x - pivot.x * 0.32;
    dirToTarget.normalize();

    const rawYaw = Math.atan2(dirToTarget.x, dirToTarget.z);
    const rawPitch =
      Math.asin(THREE.MathUtils.clamp(dirToTarget.y, -0.99, 0.99)) -
      BIND_FORWARD_PITCH;

    return {
      yaw: THREE.MathUtils.clamp(rawYaw, -MAX_EYE_YAW, MAX_EYE_YAW),
      pitch: THREE.MathUtils.clamp(
        rawPitch,
        -MAX_EYE_PITCH_DOWN,
        MAX_EYE_PITCH_UP
      ),
    };
  };

  const update = (
    mouseX: number,
    mouseY: number,
    camera: THREE.PerspectiveCamera,
    delta: number
  ) => {
    const dt = Math.min(delta, 0.05);
    if (dt <= 0) return;

    // Expand effective horizontal reach on portrait/mobile screens
    const aspectBoost =
      camera.aspect < 1 ? Math.min(1.75, 1.05 / Math.max(camera.aspect, 0.35)) : 1;
    const ndcX = THREE.MathUtils.clamp(mouseX * aspectBoost, -1.5, 1.5);
    const ndcY = THREE.MathUtils.clamp(mouseY, -1.1, 1.1);

    // Unproject cursor ray onto a frontal gaze plane between robot and camera
    rayTarget.set(ndcX, ndcY, 0.5).unproject(camera);
    rayDir.subVectors(rayTarget, camera.position).normalize();
    const planeZ = 9.5;
    const t = (planeZ - camera.position.z) / (rayDir.z || -1);
    targetWorld.copy(camera.position).addScaledVector(rayDir, t);

    if (headBone && headBoneIndex >= 0) {
      headBone.updateWorldMatrix(true, false);
      eyeMesh.updateWorldMatrix(true, false);
      boneToWorld
        .copy(eyeMesh.matrixWorld)
        .multiply(eyeMesh.bindMatrixInverse)
        .multiply(headBone.matrixWorld)
        .multiply(eyeMesh.skeleton.boneInverses[headBoneIndex])
        .multiply(eyeMesh.bindMatrix);
      worldToBind.copy(boneToWorld).invert();
      targetBind.copy(targetWorld).applyMatrix4(worldToBind);
    } else {
      targetBind.copy(targetWorld);
    }

    const desiredL = computeDesiredAngles(PIVOT_L);
    const desiredR = computeDesiredAngles(PIVOT_R);

    const stiffness = 220;
    const damping = 28;

    [yawL, yawVelL] = stepSpring(yawL, yawVelL, desiredL.yaw, stiffness, damping, dt);
    [pitchL, pitchVelL] = stepSpring(
      pitchL,
      pitchVelL,
      desiredL.pitch,
      stiffness,
      damping,
      dt
    );
    [yawR, yawVelR] = stepSpring(yawR, yawVelR, desiredR.yaw, stiffness, damping, dt);
    [pitchR, pitchVelR] = stepSpring(
      pitchR,
      pitchVelR,
      desiredR.pitch,
      stiffness,
      damping,
      dt
    );

    gazeEuler.set(-pitchL, yawL, 0, "YXZ");
    gazeQuat.setFromEuler(gazeEuler);
    uniforms.uGazeDirL.value.copy(REST_GAZE_L).applyQuaternion(gazeQuat).normalize();

    gazeEuler.set(-pitchR, yawR, 0, "YXZ");
    gazeQuat.setFromEuler(gazeEuler);
    uniforms.uGazeDirR.value.copy(REST_GAZE_R).applyQuaternion(gazeQuat).normalize();
  };

  const dispose = () => {
    if (cleanScleraMap) {
      cleanScleraMap.dispose();
      cleanScleraMap = null;
    }
    if (originalMap) {
      originalMap.dispose();
    }
  };

  return { update, dispose };
}
