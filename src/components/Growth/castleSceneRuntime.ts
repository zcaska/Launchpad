import * as THREE from 'three';
import { CASTLE_ELEMENTS, createCastleGeometry, getCastleElementBounds, type CastleShape, type ModelPrimitive } from './castleModel';
import { createCastleMaterials } from './castleTextures';

export type CastleCameraCommand = 'left' | 'right' | 'in' | 'out' | 'reset' | 'pan-up' | 'pan-down' | 'pan-left' | 'pan-right';

const OVERVIEW_YAW = -0.32;
const OVERVIEW_PITCH = 0.125;
const OVERVIEW_TARGET_HEIGHT = 0.37;
const LAKE_Y = -10.8;

/** Deterministic pseudo-random helper for sculpted terrain and pine placement. */
function hash1(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Move the look target in camera space while keeping it within the castle grounds. */
export function panCastleTarget(
  target: THREE.Vector3,
  center: THREE.Vector3,
  yaw: number,
  pitch: number,
  dx: number,
  dy: number,
  maxOffset: number,
) {
  const view = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new THREE.Vector3().crossVectors(view, right).normalize();
  const next = target.clone().addScaledVector(right, dx).addScaledVector(up, dy);
  const offset = next.clone().sub(center);
  if (offset.length() > maxOffset) next.copy(center).add(offset.setLength(maxOffset));
  return next;
}

export function getCastleInspectionFrame(bounds: THREE.Box3) {
  return {
    center: bounds.getCenter(new THREE.Vector3()),
    radius: Math.max(0.4, bounds.getBoundingSphere(new THREE.Sphere()).radius),
  };
}

function fitOverview(
  bounds: Iterable<THREE.Box3>,
  center: THREE.Vector3,
  yaw: number,
  pitch: number,
  camera: THREE.PerspectiveCamera,
) {
  const view = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const up = new THREE.Vector3().crossVectors(view, right);
  const tanVertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.80;
  const tanHorizontal = tanVertical * camera.aspect * (camera.aspect < 1 ? 1.18 : 1);
  const point = new THREE.Vector3();
  let distance = 1;
  for (const box of bounds) {
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          point.set(x, y, z).sub(center);
          distance = Math.max(distance, point.dot(view) + Math.max(
            Math.abs(point.dot(right)) / tanHorizontal, Math.abs(point.dot(up)) / tanVertical,
          ));
        }
      }
    }
  }
  return distance;
}

function createSkyUniforms(light: boolean) {
  return {
    uZenith: { value: new THREE.Color(light ? 0x2c4b6e : 0x060e1f) },
    uMidSky: { value: new THREE.Color(light ? 0x5c80a2 : 0x152c4d) },
    uHorizon: { value: new THREE.Color(light ? 0xd2c0b2 : 0x304d70) },
    uGlow: { value: new THREE.Color(light ? 0xffe4c2 : 0xc09380) },
    uSunDir: { value: new THREE.Vector3(0.67, 0.09, -0.74).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.13, 0.14, -0.98).normalize() },
    uNightAmount: { value: light ? 0.15 : 1.0 },
    uTime: { value: 0 },
  };
}

function createSkyMaterial(uniforms: ReturnType<typeof createSkyUniforms>) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uNightAmount;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.18, 0.78, h));

        // Low blue-hour twilight horizon band behind the headland (restrained warm champagne edge).
        float sunDot = max(dot(d, normalize(uSunDir)), 0.0);
        float horizonBand = exp(-abs(d.y - 0.02) * 10.5);
        col += uGlow * horizonBand * (0.04 + 0.19 * pow(sunDot, 2.8));
        col += uGlow * pow(sunDot, 22.0) * 0.28 * smoothstep(-0.06, 0.06, d.y);

        // Soft cirrus clouds catching the fading dusk light.
        if (d.y > 0.015) {
          vec2 cuv = d.xz / (d.y + 0.22) * 3.25 + vec2(uTime * 0.0025, 0.0);
          float cloud = smoothstep(0.37, 0.73, fbm(cuv * vec2(1.0, 2.2)));
          float cloudMask = smoothstep(0.02, 0.16, d.y) * (1.0 - smoothstep(0.18, 0.72, d.y));
          vec3 cloudCol = mix(uHorizon * 1.24, uGlow * 0.95, pow(sunDot, 2.4) * 0.55 + 0.12);
          col = mix(col, cloudCol, cloud * cloudMask * 0.54);
        }

        // Delicate silver moon with atmospheric veil.
        float moonDot = max(dot(d, normalize(uMoonDir)), 0.0);
        float moonDisc = smoothstep(0.999948, 0.999959, moonDot);
        float moonHalo = pow(moonDot, 480.0) * 0.14 + pow(moonDot, 18.0) * 0.08;
        col += vec3(0.84, 0.9, 1.0) * moonHalo * uNightAmount;
        col = mix(col, vec3(0.96, 0.95, 0.88), moonDisc * uNightAmount * 0.92);

        // Subtle crisp high-altitude stars.
        if (d.y > 0.12 && uNightAmount > 0.2) {
          vec2 suv = d.xz / (d.y + 0.35) * 140.0;
          vec2 cell = floor(suv);
          vec2 local = fract(suv) - 0.5;
          float rnd = hash(cell);
          if (rnd > 0.992) {
            float twinkle = 0.72 + 0.28 * sin(uTime * 1.8 + rnd * 90.0);
            float star = 1.0 - smoothstep(0.02, 0.24, length(local));
            float fade = smoothstep(0.12, 0.52, d.y) * (1.0 - pow(moonDot, 16.0));
            col += vec3(0.88, 0.93, 1.0) * star * fade * twinkle * uNightAmount * 0.7;
          }
        }

        // Below horizon reflects dusk mist so the lake edge never shows a harsh seam.
        if (d.y < 0.0) {
          col = mix(col, uHorizon * 0.35, smoothstep(0.0, 0.25, -d.y));
        }

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

