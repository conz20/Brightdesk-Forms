// Responses: a summary of every question, the marks of a quiz, and each person's answers.
window.BrightdeskFormsResults = (() => {
  'use strict';

  const number = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const time = seconds => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;

  function draw(list, form, ui) {
    const { make, icon, showMessage } = window.BrightdeskFrame;
    const service = window.BrightdeskFormsService;
    if (!form.responses.length) {
      list.replaceChildren('No responses yet. Open Preview to fill in the form.');
      return;
    }
    const saveFile = file => {
      const button = make('button', { type: 'button', className: 'forms-file', title: `Save ${file.name}` }, [icon('page', 15), file.name]);
      button.addEventListener('click', () => window.BrightdeskFormsFiles.save(file).catch(error => showMessage(error.message)));
      return button;
    };

    /* ---------- the summary ---------- */
    function bars(rows) {
      const parts = rows.flatMap(({ name, part, words }) => {
        const line = make('i');
        line.style.setProperty('--part', `${part}%`);
        return [make('span', { text: name, title: name }), line, make('small', { text: words })];
      });
      return make('div', {}, parts);
    }
    function likert(question, statements, answered) {
      const head = make('tr', {}, [make('td'), ...question.options.map(text => make('th', { text }))]);
      const rows = statements.map(({ name, counts }) => {
        const cells = counts.map(total => {
          const part = answered ? Math.round((total / answered) * 100) : 0;
          const cell = make('td', {
            text: `${part}%`,
            title: `${total} of ${answered}`
          });
          cell.style.setProperty('--part', `${part}%`);
          return cell;
        });
        return make('tr', {}, [make('th', { text: name }), ...cells]);
      });
      return make('div', { className: 'forms-likert is-counted' }, [make('table', {}, [make('thead', {}, [head]), make('tbody', {}, rows)])]);
    }
    // Which chart it is, and a button to keep it as a picture.
    function chart(question, result) {
      const view = window.BrightdeskFormsChartView;
      const tools = make('footer');
      const kinds = window.BrightdeskFormsCharts.kindsFor(question);
      if (kinds.length) {
        const pick = make(
          'select',
          {},
          kinds.map(([value, text]) => make('option', { value, text }))
        );
        pick.value = window.BrightdeskFormsCharts.kindOf(question);
        pick.setAttribute('aria-label', `Chart for ${question.label}`);
        pick.addEventListener('change', () => {
          ui.change((api, current) => api.updateQuestion(current, question.id, { chart: pick.value }));
          list.querySelector(`[data-chart="${CSS.escape(question.id)}"] select`)?.focus();
        });
        tools.append(pick);
      }
      const keep = make('button', { type: 'button', className: 'forms-press', title: 'Save chart as a picture' }, [icon('save', 16)]);
      keep.setAttribute('aria-label', `Save the chart of ${question.label} as a picture`);
      keep.addEventListener('click', () =>
        view.save(question, result, window.BrightdeskFormsThemes.coloursOf(form.theme).accent).then(
          () => showMessage('Chart saved as a picture'),
          () => showMessage('The chart could not be saved as a picture.')
        )
      );
      tools.append(keep);
      const figure = make('figure', { className: 'forms-chart' }, [view.draw(question, result), tools]);
      figure.dataset.chart = question.id;
      return figure;
    }
    function summary(question) {
      const result = service.summarise(form, question.id);
      const { answered, average, counts, statements, order } = result;
      const words = [`${answered} ${answered === 1 ? 'answer' : 'answers'}`];
      if (average !== null) words.push(`average ${average.toLocaleString(undefined, { maximumFractionDigits: 1 })} of ${question.levels}`);
      const box = make('section', { className: 'forms-summary' }, [
        make('h3', {
          text: `${service.numberOf(form, question.id)}. ${question.label}`
        }),
        make('p', { text: words.join(', ') })
      ]);
      if (counts.length && answered) box.append(chart(question, result));
      if (['short-text', 'long-text'].includes(question.type)) {
        const said = window.BrightdeskFormsCloud.count(form.responses.map(response => response.answers[question.id]));
        if (said.length) box.append(chart(question, { ...result, counts: said }));
      }
      if (statements) box.append(likert(question, statements, answered));
      if (order?.length) {
        // The longer the bar, the nearer the top people put it.
        const most = question.options.length;
        box.append(
          bars(
            order.map(({ name, average: at }, index) => ({
              name: `${index + 1}. ${name}`,
              part: Math.round(((most - at + 1) / most) * 100),
              words: `place ${number(at)}`
            }))
          )
        );
      }
      if (question.type === 'file')
        box.append(
          make(
            'div',
            { className: 'forms-file-list' },
            form.responses.flatMap(response => (response.answers[question.id] || []).map(saveFile))
          )
        );
      return box;
    }
    // How long people took, when that is known.
    function timeSummary() {
      const timed = form.responses.filter(response => response.seconds);
      if (!timed.length) return [];
      const words = [`Average ${time(timed.reduce((sum, response) => sum + response.seconds, 0) / timed.length)} minutes`];
      const late = timed.filter(response => response.isLate).length;
      if (late) words.push(`${late} sent when the time was up`);
      return [make('section', { className: 'forms-summary' }, [make('h3', { text: 'Time to fill in' }), make('p', { text: words.join(', ') })])];
    }
    function quizSummary() {
      const marks = form.responses.map(response => service.markOf(form, response));
      const waiting = marks.filter(mark => mark.waiting).length;
      const done = marks.filter(mark => mark.of);
      if (!done.length) return [];
      const average = done.reduce((sum, mark) => sum + mark.got / mark.of, 0) / done.length;
      const words = [
        `Average ${Math.round(average * 100)}%`,
        `highest ${number(Math.max(...done.map(mark => mark.got)))} points`,
        `lowest ${number(Math.min(...done.map(mark => mark.got)))} points`
      ];
      if (waiting) words.push(`${waiting} still to be marked`);
      return [make('section', { className: 'forms-summary' }, [make('h3', { text: 'Quiz marks' }), make('p', { text: words.join(', ') })])];
    }

    /* ---------- each person's answers ---------- */
    function person(response, index) {
      const marks = form.quiz ? service.markOf(form, response) : null;
      const when = new Date(response.submittedAt).toLocaleString();
      const card = make('article', { className: 'forms-response-card' }, [
        make('b', {
          text: `Response ${index + 1} · ${when}${marks?.of ? ` · ${number(marks.got)} of ${number(marks.of)} points` : ''}${response.seconds ? ` · ${time(response.seconds)} minutes` : ''}${response.isLate ? ' · time was up' : ''}${response.language ? ` · ${window.BrightdeskFormsPhrases.nameOf(response.language)}` : ''}`
        })
      ]);
      for (const question of service.asked(form)) {
        const answer = response.answers[question.id];
        const isFile = question.type === 'file' && answer?.length;
        const asked = /[?!.:]$/.test(question.label) ? question.label : `${question.label}:`;
        const line = make('p', { text: `${asked} ${isFile ? '' : service.answerText(question, answer) || '—'}` });
        if (isFile) line.append(...answer.map(saveFile));
        const mark = marks?.lines.find(item => item.id === question.id);
        if (mark) {
          const box = make('input', {
            type: 'number',
            min: 0,
            max: mark.of,
            step: 'any',
            value: mark.got ?? '',
            placeholder: 'Mark'
          });
          box.setAttribute('aria-label', `Points for ${question.label} in response ${index + 1}`);
          box.addEventListener('change', () => {
            if (box.value === '' || !ui.change((api, current) => api.setMark(current, response.id, question.id, box.value))) box.value = mark.got ?? '';
          });
          line.append(
            make(
              'span',
              {
                className: `forms-mark${mark.got === null ? ' is-waiting' : ''}`
              },
              [box, ` of ${number(mark.of)}`]
            )
          );
        }
        card.append(line);
      }
      const remove = make('button', {
        type: 'button',
        className: 'forms-delete-button',
        text: 'Delete response'
      });
      remove.addEventListener('click', () => {
        if (window.confirm('Delete this response?')) ui.change((api, current) => api.deleteResponse(current, response.id));
      });
      card.append(remove);
      return card;
    }

    list.replaceChildren(...(form.quiz ? quizSummary() : []), ...timeSummary(), ...service.asked(form).map(summary), ...form.responses.map(person));
  }

  // For a spreadsheet: when it was sent, every answer, the points of a quiz and the time it took.
  function table(form) {
    const service = window.BrightdeskFormsService;
    const marks = form.quiz ? form.responses.map(response => service.markOf(form, response)) : null;
    const isTimed = form.responses.some(response => response.seconds);
    const isSpoken = form.responses.some(response => response.language);
    const spoken = response => window.BrightdeskFormsPhrases.nameOf(response.language || form.language || 'en');
    return [
      ['Sent', ...service.columnsOf(form), ...(marks ? ['Points', 'Out of'] : []), ...(isTimed ? ['Seconds'] : []), ...(isSpoken ? ['Language'] : [])],
      ...form.responses.map((response, index) => [
        new Date(response.submittedAt).toLocaleString(),
        ...service.rowOf(form, response),
        ...(marks ? [marks[index].got, marks[index].of] : []),
        ...(isTimed ? [response.seconds ?? ''] : []),
        ...(isSpoken ? [spoken(response)] : [])
      ])
    ];
  }

  return Object.freeze({ draw, table });
})();
