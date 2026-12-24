// The settings of a form, the languages it is offered in, and making a form from a Word file.
window.BrightdeskFormsOptions = (() => {
  'use strict';

  const { make, dialog, showMessage } = window.BrightdeskFrame;
  const phrases = window.BrightdeskFormsPhrases;
  const service = window.BrightdeskFormsService;

  // Tries a change first, so that what is wrong is said in the window itself.
  function attempt(ui, action) {
    try {
      action(service, ui.current());
    } catch (error) {
      return error.message;
    }
    return ui.change(action) ? undefined : 'This could not be saved.';
  }

  /* ---------- settings ---------- */
  function openSettings(ui) {
    const form = ui.current();
    const tick = (caption, about, isOn) => {
      const box = make('input', { type: 'checkbox', checked: isOn });
      const row = make('label', { className: 'forms-tick' }, [box, make('span', {}, [caption, make('small', { text: about })])]);
      return [box, row];
    };
    const [shuffle, shuffleRow] = tick(
      'Shuffle the questions',
      'Everybody gets them in another order, inside each section. Not used together with branching.',
      form.shuffle === true
    );
    const [progress, progressRow] = tick('Show a progress bar', 'People see how much of the form is done.', form.progress === true);
    const time = (caption, value) => {
      const box = make('input', { type: 'datetime-local', value: value || '' });
      return [box, make('label', {}, [caption, box])];
    };
    const [opens, opensRow] = time('Opens', form.opens);
    const [closes, closesRow] = time('Closes', form.closes);
    const thanks = make('textarea', {
      rows: 3,
      maxLength: 2000,
      value: form.thanks || '',
      placeholder: phrases.phrase(form.language || 'en', 'thanks')
    });
    const box = dialog({
      title: 'Form settings',
      content: [
        shuffleRow,
        progressRow,
        make('div', { className: 'forms-times' }, [opensRow, closesRow]),
        make('small', {
          text: 'Leave a date empty to keep the form open. Times follow the clock of this computer.'
        }),
        make('label', {}, ['Thank-you message', thanks])
      ],
      action: 'Save',
      onAction: () => {
        // A date that is only half filled in looks empty, so it is asked for instead of being lost.
        if (opens.validity.badInput || closes.validity.badInput) return 'Fill in the whole date and time, or leave it empty.';
        const patch = {
          shuffle: shuffle.checked,
          progress: progress.checked,
          opens: opens.value,
          closes: closes.value,
          thanks: thanks.value
        };
        return attempt(ui, (api, now) => api.updateForm(now, patch));
      }
    });
    box.classList.add('forms-settings');
    shuffle.focus();
  }

  /* ---------- languages ---------- */
  function openLanguages(ui) {
    const form = ui.current();
    const lines = service.linesToTranslate(form);
    const chosen = new Set(form.languages || []);
    const edits = new Map();
    const textOf = (code, key) => edits.get(code)?.get(key) ?? form.words?.[code]?.[key] ?? '';
    const options = () => phrases.LANGUAGES.map(([value, text]) => make('option', { value, text }));
    const base = make('select', {}, options());
    base.value = form.language || 'en';
    const pick = make('select');
    const offered = make('input', { type: 'checkbox' });
    const table = make('div', { className: 'forms-translate' });
    const state = make('small');
    state.setAttribute('role', 'status');
    let code = form.languages?.[0] || '';

    function drawPick() {
      const items = phrases.LANGUAGES.filter(([id]) => id !== base.value).map(([value, name]) => {
        const done = lines.filter(line => textOf(value, line.key).trim()).length;
        return make('option', {
          value,
          text: chosen.has(value) ? `${name} (${done} of ${lines.length})` : name
        });
      });
      if (code === base.value) code = '';
      pick.replaceChildren(make('option', { value: '', text: 'Choose a language' }), ...items);
      pick.value = code;
      offered.checked = chosen.has(code);
      offered.disabled = !code;
      const names = [...chosen].filter(id => id !== base.value).map(phrases.nameOf);
      state.textContent = names.length ? `Offered in ${[phrases.nameOf(base.value), ...names].join(', ')}.` : `Offered in ${phrases.nameOf(base.value)} only.`;
    }
    function drawTable() {
      if (!code) {
        table.replaceChildren(
          make('p', {
            text: 'Choose a language to write the words of the form in it. Buttons and messages are ready already.'
          })
        );
        return;
      }
      const rows = lines.map(({ key, text, about }) => {
        const isLong = text.length > 70 || text.includes('\n');
        const box = make(isLong ? 'textarea' : 'input', {
          value: textOf(code, key),
          ...(isLong ? { rows: 3 } : { type: 'text' })
        });
        box.lang = code;
        box.dir = phrases.directionOf(code);
        box.setAttribute('aria-label', `${about}: ${text}`);
        box.addEventListener('input', () => {
          if (!edits.has(code)) edits.set(code, new Map());
          edits.get(code).set(key, box.value);
          if (box.value.trim()) chosen.add(code);
          drawPick();
        });
        return make('label', {}, [make('span', {}, [make('small', { text: about }), text]), box]);
      });
      table.replaceChildren(...rows);
    }
    base.addEventListener('change', () => {
      drawPick();
      drawTable();
    });
    pick.addEventListener('change', () => {
      code = pick.value;
      drawPick();
      drawTable();
    });
    offered.addEventListener('change', () => {
      if (offered.checked) chosen.add(code);
      else chosen.delete(code);
      drawPick();
    });
    const box = dialog({
      title: 'Languages',
      content: [
        make('div', { className: 'forms-times' }, [make('label', {}, ['The form is written in', base]), make('label', {}, ['Translate into', pick])]),
        make('label', { className: 'forms-tick' }, [offered, make('span', { text: 'People can choose this language' })]),
        table,
        state,
        make('small', {
          text: 'What is left empty is shown in the first language. Answers are counted together, whatever language people use.'
        })
      ],
      action: 'Save',
      onAction: () =>
        attempt(ui, (api, now) => {
          let next = api.updateForm(now, {
            language: base.value,
            languages: [...chosen]
          });
          for (const [id, words] of edits) if (next.languages?.includes(id)) for (const [key, value] of words) next = api.translate(next, id, key, value);
          return next;
        })
    });
    box.classList.add('forms-languages');
    drawPick();
    drawTable();
  }

  /* ---------- a form from a Word file ---------- */
  // `load` gives the file: the one chosen, or an imported template.
  async function fromWord(ui, done, load = () => window.brightdesk.openFile()) {
    let made = null;
    try {
      const file = await load();
      if (!file) return;
      if (file.kind !== 'pages' || typeof file.html !== 'string') throw new Error('Choose a Word file (.docx).');
      made = window.BrightdeskFormsWord.read(file.html);
      if (made.title === 'Form from a Word file' && file.title) made.title = String(file.title).slice(0, 160);
    } catch (error) {
      showMessage(error.message.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, ''));
      return;
    }
    const names = Object.fromEntries(window.BrightdeskFormsCards.KINDS.map(([id, , caption]) => [id, caption]));
    const title = make('input', {
      type: 'text',
      maxLength: 160,
      value: made.title
    });
    const count = made.questions.filter(question => question.type !== 'section').length;
    const rows = made.questions.map(question => {
      const box = make('input', { type: 'checkbox', checked: true });
      const about = [
        names[question.type],
        question.options && `${question.options.length} choices`,
        question.right && `right: ${question.right.join(', ')}`
      ].filter(Boolean);
      return [question, box, make('label', { className: 'forms-tick' }, [box, make('span', {}, [question.label, make('small', { text: about.join(' · ') })])])];
    });
    const box = dialog({
      title: 'Form from a Word file',
      content: [
        make('label', {}, ['Name', title]),
        make('p', {
          text: `${count} ${count === 1 ? 'question was' : 'questions were'} found. Leave out what you do not need. Everything can be changed afterwards.`
        }),
        make(
          'div',
          { className: 'forms-found' },
          rows.map(([, , row]) => row)
        )
      ],
      action: 'Create',
      onAction: () => {
        const questions = rows.filter(([, tick]) => tick.checked).map(([question]) => question);
        if (!questions.some(question => question.type !== 'section')) return 'Choose at least one question.';
        if (!title.value.trim()) return 'Give the form a name.';
        try {
          ui.add(
            window.BrightdeskFormsWord.build(service, {
              ...made,
              title: title.value,
              questions,
              isQuiz: questions.some(question => question.points)
            })
          );
        } catch (error) {
          return error.message;
        }
        done();
        return undefined;
      }
    });
    box.classList.add('forms-from-word');
    title.focus();
  }

  /* ---------- limits, in the card of a question ---------- */
  const NAMES = {
    number: 'Number',
    whole: 'Whole number',
    length: 'Length',
    date: 'Dates',
    picks: 'Number of choices'
  };
  // What a new limit starts with. A number needs no bounds to be a limit, the others do.
  const start = kind =>
    ({
      length: { kind, most: 200 },
      date: { kind, least: new Date().toLocaleDateString('en-CA') },
      picks: { kind, least: 1, most: 2 }
    })[kind] || { kind };
  function limits(question, named, set) {
    const kinds = service.LIMITS[question.type];
    if (!kinds) return [];
    const { limit } = question;
    const pick = named(
      'limit',
      'Limit',
      make(
        'select',
        {},
        [['', 'None'], ...kinds.map(kind => [kind, NAMES[kind]])].map(([value, text]) => make('option', { value, text }))
      )
    );
    pick.value = limit?.kind || '';
    pick.addEventListener('change', () => set({ limit: pick.value ? start(pick.value) : null }));
    const parts = [make('label', {}, ['Limit', pick])];
    if (!limit) return parts;
    for (const [part, caption] of [
      ['least', 'From'],
      ['most', 'To']
    ]) {
      const box = named(
        part,
        `${NAMES[limit.kind]}: ${caption.toLowerCase()}`,
        make('input', {
          type: limit.kind === 'date' ? 'date' : 'number',
          step: limit.kind === 'number' ? 'any' : 1,
          value: limit[part] ?? ''
        })
      );
      box.addEventListener('change', () => {
        if (!set({ limit: { ...limit, [part]: box.value } })) box.value = limit[part] ?? '';
      });
      parts.push(make('label', {}, [caption, box]));
    }
    return parts;
  }

  return Object.freeze({ openSettings, openLanguages, fromWord, limits });
})();
