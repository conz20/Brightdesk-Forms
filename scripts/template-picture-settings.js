// What to photograph for the New page of Brightdesk Forms.
'use strict';

module.exports = {
  // The empty file asks for a name first: give the usual one and press Create, like a person would.
  blank: `(async () => {
    await new Promise(done => setTimeout(done, 400));
    const field = document.activeElement;
    if (field && field.matches('input[type="text"], input:not([type])') && !field.value.trim()) {
      field.value = 'Untitled form';
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const go = [...document.querySelectorAll('button')].filter(b => b.checkVisibility()).reverse().find(b => /^Create( page| list| plan| form)?$/.test(b.textContent.trim()));
    if (go) go.click();
    return 1;
  })()`,
  items: require('../src/forms-templates').items,
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1000,
  size: 900,
  shots: number => (number > 1 ? null : { x: 330, y: 92, width: 1020, height: 765 })
};
