'use strict';

const path = require('node:path');
const { assertWholeNativeFile } = require('./native-file-check');

let nativeEngine = null;
let nativeLoadFailure = null;

try {
  const file = path.resolve(__dirname, '..', 'native', 'brightdesk_engine.node');
  assertWholeNativeFile(file);
  const candidate = require(file);
  if (typeof candidate.engineInfo !== 'function' || typeof candidate.encodeCsvPacked !== 'function') {
    throw new Error('The Brightdesk Forms native engine is missing a required export.');
  }
  nativeEngine = candidate;
} catch (error) {
  nativeLoadFailure = error;
}

if (!nativeEngine && process.env.BRIGHTDESK_REQUIRE_NATIVE_ENGINE === '1') {
  const error = new Error('Brightdesk Forms requires its Rust native engine, but the module could not be loaded.');
  error.cause = nativeLoadFailure;
  throw error;
}

module.exports = Object.freeze({
  get available() {
    return Boolean(nativeEngine);
  },
  engineInfo() {
    return nativeEngine
      ? { engine: nativeEngine.engineInfo(), native: true, fallback: false }
      : {
          engine: 'Brightdesk Forms JavaScript CSV exporter',
          native: false,
          fallback: true,
          fallbackReason: nativeLoadFailure?.code || 'NATIVE_MODULE_UNAVAILABLE'
        };
  },
  // Returns the finished file as bytes, starting with the UTF-8 mark. Every cell must already be text.
  encodeCsvFile(rows) {
    if (!nativeEngine) throw new Error('The Rust CSV encoder is not available.');
    const cells = rows.reduce((total, row) => total + Math.max(row.length, 1), 0);
    return nativeEngine.encodeCsvPacked(rows.map(row => row.join('\x1f')).join('\x1e'), rows.length, cells);
  }
});
