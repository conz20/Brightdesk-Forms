// The question cards: words, choices, branches, points and right answers, changed in place.
window.BrightdeskFormsCards = (() => {
  'use strict';

  const KINDS = [
    ['choice', 'ellipse', 'Choice'],
    ['short-text', 'textBox', 'Text'],
    ['long-text', 'list', 'Long text'],
    ['multi-choice', 'check', 'Multiple answers'],
    ['rating', 'star', 'Rating'],
    ['date', 'calendar', 'Date'],
    ['ranking', 'ranking', 'Ranking'],
    ['likert', 'grid', 'Likert'],
    ['file', 'attach', 'File'],
    ['section', 'section', 'Section'],
    // Last, so the number keys for the others stay the same.
    ['nps', 'score', 'Net Promoter Score']
  ];
  const START = {
    choice: { options: ['Option 1', 'Option 2'] },
    'multi-choice': { options: ['Option 1', 'Option 2'] },
    ranking: { options: ['Option 1', 'Option 2', 'Option 3'] },
    likert: {
      statements: ['Statement 1', 'Statement 2'],
      options: ['Strongly disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly agree']
    }
  };
  const startOf = type => structuredClone(START[type] || {});
  // The box to go to after the cards are drawn again.
  let wanted = null;

  function draw(list, form, ui) {
    const { make, icon } = window.BrightdeskFrame;
    const service = window.BrightdeskFormsService;
    const active = document.activeElement;
    if (!wanted && list.contains(active) && active.dataset.part)
      wanted = {
        id: active.closest('.forms-question-card').dataset.id,
        part: active.dataset.part
      };

    const now = id => ui.current().questions.find(question => question.id === id);
    const set = (id, patch) => ui.change((api, current) => api.updateQuestion(current, id, patch));
    const named = (part, caption, control) => {
      control.dataset.part = part;
      control.setAttribute('aria-label', caption);
      return control;
    };
    // Words are kept without drawing the cards again, so a click on the next button is never lost.
    function words(part, caption, value, keep, more = {}) {
      const box = named(part, caption, make('input', { type: 'text', value: value ?? '', ...more }));
      let before = box.value;
      box.addEventListener('change', () => {
        if (ui.quietly((api, current) => keep(api, current, box.value))) before = box.value;
        else box.value = before;
      });
      box.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        box.blur();
      });
      return box;
    }
    function pick(part, caption, choices, value, change) {
      const box = named(
        part,
        caption,
        make(
          'select',
          {},
          choices.map(([id, text]) => make('option', { value: id, text }))
        )
      );
      box.value = value;
      box.addEventListener('change', () => change(box.value));
      return box;
    }
    function press(part, caption, drawing, action, more = {}) {
      const button = named(part, caption, make('button', { type: 'button', title: caption, className: 'forms-press', ...more }, [icon(drawing, 16)]));
      button.addEventListener('click', action);
      return button;
    }

    /* ---------- branches ---------- */
    function targets(index) {
      const later = form.questions.slice(index + 1).map(question => {
        const number = question.type === 'section' ? 'Section' : `${service.numberOf(form, question.id)}.`;
        return [question.id, `${number} ${question.label}`];
      });
      return [['', 'Next question'], ...later, ['end', 'End of the form']];
    }
    function branch(part, caption, index, value, keep) {
      const choices = targets(index);
      const box = pick(part, caption, choices, choices.some(([id]) => id === value) ? value : '', keep);
      return make('label', { className: 'forms-go' }, ['Go to', box]);
    }

    /* ---------- choices and statements ---------- */
    function options(question, index, name, what) {
      const { id, type } = question;
      const canBeRight = form.quiz && question.points && ['choice', 'multi-choice'].includes(type) && name === 'options';
      const rows = question[name].map((option, place) => {
        const box = words(`${name}-${place}`, `${what} ${place + 1}`, option, (api, current, value) => api.renameOption(current, id, name, place, value), {
          className: 'forms-option-words'
        });
        const row = make('div', { className: 'forms-option' }, [
          make('i', {
            className: `is-${type === 'choice' ? 'round' : type === 'multi-choice' ? 'square' : 'plain'}`
          }),
          box
        ]);
        if (canBeRight) {
          const right = question.right || [];
          const is = right.includes(option);
          const turn = () => {
            const value = now(id)[name][place];
            const others = type === 'choice' ? [] : right.filter(other => other !== value);
            set(id, {
              right: is ? right.filter(other => other !== value) : [...others, value]
            });
          };
          const button = press(`right-${place}`, `Right answer: ${option}`, 'check', turn);
          button.setAttribute('aria-pressed', String(is));
          button.classList.add('forms-right');
          row.append(button);
        }
        if (form.branching && type === 'choice')
          row.append(
            branch(`go-${place}`, `After ${option}, go to`, index, question.go?.[option] || '', target =>
              set(id, {
                go: { ...now(id).go, [now(id).options[place]]: target }
              })
            )
          );
        if (canBeRight) {
          const said = question.feedback?.[option] || '';
          const box = words(
            `feedback-${place}`,
            `Feedback for ${option}`,
            said,
            (api, current, value) => {
              const { options: all, feedback } = current.questions.find(item => item.id === id);
              return api.updateQuestion(current, id, { feedback: { ...feedback, [all[place]]: value } });
            },
            { className: `forms-feedback${said ? ' is-filled' : ''}`, maxLength: 1000, placeholder: 'Feedback for people who choose this' }
          );
          row.append(box);
        }
        row.append(
          press(
            `remove-${name}-${place}`,
            `Remove ${what.toLowerCase()} ${place + 1}`,
            'close',
            () =>
              set(id, {
                [name]: now(id)[name].filter((_, other) => other !== place)
              }),
            {
              disabled: question[name].length <= (name === 'statements' ? 1 : 2)
            }
          )
        );
        return row;
      });
      const add = make('button', {
        type: 'button',
        className: 'forms-add-option',
        text: `Add ${what.toLowerCase()}`
      });
      add.dataset.part = `add-${name}`;
      add.addEventListener('click', () => {
        const all = now(id)[name];
        let number = all.length + 1;
        while (all.includes(`${what} ${number}`)) number += 1;
        wanted = { id, part: `${name}-${all.length}`, select: true };
        if (!set(id, { [name]: [...all, `${what} ${number}`] })) wanted = null;
      });
      return make('div', { className: 'forms-options' }, [...rows, add]);
    }

    /* ---------- a picture with the question ---------- */
    async function choosePicture({ id }) {
      const { choose } = window.BrightdeskFormsPictures;
      try {
        const picture = await choose();
        // Another form can be open by the time the picture is there.
        if (picture && now(id)) set(id, { picture: { ...picture, words: now(id).picture?.words } });
      } catch (error) {
        window.BrightdeskFrame.showMessage(error.message);
      }
    }
    function picture({ id, picture: kept }) {
      const about = words(
        'picture-words',
        'What the picture shows',
        kept.words,
        (api, current, value) => api.updateQuestion(current, id, { picture: { ...kept, words: value } }),
        {
          placeholder: 'Say what the picture shows, for people who cannot see it'
        }
      );
      const remove = press('no-picture', 'Remove picture', 'close', () => set(id, { picture: null }));
      return make('div', { className: 'forms-card-picture' }, [window.BrightdeskFormsPictures.image(kept), make('div', {}, [about, remove])]);
    }

    /* ---------- what is under the question ---------- */
    function answer(question, index) {
      const { id, type } = question;
      if (type === 'choice' || type === 'multi-choice' || type === 'ranking') return options(question, index, 'options', 'Option');
      if (type === 'likert')
        return make('div', { className: 'forms-two' }, [
          make('div', {}, [make('small', { text: 'Statements' }), options(question, index, 'statements', 'Statement')]),
          make('div', {}, [make('small', { text: 'Answers to choose from' }), options(question, index, 'options', 'Answer')])
        ]);
      if (type === 'rating')
        return make('div', { className: 'forms-answer' }, [
          make('div', {
            className: 'forms-rating-row',
            text: '☆'.repeat(question.levels)
          })
        ]);
      if (type === 'nps') {
        const end = (part, caption) =>
          words(part, caption, question[part], (api, current, value) => api.updateQuestion(current, id, { [part]: value }), {
            className: 'forms-option-words',
            maxLength: 60
          });
        return make('div', { className: 'forms-answer' }, [
          make(
            'div',
            { className: 'forms-scores' },
            service.SCORES.map(text => make('i', { text }))
          ),
          make('div', { className: 'forms-score-ends' }, [end('low', 'Words under 0'), end('high', 'Words under 10')])
        ]);
      }
      const say =
        {
          date: 'Please choose a date',
          file: 'People choose files here. They are kept on this device.'
        }[type] || 'Enter your answer';
      const parts = [make('em', { text: say })];
      if (form.quiz && question.points && type === 'short-text')
        parts.push(
          words(
            'right',
            'Right answers',
            (question.right || []).join('; '),
            (api, current, value) => api.updateQuestion(current, id, { right: value.split(';') }),
            {
              placeholder: 'Right answers, with ; between them'
            }
          )
        );
      return make('div', { className: 'forms-answer' }, parts);
    }

    function settings(question, index) {
      const { id, type } = question;
      const foot = make('div', { className: 'forms-foot' });
      const field = (caption, control) => foot.append(make('label', {}, [caption, control]));
      if (type !== 'section') {
        field(
          'Kind',
          pick(
            'type',
            'Question type',
            KINDS.filter(([kind]) => kind !== 'section').map(([kind, , caption]) => [kind, caption]),
            type,
            value =>
              set(id, {
                ...(now(id).options ? {} : startOf(value)),
                ...(value === 'likert' ? startOf(value) : {}),
                type: value
              })
          )
        );
        const required = named('required', 'Required', make('input', { type: 'checkbox', checked: question.required }));
        required.addEventListener('change', () => set(id, { required: required.checked }));
        foot.append(make('label', {}, [required, 'Required']));
        if (service.WITH_OPTIONS.has(type)) {
          const shuffle = named('shuffle', 'Shuffle', make('input', { type: 'checkbox', checked: question.shuffle === true }));
          shuffle.addEventListener('change', () => set(id, { shuffle: shuffle.checked }));
          foot.append(make('label', {}, [shuffle, type === 'likert' ? 'Shuffle statements' : 'Shuffle choices']));
        }
        foot.append(...window.BrightdeskFormsOptions.limits(question, named, patch => set(id, patch)));
      }
      const numbers = (from, to, words) => Array.from({ length: to - from + 1 }, (_, at) => [String(at + from), words(at + from)]);
      if (type === 'rating')
        field(
          'Levels',
          pick(
            'levels',
            'Levels',
            numbers(2, 10, number => `${number} stars`),
            String(question.levels),
            value => set(id, { levels: Number(value) })
          )
        );
      if (type === 'file') {
        field(
          'At most',
          pick(
            'most',
            'Most files',
            numbers(1, 10, number => `${number} ${number === 1 ? 'file' : 'files'}`),
            String(question.most),
            value => set(id, { most: Number(value) })
          )
        );
        field(
          'Size',
          pick(
            'megabytes',
            'Largest size',
            [1, 5, 10, 25].map(size => [String(size), `${size} MB each`]),
            String(question.megabytes),
            value => set(id, { megabytes: Number(value) })
          )
        );
      }
      if (form.quiz && type !== 'section') {
        const points = named(
          'points',
          'Points',
          make('input', {
            type: 'number',
            min: 0,
            max: 1000,
            value: question.points || '',
            placeholder: '0'
          })
        );
        points.addEventListener('change', () => set(id, { points: points.value }));
        field('Points', points);
        foot.append(
          words('note', 'Words shown with the marks', question.note, (api, current, value) => api.updateQuestion(current, id, { note: value }), {
            placeholder: 'Words shown with the marks'
          })
        );
      }
      if (form.branching && type !== 'choice') foot.append(branch('next', 'After this, go to', index, question.next || '', next => set(id, { next })));
      return foot;
    }

    function tools(question, index) {
      const { id, label } = question;
      const button = (caption, drawing, action, disabled = false) => {
        const part = press(caption, `${caption}: ${label}`, drawing, action, {
          disabled
        });
        part.title = caption;
        part.className = '';
        return part;
      };
      const step = (caption, drawing, by, off) => button(caption, drawing, () => ui.change((api, current) => api.moveQuestion(current, id, by)), off);
      const isSection = question.type === 'section';
      return make('div', { className: 'forms-tools' }, [
        ...(isSection ? [] : [button(question.picture ? 'Change picture' : 'Add picture', 'picture', () => void choosePicture(question))]),
        button('Copy question', 'duplicate', () => ui.change((api, current) => api.copyQuestion(current, id))),
        button('Delete question', 'trash', () => {
          const what = question.type === 'section' ? 'Delete this section heading? Its questions stay.' : 'Delete this question and its saved answers?';
          if (window.confirm(what)) ui.change((api, current) => api.deleteQuestion(current, id));
        }),
        step('Move up', 'up', -1, index === 0),
        step('Move down', 'down', 1, index === form.questions.length - 1)
      ]);
    }

    // The choices of a question's right-click menu: the same actions as its tools.
    function questionChoices(question, index) {
      const { id } = question;
      const step = by => () => ui.change((api, current) => api.moveQuestion(current, id, by));
      return [
        { caption: 'Copy question', run: () => ui.change((api, current) => api.copyQuestion(current, id)) },
        {
          caption: 'Delete question',
          run: () => {
            const what = question.type === 'section' ? 'Delete this section heading? Its questions stay.' : 'Delete this question and its saved answers?';
            if (window.confirm(what)) ui.change((api, current) => api.deleteQuestion(current, id));
          }
        },
        ...(index > 0 ? [{ caption: 'Move up', run: step(-1) }] : []),
        ...(index < form.questions.length - 1 ? [{ caption: 'Move down', run: step(1) }] : [])
      ];
    }

    function card(question, index) {
      const { id, type } = question;
      const isSection = type === 'section';
      const box = make('form', {
        className: `forms-question-card${isSection ? ' is-section' : ''}`
      });
      box.dataset.id = id;
      box.addEventListener('submit', event => event.preventDefault());
      box.questionChoices = () => questionChoices(question, index);
      // A text box keeps its own menu, with these choices added; the rest of the card opens them alone.
      box.addEventListener('contextmenu', event => {
        if (event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
        event.preventDefault();
        const point = { getBoundingClientRect: () => ({ left: event.clientX, bottom: event.clientY }) };
        window.BrightdeskFrame.menu(
          point,
          question.label || (isSection ? 'Section title' : 'Question'),
          box.questionChoices().map(({ caption, run }) => ({ caption, pick: run })),
          'forms-question-menu'
        );
      });
      const label = words(
        'label',
        isSection ? 'Section title' : 'Question text',
        question.label,
        (api, current, value) => {
          const next = api.updateQuestion(current, id, { label: value });
          // The lists of places to go to name this question too.
          const number = isSection ? 'Section' : `${api.numberOf(next, id)}.`;
          list.querySelectorAll(`option[value="${id}"]`).forEach(option => (option.textContent = `${number} ${value.trim()}`));
          return next;
        },
        {
          name: 'label',
          maxLength: 160,
          placeholder: isSection ? 'Section title' : 'Question'
        }
      );
      if (question.required) label.classList.add('is-required');
      const hint = words(
        'hint',
        isSection ? 'Section description' : 'Explanation',
        question.hint,
        (api, current, value) => api.updateQuestion(current, id, { hint: value }),
        {
          className: `forms-hint${question.hint ? ' is-filled' : ''}`,
          placeholder: isSection ? 'Describe this section' : 'Add an explanation'
        }
      );
      box.append(make('b', { text: isSection ? '' : `${service.numberOf(form, id)}.` }), label, hint);
      if (question.picture) box.append(picture(question));
      if (!isSection) box.append(answer(question, index));
      const foot = settings(question, index);
      if (foot.childElementCount) box.append(foot);
      box.append(tools(question, index));
      return box;
    }

    list.replaceChildren(...form.questions.map(card));
    if (wanted) {
      const { id, part, select } = wanted;
      wanted = null;
      const box = list.querySelector(`[data-id="${CSS.escape(id)}"] [data-part="${CSS.escape(part)}"]`);
      box?.focus();
      if (select) box?.select?.();
    }
  }

  // Adds a question and goes to its words, ready to type over.
  function add(ui, type) {
    const id = crypto.randomUUID();
    wanted = { id, part: 'label', select: true };
    const label = type === 'section' ? 'New section' : 'Question';
    if (!ui.change((api, form) => api.addQuestion(form, { type, label, ...startOf(type) }, { id }))) wanted = null;
  }

  return Object.freeze({ KINDS, draw, add });
})();
