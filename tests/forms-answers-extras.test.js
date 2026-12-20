'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/forms-service.js');
const cloud = require('../src/forms-cloud.js');
const word = require('../src/forms-word.js');

const NOW = '2026-12-20T10:00:00.000Z';
const opts = { now: NOW };
function formWith(...questions) {
  let form = service.createForm({ title: 'Party' }, { id: 'f', ...opts });
  questions.forEach((question, index) => {
    form = service.addQuestion(form, { label: `Q${index + 1}`, ...question }, { id: `q${index + 1}`, ...opts });
  });
  return form;
}
const check = (question, value) => service.checkAnswer(formWith(question).questions[0], value);
const refused = (question, value, code) =>
  assert.throws(
    () => check(question, value),
    error => error.code === code
  );

/* ---------- limits ---------- */
test('an answer can be held to a number in a range', () => {
  const age = { limit: { kind: 'number', least: '18', most: 99 } };
  assert.equal(check(age, ' 20 '), '20');
  assert.equal(check(age, ''), '');
  refused(age, 'twenty', 'number');
  refused(age, '17', 'between');
  refused(age, '99.5', 'between');
  refused({ limit: { kind: 'number', least: 3 } }, '2', 'least');
  refused({ limit: { kind: 'number', most: 3 } }, '4', 'most');
  refused({ limit: { kind: 'whole' } }, '1.5', 'whole');
  assert.equal(check({ limit: { kind: 'whole' } }, '-2'), '-2');
});

test('an answer can be held to a length, a date range or a number of choices', () => {
  refused({ type: 'long-text', limit: { kind: 'length', least: 5 } }, 'abc', 'shorter');
  refused({ type: 'short-text', limit: { kind: 'length', most: 3 } }, 'abcd', 'longer');
  assert.equal(check({ limit: { kind: 'length', most: 3 } }, '👍👍👍'), '👍👍👍');
  const days = {
    type: 'date',
    limit: { kind: 'date', least: '2026-12-01', most: '2026-12-31' }
  };
  assert.equal(check(days, '2026-12-31'), '2026-12-31');
  refused(days, '2027-01-01', 'between');
  const picks = {
    type: 'multi-choice',
    options: ['a', 'b', 'c'],
    limit: { kind: 'picks', least: 2, most: 2 }
  };
  refused(picks, ['a'], 'picks');
  assert.deepEqual(check(picks, ['a', 'c']), ['a', 'c']);
});

test('limits that cannot work are refused, and go when the kind of question changes', () => {
  assert.throws(() => formWith({ limit: { kind: 'number', least: 5, most: 2 } }), /smaller/);
  assert.throws(() => formWith({ limit: { kind: 'length', most: 'x' } }), /number/);
  assert.equal(formWith({ limit: { kind: 'date' } }).questions[0].limit, undefined);
  const form = formWith({ limit: { kind: 'number', least: 1 } });
  assert.equal(service.updateQuestion(form, 'q1', { type: 'date' }, opts).questions[0].limit, undefined);
  assert.deepEqual(form.questions[0].limit, { kind: 'number', least: 1 });
});

/* ---------- shuffling ---------- */
test('shuffling gives each person another order and loses nothing', () => {
  const options = ['a', 'b', 'c', 'd', 'e', 'f'];
  const one = service.shuffled(options, 'x');
  assert.deepEqual(one, service.shuffled(options, 'x'));
  assert.deepEqual([...one].sort(), options);
  const orders = new Set(Array.from({ length: 40 }, (_, seed) => service.shuffled(options, `s${seed}`).join('')));
  assert.ok(orders.size > 30);
  const form = service.updateForm(formWith({}, {}, { type: 'section' }, {}, {}, {}), { shuffle: true }, opts);
  const ids = page => page.questions.map(question => question.id);
  const pages = service.pagesFor(form, {}, 'seed 3');
  assert.deepEqual(
    pages.map(page => ids(page).sort()),
    [
      ['q1', 'q2'],
      ['q4', 'q5', 'q6']
    ]
  );
  assert.ok(Array.from({ length: 20 }, (_, seed) => ids(service.pagesFor(form, {}, `${seed}`)[1])[0]).some(id => id !== 'q4'));
  const branching = service.updateForm(form, { branching: true }, opts);
  assert.deepEqual(ids(service.pagesFor(branching, {}, 'seed 3')[1]), ['q4', 'q5', 'q6']);
  assert.equal(formWith({ type: 'choice', options, shuffle: true }).questions[0].shuffle, true);
  assert.equal(formWith({ shuffle: true }).questions[0].shuffle, undefined);
});

