import * as THREE from "three";
import { RGBELoader } from "three-stdlib";
import { gsap } from "gsap";

const setLighting = (scene: THREE.Scene) => {
  let disposed = false;
  let envTexture: THREE.DataTexture | null = null;

  const directionalLight = new THREE.DirectionalLight(0xc7a9ff, 0);
  directionalLight.intensity = 0;
  directionalLight.position.set(-0.47, -0.32, -1);
  directionalLight.castShadow = true;
  directionalLight.shadow.mapSize.width = 1024;
  directionalLight.shadow.mapSize.height = 1024;
  directionalLight.shadow.camera.near = 0.5;
  directionalLight.shadow.camera.far = 50;
  scene.add(directionalLight);

  const pointLight = new THREE.PointLight(0xc2a4ff, 0, 100, 3);
  pointLight.position.set(3, 12, 4);
  pointLight.castShadow = true;
  scene.add(pointLight);

  new RGBELoader()
    .setPath("/models/")
    .load("char_enviorment.hdr", function (texture) {
      if (disposed) {
        texture.dispose();
        return;
      }
      texture.mapping = THREE.EquirectangularReflectionMapping;
      envTexture = texture;
      scene.environment = texture;
      scene.environmentIntensity = 0;
      scene.environmentRotation.set(5.76, 85.85, 1);
    });

  function setPointLight(screenLight: THREE.Object3D | null) {
    if (!screenLight) return;
    const mat = (screenLight as THREE.Mesh).material as THREE.MeshStandardMaterial;
    if (mat && mat.opacity > 0.9) {
      pointLight.intensity = mat.emissiveIntensity * 20;
    } else {
      pointLight.intensity = 0;
    }
  }

  const duration = 2;
  const ease = "power2.inOut";
  let tweens: gsap.core.Tween[] = [];

  function turnOnLights(rimElement?: HTMLElement | null) {
    tweens.push(
      gsap.to(scene, {
        environmentIntensity: 0.64,
        duration,
        ease,
      }),
      gsap.to(directionalLight, {
        intensity: 1,
        duration,
        ease,
      })
    );
    if (rimElement) {
      tweens.push(
        gsap.to(rimElement, {
          y: "55%",
          opacity: 1,
          delay: 0.2,
          duration: 2,
        })
      );
    }
  }

  function dispose() {
    disposed = true;
    tweens.forEach((t) => t.kill());
    tweens = [];
    directionalLight.shadow.map?.dispose();
    directionalLight.dispose();
    pointLight.shadow.map?.dispose();
    pointLight.dispose();
    if (envTexture) {
      envTexture.dispose();
      envTexture = null;
    }
    scene.environment = null;
  }

  return { setPointLight, turnOnLights, dispose };
};

export default setLighting;
