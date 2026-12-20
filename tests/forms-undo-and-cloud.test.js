'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/forms-service.js');
const cloud = require('../src/forms-cloud.js');

test('a change never touches the translations of the form before it, so Undo brings them back', () => {
  let form = service.createForm({ title: 'Party' });
  form = service.addQuestion(form, { label: 'Coming?', type: 'choice', options: ['Yes', 'No'] }, { id: 'q1' });
  form = service.updateForm(form, { languages: ['fr'] });
  form = service.translate(form, 'fr', 'q1.options.Yes', 'Oui');
  const before = JSON.stringify(form);
  service.deleteQuestion(form, 'q1');
  service.copyQuestion(form, 'q1', { id: 'q2' });
  service.renameOption(form, 'q1', 'options', 0, 'Sure');
  service.translate(form, 'fr', 'q1.label', 'Tu viens ?');
  assert.equal(JSON.stringify(form), before);
});

test('a full word cloud makes its words smaller and leaves none out', () => {
  const words = Array.from({ length: 45 }, (_, index) => ({
    name: `word${'x'.repeat(index % 9)}`,
    total: 46 - index
  }));
  const { placed } = cloud.place(words, {
    width: 640,
    measure: (text, size) => text.length * size * 0.56
  });
  assert.equal(placed.length, words.length);
  const few = cloud.place(words.slice(0, 3), {
    width: 640,
    measure: (text, size) => text.length * size * 0.56
  });
  assert.equal(few.placed[0].size, 54);
});
