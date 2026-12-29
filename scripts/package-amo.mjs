import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.dirname(rootDir);
const distDir = path.join(projectDir, 'dist');
const releaseDir = path.join(projectDir, 'release');

async function main() {
  const manifest = JSON.parse(await readFile(path.join(projectDir, 'manifest.json'), 'utf8'));
  const version = manifest.version;

  // 1. Build clean production dist/ (no sourcemaps)
  execFileSync(process.execPath, [path.join(projectDir, 'build.mjs'), '--prod'], {
    cwd: projectDir,
    stdio: 'inherit',
  });

  await rm(releaseDir, { recursive: true, force: true });
  await mkdir(releaseDir, { recursive: true });

  const extZip = path.join(releaseDir, `snaptranslate-extension-v${version}.zip`);
  const srcZip = path.join(releaseDir, `snaptranslate-source-v${version}.zip`);

  // Use tar.exe (libarchive) instead of PowerShell Compress-Archive so ZIP entries
  // use POSIX forward slashes ('/') as required by Mozilla Add-ons (AMO).
  const tarBin = process.platform === 'win32' ? 'tar.exe' : 'tar';

  // 2. Zip dist/ contents with manifest.json at the archive root
  const distEntries = await readdir(distDir);
  execFileSync(tarBin, ['-a', '-cf', extZip, ...distEntries], {
    cwd: distDir,
    stdio: 'inherit',
  });

  // 3. Zip original source code + reproducible build instructions for AMO reviewers
  const srcItems = [
    '_locales',
    'assets',
    'scripts',
    'src',
    'tests',
    'build.mjs',
    'manifest.json',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'README.md',
    'PRIVACY.md',
    'LICENSE',
  ];

  execFileSync(tarBin, ['-a', '-cf', srcZip, ...srcItems], {
    cwd: projectDir,
    stdio: 'inherit',
  });

  console.log(`\nRelease packages created in: ${releaseDir}`);
  console.log(`- Extension ZIP: ${extZip}`);
  console.log(`- Source ZIP:    ${srcZip}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
