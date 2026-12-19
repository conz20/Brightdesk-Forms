'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/forms-service.js');

// A form with two pages: the second one is only for people who have a garden.
function visit() {
  let form = service.createForm({ title: 'Garden visit' }, { id: 'f' });
  form = service.addQuestion(
    form,
    {
      type: 'choice',
      label: 'Do you have a garden?',
      options: ['Yes', 'No', 'A balcony'],
      required: true
    },
    { id: 'has' }
  );
  form = service.addQuestion(form, { type: 'section', label: 'Your garden', hint: 'Only for gardeners' }, { id: 'page' });
  form = service.addQuestion(form, { type: 'short-text', label: 'How big is it?', required: true }, { id: 'size' });
  form = service.addQuestion(form, { type: 'short-text', label: 'Anything else?' }, { id: 'more' });
  return service.updateQuestion(form, 'has', {
    go: { No: 'end', 'A balcony': 'more' }
  });
}
const steps = (form, answers) => service.pathOf(form, answers).map(question => question.id);

test('an answer can send people to a later question or to the end', () => {
  const form = visit();
  assert.deepEqual(steps(form, { has: 'Yes' }), ['has', 'page', 'size', 'more']);
  assert.deepEqual(steps(form, { has: 'No' }), ['has']);
  assert.deepEqual(steps(form, { has: 'A balcony' }), ['has', 'more']);
  assert.deepEqual(steps(form, {}), ['has', 'page', 'size', 'more']);
});

test('a form never goes backwards or round in a circle', () => {
  const form = service.updateQuestion(visit(), 'more', { next: 'has' });
  assert.deepEqual(steps(form, { has: 'Yes' }), ['has', 'page', 'size', 'more']);
  const lost = service.deleteQuestion(visit(), 'more');
  assert.deepEqual(steps(lost, { has: 'A balcony' }), ['has', 'page', 'size']);
});

test('questions that were passed over are neither required nor kept', () => {
  const sent = service.submitResponse(visit(), {
    has: 'No',
    size: 'Left over from before'
  });
  assert.deepEqual(sent.responses[0].answers, { has: 'No' });
  assert.throws(() => service.submitResponse(visit(), { has: 'Yes' }), /How big is it\? is required/);
});

test('a section starts a new page and is not a question', () => {
  const pages = service.pagesOf(visit(), { has: 'Yes' });
  assert.deepEqual(
    pages.map(page => [page.section?.label || '', page.questions.map(question => question.id)]),
    [
      ['', ['has']],
      ['Your garden', ['size', 'more']]
    ]
  );
  assert.equal(service.numberOf(visit(), 'size'), 2);
});

test('a page whose questions are all passed over is left out', () => {
  assert.equal(service.pagesOf(visit(), { has: 'No' }).length, 1);
});

test('a ranking answer keeps every choice once, in the order it was put', () => {
  let form = service.createForm({ title: 'Fruit' });
  form = service.addQuestion(
    form,
    {
      type: 'ranking',
      label: 'Best first',
      options: ['Apple', 'Pear', 'Plum'],
      required: true
    },
    { id: 'r' }
  );
  form = service.submitResponse(form, { r: ['Plum', 'Apple', 'Pear'] });
  form = service.submitResponse(form, { r: ['Apple', 'Plum', 'Pear'] });
  assert.deepEqual(service.summarise(form, 'r').order, [
    { name: 'Apple', average: 1.5 },
    { name: 'Plum', average: 1.5 },
    { name: 'Pear', average: 3 }
  ]);
  assert.throws(() => service.submitResponse(form, { r: ['Plum', 'Plum', 'Pear'] }), /every choice/i);
});

test('a Likert question has one answer for each statement', () => {
  let form = service.createForm({ title: 'Our service' });
  form = service.addQuestion(
    form,
    {
      type: 'likert',
      label: 'How was it?',
      statements: ['Friendly', 'Quick'],
      options: ['Bad', 'Fine', 'Good'],
      required: true
    },
    { id: 'l' }
  );
  assert.throws(() => service.submitResponse(form, { l: { Friendly: 'Good' } }), /Quick/);
  assert.throws(() => service.submitResponse(form, { l: { Friendly: 'Great', Quick: 'Bad' } }), /valid/);
  form = service.submitResponse(form, {
    l: { Friendly: 'Good', Quick: 'Bad' }
  });
  assert.deepEqual(service.summarise(form, 'l').statements, [
    { name: 'Friendly', counts: [0, 0, 1] },
    { name: 'Quick', counts: [1, 0, 0] }
  ]);
  assert.deepEqual(service.columnsOf(form), ['How was it? Friendly', 'How was it? Quick']);
  assert.deepEqual(service.rowOf(form, form.responses[0]), ['Good', 'Bad']);
});

