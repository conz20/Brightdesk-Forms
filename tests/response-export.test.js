'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const rustEngine = require('../src/rust-engine');
const { encodeCsvFile, encodeCsvJavaScriptForBenchmark, parseCsv } = require('../src/file-service');
const { saveResponses } = require('../src/response-export');

const rows = [
  ['Sent', 'Name', 'Comment', 'Points'],
  ['20/12/2026', 'Zoë', 'said "yes", twice\r\nthen left', 4],
  ['20/12/2026', '=1+1', '-not a number', -2.5],
  ['', null, '日本語 😀', undefined]
];
const javascript = table => Buffer.from('\uFEFF' + encodeCsvJavaScriptForBenchmark(table), 'utf8');

async function inFolder(work) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-responses-'));
  try {
    await work(folder);
  } finally {
    await fs.rm(folder, { recursive: true, force: true });
  }
}

test('saving responses writes the whole table to the chosen file', () => inFolder(async folder => {
  let asked;
  const filePath = path.join(folder, 'answers');
  const result = await saveResponses({ title: 'Survey v1.2: staff', rows }, async choices => {
    asked = choices;
    return { canceled: false, filePath };
  });
  assert.deepEqual(result, { canceled: false });
  assert.equal(asked.defaultPath, 'Survey v1.2_ staff.csv');
  const text = await fs.readFile(`${filePath}.csv`, 'utf8');
  assert.equal(text[0], '\uFEFF');
  assert.deepEqual(parseCsv(text.slice(1))[1], ['20/12/2026', 'Zoë', 'said "yes", twice\r\nthen left', '4']);
  assert.deepEqual(await fs.readdir(folder), ['answers.csv']);
}));

test('cancelling writes nothing, and a failed save leaves the older file whole', () => inFolder(async folder => {
  assert.deepEqual(await saveResponses({ title: 'A', rows }, async () => ({ canceled: true })), { canceled: true });
  assert.deepEqual(await fs.readdir(folder), []);
  // A folder cannot be replaced by a file, so this save fails at its last step.
  const taken = path.join(folder, 'taken.csv');
  await fs.mkdir(taken);
  await fs.writeFile(path.join(taken, 'older.txt'), 'kept');
  await assert.rejects(saveResponses({ title: 'A', rows }, async () => ({ canceled: false, filePath: taken })));
  assert.deepEqual(await fs.readdir(folder), ['taken.csv']);
  assert.equal(await fs.readFile(path.join(taken, 'older.txt'), 'utf8'), 'kept');
  await assert.rejects(saveResponses({ title: 'A', rows: [] }, async () => assert.fail('asked')), /response table/);
}));

test('Rust and JavaScript write the same response file', { skip: !rustEngine.available }, () => {
  const text = rows.map(row => row.map(value => String(value ?? '')));
  assert.deepEqual(rustEngine.encodeCsvFile(text), javascript(text));
  assert.deepEqual(rustEngine.encodeCsvFile([[], ['']]), javascript([[], ['']]));
});

test('an answer that contains a table separator still exports in full', () => {
  const odd = [['Name', 'Note'], ['a\x1fb', 'c\x1ed']];
  if (rustEngine.available) assert.throws(() => rustEngine.encodeCsvFile(odd), /separator/);
  assert.deepEqual(encodeCsvFile(odd), javascript(odd));
});

test('the Export responses button reaches the Rust export', async () => {
  const read = file => fs.readFile(path.join(__dirname, '../src', file), 'utf8');
  assert.match(await read('forms-window.js'), /window\.brightdesk\.saveResponses\(\{ title, rows \}\)/);
  assert.match(await read('preload.js'), /invoke\('forms:save-responses', request\)/);
  assert.match(await read('main.js'), /handle\('forms:save-responses'[\s\S]{0,120}senderIsMain/);
});
