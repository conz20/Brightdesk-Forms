#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, 'rust', 'Cargo.toml');
const TARGET_OUTPUTS = Object.freeze({
  win32: { filename: 'brightdesk_engine.dll', target: 'x86_64-pc-windows-msvc' },
  darwin: { filename: 'libbrightdesk_engine.dylib', targets: ['aarch64-apple-darwin', 'x86_64-apple-darwin'] },
  linux: { filename: 'libbrightdesk_engine.so', target: 'x86_64-unknown-linux-gnu' }
});

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || ROOT,
    env: options.env || process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(command + ' failed with exit code ' + String(result.status ?? 1));
  }
}

function getPlatformPlan(platform = process.platform, arch = process.arch) {
  const plan = TARGET_OUTPUTS[platform];
  if (!plan) throw new Error('Brightdesk Forms Rust export is supported on Windows, macOS and Linux only.');
  if (arch !== 'x64' && !(platform === 'darwin' && arch === 'arm64')) {
    throw new Error('Brightdesk Forms Rust export currently builds x64 Windows/Linux and universal macOS binaries.');
  }
  return plan;
}

function cargoBuild(target, root = ROOT, manifest = path.join(root, 'rust', 'Cargo.toml')) {
  run('cargo', [
    'build',
    '--manifest-path', manifest,
    '--package', 'brightdesk-engine',
    '--release', '--locked',
    ...(target ? ['--target', target] : [])
  ], { cwd: root });
}

function buildNative({ platform = process.platform, arch = process.arch, rootDir = ROOT } = {}) {
  const plan = getPlatformPlan(platform, arch);
  const root = path.resolve(rootDir);
  const manifest = path.join(root, 'rust', 'Cargo.toml');
  const outputDir = path.join(root, 'native');
  fs.mkdirSync(outputDir, { recursive: true });
  const destination = path.join(outputDir, 'brightdesk_engine.node');
  const libraryPath = target => path.join(
    root,
    'rust',
    'target',
    ...(target ? [target] : []),
    'release',
    plan.filename
  );

  if (platform === 'darwin') {
    run('rustup', ['target', 'add', ...plan.targets], { cwd: root });
    for (const target of plan.targets) {
      run('cargo', [
        'build', '--manifest-path', manifest, '--package', 'brightdesk-engine',
        '--release', '--locked', '--target', target
      ], { cwd: root });
      if (!fs.existsSync(libraryPath(target))) {
        throw new Error('Rust did not produce the macOS native library for ' + target + '.');
      }
    }
    run('xcrun', ['lipo', '-create', ...plan.targets.map(libraryPath), '-output', destination], { cwd: root });
    const architectureCheck = spawnSync('lipo', ['-archs', destination], { cwd: root, encoding: 'utf8', shell: false });
    if (architectureCheck.error || architectureCheck.status !== 0) {
      throw new Error('Could not verify the universal macOS Rust module.');
    }
    const architectures = new Set(String(architectureCheck.stdout || '').trim().split(/\s+/));
    if (!architectures.has('arm64') || !architectures.has('x86_64')) {
      throw new Error('The Brightdesk Forms Rust module must include both arm64 and x86_64 slices.');
    }
  } else {
    cargoBuild(plan.target, root, manifest);
    const builtLibrary = libraryPath(plan.target);
    if (!fs.existsSync(builtLibrary)) {
      throw new Error('Rust did not produce the native library: ' + builtLibrary);
    }
    fs.copyFileSync(builtLibrary, destination);
  }

  const stat = fs.statSync(destination);
  if (!stat.isFile() || stat.size < 1024) {
    throw new Error('The Brightdesk Forms native module was not produced correctly.');
  }
  process.stdout.write('Built Brightdesk Forms Rust CSV engine: ' + destination + '\n');
  return destination;
}

if (require.main === module) {
  try {
    buildNative();
  } catch (error) {
    process.stderr.write('Brightdesk Forms native build failed: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

module.exports = { TARGET_OUTPUTS, getPlatformPlan, buildNative };
