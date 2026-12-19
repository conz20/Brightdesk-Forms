// What a form is, which questions a person meets, and how answers are checked, counted and marked.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsService = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const TYPES = new Set(['short-text', 'long-text', 'choice', 'multi-choice', 'date', 'rating', 'ranking', 'likert', 'nps', 'file', 'section']);
  const WITH_OPTIONS = new Set(['choice', 'multi-choice', 'ranking', 'likert']);
  const MEGABYTE = 1024 * 1024;

  const makeId = prefix => globalThis.crypto?.randomUUID?.() || `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const isBlank = value => value === undefined || value === null || value === '' || (typeof value === 'object' && !Object.keys(value).length);
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  function stamp(value) {
    const date = value instanceof Date ? value : new Date(value || Date.now());
    if (Number.isNaN(date.getTime())) throw new Error('A valid date is required.');
    return date.toISOString();
  }
  function text(value, label) {
    const words = String(value ?? '').trim();
    if (!words) throw new Error(`A ${label} is required.`);
    if (words.length > 160) throw new Error(`${label} is too long.`);
    return words;
  }
  function whole(value, usual, least, most, problem) {
    const number = value === undefined ? usual : Number(value);
    if (!Number.isInteger(number) || number < least || number > most) throw new Error(problem);
    return number;
  }

  /* ---------- forms ---------- */
  function createForm(input = {}, opts = {}) {
    const now = stamp(opts.now);
    return {
      id: opts.id || makeId('form'),
      title: text(input.title, 'form title'),
      description: String(input.description ?? ''),
      questions: [],
      responses: [],
      createdAt: now,
      updatedAt: now
    };
  }
  function clone(form) {
    if (!form || !form.id || !Array.isArray(form.questions) || !Array.isArray(form.responses)) throw new Error('A valid form is required.');
    return {
      ...form,
      questions: structuredClone(form.questions),
      responses: structuredClone(form.responses)
    };
  }
  // Makes a copy, changes it and notes the time. A change that is refused leaves the form as it was.
  function change(form, opts, action) {
    const next = clone(form);
    action(next);
    next.updatedAt = stamp(opts.now);
    return next;
  }
  function keep(holder, name, value) {
    if (value) holder[name] = value;
    else delete holder[name];
  }
  // Pictures are kept next to the forms. A form only holds their name and what they show.
  function checkPicture({ id, name, words }) {
    if (typeof id !== 'string' || !id || id.length > 100) throw new Error('This picture could not be used.');
    const about = String(words ?? '')
      .trim()
      .slice(0, 500);
    return { id, name: String(name ?? '').slice(0, 200), ...(about ? { words: about } : {}) };
  }
  function checkTheme({ id, colour, picture }) {
    if (!/^[a-z]{1,20}$/.test(id) || (colour && !/^#[0-9a-f]{6}$/i.test(colour))) throw new Error('Choose one of the themes.');
    return { id, ...(colour ? { colour } : {}), ...(picture ? { picture: checkPicture(picture) } : {}) };
  }
  function updateForm(form, patch = {}, opts = {}) {
    return change(form, opts, next => {
      if (Object.hasOwn(patch, 'title')) next.title = text(patch.title, 'form title');
      if (Object.hasOwn(patch, 'description')) next.description = String(patch.description ?? '');
      if (Object.hasOwn(patch, 'quiz')) next.quiz = patch.quiz === true;
      if (Object.hasOwn(patch, 'branching')) next.branching = patch.branching === true;
      if (Object.hasOwn(patch, 'theme')) keep(next, 'theme', patch.theme && checkTheme(patch.theme));
      if (Object.hasOwn(patch, 'minutes'))
        keep(next, 'minutes', patch.minutes && whole(patch.minutes, 0, 1, 240, 'A time limit has between 1 and 240 minutes.'));
    });
  }

  /* ---------- questions ---------- */
  function listOf(values, what) {
    const list = [...new Set((Array.isArray(values) ? values : []).map(value => String(value).trim()).filter(Boolean))];
    const least = what === 'statement' ? 1 : 2;
    if (list.length < least || list.length > 30) throw new Error(`Add between ${least} and 30 different ${what}s.`);
    return list;
  }
  function makeQuestion(input = {}, questionId = makeId('question')) {
    const type = input.type || 'short-text';
    if (!TYPES.has(type)) throw new Error('Choose a supported question type.');
    const question = {
      id: questionId,
      label: text(input.label, 'question'),
      type,
      required: type !== 'section' && input.required === true
    };
    const hint = String(input.hint ?? '')
      .trim()
      .slice(0, 1000);
    if (hint) question.hint = hint;
    if (input.picture) question.picture = checkPicture(input.picture);
    if (/^(?:bars|columns|pie|ring)$/.test(input.chart || '')) question.chart = input.chart;
    if (type === 'nps') {
      question.low =
        String(input.low ?? '')
          .trim()
          .slice(0, 60) || 'Not at all likely';
      question.high =
        String(input.high ?? '')
          .trim()
          .slice(0, 60) || 'Extremely likely';
    }
    if (WITH_OPTIONS.has(type)) question.options = listOf(input.options, 'choice');
    if (type === 'likert') question.statements = listOf(input.statements, 'statement');
    if (type === 'rating') question.levels = whole(input.levels, 5, 2, 10, 'A rating needs between 2 and 10 stars.');
    if (type === 'file') {
      question.most = whole(input.most, 1, 1, 10, 'Choose between 1 and 10 files.');
      question.megabytes = whole(input.megabytes, 10, 1, 25, 'Choose a size of up to 25 MB.');
    }
    if (type === 'choice') {
      const go = Object.fromEntries(Object.entries(input.go || {}).filter(([option, target]) => target && question.options.includes(option)));
      if (Object.keys(go).length) question.go = go;
    }
    if (input.next) question.next = String(input.next);
    if (type === 'section') return question;
    const points = Number(input.points || 0);
    if (!Number.isFinite(points) || points < 0 || points > 1000) throw new Error('Points have to be between 0 and 1000.');
    if (points) question.points = points;
    const right = rightAnswers(type, question.options, input.right);
    if (right.length) question.right = right;
    const note = String(input.note ?? '')
      .trim()
      .slice(0, 1000);
    if (note) question.note = note;
    return question;
  }
  function rightAnswers(type, options, right) {
    const given = (Array.isArray(right) ? right : []).map(value => String(value).trim()).filter(Boolean);
    if (type === 'short-text') return [...new Set(given)].slice(0, 30);
    if (type === 'choice') return given.filter(value => options.includes(value)).slice(0, 1);
    return type === 'multi-choice' ? options.filter(option => given.includes(option)) : [];
  }
  function placeOf(form, id) {
    const place = form.questions.findIndex(question => question.id === id);
    if (place < 0) throw new Error('Question not found.');
    return place;
  }
  const addQuestion = (form, input = {}, opts = {}) => change(form, opts, next => next.questions.push(makeQuestion(input, opts.id)));
  function updateQuestion(form, id, patch = {}, opts = {}) {
    return change(form, opts, next => {
      const place = placeOf(next, id);
      const before = next.questions[place];
      // The right answer of one kind of question means nothing to another kind.
      const kept = patch.type && patch.type !== before.type && !(WITH_OPTIONS.has(patch.type) && before.options) ? { right: [] } : {};
      next.questions[place] = makeQuestion({ ...before, ...kept, ...patch }, id);
    });
  }
  function deleteQuestion(form, id, opts = {}) {
    return change(form, opts, next => {
      next.questions = next.questions.filter(question => question.id !== id);
      for (const response of next.responses) {
        delete response.answers[id];
        if (response.marks) delete response.marks[id];
      }
    });
  }
  function moveQuestion(form, id, by, opts = {}) {
    return change(form, opts, next => {
      const from = placeOf(next, id);
      if (next.questions[from + by]) next.questions.splice(from + by, 0, ...next.questions.splice(from, 1));
    });
  }
  function copyQuestion(form, id, opts = {}) {
    return change(form, opts, next => {
      const from = placeOf(next, id);
      next.questions.splice(from + 1, 0, makeQuestion(next.questions[from], opts.id));
    });
  }
  // A choice or statement keeps its answers, its branch and its mark when its words change.
  function renameOption(form, id, list, index, words, opts = {}) {
    return change(form, opts, next => {
      const question = next.questions[placeOf(next, id)];
      const before = question[list]?.[index];
      const after = String(words ?? '').trim();
      if (before === undefined) throw new Error('That choice was not found.');
      if (!after) throw new Error('A choice needs some words.');
      if (question[list].some((other, place) => place !== index && other === after)) throw new Error('Every choice has to be different.');
      const swap = value => (value === before ? after : value);
      question[list][index] = after;
      if (list === 'options' && question.go) question.go = Object.fromEntries(Object.entries(question.go).map(([option, target]) => [swap(option), target]));
      if (list === 'options' && question.right) question.right = question.right.map(swap);
      for (const { answers } of next.responses) {
        const answer = answers[id];
        if (typeof answer === 'string') answers[id] = swap(answer);
        else if (Array.isArray(answer)) answers[id] = answer.map(swap);
        else if (answer)
          answers[id] = Object.fromEntries(Object.entries(answer).map(([key, value]) => (list === 'statements' ? [swap(key), value] : [key, swap(value)])));
      }
    });
  }

  /* ---------- the way through a form ---------- */
  // A jump only ever goes forwards, so nobody can be sent round in a circle.
  function pathOf(form, answers = {}) {
    const path = [];
    let place = 0;
    while (place < form.questions.length) {
      const question = form.questions[place];
      path.push(question);
      const target = (question.go && question.go[answers[question.id]]) || question.next;
      if (target === 'end') break;
      const there = target ? form.questions.findIndex(other => other.id === target) : -1;
      place = there > place ? there : place + 1;
    }
    return path;
  }
  // The pages a person sees. A section starts a page, and a page without questions is left out unless it says something.
  function pagesOf(form, answers = {}) {
    const pages = [{ section: null, questions: [] }];
    let before = -1;
    for (const item of pathOf(form, answers)) {
      const place = form.questions.indexOf(item);
      if (item.type === 'section') pages.push({ section: item, questions: [] });
      else {
        // Jumping into the middle of a later section still shows that section's own page.
        const passed = form.questions.slice(before + 1, place).findLast(other => other.type === 'section');
        if (passed) pages.push({ section: passed, questions: [] });
        pages.at(-1).questions.push(item);
      }
      before = place;
    }
    return pages.filter(page => page.questions.length || page.section?.hint);
  }
  const asked = form => form.questions.filter(question => question.type !== 'section');
  const numberOf = (form, id) => asked(form).findIndex(question => question.id === id) + 1;

  /* ---------- answers ---------- */
  function validDate(value) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Enter a valid date.');
    return value;
  }
  const ratingLevels = question => Array.from({ length: question.levels }, (_, index) => String(index + 1));
  const SCORES = Array.from({ length: 11 }, (_, index) => String(index));
  const listed = value => (Array.isArray(value) ? value.map(String) : []);
  const CHECKS = {
    'multi-choice'(question, value) {
      const chosen = [...new Set(listed(value))];
      if (chosen.some(item => !question.options.includes(item))) throw new Error(`Choose valid answers for ${question.label}.`);
      return chosen;
    },
    ranking(question, value) {
      const order = listed(value);
      if (!order.length) return [];
      if (order.length !== question.options.length || question.options.some(option => !order.includes(option)))
        throw new Error(`Put every choice of ${question.label} in order.`);
      return order;
    },
    likert(question, value) {
      const answer = {};
      for (const statement of question.statements) {
        const chosen = value && Object.hasOwn(value, statement) ? String(value[statement]) : '';
        if (!chosen && question.required) throw new Error(`${question.label}: ${statement} is required.`);
        if (chosen && !question.options.includes(chosen)) throw new Error(`Choose a valid answer for ${question.label}.`);
        if (chosen) answer[statement] = chosen;
      }
      return answer;
    },
    file(question, value) {
      const files = Array.isArray(value) ? value : [];
      if (files.length > question.most)
        throw new Error(`Choose no more than ${question.most} ${question.most === 1 ? 'file' : 'files'} for ${question.label}.`);
      for (const file of files) if (file.size > question.megabytes * MEGABYTE) throw new Error(`${file.name} is larger than ${question.megabytes} MB.`);
      return files.map(({ id, name, size, type }) => ({
        id: String(id),
        name: String(name),
        size: Number(size),
        type: String(type ?? '')
      }));
    }
  };
  function checkAnswer(question, value) {
    const answer = CHECKS[question.type] ? CHECKS[question.type](question, value) : String(value ?? '').trim();
    if (isBlank(answer)) {
      if (question.required) throw new Error(`${question.label} is required.`);
      return answer;
    }
    if (question.type === 'choice' && !question.options.includes(answer)) throw new Error(`Choose a valid answer for ${question.label}.`);
    if (question.type === 'rating' && !ratingLevels(question).includes(answer)) throw new Error(`Choose a valid rating for ${question.label}.`);
    if (question.type === 'nps' && !SCORES.includes(answer)) throw new Error(`Choose a number from 0 to 10 for ${question.label}.`);
    return question.type === 'date' ? validDate(answer) : answer;
  }
  function submitResponse(form, input = {}, opts = {}) {
    if (!asked(form).length) throw new Error('Add at least one question before collecting responses.');
    return change(form, opts, next => {
      const visited = pathOf(next, input).filter(question => question.type !== 'section');
      // When the time is up, what is there is sent, also when something is missing.
      const ask = question => (opts.isLate ? { ...question, required: false } : question);
      const answers = Object.fromEntries(visited.map(question => [question.id, checkAnswer(ask(question), input[question.id])]));
      next.responses.push({
        id: opts.id || makeId('response'),
        answers,
        submittedAt: stamp(opts.now),
        ...(opts.seconds > 0 ? { seconds: Math.round(opts.seconds) } : {}),
        ...(opts.isLate ? { isLate: true } : {})
      });
    });
  }
  const deleteResponse = (form, id, opts = {}) =>
    change(form, opts, next => {
      next.responses = next.responses.filter(response => response.id !== id);
    });

  /* ---------- counting ---------- */
  function summarise(form, id) {
    const question = form.questions[placeOf(form, id)];
    const given = form.responses.map(response => response.answers[id]).filter(answer => !isBlank(answer));
    const answered = given.length;
    if (question.type === 'likert') {
      const count = (statement, option) => given.filter(answer => answer[statement] === option).length;
      return {
        answered,
        average: null,
        counts: [],
        statements: question.statements.map(name => ({
          name,
          counts: question.options.map(option => count(name, option))
        }))
      };
    }
    if (question.type === 'ranking') {
      const average = name => given.reduce((sum, order) => sum + order.indexOf(name) + 1, 0) / answered;
      const order = answered ? question.options.map(name => ({ name, average: average(name) })).sort((a, b) => a.average - b.average) : [];
      return { answered, average: null, counts: [], order };
    }
    const answers = question.type === 'file' ? [] : given.flat();
    const names = question.type === 'rating' ? ratingLevels(question) : question.type === 'nps' ? SCORES : question.options || [];
    // People who say 9 or 10 are happy, 0 to 6 unhappy. The score is the share of the first less the share of the second.
    const between = (from, to) => answers.filter(value => Number(value) >= from && Number(value) <= to).length;
    const groups = question.type === 'nps' ? { unhappy: between(0, 6), neutral: between(7, 8), happy: between(9, 10) } : null;
    const isRated = question.type === 'rating' && answers.length > 0;
    return {
      answered,
      ...(groups ? { groups, score: answered ? Math.round(((groups.happy - groups.unhappy) / answered) * 100) : null } : {}),
      average: isRated ? answers.reduce((sum, value) => sum + Number(value), 0) / answers.length : null,
      counts: names.map(name => ({
        name,
        total: answers.filter(value => value === name).length
      }))
    };
  }
  function answerText(question, answer) {
    if (isBlank(answer)) return '';
    if (question.type === 'file') return answer.map(file => file.name).join(', ');
    if (question.type === 'ranking') return answer.map((name, index) => `${index + 1}. ${name}`).join(', ');
    if (question.type === 'likert')
      return question.statements
        .filter(statement => answer[statement])
        .map(statement => `${statement}: ${answer[statement]}`)
        .join(', ');
    return Array.isArray(answer) ? answer.join(', ') : String(answer);
  }
  // One column for each question, and one for each statement of a Likert question.
  const columnsOf = form =>
    asked(form).flatMap(question => (question.type === 'likert' ? question.statements.map(statement => `${question.label} ${statement}`) : [question.label]));
  const rowOf = (form, response) =>
    asked(form).flatMap(question => {
      const answer = response.answers[question.id];
      return question.type === 'likert' ? question.statements.map(statement => answer?.[statement] || '') : [answerText(question, answer)];
    });
  const filesIn = forms =>
    forms.flatMap(form => {
      const ids = new Set(form.questions.filter(question => question.type === 'file').map(question => question.id));
      const given = form.responses.flatMap(response =>
        Object.entries(response.answers).flatMap(([id, answer]) => (ids.has(id) && Array.isArray(answer) ? answer.map(file => file.id) : []))
      );
      const pictures = [...form.questions.map(question => question.picture), form.theme?.picture].filter(Boolean).map(picture => picture.id);
      return [...given, ...pictures];
    });

  /* ---------- quizzes ---------- */
  // Points for one answer, or null when a person still has to read it.
  function pointsFor(question, answer, mark) {
    if (mark !== undefined) return mark;
    if (isBlank(answer)) return 0;
    if (!question.right) return null;
    if (question.type === 'multi-choice')
      return answer.length === question.right.length && answer.every(item => question.right.includes(item)) ? question.points : 0;
    if (question.type === 'choice') return question.right.includes(answer) ? question.points : 0;
    return question.right.some(right => same(right, answer)) ? question.points : 0;
  }
  function markOf(form, response) {
    const lines = pathOf(form, response.answers)
      .filter(question => question.points)
      .map(question => ({
        id: question.id,
        of: question.points,
        got: pointsFor(question, response.answers[question.id], response.marks?.[question.id])
      }));
    return {
      lines,
      got: lines.reduce((sum, line) => sum + (line.got ?? 0), 0),
      of: lines.reduce((sum, line) => sum + line.of, 0),
      waiting: lines.filter(line => line.got === null).length
    };
  }
  function setMark(form, responseId, questionId, points, opts = {}) {
    return change(form, opts, next => {
      const response = next.responses.find(item => item.id === responseId);
      if (!response) throw new Error('Response not found.');
      const most = next.questions[placeOf(next, questionId)].points || 0;
      const mark = Number(points);
      if (!Number.isFinite(mark) || mark < 0 || mark > most) throw new Error(`Give between 0 and ${most} points.`);
      response.marks = { ...response.marks, [questionId]: mark };
    });
  }

  return Object.freeze({
    WITH_OPTIONS,
    SCORES,
    createForm,
    updateForm,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    moveQuestion,
    copyQuestion,
    renameOption,
    pathOf,
    pagesOf,
    asked,
    numberOf,
    checkAnswer,
    submitResponse,
    deleteResponse,
    summarise,
    answerText,
    columnsOf,
    rowOf,
    filesIn,
    markOf,
    setMark
  });
});
