import {
  CanvasTexture, MeshPhongMaterial, MeshStandardMaterial, NoColorSpace,
  RepeatWrapping, SRGBColorSpace,
} from 'three';

export const CASTLE_PATTERN_KEYS = [
  'stone', 'timber', 'slate', 'gold', 'water', 'banner', 'mastiffPelt',
  'catPelt', 'falconFeather', 'wyvernScale',
] as const;
export type CastlePattern = typeof CASTLE_PATTERN_KEYS[number];
export type CastleMaterial = CastlePattern | 'iron' | 'stallionPelt' | 'glass' | 'flame' | 'ember' | 'greenery';
type SurfaceChannel = 'color' | 'bump' | 'roughness' | 'specular';
type TileKey = CastlePattern | 'glass' | 'greenery';
export type CastleCanvasFactory = () => HTMLCanvasElement;
export const CASTLE_TILE_SIZE = 256;

export const CASTLE_MATERIAL_COLORS: Record<CastleMaterial, string> = {
  stone: '#c4baac', timber: '#4a3626', slate: '#26282c', gold: '#c49e5e',
  water: '#1d3d4f', banner: '#5c2232', mastiffPelt: '#69503e', catPelt: '#dfd1b8',
  falconFeather: '#687178', wyvernScale: '#383d46', iron: '#282e36',
  stallionPelt: '#59362c', glass: '#e9bd78', flame: '#ffaa54', ember: '#75d4f5', greenery: '#233829',
};

const palettes: Record<TileKey, readonly string[]> = {
  stone: ['#8f8679', '#cbc1b2', '#bfb4a4', '#b2a797', '#d6cdc0'],
  timber: ['#2a1e17', '#4e3928', '#412f21', '#5a4330', '#36271d'],
  slate: ['#1a1c20', '#272a2f', '#31343a', '#212328', '#3c4047'],
  gold: ['#8f6d38', '#c6a160', '#dbbc7e', '#aa8547', '#755628'],
  water: ['#102433', '#1e3f52', '#2d576b', '#163143', '#437083'],
  banner: ['#3a1620', '#5c2232', '#6e2b3e', '#4b1b28', '#b89456'],
  mastiffPelt: ['#5d4738', '#3c2e26', '#795d46', '#4b453d', '#2b2624'],
  catPelt: ['#e3d8c4', '#b06d3b', '#3a353c', '#ede4d4', '#9e7861'],
  falconFeather: ['#3f4954', '#6d7580', '#2e3741', '#95958f', '#525e68'],
  wyvernScale: ['#1f222c', '#373e48', '#474c58', '#2f343e', '#5d5853'],
  glass: ['#261e18', '#ffdf9e', '#e3a14c', '#b86d28', '#fff0c8'],
  greenery: ['#142218', '#213627', '#1c2f22', '#2b4532', '#34523b'],
};

