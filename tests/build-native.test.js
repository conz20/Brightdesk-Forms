'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getPlatformPlan, TARGET_OUTPUTS } = require('../scripts/build-native');

test('Forms Rust build covers Windows, universal macOS and Linux targets', () => {
  assert.equal(getPlatformPlan('win32', 'x64').target, 'x86_64-pc-windows-msvc');
  assert.equal(getPlatformPlan('linux', 'x64').target, 'x86_64-unknown-linux-gnu');
  assert.deepEqual(getPlatformPlan('darwin', 'arm64').targets, [
    'aarch64-apple-darwin',
    'x86_64-apple-darwin'
  ]);
  assert.deepEqual(getPlatformPlan('darwin', 'x64').targets, [
    'aarch64-apple-darwin',
    'x86_64-apple-darwin'
  ]);
  assert.throws(() => getPlatformPlan('linux', 'arm64'), /currently builds x64/);
  assert.throws(() => getPlatformPlan('freebsd', 'x64'), /Windows, macOS and Linux/);
  assert.deepEqual(Object.keys(TARGET_OUTPUTS).sort(), ['darwin', 'linux', 'win32']);
});

test('Forms desktop package stages and unpacks the Rust module', () => {
  const config = require('../electron-builder.app.config');
  assert.ok(config.files.includes('native/brightdesk_engine.node'));
  assert.deepEqual(config.asarUnpack, ['native/brightdesk_engine.node']);
  assert.equal(config.extraResources.filter(resource => resource.to === 'speech-model').length, 1);
});
