// The forms that are kept on this device, and which one and which part of it is open.
(() => {
  'use strict';

  const KEY = 'brightdesk-forms-v1';
  const $ = id => document.getElementById(id);
  const formsTypography = window.BrightdeskFormsTypography;
  if (!formsTypography) throw new Error('Brightdesk Forms typography helper was not loaded.');

  let forms = [];
  let selected = null;
  let tab = 'questions';

  const service = window.BrightdeskFormsService;
  const say = words => {
    $('forms-status').textContent = words;
  };
  function load() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    } catch (error) {
      console.warn('The saved forms could not be read.', error);
    }
    if (!Array.isArray(saved)) return;
    forms = saved;
    // Only when the forms were read: otherwise their files could be taken for unused ones.
    window.BrightdeskFormsFiles.tidy(service.filesIn(forms)).catch(error => console.warn('Unused files could not be removed.', error));
  }
  const current = () => forms.find(form => form.id === selected) || null;
  function write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(forms));
      say('Saved on this device');
      return true;
    } catch (error) {
      say(`Could not save forms: ${error.message}`);
      return false;
    }
  }
  // The separate window has the AutoSave switch. Everywhere else changes are always saved.
  const save = () => (window.BrightdeskFrame.isStarted() ? window.BrightdeskFrame.changed() : write());
  function attempt(action, after) {
    try {
      const next = action(service, current());
      forms = forms.map(form => (form.id === next.id ? next : form));
    } catch (error) {
      say(error.message);
      return false;
    }
    save();
    after?.();
    return true;
  }
  // A change is drawn at once. A quiet one only changes words that are already on the screen.
  const change = action => attempt(action, render);
  const quietly = action => attempt(action);

  function setTab(value) {
    tab = value;
    document.querySelectorAll('[data-forms-tab]').forEach(button => button.classList.toggle('active', button.dataset.formsTab === tab));
    $('forms-questions-panel').hidden = tab !== 'questions';
    $('forms-preview-panel').hidden = tab !== 'preview';
    $('forms-responses-panel').hidden = tab !== 'responses';
    const form = current();
    if (!form) return;
    if (tab === 'questions') window.BrightdeskFormsCards.draw($('forms-question-list'), form, ui);
    if (tab === 'preview') window.BrightdeskFormsPlayer.draw($('forms-response-form'), form, ui);
    if (tab === 'responses') window.BrightdeskFormsResults.draw($('forms-response-list'), form, ui);
  }

  function drawSide() {
    const buttons = forms.map(form => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `forms-side-item${form.id === selected ? ' active' : ''}`;
      button.textContent = form.title;
      button.addEventListener('click', () => {
        selected = form.id;
        render();
      });
      return button;
    });
    $('forms-sidebar-items').replaceChildren(...buttons);
  }

  function render() {
    if (!current()) selected = forms[0]?.id || null;
    drawSide();
    const form = current();
    $('forms-empty').hidden = form !== null;
    $('forms-detail').hidden = form === null;
    if (form) {
      const detail = $('forms-detail');
      const text = { ...form, fontFamily: formsTypography.getFormFontFamily(form) };
      window.BrightdeskDocumentText.paint(detail, text);
      // The menus in the ribbon show the same font and size, in every language.
      window.BrightdeskDocumentText.showChoice(document.querySelector('#toolbar select[data-font-menu="font"]'), text.fontFamily);
      window.BrightdeskDocumentText.showChoice(document.querySelector('#toolbar select[data-font-menu="size"]'), form.fontSize);
      window.BrightdeskDocumentText.showChoice($('forms-font-size'), form.fontSize);
      formsTypography.showFont($('forms-font-family'), form.fontFamily);
      $('forms-title').textContent = form.title;
      $('forms-description').textContent = form.description || 'Build a form and collect responses.';
      $('forms-response-count').textContent = `${form.responses.length} responses`;
      $('forms-title-input').value = form.title;
      $('forms-description-input').value = form.description || '';
      setTab(tab);
    }
    if (window.BrightdeskFrame.isStarted()) window.BrightdeskProductWindow.arrange();
  }

  function setupFormsFontSelector() {
    const select = $('forms-font-family');
    const local = new Set(['Aptos', 'Aptos Display', 'Aptos Mono', 'Aptos Narrow', 'Aptos Serif']);
    for (const family of formsTypography.FONT_FAMILIES) {
      const option = document.createElement('option');
      option.value = family;
      option.textContent = local.has(family) ? `${family} (local system only)` : family;
      select.append(option);
    }
    select.addEventListener('change', () => change((_, form) => formsTypography.setFormFontFamily(form, select.value)));
    window.BrightdeskDocumentText.setupSizeMenu($('forms-font-size'), 11, size => current() && change((_, form) => ({ ...form, fontSize: size })));
  }

  $('forms-new-form').addEventListener('submit', event => {
    event.preventDefault();
    try {
      const form = service.createForm({ title: $('forms-new-title').value });
      forms.push(form);
      selected = form.id;
    } catch (error) {
      say(error.message);
      return;
    }
    $('forms-new-form').reset();
    save();
    render();
  });
  $('forms-details-form').addEventListener('submit', event => {
    event.preventDefault();
    if (
      !change((api, form) =>
        api.updateForm(form, {
          title: $('forms-title-input').value,
          description: $('forms-description-input').value
        })
      )
    )
      $('forms-title-input').value = current().title;
  });
  document.querySelectorAll('[data-forms-tab]').forEach(button => button.addEventListener('click', () => setTab(button.dataset.formsTab)));

  const ui = {
    render,
    write,
    current,
    change,
    quietly,
    openTab: setTab,
    add(form) {
      forms.push(form);
      selected = form.id;
      save();
      render();
    },
    read: () => JSON.stringify(forms),
    restore(text) {
      forms = JSON.parse(text);
      render();
    }
  };
  window.BrightdeskFormsUI = ui;
  setupFormsFontSelector();
  load();
})();
