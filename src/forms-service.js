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

  // A problem with an answer has a code as well, so it can be said in another language.
  function refuse(code, words, values = {}) {
    throw Object.assign(new Error(words), { code, values });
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
      responses: structuredClone(form.responses),
      ...(form.words ? { words: structuredClone(form.words) } : {})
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
  // Times are written the way the clock of this computer shows them.
  function checkTime(value) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || Number.isNaN(new Date(value).getTime())) throw new Error('Choose a date and a time.');
    return value;
  }
  function stateOf({ opens, closes }, now = new Date()) {
    if (opens && now < new Date(opens)) return 'early';
    return closes && now >= new Date(closes) ? 'closed' : 'open';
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
      for (const name of ['shuffle', 'progress']) if (Object.hasOwn(patch, name)) keep(next, name, patch[name] === true);
      for (const name of ['opens', 'closes']) if (Object.hasOwn(patch, name)) keep(next, name, patch[name] && checkTime(patch[name]));
      if (next.opens && next.closes && next.closes <= next.opens) throw new Error('The form has to close after it opens.');
      if (Object.hasOwn(patch, 'thanks'))
        keep(
          next,
          'thanks',
          String(patch.thanks ?? '')
            .trim()
            .slice(0, 2000)
        );
      // English needs no mark. The language of the form itself is never one of its translations.
      if (Object.hasOwn(patch, 'language'))
        keep(next, 'language', /^[a-z]{2,3}$/.test(patch.language || '') && patch.language !== 'en' ? patch.language : null);
      if (Object.hasOwn(patch, 'languages')) {
        const codes = [...new Set((patch.languages || []).filter(code => /^[a-z]{2,3}$/.test(code) && code !== (next.language || 'en')))].slice(0, 20);
        keep(next, 'languages', codes.length ? codes : null);
        const words = Object.fromEntries(Object.entries(next.words || {}).filter(([code]) => codes.includes(code)));
        keep(next, 'words', Object.keys(words).length ? words : null);
      }
    });
  }

  /* ---------- limits ---------- */
  // What each kind of question can be held to. A date has days, everything else has numbers.
  const LIMITS = { 'short-text': ['number', 'whole', 'length'], 'long-text': ['length'], date: ['date'], 'multi-choice': ['picks'] };
  function checkLimit(type, limit) {
    if (!limit || !LIMITS[type]?.includes(limit.kind)) return null;
    const { kind } = limit;
    const read = value => {
      if (isBlank(value)) return undefined;
      if (kind === 'date') return validDate(String(value));
      const number = Number(value);
      if (!Number.isFinite(number)) throw new Error('A limit has to be a number.');
      if (['length', 'picks'].includes(kind) && (!Number.isInteger(number) || number < 0 || number > 10000))
        throw new Error('This limit has to be a whole number.');
      return number;
    };
    const [least, most] = [read(limit.least), read(limit.most)];
    if (least !== undefined && most !== undefined && least > most) throw new Error('The first limit has to be smaller than the second.');
    if (least === undefined && most === undefined && kind !== 'number' && kind !== 'whole') return null;
    return { kind, ...(least === undefined ? {} : { least }), ...(most === undefined ? {} : { most }) };
  }
  function holdTo({ kind, least, most }, answer, label) {
    const range = least === undefined ? most : most === undefined ? least : least === most ? least : `${least}–${most}`;
    const values = { least, most, range };
    if (kind === 'length') {
      const { length } = [...answer];
      if (least !== undefined && length < least) refuse('shorter', `${label}: write at least ${least} characters.`, values);
      if (most !== undefined && length > most) refuse('longer', `${label}: write no more than ${most} characters.`, values);
      return;
    }
    if (kind === 'picks') {
      if ((least !== undefined && answer.length < least) || (most !== undefined && answer.length > most)) refuse('picks', `${label}: choose ${range}.`, values);
      return;
    }
    const here = kind === 'date' ? answer : Number(answer.replace(',', '.'));
    if (kind !== 'date' && !Number.isFinite(here)) refuse('number', `${label} has to be a number.`, values);
    if (kind === 'whole' && !Number.isInteger(here)) refuse('whole', `${label} has to be a whole number.`, values);
    const isLow = least !== undefined && here < least;
    const isHigh = most !== undefined && here > most;
    if (!isLow && !isHigh) return;
    if (least !== undefined && most !== undefined) refuse('between', `${label} has to be from ${least} to ${most}.`, values);
    refuse(isLow ? 'least' : 'most', `${label} has to be ${isLow ? `${least} or more` : `${most} or less`}.`, values);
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
    const limit = checkLimit(type, input.limit);
    if (limit) question.limit = limit;
    if (input.shuffle === true && WITH_OPTIONS.has(type)) question.shuffle = true;
    if (type === 'choice' || type === 'multi-choice') {
      const said = Object.entries(input.feedback || {}).flatMap(([option, words]) => {
        const about = String(words ?? '')
          .trim()
          .slice(0, 1000);
        return about && question.options.includes(option) ? [[option, about]] : [];
      });
      if (said.length) question.feedback = Object.fromEntries(said);
    }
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
      if (patch.type && patch.type !== before.type && !patch.limit) kept.limit = null;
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
      eachLanguage(next, words => Object.keys(words).forEach(key => key.startsWith(`${id}.`) && delete words[key]));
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
      const twin = makeQuestion(next.questions[from], opts.id);
      next.questions.splice(from + 1, 0, twin);
      eachLanguage(next, words => {
        for (const [key, value] of Object.entries(words)) if (key.startsWith(`${id}.`)) words[twin.id + key.slice(id.length)] = value;
      });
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
      if (list === 'options' && question.feedback)
        question.feedback = Object.fromEntries(Object.entries(question.feedback).map(([option, said]) => [swap(option), said]));
      eachLanguage(next, words => {
        for (const part of list === 'options' ? ['options', 'feedback'] : [list]) {
          const key = `${id}.${part}.${before}`;
          if (!Object.hasOwn(words, key)) continue;
          words[`${id}.${part}.${after}`] = words[key];
          delete words[key];
        }
      });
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
  // The same seed always gives the same order, so nothing moves while somebody fills in the form.
  function shuffled(list, seed) {
    let state = 2166136261;
    for (const sign of String(seed)) state = Math.imul(state ^ sign.codePointAt(0), 16777619);
    const random = () => {
      state = (state + 0x6d2b79f5) | 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
      return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
    const next = [...list];
    for (let at = next.length - 1; at > 0; at -= 1) {
      const other = Math.floor(random() * (at + 1));
      [next[at], next[other]] = [next[other], next[at]];
    }
    return next;
  }
  // Questions change places inside their own section. With branches they stay put, because a branch goes forwards.
  const pagesFor = (form, answers, seed) =>
    pagesOf(form, answers).map((page, index) =>
      form.shuffle && !form.branching ? { ...page, questions: shuffled(page.questions, `${seed} ${index}`) } : page
    );
  function progressOf(form, answers = {}) {
    const way = pathOf(form, answers).filter(question => question.type !== 'section');
    return way.length ? Math.round((way.filter(question => !isBlank(answers[question.id])).length / way.length) * 100) : 0;
  }
  const asked = form => form.questions.filter(question => question.type !== 'section');
  const numberOf = (form, id) => asked(form).findIndex(question => question.id === id) + 1;

  /* ---------- answers ---------- */
  function validDate(value) {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) refuse('date', 'Enter a valid date.');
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
        if (!chosen && question.required) refuse('required', `${question.label}: ${statement} is required.`);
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
      if (question.required) refuse('required', `${question.label} is required.`);
      return answer;
    }
    if (question.type === 'choice' && !question.options.includes(answer)) throw new Error(`Choose a valid answer for ${question.label}.`);
    if (question.type === 'rating' && !ratingLevels(question).includes(answer)) throw new Error(`Choose a valid rating for ${question.label}.`);
    if (question.type === 'nps' && !SCORES.includes(answer)) throw new Error(`Choose a number from 0 to 10 for ${question.label}.`);
    if (question.type === 'date') validDate(answer);
    if (question.limit) holdTo(question.limit, answer, question.label);
    return answer;
  }
  function submitResponse(form, input = {}, opts = {}) {
    if (!asked(form).length) throw new Error('Add at least one question before collecting responses.');
    const state = opts.isLate ? 'open' : stateOf(form, opts.now ? new Date(opts.now) : new Date());
    if (state !== 'open') refuse(state, state === 'early' ? 'This form is not open yet.' : 'This form is closed.');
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
        ...(opts.isLate ? { isLate: true } : {}),
        ...(opts.language && next.languages?.includes(opts.language) ? { language: opts.language } : {})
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

  /* ---------- languages ---------- */
  // Words in another language are kept under the place they belong to, such as "title" or "q1.options.Yes".
  // The answers themselves stay in the words of the form, so every language is counted together.
  function eachLanguage(form, action) {
    Object.values(form.words || {}).forEach(action);
  }
  const keyOf = (question, part, name) => `${question.id}.${part}${name === undefined ? '' : `.${name}`}`;
  function wordsIn(form, code) {
    const words = form.words?.[code] || {};
    return {
      form: part => words[part] || form[part] || '',
      of: (question, part, name) =>
        words[keyOf(question, part, name)] || (name === undefined ? question[part] || '' : part === 'feedback' ? question.feedback?.[name] || '' : name)
    };
  }
  function linesToTranslate(form) {
    const lines = ['title', 'description', 'thanks']
      .filter(part => form[part])
      .map(part => ({ key: part, text: form[part], about: { title: 'Title', description: 'Description', thanks: 'Thank-you message' }[part] }));
    for (const question of form.questions) {
      const about = question.type === 'section' ? 'Section' : `Question ${numberOf(form, question.id)}`;
      const add = (part, text, name) => text && lines.push({ key: keyOf(question, part, name), text, about, id: question.id });
      add('label', question.label);
      add('hint', question.hint);
      (question.statements || []).forEach(statement => add('statements', statement, statement));
      (question.options || []).forEach(option => add('options', option, option));
      add('low', question.low);
      add('high', question.high);
      if (form.quiz) {
        add('note', question.note);
        Object.entries(question.feedback || {}).forEach(([option, said]) => add('feedback', said, option));
      }
    }
    return lines;
  }
  function translate(form, code, key, value, opts = {}) {
    if (!form.languages?.includes(code)) throw new Error('Add this language to the form first.');
    return change(form, opts, next => {
      const words = { ...next.words?.[code] };
      keep(
        words,
        key,
        String(value ?? '')
          .trim()
          .slice(0, 2000)
      );
      next.words = { ...next.words, [code]: words };
    });
  }
  function translated(form, code) {
    const lines = linesToTranslate(form);
    return { done: lines.filter(line => form.words?.[code]?.[line.key]).length, of: lines.length };
  }

  /* ---------- quizzes ---------- */
  // What is said about each choice a person made.
  const feedbackFor = (question, answer) => [answer ?? []].flat().flatMap(option => (question.feedback?.[option] ? [[option, question.feedback[option]]] : []));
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
    pagesFor,
    shuffled,
    progressOf,
    stateOf,
    LIMITS,
    wordsIn,
    linesToTranslate,
    translate,
    translated,
    feedbackFor,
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
