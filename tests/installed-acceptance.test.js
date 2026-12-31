'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet.
// These checks prove the stand-in keeps what each request carried and that customer words are found in it, and
// that the Word document the check imports is read into questions by Forms' own reader.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const vm = require('node:vm');
const { answerSystemWindows, findWords, readCsv, restoreSystemWindows, wordHtml } = require('../scripts/verify-installed-acceptance.js');
const { encodeCsvFile } = require('../src/file-service');
const BrightdeskFormsWord = require('../src/forms-word.js');
const BrightdeskFormsService = require('../src/forms-service.js');

function send(port, ...parts) {
  return new Promise(resolve => {
    const socket = net.connect(port, '127.0.0.1', async () => {
      for (const part of parts) {
        socket.write(part);
        await new Promise(done => setTimeout(done, 100));
      }
    });
    socket.on('data', () => {});
    socket.on('error', () => {});
    socket.on('close', resolve);
    setTimeout(() => socket.destroy(), 1500);
  });
}

test('customer words in an address, a header or the start of a secure connection are found', async () => {
  const internet = await standInInternet();
  try {
    const marker = 'BDFtestmarker';
    await send(internet.port, `GET http://example.invalid/search?q=${encodeURIComponent(`Answer ${marker} alpha`)} HTTP/1.1\r\nHost: example.invalid\r\n\r\n`);
    await send(internet.port, `POST http://example.invalid/ HTTP/1.1\r\nX-Response: ${marker}\r\n\r\n`);
    internet.connected = true;
    // A secure connection begins with a greeting that names the server; a leaking product could hide words there.
    await send(internet.port, 'CONNECT telemetry.invalid:443 HTTP/1.1\r\n\r\n', Buffer.concat([Buffer.from([0x16, 0x03, 0x01]), Buffer.from(`${marker}.telemetry.invalid`)]));
    await send(internet.port, 'CONNECT github.com:443 HTTP/1.1\r\n\r\n', Buffer.from([0x16, 0x03, 0x01, 0x00, 0x05]));

    assert.deepEqual(internet.asked, ['http://example.invalid/search?q=Answer%20BDFtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443', 'github.com:443']);
    const found = findWords(internet.carried, [marker, `Answer ${marker} alpha`]);
    assert.deepEqual(
      [...new Set(found.map(item => item.target))],
      ['http://example.invalid/search?q=Answer%20BDFtestmarker%20alpha', 'http://example.invalid/', 'telemetry.invalid:443']
    );
    assert.equal(found.some(item => item.target === 'github.com:443'), false);
  } finally {
    internet.close();
  }
});

test('a request without customer words passes', () => {
  assert.deepEqual(findWords([{ target: 'github.com:443', bytes: Buffer.from('CONNECT github.com:443 HTTP/1.1\r\n\r\n') }], ['BDFtestmarker', '/tmp/brightdesk-accept-BDFtestmarker']), []);
});

test('the Word document the check imports becomes a form with its questions and choices', () => {
  const marker = 'BDFtestmarker';
  const read = BrightdeskFormsWord.read(wordHtml(marker));
  assert.equal(read.title, `Imported survey ${marker}`);
  assert.deepEqual(
    read.questions.map(question => [question.type, question.label, question.options || null]),
    [
      ['short-text', `Your team ${marker}-word`, null],
      ['choice', `Favourite season ${marker}`, [`Spring ${marker}`, `Autumn ${marker}`]]
    ]
  );
  const form = BrightdeskFormsWord.build(BrightdeskFormsService, read);
  assert.equal(form.questions.length, 2);
  assert.equal(BrightdeskFormsService.submitResponse(form, { [form.questions[0].id]: 'Blue', [form.questions[1].id]: `Autumn ${marker}` }).responses.length, 1);
});

// The check sends these helpers to the program's main process as text, so they must work on their own there.
// What they make belongs to that other context, so it is compared as plain values.
const plain = value => JSON.parse(JSON.stringify(value));
function inFreshMainProcess() {
  const own = { save: async () => ({ canceled: true, own: 'save' }), open: async () => ({ canceled: true, filePaths: [], own: 'open' }) };
  const electron = { dialog: { showSaveDialog: own.save, showOpenDialog: own.open } };
  const context = vm.createContext({});
  const run = (helper, value) => vm.runInContext(`(${helper})`, context)(electron, value);
  return { electron, own, run, asked: () => vm.runInContext('globalThis.brightdeskTestWindows.asked', context) };
}

test('the Save and Open windows are answered in order with the files chosen, and a window nobody expected is cancelled', async () => {
  const main = inFreshMainProcess();
  const window = { id: 1 };
  assert.equal(main.run(answerSystemWindows, { open: ['/work/Questions.docx'], save: ['/work/Responses.csv'] }), true);
  const { dialog } = main.electron;
  assert.deepEqual(plain(await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'Office files', extensions: ['docx', 'csv'] }] })), { canceled: false, filePaths: ['/work/Questions.docx'] });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { defaultPath: 'Survey responses.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] })), { canceled: false, filePath: '/work/Responses.csv' });
  assert.deepEqual(plain(await dialog.showSaveDialog(window, { title: 'Unexpected' })), { canceled: true });
  assert.deepEqual(plain(await dialog.showOpenDialog({ title: 'Choose a picture' })), { canceled: true, filePaths: [] });
  assert.deepEqual(
    plain(main.asked()).map(item => [item.kind, item.answered, item.extensions.join(',')]),
    [
      ['open', '/work/Questions.docx', 'docx,csv'],
      ['save', '/work/Responses.csv', 'csv'],
      ['save', null, ''],
      ['open', null, '']
    ]
  );
  assert.equal(main.asked()[1].defaultPath, 'Survey responses.csv');
  assert.equal(main.asked()[3].title, 'Choose a picture');
});

test('answering again starts a new list, and the program gets its own windows back afterwards', async () => {
  const main = inFreshMainProcess();
  main.run(answerSystemWindows, { save: ['/work/first.csv'] });
  await main.electron.dialog.showSaveDialog({}, {});
  main.run(answerSystemWindows, { open: ['/work/first.docx'] });
  assert.deepEqual(plain(main.asked()), []);
  assert.deepEqual(plain(await main.electron.dialog.showSaveDialog({}, {})), { canceled: true });
  assert.equal(main.run(restoreSystemWindows), true);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
  assert.equal(main.electron.dialog.showOpenDialog, main.own.open);
});

test('putting the windows back without having answered them changes nothing', () => {
  const main = inFreshMainProcess();
  assert.equal(main.run(restoreSystemWindows), false);
  assert.equal(main.electron.dialog.showSaveDialog, main.own.save);
});

test('the CSV reader gives back exactly the rows Forms writes, with commas, quotes and new lines in answers', () => {
  const rows = [
    ['Submitted', 'Your name', 'Pick one'],
    ['2026-12-30', 'Smith, "Jo"', 'Yes'],
    ['2026-12-31', 'Two\nlines', '']
  ];
  const written = encodeCsvFile(rows);
  const text = Buffer.isBuffer(written) ? written.toString('utf8') : String(written);
  assert.deepEqual(readCsv(text), rows);
});
