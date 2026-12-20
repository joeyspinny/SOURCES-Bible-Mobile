#!/usr/bin/env node
/**
 * Builds the slim native Capacitor web bundle in `dist-native/` with
 * `VITE_DYNAMIC_IMAGERY=true` and `VITE_REMOTE_ASSET_ORIGIN` enabled, then
 * strips heavy manuscript folio image directories and per-book `/pixel-map/`
 * shard directories (preserving `pixel-map/manifest.json`, `bible-text/`,
 * `lexicon/`, `models/`, and `images/scroll-ui/`) so the native bundle stays
 * well under Google Play / App Store 200 MB binary limits.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'dist-native');

const REMOTE_ORIGIN = (
  process.env.VITE_REMOTE_ASSET_ORIGIN || 'https://sources-bible-mobile.pages.dev'
).replace(/\/+$/, '');

const STRIPPED_IMAGE_DIRS = [
  'images/vaticanus',
  'images/leningrad',
  'images/sinaiticus',
  'images/dss',
  'images/manuscripts',
];

function measureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    return { bytes: 0, files: 0 };
  }
  let bytes = 0;
  let files = 0;
  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        bytes += fs.statSync(full).size;
        files += 1;
      }
    }
  }
  return { bytes, files };
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function runCommand(cmd, args, extraEnv = {}) {
  execFileSync(cmd, args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });
}

function assertExists(relPath, description) {
  const full = path.join(OUT_DIR, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Verification failed — missing ${description}: ${relPath}`);
  }
}

function main() {
  console.log('=== SOURCES Bible Mobile — Native Slim Bundle Builder ===');
  console.log(`Remote asset origin: ${REMOTE_ORIGIN}`);
  console.log(`Output directory:    ${OUT_DIR}\n`);

  console.log('1. Running TypeScript check (`tsc -b`)...');
  runCommand('npx', ['tsc', '-b']);

  console.log('\n2. Running Vite native build (`VITE_DYNAMIC_IMAGERY=true`)...');
  runCommand(
    'npx',
    ['vite', 'build', '--outDir', 'dist-native', '--emptyOutDir'],
    {
      VITE_DYNAMIC_IMAGERY: 'true',
      VITE_REMOTE_ASSET_ORIGIN: REMOTE_ORIGIN,
    },
  );

  const beforeStats = measureDir(OUT_DIR);

  console.log('\n3. Stripping heavy manuscript images & per-book pixel-map shards from dist-native/...');
  const strippedBreakdown = [];
  for (const relDir of STRIPPED_IMAGE_DIRS) {
    const absDir = path.join(OUT_DIR, relDir);
    const stats = measureDir(absDir);
    strippedBreakdown.push({ relDir, ...stats });
    if (fs.existsSync(absDir)) {
      fs.rmSync(absDir, { recursive: true, force: true });
    }
  }

  // Strip dist-native/pixel-map/* subdirectories while preserving pixel-map/manifest.json
  const pixelMapRoot = path.join(OUT_DIR, 'pixel-map');
  let pixelMapBytes = 0;
  let pixelMapFiles = 0;
  let pixelMapDirsRemoved = 0;
  if (fs.existsSync(pixelMapRoot)) {
    const entries = fs.readdirSync(pixelMapRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const subDir = path.join(pixelMapRoot, entry.name);
        const subStats = measureDir(subDir);
        pixelMapBytes += subStats.bytes;
        pixelMapFiles += subStats.files;
        pixelMapDirsRemoved += 1;
        fs.rmSync(subDir, { recursive: true, force: true });
      }
    }
  }
  strippedBreakdown.push({
    relDir: `pixel-map/* (${pixelMapDirsRemoved} book dirs)`,
    bytes: pixelMapBytes,
    files: pixelMapFiles,
  });

  const afterStats = measureDir(OUT_DIR);
  const savedBytes = Math.max(0, beforeStats.bytes - afterStats.bytes);
  const savedPct =
    beforeStats.bytes > 0 ? ((savedBytes / beforeStats.bytes) * 100).toFixed(1) : '0.0';

  console.log('\n4. Verifying dist-native/ integrity...');
  assertExists('index.html', 'entry HTML');
  assertExists('version.json', 'version manifest');
  assertExists('bible-text/codex-vaticanus-folios.json', 'Vaticanus folio manifest');
  assertExists('bible-text/codex-sinaiticus-folios.json', 'Sinaiticus folio manifest');
  assertExists('bible-text/leningrad-codex-folios.json', 'Leningrad folio manifest');
  assertExists('pixel-map/manifest.json', 'pixel-map manifest');
  assertExists('search-index/meta.json', 'search-index meta');
  assertExists('models', '3D models directory');
  assertExists('images/scroll-ui', 'scroll-ui assets directory');
  assertExists('lexicon', 'lexicon directory');

  for (const relDir of STRIPPED_IMAGE_DIRS) {
    const absDir = path.join(OUT_DIR, relDir);
    if (fs.existsSync(absDir)) {
      throw new Error(`Verification failed — stripped directory still exists: ${relDir}`);
    }
  }

  if (fs.existsSync(pixelMapRoot)) {
    const remainingSubdirs = fs
      .readdirSync(pixelMapRoot, { withFileTypes: true })
      .filter((ent) => ent.isDirectory());
    if (remainingSubdirs.length > 0) {
      throw new Error(
        `Verification failed — unstripped pixel-map subdirectories remain: ${remainingSubdirs.map((d) => d.name).join(', ')}`,
      );
    }
  }

  const assetsDir = path.join(OUT_DIR, 'assets');
  const jsFiles = fs.existsSync(assetsDir)
    ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js'))
    : [];
  if (jsFiles.length === 0) {
    throw new Error('Verification failed — no compiled JS bundles found in dist-native/assets');
  }
  const hasRemoteOrigin = jsFiles.some((f) =>
    fs.readFileSync(path.join(assetsDir, f), 'utf8').includes(REMOTE_ORIGIN),
  );
  if (!hasRemoteOrigin) {
    throw new Error(
      `Verification failed — expected remote asset origin "${REMOTE_ORIGIN}" in compiled JS bundle`,
    );
  }

  const afterMb = afterStats.bytes / (1024 * 1024);
  if (afterMb >= 200) {
    throw new Error(
      `Verification failed — dist-native/ is ${afterMb.toFixed(2)} MB (exceeds 200 MB store binary limit)`,
    );
  }

  const modelsStats = measureDir(path.join(OUT_DIR, 'models'));
  const scrollUiStats = measureDir(path.join(OUT_DIR, 'images/scroll-ui'));
  const bibleTextStats = measureDir(path.join(OUT_DIR, 'bible-text'));
  const lexiconStats = measureDir(path.join(OUT_DIR, 'lexicon'));

  console.log('\n=== Native Bundle Size Report ===');
  console.log(
    `Full dist (before strip): ${formatMb(beforeStats.bytes)} (${beforeStats.files} files)`,
  );
  console.log(
    `Slim dist-native (after): ${formatMb(afterStats.bytes)} (${afterStats.files} files)`,
  );
  console.log(`Total saved:              ${formatMb(savedBytes)} (-${savedPct}%)`);
  console.log('\nStripped dynamic asset directories:');
  for (const item of strippedBreakdown) {
    console.log(
      `  - ${item.relDir.padEnd(32)} ${formatMb(item.bytes).padStart(10)} (${item.files} files)`,
    );
  }
  console.log('\nRetained core offline assets:');
  console.log(`  - bible-text/                    ${formatMb(bibleTextStats.bytes).padStart(10)} (${bibleTextStats.files} files)`);
  console.log(`  - lexicon/                       ${formatMb(lexiconStats.bytes).padStart(10)} (${lexiconStats.files} files)`);
  console.log(`  - models/                        ${formatMb(modelsStats.bytes).padStart(10)} (${modelsStats.files} files)`);
  console.log(`  - images/scroll-ui/              ${formatMb(scrollUiStats.bytes).padStart(10)} (${scrollUiStats.files} files)`);
  console.log(`  - pixel-map/manifest.json        preserved`);
  console.log(`  - Remote origin baked:           ${REMOTE_ORIGIN}`);
  console.log('\n[OK] dist-native/ verified (< 200 MB store limit) and ready for Capacitor sync.');
}

main();
