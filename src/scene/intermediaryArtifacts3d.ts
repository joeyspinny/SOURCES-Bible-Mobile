import * as THREE from 'three';
import type { IntermediarySourceBook } from '../data/intermediarySources';

export type IntermediaryArtifactForm =
  | 'jar-scrolls'
  | 'papyrus-scroll-bundle'
  | 'square-uncial-codex'
  | 'masoretic-codex'
  | 'monastic-codex'
  | 'scholarly-volume';

export function getIntermediaryArtifactForm(
  source: IntermediarySourceBook
): IntermediaryArtifactForm {
  switch (source.id) {
    case 'dead-sea-scrolls':
      return 'jar-scrolls';
    case 'septuagint-lxx':
      return 'papyrus-scroll-bundle';
    case 'codex-vaticanus':
    case 'codex-sinaiticus':
      return 'square-uncial-codex';
    case 'aleppo-codex':
    case 'leningrad-codex':
      return 'masoretic-codex';
    case 'codex-alexandrinus':
    case 'syriac-peshitta':
    case 'latin-vulgate':
      return 'monastic-codex';
    case 'bhs':
    case 'na28':
    case 'hebrew-lexicon':
    case 'greek-lexicon':
    case 'english-lineage':
    default:
      return 'scholarly-volume';
  }
}

export interface SharedArtifactTextures {
  softGlowTexture: THREE.CanvasTexture;
  volumeBumpMap: THREE.CanvasTexture;
  creamPages: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  parchment: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  scrollSpiralCap: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
  olivewood: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture };
}

export interface IntermediaryArtifactNode3D {
  source: IntermediarySourceBook;
  index: number;
  artifactForm: IntermediaryArtifactForm;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  materials: THREE.MeshStandardMaterial[];
  coverMaterials: THREE.MeshStandardMaterial[];
  textures: THREE.CanvasTexture[];
  accentColor: THREE.Color;
  currentPos: THREE.Vector3;
  phase: number;
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createPlanarUvBoardGeometry(
  width: number,
  height: number,
  thickness: number,
  cornerRadius = 0.016,
  bevelSize = 0.008,
  bevelThickness = 0.01
): THREE.ExtrudeGeometry {
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(cornerRadius, hw * 0.3, hh * 0.3);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.center();

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (pos && uv) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox!;
    const spanX = Math.max(0.001, bb.max.x - bb.min.x);
    const spanY = Math.max(0.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      uv.setXY(i, (px - bb.min.x) / spanX, (py - bb.min.y) / spanY);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * Curved unfurling parchment/papyrus leaf peeling gently forward & outward from a scroll edge.
 */
function createCurvedScrollFlapGeometry(
  width: number,
  height: number,
  curlRadius = 0.09,
  curlSweepRad = 1.15
): THREE.BufferGeometry {
  const segX = 18;
  const segY = 12;
  const geo = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * height;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      // Gentle S-curve unfurling from scroll seam (u=0) toward curling outer edge (u=1)
      const angle = u * curlSweepRad;
      const x = Math.sin(angle) * curlRadius * (width / (curlRadius * curlSweepRad));
      const z = (1 - Math.cos(angle)) * curlRadius * 0.72 + Math.sin(u * Math.PI) * 0.012;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = a + 1;
      const c = a + (segX + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createHaloAndHit(
  accentColor: THREE.Color,
  softGlowTexture: THREE.CanvasTexture,
  sourceId: string,
  haloW: number,
  haloH: number,
  hitW: number,
  hitH: number,
  hitD: number
): {
  haloMesh: THREE.Mesh;
  haloMat: THREE.MeshBasicMaterial;
  hitMesh: THREE.Mesh;
} {
  const haloMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    map: softGlowTexture,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const haloGeo = new THREE.PlaneGeometry(haloW, haloH);
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.position.set(0, 0, -Math.max(0.24, hitD * 0.65));

  const hitGeo = new THREE.BoxGeometry(hitW, hitH, hitD);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.userData = { intermediarySourceId: sourceId };

  return { haloMesh, haloMat, hitMesh };
}

// ============================================================================
// 1. Dead Sea Scrolls — Terracotta Qumran Storage Jar + 3 Linen/Hebrew Scrolls
// ============================================================================

function createTerracottaJarTextures(seed: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 256;
  const rand = seededRand(seed);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Sun-baked Judean desert clay vertical patina gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#c07a52');
  grad.addColorStop(0.22, '#b0643f');
  grad.addColorStop(0.55, '#9d5131');
  grad.addColorStop(0.84, '#884327');
  grad.addColorStop(1.0, '#6c341d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Potter's wheel horizontal throwing rings & kiln bands
  for (let y = 0; y < h; y += 2) {
    const wave = Math.sin(y * 0.14) * 0.5 + 0.5;
    const t = rand();
    ctx.fillStyle =
      t > 0.62
        ? `rgba(218, 168, 126, ${0.06 + wave * 0.08})`
        : `rgba(68, 28, 14, ${0.07 + (1 - wave) * 0.09})`;
    ctx.fillRect(0, y, w, 1 + (rand() > 0.7 ? 1 : 0));

    const bVal = Math.floor(110 + wave * 34 + (t - 0.5) * 20);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(0, y, w, 2);
  }

  // Limestone grit flecks & desert mineral dusting
  for (let i = 0; i < 650; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const r = 0.7 + rand() * 2.2;
    const light = rand() > 0.42;
    ctx.fillStyle = light
      ? `rgba(232, 206, 174, ${0.08 + rand() * 0.14})`
      : `rgba(54, 24, 12, ${0.08 + rand() * 0.14})`;
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.4, r * 0.85, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const bv = light ? 155 : 95;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(px, py, r, r);
  }

  // Subtle pale limestone/salt mineral deposit band around shoulder & base
  const dust = ctx.createLinearGradient(0, h * 0.65, 0, h);
  dust.addColorStop(0, 'rgba(214, 188, 152, 0)');
  dust.addColorStop(0.65, 'rgba(214, 188, 152, 0.14)');
  dust.addColorStop(1, 'rgba(196, 166, 130, 0.24)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  return { map, bumpMap, textures: [map, bumpMap] };
}

function createQumranLinenTexture(seed: number): THREE.CanvasTexture {
  const size = 128;
  const rand = seededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d8cbb0';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(246, 238, 220, 0.26)' : 'rgba(138, 114, 82, 0.18)';
    ctx.fillRect(0, y, size, 1.5);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(246, 238, 220, 0.2)' : 'rgba(124, 100, 68, 0.16)';
    ctx.fillRect(x, 0, 1.5, size);
  }
  // Aged oil/cave stains
  for (let i = 0; i < 45; i++) {
    ctx.fillStyle = `rgba(112, 82, 48, ${0.05 + rand() * 0.08})`;
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 3 + rand() * 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createHebrewScrollInkTexture(seed: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const rand = seededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e5cfab');
  grad.addColorStop(0.5, '#d6b98b');
  grad.addColorStop(1, '#c3a06d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal dry-point ruling lines
  ctx.strokeStyle = 'rgba(104, 74, 42, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 24; y < h - 20; y += 22) {
    ctx.beginPath();
    ctx.moveTo(14, y);
    ctx.lineTo(w - 14, y);
    ctx.stroke();
  }

  // Vertical column stitching seam
  ctx.strokeStyle = 'rgba(84, 54, 24, 0.3)';
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, 10);
  ctx.lineTo(w * 0.5, h - 10);
  ctx.stroke();
  ctx.setLineDash([]);

  // Miniature Qumran square Hebrew script lines (right-to-left calligraphic glyphs)
  const hebrewGlyphs = 'אבגדהוזחטיכלמנסעפצקרשת';
  ctx.fillStyle = 'rgba(48, 28, 14, 0.84)';
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'right';
  for (const colRight of [w * 0.46, w - 18]) {
    for (let y = 22; y < h - 22; y += 22) {
      let line = '';
      const words = 2 + Math.floor(rand() * 2);
      for (let wi = 0; wi < words; wi++) {
        const len = 3 + Math.floor(rand() * 3);
        for (let ci = 0; ci < len; ci++) {
          line += hebrewGlyphs[Math.floor(rand() * hebrewGlyphs.length)];
        }
        if (wi < words - 1) line += ' ';
      }
      ctx.fillText(line, colRight, y);
    }
  }

  // Deckled darkened edges
  const edge = ctx.createLinearGradient(w - 28, 0, w, 0);
  edge.addColorStop(0, 'rgba(72, 42, 18, 0)');
  edge.addColorStop(1, 'rgba(64, 36, 14, 0.45)');
  ctx.fillStyle = edge;
  ctx.fillRect(w - 28, 0, 28, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildJarScrollsArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const textures: THREE.CanvasTexture[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const clayTex = createTerracottaJarTextures(7101 + index * 37);
  const linenTex = createQumranLinenTexture(7203 + index * 29);
  const hebrewInkTex = createHebrewScrollInkTexture(7307 + index * 19);
  textures.push(...clayTex.textures, linenTex, hebrewInkTex);

  const clayMat = new THREE.MeshStandardMaterial({
    map: clayTex.map,
    bumpMap: clayTex.bumpMap,
    bumpScale: 0.016,
    roughness: 0.85,
    metalness: 0.04,
    emissive: new THREE.Color('#4a200e'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const interiorDarkMat = new THREE.MeshStandardMaterial({
    color: '#1b0d07',
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0,
  });

  const parchmentMat = new THREE.MeshStandardMaterial({
    color: '#e8d2ab',
    map: shared.parchment.map,
    bumpMap: shared.parchment.bumpMap,
    bumpScale: 0.01,
    roughness: 0.8,
    metalness: 0.02,
    emissive: new THREE.Color('#3a2610'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const darkParchmentMat = new THREE.MeshStandardMaterial({
    color: '#c69e6a',
    map: shared.parchment.map,
    bumpMap: shared.parchment.bumpMap,
    bumpScale: 0.012,
    roughness: 0.84,
    metalness: 0.02,
    emissive: new THREE.Color('#301d0b'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const hebrewFlapMat = new THREE.MeshStandardMaterial({
    map: hebrewInkTex,
    bumpMap: shared.parchment.bumpMap,
    bumpScale: 0.008,
    roughness: 0.8,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#3a2610'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const capMat = new THREE.MeshStandardMaterial({
    map: shared.scrollSpiralCap.map,
    bumpMap: shared.scrollSpiralCap.bumpMap,
    bumpScale: 0.008,
    roughness: 0.82,
    metalness: 0.02,
    transparent: true,
    opacity: 0,
  });

  const linenMat = new THREE.MeshStandardMaterial({
    map: linenTex,
    roughness: 0.92,
    metalness: 0.0,
    emissive: new THREE.Color('#2c2214'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const cordMat = new THREE.MeshStandardMaterial({
    color: '#52341b',
    roughness: 0.88,
    metalness: 0.02,
    transparent: true,
    opacity: 0,
  });

  materials.push(
    clayMat,
    interiorDarkMat,
    parchmentMat,
    darkParchmentMat,
    hebrewFlapMat,
    capMat,
    linenMat,
    cordMat
  );
  coverMaterials.push(clayMat, parchmentMat, hebrewFlapMat, linenMat);

  // Artifact sub-group centered cleanly at y = -0.05
  const assembly = new THREE.Group();
  assembly.position.set(-0.04, -0.05, 0);

  // Qumran Cylindrical Storage Jar via LatheGeometry
  const jarProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.32),
    new THREE.Vector2(0.112, -0.32),
    new THREE.Vector2(0.122, -0.305),
    new THREE.Vector2(0.152, -0.265),
    new THREE.Vector2(0.176, -0.19),
    new THREE.Vector2(0.184, -0.06),
    new THREE.Vector2(0.179, 0.075),
    new THREE.Vector2(0.158, 0.145),
    new THREE.Vector2(0.130, 0.178),
    new THREE.Vector2(0.128, 0.214),
    new THREE.Vector2(0.149, 0.232),
    new THREE.Vector2(0.151, 0.246),
    new THREE.Vector2(0.133, 0.252),
    new THREE.Vector2(0.119, 0.234),
    new THREE.Vector2(0.114, 0.182),
    new THREE.Vector2(0.112, 0.02),
  ];
  const jarGeo = new THREE.LatheGeometry(jarProfile, 36);
  const jarMesh = new THREE.Mesh(jarGeo, clayMat);
  jarMesh.userData = { intermediarySourceId: source.id };
  assembly.add(jarMesh);

  // Dark inner jar throat floor
  const innerFloor = new THREE.Mesh(new THREE.CircleGeometry(0.115, 24), interiorDarkMat);
  innerFloor.rotation.x = -Math.PI / 2;
  innerFloor.position.y = 0.04;
  assembly.add(innerFloor);

  // Tilted Terracotta Dome Lid resting beside the jar foot
  const lidProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.142, 0.0),
    new THREE.Vector2(0.146, 0.015),
    new THREE.Vector2(0.136, 0.025),
    new THREE.Vector2(0.115, 0.056),
    new THREE.Vector2(0.072, 0.088),
    new THREE.Vector2(0.025, 0.102),
    new THREE.Vector2(0.022, 0.118),
    new THREE.Vector2(0.0, 0.122),
  ];
  const lidGeo = new THREE.LatheGeometry(lidProfile, 30);
  const lidMesh = new THREE.Mesh(lidGeo, clayMat);
  lidMesh.position.set(0.225, -0.245, 0.135);
  lidMesh.rotation.set(0.42, 0.22, -0.62);
  lidMesh.userData = { intermediarySourceId: source.id };
  assembly.add(lidMesh);

  // Scroll 1 (Center-tall Isaiah scroll with unrolled Hebrew parchment edge)
  const scroll1Group = new THREE.Group();
  scroll1Group.position.set(0.0, 0.24, 0.012);
  scroll1Group.rotation.set(0.08, 0.16, -0.05);

  const s1Cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.37, 24, 1, true), parchmentMat);
  const s1Cap = new THREE.Mesh(new THREE.CircleGeometry(0.044, 24), capMat);
  s1Cap.rotation.x = -Math.PI / 2;
  s1Cap.position.y = 0.185;
  scroll1Group.add(s1Cyl, s1Cap);

  // Partially unrolled Hebrew parchment flap curling gracefully forward out of the jar
  const flapGeo = createCurvedScrollFlapGeometry(0.145, 0.225, 0.085, 1.15);
  const flapMesh = new THREE.Mesh(flapGeo, hebrewFlapMat);
  flapMesh.position.set(0.01, 0.065, 0.04);
  flapMesh.rotation.set(-0.08, 0.12, -0.04);
  scroll1Group.add(flapMesh);
  assembly.add(scroll1Group);

  // Scroll 2 (Left linen-wrapped Qumran scroll with binding cord)
  const scroll2Group = new THREE.Group();
  scroll2Group.position.set(-0.054, 0.215, -0.024);
  scroll2Group.rotation.set(-0.09, 0.1, 0.18);

  const s2Inner = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 20, 1, true), parchmentMat);
  const s2Cap = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), capMat);
  s2Cap.rotation.x = -Math.PI / 2;
  s2Cap.position.y = 0.17;
  const s2Linen = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.041, 0.26, 22), linenMat);
  s2Linen.position.y = -0.02;
  const s2Cord1 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0042, 8, 22), cordMat);
  s2Cord1.rotation.x = Math.PI / 2;
  s2Cord1.position.y = 0.04;
  const s2Cord2 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0042, 8, 22), cordMat);
  s2Cord2.rotation.x = Math.PI / 2;
  s2Cord2.position.y = -0.05;
  scroll2Group.add(s2Inner, s2Cap, s2Linen, s2Cord1, s2Cord2);
  assembly.add(scroll2Group);

  // Scroll 3 (Right cured-leather parchment scroll)
  const scroll3Group = new THREE.Group();
  scroll3Group.position.set(0.058, 0.195, -0.028);
  scroll3Group.rotation.set(0.11, -0.14, -0.19);

  const s3Cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.31, 20, 1, true), darkParchmentMat);
  const s3Cap = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), capMat);
  s3Cap.rotation.x = -Math.PI / 2;
  s3Cap.position.y = 0.155;
  const s3Cord = new THREE.Mesh(new THREE.TorusGeometry(0.0375, 0.004, 8, 20), cordMat);
  s3Cord.rotation.x = Math.PI / 2;
  s3Cord.position.y = 0.03;
  scroll3Group.add(s3Cyl, s3Cap, s3Cord);
  assembly.add(scroll3Group);

  group.add(assembly);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    1.35,
    1.55,
    0.76,
    0.92,
    0.66
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'jar-scrolls',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// 2. Septuagint (LXX) — Cluster of 3 Papyrus Volumina Tied w/ Crimson Band & Seal
// ============================================================================

function createPapyrusFiberTextures(seed: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 256;
  const rand = seededRand(seed);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e3ca94');
  grad.addColorStop(0.5, '#d2b274');
  grad.addColorStop(1, '#bd9758');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);

  // Horizontal & vertical cross-hatched papyrus reed pith strips
  for (let y = 0; y < h; y += 3) {
    const t = rand();
    ctx.fillStyle =
      t > 0.55 ? 'rgba(248, 232, 192, 0.22)' : 'rgba(132, 92, 42, 0.16)';
    ctx.fillRect(0, y, w, 1.5);
    const bv = Math.floor(110 + t * 44);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, w, 1.5);
  }
  for (let x = 0; x < w; x += 4) {
    const t = rand();
    ctx.fillStyle =
      t > 0.55 ? 'rgba(248, 232, 192, 0.16)' : 'rgba(116, 78, 34, 0.15)';
    ctx.fillRect(x, 0, 1.5, h);
    const bv = Math.floor(108 + t * 40);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, 1.5, h);
  }

  // Organic reed flecks & sheet join lines
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle =
      rand() > 0.5 ? 'rgba(98, 64, 24, 0.14)' : 'rgba(255, 244, 214, 0.16)';
    ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 8, 1);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, textures: [map, bumpMap] };
}

