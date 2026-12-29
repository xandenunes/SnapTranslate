import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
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

  // 2. Zip dist/ contents with manifest.json at the archive root (required by AMO)
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path '${path.join(distDir, '*')}' -DestinationPath '${extZip}' -Force`,
    ],
    { cwd: projectDir, stdio: 'inherit' },
  );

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
  ]
    .map((item) => `'${path.join(projectDir, item)}'`)
    .join(', ');

  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference = 'SilentlyContinue'; Compress-Archive -Path ${srcItems} -DestinationPath '${srcZip}' -Force`,
    ],
    { cwd: projectDir, stdio: 'inherit' },
  );

  console.log(`\nRelease packages created in: ${releaseDir}`);
  console.log(`- Extension ZIP: ${extZip}`);
  console.log(`- Source ZIP:    ${srcZip}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
