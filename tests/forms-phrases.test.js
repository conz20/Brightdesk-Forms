'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const phrases = require('../src/forms-phrases.js');
const service = require('../src/forms-service.js');

test('the buttons and messages are ready in every language offered', () => {
  const english = phrases.PHRASES.en;
  const holes = value => [...value.matchAll(/\{\w+\}/g)].map(String).sort();
  assert.equal(phrases.LANGUAGES.length, Object.keys(phrases.PHRASES).length);
  for (const [code] of phrases.LANGUAGES)
    for (const [key, text] of Object.entries(english)) {
      assert.ok(phrases.PHRASES[code][key], `${code} ${key}`);
      assert.deepEqual(holes(phrases.PHRASES[code][key]), holes(text), `${code} ${key}`);
    }
  assert.equal(phrases.phrase('de', 'page', { at: 2, of: 5 }), 'Seite 2 von 5');
  assert.equal(phrases.phrase('', 'next'), 'Next');
  assert.equal(phrases.directionOf('ar'), 'rtl');
});

test('a problem with an answer is said in the language of the person', () => {
  let form = service.createForm({ title: 'T' });
  form = service.addQuestion(form, {
    label: 'Age',
    required: true,
    limit: { kind: 'number', least: 18 }
  });
  const problemOf = value => {
    try {
      service.checkAnswer(form.questions[0], value);
    } catch (error) {
      return error;
    }
    return null;
  };
  assert.equal(phrases.problem('fr', problemOf('5')), 'Saisissez 18 ou plus.');
  assert.equal(phrases.problem('fr', problemOf('')), 'Cette question demande une réponse.');
  assert.equal(phrases.problem('en', problemOf('5')), 'Age has to be 18 or more.');
  assert.equal(phrases.problem('fr', new Error('Something else')), 'Something else');
});

test('a form remembers the language it is written in', () => {
  const form = service.updateForm(service.createForm({ title: 'T' }), {
    language: 'de',
    languages: ['fr', 'de']
  });
  assert.equal(form.language, 'de');
  assert.deepEqual(form.languages, ['fr']);
  assert.equal(service.updateForm(form, { language: 'en' }).language, undefined);
});
