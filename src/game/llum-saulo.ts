import * as T from 'three';

// Aproximació difusa d'un disc de sauló sota cada peça. La contribució decau
// amb l'angle sòlid del disc i amb l'orientació de la normal respecte al terra.
export function rebotSaulo() {
  const flux = { value: new T.Color(0) };
  function aplica(mat: T.MeshStandardMaterial) {
    mat.onBeforeCompile = shader => {
      shader.uniforms.fluxSaulo = flux;
      shader.vertexShader = 'varying float alcada;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', `#include <project_vertex>
        alcada = (modelMatrix * vec4(transformed, 1.)).y;`);
      shader.fragmentShader = 'uniform vec3 fluxSaulo; varying float alcada;\n' + shader.fragmentShader.replace(
        '#include <lights_fragment_end>', `
        float ny = inverseTransformDirection(geometryNormal, viewMatrix).y;
        float h = max(alcada, 0.);
        irradiance += fluxSaulo * (.5 - .5 * ny) * (.36 / (.36 + h*h));
        #include <lights_fragment_end>`);
    };
    return mat;
  }
  return { aplica, flux };
}
