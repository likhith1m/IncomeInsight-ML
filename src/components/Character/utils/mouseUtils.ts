import * as THREE from "three";

export const normalizePointer = (
  clientX: number,
  clientY: number
): { x: number; y: number } => {
  const w = window.innerWidth || 1;
  const h = window.innerHeight || 1;
  return {
    x: THREE.MathUtils.clamp((clientX / w) * 2 - 1, -1, 1),
    y: THREE.MathUtils.clamp(-(clientY / h) * 2 + 1, -1, 1),
  };
};

export interface HeadAndRimController {
  update: (
    headBone: THREE.Object3D | null,
    neckBone: THREE.Object3D | null,
    character: THREE.Object3D | null,
    rimElement: HTMLElement | null,
    mouseX: number,
    mouseY: number,
    delta: number,
    elapsed: number
  ) => void;
}

const HEAD_REST_X = -0.31;
const NECK_REST_X = 0.487;

/**
 * Creates a spring-damped controller for subtle head, neck, body, and purple rim-glow
 * movement in response to pointer position.
 */
export function createHeadAndRimController(): HeadAndRimController {
  let headYaw = 0;
  let headYawVel = 0;
  let headPitch = HEAD_REST_X;
  let headPitchVel = 0;
  let headRoll = 0;
  let headRollVel = 0;
  let bodyYaw = 0;
  let bodyYawVel = 0;
  let rimX = 0;
  let rimY = 0;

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

  const update = (
    headBone: THREE.Object3D | null,
    neckBone: THREE.Object3D | null,
    character: THREE.Object3D | null,
    rimElement: HTMLElement | null,
    mouseX: number,
    mouseY: number,
    delta: number,
    elapsed: number
  ) => {
    const dt = Math.min(delta, 0.05);
    if (dt <= 0) return;

    const clampedX = THREE.MathUtils.clamp(mouseX, -1, 1);
    const clampedY = THREE.MathUtils.clamp(mouseY, -1, 1);

    // Gentle idle breathing cadence so the character stays alive when cursor settles
    const breathPitch = Math.sin(elapsed * 1.15) * 0.01;
    const breathYaw = Math.sin(elapsed * 0.65) * 0.008;

    const targetYaw = clampedX * 0.24 + breathYaw;
    const targetPitch = HEAD_REST_X - clampedY * 0.16 + breathPitch;
    const targetRoll = -clampedX * 0.045;
    const targetBodyYaw = clampedX * 0.04;

    // Smooth critically damped spring response for natural settling
    const stiffness = 48;
    const damping = 13.8;

    [headYaw, headYawVel] = stepSpring(
      headYaw,
      headYawVel,
      targetYaw,
      stiffness,
      damping,
      dt
    );
    [headPitch, headPitchVel] = stepSpring(
      headPitch,
      headPitchVel,
      targetPitch,
      stiffness,
      damping,
      dt
    );
    [headRoll, headRollVel] = stepSpring(
      headRoll,
      headRollVel,
      targetRoll,
      stiffness,
      damping,
      dt
    );
    [bodyYaw, bodyYawVel] = stepSpring(
      bodyYaw,
      bodyYawVel,
      targetBodyYaw,
      28,
      10.5,
      dt
    );

    if (headBone) {
      headBone.rotation.y = headYaw;
      headBone.rotation.x = headPitch;
      headBone.rotation.z = headRoll;
    }

    if (neckBone) {
      neckBone.rotation.y = headYaw * 0.22;
      neckBone.rotation.x = NECK_REST_X - clampedY * 0.04 + breathPitch * 0.5;
    }

    if (character) {
      character.rotation.y = bodyYaw;
    }

    if (rimElement) {
      const lerpFactor = 1 - Math.exp(-5 * dt);
      rimX = THREE.MathUtils.lerp(rimX, clampedX * 18, lerpFactor);
      rimY = THREE.MathUtils.lerp(rimY, -clampedY * 12, lerpFactor);
      rimElement.style.setProperty("--rim-x", `${rimX.toFixed(2)}px`);
      rimElement.style.setProperty("--rim-y", `${rimY.toFixed(2)}px`);
    }
  };

  return { update };
}
