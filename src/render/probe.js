// What wet ground mirrors: one picture all round, taken once from the middle of a place when it has been built, and bent to the walls that stand around it.
import * as THREE from 'three';
import { U } from './shared.js';

/** o: { at: [x, y, z], lo: [..], hi: [..] the walls around, near: leave out what stands closer, size }. sort(cam) puts up what that camera needs, hide: things that move. */
export function takeProbe(E, o, sort, hide = []) {
  const R = E.renderer, t = new THREE.WebGLCubeRenderTarget(o.size || 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), c = new THREE.CubeCamera(o.near || 12, 5000, t), was = hide.map((h) => h.visible), auto = R.autoClear, target = R.getRenderTarget();
  c.position.set(...o.at); c.coordinateSystem = R.coordinateSystem; c.updateCoordinateSystem(); c.updateMatrixWorld(true); hide.forEach((h) => { h.visible = false; }); R.autoClear = true; const on = U.uProbeAt.value.w; U.uProbeAt.value.w = 0; E.fresh = 3;
  c.children.forEach((k, i) => { const w = new THREE.PerspectiveCamera(); w.copy(k, false); k.matrixWorld.decompose(w.position, w.quaternion, w.scale); w.updateMatrixWorld(true); sort(w); t.texture.generateMipmaps = i === 5; R.setRenderTarget(t, i); R.clear(); R.render(E.scene, k); });
  R.setRenderTarget(target); R.autoClear = auto; hide.forEach((h, i) => { h.visible = was[i]; }); void on;
  dropProbe(); U.uProbe.value = t.texture; U.uProbeAt.value.set(...o.at, 1); U.uProbeLo.value.set(...o.lo); U.uProbeHi.value.set(...o.hi); held = t;
}
let held = null;
export function dropProbe() { held?.dispose(); held = null; U.uProbe.value = NONE; U.uProbeAt.value.w = 0; }
const NONE = U.uProbe.value;

/** For a shader's edit(): the mirrored light of the sky gives way to the picture, where the ground lies inside the walls. N: name of the world normal. */
export const mirror = (s, N) => {
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform samplerCube uProbe; uniform vec4 uProbeAt; uniform vec3 uProbeLo, uProbeHi;').replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
    #if defined( USE_ENVMAP ) && defined( STANDARD )
      if ( uProbeAt.w > 0.0 ) { vec3 mR = reflect( normalize( vWPos - cameraPosition ), ${N} ); mR.y = max( abs( mR.y ), 0.002 ); vec3 mA = ( uProbeHi - vWPos ) / mR, mB = ( uProbeLo - vWPos ) / mR, mM = max( mA, mB ); vec3 mD = vWPos + mR * min( min( mM.x, mM.y ), mM.z ) - uProbeAt.xyz, mE = min( vWPos - uProbeLo, uProbeHi - vWPos );
        float mIn = smoothstep( 0.0, 3.0, min( mE.x, mE.z ) ); radiance = mix( radiance, min( textureLod( uProbe, mD, material.roughness * 7.5 ).rgb, vec3( 6.0 ) ), mIn ); }
    #endif`);
};
