// The separate Brightdesk Forms window: command row, forms, the form sheet on its coloured background, and responses.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { bar, make } = frame;
  const $ = id => document.getElementById(id);
  const ui = () => window.BrightdeskFormsUI;
  const KINDS = [
    ['choice', 'ellipse', 'Choice', 'Option 1, Option 2'],
    ['short-text', 'textBox', 'Text', ''],
    ['long-text', 'list', 'Long text', ''],
    ['multi-choice', 'check', 'Multiple answers', 'Option 1, Option 2'],
    ['rating', 'star', 'Rating', ''],
    ['date', 'calendar', 'Date', '']
  ];
  const STYLES = `
@media screen {
html.bd-forms .forms-question-card { position: relative; }
html.bd-forms .forms-tools { position: absolute; z-index: 2; top: -17px; right: 12px; display: none; background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 5px; box-shadow: 0 2px 7px rgba(0, 0, 0, .18); overflow: hidden; }
html.bd-forms .forms-question-card:is(:hover, :focus-within) .forms-tools { display: flex; }
html.bd-forms .forms-tools button { display: grid; place-items: center; width: 36px; height: 32px; min-height: 0; margin: 0; padding: 0; color: var(--bd-ink2); background: none; border: 0; border-radius: 0; font: inherit; font-size: 15px; cursor: pointer; }
html.bd-forms .forms-tools button:hover:not(:disabled) { background: var(--bd-tint); }
html.bd-forms .forms-tools button:disabled { opacity: .35; }
html.bd-forms .forms-rating-row { color: var(--bd-track); font-size: 25px; letter-spacing: 5px; line-height: 1; }
html.bd-forms .forms-question-card > .forms-levels { display: none; }
html.bd-forms .forms-question-card:focus-within > .forms-levels { display: flex; }
html.bd-forms .forms-levels select { width: auto; }
html.bd-forms .forms-stars { display: flex; flex-wrap: wrap; gap: 4px; }
html.bd-forms .forms-stars label { position: relative; margin: 0; color: var(--bd-track); font-size: 31px; line-height: 1; cursor: pointer; }
html.bd-forms .forms-stars input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
html.bd-forms .forms-stars label:has(input:checked), html.bd-forms .forms-stars label:has(~ label input:checked) { color: var(--bd-accent2); }
html.bd-forms .forms-stars label:has(input:focus-visible) { outline: 2px solid var(--bd-accent2); border-radius: 4px; }
html.bd-forms .forms-summary { margin: 0 0 14px; padding: 15px 18px 18px; border: 1px solid var(--bd-rule); border-radius: 6px; }
html.bd-forms .forms-summary h3 { margin: 0 0 3px; color: var(--bd-ink2); font-size: 15px; font-weight: 600; }
html.bd-forms .forms-summary p { margin: 0 0 12px; color: var(--bd-quiet); font-size: 12.5px; }
html.bd-forms .forms-summary div { display: grid; grid-template-columns: minmax(40px, max-content) 1fr 70px; align-items: center; gap: 9px 13px; font-size: 13px; }
html.bd-forms .forms-summary div > span { max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
html.bd-forms .forms-summary i { height: 18px; background: linear-gradient(var(--bd-fill), var(--bd-fill)) left / var(--part) 100% no-repeat var(--bd-bar); border-radius: 3px; }
html.bd-forms .forms-summary small { color: var(--bd-ink2); font-size: 12.5px; }
}`;
  let tab = 'questions';

  async function newForm() {
    const name = await frame.ask('Name of the new form', '', {
      action: 'Create'
    });
    if (!name?.trim()) return;
    $('forms-new-title').value = name;
    $('forms-new-form').requestSubmit();
    openTab('questions');
  }

  function openTab(id) {
    tab = id;
    document.querySelector(`[data-forms-tab="${id}"]`).click();
    renderToolbar();
  }

  function addQuestion(type, options) {
    $('forms-question-label').value = 'Question';
    $('forms-question-type').value = type;
    $('forms-question-options').value = options;
    $('forms-question-required').checked = false;
    $('forms-add-question-form').requestSubmit();
    const cards = document.querySelectorAll('.forms-question-card');
    const words = cards[cards.length - 1]?.elements.label;
    words?.focus();
    words?.select();
  }

  // Changes to a question are kept when the person moves on, without a button to press.
  function keepQuestion(card, next) {
    if (!card.isConnected || card.dataset.changed !== 'true') return;
    const cards = [...document.querySelectorAll('.forms-question-card')];
    const home = next?.closest('.forms-question-card');
    const place = home ? [cards.indexOf(home), next.name] : null;
    card.requestSubmit();
    if (place) document.querySelectorAll('.forms-question-card')[place[0]]?.elements[place[1]]?.focus();
  }

  function addTools(card, question, index, count) {
    const button = (caption, content, action, disabled) => {
      const part = make('button', { type: 'button', title: caption, disabled }, [content]);
      part.setAttribute('aria-label', `${caption}: ${question.label}`);
      part.addEventListener('click', () => {
        // Words still being written are kept before the question moves.
        if (card.dataset.changed === 'true') card.requestSubmit();
        ui().change(action);
      });
      return part;
    };
    card.append(
      make('div', { className: 'forms-tools' }, [
        button('Copy question', frame.icon('duplicate', 16), (service, form) => service.copyQuestion(form, question.id)),
        button('Move up', '↑', (service, form) => service.moveQuestion(form, question.id, -1), index === 0),
        button('Move down', '↓', (service, form) => service.moveQuestion(form, question.id, 1), index === count - 1)
      ])
    );
  }

  function addLevels(card, question) {
    const levels = make(
      'select',
      {},
      Array.from({ length: 9 }, (_, at) => make('option', { value: String(at + 2), text: `${at + 2} stars` }))
    );
    levels.value = String(question.levels);
    levels.addEventListener('change', () => ui().change((service, form) => service.updateQuestion(form, question.id, { levels: Number(levels.value) })));
    card.querySelector('label').before(make('label', { className: 'forms-levels' }, ['Levels', levels]));
  }

  function arrangeResponses() {
    const form = ui().current();
    if (!form?.responses.length) return;
    const cards = form.questions.map(question => {
      const { answered, average, counts } = window.BrightdeskFormsService.summarise(form, question.id);
      const words = [`${answered} ${answered === 1 ? 'answer' : 'answers'}`];
      if (average !== null) words.push(`average ${average.toLocaleString(undefined, { maximumFractionDigits: 1 })} of ${question.levels}`);
      const rows = counts.flatMap(({ name, total }) => {
        const part = answered ? Math.round((total / answered) * 100) : 0;
        const line = make('i');
        line.style.setProperty('--part', `${part}%`);
        return [make('span', { text: question.type === 'rating' ? `${name} ★` : name, title: name }), line, make('small', { text: `${total}  (${part}%)` })];
      });
      return make('section', { className: 'forms-summary' }, [
        make('h3', { text: question.label }),
        make('p', { text: words.join(', ') }),
        ...(rows.length ? [make('div', {}, rows)] : [])
      ]);
    });
    $('forms-response-list').prepend(...cards);
  }

  function arrangeCard(card, question, index, questions) {
    addTools(card, question, index, questions.length);
    if (question.type === 'rating') addLevels(card, question);
    card.querySelector('b').textContent = `${index + 1}.`;
    const { label, type, options } = card.elements;
    label.placeholder = 'Question';
    card.addEventListener('input', () => {
      card.dataset.changed = 'true';
    });
    [type, card.elements.required].forEach(control =>
      control.addEventListener('change', () => {
        if (['choice', 'multi-choice'].includes(type.value) && !options.value.trim()) options.value = 'Option 1, Option 2';
        card.dataset.changed = 'true';
        keepQuestion(card);
      })
    );
    card.addEventListener('focusout', event => {
      if (!card.contains(event.relatedTarget)) keepQuestion(card, event.relatedTarget);
    });
    const answer = make('div', { className: 'forms-answer' });
    if (['choice', 'multi-choice'].includes(question.type)) {
      question.options.forEach(option =>
        answer.append(
          make('span', {
            className: question.type === 'choice' ? 'is-round' : 'is-square',
            text: option
          })
        )
      );
    } else if (question.type === 'rating') answer.append(make('div', { className: 'forms-rating-row', text: '☆'.repeat(question.levels) }));
    else
      answer.append(
        make('em', {
          text: question.type === 'date' ? 'Please choose a date' : 'Enter your answer'
        })
      );
    label.after(answer);
    if (question.required) label.classList.add('is-required');
  }

  function arrange() {
    document.querySelectorAll('#forms-wrap .forms-side-item').forEach(item => item.classList.add('bd-side-item'));
    const form = ui().current();
    if (!form) return;
    document.querySelectorAll('.forms-question-card').forEach((card, index) => arrangeCard(card, form.questions[index], index, form.questions));
    renderToolbar();
  }

  const answerText = value => (Array.isArray(value) ? value.join(', ') : value || '');
  const saveCsv = () => {
    const form = ui().current();
    if (!form) return;
    frame.saveCsv(`${form.title} responses`, [
      ['Sent', ...form.questions.map(question => question.label)],
      ...form.responses.map(response => [
        new Date(response.submittedAt).toLocaleString(),
        ...form.questions.map(question => answerText(response.answers[question.id]))
      ])
    ]);
  };

  function printed() {
    const form = ui().current();
    if (!form) return [make('h1', { text: 'Forms' })];
    const page = [make('h1', { text: form.title }), make('p', { text: form.description || '' })];
    form.questions.forEach((question, index) => {
      page.push(
        make('h2', {
          text: `${index + 1}. ${question.label}${question.required ? ' *' : ''}`
        })
      );
      page.push(
        question.options?.length
          ? make('p', {
              text: question.options.map(option => `${question.type === 'choice' ? '○' : '☐'}  ${option}`).join('\n')
            })
          : make('p', { text: question.type === 'rating' ? '☆  '.repeat(question.levels) : '_'.repeat(60) })
      );
    });
    return page;
  }

  function start() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const panel = $('forms-wrap');
    panel.classList.add('bd-panel');
    panel.querySelector('.forms-sidebar').classList.add('bd-side');
    panel.querySelector('.forms-sidebar b').textContent = 'My forms';
    const add = make('div', { className: 'forms-add' }, [make('span', {}, [frame.icon('plus', 17)])]);
    KINDS.forEach(([type, icon, caption, options]) => {
      const button = make('button', { type: 'button' }, [frame.icon(icon, 16), caption]);
      button.setAttribute('aria-label', `Add a ${caption} question`);
      button.addEventListener('click', () => addQuestion(type, options));
      add.append(button);
    });
    $('forms-question-list').after(add);
    ['forms-title-input', 'forms-description-input'].forEach(id => $(id).addEventListener('change', () => $('forms-details-form').requestSubmit()));
    // The product opens Responses by itself after a test answer, so the command row follows it.
    new MutationObserver(() => {
      const open = document.querySelector('[data-forms-tab].active')?.dataset.formsTab;
      if (!open || open === tab) return;
      tab = open;
      renderToolbar();
    }).observe(panel.querySelector('.forms-tabs'), {
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });
    frame.start({
      id: 'forms',
      layout: 'bar',
      productName: 'Brightdesk Forms',
      files: false,
      statusFrom: 'forms-status',
      create: [{ caption: 'New form', drawing: 'new', pick: newForm }],
      exportCaption: 'Save responses as CSV…',
      exportFile: saveCsv,
      read: () => ui().read(),
      write: () => ui().write(),
      restore: text => ui().restore(text),
      subject: () => ui().current()?.title || 'Forms',
      emailText: () => {
        const form = ui().current();
        if (!form) return '';
        return [
          form.title,
          form.description,
          ...form.questions.map((question, index) =>
            [`${index + 1}. ${question.label}`, ...(question.options || []).map(option => `   - ${option}`)].join('\n')
          )
        ]
          .filter(Boolean)
          .join('\n\n');
      },
      printed,
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => 'home',
      openTab: () => {},
      renderRibbon: () => renderToolbar()
    });
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    arrangeResponses,
    tabs: [['home', 'Home']],
    renderRibbon(toolbar) {
      const form = ui().current();
      const view = (id, caption) => {
        const button = frame.tool(toolbar, {
          caption,
          size: 'small',
          pressed: tab === id,
          disabled: !form,
          action: () => openTab(id)
        });
        button.classList.add('forms-tab');
      };
      view('questions', 'Questions');
      view('responses', form?.responses.length ? `Responses ${form.responses.length}` : 'Responses');
      bar(toolbar, 'eye', 'Preview', () => openTab('preview'), {
        disabled: !form,
        pressed: tab === 'preview'
      });
      bar(toolbar, 'plus', 'New form', () => void newForm()).classList.add('is-main');
      const font = $('forms-font-family');
      if (font && form) {
        frame.choice(toolbar, {
          caption: 'Form font',
          width: 150,
          value: font.value,
          choices: [...font.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskFormsTypography.showFont(font, value);
            font.dispatchEvent(new Event('change'));
          }
        });
      }
      const size = $('forms-font-size');
      if (size && form)
        frame.choice(toolbar, {
          caption: 'Font size',
          width: 62,
          value: size.value,
          choices: [...size.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskDocumentText.showChoice(size, value);
            size.dispatchEvent(new Event('change'));
          }
        });
      bar(toolbar, 'table', 'Export responses', saveCsv, {
        disabled: !form?.responses.length
      });
      window.BrightdeskDictation.addTool(toolbar, undefined, 'small');
      frame.addAppearanceMenu(toolbar);
    }
  });
})();
