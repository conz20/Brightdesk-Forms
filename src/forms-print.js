// What Brightdesk Forms can print: the blank form, the answers of each person, or a table of all answers.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsPrint = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // `blank(form)` draws the empty form. `asked(form)` are its questions, without the sections. `isOnResponses()` tells which tab is open.
  function create({ make, printTable, current, blank, asked, answerText, table, markOf, isOnResponses }) {
    let scope = null;

    function scopes() {
      const form = current();
      if (!form) return [];
      const empty = { id: 'blank', caption: 'Print blank form', landscape: false };
      if (!form.responses.length) return [empty];
      const answers = [
        { id: 'answers', caption: 'Print all responses', note: 'Each person on a new page', landscape: false },
        { id: 'table', caption: 'Print responses as a table', landscape: true }
      ];
      return isOnResponses() ? [...answers, empty] : [empty, ...answers];
    }

    // A file cannot be printed here, so its name is.
    const words = (question, answer) => (question.type === 'file' ? (answer || []).map(file => file.name).join(', ') : answerText(question, answer));

    function person(form, response, index) {
      const title = make('h1', { text: form.title });
      if (index) title.style.breakBefore = 'page';
      const mark = form.quiz ? markOf(form, response) : null;
      return [
        title,
        make('p', {
          text: [
            `Response ${index + 1} of ${form.responses.length}`,
            new Date(response.submittedAt).toLocaleString(),
            mark?.of && `${mark.got} of ${mark.of} points`
          ]
            .filter(Boolean)
            .join('  ·  ')
        }),
        ...asked(form).flatMap((question, at) => [
          make('h2', { text: `${at + 1}. ${question.label}` }),
          make('p', {
            text: words(question, response.answers[question.id]) || '—'
          })
        ])
      ];
    }

    function printed() {
      const form = current();
      if (!form) return [make('h1', { text: 'Forms' })];
      if (!form.responses.length || !['answers', 'table'].includes(scope)) return blank(form);
      if (scope === 'answers') return form.responses.flatMap((response, index) => person(form, response, index));
      const [names, ...rows] = table(form);
      return [make('h1', { text: form.title }), printTable(names, rows)];
    }

    return Object.freeze({ scopes, choose: id => (scope = id), printed });
  }

  return Object.freeze({ create });
});
