const test = require('node:test');
const assert = require('node:assert/strict');
const forms = require('../src/forms-service.js');
const charts = require('../src/forms-charts.js');
const themes = require('../src/forms-themes.js');
const templates = require('../src/forms-templates.js');

const fixed = { now: new Date('2026-12-20T10:00:00.000Z'), id: 'form-1' };
const survey = () => forms.createForm({ title: 'Survey' }, fixed);

test('a Net Promoter Score question takes 0 to 10 and works out the score', () => {
  let form = forms.addQuestion(survey(), { type: 'nps', label: 'Recommend us?', required: true }, { id: 'q' });
  assert.deepEqual([form.questions[0].low, form.questions[0].high], ['Not at all likely', 'Extremely likely']);
  form = forms.updateQuestion(form, 'q', { low: 'Never', high: ' ' });
  assert.deepEqual([form.questions[0].low, form.questions[0].high], ['Never', 'Extremely likely']);
  for (const [index, answer] of ['0', '6', '7', '8', '9', '10', '10', '10'].entries()) form = forms.submitResponse(form, { q: answer }, { id: `r${index}` });
  for (const wrong of ['11', '-1', '5.5', 'ten', '']) assert.throws(() => forms.submitResponse(form, { q: wrong }), /Recommend us/);
  const { answered, counts, score, groups } = forms.summarise(form, 'q');
  assert.deepEqual([answered, score, groups], [8, 25, { unhappy: 2, neutral: 2, happy: 4 }]);
  assert.deepEqual(
    counts.map(item => item.total),
    [1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 3]
  );
  assert.equal(forms.summarise(forms.deleteResponse(forms.addQuestion(survey(), { type: 'nps', label: 'x' }, { id: 'q' }), 'none'), 'q').score, null);
});

test('a question can have a picture, and its file is kept as long as it is used', () => {
  let form = forms.addQuestion(
    survey(),
    {
      label: 'What is this?',
      picture: { id: 'p1', name: 'bird.png', words: 'A bird' }
    },
    { id: 'q' }
  );
  assert.deepEqual(form.questions[0].picture, {
    id: 'p1',
    name: 'bird.png',
    words: 'A bird'
  });
  form = forms.copyQuestion(form, 'q', { id: 'q2' });
  form = forms.updateForm(form, {
    theme: { id: 'ocean', picture: { id: 'p2', name: 'sea.jpg' } }
  });
  assert.deepEqual(forms.filesIn([form]).sort(), ['p1', 'p1', 'p2']);
  form = forms.updateQuestion(form, 'q', { picture: null });
  assert.equal(form.questions[0].picture, undefined);
  assert.throws(() => forms.updateQuestion(form, 'q', { picture: { name: 'x' } }), /picture/);
});

test('a form with a time limit takes what is there when the time is up', () => {
  let form = forms.addQuestion(survey(), { label: 'Name', required: true }, { id: 'a' });
  form = forms.addQuestion(form, { type: 'choice', label: 'Pick', options: ['A', 'B'], required: true }, { id: 'b' });
  form = forms.updateForm(form, { minutes: 5 });
  assert.equal(form.minutes, 5);
  assert.throws(() => forms.submitResponse(form, { b: 'A' }), /Name is required/);
  const late = forms.submitResponse(form, { b: 'A' }, { id: 'r', isLate: true, seconds: 300 });
  assert.deepEqual([late.responses[0].answers, late.responses[0].isLate, late.responses[0].seconds], [{ a: '', b: 'A' }, true, 300]);
  assert.throws(() => forms.submitResponse(form, { b: 'C' }, { isLate: true }), /valid answer/, 'a wrong answer is still refused');
  assert.equal(forms.updateForm(form, { minutes: 0 }).minutes, undefined);
  for (const wrong of [-1, 2.5, 999, 'soon']) assert.throws(() => forms.updateForm(form, { minutes: wrong }), /minutes/);
});

