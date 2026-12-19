'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const rustEngine = require('../src/rust-engine');

test('Forms exposes its Rust CSV encoder and reports the active engine', () => {
  const info = rustEngine.engineInfo();
  assert.equal(typeof info.native, 'boolean');
  assert.equal(typeof info.fallback, 'boolean');
  assert.equal(rustEngine.available, info.native);
  if (process.env.BRIGHTDESK_REQUIRE_NATIVE_ENGINE === '1') {
    assert.equal(info.native, true);
    assert.equal(info.fallback, false);
  }
});

test('Rust CSV engine preserves spreadsheet-safe CSV semantics', { skip: !rustEngine.available }, () => {
  assert.equal(
    rustEngine.encodeCsvFile([
      ['Name', 'Formula', 'Command'],
      ['Zoë', '=1+1', '+cmd'],
      ['Sam', '-not-a-number', '-12.5']
    ]).toString('utf8'),
    "\uFEFFName,Formula,Command\r\nZoë,'=1+1,'+cmd\r\nSam,'-not-a-number,-12.5"
  );
});