function createGreekUncialPapyrusTexture(seed: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const rand = seededRand(seed);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#e8d2a2');
  grad.addColorStop(0.5, '#d7b87d');
  grad.addColorStop(1, '#c39e5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cross-hatch papyrus fibers
  for (let y = 0; y < h; y += 3) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(252, 238, 206, 0.18)' : 'rgba(128, 92, 44, 0.12)';
    ctx.fillRect(0, y, w, 1);
  }
  for (let x = 0; x < w; x += 4) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(252, 238, 206, 0.14)' : 'rgba(116, 80, 36, 0.1)';
    ctx.fillRect(x, 0, 1, h);
  }

  // Koine Greek uncial columns in warm sepia ink
  const lines = [
    'ΕΝ ΑΡΧΗ ΕΠΟΙΗΣΕΝ',
    'Ο ΘΕΟΣ ΤΟΝ ΟΥΡΑΝΟΝ',
    'ΚΑΙ ΤΗΝ ΓΗΝ Η ΔΕ ΓΗ',
    'ΗΝ ΑΟΡΑΤΟΣ ΚΑΙ',
    'ΑΚΑΤΑΣΚΕΥΑΣΤΟΣ',
    'ΚΑΙ ΠΝΕΥΜΑ ΘΕΟΥ',
    'ΕΠΕΦΕΡΕΤΟ ΕΠΑΝΩ',
    'ΤΟΥ ΥΔΑΤΟΣ ΚΑΙ',
    'ΕΙΠΕΝ Ο ΘΕΟΣ',
    'ΓΕΝΗΘΗΤΩ ΦΩΣ',
  ];
  ctx.fillStyle = 'rgba(54, 32, 16, 0.84)';
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'left';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 18, 28 + idx * 21);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function buildPapyrusScrollBundleArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const textures: THREE.CanvasTexture[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const papyrusTex = createPapyrusFiberTextures(7401 + index * 31);
  const greekUncialTex = createGreekUncialPapyrusTexture(7451 + index * 23);
  textures.push(...papyrusTex.textures, greekUncialTex);

  const papyrusMat = new THREE.MeshStandardMaterial({
    map: papyrusTex.map,
    bumpMap: papyrusTex.bumpMap,
    bumpScale: 0.012,
    roughness: 0.82,
    metalness: 0.02,
    emissive: new THREE.Color('#3a2a10'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const greekFlapMat = new THREE.MeshStandardMaterial({
    map: greekUncialTex,
    bumpMap: papyrusTex.bumpMap,
    bumpScale: 0.008,
    roughness: 0.8,
    metalness: 0.02,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#3a2a10'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const capMat = new THREE.MeshStandardMaterial({
    color: '#dec38e',
    map: shared.scrollSpiralCap.map,
    bumpMap: shared.scrollSpiralCap.bumpMap,
    bumpScale: 0.01,
    roughness: 0.82,
    metalness: 0.02,
    transparent: true,
    opacity: 0,
  });

  const woodRodMat = new THREE.MeshStandardMaterial({
    color: '#5a361e',
    map: shared.olivewood.map,
    roughness: 0.56,
    metalness: 0.06,
    transparent: true,
    opacity: 0,
  });

  const ivoryMat = new THREE.MeshStandardMaterial({
    color: '#efe3c6',
    roughness: 0.34,
    metalness: 0.08,
    emissive: new THREE.Color('#332814'),
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 0,
  });

  const crimsonLinenMat = new THREE.MeshStandardMaterial({
    color: '#8f1e2b',
    roughness: 0.72,
    metalness: 0.04,
    emissive: new THREE.Color('#38070e'),
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0,
  });

  const waxSealMat = new THREE.MeshStandardMaterial({
    color: '#a3222a',
    roughness: 0.38,
    metalness: 0.12,
    emissive: new THREE.Color('#42090e'),
    emissiveIntensity: 0.12,
    transparent: true,
    opacity: 0,
  });

  materials.push(
    papyrusMat,
    greekFlapMat,
    capMat,
    woodRodMat,
    ivoryMat,
    crimsonLinenMat,
    waxSealMat
  );
  coverMaterials.push(papyrusMat, greekFlapMat, crimsonLinenMat, waxSealMat);

  const bundle = new THREE.Group();
  bundle.rotation.set(0.12, 0.16, -0.24);

  const scrollPositions: Array<[number, number, number]> = [
    [-0.086, 0.0, -0.046],
    [0.086, 0.0, -0.046],
    [0.0, 0.0, 0.092],
  ];
  const scrollLen = 0.62;
  const scrollRad = 0.082;

  const cylGeo = new THREE.CylinderGeometry(scrollRad, scrollRad, scrollLen, 26, 1, true);
  const topCapGeo = new THREE.CircleGeometry(scrollRad * 0.99, 26);
  topCapGeo.rotateX(-Math.PI / 2);
  const botCapGeo = new THREE.CircleGeometry(scrollRad * 0.99, 26);
  botCapGeo.rotateX(Math.PI / 2);
  const rodGeo = new THREE.CylinderGeometry(0.012, 0.012, scrollLen + 0.15, 14);
  const collarGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.018, 16);
  const knobGeo = new THREE.SphereGeometry(0.025, 14, 12);

  for (const [sx, sy, sz] of scrollPositions) {
    const sGroup = new THREE.Group();
    sGroup.position.set(sx, sy, sz);

    const cyl = new THREE.Mesh(cylGeo, papyrusMat);
    cyl.userData = { intermediarySourceId: source.id };
    const tCap = new THREE.Mesh(topCapGeo, capMat);
    tCap.position.y = scrollLen * 0.5;
    const bCap = new THREE.Mesh(botCapGeo, capMat);
    bCap.position.y = -scrollLen * 0.5;

    const rod = new THREE.Mesh(rodGeo, woodRodMat);
    const tCollar = new THREE.Mesh(collarGeo, ivoryMat);
    tCollar.position.y = scrollLen * 0.5 + 0.014;
    const tKnob = new THREE.Mesh(knobGeo, ivoryMat);
    tKnob.position.y = scrollLen * 0.5 + 0.072;
    tKnob.scale.set(1, 1.25, 1);

    const bCollar = new THREE.Mesh(collarGeo, ivoryMat);
    bCollar.position.y = -(scrollLen * 0.5 + 0.014);
    bCollar.rotation.z = Math.PI;
    const bKnob = new THREE.Mesh(knobGeo, ivoryMat);
    bKnob.position.y = -(scrollLen * 0.5 + 0.072);
    bKnob.scale.set(1, 1.25, 1);

    sGroup.add(cyl, tCap, bCap, rod, tCollar, tKnob, bCollar, bKnob);
    bundle.add(sGroup);
  }

  // Greek uncial papyrus leaf wrapped smoothly along the curved front scroll surface
  const flapGeo = new THREE.CylinderGeometry(
    scrollRad + 0.0045,
    scrollRad + 0.0045,
    0.3,
    24,
    1,
    true,
    -0.82,
    1.64
  );
  const flapMesh = new THREE.Mesh(flapGeo, greekFlapMat);
  flapMesh.position.set(0.0, 0.075, 0.092);
  flapMesh.userData = { intermediarySourceId: source.id };
  bundle.add(flapMesh);

  // Crimson woven linen tie band wrapping snugly along the exact convex hull of the 3 cylinders
  // Scroll centers in XZ: back-left (-0.086, -0.046), back-right (+0.086, -0.046), front (0, +0.092)
  const hullR = scrollRad + 0.0065;
  const hullCenters: Array<[number, number]> = [
    [0.0, 0.092],
    [0.086, -0.046],
    [-0.086, -0.046],
  ];
  const sampleHull = (radius: number): THREE.Vector3[] => {
    const pts: THREE.Vector3[] = [];
    // Compute outward arc intervals around each of the 3 circle centers in XZ (angle = atan2(z, x))
    const arcs: Array<[number, number, number, number]> = [
      // Front scroll (0, +0.092): outward arc spans from +32 deg to +148 deg
      [hullCenters[0][0], hullCenters[0][1], 0.56, Math.PI - 0.56],
      // Back-left (-0.086, -0.046): outward arc spans from +148 deg to +270 deg
      [hullCenters[2][0], hullCenters[2][1], Math.PI - 0.56, Math.PI * 1.5],
      // Back-right (+0.086, -0.046): outward arc spans from -90 deg to +32 deg
      [hullCenters[1][0], hullCenters[1][1], -Math.PI * 0.5, 0.56],
    ];
    for (const [cx, cz, a0, a1] of arcs) {
      const steps = 10;
      for (let i = 0; i <= steps; i++) {
        const a = a0 + ((a1 - a0) * i) / steps;
        pts.push(new THREE.Vector3(cx + Math.cos(a) * radius, 0, cz + Math.sin(a) * radius));
      }
    }
    return pts;
  };

  // Build closed woven crimson ribbon band directly in XZ around the bundle perimeter
  const buildSnugRibbon = (yCenter: number, bandH: number, thickness: number): THREE.Mesh => {
    const outerPts = sampleHull(hullR + thickness);
    const innerPts = sampleHull(hullR - 0.002);
    const n = outerPts.length;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const halfH = bandH * 0.5;

    for (let i = 0; i < n; i++) {
      const o = outerPts[i];
      const inn = innerPts[i];
      const u = i / n;
      // 4 vertices per ring station: outer-bot, outer-top, inner-top, inner-bot
      positions.push(
        o.x, yCenter - halfH, o.z,
        o.x, yCenter + halfH, o.z,
        inn.x, yCenter + halfH, inn.z,
        inn.x, yCenter - halfH, inn.z
      );
      uvs.push(u, 0, u, 1, u, 1, u, 0);
    }
    for (let i = 0; i < n; i++) {
      const a = i * 4;
      const b = ((i + 1) % n) * 4;
      // Outer face (+outward normal)
      indices.push(a, a + 1, b, a + 1, b + 1, b);
      // Top rim (+Y normal)
      indices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
      // Bottom rim (-Y normal)
      indices.push(a + 3, a, b + 3, a, b, b + 3);
      // Inner face (-outward normal)
      indices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, crimsonLinenMat);
    mesh.userData = { intermediarySourceId: source.id };
    return mesh;
  };

  // Two crisp, tightly wrapped crimson linen bands tying the 3 scrolls together
  const strapMain = buildSnugRibbon(-0.115, 0.044, 0.008);
  const strapAccent = buildSnugRibbon(-0.155, 0.014, 0.006);
  bundle.add(strapMain, strapAccent);

  // Embossed Crimson Wax Seal seated flush against the front linen band + draped ribbon tails
  const sealGroup = new THREE.Group();
  sealGroup.position.set(0.0, -0.118, 0.092 + hullR + 0.011);

  const sealDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.012, 24), waxSealMat);
  sealDisc.rotation.x = Math.PI / 2;
  const sealRim = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0055, 8, 24), waxSealMat);
  sealRim.position.z = 0.005;
  const sealBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.008, 12), waxSealMat);
  sealBoss.rotation.x = Math.PI / 2;
  sealBoss.position.z = 0.006;

  // Two soft flat ribbon tails tucked cleanly beneath the wax seal hugging the scroll
  const tailGeo = new THREE.BoxGeometry(0.014, 0.075, 0.003);
  const tailL = new THREE.Mesh(tailGeo, crimsonLinenMat);
  tailL.position.set(-0.012, -0.052, -0.004);
  tailL.rotation.z = -0.18;
  const tailR = new THREE.Mesh(tailGeo, crimsonLinenMat);
  tailR.position.set(0.013, -0.056, -0.004);
  tailR.rotation.z = 0.2;

  sealGroup.add(tailL, tailR, sealDisc, sealRim, sealBoss);
  bundle.add(sealGroup);

  group.add(bundle);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    1.45,
    1.55,
    0.78,
    0.9,
    0.66
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'papyrus-scroll-bundle',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// 3. 4th-Century Square Uncial Codices (Codex Sinaiticus & Codex Vaticanus)
// ============================================================================