function createSilhouetteShader(light: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCore: { value: new THREE.Color(light ? 0x1c2834 : 0x070d18) },
      uRim: { value: new THREE.Color(light ? 0x7b96ad : 0x7ea4c9) },
      uMist: { value: new THREE.Color(light ? 0xc0cfd6 : 0x1f3652) },
      uRimStrength: { value: light ? 0.38 : 0.62 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          worldPos = instanceMatrix * worldPos;
          n = mat3(instanceMatrix) * n;
        #endif
        worldPos = modelMatrix * worldPos;
        vWorldPos = worldPos.xyz;
        vNormalW = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCore;
      uniform vec3 uRim;
      uniform vec3 uMist;
      uniform float uRimStrength;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        // Subtle twilight contour rim keeps every towering spire, dome, and wall readable
        // as an ambitious shadow silhouette while hiding all interior beauty until unlocked.
        float ndotv = abs(dot(N, V));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), 2.8);
        float topRim = smoothstep(-0.1, 0.85, N.y) * 0.16;
        float baseMist = (1.0 - smoothstep(-0.2, 6.2, vWorldPos.y)) * 0.30;
        vec3 col = mix(uCore, uMist, baseMist);
        col += uRim * (fresnel * uRimStrength + topRim * 0.34);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    depthWrite: true,
    transparent: false,
  });
}

function createGroundTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#949988';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 9371;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colors = ['#2b333a', '#434c52', '#313d38', '#4c5250', '#242b30'];
  for (let i = 0; i < 3600; i++) {
    ctx.globalAlpha = 0.12 + rand() * 0.24;
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const w = 1 + rand() * 8;
    const h = 1 + rand() * 4;
    ctx.fillRect(rand() * 256, rand() * 256, w, h);
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  return tex;
}

