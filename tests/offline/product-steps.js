"use strict";

// Brightdesk Forms' own steps for the shared offline acceptance recorder (./network-recorder.js).
// Each step is page code run inside the Forms window, in its own block so that the helpers it
// declares do not clash with the next step's.

module.exports = {
  // Where Forms keeps forms on this device.
  storageKey: "brightdesk-forms-v1",
  // The New form box is there as soon as Forms is open.
  editorId: "forms-new-title",
  startNewWork: "",
  // The first time, makes a new form with the words as its title. After that, adds the words to the
  // open form's description and saves the form's details, as a person would.
  typeWords: (words) => `{
    const saved = JSON.parse(localStorage.getItem('brightdesk-forms-v1') || '[]');
    if (!saved.length) {
      document.getElementById('forms-new-title').value = ${JSON.stringify(words)};
      document.getElementById('forms-new-form').requestSubmit();
    } else {
      const description = document.getElementById('forms-description-input');
      description.value = (description.value ? description.value + '\\n' : '') + ${JSON.stringify(words)};
      document.getElementById('forms-details-form').requestSubmit();
    }
  }`,
  // Forms has no search box, so this checks the reopened form shows the words in its title or
  // description, and returns 1 when it does.
  search: (word) => `
    const shown = [document.getElementById('forms-sidebar-items')?.textContent || '',
      document.getElementById('forms-title')?.textContent || '',
      document.getElementById('forms-description-input')?.value || ''].join('\\n');
    return shown.includes(${JSON.stringify(word)}) ? 1 : 0;`,
};
