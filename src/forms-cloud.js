// Word clouds of written answers: which words come back most, and where each one goes.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskFormsCloud = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // Small words that say nothing by themselves, in the languages people are most likely to answer in.
  const SMALL = new Set(
    `a about after again all also am an and any are as at be because been before but by can could did do does don't for from get got had has have he her here him his how i i'm if in into is it it's its just
     me more most my no not of on one only or other our out over really she so some than that that's the their them then there these they this those to too up us very was we were what when where which while who why will with would you your
     le la les un une des de du et est en il elle je ne pas que qui dans pour sur au aux ce ces son sa ses nous vous ils avec plus très était été c'est
     der die das ein eine einen und ist in zu den dem mit von für auf nicht ich es sie er wir ihr sich auch war sind im als an sehr
     el los las una unos y es con por para del al se lo su sus muy más pero fue son era como o si no
     il lo gli e di che per non con della sono molto più ma
     os as um uma do da dos das em na não muito mais foi com
     het een van ik te dat op niet zijn er aan met voor heel erg`
      .split(/\s+/)
      .filter(Boolean)
  );
  const MOST = 60;

  // Languages without spaces are cut into words by the computer itself.
  function cut(text) {
    const words = new Intl.Segmenter(undefined, { granularity: 'word' });
    return [...words.segment(text)].filter(part => part.isWordLike).map(part => part.segment);
  }
  // A word counts once for each person, so one long answer does not fill the picture.
  function count(answers) {
    const totals = new Map();
    for (const answer of answers) {
      const text = String(answer ?? '')
        .normalize('NFC')
        .replaceAll('’', "'")
        .toLocaleLowerCase();
      const said = new Set(cut(text).map(word => word.replace(/^\p{L}'|'s$/gu, '')));
      for (const word of said) {
        const isShort = [...word].length < 2 && !/\p{Script=Han}/u.test(word);
        if (isShort || SMALL.has(word) || /^[\d.,]+$/.test(word)) continue;
        totals.set(word, (totals.get(word) || 0) + 1);
      }
    }
    return [...totals]
      .map(([name, total]) => ({ name, total }))
      .sort((one, two) => two.total - one.total)
      .slice(0, MOST);
  }

  // The largest word goes in the middle, and the others find a free place on a spiral around it.
  // When not every word fits, all of them are made smaller, and the try with the most words is kept.
  function place(words, { width = 640, height = 300, measure }) {
    let best = { placed: [], height: 0 };
    for (const scale of [1, 0.85, 0.7, 0.55, 0.42]) {
      const next = arrange(words, {
        width,
        height,
        measure,
        smallest: Math.max(10, 14 * scale),
        largest: 54 * scale
      });
      if (next.placed.length > best.placed.length) best = next;
      if (best.placed.length === words.length) break;
    }
    return best;
  }
  function arrange(words, { width, height, measure, smallest, largest }) {
    const most = words[0]?.total || 1;
    const least = words.at(-1)?.total || 1;
    const placed = [];
    const isApart = (one, two) => one.x + one.width <= two.x || two.x + two.width <= one.x || one.y + one.height <= two.y || two.y + two.height <= one.y;
    words.forEach(({ name, total }) => {
      const share = most === least ? 0.45 : Math.sqrt((total - least) / (most - least));
      let size = Math.round(smallest + (largest - smallest) * share);
      let wide = measure(name, size) + 10;
      if (wide > width) {
        size = Math.max(8, Math.floor((size * width) / wide));
        wide = Math.min(width, measure(name, size) + 10);
      }
      const high = Math.ceil(size * 1.22);
      for (let turn = 0; turn < 160; turn += 0.16) {
        const far = turn * 2.4;
        const x = width / 2 + far * 1.7 * Math.cos(turn) - wide / 2;
        const y = height / 2 + far * 0.8 * Math.sin(turn) - high / 2;
        const box = { x, y, width: wide, height: high };
        if (x < 0 || y < 0 || x + wide > width || y + high > height || !placed.every(other => isApart(box, other))) continue;
        placed.push({ name, total, size, ...box });
        break;
      }
    });
    if (!placed.length) return { placed, height: 0 };
    // Empty room above and below is taken away.
    const top = Math.min(...placed.map(box => box.y));
    const low = Math.max(...placed.map(box => box.y + box.height));
    return {
      placed: placed.map(box => ({ ...box, y: box.y - top })),
      height: Math.ceil(low - top) + 1
    };
  }

  return Object.freeze({ count, place });
});
