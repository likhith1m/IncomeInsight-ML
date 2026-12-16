import * as THREE from "three";

export function getResponsiveZoom(aspect: number): number {
  if (aspect >= 1) return 1.1;
  return 1.1 * THREE.MathUtils.clamp(aspect / 0.85, 0.58, 1);
}

export default function handleResize(
  renderer: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  canvasDiv: React.RefObject<HTMLDivElement>
) {
  if (!canvasDiv.current) return;
  const rect = canvasDiv.current.getBoundingClientRect();
  const width = rect.width || window.innerWidth;
  const height = rect.height || window.innerHeight;
  const aspect = width / height;

  renderer.setSize(width, height);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  camera.aspect = aspect;
  camera.zoom = getResponsiveZoom(aspect);
  camera.updateProjectionMatrix();
}
