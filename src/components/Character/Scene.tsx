import { useEffect, useRef } from "react";
import * as THREE from "three";
import "./Character.css";
import setCharacter from "./utils/character";
import setLighting from "./utils/lighting";
import handleResize, { getResponsiveZoom } from "./utils/resizeUtils";
import {
  createHeadAndRimController,
  normalizePointer,
} from "./utils/mouseUtils";
import setAnimations from "./utils/animationUtils";
import { EyeTrackingController } from "./utils/eyeTracking";

const disposeObject3D = (root: THREE.Object3D) => {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material];
      for (const mat of materials) {
        const stdMat = mat as THREE.MeshStandardMaterial;
        stdMat.map?.dispose();
        stdMat.normalMap?.dispose();
        stdMat.roughnessMap?.dispose();
        stdMat.metalnessMap?.dispose();
        stdMat.emissiveMap?.dispose();
        stdMat.aoMap?.dispose();
        mat.dispose();
      }
    }
  });
};

const Scene = () => {
  const canvasDiv = useRef<HTMLDivElement | null>(null);
  const hoverDivRef = useRef<HTMLDivElement | null>(null);
  const rimWrapRef = useRef<HTMLDivElement | null>(null);
  const rimRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const containerEl = canvasDiv.current;
    if (!containerEl) return;

    let isDisposed = false;
    let rafId = 0;

    const rect = containerEl.getBoundingClientRect();
    const width = rect.width || window.innerWidth;
    const height = rect.height || window.innerHeight;
    const aspect = width / height;

    const scene = new THREE.Scene();

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    containerEl.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(14.5, aspect, 0.1, 1000);
    camera.position.set(0, 13.1, 24.7);
    camera.zoom = getResponsiveZoom(aspect);
    camera.updateProjectionMatrix();

    let character: THREE.Object3D | null = null;
    let headBone: THREE.Object3D | null = null;
    let neckBone: THREE.Object3D | null = null;
    let screenLight: THREE.Object3D | null = null;
    let mixer: THREE.AnimationMixer | null = null;
    let eyeTracker: EyeTrackingController | null = null;
    let animationsController: ReturnType<typeof setAnimations> | null = null;
    let hoverCleanup: (() => void) | undefined;

    const clock = new THREE.Clock();
    const light = setLighting(scene);
    const headAndRim = createHeadAndRimController();
    const { loadCharacter } = setCharacter(renderer, scene, camera);

    const pointer = { x: 0, y: 0 };
    let leaveTimeout: ReturnType<typeof setTimeout> | undefined;
    let touchDelayTimeout: ReturnType<typeof setTimeout> | undefined;
    let touchActive = false;

    loadCharacter()
      .then((result) => {
        if (!result) return;
        const { gltf, eyeTracker: loadedEyeTracker } = result;

        if (isDisposed) {
          loadedEyeTracker?.dispose();
          disposeObject3D(gltf.scene);
          return;
        }

        eyeTracker = loadedEyeTracker;
        animationsController = setAnimations(gltf);
        if (hoverDivRef.current) {
          hoverCleanup = animationsController.hover(gltf, hoverDivRef.current);
        }
        mixer = animationsController.mixer;
        character = gltf.scene;
        scene.add(character);

        headBone = character.getObjectByName("spine006") || null;
        neckBone = character.getObjectByName("spine005") || null;
        screenLight = character.getObjectByName("screenlight") || null;

        light.turnOnLights(rimRef.current);
        animationsController.startIntro();
      })
      .catch((err) => {
        console.error("Failed to initialize 3D robot:", err);
      });

    const onMouseMove = (event: MouseEvent) => {
      if (leaveTimeout !== undefined) {
        clearTimeout(leaveTimeout);
        leaveTimeout = undefined;
      }
      const next = normalizePointer(event.clientX, event.clientY);
      pointer.x = next.x;
      pointer.y = next.y;
    };

    const onMouseLeave = () => {
      if (leaveTimeout !== undefined) {
        clearTimeout(leaveTimeout);
      }
      leaveTimeout = setTimeout(() => {
        pointer.x = 0;
        pointer.y = 0;
      }, 1400);
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 0) return;
      if (touchDelayTimeout !== undefined) {
        clearTimeout(touchDelayTimeout);
      }
      const touch = event.touches[0];
      const next = normalizePointer(touch.clientX, touch.clientY);
      pointer.x = next.x;
      pointer.y = next.y;
      touchDelayTimeout = setTimeout(() => {
        touchActive = true;
      }, 60);
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!touchActive && event.touches.length === 0) return;
      if (event.touches.length === 0) return;
      const touch = event.touches[0];
      const next = normalizePointer(touch.clientX, touch.clientY);
      pointer.x = next.x;
      pointer.y = next.y;
    };

    const onTouchEnd = () => {
      touchActive = false;
      if (touchDelayTimeout !== undefined) {
        clearTimeout(touchDelayTimeout);
      }
      touchDelayTimeout = setTimeout(() => {
        pointer.x = 0;
        pointer.y = 0;
      }, 1800);
    };

    const onResize = () => handleResize(renderer, camera, canvasDiv);

    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);
    containerEl.addEventListener("touchstart", onTouchStart, { passive: true });
    containerEl.addEventListener("touchmove", onTouchMove, { passive: true });
    containerEl.addEventListener("touchend", onTouchEnd, { passive: true });

    const animate = () => {
      if (isDisposed) return;
      rafId = requestAnimationFrame(animate);

      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;

      if (mixer) {
        mixer.update(delta);
      }

      if (headBone) {
        headAndRim.update(
          headBone,
          neckBone,
          character,
          rimWrapRef.current,
          pointer.x,
          pointer.y,
          delta,
          elapsed
        );
        light.setPointLight(screenLight);
      }

      if (eyeTracker) {
        eyeTracker.update(pointer.x, pointer.y, camera, delta);
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);

      if (leaveTimeout !== undefined) clearTimeout(leaveTimeout);
      if (touchDelayTimeout !== undefined) clearTimeout(touchDelayTimeout);

      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseleave", onMouseLeave);
      containerEl.removeEventListener("touchstart", onTouchStart);
      containerEl.removeEventListener("touchmove", onTouchMove);
      containerEl.removeEventListener("touchend", onTouchEnd);

      hoverCleanup?.();
      eyeTracker?.dispose();
      animationsController?.dispose();
      light.dispose();

      if (character) {
        disposeObject3D(character);
      }
      scene.clear();
      renderer.dispose();

      if (renderer.domElement.parentNode === containerEl) {
        containerEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="character-container">
      <div className="character-model" ref={canvasDiv}>
        <div className="character-rim-wrap" ref={rimWrapRef}>
          <div className="character-rim" ref={rimRef}></div>
        </div>
        <div className="character-hover" ref={hoverDivRef}></div>
      </div>
    </div>
  );
};

export default Scene;