/** Shared pattern source. Surface data repeats the color tile's feature placement. */
export function drawCastleTile(
  canvas: HTMLCanvasElement, key: TileKey, channel: SurfaceChannel = 'color',
) {
  const size = CASTLE_TILE_SIZE;
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not initialize castle texture canvas');
  const seedBase = key === 'glass' ? 11 : key === 'greenery' ? 12 : CASTLE_PATTERN_KEYS.indexOf(key) + 1;
  let seed = 7919 * seedBase;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const palette = channel === 'color' ? palettes[key]
    : channel === 'bump' ? ['#424242', '#a8a8a8', '#9c9c9c', '#909090', '#bdbdbd']
    : channel === 'roughness' ? ['#f0f0f0', '#b8b8b8', '#cfcfcf', '#c4c4c4', '#dadada']
    : ['#262626', '#4d4d4d', '#737373', '#5c5c5c', '#969696'];
  const fill = (color: string, x: number, y: number, width: number, height: number) => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  };
  const stroke = (color: string, width: number) => {
    context.strokeStyle = color;
    context.lineWidth = width;
    context.stroke();
  };
  fill(palette[0], 0, 0, size, size);

  if (key === 'stone') {
    // Refined coursed alpine limestone ashlar with subtle mortar and varied stone lengths.
    const rowCount = 12;
    const rowH = size / rowCount;
    for (let row = 0; row < rowCount; row++) {
      const y = row * rowH;
      let x = -((row * 29) % 44);
      while (x < size) {
        const w = 34 + Math.floor(random() * 26);
        context.fillStyle = palette[1 + Math.floor(random() * 4)];
        context.fillRect(x + 1, y + 1, w - 2, rowH - 2);
        // Subtle bevel highlight on top course edge and shadow underneath.
        context.globalAlpha = channel === 'color' ? 0.16 : 0.25;
        fill(palette[4], x + 1, y + 1, w - 2, 1.5);
        context.globalAlpha = channel === 'color' ? 0.18 : 0.3;
        fill(palette[0], x + 1, y + rowH - 2.5, w - 2, 1.5);
        context.globalAlpha = 1;
        x += w;
      }
    }
    // Delicate mineral flecking and vertical rain-wash weathering.
    for (let i = 0; i < 18; i++) {
      const sx = random() * size;
      const grad = context.createLinearGradient(sx, 0, sx, size);
      grad.addColorStop(0, palette[0]);
      grad.addColorStop(1, 'transparent');
      context.globalAlpha = channel === 'color' ? 0.08 : 0.06;
      fill(grad as unknown as string, sx, 0, 8 + random() * 22, size);
    }
    for (let i = 0; i < 1800; i++) {
      context.globalAlpha = 0.07 + random() * 0.12;
      fill(palette[i % 5], random() * size, random() * size, 1.5 + random() * 2, 1 + random() * 1.5);
    }
    context.globalAlpha = 1;
  } else if (key === 'timber') {
    for (let plank = 0; plank < 10; plank++) {
      const x = plank * (size / 10);
      const pw = size / 10;
      fill(palette[plank % 3 + 1], x + 1, 0, pw - 2, size);
      for (let grain = 0; grain < 10; grain++) {
        const line = x + 2 + random() * (pw - 4);
        context.beginPath();
        context.moveTo(line, 0);
        context.bezierCurveTo(line + (random() - 0.5) * 4, size * 0.35, line + (random() - 0.5) * 4, size * 0.7, line, size);
        context.globalAlpha = 0.25 + random() * 0.35;
        stroke(palette[grain % 2 === 0 ? 0 : 4], 0.5 + random() * 0.9);
      }
      context.globalAlpha = 0.55;
      for (const y of [8, size - 8]) {
        context.beginPath();
        context.arc(x + pw / 2, y, 1.6, 0, Math.PI * 2);
        context.fillStyle = channel === 'color' ? '#25262a' : palette[4];
        context.fill();
      }
      context.globalAlpha = 1;
    }
  } else if (key === 'slate') {
    // Authentic fine European overlapping cut-slate roof shingles.
    const rows = 16;
    const cols = 16;
    const sh = size / rows;
    const sw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (sw / 2);
      for (let c = -1; c <= cols; c++) {
        const x = c * sw + offset;
        const y = r * sh;
        context.fillStyle = palette[1 + Math.floor(random() * 4)];
        context.fillRect(x + 0.8, y + 0.8, sw - 1.6, sh - 1.2);
        // Subtle lower-edge overlap lip and split-slate grain.
        context.globalAlpha = 0.48;
        fill(palette[0], x, y + sh - 1.8, sw, 1.8);
        context.globalAlpha = 0.12;
        fill(palette[4], x + 1, y + 1, sw - 2, 1.1);
        if (random() > 0.45) {
          context.globalAlpha = 0.16;
          fill(palette[0], x + 2 + random() * (sw - 4), y + 2, 1, sh - 4);
        }
        context.globalAlpha = 1;
      }
    }
    for (let i = 0; i < 1200; i++) {
      context.globalAlpha = 0.08 + random() * 0.1;
      fill(palette[1 + (i % 4)], random() * size, random() * size, 2, 1.5);
    }
    context.globalAlpha = 1;
  } else if (key === 'glass') {
    // Warm candlelit interior window glow framed with delicate Gothic lead mullions.
    const grad = context.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#c88038');
    grad.addColorStop(0.32, '#ffd68c');
    grad.addColorStop(0.65, '#ffebbc');
    grad.addColorStop(1, '#b86c28');
    context.fillStyle = channel === 'color' ? grad : palette[4];
    context.fillRect(0, 0, size, size);
    // Soft warm glow variation inside glass panes.
    for (let i = 0; i < 24; i++) {
      context.globalAlpha = 0.09;
      context.beginPath();
      context.arc(random() * size, random() * size, 12 + random() * 28, 0, Math.PI * 2);
      context.fillStyle = channel === 'color' ? (i % 2 ? '#fff4d4' : '#8d4c16') : palette[2];
      context.fill();
    }
    context.globalAlpha = 1;
    // Leadlight diagonal lattice and stone/iron mullion bars.
    context.strokeStyle = palette[0];
    context.lineWidth = 3;
    const step = 32;
    for (let i = -size; i < size * 2; i += step) {
      context.beginPath();
      context.moveTo(i, 0);
      context.lineTo(i + size, size);
      context.stroke();
      context.beginPath();
      context.moveTo(i, size);
      context.lineTo(i + size, 0);
      context.stroke();
    }
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(size / 2, 0);
    context.lineTo(size / 2, size);
    context.moveTo(0, size * 0.45);
    context.lineTo(size, size * 0.45);
    context.stroke();
    context.lineWidth = 14;
    context.strokeRect(0, 0, size, size);
  } else if (key === 'greenery') {
    // Deep alpine spruce/cypress foliage needle clusters.
    for (let i = 0; i < 950; i++) {
      const cx = random() * size;
      const cy = random() * size;
      const len = 6 + random() * 14;
      const angle = (random() - 0.5) * 1.4 - Math.PI / 2;
      context.beginPath();
      context.moveTo(cx, cy);
      context.lineTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      context.globalAlpha = 0.45 + random() * 0.45;
      stroke(palette[1 + Math.floor(random() * 4)], 1.6 + random() * 2.4);
    }
    for (let i = 0; i < 180; i++) {
      context.beginPath();
      context.arc(random() * size, random() * size, 3 + random() * 7, 0, Math.PI * 2);
      context.fillStyle = palette[0];
      context.globalAlpha = 0.25;
      context.fill();
    }
    context.globalAlpha = 1;
  } else if (key === 'wyvernScale' || key === 'falconFeather') {
    const width = 14;
    for (let y = -width / 2; y < size; y += width / 2) {
      for (let x = -width + (y % width === 0 ? 0 : width / 2); x < size; x += width) {
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + width, y);
        context.lineTo(x + width * 0.83, y + width * 0.38);
        context.lineTo(x + width / 2, y + width * 0.62);
        context.lineTo(x + width * 0.17, y + width * 0.38);
        context.closePath();
        context.fillStyle = palette[1 + Math.floor(random() * 4)];
        context.fill();
        stroke(palette[0], 0.8);
      }
    }
  } else if (key === 'water') {
    for (let y = -8; y < size; y += 8) {
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= size; x += 6) {
        const wave = Math.sin(x / size * Math.PI * 4 + y * 0.12) * 2.5;
        context.lineTo(x, y + wave + Math.cos(x / size * Math.PI * 6 - y * 0.19) * 1.5);
      }
      context.globalAlpha = 0.35 + random() * 0.35;
      stroke(palette[1 + Math.floor(random() * 4)], 0.7 + random() * 1.3);
    }
    context.globalAlpha = 1;
  } else if (key === 'banner') {
    for (let offset = 0; offset < size; offset += 4) {
      context.globalAlpha = 0.3;
      fill(palette[2], offset, 0, 1, size);
      fill(palette[3], 0, offset, size, 1);
    }
    context.globalAlpha = 1;
    for (const x of [12, 22, size - 22, size - 12]) fill(palette[4], x, 0, 2, size);
    for (const y of [64, 192]) {
      context.beginPath();
      context.moveTo(128, y - 34);
      context.lineTo(150, y);
      context.lineTo(128, y + 34);
      context.lineTo(106, y);
      context.closePath();
      stroke(palette[4], 3.5);
    }
  } else if (key === 'catPelt') {
    for (let spot = 0; spot < 22; spot++) {
      context.beginPath();
      context.ellipse(random() * size, random() * size, 8 + random() * 26, 6 + random() * 18,
        random() * Math.PI, 0, Math.PI * 2);
      context.fillStyle = palette[1 + spot % 4];
      context.fill();
    }
  } else {
    const brushed = key === 'gold';
    for (let mark = 0; mark < (brushed ? 420 : 280); mark++) {
      const x = random() * size;
      const y = random() * size;
      const length = 6 + random() * (brushed ? 68 : 22);
      context.globalAlpha = brushed ? 0.32 + random() * 0.35 : 0.6;
      fill(palette[1 + mark % 4], x, y, length, brushed ? 0.9 : 2.2);
    }
    context.globalAlpha = 1;
  }

  if (key === 'stone' || key === 'timber' || key === 'slate' || key === 'wyvernScale') {
    for (let i = 0; i < 650; i++) {
      context.globalAlpha = 0.14;
      fill(palette[1 + i % 4], random() * size, random() * size, 1.8, 1.2);
    }
    context.globalAlpha = 1;
  }
  return canvas;
}

