// The keyboard shortcuts of Brightdesk Forms. They follow the keys people already know from similar programs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskFormsShortcuts = api;
    root.BrightdeskShortcuts.begin({
      name: 'Brightdesk Forms',
      groups: api.groups,
      window: { work: '#forms-wrap', say: words => root.BrightdeskFrame.showMessage(words) }
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const cards = () => [...document.querySelectorAll('.forms-question-card')];
  const cardNow = () => document.activeElement?.closest('.forms-question-card');
  const inQuestion = event => Boolean(event.target.closest?.('.forms-question-card'));
  function tool(caption) {
    const card = cardNow();
    if (!card) return BrightdeskFrame.showMessage('Click in a question first');
    const at = cards().indexOf(card) + { 'Copy question': 1, 'Move up': -1, 'Move down': 1 }[caption];
    const button = [...card.querySelectorAll('.forms-tools button')].find(part => part.title === caption);
    if (button.disabled) return;
    button.click();
    cards()[at]?.elements.label.focus();
  }
  function step(by) {
    cards()[cards().indexOf(cardNow()) + by]?.elements.label.focus();
  }
  function add() {
    document.querySelector('.forms-add button')?.click();
  }

  const addKind = place => document.querySelectorAll('.forms-add button')[place - 1]?.click();

  const groups = [
    {
      name: 'Forms',
      entries: [
        { keys: 'Mod+N', does: 'New form', press: 'New form' },
        { keys: 'Mod+1', does: 'Questions', press: 'Questions' },
        { keys: 'Mod+2', does: 'Responses', press: 'Responses' },
        { keys: 'Mod+3', does: 'Preview', press: 'Preview' },
        { keys: 'Mod+Shift+H', does: 'Theme', press: 'Theme' },
        { keys: 'Mod+Shift+X', does: 'Export responses', press: 'Export responses' },
        { keys: 'Mod+Shift+S', does: 'Form settings', press: 'Settings' },
        { keys: 'Mod+Shift+L', does: 'Languages', press: 'Languages' },
        { keys: 'Mod+Shift+E', does: 'Email as text', run: () => void BrightdeskFrame.email(false) }
      ]
    },
    {
      name: 'Questions',
      entries: [
        { keys: 'Mod+Enter', does: 'Add a question', run: () => add() },
        { keys: 'Mod+Alt+1', does: 'Add a choice question', run: () => addKind(1) },
        { keys: 'Mod+Alt+2', does: 'Add a text question', run: () => addKind(2) },
        { keys: 'Mod+Alt+3', does: 'Add a long text question', run: () => addKind(3) },
        { keys: 'Mod+Alt+4', does: 'Add a multiple answers question', run: () => addKind(4) },
        { keys: 'Mod+Alt+5', does: 'Add a rating question', run: () => addKind(5) },
        { keys: 'Mod+Alt+6', does: 'Add a date question', run: () => addKind(6) },
        { keys: 'Mod+Alt+7', does: 'Add a ranking question', run: () => addKind(7) },
        { keys: 'Mod+Alt+8', does: 'Add a Likert question', run: () => addKind(8) },
        { keys: 'Mod+Alt+9', does: 'Add a file question', run: () => addKind(9) },
        { keys: 'Mod+Alt+0', does: 'Add a section', run: () => addKind(10) },
        { keys: 'Mod+Alt+N', does: 'Add a Net Promoter Score question', run: () => addKind(11) },
        { keys: 'Mod+D', does: 'Copy this question', run: () => tool('Copy question') },
        { keys: 'Alt+Shift+ArrowUp', does: 'Move this question up', run: () => tool('Move up') },
        { keys: 'Alt+Shift+ArrowDown', does: 'Move this question down', run: () => tool('Move down') },
        { keys: 'Alt+ArrowDown', does: 'Next question', run: () => step(1), when: inQuestion },
        { keys: 'Alt+ArrowUp', does: 'Previous question', run: () => step(-1), when: inQuestion }
      ]
    }
  ];
  return Object.freeze({ groups });
});