/* ---------- dates, progress and thanks ---------- */
test('a form opens and closes at the times that were set', () => {
  const form = service.updateForm(formWith({}), { opens: '2026-12-20T09:00', closes: '2026-12-21T17:30' }, opts);
  const at = text => new Date(text);
  assert.equal(service.stateOf(form, at('2026-12-20T08:59:59')), 'early');
  assert.equal(service.stateOf(form, at('2026-12-20T09:00:00')), 'open');
  assert.equal(service.stateOf(form, at('2026-12-21T17:29:59')), 'open');
  assert.equal(service.stateOf(form, at('2026-12-21T17:30:00')), 'closed');
  assert.equal(service.stateOf(formWith({})), 'open');
  assert.throws(() => service.submitResponse(form, {}, { now: at('2026-12-22T00:00:00') }), /closed/);
  assert.throws(() => service.submitResponse(form, {}, { now: at('2026-12-19T00:00:00') }), /not open yet/);
  assert.throws(() => service.updateForm(form, { closes: '2026-12-19T09:00' }, opts), /after/);
  assert.throws(() => service.updateForm(form, { opens: 'soon' }, opts), /date/);
  assert.equal(service.updateForm(form, { opens: '', closes: '' }, opts).opens, undefined);
});

test('progress follows the answers on the way a person goes', () => {
  const form = formWith({ type: 'choice', options: ['a', 'b'], go: { b: 'end' } }, {}, { type: 'section' }, {});
  assert.equal(service.progressOf(form, {}), 0);
  assert.equal(service.progressOf(form, { q1: 'a' }), 33);
  assert.equal(service.progressOf(form, { q1: 'b' }), 100);
  assert.equal(service.updateForm(form, { progress: true }, opts).progress, true);
});

test('a form keeps its own thank-you message', () => {
  const form = service.updateForm(formWith({}), { thanks: '  See you there!  ' }, opts);
  assert.equal(form.thanks, 'See you there!');
  assert.equal(service.updateForm(form, { thanks: ' ' }, opts).thanks, undefined);
});

/* ---------- feedback ---------- */
test('each quiz answer has its own words, and they follow a renamed choice', () => {
  const feedback = { Perth: 'Yes!', Sydney: ' On the other side. ', Gone: 'x' };
  let form = formWith({
    type: 'choice',
    options: ['Perth', 'Sydney'],
    points: 1,
    right: ['Perth'],
    feedback
  });
  assert.deepEqual(form.questions[0].feedback, {
    Perth: 'Yes!',
    Sydney: 'On the other side.'
  });
  form = service.renameOption(form, 'q1', 'options', 1, 'Brisbane', opts);
  assert.deepEqual(service.feedbackFor(form.questions[0], 'Brisbane'), [['Brisbane', 'On the other side.']]);
  assert.deepEqual(service.feedbackFor(formWith({}).questions[0], 'x'), []);
});

/* ---------- languages ---------- */
test('a form can be read in another language, and the answers stay the same', () => {
  let form = formWith(
    {
      type: 'choice',
      label: 'Coming?',
      options: ['Yes', 'No'],
      hint: 'Say so'
    },
    { type: 'likert', statements: ['Fun'], options: ['Yes', 'No'] }
  );
  form = service.updateForm(form, { languages: ['fr', 'de', 'fr', 'xx-bad!'] }, opts);
  assert.deepEqual(form.languages, ['fr', 'de']);
  form = service.translate(form, 'fr', 'title', ' Fête ', opts);
  form = service.translate(form, 'fr', 'q1.label', 'Tu viens ?', opts);
  form = service.translate(form, 'fr', 'q1.options.Yes', 'Oui', opts);
  const french = service.wordsIn(form, 'fr');
  const [question] = form.questions;
  assert.equal(french.form('title'), 'Fête');
  assert.equal(french.of(question, 'label'), 'Tu viens ?');
  assert.equal(french.of(question, 'hint'), 'Say so');
  assert.equal(french.of(question, 'options', 'No'), 'No');
  form = service.renameOption(form, 'q1', 'options', 0, 'Sure', opts);
  assert.equal(service.wordsIn(form, 'fr').of(form.questions[0], 'options', 'Sure'), 'Oui');
  const sent = service.submitResponse(form, { q1: 'Sure' }, { ...opts, language: 'fr' });
  assert.deepEqual([sent.responses[0].answers.q1, sent.responses[0].language], ['Sure', 'fr']);
  const lines = service.linesToTranslate(form);
  assert.deepEqual(
    lines.slice(0, 5).map(line => line.key),
    ['title', 'q1.label', 'q1.hint', 'q1.options.Sure', 'q1.options.No']
  );
  assert.deepEqual(service.translated(form, 'fr'), {
    done: 3,
    of: lines.length
  });
  assert.equal(service.updateForm(form, { languages: ['de'] }, opts).words?.fr, undefined);
  assert.throws(() => service.translate(form, 'it', 'title', 'x', opts), /language/);
  assert.equal(service.deleteQuestion(form, 'q1', opts).words.fr['q1.label'], undefined);
  const copy = service.copyQuestion(form, 'q1', { id: 'q9', ...opts });
  assert.equal(service.wordsIn(copy, 'fr').of(copy.questions[1], 'label'), 'Tu viens ?');
});