test('every chart shows all answers, and no colour is used twice', () => {
  const rows = [
    { name: 'A', total: 1 },
    { name: 'B', total: 3 },
    { name: 'C', total: 0 }
  ];
  const pieces = charts.pie(rows);
  assert.deepEqual(
    pieces.map(({ name, part, index }) => [name, part, index]),
    [
      ['A', 25, 0],
      ['B', 75, 1]
    ]
  );
  assert.match(charts.pie([{ name: 'All', total: 4 }], { hole: 0.6 })[0].d, /^M100 2A98 98 0 0 1 100 198A98 98 0 0 1 100 2L/);
  assert.deepEqual(charts.pie([{ name: 'A', total: 0 }]), []);
  const many = charts.gather(
    Array.from({ length: 12 }, (_, index) => ({
      name: String(index),
      total: index
    }))
  );
  assert.equal(many.length, charts.LIGHT.length);
  assert.deepEqual([many.at(-1).name, many.reduce((sum, row) => sum + row.total, 0)], ['Others', 66]);
  assert.deepEqual([0, 4, 5, 9, 11, 41, 730].map(charts.topOf), [4, 4, 5, 10, 20, 50, 800]);
  const { columns, lines, low } = charts.columns(rows);
  assert.deepEqual(
    lines.map(line => line.value),
    [0, 1, 2, 3, 4]
  );
  for (const column of columns) assert.ok(Math.abs(column.y + column.height - low) < 0.02);
  assert.equal(charts.kindOf({ type: 'multi-choice', chart: 'pie' }), 'bars', 'shares that add up to more than everything are never a pie');
  assert.equal(charts.kindOf({ type: 'choice', chart: 'ring' }), 'ring');
});

test('words can be read in every theme, and in a colour of your own', () => {
  for (const [id] of themes.NAMES)
    for (const isDark of [false, true]) {
      const { accent } = themes.coloursOf({ id }, isDark);
      assert.ok(themes.contrast(accent, isDark ? '#26262b' : '#ffffff') >= 4.5, `${id} ${isDark}`);
    }
  for (const colour of ['#ffff00', '#000000', '#ffffff', '#7fb8ff'])
    for (const isDark of [false, true])
      assert.ok(themes.contrast(themes.coloursOf({ id: 'ocean', colour }, isDark).accent, isDark ? '#26262b' : '#ffffff') >= 4.5, colour);
  let form = forms.updateForm(survey(), {
    theme: { id: 'grape', colour: '#123456' }
  });
  assert.deepEqual(form.theme, { id: 'grape', colour: '#123456' });
  form = forms.updateForm(form, { theme: null });
  assert.equal(form.theme, undefined);
  assert.throws(() => forms.updateForm(form, { theme: { id: 'grape', colour: 'red' } }), /theme/);
  assert.throws(() => forms.updateForm(form, { theme: { id: 'url(x)' } }), /theme/);
});

test('every template makes a form that can be filled in', () => {
  assert.ok(templates.LIST.length >= 10);
  for (const { id, name, count } of templates.LIST) {
    const form = templates.build(forms, id, { id: `form-${id}` });
    assert.deepEqual([form.title, forms.asked(form).length, themes.has(form.theme.id)], [name, count, true]);
    assert.ok(forms.pagesOf(form).length);
  }
  const quiz = templates.build(forms, 'quiz');
  assert.deepEqual([quiz.quiz, quiz.minutes], [true, 10]);
  const right = Object.fromEntries(quiz.questions.map(question => [question.id, question.type === 'multi-choice' ? question.right : question.right[0]]));
  const { got, of } = forms.markOf(quiz, forms.submitResponse(quiz, right).responses[0]);
  assert.equal(got, of);
  const party = templates.build(forms, 'party');
  const [who, coming] = party.questions;
  assert.equal(forms.pathOf(party, { [who.id]: 'Ana', [coming.id]: 'No' }).length, 2);
  assert.throws(() => templates.build(forms, 'nothing'), /not found/);
});
