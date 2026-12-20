// What to photograph for the New page of Brightdesk Forms.
'use strict';

module.exports = {
  items: require('../src/forms-templates').items,
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1000,
  size: 900,
  shots: number => (number > 1 ? null : { x: 330, y: 92, width: 1020, height: 765 })
};
