'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/forms-service.js');

function sample() {
  let form = service.createForm({ title: 'Open day' }, { id: 'f' });
  form = service.addQuestion(form, { label: 'Rate the day', type: 'rating', required: true }, { id: 'rate' });
  form = service.addQuestion(form, { label: 'Session', type: 'choice', options: ['Morning', 'Evening'] }, { id: 'when' });
  return service.addQuestion(form, { label: 'Comments', type: 'long-text' }, { id: 'say' });
}
const order = form => form.questions.map(question => question.id);

test('a rating question has five stars unless another number is chosen', () => {
  const form = sample();
  assert.equal(form.questions[0].levels, 5);
  assert.equal(service.updateQuestion(form, 'rate', { levels: 10 }).questions[0].levels, 10);
  assert.throws(() => service.updateQuestion(form, 'rate', { levels: 1 }), /rating/i);
  assert.throws(() => service.updateQuestion(form, 'rate', { levels: 11 }), /rating/i);
});

test('a rating answer must be one of its stars', () => {
  const answers = { when: 'Morning', say: '' };
  assert.equal(service.submitResponse(sample(), { ...answers, rate: '4' }).responses[0].answers.rate, '4');
  assert.throws(() => service.submitResponse(sample(), { ...answers, rate: '6' }), /Rate the day/);
  assert.throws(() => service.submitResponse(sample(), { ...answers, rate: '2.5' }), /Rate the day/);
  assert.throws(() => service.submitResponse(sample(), { ...answers, rate: '' }), /required/);
});

test('questions move up and down and stop at the ends', () => {
  assert.deepEqual(order(service.moveQuestion(sample(), 'say', -1)), ['rate', 'say', 'when']);
  assert.deepEqual(order(service.moveQuestion(sample(), 'rate', -1)), ['rate', 'when', 'say']);
  assert.deepEqual(order(service.moveQuestion(sample(), 'say', 1)), ['rate', 'when', 'say']);
});

test('a copied question sits under the first and has its own choices', () => {
  const form = service.copyQuestion(sample(), 'when', { id: 'copy' });
  assert.deepEqual(order(form), ['rate', 'when', 'copy', 'say']);
  assert.notEqual(form.questions[1].options, form.questions[2].options);
  assert.deepEqual(form.questions[2].options, ['Morning', 'Evening']);
});

test('answers are added up for choices and ratings', () => {
  let form = sample();
  form = service.submitResponse(form, { rate: '5', when: 'Morning' });
  form = service.submitResponse(form, { rate: '2', when: 'Morning' });
  assert.deepEqual(service.summarise(form, 'when'), {
    answered: 2,
    average: null,
    counts: [
      { name: 'Morning', total: 2 },
      { name: 'Evening', total: 0 }
    ]
  });
  const rating = service.summarise(form, 'rate');
  assert.equal(rating.average, 3.5);
  assert.deepEqual(
    rating.counts.map(row => row.total),
    [0, 1, 0, 0, 1]
  );
  assert.equal(service.summarise(form, 'say').answered, 0);
});
