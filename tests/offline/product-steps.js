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
      // Open the saved form first, as a person would pick it in the list, and wait until its
      // details are on show; a slower machine can still be drawing them.
      const item = [...document.querySelectorAll('#forms-sidebar-items button, #forms-sidebar-items [role=button], #forms-sidebar-items li')]
        .find(entry => (entry.textContent || '').includes(saved[0].title));
      if (item) item.click();
      const detailsBy = Date.now() + 15000;
      while (document.getElementById('forms-title-input')?.value !== saved[0].title && Date.now() < detailsBy) await wait(250);
      const description = document.getElementById('forms-description-input');
      description.value = (description.value ? description.value + '\\n' : '') + ${JSON.stringify(words)};
      document.getElementById('forms-details-form').requestSubmit();
      const savedBy = Date.now() + 5000;
      while (!(localStorage.getItem('brightdesk-forms-v1') || '').includes(${JSON.stringify(words)}) && Date.now() < savedBy) await wait(200);
      if (!(localStorage.getItem('brightdesk-forms-v1') || '').includes(${JSON.stringify(words)}))
        throw new Error('The form details were not saved (form on show: "' + (document.getElementById('forms-title-input')?.value || 'none') + '", list item ' + (item ? 'found' : 'missing') + ').');
    }
  }`,
  // Forms has no search box, so this checks the reopened form shows the words in its title or
  // description, and returns 1 when it does.
  search: (word) => `
    // Pick the saved form in the list first, as a person would, and wait for its details.
    const saved = JSON.parse(localStorage.getItem('brightdesk-forms-v1') || '[]');
    const item = saved.length && [...document.querySelectorAll('#forms-sidebar-items button, #forms-sidebar-items [role=button], #forms-sidebar-items li')]
      .find(entry => (entry.textContent || '').includes(saved[0].title));
    if (item) item.click();
    const detailsBy = Date.now() + 15000;
    while (saved.length && document.getElementById('forms-title-input')?.value !== saved[0].title && Date.now() < detailsBy) await wait(250);
    const shown = [document.getElementById('forms-sidebar-items')?.textContent || '',
      document.getElementById('forms-title')?.textContent || '',
      document.getElementById('forms-description-input')?.value || ''].join('\\n');
    return shown.includes(${JSON.stringify(word)}) ? 1 : 0;`,
};