function createUncialCodexTextures(
  source: IntermediarySourceBook,
  seed: number
): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 256;
  const sw = 128;
  const rand = seededRand(seed);
  const isVaticanus = source.id === 'codex-vaticanus';

  const baseTone = isVaticanus ? '#472821' : '#332015';
  const darkTone = isVaticanus ? '#2b1511' : '#1e120b';
  const hiTone = isVaticanus ? '#5b362d' : '#462d1e';

  const paintOakBoard = (ctx: CanvasRenderingContext2D, cw: number, ch: number) => {
    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, hiTone);
    grad.addColorStop(0.5, baseTone);
    grad.addColorStop(1, darkTone);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle vertical oak/walnut grain fibers
    for (let x = 0; x < cw; x += 2) {
      const t = rand();
      ctx.fillStyle =
        t > 0.55 ? 'rgba(130, 88, 56, 0.14)' : 'rgba(16, 8, 4, 0.22)';
      ctx.fillRect(x, 0, 1.5, ch);
    }
    // Fine leather/wood pores
    for (let i = 0; i < 240; i++) {
      ctx.fillStyle =
        rand() > 0.5 ? 'rgba(18, 10, 5, 0.22)' : 'rgba(164, 120, 84, 0.08)';
      ctx.fillRect(rand() * cw, rand() * ch, 1, 4 + rand() * 14);
    }

    // Blind-tooled geometric perimeter fillets & saltire cross (no modern gold foil)
    ctx.strokeStyle = 'rgba(14, 7, 3, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, cw - 36, ch - 36);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(26, 26, cw - 52, ch - 52);

    ctx.strokeStyle = 'rgba(116, 82, 52, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(20, 20, cw - 40, ch - 40);

    // Blind-tooled diagonal saltire lines
    ctx.strokeStyle = 'rgba(14, 7, 3, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(26, 26);
    ctx.lineTo(cw - 26, ch - 26);
    ctx.moveTo(cw - 26, 26);
    ctx.lineTo(26, ch - 26);
    ctx.stroke();

    // Central blind-tooled diamond lozenge
    const mx = cw * 0.5;
    const my = ch * 0.5;
    ctx.beginPath();
    ctx.moveTo(mx, my - 38);
    ctx.lineTo(mx + 38, my);
    ctx.lineTo(mx, my + 38);
    ctx.lineTo(mx - 38, my);
    ctx.closePath();
    ctx.stroke();

    const vig = ctx.createRadialGradient(mx, my, cw * 0.2, mx, my, cw * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(8,4,2,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);
  };

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const fCtx = frontCanvas.getContext('2d')!;
  paintOakBoard(fCtx, w, h);

  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const bCtx = backCanvas.getContext('2d')!;
  bCtx.drawImage(frontCanvas, 0, 0);

  // Discreet blind-stamped siglum in center lozenge on front board
  fCtx.fillStyle = 'rgba(206, 178, 134, 0.52)';
  fCtx.font = '700 22px Georgia, serif';
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.fillText(isVaticanus ? 'B' : 'א', w * 0.5, h * 0.5);

  const spineCanvas = document.createElement('canvas');
  spineCanvas.width = sw;
  spineCanvas.height = h;
  const sCtx = spineCanvas.getContext('2d')!;
  sCtx.fillStyle = darkTone;
  sCtx.fillRect(0, 0, sw, h);
  for (let i = 0; i < 120; i++) {
    sCtx.fillStyle =
      rand() > 0.5 ? 'rgba(255, 232, 198, 0.05)' : 'rgba(0, 0, 0, 0.22)';
    sCtx.fillRect(rand() * sw, rand() * h, 2, 5 + rand() * 8);
  }

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  const spineMap = new THREE.CanvasTexture(spineCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 4;

  return { frontMap, backMap, spineMap, textures: [frontMap, backMap, spineMap] };
}

function buildSquareUncialCodexArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const isVaticanus = source.id === 'codex-vaticanus';
  // Historically authentic wide square 4th-century proportions (~1.03–1.05:1)
  const W = isVaticanus ? 0.67 : 0.69;
  const H = isVaticanus ? 0.69 : 0.72;
  const D = isVaticanus ? 0.25 : 0.27;
  const boardThick = 0.026;

  const tex = createUncialCodexTextures(source, 7601 + index * 41);

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex.frontMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.015,
    roughness: 0.76,
    metalness: 0.06,
    emissive: new THREE.Color('#28160c'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const backMat = new THREE.MeshStandardMaterial({
    map: tex.backMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.015,
    roughness: 0.78,
    metalness: 0.06,
    emissive: new THREE.Color('#28160c'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    map: tex.spineMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.014,
    roughness: 0.8,
    metalness: 0.04,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#22130a'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const vellumMat = new THREE.MeshStandardMaterial({
    color: isVaticanus ? '#f4ead2' : '#ecdcb9',
    map: shared.creamPages.map,
    bumpMap: shared.creamPages.bumpMap,
    bumpScale: 0.016,
    roughness: 0.78,
    metalness: 0.02,
    emissive: new THREE.Color('#302614'),
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 0,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#8f7042',
    roughness: 0.42,
    metalness: 0.76,
    emissive: new THREE.Color('#2d200c'),
    emissiveIntensity: 0.06,
    transparent: true,
    opacity: 0,
  });

  const strapMat = new THREE.MeshStandardMaterial({
    color: '#4e311d',
    roughness: 0.85,
    metalness: 0.04,
    transparent: true,
    opacity: 0,
  });

  materials.push(frontMat, backMat, spineMat, vellumMat, bronzeMat, strapMat);
  coverMaterials.push(frontMat, backMat, spineMat);

  const boardGeo = createPlanarUvBoardGeometry(W, H, boardThick, 0.012, 0.008, 0.009);
  const frontBoard = new THREE.Mesh(boardGeo, frontMat);
  frontBoard.position.set(0, 0, D * 0.5 + boardThick * 0.44);
  frontBoard.userData = { intermediarySourceId: source.id };

  const backBoard = new THREE.Mesh(boardGeo, backMat);
  backBoard.position.set(0, 0, -(D * 0.5 + boardThick * 0.44));
  backBoard.userData = { intermediarySourceId: source.id };

  // Thick creamy calfskin quires stacked visibly
  const quireCount = 5;
  const quireSliceD = (D - 0.016) / quireCount;
  for (let qi = 0; qi < quireCount; qi++) {
    const zPos = -D * 0.5 + 0.008 + quireSliceD * (qi + 0.5);
    const quireGeo = new THREE.BoxGeometry(W - 0.036, H - 0.044, quireSliceD * 0.86);
    const quire = new THREE.Mesh(quireGeo, vellumMat);
    quire.position.set(-0.01, 0, zPos);
    quire.userData = { intermediarySourceId: source.id };
    group.add(quire);
  }
  // Core inner block behind quire seams
  const coreBlock = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.056, H - 0.06, D - 0.014),
    vellumMat
  );
  coreBlock.position.set(-0.018, 0, 0);
  group.add(coreBlock);

  // Rounded dark blind-tooled leather spine + 4 sewn cord stations
  const spineRadius = D * 0.5 + boardThick * 0.45;
  const spineGroup = new THREE.Group();
  spineGroup.position.set(-W * 0.5, 0, 0);
  const spineGeo = new THREE.CylinderGeometry(
    spineRadius,
    spineRadius,
    H + 0.01,
    18,
    1,
    true,
    Math.PI,
    Math.PI
  );
  const spineMesh = new THREE.Mesh(spineGeo, spineMat);
  spineMesh.userData = { intermediarySourceId: source.id };
  spineGroup.add(spineMesh);

  const cordStationGeo = new THREE.TorusGeometry(spineRadius + 0.003, 0.011, 8, 16, Math.PI);
  cordStationGeo.rotateX(Math.PI / 2);
  cordStationGeo.rotateY(-Math.PI / 2);
  for (const ry of [-H * 0.34, -H * 0.12, H * 0.12, H * 0.34]) {
    const rib = new THREE.Mesh(cordStationGeo, strapMat);
    rib.position.y = ry;
    spineGroup.add(rib);
  }

  // Antique bronze L-shaped corner clasps + dome rivets on front & back boards
  const armHGeo = new THREE.BoxGeometry(0.088, 0.022, 0.01);
  const armVGeo = new THREE.BoxGeometry(0.022, 0.088, 0.01);
  const rivetGeo = new THREE.SphereGeometry(0.007, 8, 8);
  const zFront = D * 0.5 + boardThick * 0.92;
  const zBack = -(D * 0.5 + boardThick * 0.92);

  for (const zSide of [zFront, zBack]) {
    const dirZ = zSide > 0 ? 1 : -1;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = sx * (W * 0.5 - 0.014);
        const cy = sy * (H * 0.5 - 0.014);
        const hBar = new THREE.Mesh(armHGeo, bronzeMat);
        hBar.position.set(cx - sx * 0.033, cy, zSide);
        const vBar = new THREE.Mesh(armVGeo, bronzeMat);
        vBar.position.set(cx, cy - sy * 0.033, zSide);
        const rivet = new THREE.Mesh(rivetGeo, bronzeMat);
        rivet.position.set(cx - sx * 0.004, cy - sy * 0.004, zSide + dirZ * 0.005);
        group.add(hBar, vBar, rivet);
      }
    }
  }

  // Two antique bronze & leather fore-edge clasp straps
  for (const cy of [-H * 0.24, H * 0.24]) {
    const strapBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.036, 0.01),
      strapMat
    );
    strapBack.position.set(W * 0.5 - 0.025, cy, zBack);
    const strapWrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.036, D + boardThick * 1.9),
      strapMat
    );
    strapWrap.position.set(W * 0.5 + 0.006, cy, 0);
    const catchPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.04, 0.014),
      bronzeMat
    );
    catchPlate.position.set(W * 0.5 - 0.028, cy, zFront);
    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.008, 0.016, 10),
      bronzeMat
    );
    pin.rotation.x = Math.PI / 2;
    pin.position.set(W * 0.5 - 0.048, cy, zFront + 0.008);
    group.add(strapBack, strapWrap, catchPlate, pin);
  }

  group.add(frontBoard, backBoard, spineGroup);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    W * 2.1,
    H * 2.1,
    W * 1.25,
    H * 1.2,
    Math.max(0.34, D * 1.65)
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'square-uncial-codex',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures: tex.textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// 4. Ornate Medieval Near-Eastern Leather Codices (Aleppo & Leningrad)
// ============================================================================

