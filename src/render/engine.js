// Owns the renderer, the sky, the sun with its three shadow volumes, and the frame.
import * as THREE from 'three';
import { U } from './shared.js';
import { Post } from './post.js';
import { clamp } from '../core/util.js';

const BASE = import.meta.env.BASE_URL;

export class Engine {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = true; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.FogExp2(0xffffff, 0.0001);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.12, 9000); this.post = new Post(r); this.scale = 1; this.time = 0;
    this.suns = [0, 1, 2].map((i) => {
      const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 3); l.castShadow = true; l.shadow.autoUpdate = i === 0; const n = [2048, 4096, 4096][i]; l.shadow.mapSize.set(n, n); l.shadow.bias = [-0.0004, -0.0004, -0.0004][i]; l.shadow.normalBias = [0.03, 0.07, 0.07][i]; l.shadow.radius = [1.6, 1.4, 1.4][i];
      l.userData = { size: [46, 170, 220][i], at: new THREE.Vector3() }; this.scene.add(l, l.target); return l;
    });
    this.fill = new THREE.HemisphereLight(0xffffff, 0x888888, 0); this.scene.add(this.fill);
    this.sky = null; this.frame = 0; this.fresh = 3; this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2) * this.scale; this.renderer.setPixelRatio(1); this.renderer.setSize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d)), false);
    this.renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block'; const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.post.setSize(s.x, s.y); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }
  setQuality(q, k = 1) { // low, medium, high; k: share of the screen's own pixels
    this.scale = k; this.post.samples = q === 'low' ? 2 : 4; this.post.useAO = q !== 'low'; this.quality = q; this.resize();
  }

  /** look: { sky, sunColor, sunPower, ambient, fog:{color,sun,density,falloff,base,max}, exposure, turn (radians), sunDir? } */
  async setLook(look) {
    const info = await (await fetch(`${BASE}sky/${look.sky}.json`)).json(), raw = new Uint8Array(await (await fetch(`${BASE}sky/${look.sky}.rgbe`)).arrayBuffer());
    const n = info.w * info.h, px = new Float32Array(n * 4), turn = look.az !== undefined ? (info.sun[0] - 0.5) * Math.PI * 2 - look.az * Math.PI / 180 : look.turn || 0; // az: where the sun is to stand, in degrees from +x towards +z
    for (let i = 0; i < n; i++) { const o = ((info.h - 1 - Math.floor(i / info.w)) * info.w + i % info.w) * 4, e = raw[i * 4 + 3], f = e ? Math.pow(2, e - 136) : 0; for (let c = 0; c < 3; c++) px[o + c] = Math.min(raw[i * 4 + c] * f, look.cap || 24 * info.scale) * (look.skyPower || 1); px[o + 3] = 1; } // bottom row first
    this.bounce(px, info, look, turn);
    const eq = new THREE.DataTexture(px, info.w, info.h, THREE.RGBAFormat, THREE.FloatType); eq.mapping = THREE.EquirectangularReflectionMapping; eq.minFilter = eq.magFilter = THREE.LinearFilter; eq.needsUpdate = true;
    const pm = new THREE.PMREMGenerator(this.renderer); if (this.env) this.env.dispose(); this.env = pm.fromEquirectangular(eq); pm.dispose(); this.scene.environment = this.env.texture; this.scene.environmentIntensity = look.ambient ?? 1; this.scene.environmentRotation.set(0, turn, 0);
    // direction of the sun from where it shines in the picture
    const az = (info.sun[0] - 0.5) * Math.PI * 2, el = look.el !== undefined ? look.el * Math.PI / 180 : (0.5 - info.sun[1]) * Math.PI, d = new THREE.Vector3();
    d.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); if (look.sunDir) d.set(...look.sunDir); d.normalize(); if (d.y < 0.12) { d.y = 0.12; d.normalize(); }
    U.uSunDir.value.copy(d); U.uSunCol.value.set(look.sunColor || '#fff1dc').multiplyScalar(look.sunPower ?? 3);
    this.suns[0].color.set(look.sunColor || '#fff1dc'); this.suns[0].intensity = look.sunPower ?? 3; this.suns[1].intensity = this.suns[2].intensity = 0;
    const f = look.fog; U.uFogCol.value.set(f.color).multiplyScalar(f.power ?? 1); U.uFogSun.value.set(f.sun || '#000').multiplyScalar(f.sunPower ?? 1); U.uFog.value.set(f.density, f.falloff ?? 0.01, f.base ?? 0, f.max ?? 1);
    const p = this.post.u; p.uExposure.value = look.exposure ?? 1; p.uSat.value = look.sat ?? 1.14; p.uContrast.value = look.contrast ?? 1.08; p.uLift.value.set(...(look.lift || [0, 0, 0])); p.uGain.value.set(...(look.gain || [1, 1, 1])); p.uBloom.value = look.bloom ?? 0.06; p.uVignette.value = look.vignette ?? 0.35;
    const tex = await new THREE.TextureLoader().loadAsync(`${BASE}sky/${look.sky}.jpg`); tex.wrapS = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 4;
    if (this.sky) { this.scene.remove(this.sky); this.sky.material.dispose(); }
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { t: { value: tex }, uScale: { value: info.scale * (look.skyPower || 1) }, uTurn: { value: turn }, uSunDir: U.uSunDir, uDisk: { value: new THREE.Color(look.sunColor || '#fff1dc').multiplyScalar(look.disk ?? 30) }, uFogCol: U.uFogCol, uFogSun: U.uFogSun, uHaze: { value: look.haze ?? 0.6 }, uCut: { value: 0.56 }, uLight: { value: 0 }, uEl: { value: new THREE.Vector2(el, (0.5 - info.sun[1]) * Math.PI) } },
      vertexShader: `varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p; }`,
      fragmentShader: `varying vec3 d; uniform sampler2D t; uniform float uScale, uTurn, uHaze, uCut, uLight; uniform vec2 uEl; uniform vec3 uSunDir, uDisk, uFogCol, uFogSun;
        void main(){ vec3 n = normalize( d ); float a = atan( n.z, n.x ) + uTurn, e = asin( clamp( n.y, -1.0, 1.0 ) ); if ( e > 0.0 ) e = e < uEl.x ? e * uEl.y / uEl.x : 1.5707963 - ( 1.5707963 - e ) * ( 1.5707963 - uEl.y ) / ( 1.5707963 - uEl.x ); float v = 0.5 - e / 3.14159265; vec2 uv = vec2( a / 6.2831853 + 0.5, 1.0 - min( v, uCut - 0.002 ) / uCut );
          vec2 dx = dFdx( uv ), dy = dFdy( uv ); if ( abs( dx.x ) > 0.5 ) dx.x = 0.0; if ( abs( dy.x ) > 0.5 ) dy.x = 0.0; vec3 c = textureGrad( t, uv, dx, dy ).rgb; c = c * c; c = c / max( vec3( 0.02 ), 1.0 - c ) * uScale; c = min( c, vec3( 40.0 ) );
          float s = max( dot( n, uSunDir ), 0.0 ); c += uDisk * smoothstep( 0.99992, 0.99997, s ); vec3 air = uFogCol + uFogSun * ( pow( s, 6.0 ) * 0.45 + pow( s, 48.0 ) * 0.6 );
          c = mix( c, air, uHaze * exp( - max( n.y, 0.0 ) * 9.0 ) ); c *= 1.0 + uLight; gl_FragColor = vec4( c, 1.0 ); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.sky.raycast = () => {}; this.scene.add(this.sky); this.look = look; this.skyLight = m.uniforms.uLight;
  }

  /** What lies below the horizon throws light back up: the colour of the land, lit by this sky and this sun. px: the sky, bottom row first. */
  bounce(px, info, look, turn) {
    const { w, h } = info, g = new THREE.Color(look.ground || '#6b6458'), E = [0, 0, 0], sun = new THREE.Color(look.sunColor || '#fff1dc').multiplyScalar(look.sunPower ?? 3), el = Math.max(0.12, look.el !== undefined ? look.el * Math.PI / 180 : (0.5 - info.sun[1]) * Math.PI), dA = (Math.PI / h) * (2 * Math.PI / w); void turn;
    for (let y = h >> 1; y < h; y++) { const t = ((y + 0.5) / h - 0.5) * Math.PI, k = Math.sin(t) * Math.cos(t) * dA; for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; E[0] += px[o] * k; E[1] += px[o + 1] * k; E[2] += px[o + 2] * k; } }
    const lit = (look.lit ?? 0.7) * Math.sin(el) / (look.ambient ?? 1), L = [g.r * (E[0] + sun.r * lit) / Math.PI, g.g * (E[1] + sun.g * lit) / Math.PI, g.b * (E[2] + sun.b * lit) / Math.PI];
    for (let y = 0; y < h >> 1; y++) { const a = Math.min(1, ((h >> 1) - y) / (h * 0.05)); for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; for (let c = 0; c < 3; c++) px[o + c] += (L[c] - px[o + c]) * a; } }
    this.light = { sky: E, ground: L };
  }

  /** Puts shadow volume i around a place. Moves in whole texels so edges stay still. */
  shadowAt(i, x, y, z, size) {
    const l = this.suns[i], u = l.userData, d = U.uSunDir.value, s = size || u.size, c = l.shadow.camera; if (c.right !== s) { c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = 900; c.updateProjectionMatrix(); }
    const step = 2 * s / l.shadow.mapSize.x, q = this._q || (this._q = new THREE.Matrix4()), v = this._v || (this._v = new THREE.Vector3()); q.lookAt(d, v.set(0, 0, 0), l.up); const e = q.elements; v.set(x, y, z);
    const a = v.x * e[0] + v.y * e[1] + v.z * e[2], b = v.x * e[4] + v.y * e[5] + v.z * e[6], da = Math.round(a / step) * step - a, db = Math.round(b / step) * step - b; v.x += e[0] * da + e[4] * db; v.y += e[1] * da + e[5] * db; v.z += e[2] * da + e[6] * db;
    l.target.position.copy(v); l.position.copy(v).addScaledVector(d, 450); l.target.updateMatrixWorld(); l.updateMatrixWorld(); if (i && u.at.distanceToSquared(v) > 9) this.fresh = 2; u.at.copy(v);
  }
  render(dt) {
    this.time += dt; U.uTime.value = this.time; this.frame++; this.renderer.info.reset(); // the far shadow volumes take turns
    const f = this.frame; this.suns[1].shadow.needsUpdate = f % 3 === 0 || this.fresh > 0; this.suns[2].shadow.needsUpdate = f % 2 === 1 || this.fresh > 0; if (this.fresh > 0) this.fresh--;
    if (this.sky) this.sky.position.set(0, 0, 0);
    this.post.render(this.scene, this.camera, this.time);
  }
  dispose(group) { group.traverse((o) => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); if (o.dispose && o.isInstancedMesh) o.dispose(); }); }
  static clampScale(s) { return clamp(s, 0.5, 1); }
}
