import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { collectRustLicences } from './rustLicences.ts';

const PACKED_PATHS = [
  'src',
  'roles',
  'bin',
  'package.json',
  'README.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
];
const SETUP_FEATURE = 'setup';
const BYTES_PER_MB = 1_000_000;

const projectFolder = resolve(import.meta.dirname, '../..');
const desktopFolder = join(projectFolder, 'desktop');
const buildFolder = join(desktopFolder, 'target/package');
const outputFolder = join(projectFolder, 'dist');
const programFolder = join(outputFolder, 'Mica');
const setupFile = join(outputFolder, 'Mica-Setup.exe');
const givenLicences = join(import.meta.dirname, 'licences');
const nodeLicence = join(givenLicences, `Node.js ${process.version}.txt`);

stopWithoutNodeLicence();
buildPrograms();
rmSync(outputFolder, { recursive: true, force: true });
copyMicaFiles();
copyPrograms();
const packagesWithoutText = writeLicences();
const setupProgram = join(buildFolder, 'release/mica-setup.exe');
execFileSync(setupProgram, ['--quiet', `--pack=${programFolder}`, `--into=${setupFile}`], {
  stdio: 'inherit',
});

const setupBytes = readFileSync(setupFile);
console.log(`\n${setupFile}`);
console.log(`${(setupBytes.length / BYTES_PER_MB).toFixed(1)} MB`);
console.log(`SHA-256 ${createHash('sha256').update(setupBytes).digest('hex')}`);
if (packagesWithoutText.length > 0) {
  console.log(`Rust packages without an own licence text: ${packagesWithoutText.join(', ')}`);
}

function stopWithoutNodeLicence(): void {
  if (existsSync(nodeLicence)) return;
  console.error(
    `Mica brings its own copy of Node.js ${process.version}, and the licence of that version is missing.\n` +
      `Save https://github.com/nodejs/node/blob/${process.version}/LICENSE as ${nodeLicence}`,
  );
  process.exit(1);
}

function buildPrograms(): void {
  const cargoHome = process.env.CARGO_HOME ?? join(homedir(), '.cargo');
  const hiddenPaths = [
    `--remap-path-prefix=${cargoHome}=cargo`,
    `--remap-path-prefix=${projectFolder}=mica`,
  ];
  execFileSync(
    'cargo',
    ['build', '--release', '--locked', `--features=${SETUP_FEATURE}`, `--target-dir=${buildFolder}`],
    {
      cwd: desktopFolder,
      env: { ...process.env, CARGO_ENCODED_RUSTFLAGS: hiddenPaths.join('\x1f') },
      stdio: 'inherit',
    },
  );
}

function copyMicaFiles(): void {
  const answer = execFileSync('git', ['ls-files', '-z', '--', ...PACKED_PATHS], {
    cwd: projectFolder,
    encoding: 'utf8',
  });
  for (const name of answer.split('\0').filter(Boolean)) {
    const target = join(programFolder, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(projectFolder, name), target);
  }
}

function copyPrograms(): void {
  copyFileSync(process.execPath, join(programFolder, 'node.exe'));
  copyFileSync(join(buildFolder, 'release/mica.exe'), join(programFolder, 'mica.exe'));
  copyFileSync(join(buildFolder, 'release/mica-setup.exe'), join(programFolder, 'Remove Mica.exe'));
}

function writeLicences(): string[] {
  const licenceFolder = join(programFolder, 'licences');
  cpSync(givenLicences, licenceFolder, { recursive: true });
  const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).trim();
  const rustTexts = join(sysroot, 'share/doc/rust');
  copyFileSync(
    join(rustTexts, 'COPYRIGHT-library.html'),
    join(licenceFolder, 'Rust standard library.html'),
  );
  cpSync(join(rustTexts, 'licenses'), join(licenceFolder, 'licenses'), { recursive: true });
  const rust = collectRustLicences(desktopFolder, SETUP_FEATURE);
  writeFileSync(join(licenceFolder, 'Rust packages.txt'), rust.text);
  return rust.withoutText;
}
