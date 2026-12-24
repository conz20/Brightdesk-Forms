'use strict';

// The installed acceptance check (scripts/verify-installed-acceptance.js) is only as good as its stand-in internet.
// These checks prove the stand-in keeps what each request carried and that customer words are found in it, and
// that the Word document the check imports is read into questions by Forms' own reader.

const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');

const { standInInternet } = require('../scripts/verify-offline-work.js');
const { findWords, wordHtml } = require('../scripts/verify-installed-acceptance.js');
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
