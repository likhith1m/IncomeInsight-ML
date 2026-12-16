import * as THREE from "three";
import { DRACOLoader, GLTF, GLTFLoader } from "three-stdlib";
import { decryptFile } from "./decrypt";
import { EyeTrackingController, setupEyeTracking } from "./eyeTracking";

export interface LoadedCharacterResult {
  gltf: GLTF;
  eyeTracker: EyeTrackingController | null;
}

const setCharacter = (
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
) => {
  const loader = new GLTFLoader();
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath("/draco/");
  loader.setDRACOLoader(dracoLoader);

  const loadCharacter = async (): Promise<LoadedCharacterResult | null> => {
    let blobUrl: string | null = null;
    try {
      const encryptedBlob = await decryptFile(
        "/models/character.enc",
        "Character3D#@"
      );
      blobUrl = URL.createObjectURL(new Blob([encryptedBlob]));
      const activeBlobUrl = blobUrl;

      return await new Promise<LoadedCharacterResult | null>((resolve, reject) => {
        loader.load(
          activeBlobUrl,
          async (gltf) => {
            if (blobUrl) {
              URL.revokeObjectURL(blobUrl);
              blobUrl = null;
            }
            const character = gltf.scene;

            // Preserve initial landing-pose visibility: keep the desk monitor & screenlight hidden
            character.children.forEach((object) => {
              if (object.name === "Plane004") {
                object.children.forEach((child) => {
                  const mesh = child as THREE.Mesh;
                  if (mesh.material) {
                    const mat = mesh.material as THREE.MeshStandardMaterial;
                    mat.transparent = true;
                    mat.opacity = 0;
                    if (mat.name === "Material.027") {
                      mat.color.set("#FFFFFF");
                    }
                  }
                });
              }
              if (object.name === "screenlight") {
                const mesh = object as THREE.Mesh;
                const mat = mesh.material as THREE.MeshStandardMaterial;
                if (mat) {
                  mat.transparent = true;
                  mat.opacity = 0;
                  mat.emissive.set("#C8BFFF");
                }
              }
            });

            character.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.frustumCulled = true;
              }
            });

            const headBone = character.getObjectByName("spine006") || null;
            const eyeTracker = setupEyeTracking(character, headBone);

            const footR = character.getObjectByName("footR");
            const footL = character.getObjectByName("footL");
            if (footR) footR.position.y = 3.36;
            if (footL) footL.position.y = 3.36;

            await renderer.compileAsync(character, camera, scene);
            dracoLoader.dispose();
            resolve({ gltf, eyeTracker });
          },
          undefined,
          (error) => {
            if (blobUrl) {
              URL.revokeObjectURL(blobUrl);
              blobUrl = null;
            }
            dracoLoader.dispose();
            console.error("Error loading GLTF model:", error);
            reject(error);
          }
        );
      });
    } catch (err) {
      if (blobUrl) {
        URL.revokeObjectURL(blobUrl);
      }
      dracoLoader.dispose();
      console.error(err);
      throw err;
    }
  };

  return { loadCharacter };
};

export default setCharacter;