/* ---------- word cloud ---------- */
test('a word cloud counts the words that say something', () => {
  const words = cloud.count(['The pool was great!', 'Great pool, great food', "It's the FOOD", '10 of 10', 'l’été était long']);
  assert.deepEqual(words, [
    { name: 'pool', total: 2 },
    { name: 'great', total: 2 },
    { name: 'food', total: 2 },
    { name: 'long', total: 1 }
  ]);
  assert.ok(cloud.count(['烧烤 很好', '烧烤']).length > 0);
  assert.deepEqual(cloud.count([]), []);
});

test('the words of a cloud never lie over each other', () => {
  const words = Array.from({ length: 45 }, (_, index) => ({
    name: `word${'x'.repeat(index % 9)}`,
    total: 46 - index
  }));
  const { placed, height } = cloud.place(words, {
    width: 640,
    measure: (text, size) => text.length * size * 0.56
  });
  assert.ok(placed.length > 30, `${placed.length} placed`);
  const isApart = (one, two) => one.x + one.width <= two.x || two.x + two.width <= one.x || one.y + one.height <= two.y || two.y + two.height <= one.y;
  placed.forEach((one, index) => {
    assert.ok(one.x >= 0 && one.x + one.width <= 640 && one.y >= 0 && one.y + one.height <= height, one.name);
    for (const two of placed.slice(index + 1)) assert.ok(isApart(one, two), `${one.name} ${two.name}`);
  });
  assert.ok(placed[0].size > placed.at(-1).size);
});

/* ---------- questions from Word ---------- */
test('questions come out of a Word file with their choices and right answers', () => {
  const html = `<h1>Garden quiz</h1><p>Answer all of them.</p>
    <p>1. What do plants need? (2 points) *</p><p>A) Sand</p><p><strong>B) Water</strong></p><p>C) Paint</p>
    <h2>About you</h2>
    <p>2) Which tools do you own?</p><p>☐ Rake</p><p>☐ Spade &amp; fork</p>
    <p>3. Describe your garden.</p><p>__________</p><p>__________</p>
    <p>Q4: When did you start?</p><p>5. How many trees?</p><p>Answer: 12</p>`;
  const made = word.read(html);
  assert.equal(made.title, 'Garden quiz');
  assert.equal(made.description, 'Answer all of them.');
  assert.deepEqual(
    made.questions.map(({ type, label }) => [type, label]),
    [
      ['choice', 'What do plants need?'],
      ['section', 'About you'],
      ['multi-choice', 'Which tools do you own?'],
      ['long-text', 'Describe your garden.'],
      ['date', 'When did you start?'],
      ['short-text', 'How many trees?']
    ]
  );
  const first = {
    type: 'choice',
    label: 'What do plants need?',
    required: true,
    points: 2,
    options: ['Sand', 'Water', 'Paint'],
    right: ['Water']
  };
  assert.deepEqual(made.questions[0], first);
  assert.deepEqual(made.questions[2].options, ['Rake', 'Spade & fork']);
  assert.deepEqual(made.questions[5].right, ['12']);
  assert.equal(made.isQuiz, true);
});

test('numbered lists and lists inside them work as well', () => {
  const html =
    '<p>Survey</p><ol><li>Do you like tea?<ul><li>Yes</li><li>No</li></ul></li><li>Your name</li></ol><ol><li>Favourite colour?</li></ol><ul><li>Red</li><li>Blue</li></ul>';
  const made = word.read(html);
  assert.deepEqual(
    made.questions.map(({ label, options }) => [label, options]),
    [
      ['Do you like tea?', ['Yes', 'No']],
      ['Your name', undefined],
      ['Favourite colour?', ['Red', 'Blue']]
    ]
  );
  const form = word.build(service, made, opts);
  assert.equal(form.title, 'Survey');
  assert.equal(form.questions.length, 3);
  assert.throws(() => word.read('<p>Just a letter.</p><p>Bye</p>'), /No questions/);
});
