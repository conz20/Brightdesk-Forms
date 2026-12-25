// The separate Brightdesk Forms window: command row, forms, the form sheet on its coloured background, and responses.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { bar, make } = frame;
  const $ = id => document.getElementById(id);
  const ui = () => window.BrightdeskFormsUI;
  const look = window.BrightdeskFormsLook;
  const STYLES = `
@media screen {
html.bd-forms .forms-question-card { position: relative; }
html.bd-forms .forms-tools { position: absolute; z-index: 2; top: -17px; right: 12px; display: none; background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 5px; box-shadow: 0 2px 7px rgba(0, 0, 0, .18); overflow: hidden; }
html.bd-forms .forms-question-card:is(:hover, :focus-within) .forms-tools { display: flex; }
html.bd-forms .forms-tools button { display: grid; place-items: center; width: 36px; height: 32px; min-height: 0; margin: 0; padding: 0; color: var(--bd-ink2); background: none; border: 0; border-radius: 0; font: inherit; font-size: 15px; cursor: pointer; }
html.bd-forms .forms-tools button:hover:not(:disabled) { background: var(--bd-tint); }
html.bd-forms .forms-tools button:disabled { opacity: .35; }
html.bd-forms .forms-rating-row { color: var(--bd-track); font-size: 25px; letter-spacing: 5px; line-height: 1; }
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
}
@media screen and (max-width: 1720px) { html.bd-forms .toolbar :is([title^="Export responses"], [title^="Appearance"], [data-bd-dictate]) .bd-caption { display: none; } }
@media screen and (max-width: 1420px) { html.bd-forms .toolbar .bd-tool-small:has(svg):not(.is-main) .bd-caption { display: none; } }
@media print { #bd-print .forms-print-picture { display: block; max-width: 100%; max-height: 90mm; margin: 0 0 10px; } }`;
  let tab = 'questions';

  function newForm() {
    look.newForm(ui(), () => openTab('questions'));
  }

  function openTab(id) {
    tab = id;
    document.querySelector(`[data-forms-tab="${id}"]`).click();
    renderToolbar();
  }

  function arrange() {
    document.querySelectorAll('#forms-wrap .forms-side-item').forEach(item => item.classList.add('bd-side-item'));
    const form = ui().current();
    void look.paint(form);
    look.refresh();
    if (!form) return;
    void window.BrightdeskFormsPictures.ready(form);
    renderToolbar();
  }

  const saveCsv = async () => {
    const form = ui().current();
    if (!form) return;
    const title = `${form.title} responses`;
    const rows = window.BrightdeskFormsResults.table(form);
    if (!window.brightdesk?.saveResponses) {
      frame.saveCsv(title, rows);
      return;
    }
    try {
      const result = await window.brightdesk.saveResponses({ title, rows });
      if (!result.canceled) frame.showMessage('Responses saved');
    } catch (error) {
      console.error('The responses could not be saved.', error);
      frame.showMessage('The responses could not be saved. Your form is unchanged.');
    }
  };

  // Paper has room for a written answer, and every choice with a box to tick.
  function paperAnswer(question) {
    if (question.type === 'likert')
      return frame.printTable(
        ['', ...question.options],
        question.statements.map(statement => [statement, ...question.options.map(() => '○')])
      );
    if (question.type === 'rating') return make('p', { text: '☆  '.repeat(question.levels) });
    if (question.type === 'nps') return make('p', { text: `${question.low}   ${window.BrightdeskFormsService.SCORES.join('   ')}   ${question.high}` });
    if (question.type === 'file') return make('p', { text: 'Attach your files to this page.' });
    if (!question.options) return make('p', { text: '_'.repeat(60) });
    const mark = { choice: '○', 'multi-choice': '☐', ranking: '___' }[question.type];
    return make('p', { text: question.options.map(option => `${mark}  ${option}`).join('\n') });
  }

  function blankForm(form) {
    const page = [make('h1', { text: form.title }), make('p', { text: form.description || '' })];
    for (const question of form.questions) {
      const number = question.type === 'section' ? '' : `${window.BrightdeskFormsService.numberOf(form, question.id)}. `;
      page.push(make('h2', { text: `${number}${question.label}${question.required ? ' *' : ''}` }));
      if (question.hint) page.push(make('p', { text: question.hint }));
      if (question.picture) page.push(window.BrightdeskFormsPictures.image(question.picture, 'forms-print-picture'));
      if (question.type !== 'section') page.push(paperAnswer(question));
    }
    return page;
  }

  function start() {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES + window.BrightdeskFormsChartView.STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    const panel = $('forms-wrap');
    panel.classList.add('bd-panel');
    panel.querySelector('.forms-sidebar').classList.add('bd-side');
    panel.querySelector('.forms-sidebar b').textContent = 'My forms';
    const add = make('div', { className: 'forms-add' }, [make('span', {}, [frame.icon('plus', 17)])]);
    window.BrightdeskFormsCards.KINDS.forEach(([type, icon, caption]) => {
      const button = make('button', { type: 'button' }, [frame.icon(icon, 16), caption]);
      button.setAttribute('aria-label', type === 'section' ? 'Add a section' : `Add a ${caption} question`);
      button.addEventListener('click', () => window.BrightdeskFormsCards.add(ui(), type));
      add.append(button);
    });
    $('forms-question-list').after(add);
    look.setUp(panel, ui());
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
    const service = window.BrightdeskFormsService;
    const printing = window.BrightdeskFormsPrint.create({
      make,
      printTable: frame.printTable,
      current: () => ui().current(),
      blank: blankForm,
      asked: service.asked,
      answerText: service.answerText,
      table: window.BrightdeskFormsResults.table,
      markOf: service.markOf,
      isOnResponses: () => tab === 'responses'
    });
    frame.start({
      id: 'forms',
      layout: 'bar',
      productName: 'Brightdesk Forms',
      files: false,
      statusFrom: 'forms-status',
      create: [{ caption: 'New form', drawing: 'new', pick: newForm }],
      templates: {
        items: window.BrightdeskFormsTemplates.items,
        open: id => {
          ui().add(window.BrightdeskFormsTemplates.build(window.BrightdeskFormsService, id));
          openTab('questions');
        },
        own: window.brightdesk.templates && {
          list: () => window.brightdesk.templates.list(),
          import: () => window.brightdesk.templates.import(),
          open: id => window.BrightdeskFormsOptions.fromWord(ui(), () => openTab('questions'), () => window.brightdesk.templates.open(id)),
          preview: id => window.brightdesk.templates.preview(id),
          remove: id => window.brightdesk.templates.remove(id),
          findOnline: () => window.brightdesk.templates.findOnline()
        },
        shape: '4 / 3',
        width: 220
      },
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
          ...form.questions.map(question => {
            const number = question.type === 'section' ? '' : `${window.BrightdeskFormsService.numberOf(form, question.id)}. `;
            const choices = [...(question.statements || []), ...(question.options || [])].map(choice => `   - ${choice}`);
            return [`${number}${question.label}`, question.hint, ...choices].filter(Boolean).join('\n');
          })
        ]
          .filter(Boolean)
          .join('\n\n');
      },
      scopes: printing.scopes,
      chooseScope: printing.choose,
      printed: printing.printed,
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
      bar(toolbar, 'plus', 'New form', newForm).classList.add('is-main');
      const turn = (id, icon, caption, hint) =>
        bar(toolbar, icon, caption, () => ui().change((service, now) => service.updateForm(now, { [id]: !now[id] })), {
          disabled: !form,
          pressed: form?.[id] === true,
          hint
        });
      turn('quiz', 'quiz', 'Quiz', 'Give points for right answers');
      turn('branching', 'branch', 'Branching', 'Send people to another question, depending on their answer');
      bar(toolbar, 'clock', form?.minutes ? `${form.minutes} min` : 'Time limit', button => look.openTimeMenu(button, ui()), {
        disabled: !form,
        pressed: Boolean(form?.minutes),
        menu: true,
        hint: 'Time limit: how long people have to fill in the form'
      });
      bar(toolbar, 'check', 'Settings', () => window.BrightdeskFormsOptions.openSettings(ui()), {
        disabled: !form,
        hint: 'Settings: shuffling, progress bar, start and end dates, thank-you message'
      });
      bar(toolbar, 'language', 'Languages', () => window.BrightdeskFormsOptions.openLanguages(ui()), {
        disabled: !form,
        pressed: Boolean(form?.languages),
        hint: 'Offer this form in more than one language'
      });
      bar(
        toolbar,
        'palette',
        'Theme',
        () => {
          look.toggle();
          renderToolbar();
        },
        { disabled: !form, pressed: look.isOpen(), hint: 'Colours and the picture behind the form' }
      );
      const font = $('forms-font-family');
      if (font && form) {
        // The shared font list finds these two by this name, because their labels change with the language.
        frame.choice(toolbar, {
          caption: 'Form font',
          width: 150,
          value: font.value,
          choices: [...font.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskFormsTypography.showFont(font, value);
            font.dispatchEvent(new Event('change'));
          }
        }).dataset.fontMenu = 'font';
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
        }).dataset.fontMenu = 'size';
      bar(toolbar, 'table', 'Export responses', saveCsv, {
        disabled: !form?.responses.length
      });
      window.BrightdeskDictation.addTool(toolbar, undefined, 'small');
      frame.addAppearanceMenu(toolbar);
    }
  });
})();
