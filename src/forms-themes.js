// How a form looks: its colour, and the pattern or picture behind it.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsThemes = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Each has its own colour, the two colours behind the form, and the same three for a dark window.
  const THEMES = {
    coral: {
      name: 'Coral',
      light: ['#b13a24', '#f6d9d1', '#efb9ab'],
      dark: ['#ff9d88', '#2b1a18', '#3a2320'],
      shape: 'hills'
    },
    ocean: {
      name: 'Ocean',
      light: ['#1b64be', '#d5e8fb', '#a9cff5'],
      dark: ['#7fb8ff', '#142233', '#1c3049'],
      shape: 'waves'
    },
    forest: {
      name: 'Forest',
      light: ['#1c6b3a', '#dcefdc', '#b0d7b3'],
      dark: ['#7fd39a', '#15261a', '#1e3726'],
      shape: 'hills'
    },
    grape: {
      name: 'Grape',
      light: ['#6b3fa0', '#e9dff6', '#cdb6ea'],
      dark: ['#c7a5f5', '#221a2f', '#322544'],
      shape: 'bubbles'
    },
    sun: {
      name: 'Sun',
      light: ['#8a5a00', '#fdf0cf', '#f8d888'],
      dark: ['#f2c14e', '#2a2212', '#3d3119'],
      shape: 'rays'
    },
    berry: {
      name: 'Berry',
      light: ['#a3265e', '#fadfe9', '#f2b3ca'],
      dark: ['#ff9dc2', '#2d1822', '#432231'],
      shape: 'bubbles'
    },
    lagoon: {
      name: 'Lagoon',
      light: ['#0b6b70', '#d3f0ef', '#9fdcd9'],
      dark: ['#6fd4d2', '#102627', '#18393b'],
      shape: 'waves'
    },
    paper: {
      name: 'Plain',
      light: ['#3d4250', '#ececf0', '#ececf0'],
      dark: ['#c3c8d6', '#1d1d21', '#1d1d21'],
      shape: 'plain'
    }
  };
  const NAMES = Object.freeze(Object.entries(THEMES).map(([id, { name }]) => [id, name]));
  const has = id => Object.hasOwn(THEMES, id);
  const isColour = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

  const parts = colour => [1, 3, 5].map(at => parseInt(colour.slice(at, at + 2), 16));
  const join = numbers => `#${numbers.map(value => Math.round(value).toString(16).padStart(2, '0')).join('')}`;
  const mix = (one, two, share) => join(parts(one).map((value, index) => value * (1 - share) + parts(two)[index] * share));
  const light = colour => {
    const [red, green, blue] = parts(colour).map(value => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrast = (one, two) => {
    const [high, low] = [light(one), light(two)].sort((a, b) => b - a);
    return (high + 0.05) / (low + 0.05);
  };
  // A colour of your own is made darker or lighter until words in it can be read.
  function readable(colour, behind) {
    const to = light(behind) > 0.4 ? '#000000' : '#ffffff';
    for (let share = 0; share <= 1; share += 0.05) if (contrast(mix(colour, to, share), behind) >= 4.6) return mix(colour, to, share);
    return to;
  }

  function coloursOf(theme = {}, isDark = false) {
    const { light: day, dark: night, shape } = THEMES[has(theme.id) ? theme.id : 'coral'];
    if (!isColour(theme.colour))
      return {
        accent: (isDark ? night : day)[0],
        back: (isDark ? night : day)[1],
        front: (isDark ? night : day)[2],
        shape
      };
    const base = isDark ? '#1d1d21' : '#ffffff';
    return {
      accent: readable(theme.colour, isDark ? '#26262b' : '#ffffff'),
      back: mix(theme.colour, base, 0.84),
      front: mix(theme.colour, base, 0.64),
      shape
    };
  }

  // Drawn for Brightdesk. Each pattern fills the window and is stretched with it.
  const SHAPES = {
    plain: () => '',
    hills: colour =>
      `<path fill="${colour}" d="M0 560C200 470 380 640 620 570S1000 430 1200 520V800H0z"/><path fill="${colour}" opacity=".55" d="M0 430C260 360 420 500 700 420S1060 330 1200 380V800H0z"/>`,
    waves: colour =>
      [420, 540, 660]
        .map((y, index) => `<path fill="${colour}" opacity="${0.4 + index * 0.25}" d="M0 ${y}Q150 ${y - 60} 300 ${y}T600 ${y}T900 ${y}T1200 ${y}V800H0z"/>`)
        .join(''),
    bubbles: colour =>
      [
        [130, 150, 90],
        [1060, 120, 140],
        [1130, 560, 200],
        [80, 640, 170],
        [300, 760, 80],
        [930, 730, 60]
      ]
        .map(([x, y, size], index) => `<circle cx="${x}" cy="${y}" r="${size}" fill="${colour}" opacity="${index % 2 ? 0.9 : 0.6}"/>`)
        .join(''),
    rays: colour =>
      Array.from(
        { length: 12 },
        (_, index) =>
          `<path fill="${colour}" opacity=".6" d="M1200 0L${1200 + 1600 * Math.cos(1.62 + index * 0.13)} ${1600 * Math.sin(1.62 + index * 0.13)}L${1200 + 1600 * Math.cos(1.68 + index * 0.13)} ${1600 * Math.sin(1.68 + index * 0.13)}z"/>`
      ).join('')
  };
  const pattern = ({ front, shape }) =>
    `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" preserveAspectRatio="none">${SHAPES[shape](front)}</svg>`)}`;

  return Object.freeze({
    NAMES,
    has,
    isColour,
    contrast,
    readable,
    coloursOf,
    pattern
  });
});
