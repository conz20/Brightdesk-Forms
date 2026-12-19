// Charts of the answers. The shapes are worked out here, and the window only draws them.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsCharts = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const KINDS = [
    ['bars', 'Bars'],
    ['columns', 'Columns'],
    ['pie', 'Pie'],
    ['ring', 'Ring']
  ];
  // Colours that people with any kind of colour sight can tell apart, for light and dark.
  const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];
  const GROUPS = {
    unhappy: ['#c43c3d', '#eb6263'],
    neutral: ['#8a8a94', '#9c9ca6'],
    happy: ['#00805f', '#00a888']
  };
  const tidy = value => Math.round(value * 100) / 100;

  const usualKind = question => (question.type === 'choice' ? 'pie' : question.type === 'rating' ? 'columns' : 'bars');
  const kindsFor = question =>
    ['choice', 'multi-choice', 'rating'].includes(question.type) ? KINDS.filter(([id]) => question.type === 'choice' || !['pie', 'ring'].includes(id)) : [];
  const kindOf = question => (kindsFor(question).some(([id]) => id === question.chart) ? question.chart : usualKind(question));

  // More choices than colours go together in one last piece, so no colour is used twice.
  function gather(rows) {
    if (rows.length <= LIGHT.length) return rows;
    const sorted = [...rows].sort((one, two) => two.total - one.total);
    const rest = sorted.slice(LIGHT.length - 1);
    return [...sorted.slice(0, LIGHT.length - 1), { name: 'Others', total: rest.reduce((sum, row) => sum + row.total, 0) }];
  }
  function pie(rows, { size = 200, hole = 0 } = {}) {
    const whole = rows.reduce((sum, row) => sum + row.total, 0);
    if (!whole) return [];
    const [middle, far] = [size / 2, size / 2 - 2];
    const near = far * hole;
    const spot = (distance, turn) => `${tidy(middle + distance * Math.sin(turn))} ${tidy(middle - distance * Math.cos(turn))}`;
    let from = 0;
    return gather(rows).flatMap(({ name, total }, index) => {
      if (!total) return [];
      const to = from + (total / whole) * Math.PI * 2;
      // A whole circle has no beginning and end, so it is drawn in two halves.
      const half = (from + to) / 2;
      const outer = `M${spot(far, from)}A${far} ${far} 0 0 1 ${spot(far, half)}A${far} ${far} 0 0 1 ${spot(far, to)}`;
      const inner = near ? `L${spot(near, to)}A${near} ${near} 0 0 0 ${spot(near, half)}A${near} ${near} 0 0 0 ${spot(near, from)}Z` : `L${middle} ${middle}Z`;
      const piece = {
        name,
        total,
        index,
        part: Math.round((total / whole) * 100),
        d: outer + inner
      };
      from = to;
      return [piece];
    });
  }
  // A round top step for the axis: 1, 2 or 5 and then noughts.
  function topOf(most) {
    if (most <= 4) return 4;
    const ten = 10 ** Math.floor(Math.log10(most));
    return [1, 2, 4, 5, 8, 10].map(step => step * ten).find(step => step >= most);
  }
  function columns(rows, { width = 560, height = 220 } = {}) {
    const top = topOf(Math.max(1, ...rows.map(row => row.total)));
    const [left, low, high] = [34, height - 34, 18];
    const step = (width - left) / rows.length;
    const wide = Math.min(56, step * 0.62);
    const y = value => tidy(low - (value / top) * (low - high));
    return {
      width,
      height,
      low,
      left,
      lines: [0, top / 4, top / 2, (top * 3) / 4, top].filter(Number.isInteger).map(value => ({ value, y: y(value) })),
      columns: rows.map((row, index) => ({
        ...row,
        x: tidy(left + step * index + (step - wide) / 2),
        y: y(row.total),
        width: tidy(wide),
        height: tidy(low - y(row.total)),
        middle: tidy(left + step * (index + 0.5))
      })),
      letters: Math.max(4, Math.floor(step / 7))
    };
  }

  return Object.freeze({
    LIGHT,
    DARK,
    GROUPS,
    kindsFor,
    kindOf,
    gather,
    pie,
    topOf,
    columns
  });
});
