// Filling in a form: one page at a time, with only the questions that the answers lead to.
window.BrightdeskFormsPlayer = (() => {
  'use strict';

  let formId = null;
  let answers = {};
  let place = 0;
  // After a quiz is sent its marks are shown: the id of that response.
  let marked = null;
  // When the first answer was given or Start was pressed, and how many minutes there are.
  let startedAt = 0;
  let allowed = 0;
  let ticking = 0;
  // The language people chose, the order of shuffled questions for this person, and the page after sending.
  let language = '';
  let seed = crypto.randomUUID();
  let isThanked = false;

  const clock = milliseconds => {
    const seconds = Math.ceil(milliseconds / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const timeLeft = () => Math.max(0, startedAt + allowed * 60000 - Date.now());

  function reset(id = null) {
    clearInterval(ticking);
    startedAt = 0;
    allowed = 0;
    formId = id;
    answers = {};
    place = 0;
    marked = null;
    isThanked = false;
    seed = crypto.randomUUID();
  }

  function draw(sheet, form, ui) {
    const { make, icon, showMessage } = window.BrightdeskFrame;
    const service = window.BrightdeskFormsService;
    const phrases = window.BrightdeskFormsPhrases;
    if (formId !== form.id) {
      reset(form.id);
      language = '';
    }
    if (!form.languages?.includes(language)) language = '';
    const code = language || form.language || 'en';
    const words = service.wordsIn(form, language);
    const phrase = (key, values) => phrases.phrase(code, key, values);
    const said = (question, option) => words.of(question, 'options', option);
    sheet.lang = code;
    sheet.dir = phrases.directionOf(code);
    const mixed = (question, part) => (question.shuffle ? service.shuffled(question[part], `${seed} ${question.id}`) : question[part]);
    const pages = () => service.pagesFor(form, answers, seed);
    sheet.noValidate = true;
    const again = () => draw(sheet, ui.current(), ui);
    const button = (text, className, action) => {
      const part = make('button', {
        type: action ? 'button' : 'submit',
        className,
        text
      });
      if (action) part.addEventListener('click', action);
      return part;
    };

    /* ---------- one answer ---------- */
    const shape = () => JSON.stringify(pages().map(page => page.questions.map(question => question.id)));
    // Shuffled questions are numbered in the order this person sees them.
    const numberOf = question =>
      form.shuffle && !form.branching
        ? pages()
            .flatMap(page => page.questions)
            .findIndex(other => other.id === question.id) + 1
        : service.numberOf(form, question.id);
    function put(question, value) {
      startedAt ||= Date.now();
      const before = shape();
      answers[question.id] = value;
      sheet.querySelector(`[data-question="${CSS.escape(question.id)}"] .forms-wrong`)?.remove();
      showProgress();
      if (shape() === before) return;
      // Another answer can lead to other questions, so the page is drawn again with the same box in use.
      const { name, value: chosen } = document.activeElement;
      again();
      [...sheet.querySelectorAll('input')].find(input => input.name === name && input.value === chosen)?.focus();
    }
    function choices(question, type) {
      const value = answers[question.id];
      const isOn = option => (type === 'radio' ? value === option : (value || []).includes(option));
      const rows = mixed(question, 'options').map(option => {
        const box = make('input', {
          type,
          name: question.id,
          value: option,
          checked: isOn(option)
        });
        box.addEventListener('change', () => {
          if (type === 'radio') return put(question, option);
          const others = (answers[question.id] || []).filter(other => other !== option);
          return put(question, box.checked ? [...others, option] : others);
        });
        return make('label', {}, [box, said(question, option)]);
      });
      return make('div', { className: 'forms-choice-group' }, rows);
    }
    function stars(question) {
      const rows = Array.from({ length: question.levels }, (_, index) => {
        const value = String(index + 1);
        const box = make('input', {
          type: 'radio',
          name: question.id,
          value,
          checked: answers[question.id] === value
        });
        box.setAttribute('aria-label', `${value} of ${question.levels}`);
        box.addEventListener('change', () => put(question, value));
        const star = make('span', { text: '★' });
        star.setAttribute('aria-hidden', 'true');
        return make('label', {}, [box, star]);
      });
      return make('div', { className: 'forms-stars' }, rows);
    }
    function scores(question) {
      const rows = service.SCORES.map(value => {
        const box = make('input', { type: 'radio', name: question.id, value, checked: answers[question.id] === value });
        box.setAttribute('aria-label', value === '0' ? `0, ${words.of(question, 'low')}` : value === '10' ? `10, ${words.of(question, 'high')}` : value);
        box.addEventListener('change', () => put(question, value));
        return make('label', {}, [box, value]);
      });
      return make('div', { className: 'forms-score' }, [
        make('div', { className: 'forms-scores' }, rows),
        make('div', { className: 'forms-score-ends' }, [make('span', { text: words.of(question, 'low') }), make('span', { text: words.of(question, 'high') })])
      ]);
    }
    function ranking(question) {
      const order = answers[question.id]?.length ? answers[question.id] : mixed(question, 'options');
      const isPut = Boolean(answers[question.id]?.length);
      const move = (from, to) => {
        if (to < 0 || to >= order.length) return;
        const next = [...order];
        const [name] = next.splice(from, 1);
        next.splice(to, 0, name);
        put(question, next);
        again();
        const line = [...sheet.querySelectorAll(`[data-question="${CSS.escape(question.id)}"] li`)][to];
        (line.querySelector(`button[data-by="${to < from ? -1 : 1}"]:not(:disabled)`) || line.querySelector('button:not(:disabled)')).focus();
      };
      const lines = order.map((name, index) => {
        const arrow = (caption, drawing, by) => {
          const part = make(
            'button',
            {
              type: 'button',
              className: 'forms-press',
              title: caption,
              disabled: !order[index + by]
            },
            [icon(drawing, 16)]
          );
          part.dataset.by = by;
          part.setAttribute('aria-label', `${caption}: ${name}`);
          part.addEventListener('click', () => move(index, index + by));
          return part;
        };
        const line = make('li', { draggable: true }, [
          make('b', { text: isPut ? String(index + 1) : '–' }),
          make('span', { text: said(question, name) }),
          arrow('Move up', 'up', -1),
          arrow('Move down', 'down', 1)
        ]);
        line.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', `${question.id}:${index}`));
        line.addEventListener('dragover', event => event.preventDefault());
        line.addEventListener('drop', event => {
          event.preventDefault();
          const [id, from] = event.dataTransfer.getData('text/plain').split(':');
          if (id === question.id) move(Number(from), index);
        });
        return line;
      });
      const parts = [make('ol', { className: 'forms-ranking' }, lines)];
      if (!isPut) {
        parts.push(
          button('Use this order', 'secondary', () => {
            put(question, [...order]);
            again();
          })
        );
      }
      return make('div', {}, parts);
    }
    function likert(question) {
      const head = make('tr', {}, [make('td'), ...question.options.map(option => make('th', { text: said(question, option) }))]);
      const rows = mixed(question, 'statements').map((statement, index) => {
        const name = `${question.id}-${index}`;
        const cells = question.options.map(option => {
          const box = make('input', {
            type: 'radio',
            name,
            value: option,
            checked: answers[question.id]?.[statement] === option
          });
          box.setAttribute('aria-label', `${words.of(question, 'statements', statement)}: ${said(question, option)}`);
          box.addEventListener('change', () => put(question, { ...answers[question.id], [statement]: option }));
          return make('td', {}, [box]);
        });
        return make('tr', {}, [make('th', { text: words.of(question, 'statements', statement) }), ...cells]);
      });
      return make('div', { className: 'forms-likert' }, [make('table', {}, [make('thead', {}, [head]), make('tbody', {}, rows)])]);
    }
    function files(question) {
      const given = answers[question.id] || [];
      const box = make('input', { type: 'file', multiple: question.most > 1 });
      box.setAttribute('aria-label', question.label);
      box.addEventListener('change', async () => {
        const chosen = [...box.files];
        const waiting = chosen.map(({ name, size, type }) => ({
          id: '',
          name,
          size,
          type
        }));
        try {
          service.checkAnswer({ ...question, required: false }, [...given, ...waiting]);
          const kept = await Promise.all(chosen.map(window.BrightdeskFormsFiles.keep));
          startedAt ||= Date.now();
          answers[question.id] = [...given, ...kept];
        } catch (error) {
          showMessage(error.message);
        }
        again();
      });
      const list = given.map(file => {
        const remove = make('button', { type: 'button', className: 'forms-press', title: 'Take out' }, [icon('close', 15)]);
        remove.setAttribute('aria-label', `Take out ${file.name}`);
        remove.addEventListener('click', () => {
          answers[question.id] = given.filter(other => other.id !== file.id);
          again();
        });
        return make('li', {}, [icon('page', 16), make('span', { text: file.name }), remove]);
      });
      const note = make('small', {
        text: `Up to ${question.most} ${question.most === 1 ? 'file' : 'files'}, ${question.megabytes} MB each. Files stay on this device.`
      });
      return make('div', { className: 'forms-files' }, [make('ul', {}, list), ...(given.length < question.most ? [box] : []), note]);
    }
    function written(question) {
      const isLong = question.type === 'long-text';
      const box = make(isLong ? 'textarea' : 'input', {
        value: answers[question.id] || '',
        name: question.id,
        placeholder: question.type === 'date' ? '' : phrase('answer')
      });
      if (isLong) box.rows = 4;
      else box.type = question.type === 'date' ? 'date' : 'text';
      if (question.type === 'date' && question.limit) Object.assign(box, { min: question.limit.least ?? '', max: question.limit.most ?? '' });
      box.setAttribute('aria-label', words.of(question, 'label'));
      box.addEventListener('input', () => put(question, box.value));
      return box;
    }
    const ANSWERS = {
      choice: question => choices(question, 'radio'),
      'multi-choice': question => choices(question, 'checkbox'),
      rating: stars,
      nps: scores,
      ranking,
      likert,
      file: files
    };

    function drawQuestion(question) {
      const heading = make('span', {
        className: 'forms-asked',
        text: `${numberOf(question)}. ${words.of(question, 'label')}${question.required ? ' *' : ''}`
      });
      if (form.quiz && question.points)
        heading.append(
          make('small', {
            text: ` (${question.points} ${question.points === 1 ? 'point' : 'points'})`
          })
        );
      const field = make('div', { className: 'forms-preview-field' }, [heading]);
      field.dataset.question = question.id;
      field.setAttribute('role', 'group');
      field.setAttribute('aria-label', words.of(question, 'label'));
      if (question.hint) field.append(make('small', { text: words.of(question, 'hint') }));
      if (question.picture) field.append(window.BrightdeskFormsPictures.image(question.picture));
      field.append((ANSWERS[question.type] || written)(question));
      return field;
    }

    /* ---------- pages ---------- */
    function check(page) {
      sheet.querySelectorAll('.forms-wrong').forEach(old => old.remove());
      let first = null;
      for (const question of page.questions) {
        try {
          service.checkAnswer(question, answers[question.id]);
        } catch (error) {
          const field = sheet.querySelector(`[data-question="${CSS.escape(question.id)}"]`);
          const wrong = make('p', {
            className: 'forms-wrong',
            text: phrases.problem(code, error)
          });
          wrong.setAttribute('role', 'alert');
          field.append(wrong);
          first ||= field;
        }
      }
      first?.querySelector('input, textarea, button')?.focus();
      return !first;
    }
    function drawProgress() {
      const bar = make('div', { className: 'forms-progress' }, [make('i'), make('span')]);
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      return bar;
    }
    function showProgress() {
      const bar = sheet.querySelector('.forms-progress');
      if (!bar) return;
      const part = service.progressOf(form, answers);
      const text = phrase('progress', { part });
      bar.style.setProperty('--part', `${part}%`);
      bar.setAttribute('aria-valuenow', String(part));
      bar.setAttribute('aria-valuetext', text);
      bar.querySelector('span').textContent = text;
    }
    // Only there when the form is offered in more than one language.
    function drawLanguages() {
      if (!form.languages) return [];
      const choices = [['', phrases.nameOf(form.language || 'en')], ...form.languages.map(id => [id, phrases.nameOf(id)])];
      const pick = make(
        'select',
        {},
        choices.map(([value, text]) => make('option', { value, text }))
      );
      pick.value = language;
      pick.addEventListener('change', () => {
        language = pick.value;
        again();
        sheet.querySelector('.forms-language select')?.focus();
      });
      return [make('label', { className: 'forms-language' }, [icon('language', 16), phrase('language'), pick])];
    }
    function drawThanks() {
      const isOwn = Boolean(form.thanks);
      sheet.replaceChildren(
        ...drawLanguages(),
        make('h3', { className: 'forms-play-title', text: words.form('title') }),
        make('p', { className: 'forms-thanks', text: isOwn ? words.form('thanks') : phrase('thanks') }),
        make('div', { className: 'forms-pages' }, [
          button(phrase('again'), 'secondary', () => {
            reset(form.id);
            again();
          }),
          button('See all responses', 'primary', () => ui.openTab('responses'))
        ])
      );
    }
    function drawShut(state) {
      const when = state === 'early' ? new Date(form.opens).toLocaleString(code, { dateStyle: 'full', timeStyle: 'short' }) : '';
      sheet.replaceChildren(
        ...drawLanguages(),
        make('h3', { className: 'forms-play-title', text: words.form('title') }),
        make('p', { className: 'forms-thanks', text: phrase(state, { when }) }),
        make('small', { text: 'You can change the dates in Settings.' })
      );
    }
    const go = to => {
      place = to;
      again();
      sheet.closest('.forms-main').scrollTo(0, 0);
    };

    /* ---------- sending, and the time ---------- */
    function send(isLate = false) {
      const isOpen = sheet.offsetParent !== null;
      const now = ui.current();
      // Nobody is filling it in: the time ran out behind another part of the window.
      if (isLate && !isOpen && !Object.keys(answers).length) {
        reset(form.id);
        return;
      }
      const isFine = question => {
        try {
          service.checkAnswer({ ...question, required: false }, answers[question.id]);
          return true;
        } catch {
          return false;
        }
      };
      const given = isLate
        ? Object.fromEntries(
            now.questions.filter(question => question.type !== 'section' && isFine(question)).map(question => [question.id, answers[question.id]])
          )
        : answers;
      const spent = startedAt ? (Date.now() - startedAt) / 1000 : 0;
      const seconds = allowed ? Math.min(spent, allowed * 60) : spent;
      const id = crypto.randomUUID();
      clearInterval(ticking);
      const isSent = ui.change((api, current) => api.submitResponse(current, given, { id, isLate, seconds, language }));
      if (!isSent && !isLate) {
        again();
        return;
      }
      reset(form.id);
      if (isOpen && now.quiz && isSent) {
        marked = id;
        go(0);
      } else if (isOpen && isSent) {
        isThanked = true;
        go(0);
      } else if (isOpen) ui.openTab('preview');
      showMessage(isLate ? 'The time is up. The answers were sent.' : 'Response saved on this device');
    }
    function tick() {
      if (ui.current()?.id !== formId) {
        reset();
        return;
      }
      const left = timeLeft();
      const box = sheet.querySelector('.forms-clock');
      if (box) {
        box.querySelector('b').textContent = clock(left);
        // Said aloud once, when one minute is left.
        if (left <= 60000 && !box.classList.contains('is-short')) {
          box.classList.add('is-short');
          box.querySelector('span').textContent = 'Less than a minute left';
        }
      }
      if (!left) send(true);
    }
    function drawClock() {
      const left = timeLeft();
      const isShort = left <= 60000;
      const say = make('span', { text: isShort ? 'Less than a minute left' : 'Time left' });
      say.setAttribute('role', 'status');
      const time = make('b', { text: clock(left) });
      time.setAttribute('role', 'timer');
      clearInterval(ticking);
      ticking = setInterval(tick, 250);
      return make('div', { className: `forms-clock${isShort ? ' is-short' : ''}` }, [icon('clock', 17), say, time]);
    }
    function drawStart() {
      const minutes = `${form.minutes} ${form.minutes === 1 ? 'minute' : 'minutes'}`;
      const start = button('Start', 'primary', () => {
        allowed = form.minutes;
        startedAt = Date.now();
        go(0);
        sheet.querySelector('.forms-preview-field :is(input, textarea, button)')?.focus();
      });
      sheet.replaceChildren(
        ...drawLanguages(),
        make('h3', { className: 'forms-play-title', text: words.form('title') }),
        ...(form.description ? [make('p', { text: words.form('description') })] : []),
        make('div', { className: 'forms-clock' }, [
          icon('clock', 17),
          make('span', { text: `You have ${minutes}. The time begins when you press Start, and your answers are sent when it is up.` })
        ]),
        start
      );
    }

    /* ---------- marks after a quiz ---------- */
    // What was chosen, in the language of the person.
    function answerWords(question, answer) {
      const isChosen = ['choice', 'multi-choice'].includes(question.type);
      return isChosen
        ? [answer ?? []]
            .flat()
            .map(option => said(question, option))
            .join(', ')
        : service.answerText(question, answer);
    }
    function drawMarks(response) {
      const { lines, got, of, waiting } = service.markOf(form, response);
      const number = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
      const parts = [
        ...(form.thanks ? [make('p', { className: 'forms-thanks', text: words.form('thanks') })] : []),
        make('h3', { text: phrase('points', { got: number(got), of: number(of) }) })
      ];
      if (waiting)
        parts.push(
          make('p', {
            text: `${waiting} ${waiting === 1 ? 'answer has' : 'answers have'} to be read and marked by a person.`
          })
        );
      for (const line of lines) {
        const question = form.questions.find(item => item.id === line.id);
        const state = line.got === null ? 'is-waiting' : line.got === line.of ? 'is-right' : 'is-wrong';
        const box = make('div', { className: `forms-marked ${state}` }, [
          make('b', {
            text: `${service.numberOf(form, question.id)}. ${words.of(question, 'label')}`
          }),
          make('span', {
            text: line.got === null ? 'Waiting' : `${number(line.got)} of ${number(line.of)}`
          }),
          make('p', {
            text: phrase('yours', { answer: answerWords(question, response.answers[question.id]) || '–' })
          })
        ]);
        if (state === 'is-wrong' && question.right)
          box.append(
            make('p', {
              text: phrase('right', {
                answer: question.type === 'short-text' ? question.right.join(' / ') : question.right.map(option => said(question, option)).join(', ')
              })
            })
          );
        const about = service.feedbackFor(question, response.answers[question.id]);
        for (const [option] of about) {
          const text = words.of(question, 'feedback', option);
          box.append(make('p', { className: 'forms-said', text: about.length > 1 ? `${said(question, option)}: ${text}` : text }));
        }
        if (question.note) box.append(make('p', { text: words.of(question, 'note') }));
        parts.push(box);
      }
      parts.push(
        make('div', { className: 'forms-pages' }, [
          button(phrase('again'), 'secondary', () => {
            reset(form.id);
            again();
          }),
          button('See all responses', 'primary', () => ui.openTab('responses'))
        ])
      );
      sheet.replaceChildren(...parts);
    }

    const response = marked && form.responses.find(item => item.id === marked);
    if (response) {
      drawMarks(response);
      return;
    }
    if (!service.asked(form).length) {
      sheet.replaceChildren('Add a question before previewing this form.');
      return;
    }
    if (isThanked) {
      drawThanks();
      return;
    }
    const state = service.stateOf(form);
    if (state !== 'open') {
      drawShut(state);
      return;
    }
    if (form.minutes && !allowed) {
      drawStart();
      return;
    }
    const all = pages();
    place = Math.min(place, all.length - 1);
    const page = all[place];
    const isLast = place === all.length - 1;
    const parts = [...(allowed ? [drawClock()] : []), ...drawLanguages(), ...(form.progress ? [drawProgress()] : [])];
    if (place === 0)
      parts.push(
        make('h3', { className: 'forms-play-title', text: words.form('title') }),
        ...(form.description ? [make('p', { text: words.form('description') })] : [])
      );
    if (page.section)
      parts.push(make('h3', { text: words.of(page.section, 'label') }), ...(page.section.hint ? [make('p', { text: words.of(page.section, 'hint') })] : []));
    parts.push(...page.questions.map(drawQuestion));
    const steps = make('div', { className: 'forms-pages' });
    if (place > 0) steps.append(button(phrase('back'), 'secondary', () => go(place - 1)));
    steps.append(button(phrase(isLast ? 'submit' : 'next'), 'primary'));
    if (all.length > 1) steps.append(make('span', { text: phrase('page', { at: place + 1, of: all.length }) }));
    parts.push(steps);
    sheet.replaceChildren(...parts);
    showProgress();
    sheet.onsubmit = event => {
      event.preventDefault();
      if (!check(page)) return;
      if (!isLast) {
        go(place + 1);
        return;
      }
      send();
    };
  }

  return Object.freeze({ draw, reset });
})();
