// What can be printed, and what then lands on the paper. The Print page itself is tested in Brightdesk-Printing.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { create } = require('../src/forms-print.js');

const make = (tag, { text, ...more } = {}, children = []) => ({ tag, text, style: {}, children, ...more });
const cells = [];
const printTable = (headings, rows) => ({ tag: 'table', headings, rows, style: {}, querySelectorAll: () => cells });
const ids = printing => printing.scopes().map(scope => scope.id);
const texts = parts => parts.filter(part => part.text).map(part => part.text);

test('every choice has a word in every language', () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/forms-print.js'), 'utf8');
  const shown = [...source.matchAll(/\b(?:caption|note): '((?:[^'\\]|\\.)+)'/g)].map(match => match[1]);
  assert.ok(shown.length >= 3);
  const folder = path.join(__dirname, '../src/window-words');
  for (const file of fs.readdirSync(folder)) {
    const words = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    for (const english of shown) assert.ok(words[english], `${file}: ${english}`);
  }
});

const questions = [
  { id: 'q', type: 'short-text', label: 'Name' },
  { id: 'f', type: 'file', label: 'Photo' }
];
const responses = [
  { submittedAt: '2026-12-24T00:00:00Z', answers: { q: 'Ann', f: [{ name: 'a.png' }] } },
  { submittedAt: '2026-12-24T01:00:00Z', answers: {} }
];
const start = ({ given = responses, onResponses = false } = {}) =>
  create({
    make,
    printTable,
    current: () => ({ title: 'Trip', questions, responses: given }),
    blank: () => [make('h1', { text: 'blank' })],
    asked: form => form.questions,
    answerText: (_, answer) => answer || '',
    table: () => [
      ['Sent', 'Name'],
      ['now', 'Ann']
    ],
    markOf: () => null,
    isOnResponses: () => onResponses
  });

test('answers are only offered when there are any, and come first on the Responses tab', () => {
  assert.deepEqual(ids(start({ given: [] })), ['blank']);
  assert.deepEqual(ids(start()), ['blank', 'answers', 'table']);
  assert.deepEqual(ids(start({ onResponses: true })), ['answers', 'table', 'blank']);
});

test('each person has a page, with every question and the names of files', () => {
  const printing = start();
  assert.deepEqual(texts(printing.printed()), ['blank']);
  printing.choose('answers');
  const parts = printing.printed();
  const titles = parts.filter(part => part.tag === 'h1');
  assert.deepEqual(
    titles.map(part => part.style.breakBefore),
    [undefined, 'page']
  );
  assert.ok(texts(parts).includes('a.png'));
  assert.equal(texts(parts).filter(text => text === '—').length, 2);
  printing.choose('table');
  assert.deepEqual(printing.printed()[1].rows, [['now', 'Ann']]);
});