function createMasoreticCodexTextures(
  source: IntermediarySourceBook,
  seed: number
): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 384;
  const sw = 128;
  const rand = seededRand(seed);
  const isAleppo = source.id === 'aleppo-codex';

  const baseHex = isAleppo ? '#653c17' : '#4d2b14';
  const darkHex = isAleppo ? '#3b2009' : '#2b1608';
  const hiHex = isAleppo ? '#825124' : '#683b1c';
  const gold = '#e5be62';
  const goldBright = '#f7da86';

  const paintMoroccoBase = (ctx: CanvasRenderingContext2D, cw: number, ch: number) => {
    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, hiHex);
    grad.addColorStop(0.45, baseHex);
    grad.addColorStop(1, darkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    for (let i = 0; i < 320; i++) {
      ctx.fillStyle =
        rand() > 0.48 ? 'rgba(255, 224, 174, 0.05)' : 'rgba(12, 6, 2, 0.22)';
      ctx.beginPath();
      ctx.ellipse(
        rand() * cw,
        rand() * ch,
        2 + rand() * 4,
        1.5 + rand() * 3,
        rand() * Math.PI,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.5, cw * 0.16, cw * 0.5, ch * 0.5, ch * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(10,4,1,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);
  };

  const drawCarpetFrame = (ctx: CanvasRenderingContext2D) => {
    const foil = ctx.createLinearGradient(0, 0, w, h);
    foil.addColorStop(0, '#c89b3f');
    foil.addColorStop(0.5, goldBright);
    foil.addColorStop(1, '#b8882e');

    ctx.strokeStyle = foil;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(16, 18, w - 32, h - 36);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(24, 26, w - 48, h - 52);

    // Carpet-page interlaced micrographic chain dots between borders
    ctx.fillStyle = gold;
    for (let x = 28; x <= w - 28; x += 10) {
      ctx.fillRect(x - 1, 21, 2, 2);
      ctx.fillRect(x - 1, h - 23, 2, 2);
    }
    for (let y = 30; y <= h - 30; y += 10) {
      ctx.fillRect(19, y - 1, 2, 2);
      ctx.fillRect(w - 21, y - 1, 2, 2);
    }

    // Corner arabesque spandrels
    const corners: Array<[number, number, number, number]> = [
      [24, 26, 1, 1],
      [w - 24, 26, -1, 1],
      [24, h - 26, 1, -1],
      [w - 24, h - 26, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * 34);
      ctx.quadraticCurveTo(cx + sx * 12, cy + sy * 12, cx + sx * 34, cy);
      ctx.stroke();
    }
    return foil;
  };

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const fCtx = frontCanvas.getContext('2d')!;
  paintMoroccoBase(fCtx, w, h);

  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const bCtx = backCanvas.getContext('2d')!;
  bCtx.drawImage(frontCanvas, 0, 0);

  const foil = drawCarpetFrame(fCtx);
  drawCarpetFrame(bCtx);

  // Back cover subtle geometric rosette
  bCtx.strokeStyle = 'rgba(229, 190, 98, 0.55)';
  bCtx.lineWidth = 1.4;
  bCtx.beginPath();
  bCtx.arc(w * 0.5, h * 0.5, 34, 0, Math.PI * 2);
  bCtx.stroke();

  // Front cover: Deep-tooled Near-Eastern Carpet-Page Shamsa Gold Medallion
  const mx = w * 0.5;
  const my = h * 0.46;
  fCtx.save();
  fCtx.strokeStyle = foil;

  // Outer scalloped 12-lobed carpet rosette
  fCtx.lineWidth = 2.0;
  fCtx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 === 0 ? 64 : 52;
    const px = mx + Math.cos(a) * r;
    const py = my + Math.sin(a) * r;
    if (i === 0) fCtx.moveTo(px, py);
    else fCtx.lineTo(px, py);
  }
  fCtx.closePath();
  fCtx.stroke();

  // Interlaced 8-pointed star geometry (classic Masoretic carpet page motif)
  fCtx.lineWidth = 1.6;
  for (const rot of [0, Math.PI / 4]) {
    fCtx.save();
    fCtx.translate(mx, my);
    fCtx.rotate(rot);
    fCtx.strokeRect(-32, -32, 64, 64);
    fCtx.restore();
  }

  // Concentric inner gold circles & crown finial top/bottom
  fCtx.beginPath();
  fCtx.arc(mx, my, 46, 0, Math.PI * 2);
  fCtx.stroke();
  fCtx.beginPath();
  fCtx.arc(mx, my, 24, 0, Math.PI * 2);
  fCtx.stroke();

  // Top & bottom teardrop palmette pendants (Islamic-Jewish Keter binding motif)
  for (const dir of [-1, 1]) {
    fCtx.beginPath();
    fCtx.moveTo(mx, my + dir * 68);
    fCtx.quadraticCurveTo(mx + 14, my + dir * 82, mx, my + dir * 98);
    fCtx.quadraticCurveTo(mx - 14, my + dir * 82, mx, my + dir * 68);
    fCtx.stroke();
  }

  // Gold Hebrew title cartouche below medallion
  fCtx.fillStyle = goldBright;
  fCtx.font = '700 15px Georgia, serif';
  fCtx.textAlign = 'center';
  fCtx.fillText(isAleppo ? 'כתר ארם צובא' : 'כתב יד לנינגרד', mx, h * 0.81);
  fCtx.fillStyle = 'rgba(247, 218, 134, 0.78)';
  fCtx.font = '600 10px Georgia, serif';
  fCtx.fillText(isAleppo ? 'ALEPPO CODEX · c. 930' : 'LENINGRAD B19A · 1008', mx, h * 0.87);
  fCtx.restore();

  // Spine
  const spineCanvas = document.createElement('canvas');
  spineCanvas.width = sw;
  spineCanvas.height = h;
  const sCtx = spineCanvas.getContext('2d')!;
  paintMoroccoBase(sCtx, sw, h);
  sCtx.strokeStyle = gold;
  sCtx.lineWidth = 2;
  for (const by of [30, 38, h - 38, h - 30]) {
    sCtx.beginPath();
    sCtx.moveTo(8, by);
    sCtx.lineTo(sw - 8, by);
    sCtx.stroke();
  }
  sCtx.save();
  sCtx.translate(sw * 0.5, h * 0.5);
  sCtx.rotate(-Math.PI / 2);
  sCtx.fillStyle = goldBright;
  sCtx.font = '700 14px Georgia, serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText(source.spineLabel, 0, 0, h * 0.65);
  sCtx.restore();

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  const spineMap = new THREE.CanvasTexture(spineCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 4;

  return { frontMap, backMap, spineMap, textures: [frontMap, backMap, spineMap] };
}

function buildMasoreticCodexArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const W = 0.57;
  const H = 0.77;
  const D = 0.25;
  const boardThick = 0.025;

  const tex = createMasoreticCodexTextures(source, 7801 + index * 53);

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex.frontMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.018,
    roughness: 0.62,
    metalness: 0.14,
    emissive: new THREE.Color('#3b220a'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const backMat = new THREE.MeshStandardMaterial({
    map: tex.backMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.016,
    roughness: 0.66,
    metalness: 0.12,
    emissive: new THREE.Color('#3b220a'),
    emissiveIntensity: 0.07,
    transparent: true,
    opacity: 0,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    map: tex.spineMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.018,
    roughness: 0.6,
    metalness: 0.14,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#3b220a'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const vellumMat = new THREE.MeshStandardMaterial({
    color: '#ead7b0',
    map: shared.creamPages.map,
    bumpMap: shared.creamPages.bumpMap,
    bumpScale: 0.016,
    roughness: 0.76,
    metalness: 0.04,
    emissive: new THREE.Color('#2d2210'),
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 0,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#deb962',
    roughness: 0.26,
    metalness: 0.86,
    emissive: accentColor,
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0,
  });

  const headbandMat = new THREE.MeshStandardMaterial({
    color: '#9c2c2c',
    roughness: 0.62,
    metalness: 0.12,
    transparent: true,
    opacity: 0,
  });

  materials.push(frontMat, backMat, spineMat, vellumMat, brassMat, headbandMat);
  coverMaterials.push(frontMat, backMat, spineMat);

  const boardGeo = createPlanarUvBoardGeometry(W, H, boardThick, 0.018, 0.008, 0.01);
  const frontBoard = new THREE.Mesh(boardGeo, frontMat);
  frontBoard.position.set(0, 0, D * 0.5 + boardThick * 0.44);
  frontBoard.userData = { intermediarySourceId: source.id };

  const backBoard = new THREE.Mesh(boardGeo, backMat);
  backBoard.position.set(0, 0, -(D * 0.5 + boardThick * 0.44));
  backBoard.userData = { intermediarySourceId: source.id };

  // Heavy sewn vellum signatures (6 visible stepped quires)
  const sigCount = 6;
  const sigD = (D - 0.016) / sigCount;
  for (let si = 0; si < sigCount; si++) {
    const zPos = -D * 0.5 + 0.008 + sigD * (si + 0.5);
    const sig = new THREE.Mesh(
      new THREE.BoxGeometry(W - 0.036, H - 0.044, sigD * 0.85),
      vellumMat
    );
    sig.position.set(-0.01, 0, zPos);
    sig.userData = { intermediarySourceId: source.id };
    group.add(sig);
  }
  const coreBlock = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.052, H - 0.058, D - 0.014),
    vellumMat
  );
  coreBlock.position.set(-0.016, 0, 0);
  group.add(coreBlock);

  // Raised 3D sculpted gold carpet-page medallion centerpiece on front board
  const zFront = D * 0.5 + boardThick * 0.92;
  const zBack = -(D * 0.5 + boardThick * 0.92);
  const medGroup = new THREE.Group();
  medGroup.position.set(0, H * 0.04, zFront + 0.003);
  const medRing = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.006, 8, 28), brassMat);
  const medStar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.054, 0.007, 8), brassMat);
  medStar.rotation.x = Math.PI / 2;
  const medBoss = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), brassMat);
  medBoss.scale.set(1, 1, 0.45);
  medBoss.position.z = 0.005;
  medGroup.add(medRing, medStar, medBoss);
  group.add(medGroup);

  // Rounded spine + 5 heavy raised leather spine ribs with gilded bands
  const spineRadius = D * 0.5 + boardThick * 0.48;
  const spineGroup = new THREE.Group();
  spineGroup.position.set(-W * 0.5, 0, 0);

  const spineMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(spineRadius, spineRadius, H + 0.012, 20, 1, true, Math.PI, Math.PI),
    spineMat
  );
  spineMesh.userData = { intermediarySourceId: source.id };
  spineGroup.add(spineMesh);

  const ribGeo = new THREE.TorusGeometry(spineRadius + 0.005, 0.012, 8, 18, Math.PI);
  ribGeo.rotateX(Math.PI / 2);
  ribGeo.rotateY(-Math.PI / 2);
  const bandGeo = new THREE.TorusGeometry(spineRadius + 0.003, 0.004, 6, 18, Math.PI);
  bandGeo.rotateX(Math.PI / 2);
  bandGeo.rotateY(-Math.PI / 2);

  for (const ry of [-H * 0.34, -H * 0.17, 0, H * 0.17, H * 0.34]) {
    const rib = new THREE.Mesh(ribGeo, spineMat);
    rib.position.y = ry;
    const b1 = new THREE.Mesh(bandGeo, brassMat);
    b1.position.y = ry + 0.015;
    const b2 = new THREE.Mesh(bandGeo, brassMat);
    b2.position.y = ry - 0.015;
    spineGroup.add(rib, b1, b2);
  }

  const capGeo = new THREE.CylinderGeometry(
    spineRadius * 0.86,
    spineRadius * 0.86,
    0.018,
    14,
    1,
    false,
    Math.PI,
    Math.PI
  );
  const headCap = new THREE.Mesh(capGeo, headbandMat);
  headCap.position.y = H * 0.5 - 0.012;
  const tailCap = new THREE.Mesh(capGeo, headbandMat);
  tailCap.position.y = -H * 0.5 + 0.012;
  spineGroup.add(headCap, tailCap);

  // Ornate brass corner bosses with domed studs on all 4 outer corners
  const cornerBossGeo = new THREE.CylinderGeometry(0.036, 0.042, 0.01, 6);
  cornerBossGeo.rotateX(Math.PI / 2);
  const studGeo = new THREE.SphereGeometry(0.011, 10, 8);
  for (const zSide of [zFront, zBack]) {
    const dirZ = zSide > 0 ? 1 : -1;
    for (const cy of [-H * 0.5 + 0.034, H * 0.5 - 0.034]) {
      const boss = new THREE.Mesh(cornerBossGeo, brassMat);
      boss.position.set(W * 0.5 - 0.034, cy, zSide);
      const stud = new THREE.Mesh(studGeo, brassMat);
      stud.scale.set(1, 1, 0.55);
      stud.position.set(W * 0.5 - 0.034, cy, zSide + dirZ * 0.006);
      group.add(boss, stud);
    }
  }

  // Twin oriental brass fore-edge clasp pins
  for (const cy of [-H * 0.22, H * 0.22]) {
    const claspBar = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, D + boardThick * 1.9), brassMat);
    claspBar.position.set(W * 0.5 - 0.012, cy, 0);
    group.add(claspBar);
  }

  group.add(frontBoard, backBoard, spineGroup);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    W * 2.35,
    H * 2.05,
    W * 1.28,
    H * 1.22,
    Math.max(0.32, D * 1.65)
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'masoretic-codex',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures: tex.textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// 5. Monastic Leather Codex (Codex Alexandrinus / Early Monastic Pandects)
// ============================================================================

