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
    ['date', 'calendar', 'Date', '']
  ];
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

  function arrangeCard(card, question, index) {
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
    } else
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
    document.querySelectorAll('.forms-question-card').forEach((card, index) => arrangeCard(card, form.questions[index], index));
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
          : make('p', { text: '_'.repeat(60) })
      );
    });
    return page;
  }

  function start() {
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
            font.value = value;
            font.dispatchEvent(new Event('change'));
          }
        });
      }
      bar(toolbar, 'table', 'Export responses', saveCsv, {
        disabled: !form?.responses.length
      });
      window.BrightdeskDictation.addTool(toolbar, undefined, 'small');
      frame.addAppearanceMenu(toolbar);
    }
  });
})();
