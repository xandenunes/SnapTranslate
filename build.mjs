import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(rootDir, 'dist');
const isProd = process.argv.includes('--prod');

async function copyStatic() {
  await cp(path.join(rootDir, 'manifest.json'), path.join(distDir, 'manifest.json'));
  await cp(path.join(rootDir, '_locales'), path.join(distDir, '_locales'), { recursive: true });
  await cp(path.join(rootDir, 'assets'), path.join(distDir, 'assets'), { recursive: true });

  // Bundle Tesseract.js worker & WASM core locally so Firefox MV3 CSP allows them
  // without loading remote executable scripts from CDNs.
  const tesseractVendorDir = path.join(distDir, 'vendor', 'tesseract');
  await mkdir(tesseractVendorDir, { recursive: true });
  await cp(
    path.join(rootDir, 'node_modules', 'tesseract.js', 'dist', 'worker.min.js'),
    path.join(tesseractVendorDir, 'worker.min.js'),
  );
  const coreFiles = [
    'tesseract-core.wasm.js',
    'tesseract-core.wasm',
    'tesseract-core-simd.wasm.js',
    'tesseract-core-simd.wasm',
    'tesseract-core-lstm.wasm.js',
    'tesseract-core-lstm.wasm',
    'tesseract-core-simd-lstm.wasm.js',
    'tesseract-core-simd-lstm.wasm',
  ];
  for (const file of coreFiles) {
    await cp(
      path.join(rootDir, 'node_modules', 'tesseract.js-core', file),
      path.join(tesseractVendorDir, file),
    );
  }

  // Bundle ONNX Runtime WASM files locally so Transformers.js satisfies Firefox MV3 CSP
  // without dynamically importing modules from cdn.jsdelivr.net.
  const ortVendorDir = path.join(distDir, 'vendor', 'ort');
  await mkdir(ortVendorDir, { recursive: true });
  const ortFiles = [
    'ort-wasm-simd-threaded.jsep.mjs',
    'ort-wasm-simd-threaded.jsep.wasm',
  ];
  for (const file of ortFiles) {
    await cp(
      path.join(rootDir, 'node_modules', '@huggingface', 'transformers', 'dist', file),
      path.join(ortVendorDir, file),
    );
  }

  const staticPages = [
    ['src/popup/index.html', 'popup/index.html'],
    ['src/popup/popup.css', 'popup/popup.css'],
    ['src/options/index.html', 'options/index.html'],
    ['src/options/options.css', 'options/options.css'],
    ['src/viewer/index.html', 'viewer/index.html'],
    ['src/viewer/viewer.css', 'viewer/viewer.css'],
    ['src/styles/tokens.css', 'styles/tokens.css'],
  ];

  for (const [srcRel, destRel] of staticPages) {
    const srcPath = path.join(rootDir, srcRel);
    try {
      const content = await readFile(srcPath);
      const destPath = path.join(distDir, destRel);
      await mkdir(path.dirname(destPath), { recursive: true });
      await writeFile(destPath, content);
    } catch (err) {
      if (err && err.code === 'ENOENT') continue;
      throw err;
    }
  }
}

async function bundleEntry(entryRel, outRel, format = 'esm') {
  const entryPath = path.join(rootDir, entryRel);
  try {
    await readFile(entryPath);
  } catch (err) {
    if (err && err.code === 'ENOENT') return;
    throw err;
  }

  await build({
    entryPoints: [entryPath],
    outfile: path.join(distDir, outRel),
    bundle: true,
    format,
    target: 'firefox115',
    platform: 'browser',
    sourcemap: !isProd,
    logLevel: 'info',
    loader: {
      '.css': 'text',
      '.svg': 'text',
    },
    define: {
      'process.env.NODE_ENV': '"production"',
    },
  });
}

async function cleanDist() {
  try {
    await rm(distDir, { recursive: true, force: true });
  } catch (err) {
    if (!err || (err.code !== 'EPERM' && err.code !== 'EBUSY')) {
      throw err;
    }
  }
  await mkdir(distDir, { recursive: true });
}

async function main() {
  await cleanDist();

  await copyStatic();

  await Promise.all([
    bundleEntry('src/background/index.ts', 'background.js', 'iife'),
    bundleEntry('src/content/overlay.ts', 'content/overlay.js', 'iife'),
    bundleEntry('src/popup/popup.ts', 'popup/popup.js', 'esm'),
    bundleEntry('src/options/options.ts', 'options/options.js', 'esm'),
    bundleEntry('src/viewer/viewer.ts', 'viewer/viewer.js', 'esm'),
  ]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
