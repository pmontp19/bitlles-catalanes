// Sonda de llum: una foto HDR de 360° feta des del centre de la pista. L'HDRI fotogràfic il·lumina l'escena
// mentre es fa; el resultat inclou el cel d'aquella hora, els arbres i el sauló, i fa d'il·luminació indirecta
// i de reflexos per a tots els materials. Es refà només quan canvia l'hora o el temps.
import * as THREE from 'three';
import type { GameScene } from './scene';

const CENTRE = new THREE.Vector3(0, 1.1, 2.5);

export function creaSonda(gs: GameScene, baixa: boolean) {
  const { renderer, scene } = gs;
  const hdri = scene.environment;
  // 256 px per cara és la mida de l'HDRI prefiltrat (1024 / 4). Si no coincidissin, three compilaria
  // cada material dues vegades.
  const cub = new THREE.WebGLCubeRenderTarget(baixa ? 64 : 256, { type: THREE.HalfFloatType });
  const cam = new THREE.CubeCamera(0.1, 100, cub);
  cam.position.copy(CENTRE);
  // A `baixa` només hi surten el cel i un pla de sauló: fotografiar tota l'escena voldria dir compilar-la
  // també per a textures HDR, i en un mòbil modest és mig minut.
  const simple = new THREE.Scene();
  const terra = new THREE.Mesh(new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  simple.add(terra);
  let prefiltrat: THREE.WebGLRenderTarget | undefined;

  /** `cel` es centra a la sonda; `amaga` són els objectes que no han de quedar dins la llum. */
  return (cel: THREE.Object3D, amaga: THREE.Object3D[], rebot: THREE.Color) => {
    cel.position.copy(CENTRE);
    if (baixa) {
      terra.material.color.copy(rebot);
      simple.add(cel);
      cam.update(renderer, simple);
      scene.add(cel);
    } else {
      const visibles = amaga.map((o) => o.visible);
      amaga.forEach((o) => (o.visible = false));
      scene.environment = hdri;
      for (const l of gs.llumsOmbra) l.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      // Encarrega tots els shaders de cop: el controlador els compila en paral·lel en comptes d'un per un.
      renderer.setRenderTarget(cub);
      renderer.compile(scene, gs.camera);
      renderer.setRenderTarget(null);
      cam.update(renderer, scene);
      amaga.forEach((o, i) => (o.visible = visibles[i]));
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    const nou = pmrem.fromCubemap(cub.texture);
    pmrem.dispose();
    prefiltrat?.dispose();
    prefiltrat = nou;
    scene.environment = nou.texture;
    scene.environmentRotation.set(0, 0, 0);
    gs.ombresBrutes = true;
    if (baixa) renderer.compile(scene, gs.camera);
  };
}
