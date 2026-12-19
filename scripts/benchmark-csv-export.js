'use strict';

// Compares the Rust and JavaScript CSV encoders on synthetic responses. Nothing is read from or sent to anywhere.
const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const rustEngine = require('../src/rust-engine');
const { encodeCsvJavaScriptForBenchmark } = require('../src/file-service');

if (!rustEngine.available) {
  console.error('The Forms Rust encoder is required for this benchmark. Run npm run native:build first.');
  process.exit(1);
}

const median = encode => {
  encode();
  const times = Array.from({ length: 9 }, () => {
    const started = performance.now();
    encode();
    return performance.now() - started;
  }).sort((a, b) => a - b);
  return Number(times[4].toFixed(2));
};

const results = [100, 1_000, 10_000, 25_000].map(count => {
  const rows = [
    ['Submitted', 'Name', 'Score', 'Choice', 'Comment'],
    ...Array.from({ length: count }, (_, i) => ['2026-12-20T09:00:00.000Z', `Person ${i}`, String(i % 10), i % 3 ? 'Yes' : '=No', `A "quoted" answer, number ${i}\nsecond line`])
  ];
  const javascript = () => Buffer.from('\uFEFF' + encodeCsvJavaScriptForBenchmark(rows), 'utf8');
  assert.deepEqual(rustEngine.encodeCsvFile(rows), javascript(), 'Both encoders must write the same file.');
  const javascriptMs = median(javascript);
  const rustMs = median(() => rustEngine.encodeCsvFile(rows));
  return { responses: count, javascriptMs, rustMs, speedupRatio: Number((javascriptMs / rustMs).toFixed(2)) };
});
console.log(JSON.stringify({ benchmark: 'Brightdesk Forms response export', parity: true, results }, null, 2));