function createMonasticCodexTextures(
  source: IntermediarySourceBook,
  seed: number
): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 384;
  const sw = 128;
  const rand = seededRand(seed);

  const baseHex = source.coverColor || '#4e1b24';
  const spineHex = source.spineColor || '#6b2733';
  const darkHex = '#230b10';

  const paintMonasticLeather = (ctx: CanvasRenderingContext2D, cw: number, ch: number, hex: string) => {
    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, hex);
    grad.addColorStop(0.55, darkHex);
    grad.addColorStop(1, '#18070a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    for (let i = 0; i < 280; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 224, 210, 0.04)' : 'rgba(6, 2, 3, 0.22)';
      ctx.beginPath();
      ctx.arc(rand() * cw, rand() * ch, 1.5 + rand() * 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Blind-tooled monastic outer & inner rectangle panels
    ctx.strokeStyle = 'rgba(12, 4, 6, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, cw - 36, ch - 36);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(28, 28, cw - 56, ch - 56);
    ctx.strokeStyle = 'rgba(218, 178, 102, 0.42)';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(22, 22, cw - 44, ch - 44);
  };

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const fCtx = frontCanvas.getContext('2d')!;
  paintMonasticLeather(fCtx, w, h, baseHex);

  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const bCtx = backCanvas.getContext('2d')!;
  bCtx.drawImage(frontCanvas, 0, 0);

  // Subtle Alexandrian cross & blind-tooled diamond medallion on front
  const mx = w * 0.5;
  const my = h * 0.45;
  fCtx.strokeStyle = 'rgba(228, 184, 98, 0.72)';
  fCtx.lineWidth = 2.0;
  fCtx.beginPath();
  fCtx.moveTo(mx, my - 46);
  fCtx.lineTo(mx + 38, my);
  fCtx.lineTo(mx, my + 46);
  fCtx.lineTo(mx - 38, my);
  fCtx.closePath();
  fCtx.stroke();

  fCtx.lineWidth = 2.6;
  fCtx.beginPath();
  fCtx.moveTo(mx, my - 24);
  fCtx.lineTo(mx, my + 24);
  fCtx.moveTo(mx - 18, my - 6);
  fCtx.lineTo(mx + 18, my - 6);
  fCtx.stroke();

  fCtx.fillStyle = 'rgba(228, 184, 98, 0.82)';
  fCtx.font = '700 14px Georgia, serif';
  fCtx.textAlign = 'center';
  fCtx.fillText(source.shortTitle.toUpperCase(), mx, h * 0.76);
  fCtx.font = '600 10px monospace';
  fCtx.fillStyle = 'rgba(244, 236, 224, 0.72)';
  fCtx.fillText(source.dateDisplay, mx, h * 0.83);

  const spineCanvas = document.createElement('canvas');
  spineCanvas.width = sw;
  spineCanvas.height = h;
  const sCtx = spineCanvas.getContext('2d')!;
  paintMonasticLeather(sCtx, sw, h, spineHex);
  sCtx.save();
  sCtx.translate(sw * 0.5, h * 0.5);
  sCtx.rotate(-Math.PI / 2);
  sCtx.fillStyle = '#ebd08a';
  sCtx.font = '700 13px Georgia, serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText(source.spineLabel, 0, 0, h * 0.64);
  sCtx.restore();

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  const spineMap = new THREE.CanvasTexture(spineCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 4;

  return { frontMap, backMap, spineMap, textures: [frontMap, backMap, spineMap] };
}

function buildMonasticCodexArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const W = 0.56;
  const H = 0.78;
  const D = 0.25;
  const boardThick = 0.024;

  const tex = createMonasticCodexTextures(source, 8001 + index * 37);

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex.frontMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.016,
    roughness: 0.66,
    metalness: 0.12,
    emissive: new THREE.Color('#2b0c12'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const backMat = new THREE.MeshStandardMaterial({
    map: tex.backMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.014,
    roughness: 0.68,
    metalness: 0.1,
    emissive: new THREE.Color('#2b0c12'),
    emissiveIntensity: 0.07,
    transparent: true,
    opacity: 0,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    map: tex.spineMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.016,
    roughness: 0.64,
    metalness: 0.12,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#2b0c12'),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const vellumMat = new THREE.MeshStandardMaterial({
    color: '#ead9b7',
    map: shared.creamPages.map,
    bumpMap: shared.creamPages.bumpMap,
    bumpScale: 0.014,
    roughness: 0.76,
    metalness: 0.04,
    emissive: new THREE.Color('#2d2210'),
    emissiveIntensity: 0.05,
    transparent: true,
    opacity: 0,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: '#d9b561',
    roughness: 0.28,
    metalness: 0.84,
    emissive: accentColor,
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const strapLeatherMat = new THREE.MeshStandardMaterial({
    color: '#5a2b1c',
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.06,
    transparent: true,
    opacity: 0,
  });

  materials.push(frontMat, backMat, spineMat, vellumMat, brassMat, strapLeatherMat);
  coverMaterials.push(frontMat, backMat, spineMat);

  const boardGeo = createPlanarUvBoardGeometry(W, H, boardThick, 0.016, 0.008, 0.01);
  const frontBoard = new THREE.Mesh(boardGeo, frontMat);
  frontBoard.position.set(0, 0, D * 0.5 + boardThick * 0.44);
  frontBoard.userData = { intermediarySourceId: source.id };

  const backBoard = new THREE.Mesh(boardGeo, backMat);
  backBoard.position.set(0, 0, -(D * 0.5 + boardThick * 0.44));
  backBoard.userData = { intermediarySourceId: source.id };

  const pagesMesh = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.036, H - 0.044, D - 0.01),
    vellumMat
  );
  pagesMesh.position.set(-0.012, 0, 0);
  pagesMesh.userData = { intermediarySourceId: source.id };

  // Rounded spine + 5 prominent raised leather spine bands
  const spineRadius = D * 0.5 + boardThick * 0.48;
  const spineGroup = new THREE.Group();
  spineGroup.position.set(-W * 0.5, 0, 0);
  spineGroup.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(spineRadius, spineRadius, H + 0.012, 20, 1, true, Math.PI, Math.PI),
      spineMat
    )
  );
  const ribGeo = new THREE.TorusGeometry(spineRadius + 0.006, 0.013, 8, 18, Math.PI);
  ribGeo.rotateX(Math.PI / 2);
  ribGeo.rotateY(-Math.PI / 2);
  for (const ry of [-H * 0.34, -H * 0.17, 0, H * 0.17, H * 0.34]) {
    const rib = new THREE.Mesh(ribGeo, spineMat);
    rib.position.y = ry;
    spineGroup.add(rib);
  }

  // Braided clasp straps wrapping fore-edge with brass catches
  const zFront = D * 0.5 + boardThick * 0.9;
  const zBack = -(D * 0.5 + boardThick * 0.9);
  for (const cy of [-H * 0.25, H * 0.25]) {
    // 3 parallel braided leather cords per clasp strap
    for (const dy of [-0.009, 0, 0.009]) {
      const braidSeg = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.007, D + boardThick * 1.9),
        strapLeatherMat
      );
      braidSeg.position.set(W * 0.5 + 0.005, cy + dy, 0);
      group.add(braidSeg);
    }
    const strapFront = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.01), strapLeatherMat);
    strapFront.position.set(W * 0.5 - 0.032, cy, zFront);
    const strapBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.01), strapLeatherMat);
    strapBack.position.set(W * 0.5 - 0.025, cy, zBack);
    const brassCatch = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.036, 0.014), brassMat);
    brassCatch.position.set(W * 0.5 - 0.068, cy, zFront);
    group.add(strapFront, strapBack, brassCatch);
  }

  // Brass corner bosses
  const bossGeo = new THREE.BoxGeometry(0.052, 0.052, 0.012);
  const studGeo = new THREE.SphereGeometry(0.01, 10, 8);
  for (const zSide of [zFront, zBack]) {
    const dirZ = zSide > 0 ? 1 : -1;
    for (const cy of [-H * 0.5 + 0.028, H * 0.5 - 0.028]) {
      const boss = new THREE.Mesh(bossGeo, brassMat);
      boss.position.set(W * 0.5 - 0.028, cy, zSide);
      const stud = new THREE.Mesh(studGeo, brassMat);
      stud.scale.set(1, 1, 0.5);
      stud.position.set(W * 0.5 - 0.028, cy, zSide + dirZ * 0.006);
      group.add(boss, stud);
    }
  }

  group.add(frontBoard, backBoard, pagesMesh, spineGroup);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    W * 2.35,
    H * 2.05,
    W * 1.28,
    H * 1.22,
    Math.max(0.32, D * 1.65)
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'monastic-codex',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures: tex.textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// 6. Scholarly Reference Volumes (BHS, NA28, BDB, BDAG, English Lineage)
// ============================================================================

