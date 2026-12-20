// Questions from a Word file: finds the title, the questions, their choices, points and right answers.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsWord = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const plain = text =>
    text
      .replace(/<[^>]*>/g, '')
      .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, number, hex, name) => {
        if (name) return SIGNS[name.toLowerCase()] ?? whole;
        const code = number ? Number(number) : Number.parseInt(hex, 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : '';
      })
      .replace(/\s+/g, ' ')
      .trim();

  // Every line of the file: its words, how deep it is in a list, and whether it is bold or a heading.
  function linesOf(html) {
    const lines = [];
    const lists = [];
    let open = null;
    const close = () => {
      if (!open) return;
      const { html: inside, ...line } = open;
      const text = plain(inside);
      const bold = plain((inside.match(/<(strong|b)\b[^>]*>[\s\S]*?<\/\1>/gi) || []).join(''));
      if (text) lines.push({ ...line, text, isBold: bold.length >= text.length * 0.8 });
      open = null;
    };
    const start = (isHeading = false) => {
      close();
      open = {
        html: '',
        deep: lists.length,
        list: lists.at(-1) || '',
        isHeading
      };
    };
    for (const [piece, end, tag] of html.matchAll(/<(\/?)(\w+)[^>]*>|[^<]+/g)) {
      const name = tag?.toLowerCase();
      if (!name) {
        if (!open && piece.trim()) start();
        if (open) open.html += piece;
      } else if (name === 'ol' || name === 'ul') {
        close();
        if (end) lists.pop();
        else lists.push(name);
      } else if (name === 'br') start(open?.isHeading);
      else if (/^(?:p|li|h[1-6]|td|th)$/.test(name)) {
        if (end) close();
        else start(/^h/.test(name));
      } else if (open) open.html += piece;
    }
    close();
    return lines;
  }

  const NUMBERED = /^(?:q(?:uestion)?\s*)?\d{1,3}\s*[.):]\s*(?=\S)|^q(?:uestion)?\s*\d{1,3}\s+(?=\S)/i;
  const LETTERED = /^(\*?)\(?([a-h])\s*[.)]\s+(?=\S)/i;
  const BOXED = /^(☐|□|☑|☒|\[[ x✓]?\])\s*(?=\S)/i;
  const ROUND = /^([○◯●◉⚪]|\([ x]?\)|[-–•*·])\s+(?=\S)/i;
  const RIGHT = /^(?:correct |right )?answers?\s*[:=]\s*(.*)$/i;
  const LINE = /^[_.…\s]{4,}$/;
  const POINTS = /[([]\s*(\d+(?:\.\d+)?)\s*(?:points?|pts?|marks?)\s*[)\]]/i;
  const ASKS = /[?？]\s*(?:\*|[([][^)\]]*[)\]]\s*\*?)?\s*$/;

  function optionOf(line) {
    const boxed = BOXED.exec(line.text);
    if (boxed)
      return {
        text: line.text.slice(boxed[0].length),
        isMany: true,
        isRight: /☑|☒|x|✓/i.test(boxed[1])
      };
    const lettered = LETTERED.exec(line.text);
    if (lettered)
      return {
        text: line.text.slice(lettered[0].length),
        isRight: lettered[1] === '*' || line.isBold,
        letter: lettered[2].toUpperCase()
      };
    const round = ROUND.exec(line.text);
    if (round)
      return {
        text: line.text.slice(round[0].length),
        isRight: /●|◉|x/i.test(round[1]) || line.isBold
      };
    // Points under a question, or a list inside a list.
    return line.deep > 1 || line.list === 'ul' ? { text: line.text, isRight: line.isBold } : null;
  }
  function questionOf(line) {
    const numbered = NUMBERED.exec(line.text);
    const isListed = line.list === 'ol' && line.deep === 1 && !line.isHeading;
    if (!numbered && !isListed && !ASKS.test(line.text)) return null;
    const words = line.text.slice(numbered ? numbered[0].length : 0);
    const label = words
      .replace(POINTS, ' ')
      .replace(/[([]\s*required\s*[)\]]/i, ' ')
      .replace(/\*\s*$/, '')
      .replace(/[_…]{3,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 160);
    if (!label) return null;
    const required = /\*\s*$|[([]\s*required\s*[)\]]/i.test(words);
    return {
      label,
      required,
      points: Number(POINTS.exec(words)?.[1] || 0),
      options: [],
      right: [],
      lines: 0,
      letters: new Map()
    };
  }

  // "Answer: B" names a choice by its letter, "Answer: Water" by its words.
  function rightOnes(options, letters, answer) {
    if (!options.length) return answer.trim() ? [answer.trim()] : [];
    const find = part => letters.get(part.replace(/[.)]$/, '').toUpperCase()) ?? options.find(option => option.toLowerCase() === part.toLowerCase());
    const whole = find(answer.trim());
    const parts = whole ? [whole] : answer.split(/[,;]|\band\b/i).map(part => find(part.trim()));
    return parts.filter(Boolean);
  }
  function finish({ label, required, points, options, right, isMany, lines, letters, answer }) {
    const unique = [...new Set(options)].slice(0, 30);
    const question = { type: 'short-text', label, required };
    let good = answer === undefined ? right : rightOnes(unique, letters, answer);
    if (unique.length > 1) {
      // When every choice is marked, the marks say nothing about which one is right.
      if (good.length === unique.length && answer === undefined) good = [];
      question.type = isMany || good.length > 1 ? 'multi-choice' : 'choice';
      question.options = unique;
    } else if (!good.length && /\b(?:when|what date|date of|which day|birthday)\b/i.test(label)) question.type = 'date';
    else if (lines > 1 || /\b(?:describe|explain|why|comments?|tell us|in your own words|suggestions?)\b/i.test(label)) question.type = 'long-text';
    if (points || good.length) question.points = points || 1;
    if (good.length && question.type !== 'long-text') question.right = good;
    return question;
  }

  function read(html) {
    const questions = [];
    const about = [];
    let title = '';
    let open = null;
    const end = () => {
      if (open) questions.push(finish(open));
      open = null;
    };
    function addOption(option) {
      const text = option.text.slice(0, 160).trim();
      open.options.push(text);
      if (option.isMany) open.isMany = true;
      if (option.isRight) open.right.push(text);
      if (option.letter) open.letters.set(option.letter, text);
    }
    function addWords(line) {
      if (!title && !questions.length && !open) title = line.text.slice(0, 160);
      else if (line.isHeading) {
        end();
        questions.push({
          type: 'section',
          label: line.text.slice(0, 160),
          required: false
        });
      } else if (!questions.length && !open) about.push(line.text);
      else if (!open && questions.at(-1).type === 'section') questions.at(-1).hint = [questions.at(-1).hint, line.text].filter(Boolean).join(' ');
    }
    for (const line of linesOf(html)) {
      const answer = open && RIGHT.exec(line.text);
      const option = open && !line.isHeading ? optionOf(line) : null;
      const question = questionOf(line);
      if (answer) open.answer = answer[1];
      else if (open && LINE.test(line.text)) open.lines += 1;
      else if (option) addOption(option);
      else if (question) {
        end();
        open = question;
      } else addWords(line);
    }
    end();
    // A heading without questions under it is not a section.
    const kept = questions.filter((question, index) => question.type !== 'section' || (questions[index + 1] && questions[index + 1].type !== 'section'));
    if (!kept.length)
      throw new Error(
        'No questions were found in this file. Put a number before each question, or a question mark after it, and its choices on the lines below.'
      );
    return {
      title: title || 'Form from a Word file',
      description: about.join('\n').slice(0, 2000),
      questions: kept,
      isQuiz: kept.some(question => question.points)
    };
  }

  function build(service, { title, description, questions, isQuiz }, opts = {}) {
    let form = service.createForm({ title, description }, opts);
    for (const question of questions) form = service.addQuestion(form, question, opts.now ? { now: opts.now } : {});
    return isQuiz ? service.updateForm(form, { quiz: true }, opts) : form;
  }

  return Object.freeze({ read, build });
});