export function createCastleMaterials(createCanvas: CastleCanvasFactory = () => document.createElement('canvas')) {
  const textures: CanvasTexture[] = [];
  const ownedMaterials: (MeshStandardMaterial | MeshPhongMaterial)[] = [];
  const release = () => {
    for (const material of ownedMaterials.splice(0)) material.dispose();
    for (const texture of textures.splice(0)) texture.dispose();
  };
  const map = (key: TileKey, channel: SurfaceChannel = 'color') => {
    const texture = new CanvasTexture(drawCastleTile(createCanvas(), key, channel));
    texture.colorSpace = channel === 'color' ? SRGBColorSpace : NoColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    textures.push(texture);
    return texture;
  };
  const standard = (parameters: ConstructorParameters<typeof MeshStandardMaterial>[0]) => {
    const material = new MeshStandardMaterial(parameters);
    ownedMaterials.push(material);
    return material;
  };
  try {
    const colors = Object.fromEntries(CASTLE_PATTERN_KEYS.map(key => [key, map(key)])) as Record<CastlePattern, CanvasTexture>;
    const glassMap = map('glass', 'color');
    const greeneryMap = map('greenery', 'color');
    const greeneryBump = map('greenery', 'bump');
    const slate = new MeshPhongMaterial({
      map: colors.slate, bumpMap: map('slate', 'bump'), specularMap: map('slate', 'specular'),
      bumpScale: 0.09, shininess: 6, specular: '#222428',
    });
    ownedMaterials.push(slate);
    const solid = (key: CastleMaterial, options: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) =>
      standard({ color: CASTLE_MATERIAL_COLORS[key], ...options });
    const materials = {
      stone: standard({
        map: colors.stone, bumpMap: map('stone', 'bump'), roughnessMap: map('stone', 'roughness'),
        bumpScale: 0.11, roughness: 0.95, metalness: 0.01, envMapIntensity: 0.65,
      }),
      timber: standard({
        map: colors.timber, bumpMap: map('timber', 'bump'), roughnessMap: map('timber', 'roughness'),
        bumpScale: 0.07, roughness: 0.92, envMapIntensity: 0.55,
      }),
      slate,
      gold: standard({
        map: colors.gold, bumpMap: map('gold', 'bump'), bumpScale: 0.025,
        metalness: 0.9, roughness: 0.24, emissive: '#8f6928', emissiveIntensity: 0.05, envMapIntensity: 1.25,
      }),
      water: standard({
        map: colors.water, metalness: 0.35, roughness: 0.14,
        emissive: '#122c3c', emissiveIntensity: 0.08, envMapIntensity: 1.25,
      }),
      banner: standard({ map: colors.banner, roughness: 0.85, envMapIntensity: 0.55 }),
      mastiffPelt: standard({ map: colors.mastiffPelt, roughness: 0.92, envMapIntensity: 0.5 }),
      catPelt: standard({ map: colors.catPelt, roughness: 0.9, envMapIntensity: 0.5 }),
      falconFeather: standard({ map: colors.falconFeather, roughness: 0.82, envMapIntensity: 0.55 }),
      wyvernScale: standard({
        map: colors.wyvernScale, bumpMap: map('wyvernScale', 'bump'), bumpScale: 0.08,
        metalness: 0.45, roughness: 0.58, envMapIntensity: 0.85,
      }),
      iron: solid('iron', { metalness: 0.85, roughness: 0.42, envMapIntensity: 1.05 }),
      stallionPelt: solid('stallionPelt', { map: colors.mastiffPelt, roughness: 0.88, envMapIntensity: 0.55 }),
      glass: standard({
        map: glassMap, emissiveMap: glassMap, emissive: '#ffbc6b', emissiveIntensity: 1.08,
        metalness: 0.28, roughness: 0.22, envMapIntensity: 0.8,
      }),
      flame: solid('flame', { emissive: '#ff6f20', emissiveIntensity: 1.45 }),
      ember: solid('ember', { emissive: '#59b2e8', emissiveIntensity: 1.55 }),
      greenery: standard({
        map: greeneryMap, bumpMap: greeneryBump, bumpScale: 0.09,
        roughness: 0.94, metalness: 0.0, envMapIntensity: 0.48,
      }),
    } satisfies Record<CastleMaterial, MeshStandardMaterial | MeshPhongMaterial>;
    return { materials, waterTexture: colors.water, dispose: release };
  } catch (error) {
    release();
    throw error;
  }
}