interface ScholarlySpec {
  width: number;
  height: number;
  depth: number;
  mainColor: string;
  quarterSpineColor: string;
  accentHex: string;
  isTwoTone: boolean;
  isGildedEdges: boolean;
  hasRibbon: boolean;
  ribbonColor: string;
  frontHeadline: string;
  frontSub: string;
  spineTitle: string;
  emblemText: string;
}

function getScholarlySpec(source: IntermediarySourceBook): ScholarlySpec {
  switch (source.id) {
    case 'na28':
      return {
        width: 0.43,
        height: 0.62,
        depth: 0.16,
        mainColor: '#1b3869',
        quarterSpineColor: '#152b52',
        accentHex: '#e7c678',
        isTwoTone: false,
        isGildedEdges: false,
        hasRibbon: true,
        ribbonColor: '#8d2432',
        frontHeadline: 'NOVUM TESTAMENTUM',
        frontSub: 'GRAECE · NA28',
        spineTitle: 'NA28 · NESTLE-ALAND',
        emblemText: 'NA28',
      };
    case 'bhs':
      return {
        width: 0.51,
        height: 0.72,
        depth: 0.25,
        mainColor: '#8d3f2b',
        quarterSpineColor: '#75311f',
        accentHex: '#ecd18c',
        isTwoTone: false,
        isGildedEdges: false,
        hasRibbon: true,
        ribbonColor: '#4c2118',
        frontHeadline: 'BIBLIA HEBRAICA',
        frontSub: 'STUTTGARTENSIA · BHS',
        spineTitle: 'BHS · HEBREW OT',
        emblemText: 'תנ״ך',
      };
    case 'hebrew-lexicon':
      return {
        width: 0.54,
        height: 0.77,
        depth: 0.27,
        mainColor: '#8a523b',
        quarterSpineColor: '#461f18',
        accentHex: '#f0b86c',
        isTwoTone: true,
        isGildedEdges: false,
        hasRibbon: false,
        ribbonColor: '#461f18',
        frontHeadline: 'HEBREW & ARAMAIC',
        frontSub: 'BDB · HALOT LEXICON',
        spineTitle: 'BDB · HEBREW LEXICON',
        emblemText: 'א·ת',
      };
    case 'greek-lexicon':
      return {
        width: 0.54,
        height: 0.77,
        depth: 0.27,
        mainColor: '#3f5482',
        quarterSpineColor: '#1b2646',
        accentHex: '#b4c9f2',
        isTwoTone: true,
        isGildedEdges: false,
        hasRibbon: false,
        ribbonColor: '#1b2646',
        frontHeadline: 'KOINE GREEK',
        frontSub: 'BDAG · LEXICON',
        spineTitle: 'BDAG · GREEK LEXICON',
        emblemText: 'Α·Ω',
      };
    case 'english-lineage':
    default:
      return {
        width: 0.53,
        height: 0.76,
        depth: 0.21,
        mainColor: '#4e1d2b',
        quarterSpineColor: '#3d1520',
        accentHex: '#f6c85f',
        isTwoTone: false,
        isGildedEdges: true,
        hasRibbon: true,
        ribbonColor: '#9e2334',
        frontHeadline: 'ENGLISH BIBLE',
        frontSub: '1526 TYNDALE → TODAY',
        spineTitle: '1526 → TODAY · ENGLISH',
        emblemText: '1526',
      };
  }
}