test('a file question keeps the names, and refuses too many or too large files', () => {
  let form = service.createForm({ title: 'Job' });
  form = service.addQuestion(form, { type: 'file', label: 'Your letter', most: 1, megabytes: 5 }, { id: 'file' });
  const letter = {
    id: 'x',
    name: 'letter.pdf',
    size: 2000,
    type: 'application/pdf'
  };
  const sent = service.submitResponse(form, { file: [letter] });
  assert.deepEqual(sent.responses[0].answers.file, [letter]);
  assert.deepEqual(service.filesIn([sent]), ['x']);
  assert.deepEqual(service.rowOf(sent, sent.responses[0]), ['letter.pdf']);
  assert.throws(() => service.submitResponse(form, { file: [letter, { ...letter, id: 'y' }] }), /no more than 1 file/);
  assert.throws(
    () =>
      service.submitResponse(form, {
        file: [{ ...letter, size: 6 * 1024 * 1024 }]
      }),
    /5 MB/
  );
});

function quiz() {
  let form = service.updateForm(service.createForm({ title: 'Plants' }), {
    quiz: true
  });
  form = service.addQuestion(
    form,
    {
      type: 'choice',
      label: 'Evergreen?',
      options: ['Oak', 'Pine'],
      points: 2,
      right: ['Pine']
    },
    { id: 'one' }
  );
  form = service.addQuestion(
    form,
    {
      type: 'multi-choice',
      label: 'Fruit trees',
      options: ['Apple', 'Ash', 'Pear'],
      points: 3,
      right: ['Apple', 'Pear']
    },
    { id: 'two' }
  );
  form = service.addQuestion(
    form,
    {
      type: 'short-text',
      label: 'Yellow spring flower',
      points: 1,
      right: ['Daffodil', 'Daffodils']
    },
    { id: 'three' }
  );
  form = service.addQuestion(form, { type: 'long-text', label: 'Why do leaves fall?', points: 4 }, { id: 'four' });
  return service.addQuestion(form, { type: 'short-text', label: 'Your name' }, { id: 'name' });
}

test('a quiz marks choices and short answers by itself', () => {
  const form = service.submitResponse(
    quiz(),
    {
      one: 'Pine',
      two: ['Pear', 'Apple'],
      three: ' daffodil ',
      four: 'To save water'
    },
    { id: 'r' }
  );
  const result = service.markOf(form, form.responses[0]);
  assert.deepEqual([result.got, result.of, result.waiting], [6, 10, 1]);
  const wrong = service.submitResponse(quiz(), {
    one: 'Oak',
    two: ['Apple'],
    three: 'Rose'
  });
  const second = service.markOf(wrong, wrong.responses[0]);
  assert.deepEqual([second.got, second.waiting], [0, 0], 'an empty long answer has nothing to read');
});

test('a person can mark a long answer, up to its points', () => {
  let form = service.submitResponse(quiz(), { four: 'To save water' }, { id: 'r' });
  form = service.setMark(form, 'r', 'four', 3);
  assert.deepEqual([service.markOf(form, form.responses[0]).got, service.markOf(form, form.responses[0]).waiting], [3, 0]);
  assert.throws(() => service.setMark(form, 'r', 'four', 5), /between 0 and 4/);
});

test('renaming a choice keeps its answers, its branch and its place as the right answer', () => {
  let form = service.updateForm(visit(), { quiz: true });
  form = service.updateQuestion(form, 'has', { points: 1, right: ['No'] });
  form = service.submitResponse(form, { has: 'No' });
  form = service.renameOption(form, 'has', 'options', 1, 'No garden');
  const question = form.questions[0];
  assert.deepEqual(question.options, ['Yes', 'No garden', 'A balcony']);
  assert.deepEqual(question.go, { 'No garden': 'end', 'A balcony': 'more' });
  assert.deepEqual(question.right, ['No garden']);
  assert.equal(form.responses[0].answers.has, 'No garden');
  assert.throws(() => service.renameOption(form, 'has', 'options', 0, 'A balcony'), /different/);
});

test('a choice that is taken away is no longer a branch or the right answer', () => {
  let form = service.updateQuestion(visit(), 'has', {
    points: 1,
    right: ['No']
  });
  form = service.updateQuestion(form, 'has', { options: ['Yes', 'A balcony'] });
  assert.deepEqual(form.questions[0].go, { 'A balcony': 'more' });
  assert.equal(form.questions[0].right, undefined);
});

test('forms made before these questions existed still open and work', () => {
  const old = {
    id: 'old',
    title: 'Old',
    description: '',
    questions: [
      {
        id: 'a',
        label: 'Colour',
        type: 'choice',
        required: false,
        options: ['Red', 'Blue']
      }
    ],
    responses: [
      {
        id: 'r',
        answers: { a: 'Red' },
        submittedAt: '2026-01-01T00:00:00.000Z'
      }
    ]
  };
  assert.deepEqual(service.rowOf(old, old.responses[0]), ['Red']);
  assert.equal(service.pagesOf(old, {}).length, 1);
  assert.equal(service.submitResponse(old, { a: 'Blue' }).responses.length, 2);
});