/** Build a sculpted stratified cliff headland that cradles the castle and plunges into the lake. */
function buildHeadlandGeometry(topRx: number, topRz: number, height: number) {
  const radialSegs = 192;
  const heightSegs = 24;
  const geo = new THREE.CylinderGeometry(1, 1.58, height, radialSegs, heightSegs, false);
  const pos = geo.getAttribute('position');
  const colors = new Float32Array(pos.count * 3);
  const color = new THREE.Color();
  const topColor = new THREE.Color(0x4b544d); // subtle highland lichen/stone plateau
  const upperCliff = new THREE.Color(0x777b7d); // pale weathered rock strata
  const lowerCliff = new THREE.Color(0x424a54); // damp shadowed cliff near water
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // [-height/2, height/2]
    const z = pos.getZ(i);
    const t = 1 - (y + height / 2) / height; // 0 at top plateau, 1 at lake floor
    const angle = Math.atan2(z, x);
    const r = Math.hypot(x, z);
    const ledge = Math.sin(angle * 7 + t * 2.2) * 0.065
      + Math.cos(angle * 13 - t * 3.1) * 0.04
      + Math.sin(angle * 3.0 + 0.6) * 0.09 + 0.085 * (hash1(i % (radialSegs + 1) % radialSegs) - 0.5);
    // Lower every vertex (including the top cap center!) onto the exact castle ground plane.
    const edgeDrop = t < 0.02 && r > 0.96 ? -0.16 * (1 + ledge) : 0;
    pos.setY(i, y - height / 2 - 0.04 + edgeDrop);
    if (r < 0.01) {
      color.copy(t < 0.1 ? topColor : lowerCliff);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      continue;
    }
    const nx = x / r;
    const nz = z / r;
    // Keep the top inner plateau flat and wide enough for all 140 elements.
    const terrace = Math.sin(t * Math.PI * 5.0) * 0.035;
    const slopeExpand = t < 0.05 ? 1.0 : 1.0 + ledge * Math.min(1, t * 2.4) + terrace;
    const scaleX = r * topRx * slopeExpand;
    const scaleZ = r * topRz * slopeExpand;
    pos.setX(i, nx * scaleX);
    pos.setZ(i, nz * scaleZ);

    if (t < 0.06) {
      color.copy(topColor);
    } else {
      color.copy(upperCliff).lerp(lowerCliff, Math.min(1, (t - 0.06) / 0.85));
      const strata = 0.65 + 0.22 * Math.sin(t * 28.0 + angle * 2.0)
        + .55 * hash1(i % (radialSegs + 1) % radialSegs) + .18 * hash1(i);
      color.multiplyScalar(strata);
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Seamless ring of ridged terrain. Bake slope lighting once, outside the render loop. */
function buildMountainRing(innerR: number, outerR: number, baseY: number, maxH: number, seed: number) {
  const segments = 1280, rows = 32;
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const distant = innerR > 150;
  const haze = new THREE.Color(distant ? 0x9997a9 : 0x65788e);
  const rock = new THREE.Color(distant ? 0x505a72 : 0x1c3145);
  const snow = new THREE.Color(0xefd9cf);
  const shade = new THREE.Color();
  const field = Float32Array.from({ length: 65536 }, (_, i) => hash1(i + seed * 91));
  const sample = (i: number, j: number) => field[(i + j * 1271) & 65535];
  const ridge = (x: number, y: number, frequency: number) => {
    const u = x * frequency, v = y * frequency;
    const i = Math.floor(u), j = Math.floor(v), next = (i + 1) % frequency;
    const lo = THREE.MathUtils.lerp(sample(i, j), sample(next, j), u - i);
    const hi = THREE.MathUtils.lerp(sample(i, j + 1), sample(next, j + 1), u - i);
    return 1 - Math.abs(2 * THREE.MathUtils.lerp(lo, hi, v - j) - 1);
  };
  for (let i = 0; i < segments; i++) {
    const x = i / segments;
    const angle = x * Math.PI * 2;
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const z = seed + t * .078;
      const u = (x + 1 + .007 * ridge(x, z, 27)) % 1;
      const n = ridge(u, z, 14) * .45 + ridge(u, z, 36) * .27 + ridge(u, z, 89) * .15
        + ridge(u, z, 196) * .08 + ridge(u, z, 513) * .05;
      const height = (.05 + n * n * 1.2) * Math.sin(Math.PI * t);
      const radius = THREE.MathUtils.lerp(innerR, outerR, t) + 8 * ridge(x, seed, 19);
      positions.push(Math.cos(angle) * radius, baseY - 2 + maxH * height, Math.sin(angle) * radius);
      if (j > 0) {
        const a = i * rows + j, b = ((i + 1) % segments) * rows + j;
        indices.push(a - 1, b - 1, a, a, b - 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const normal = new THREE.Vector3();
  const sunset = new THREE.Vector3(.9, .33, -.23).normalize();
  for (let i = 0; i < positions.length / 3; i++) {
    normal.fromBufferAttribute(geo.getAttribute('normal'), i);
    const height = (positions[i * 3 + 1] - baseY) / maxH;
    const sun = Math.max(0, normal.dot(sunset));
    shade.copy(rock).multiplyScalar(.67 + sun * .78);
    if (distant) {
      const frost = THREE.MathUtils.smoothstep(height + normal.y * .16 + field[i] * .07, .53, .73);
      shade.lerp(snow, frost * (.23 + sun * .64));
    }
    shade.lerp(haze, .15 + .68 * Math.exp(-Math.max(0, height) * 7));
    colors.push(shade.r, shade.g, shade.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.deleteAttribute('normal');
  return geo;
}

/** Generate a procedural PMREM environment matching our twilight sky for authentic metal/stone IBL. */
function buildTwilightEnvironment(renderer: THREE.WebGLRenderer, light: boolean) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const uniforms = createSkyUniforms(light);
  const envSkyGeo = new THREE.SphereGeometry(20, 32, 16);
  const envSkyMat = createSkyMaterial(uniforms);
  envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));
  // Subtle warm low bounce disc matching our sunset key for realistic antique brass reflections.
  const sunGeo = new THREE.CircleGeometry(3.2, 16);
  const sunMat = new THREE.MeshBasicMaterial({ color: light ? 0xffe4b8 : 0xe6a36e });
  const sunDisc = new THREE.Mesh(sunGeo, sunMat);
  sunDisc.position.set(11, 2.8, -14);
  sunDisc.lookAt(0, 0, 0);
  envScene.add(sunDisc);
  const target = pmrem.fromScene(envScene, 0.035);
  envSkyGeo.dispose();
  envSkyMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  pmrem.dispose();
  return target;
}

export function mountCastleScene(
  container: HTMLElement,
  initialOwnership: readonly string[],
  onInspect: (id: string) => void,
  onContextLoss: () => void,
  onContextRestore: () => void,
) {
  const releases: (() => void)[] = [];
  let frame = 0;
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    for (const release of releases.reverse()) release();
  };
  try {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    releases.push(() => { renderer.dispose(); canvas.remove(); });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x213247, 0.0048);

    const assets = new THREE.Group();
    scene.add(assets);
    const boundsById = new Map(CASTLE_ELEMENTS.map(element => [element.id, getCastleElementBounds(element)]));
    const closeupBounds = new Map(CASTLE_ELEMENTS.flatMap(element => {
      if (element.anchor[1] < 1.5) return [];
      const primitives = element.primitives.filter(item => item.position[1] >= -0.4);
      if (!primitives.length) return [];
      return [[element.id, getCastleElementBounds({ ...element, primitives })] as const];
    }));
    const worldBounds = new THREE.Box3();
    for (const bounds of boundsById.values()) worldBounds.union(bounds);
    const world = getCastleInspectionFrame(worldBounds);
    const span = worldBounds.getSize(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera(34, 1, 0.2, 900);

    // Sky dome + procedural IBL environment map
    const isInitiallyLight = !document.documentElement.classList.contains('dark');
    const skyUniforms = createSkyUniforms(isInitiallyLight);
    const skyGeo = new THREE.SphereGeometry(420, 36, 20);
    const skyMat = createSkyMaterial(skyUniforms);
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = false;
    scene.add(skyMesh);
    releases.push(() => { skyGeo.dispose(); skyMat.dispose(); });

    let envTarget = buildTwilightEnvironment(renderer, isInitiallyLight);
    scene.environment = envTarget.texture;
    releases.push(() => envTarget.dispose());

    // Selection indicator corners (kept subtle gold, never obscures piece center)
    const corners: number[] = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      corners.push(x,y,z, x*.72,y,z, x,y,z, x,y*.72,z, x,y,z, x,y,z*.72);
    }
    const bracketGeometry = new THREE.BufferGeometry();
    bracketGeometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    const bracketMaterial = new THREE.LineBasicMaterial({
      color: 0xe6c77c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9, fog: false, toneMapped: false,
    });
    const selection = new THREE.LineSegments(bracketGeometry, bracketMaterial);
    selection.renderOrder = 3;
    selection.visible = false;
    scene.add(selection);
    releases.push(() => { bracketGeometry.dispose(); bracketMaterial.dispose(); });

    // Materials: realistic PBR for unlocked pieces, single unified shadow silhouette for unbuilt pieces.
    const textures = createCastleMaterials();
    releases.push(textures.dispose);
    // Scale the tile in metres per instance. A tall keep and a low parapet share
    // the same stone courses, including the matching bump and roughness maps.
    for (const material of [textures.materials.stone, textures.materials.slate]) {
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
          #include <uv_vertex>
          #ifdef USE_INSTANCING
            vec3 span = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            vec2 tile = max(vec2(1.), vec2(max(span.x, span.z) * .62, span.y * .39));
            vMapUv *= tile;
            vBumpMapUv *= tile;
            #ifdef USE_ROUGHNESSMAP
              vRoughnessMapUv *= tile;
            #endif
            #ifdef USE_SPECULARMAP
              vSpecularMapUv *= tile;
            #endif
          #endif
        `);
      };
    }
    // Align the pointed transom and pane by hashing the horizontal location alone.
    const dimGlass = textures.materials.glass.clone();
    dimGlass.emissiveIntensity *= .075;
    dimGlass.color.setHex(0x29374a);
    releases.push(() => dimGlass.dispose());
    const shadowMaterial = createSilhouetteShader(isInitiallyLight);
    releases.push(() => shadowMaterial.dispose());

    // Grounded sculpted cliff headland (replaces floating pancake cylinder!)
    const groundTexture = createGroundTexture();
    if (groundTexture) releases.push(() => groundTexture.dispose());
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: groundTexture,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.45,
    });
    const headlandGeo = buildHeadlandGeometry(span.x * 0.62, span.z * 0.59, Math.abs(LAKE_Y) + 1.5);
    const ground = new THREE.Mesh(headlandGeo, groundMaterial);
    ground.position.set(world.center.x, 0, world.center.z);
    ground.receiveShadow = true;
    ground.castShadow = false;
    scene.add(ground);
    releases.push(() => { groundMaterial.dispose(); headlandGeo.dispose(); });

    // Outer shoulder alpine spruce grove framing the headland cliffs (never blocks gate or keep)
    const pineTrunkGeo = new THREE.CylinderGeometry(0.09, 0.15, 1.0, 8);
    const pineTierGeo = new THREE.ConeGeometry(0.7, 1.16, 24, 2);
    const branches = pineTierGeo.getAttribute('position');
    for (let i = 0; i < branches.count; i++) {
      const angle = Math.atan2(branches.getX(i), branches.getZ(i));
      const branch = hash1((Math.round(angle * 12 / Math.PI) + 24) % 24);
      const width = .64 + branch * .56;
      branches.setXYZ(i, branches.getX(i) * width, branches.getY(i) - branch * .29, branches.getZ(i) * width);
    }
    pineTierGeo.computeVertexNormals();
    const pineTrunkMat = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.96 });
    const pineFoliageMat = new THREE.MeshStandardMaterial({
      color: 0x16261d,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    const pineCount = 192;
    const pineTiers = 5;
    const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCount);
    const pineFoliage = new THREE.InstancedMesh(pineTierGeo, pineFoliageMat, pineCount * pineTiers);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < 250 && placed < pineCount; i++) {
      const a = (i / 250) * Math.PI * 2 + hash1(i) * 0.08;
      // Leave the grand front approach staircase clear (centered around +Z, a ≈ π/2).
      const frontDist = Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)));
      if (frontDist < 0.44) continue;
      const rx = span.x * (0.64 + hash1(i * 3.1) * 0.14);
      const rz = span.z * (0.61 + hash1(i * 4.7) * 0.14);
      const px = world.center.x + Math.cos(a) * rx;
      const pz = world.center.z + Math.sin(a) * rz;
      // Sink the roots into the shoulder, including the uneven outer ledges.
      const py = -1.3 - Math.max(rx / span.x - .64, rz / span.z - .61) * 22;
      const scale = 0.42 + hash1(i * 5.9) * 0.92;
      dummy.position.set(px, py + 0.5 * scale, pz);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      pineTrunks.setMatrixAt(placed, dummy.matrix);
      for (let t = 0; t < pineTiers; t++) {
        dummy.position.set(px + (hash1(i * 11 + t) - 0.5) * 0.1, py + (1.05 + t * 0.62) * scale, pz + (hash1(i * 13 + t) - 0.5) * 0.1);
        dummy.rotation.set(0, a + t * 1.1, 0);
        const w = scale * (1.02 - t * 0.17);
        dummy.scale.set(w, scale * (0.95 + t * 0.06), w);
        dummy.updateMatrix();
        pineFoliage.setMatrixAt(placed * pineTiers + t, dummy.matrix);
      }
      placed++;
    }
    pineTrunks.count = placed;
    pineFoliage.count = placed * pineTiers;
    pineTrunks.instanceMatrix.needsUpdate = true;
    pineFoliage.instanceMatrix.needsUpdate = true;
    pineTrunks.receiveShadow = pineFoliage.receiveShadow = true;
    pineFoliage.castShadow = true;
    const envGroup = new THREE.Group();
    envGroup.add(pineTrunks, pineFoliage);
    scene.add(envGroup);
    releases.push(() => {
      pineTrunks.dispose();
      pineFoliage.dispose();
      pineTrunkGeo.dispose();
      pineTierGeo.dispose();
      pineTrunkMat.dispose();
      pineFoliageMat.dispose();
    });

    // Vast reflective twilight alpine lake blending smoothly into distance fog
    const lakeGeo = new THREE.CircleGeometry(390, 64);
    const lakeUniforms = {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(isInitiallyLight ? 0x628899 : 0x223b56) },
      uDeep: { value: new THREE.Color(isInitiallyLight ? 0x385769 : 0x0a1524) },
      uGlow: { value: new THREE.Color(isInitiallyLight ? 0xf2cfa0 : 0x99807c) },
      uSunDir: { value: skyUniforms.uSunDir.value },
    };
    const lakeMat = new THREE.ShaderMaterial({
      uniforms: lakeUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uGlow;
        uniform vec3 uSunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float dist = length(vWorldPos.xz);
          float w1 = sin(vWorldPos.x * 2.74 + uTime * 0.55) * cos(vWorldPos.z * 4.31 - uTime * 0.42);
          float w2 = sin(vWorldPos.x * 0.52 - vWorldPos.z * 1.91 + uTime * 0.85);
          float ripple = sin(vWorldPos.z * 8.3 + sin(vWorldPos.x * .87) + w1 + uTime);
          vec3 N = normalize(vec3(w1 * 0.011 + w2 * 0.009, 1.0, w2 * 0.018 + ripple * .012));
          float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.6);
          vec3 refl = reflect(-V, N);
          float sunSpec = pow(max(dot(refl, normalize(uSunDir)), 0.0), 26.0);
          float broadGlow = pow(max(dot(refl, normalize(uSunDir)), 0.0), 4.0) * 0.18;
          vec3 col = mix(uDeep, uShallow, fresnel * 0.85);
          col += uGlow * (sunSpec * 0.39 + broadGlow) * (1.0 - smoothstep(210.0, 380.0, dist));
          // Blend seamlessly into twilight mist toward the horizon mountains
          col = mix(col, mix(uShallow, uGlow * 0.42, 0.25), smoothstep(42.0, 138.0, dist));
          float shoreline = smoothstep(65., 117., dist + 2. * ripple);
          col = mix(col, uShallow * 1.42, shoreline * .85);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.rotation.x = -Math.PI / 2;
    lake.position.y = LAKE_Y;
    envGroup.add(lake);
    releases.push(() => { lakeGeo.dispose(); lakeMat.dispose(); });

    // Layered 3D alpine mountain ridges encircling the lake (softer & lower so the spires own the sky!)
    const nearRidgeGeo = buildMountainRing(115, 190, LAKE_Y, 21, 1.2);
    const farRidgeGeo = buildMountainRing(185, 290, LAKE_Y, 57, 4.1);
    const nearRidgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
    const farRidgeMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
    // Break up the large interpolated facets with fine, world-anchored scree.
    for (const material of [nearRidgeMat, farRidgeMat]) {
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 vCrag;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n vCrag = position;');
        shader.fragmentShader = `
          varying vec3 vCrag;
          float mineral(vec3 p) {
            vec3 i = floor(p);
            vec3 f = smoothstep(vec3(0.), vec3(1.), fract(p));
            vec4 h = dot(i, vec3(1., 79., 137.)) + vec4(0.,1.,79.,80.);
            vec4 a = mix(fract(sin(h)*43147.9), fract(sin(h+137.)*43147.9), f.z);
            return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
          }
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
          #include <color_fragment>
          vec3 p = vCrag * vec3(1.2,.8,1.2);
          float grit = mineral(p) * .55 + mineral(p*2.7) * .3 + mineral(p*6.3) * .15;
          diffuseColor.rgb *= 1. + (grit - .5) * .78 * smoothstep(-10.,18.,vCrag.y);
        `);
      };
    }
    const nearRidge = new THREE.Mesh(nearRidgeGeo, nearRidgeMat);
    const farRidge = new THREE.Mesh(farRidgeGeo, farRidgeMat);
    envGroup.add(nearRidge, farRidge);
    releases.push(() => { nearRidgeGeo.dispose(); farRidgeGeo.dispose(); nearRidgeMat.dispose(); farRidgeMat.dispose(); });

    // Soft translucent valley mist ribbon curling along the headland base for monumental scale
    const mistGeo = new THREE.CylinderGeometry(42, 74, 10, 48, 1, true);
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(isInitiallyLight ? 0xdde6e8 : 0x3b536e) },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vertFade = sin(vUv.y * 3.14159);
          float wisp = 0.62 + 0.38 * sin(vUv.x * 18.84 + uTime * 0.14) * cos(vUv.x * 31.4 - uTime * 0.09);
          gl_FragColor = vec4(uColor, vertFade * wisp * 0.18);
        }
      `,
    });
    const mistRing = new THREE.Mesh(mistGeo, mistMat);
    mistRing.position.set(world.center.x, LAKE_Y + 4.8, world.center.z);
    envGroup.add(mistRing);
    releases.push(() => { mistGeo.dispose(); mistMat.dispose(); });

    // Cinematic three-point Blue Hour architectural lighting
    const ambient = new THREE.HemisphereLight(0x88acd4, 0x3d3632, 1.05);
    scene.add(ambient);
    const sunKey = new THREE.DirectionalLight(0xffcb8c, 2.55);
    sunKey.position.set(world.radius * 1.85, world.radius * 0.83, world.radius * 0.68);
    sunKey.castShadow = true;
    sunKey.shadow.mapSize.set(2048, 2048);
    sunKey.shadow.camera.left = sunKey.shadow.camera.bottom = -world.radius * 1.05;
    sunKey.shadow.camera.right = sunKey.shadow.camera.top = world.radius * 1.05;
    sunKey.shadow.camera.far = world.radius * 4.5;
    sunKey.shadow.normalBias = 0.04;
    sunKey.shadow.radius = 2.5;
    scene.add(sunKey);
    releases.push(() => sunKey.shadow.dispose());
    const skyFill = new THREE.DirectionalLight(0xb4c9e8, 0.73);
    skyFill.position.set(-world.radius * 1.5, world.radius * 1.25, world.radius * 1.2);
    scene.add(skyFill);
    const rim = new THREE.DirectionalLight(0xc8dcf5, 0.85);
    rim.position.set(-world.radius * 1.2, world.radius * 0.65, -world.radius * 1.1);
    scene.add(rim);

    const geometries = new Map<CastleShape, THREE.BufferGeometry>();
    releases.push(() => geometries.forEach(geometry => geometry.dispose()));
    const geometryFor = (shape: CastleShape) => {
      let geometry = geometries.get(shape);
      if (!geometry) {
        geometry = createCastleGeometry(shape, 'scene');
        geometries.set(shape, geometry);
      }
      return geometry;
    };
    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const beacons = new Map<string, { mesh: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>; started: number }>();
    const beaconGeometry = new THREE.CylinderGeometry(0.45, 0.06, 8, 16, 1, true);
    const removeBeacon = (id: string) => {
      const beacon = beacons.get(id);
      if (!beacon) return;
      scene.remove(beacon.mesh);
      beacon.mesh.material.dispose();
      beacons.delete(id);
    };
    releases.push(() => { beacons.forEach((_, id) => removeBeacon(id)); beaconGeometry.dispose(); });
    const flash = (id: string) => {
      const bounds = boundsById.get(id);
      if (!bounds || motionPreference.matches) return;
      removeBeacon(id);
      const material = new THREE.MeshBasicMaterial({
        color: 0xeed08e, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(beaconGeometry, material);
      mesh.position.copy(bounds.getCenter(new THREE.Vector3()));
      mesh.position.y = bounds.max.y + 3.5;
      scene.add(mesh);
      beacons.set(id, { mesh, started: performance.now() });
    };

    let owned = new Set<string>();
    let dirty = true;
    let currentLight = isInitiallyLight;
    const updateTheme = () => {
      const light = !document.documentElement.classList.contains('dark');
      if (light !== currentLight) {
        currentLight = light;
        const nextEnv = buildTwilightEnvironment(renderer, light);
        envTarget.dispose();
        envTarget = nextEnv;
        scene.environment = envTarget.texture;
      }
      const fogHex = light ? 0xb7c9d4 : 0x1b2e46;
      (scene.fog as THREE.FogExp2).color.setHex(fogHex);
      (scene.fog as THREE.FogExp2).density = light ? 0.0042 : 0.0046;
      skyUniforms.uZenith.value.setHex(light ? 0x2c4b6e : 0x060e1f);
      skyUniforms.uMidSky.value.setHex(light ? 0x5c80a2 : 0x152c4d);
      skyUniforms.uHorizon.value.setHex(light ? 0xd2c0b2 : 0x304d70);
      skyUniforms.uGlow.value.setHex(light ? 0xffe4c2 : 0xc09380);
      skyUniforms.uNightAmount.value = light ? 0.15 : 1.0;

      shadowMaterial.uniforms.uCore.value.setHex(light ? 0x1c2834 : 0x070d18);
      shadowMaterial.uniforms.uRim.value.setHex(light ? 0x7b96ad : 0x7ea4c9);
      shadowMaterial.uniforms.uMist.value.setHex(light ? 0xc0cfd6 : 0x1f3652);
      shadowMaterial.uniforms.uRimStrength.value = light ? 0.38 : 0.62;

      lakeUniforms.uShallow.value.setHex(light ? 0x628899 : 0x223b56);
      lakeUniforms.uDeep.value.setHex(light ? 0x385769 : 0x0a1524);
      lakeUniforms.uGlow.value.setHex(light ? 0xf2cfa0 : 0x99807c);

      nearRidgeMat.color.setHex(light ? 0xbfd0db : 0xffffff);
      farRidgeMat.color.setHex(light ? 0xd6e2ea : 0xd0dced);
      mistMat.uniforms.uColor.value.setHex(light ? 0xdde6e8 : 0x3b536e);

      ambient.color.setHex(light ? 0xf2ede4 : 0x88acd4);
      ambient.groundColor.setHex(light ? 0x686e68 : 0x3d3632);
      ambient.intensity = light ? 1.25 : 1.05;
      sunKey.color.setHex(light ? 0xffe4bc : 0xffcb8c);
      sunKey.intensity = light ? 2.85 : 2.55;
      dirty = true;
    };
    const themeObserver = new MutationObserver(updateTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    releases.push(() => themeObserver.disconnect());

    let hasWater = false;
    const onMotionChange = () => { dirty = true; };
    motionPreference.addEventListener('change', onMotionChange);
    releases.push(() => motionPreference.removeEventListener('change', onMotionChange));
    const picks = new Map<THREE.Object3D, readonly string[]>();
    const moving: { pivot: THREE.Group; joint: NonNullable<ModelPrimitive['joint']> }[] = [];
    const clearAssets = () => {
      for (const object of picks.keys()) if (object instanceof THREE.InstancedMesh) object.dispose();
      assets.clear();
      picks.clear();
      moving.length = 0;
    };
    releases.push(clearAssets);
    let selectedId: string | undefined;
    let isolatedId: string | undefined;
    const updateOwnership = (ids: readonly string[], celebrate = true, isolate?: string) => {
      const next = new Set(ids.filter(id => boundsById.has(id)));
      if (isolatedId === isolate && celebrate && next.size === owned.size && [...next].every(id => owned.has(id))) return;
      isolatedId = isolate;
      ground.visible = envGroup.visible = !isolate;
      selection.visible = !!selectedId && !isolate;
      if (celebrate) for (const id of next) if (!owned.has(id)) flash(id);
      for (const id of beacons.keys()) if (!next.has(id)) removeBeacon(id);
      owned = next;
      clearAssets();
      dirty = true;
      renderer.shadowMap.needsUpdate = true;
      hasWater = false;
      let hasEmissiveAnimation = false;
      type Instance = { id: string; position: THREE.Vector3; primitive: ModelPrimitive };
      const batches = new Map<string, { material: THREE.Material; items: Instance[]; isShadow: boolean }>();
      for (const element of CASTLE_ELEMENTS) {
        if (isolate && element.id !== isolate) continue;
        // Strict mystery rule: unbuilt pieces ALWAYS appear as a mysterious dark shadow silhouette
        // in the 3D scene until actually unlocked, even when selected or isolated.
        const built = owned.has(element.id);
        const anchor = new THREE.Vector3(...element.anchor);
        for (const primitive of element.primitives) {
          const dim = built && primitive.material === 'glass'
            && hash1((anchor.x + primitive.position[0]) * 17 + (anchor.z + primitive.position[2]) * 31) < .36;
          const material = !built ? shadowMaterial : dim ? dimGlass : textures.materials[primitive.material];
          if (built && primitive.material === 'water') hasWater = true;
          if (built && (primitive.material === 'flame' || primitive.material === 'ember')) hasEmissiveAnimation = true;
          const position = new THREE.Vector3(...primitive.position).add(anchor);
          const joint = primitive.joint;
          if (built && joint) {
            const pivot = new THREE.Group();
            pivot.position.set(...joint.pivot).add(anchor);
            const mesh = new THREE.Mesh(geometryFor(primitive.shape), material);
            mesh.position.copy(position).sub(pivot.position);
            mesh.scale.set(...primitive.size);
            if (primitive.rotation) mesh.rotation.set(...primitive.rotation);
            mesh.castShadow = mesh.receiveShadow = true;
            pivot.add(mesh);
            assets.add(pivot);
            picks.set(mesh, [element.id]);
            moving.push({ pivot, joint });
            continue;
          }
          const key = `${primitive.shape}:${built ? (dim ? 'dimGlass' : primitive.material) : 'shadow'}`;
          let batch = batches.get(key);
          if (!batch) {
            batch = { material, items: [], isShadow: !built };
            batches.set(key, batch);
          }
          batch.items.push({ id: element.id, position, primitive });
        }
      }
      const transform = new THREE.Object3D();
      for (const { material, items, isShadow } of batches.values()) {
        const mesh = new THREE.InstancedMesh(geometryFor(items[0].primitive.shape), material, items.length);
        items.forEach(({ position, primitive }, index) => {
          transform.position.copy(position);
          transform.scale.set(...primitive.size);
          transform.rotation.set(...(primitive.rotation ?? [0, 0, 0]));
          transform.updateMatrix();
          mesh.setMatrixAt(index, transform.matrix);
        });
        mesh.castShadow = true;
        mesh.receiveShadow = !isShadow;
        mesh.computeBoundingSphere();
        assets.add(mesh);
        picks.set(mesh, items.map(item => item.id));
      }
      assets.userData.hasEmissiveAnimation = hasEmissiveAnimation;
    };
    updateOwnership(initialOwnership, false);

    // Monumental low-angle overview showcasing the rising spires against the twilight horizon.
    const overviewTarget = world.center.clone();
    overviewTarget.y = worldBounds.min.y + span.y * OVERVIEW_TARGET_HEIGHT;
    const target = overviewTarget.clone();
    const desiredTarget = target.clone();
    let yaw = OVERVIEW_YAW;
    let pitch = OVERVIEW_PITCH;
    let atOverview = true;
    let distance = 0;
    let desiredDistance = 0;
    let lost = false;
    let inViewport = true;
    const fitDistance = (radius: number) => {
      const halfVertical = THREE.MathUtils.degToRad(camera.fov / 2);
      const halfHorizontal = Math.atan(Math.tan(halfVertical) * camera.aspect);
      return radius / Math.sin(Math.min(halfVertical, halfHorizontal));
    };
    const inspect = (id: string) => {
      const bounds = boundsById.get(id);
      if (!bounds) return;
      atOverview = false;
      selectedId = id;
      dirty = true;
      bounds.getCenter(selection.position);
      bounds.getSize(selection.scale).multiplyScalar(0.5).addScalar(0.08);
      selection.visible = !isolatedId;
      const framing = getCastleInspectionFrame(closeupBounds.get(id) ?? bounds);
      desiredTarget.copy(framing.center);
      const { x, z } = framing.center;
      if (Math.hypot(x, z) > 6) yaw = Math.atan2(x, z) - 0.24;
      pitch = framing.radius > 5 ? 0.28 : 0.42;
      desiredDistance = Math.max(3.5, fitDistance(framing.radius) * 1.15);
    };
    const reset = () => {
      selectedId = undefined;
      selection.visible = false;
      atOverview = true;
      yaw = OVERVIEW_YAW;
      pitch = OVERVIEW_PITCH;
      desiredTarget.copy(overviewTarget);
      desiredDistance = fitOverview(boundsById.values(), overviewTarget, yaw, pitch, camera);
      dirty = true;
    };
    const command = (action: CastleCameraCommand) => {
      if (action === 'reset') return reset();
      atOverview = false;
      if (action === 'left') yaw -= 0.22;
      if (action === 'right') yaw += 0.22;
      if (action === 'in') desiredDistance = Math.max(2.2, desiredDistance * 0.85);
      if (action === 'out') desiredDistance = Math.min(fitDistance(world.radius) * 1.45, desiredDistance * 1.18);
      if (action.startsWith('pan-')) {
        const step = Math.max(0.12, distance * 0.055);
        const dx = action === 'pan-left' ? -step : action === 'pan-right' ? step : 0;
        const dy = action === 'pan-up' ? step : action === 'pan-down' ? -step : 0;
        desiredTarget.copy(panCastleTarget(desiredTarget, world.center, yaw, pitch, dx, dy, world.radius * 0.85));
      }
      dirty = true;
    };
    const resize = () => {
      if (lost || !container.clientWidth || !container.clientHeight) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      const firstLayout = distance === 0;
      const oldFit = fitDistance(world.radius);
      renderer.setSize(width, height, false);
      dirty = true;
      camera.aspect = width / height;
      // Keep the camera out of the distant valley fog on narrow displays.
      camera.fov = THREE.MathUtils.clamp(34 / camera.aspect, 34, 53);
      camera.updateProjectionMatrix();
      if (selectedId) inspect(selectedId);
      else if (firstLayout || atOverview) reset();
      else desiredDistance *= fitDistance(world.radius) / oldFit;
      if (firstLayout) distance = desiredDistance;
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    releases.push(() => resizeObserver.disconnect());
    resize();
    const visibilityObserver = new IntersectionObserver(entries => {
      inViewport = entries[0]?.isIntersecting ?? true;
      dirty = true;
    });
    visibilityObserver.observe(container);
    releases.push(() => visibilityObserver.disconnect());

    const clickable = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointer: { id: number; startX: number; startY: number; x: number; y: number; dragged: boolean } | undefined;
    const down = (event: PointerEvent) => {
      if (event.button !== 0 || pointer) return;
      pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, dragged: false };
      canvas.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      pointer.dragged ||= Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY) > 5;
      if (pointer.dragged) {
        atOverview = false;
        dirty = true;
        yaw -= (event.clientX - pointer.x) * 0.0075;
        pitch = THREE.MathUtils.clamp(pitch + (event.clientY - pointer.y) * 0.0055, 0.06, 1.28);
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    const cancel = (event: PointerEvent) => { if (pointer?.id === event.pointerId) pointer = undefined; };
    const up = (event: PointerEvent) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      const dragged = pointer.dragged;
      pointer = undefined;
      if (dragged || lost) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerNdc.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
      clickable.setFromCamera(pointerNdc, camera);
      const hit = clickable.intersectObject(assets, true)[0];
      const id = hit && picks.get(hit.object)?.[hit.instanceId ?? 0];
      if (id) { inspect(id); onInspect(id); }
    };
    const wheel = (event: WheelEvent) => {
      if (lost || (!event.deltaX && !event.deltaY)) return;
      event.preventDefault();
      atOverview = false;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? container.clientHeight : 1;
      const deltaX = event.deltaX * unit;
      const deltaY = event.deltaY * unit;
      if (event.shiftKey || event.ctrlKey) {
        desiredDistance = THREE.MathUtils.clamp(desiredDistance * Math.exp((deltaY || deltaX) * 0.001), 2.2, fitDistance(world.radius) * 1.45);
      } else {
        const scale = Math.max(0.0012, distance * 0.0012);
        desiredTarget.copy(panCastleTarget(
          desiredTarget, world.center, yaw, pitch,
          -deltaX * scale, -deltaY * scale, world.radius * 0.85,
        ));
      }
      dirty = true;
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      lost = true;
      cancelAnimationFrame(frame);
      onContextLoss();
    };
    const listen = <K extends keyof HTMLElementEventMap>(name: K, handler: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
      canvas.addEventListener(name, handler, options);
      releases.push(() => canvas.removeEventListener(name, handler, options));
    };
    listen('pointerdown', down);
    listen('pointermove', move);
    listen('pointerup', up);
    listen('pointercancel', cancel);
    listen('lostpointercapture', cancel);
    listen('wheel', wheel, { passive: false });
    canvas.addEventListener('webglcontextlost', contextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestore);
    releases.push(() => {
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestore);
    });

    let lastTime = performance.now();
    let lastRenderTime = -Infinity;
    let elapsed = 0;
    const tick = (now: number) => {
      if (lost || disposed) return;
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.075, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      if (!inViewport || document.hidden || !distance) return;
      const reduced = motionPreference.matches;
      const transitioning = Math.abs(distance - desiredDistance) > 0.002 || target.distanceToSquared(desiredTarget) > 0.000004;
      if (!reduced) elapsed += dt;
      if (!dirty && !transitioning && !beacons.size) {
        if (reduced) return;
        // Keep subtle twilight lake ripples, mist drift, and stars breathing smoothly at 30fps.
        if (now - lastRenderTime < 1000 / 30 - 1) return;
      }
      lastRenderTime = now;
      dirty = false;
      const easing = reduced ? 1 : 1 - Math.exp(-dt * 8);
      distance = THREE.MathUtils.lerp(distance, desiredDistance, easing);
      target.lerp(desiredTarget, easing);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        .multiplyScalar(distance).add(target);
      camera.lookAt(target);
      for (const { pivot, joint } of moving) {
        const rotation = reduced ? 0 : Math.sin(elapsed * joint.speed + (joint.phase ?? 0)) * joint.amplitude;
        if (pivot.rotation[joint.axis] !== rotation) {
          pivot.rotation[joint.axis] = rotation;
          renderer.shadowMap.needsUpdate = true;
        }
      }
      skyUniforms.uTime.value = elapsed;
      lakeUniforms.uTime.value = elapsed;
      mistMat.uniforms.uTime.value = elapsed;
      if (hasWater) textures.waterTexture.offset.set(elapsed * 0.025 % 1, elapsed * 0.012 % 1);
      if (assets.userData.hasEmissiveAnimation) {
        textures.materials.flame.emissiveIntensity = reduced ? 1.45 : 1.2 + Math.sin(elapsed * 4.2) * 0.28;
        textures.materials.ember.emissiveIntensity = reduced ? 1.55 : 1.35 + Math.sin(elapsed * 2.6 + 0.8) * 0.32;
      }
      for (const [id, beacon] of beacons) {
        const life = (now - beacon.started) / 900;
        if (reduced || life >= 1) removeBeacon(id);
        else beacon.mesh.material.opacity = Math.sin(life * Math.PI) * 0.65;
      }
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(tick);
    return { updateOwnership, inspect, command, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