function createScholarlyVolumeTextures(
  source: IntermediarySourceBook,
  spec: ScholarlySpec
): {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  spineMap: THREE.CanvasTexture;
  textures: THREE.CanvasTexture[];
} {
  const w = 256;
  const h = 384;
  const sw = 128;

  const paintBuckram = (
    ctx: CanvasRenderingContext2D,
    cw: number,
    ch: number,
    isFront: boolean,
    isSpine: boolean
  ) => {
    const main = new THREE.Color(isSpine ? spec.quarterSpineColor : spec.mainColor);
    const dark = main.clone().multiplyScalar(0.66);
    const light = main.clone().lerp(new THREE.Color('#ffffff'), 0.12);

    const grad = ctx.createLinearGradient(0, 0, cw, ch);
    grad.addColorStop(0, `#${light.getHexString()}`);
    grad.addColorStop(0.5, `#${main.getHexString()}`);
    grad.addColorStop(1, `#${dark.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);

    // Two-tone quarter-bound spine strip on front/back cover
    if (spec.isTwoTone && !isSpine) {
      const stripW = cw * 0.24;
      const stripX = isFront ? 0 : cw - stripW;
      ctx.fillStyle = spec.quarterSpineColor;
      ctx.fillRect(stripX, 0, stripW, ch);
      ctx.strokeStyle = spec.accentHex;
      ctx.lineWidth = 2.0;
      const ruleX = isFront ? stripW : cw - stripW;
      ctx.beginPath();
      ctx.moveTo(ruleX, 0);
      ctx.lineTo(ruleX, ch);
      ctx.stroke();
    }

    // Crisp woven bookcloth / buckram cross-grain
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let y = 0; y < ch; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    for (let x = 0; x < cw; x += 4) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }

    const vig = ctx.createRadialGradient(cw * 0.5, ch * 0.5, cw * 0.2, cw * 0.5, ch * 0.5, ch * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, cw, ch);
  };

  // Front
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = w;
  frontCanvas.height = h;
  const fCtx = frontCanvas.getContext('2d')!;
  paintBuckram(fCtx, w, h, true, false);

  const centerOffset = spec.isTwoTone ? w * 0.58 : w * 0.5;
  const foil = spec.accentHex;

  if (spec.isGildedEdges) {
    // Heritage double gold-fillet frame & corner fleurons
    fCtx.strokeStyle = foil;
    fCtx.lineWidth = 2.4;
    fCtx.strokeRect(16, 16, w - 32, h - 32);
    fCtx.lineWidth = 1.1;
    fCtx.strokeRect(23, 23, w - 46, h - 46);
  } else {
    // Clean scholarly rule frame
    fCtx.strokeStyle = foil;
    fCtx.globalAlpha = 0.72;
    fCtx.lineWidth = 1.4;
    fCtx.strokeRect(spec.isTwoTone ? w * 0.28 : 20, 20, spec.isTwoTone ? w * 0.64 : w - 40, h - 40);
    fCtx.globalAlpha = 1;
  }

  // Emblem & crisp scholarly typography
  fCtx.strokeStyle = foil;
  fCtx.lineWidth = 1.6;
  fCtx.beginPath();
  fCtx.arc(centerOffset, h * 0.34, 30, 0, Math.PI * 2);
  fCtx.stroke();

  fCtx.fillStyle = foil;
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.font = '700 18px Georgia, serif';
  fCtx.fillText(spec.emblemText, centerOffset, h * 0.34 + 1);

  fCtx.textBaseline = 'alphabetic';
  fCtx.font = '700 15px Georgia, serif';
  fCtx.fillText(spec.frontHeadline, centerOffset, h * 0.56, w * 0.68);
  fCtx.fillStyle = 'rgba(248, 240, 224, 0.86)';
  fCtx.font = '600 11px Georgia, serif';
  fCtx.fillText(spec.frontSub, centerOffset, h * 0.635, w * 0.68);
  fCtx.fillStyle = 'rgba(248, 240, 224, 0.65)';
  fCtx.font = '500 10px monospace';
  fCtx.fillText(source.dateDisplay, centerOffset, h * 0.74, w * 0.68);

  // Back
  const backCanvas = document.createElement('canvas');
  backCanvas.width = w;
  backCanvas.height = h;
  const bCtx = backCanvas.getContext('2d')!;
  paintBuckram(bCtx, w, h, false, false);
  if (spec.isGildedEdges) {
    bCtx.strokeStyle = foil;
    bCtx.lineWidth = 2.0;
    bCtx.strokeRect(16, 16, w - 32, h - 32);
  }

  // Spine
  const spineCanvas = document.createElement('canvas');
  spineCanvas.width = sw;
  spineCanvas.height = h;
  const sCtx = spineCanvas.getContext('2d')!;
  paintBuckram(sCtx, sw, h, false, true);

  if (source.id === 'bhs') {
    // Classic BHS dark spine title panel with gold rules
    sCtx.fillStyle = '#1b1716';
    sCtx.fillRect(10, h * 0.22, sw - 20, h * 0.56);
    sCtx.strokeStyle = foil;
    sCtx.lineWidth = 2;
    sCtx.strokeRect(10, h * 0.22, sw - 20, h * 0.56);
  } else {
    sCtx.strokeStyle = foil;
    sCtx.lineWidth = 1.8;
    for (const by of [28, 36, h - 36, h - 28]) {
      sCtx.beginPath();
      sCtx.moveTo(8, by);
      sCtx.lineTo(sw - 8, by);
      sCtx.stroke();
    }
  }

  sCtx.save();
  sCtx.translate(sw * 0.5, h * 0.5);
  sCtx.rotate(-Math.PI / 2);
  sCtx.fillStyle = foil;
  sCtx.font = '700 13px Georgia, serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText(spec.spineTitle, 0, 0, h * 0.54);
  sCtx.restore();

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = 4;
  const backMap = new THREE.CanvasTexture(backCanvas);
  backMap.colorSpace = THREE.SRGBColorSpace;
  backMap.anisotropy = 4;
  const spineMap = new THREE.CanvasTexture(spineCanvas);
  spineMap.colorSpace = THREE.SRGBColorSpace;
  spineMap.anisotropy = 4;

  return { frontMap, backMap, spineMap, textures: [frontMap, backMap, spineMap] };
}

function buildScholarlyVolumeArtifact(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const group = new THREE.Group();
  const materials: THREE.MeshStandardMaterial[] = [];
  const coverMaterials: THREE.MeshStandardMaterial[] = [];
  const accentColor = new THREE.Color(source.accentColor);

  const spec = getScholarlySpec(source);
  const W = spec.width;
  const H = spec.height;
  const D = spec.depth;
  const boardThick = 0.02;

  const tex = createScholarlyVolumeTextures(source, spec);

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex.frontMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.009,
    roughness: spec.isGildedEdges ? 0.54 : 0.68,
    metalness: spec.isGildedEdges ? 0.16 : 0.06,
    emissive: new THREE.Color(spec.mainColor).multiplyScalar(0.28),
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0,
  });

  const backMat = new THREE.MeshStandardMaterial({
    map: tex.backMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.008,
    roughness: spec.isGildedEdges ? 0.56 : 0.7,
    metalness: spec.isGildedEdges ? 0.14 : 0.06,
    emissive: new THREE.Color(spec.mainColor).multiplyScalar(0.24),
    emissiveIntensity: 0.08,
    transparent: true,
    opacity: 0,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    map: tex.spineMap,
    bumpMap: shared.volumeBumpMap,
    bumpScale: 0.009,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
    emissive: new THREE.Color(spec.quarterSpineColor).multiplyScalar(0.32),
    emissiveIntensity: 0.1,
    transparent: true,
    opacity: 0,
  });

  const pagesMat = new THREE.MeshStandardMaterial({
    color: spec.isGildedEdges ? '#e5c474' : '#f4eedf',
    map: shared.creamPages.map,
    bumpMap: shared.creamPages.bumpMap,
    bumpScale: 0.008,
    roughness: spec.isGildedEdges ? 0.28 : 0.74,
    metalness: spec.isGildedEdges ? 0.72 : 0.02,
    transparent: true,
    opacity: 0,
  });

  const ribbonMat = new THREE.MeshStandardMaterial({
    color: spec.ribbonColor,
    roughness: 0.48,
    metalness: 0.06,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
  });

  const headbandMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    roughness: 0.55,
    metalness: 0.15,
    transparent: true,
    opacity: 0,
  });

  materials.push(frontMat, backMat, spineMat, pagesMat, ribbonMat, headbandMat);
  coverMaterials.push(frontMat, backMat, spineMat);

  const boardGeo = createPlanarUvBoardGeometry(W, H, boardThick, 0.012, 0.006, 0.007);
  const frontBoard = new THREE.Mesh(boardGeo, frontMat);
  frontBoard.position.set(0, 0, D * 0.5 + boardThick * 0.42);
  frontBoard.userData = { intermediarySourceId: source.id };

  const backBoard = new THREE.Mesh(boardGeo, backMat);
  backBoard.position.set(0, 0, -(D * 0.5 + boardThick * 0.42));
  backBoard.userData = { intermediarySourceId: source.id };

  const pagesMesh = new THREE.Mesh(
    new THREE.BoxGeometry(W - 0.032, H - 0.04, D - 0.008),
    pagesMat
  );
  pagesMesh.position.set(-0.01, 0, 0);
  pagesMesh.userData = { intermediarySourceId: source.id };

  const spineRadius = D * 0.5 + boardThick * 0.46;
  const spineGroup = new THREE.Group();
  spineGroup.position.set(-W * 0.5, 0, 0);
  spineGroup.add(
    new THREE.Mesh(
      new THREE.CylinderGeometry(spineRadius, spineRadius, H + 0.01, 20, 1, true, Math.PI, Math.PI),
      spineMat
    )
  );

  const capGeo = new THREE.CylinderGeometry(
    spineRadius * 0.86,
    spineRadius * 0.86,
    0.016,
    14,
    1,
    false,
    Math.PI,
    Math.PI
  );
  const headCap = new THREE.Mesh(capGeo, headbandMat);
  headCap.position.y = H * 0.5 - 0.01;
  const tailCap = new THREE.Mesh(capGeo, headbandMat);
  tailCap.position.y = -H * 0.5 + 0.01;
  spineGroup.add(headCap, tailCap);

  if (spec.hasRibbon) {
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.14), ribbonMat);
    ribbon.position.set(W * 0.14, -H * 0.5 - 0.045, 0.01);
    ribbon.rotation.set(0.18, 0.06, -0.1);
    group.add(ribbon);
  }

  group.add(frontBoard, backBoard, pagesMesh, spineGroup);

  const { haloMesh, haloMat, hitMesh } = createHaloAndHit(
    accentColor,
    shared.softGlowTexture,
    source.id,
    W * 2.4,
    H * 2.1,
    W * 1.28,
    H * 1.22,
    Math.max(0.32, D * 1.65)
  );
  group.add(haloMesh, hitMesh);
  group.visible = false;

  return {
    source,
    index,
    artifactForm: 'scholarly-volume',
    group,
    hitMesh,
    haloMesh,
    haloMat,
    materials,
    coverMaterials,
    textures: tex.textures,
    accentColor,
    currentPos: new THREE.Vector3(0, -1.3, 0),
    phase: index * 0.54,
  };
}

// ============================================================================
// Public Factory Entrypoint
// ============================================================================

export function buildIntermediaryArtifactMesh(
  source: IntermediarySourceBook,
  index: number,
  shared: SharedArtifactTextures
): IntermediaryArtifactNode3D {
  const form = getIntermediaryArtifactForm(source);
  switch (form) {
    case 'jar-scrolls':
      return buildJarScrollsArtifact(source, index, shared);
    case 'papyrus-scroll-bundle':
      return buildPapyrusScrollBundleArtifact(source, index, shared);
    case 'square-uncial-codex':
      return buildSquareUncialCodexArtifact(source, index, shared);
    case 'masoretic-codex':
      return buildMasoreticCodexArtifact(source, index, shared);
    case 'monastic-codex':
      return buildMonasticCodexArtifact(source, index, shared);
    case 'scholarly-volume':
    default:
      return buildScholarlyVolumeArtifact(source, index, shared);
  }
}
